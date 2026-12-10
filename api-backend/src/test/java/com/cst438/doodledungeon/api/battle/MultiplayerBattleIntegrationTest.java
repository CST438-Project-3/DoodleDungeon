package com.cst438.doodledungeon.api.battle;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.BDDMockito.given;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.cst438.doodledungeon.api.auth.SessionTokens;
import com.cst438.doodledungeon.api.roster.RosterMember;
import java.util.List;
import java.util.Random;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

@SpringBootTest(properties = {"spring.flyway.enabled=true", "app.jwt-secret=test-only-secret-at-least-32-characters-long"})
@AutoConfigureMockMvc
@Testcontainers
class MultiplayerBattleIntegrationTest {
    @Container
    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:17-alpine");

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;
    @Autowired SessionTokens sessions;
    @MockitoBean BattleEngine engine;

    private UUID attacker;
    private UUID defender;
    private UUID attackRoster;
    private UUID defenseRoster;

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry properties) {
        properties.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        properties.add("spring.datasource.username", POSTGRES::getUsername);
        properties.add("spring.datasource.password", POSTGRES::getPassword);
    }

    @BeforeEach
    void setUp() {
        jdbc.update("DELETE FROM app_users");
        attacker = player("Attacker", "0137");
        defender = player("Defender", "0042");
        attackRoster = roster(attacker, "attacking");
        defenseRoster = roster(defender, "defending");
        jdbc.update("UPDATE app_users SET active_defense_roster_id = ? WHERE id = ?", defenseRoster, defender);
    }

    @Test
    void paysTheFirstWinPerUtcDayAndRetriesReturnTheSameReplay() throws Exception {
        result("attackers");
        UUID request = UUID.randomUUID();
        play(request, attackRoster, "0042").andExpect(status().isOk())
                .andExpect(jsonPath("$.attackerCoins").value(10))
                .andExpect(jsonPath("$.defenderCoins").value(0))
                .andExpect(jsonPath("$.defender.displayName").value("Defender"))
                .andExpect(jsonPath("$.attacker.avatarUrl").value("https://example.test/avatar.png"));

        play(request, attackRoster, "0042").andExpect(status().isOk())
                .andExpect(jsonPath("$.attackerCoins").value(10));
        play(UUID.randomUUID(), attackRoster, "0042").andExpect(status().isOk())
                .andExpect(jsonPath("$.attackerCoins").value(0));
        assertEquals(10, balance(attacker));
        assertEquals(0, balance(defender));

        jdbc.update("UPDATE multiplayer_battles SET reward_day = reward_day - 1");
        play(UUID.randomUUID(), attackRoster, "0042").andExpect(status().isOk())
                .andExpect(jsonPath("$.attackerCoins").value(10));
        assertEquals(20, balance(attacker));
    }

    @Test
    void randomWinsAlwaysPayAndDoNotConsumeTheDailyRaidReward() throws Exception {
        result("attackers");
        UUID randomRequest = UUID.randomUUID();
        play(randomRequest, attackRoster, null).andExpect(status().isOk())
                .andExpect(jsonPath("$.attackerCoins").value(10));
        play(randomRequest, attackRoster, null).andExpect(status().isOk())
                .andExpect(jsonPath("$.attackerCoins").value(10));
        assertEquals(10, balance(attacker));

        play(UUID.randomUUID(), attackRoster, "0042").andExpect(status().isOk())
                .andExpect(jsonPath("$.attackerCoins").value(10));
        play(UUID.randomUUID(), attackRoster, null).andExpect(status().isOk())
                .andExpect(jsonPath("$.attackerCoins").value(10));
        play(UUID.randomUUID(), attackRoster, "0042").andExpect(status().isOk())
                .andExpect(jsonPath("$.attackerCoins").value(0));
        assertEquals(30, balance(attacker));
    }

    @Test
    void lossPaysDefenderOnceAndBlocksOnlyRaidsDuringCooldown() throws Exception {
        result("defenders");
        UUID request = UUID.randomUUID();
        play(request, attackRoster, "0042").andExpect(status().isOk())
                .andExpect(jsonPath("$.attackerCoins").value(0))
                .andExpect(jsonPath("$.defenderCoins").value(5))
                .andExpect(jsonPath("$.rematchAt").isNotEmpty());
        play(request, attackRoster, "0042").andExpect(status().isOk());
        play(UUID.randomUUID(), attackRoster, "0042").andExpect(status().isTooManyRequests());
        assertEquals(0, balance(attacker));
        assertEquals(5, balance(defender));

        play(UUID.randomUUID(), attackRoster, null).andExpect(status().isOk())
                .andExpect(jsonPath("$.defender.displayName").value("Defender"))
                .andExpect(jsonPath("$.defenderCoins").value(5))
                .andExpect(jsonPath("$.rematchAt").isEmpty());

        jdbc.update("UPDATE multiplayer_battles SET rematch_at = now() - interval '1 second' WHERE is_raid");
        play(UUID.randomUUID(), attackRoster, "0042").andExpect(status().isOk());
        assertEquals(15, balance(defender));
    }

    @Test
    void drawsPayNeitherSideAndMatchesRequireOwnedAttackingTeams() throws Exception {
        result("draw");
        play(UUID.randomUUID(), defenseRoster, "0042").andExpect(status().isBadRequest());
        play(UUID.randomUUID(), attackRoster, "0137").andExpect(status().isNotFound());
        play(UUID.randomUUID(), attackRoster, null).andExpect(status().isOk())
                .andExpect(jsonPath("$.replay.winner").value("draw"))
                .andExpect(jsonPath("$.attackerCoins").value(0))
                .andExpect(jsonPath("$.defenderCoins").value(0));
        assertEquals(0, balance(defender));
        assertEquals(0, balance(attacker));
    }

    @Test
    void defenseSummaryTracksOnlyTheCurrentAssignmentAndPreservesTheWallet() throws Exception {
        mvc.perform(get("/api/battles/defense")).andExpect(status().isUnauthorized());
        defenseSummary(attacker).andExpect(jsonPath("$.members").isEmpty());
        defenseSummary(defender).andExpect(jsonPath("$.members[0].name").value("Oak"))
                .andExpect(jsonPath("$.since").isNotEmpty())
                .andExpect(jsonPath("$.coinsEarned").value(0));

        result("defenders");
        UUID request = UUID.randomUUID();
        play(request, attackRoster, "0042").andExpect(status().isOk());
        play(request, attackRoster, "0042").andExpect(status().isOk());
        setDefense(defenseRoster);
        defenseSummary(defender).andExpect(jsonPath("$.coinsEarned").value(5));

        setDefense(roster(defender, "defending"));
        setDefense(defenseRoster);
        defenseSummary(defender).andExpect(jsonPath("$.coinsEarned").value(0));
        assertEquals(5, balance(defender));
    }

    @Test
    void leaderboardCountsDistinctOpponentDaysAndShowsTheViewersStanding() throws Exception {
        String path = "/api/battles/leaderboard";
        String asAttacker = "Bearer " + sessions.issue(attacker.toString());
        String asDefender = "Bearer " + sessions.issue(defender.toString());
        mvc.perform(get(path)).andExpect(status().isUnauthorized());
        mvc.perform(get(path).header("Authorization", asAttacker))
                .andExpect(status().isOk()).andExpect(jsonPath("$.leaders").isEmpty())
                .andExpect(jsonPath("$.standing").isEmpty());

        result("attackers");
        play(UUID.randomUUID(), attackRoster, "0042").andExpect(status().isOk());
        play(UUID.randomUUID(), attackRoster, "0042").andExpect(status().isOk());
        result("defenders");
        play(UUID.randomUUID(), attackRoster, "0042").andExpect(status().isOk());
        jdbc.update("UPDATE app_users SET display_name = 'private@example.test' WHERE id = ?", defender);

        mvc.perform(get(path).header("Authorization", asDefender))
                .andExpect(status().isOk()).andExpect(jsonPath("$.leaders.length()").value(2))
                .andExpect(jsonPath("$.leaders[0].rank").value(1))
                .andExpect(jsonPath("$.leaders[1].rank").value(1))
                .andExpect(jsonPath("$.standing.displayName").value("Dungeon player"))
                .andExpect(jsonPath("$.standing.wins").value(1));

        jdbc.update("UPDATE multiplayer_battles SET reward_day = reward_day - 1, rematch_at = NULL");
        result("attackers");
        play(UUID.randomUUID(), attackRoster, "0042").andExpect(status().isOk());
        mvc.perform(get(path).header("Authorization", asAttacker))
                .andExpect(status().isOk()).andExpect(jsonPath("$.standing.rank").value(1))
                .andExpect(jsonPath("$.standing.wins").value(2))
                .andExpect(jsonPath("$.leaders[1].rank").value(2));
    }

    @Test
    void leaderboardCountsEveryRandomWinAlongsideCappedRaidWins() throws Exception {
        result("attackers");
        play(UUID.randomUUID(), attackRoster, "0042").andExpect(status().isOk());
        play(UUID.randomUUID(), attackRoster, "0042").andExpect(status().isOk());
        play(UUID.randomUUID(), attackRoster, null).andExpect(status().isOk());
        play(UUID.randomUUID(), attackRoster, null).andExpect(status().isOk());

        result("defenders");
        play(UUID.randomUUID(), attackRoster, null).andExpect(status().isOk());
        play(UUID.randomUUID(), attackRoster, null).andExpect(status().isOk());
        result("draw");
        play(UUID.randomUUID(), attackRoster, null).andExpect(status().isOk());

        mvc.perform(get("/api/battles/leaderboard")
                        .header("Authorization", "Bearer " + sessions.issue(attacker.toString())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.standing.rank").value(1))
                .andExpect(jsonPath("$.standing.wins").value(3))
                .andExpect(jsonPath("$.standing.raidWins").value(1))
                .andExpect(jsonPath("$.standing.randomWins").value(2))
                .andExpect(jsonPath("$.leaders[1].wins").value(2))
                .andExpect(jsonPath("$.leaders[1].raidWins").value(0))
                .andExpect(jsonPath("$.leaders[1].randomWins").value(2));
    }

    private ResultActions defenseSummary(UUID user) throws Exception {
        return mvc.perform(get("/api/battles/defense")
                .header("Authorization", "Bearer " + sessions.issue(user.toString())))
                .andExpect(status().isOk());
    }

    private void setDefense(UUID roster) {
        jdbc.update("UPDATE app_users SET active_defense_roster_id = ? WHERE id = ?", roster, defender);
    }

    @Test
    void realEngineReturnsOrderedSnapshotsWithoutChangingTheInitialHealth() {
        RosterMember warrior = new RosterMember(UUID.randomUUID(), "Oak", "Warrior", "");
        RosterMember mage = new RosterMember(UUID.randomUUID(), "Fern", "Mage", "");
        var replay = new BattleEngine().simulate(List.of(warrior), List.of(mage), new Random(4));
        assertEquals("attackers", replay.turns().getFirst().team());
        assertEquals(warrior.id(), replay.turns().getFirst().actorId());
        assertEquals(18, replay.startingTeams().defenders().getFirst().hp());
        assertNotEquals(18, replay.turns().getFirst().teams().defenders().getFirst().hp());
    }

    private void result(String winner) {
        given(engine.simulate(anyList(), anyList())).willReturn(new BattleEngine.Replay(
                new BattleEngine.Teams(List.of(), List.of()), List.of(), winner));
    }

    private UUID player(String name, String code) {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO app_users (id, display_name, avatar_url, friend_code) VALUES (?, ?, ?, ?)",
                id, name, "https://example.test/avatar.png", code);
        return id;
    }

    private UUID roster(UUID owner, String purpose) {
        UUID roster = UUID.randomUUID();
        UUID guardian = UUID.randomUUID();
        jdbc.update("INSERT INTO guardians (id, owner_user_id, name, class_name, art_url) VALUES (?, ?, 'Oak', 'Warrior', '')",
                guardian, owner);
        jdbc.update("INSERT INTO rosters (id, owner_user_id, roster_type, roster_purpose) VALUES (?, ?, 'saved', ?)",
                roster, owner, purpose);
        jdbc.update("INSERT INTO roster_members (roster_id, owner_user_id, slot_number, guardian_id) VALUES (?, ?, 1, ?)",
                roster, owner, guardian);
        return roster;
    }

    private int balance(UUID player) {
        return jdbc.queryForObject("SELECT coin_balance FROM app_users WHERE id = ?", Integer.class, player);
    }

    private ResultActions play(UUID request, UUID roster, String code) throws Exception {
        String content = "{\"requestId\":\"" + request + "\",\"rosterId\":\"" + roster + "\""
                + (code == null ? "" : ",\"friendCode\":\"" + code + "\"") + "}";
        return mvc.perform(post("/api/battles").header("Authorization", "Bearer " + sessions.issue(attacker.toString()))
                .contentType(MediaType.APPLICATION_JSON).content(content));
    }
}
