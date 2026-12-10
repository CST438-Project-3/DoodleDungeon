package com.cst438.doodledungeon.api.battle;

import com.cst438.doodledungeon.api.roster.RosterMember;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.ObjectMapper;

@Service
public class MultiplayerBattleService {
    private static final int ATTACKER_REWARD = 10;
    private static final int DEFENDER_REWARD = 5;
    private static final int LOSS_COOLDOWN_MINUTES = 2;

    public record Request(UUID requestId, UUID rosterId, String friendCode) {}
    public record Player(String displayName, String avatarUrl, List<RosterMember> members) {}
    public record Match(Player attacker, Player defender, BattleEngine.Replay replay, int attackerCoins,
                        int defenderCoins, String rematchAt) {}
    public record DefenseSummary(List<RosterMember> members, String since, long coinsEarned) {}

    private record Account(String name, String avatarUrl, UUID defenseRosterId) {}
    private final JdbcTemplate jdbc;
    private final ObjectMapper json;
    private final BattleEngine engine;
    private final Clock clock;

    @org.springframework.beans.factory.annotation.Autowired
    public MultiplayerBattleService(JdbcTemplate jdbc, ObjectMapper json, BattleEngine engine) {
        this(jdbc, json, engine, Clock.systemUTC());
    }

    MultiplayerBattleService(JdbcTemplate jdbc, ObjectMapper json, BattleEngine engine, Clock clock) {
        this.jdbc = jdbc;
        this.json = json;
        this.engine = engine;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public DefenseSummary defenseSummary(UUID defender) {
        return jdbc.query("""
                SELECT g.id, g.name, g.class_name, g.art_url, u.active_defense_since, u.active_defense_coins
                FROM app_users u
                JOIN rosters r ON r.id = u.active_defense_roster_id AND r.owner_user_id = u.id
                JOIN roster_members rm ON rm.roster_id = r.id AND rm.owner_user_id = u.id
                JOIN guardians g ON g.id = rm.guardian_id AND g.owner_user_id = u.id
                WHERE u.id = ? AND r.roster_type = 'saved' AND r.roster_purpose = 'defending'
                ORDER BY rm.slot_number
                """, rs -> {
            List<RosterMember> members = new ArrayList<>();
            if (!rs.next()) return new DefenseSummary(members, null, 0);
            OffsetDateTime since = rs.getObject("active_defense_since", OffsetDateTime.class);
            long coinsEarned = rs.getLong("active_defense_coins");
            do {
                members.add(new RosterMember(rs.getObject("id", UUID.class), rs.getString("name"),
                        rs.getString("class_name"), rs.getString("art_url")));
            } while (rs.next());
            return new DefenseSummary(members, since == null ? null : since.toString(), coinsEarned);
        }, defender);
    }

    @Transactional
    public Match play(UUID attacker, Request request) {
        if (request == null || request.requestId() == null || request.rosterId() == null
                || (request.friendCode() != null && !request.friendCode().matches("[0-9]{4}"))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose an attacking roster and a valid match.");
        }

        // A retry can arrive while the original request is still resolving.
        jdbc.queryForList("SELECT pg_advisory_xact_lock(hashtextextended(?, 0))",
                "multiplayer:" + attacker + ":" + request.requestId());
        List<String> previous = jdbc.queryForList("""
                SELECT replay::text FROM multiplayer_battles WHERE attacker_id = ? AND request_id = ?
                """, String.class, attacker, request.requestId());
        if (!previous.isEmpty()) return json.readValue(previous.getFirst(), Match.class);
        if (!Boolean.TRUE.equals(jdbc.queryForObject("SELECT EXISTS (SELECT 1 FROM app_users WHERE id = ?)",
                Boolean.class, attacker))) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Please sign in again.");
        }

        OffsetDateTime now = OffsetDateTime.now(clock).withOffsetSameInstant(ZoneOffset.UTC);
        UUID defender = findOpponent(attacker, request.friendCode(), now);
        // Wallet writes and repeat rewards for the same players use a consistent lock order.
        List<UUID> players = jdbc.queryForList("""
                SELECT id FROM app_users WHERE id IN (?, ?) ORDER BY id FOR UPDATE
                """, UUID.class, attacker, defender);
        if (!players.contains(attacker)) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Please sign in again.");
        if (!players.contains(defender)) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "That opponent is unavailable.");

        now = OffsetDateTime.now(clock).withOffsetSameInstant(ZoneOffset.UTC);
        List<OffsetDateTime> cooldown = jdbc.query("""
                SELECT rematch_at FROM multiplayer_battles
                WHERE attacker_id = ? AND defender_id = ? AND rematch_at > ?
                ORDER BY rematch_at DESC LIMIT 1
                """, (row, index) -> row.getObject("rematch_at", OffsetDateTime.class), attacker, defender, now);
        if (!cooldown.isEmpty()) {
            long seconds = Math.max(1, java.time.Duration.between(now, cooldown.getFirst()).toSeconds() + 1);
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,
                    "Wait " + seconds + " seconds before attacking this player again.");
        }

        Account source = account(attacker);
        Account target = account(defender);
        List<RosterMember> attackers = lineup(attacker, request.rosterId(), "attacking");
        List<RosterMember> defenders = lineup(defender, target.defenseRosterId(), "defending");
        if (attackers.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Select a saved attacking team with guardians.");
        }
        if (defenders.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "That opponent needs an active defense team.");
        }

        BattleEngine.Replay replay = engine.simulate(attackers, defenders);
        boolean alreadyPaid = replay.winner().equals("attackers") && Boolean.TRUE.equals(jdbc.queryForObject("""
                SELECT EXISTS (
                    SELECT 1 FROM multiplayer_battles
                    WHERE attacker_id = ? AND defender_id = ? AND reward_day = ? AND attacker_coins > 0
                )
                """, Boolean.class, attacker, defender, now.toLocalDate()));
        int attackerCoins = replay.winner().equals("attackers") && !alreadyPaid ? ATTACKER_REWARD : 0;
        int defenderCoins = replay.winner().equals("defenders") ? DEFENDER_REWARD : 0;
        OffsetDateTime rematchAt = defenderCoins > 0 ? now.plusMinutes(LOSS_COOLDOWN_MINUTES) : null;
        Match match = new Match(new Player(source.name(), source.avatarUrl(), attackers),
                new Player(target.name(), target.avatarUrl(), defenders), replay, attackerCoins, defenderCoins,
                rematchAt == null ? null : rematchAt.toString());

        jdbc.update("""
                INSERT INTO multiplayer_battles
                    (attacker_id, defender_id, request_id, reward_day, attacker_coins, rematch_at, replay)
                VALUES (?, ?, ?, ?, ?, ?, ?::jsonb)
                """, attacker, defender, request.requestId(), now.toLocalDate(), attackerCoins, rematchAt,
                json.writeValueAsString(match));
        addCoins(attacker, attackerCoins);
        if (defenderCoins > 0) {
            jdbc.update("""
                    UPDATE app_users
                    SET coin_balance = coin_balance + ?, active_defense_coins = active_defense_coins + ?
                    WHERE id = ?
                    """, defenderCoins, defenderCoins, defender);
        }
        return match;
    }

    private UUID findOpponent(UUID attacker, String friendCode, OffsetDateTime now) {
        List<UUID> candidates;
        if (friendCode != null) {
            candidates = jdbc.queryForList("SELECT id FROM app_users WHERE friend_code = ? AND id <> ?",
                    UUID.class, friendCode, attacker);
        } else {
            candidates = jdbc.queryForList("""
                    SELECT u.id
                    FROM app_users u
                    JOIN rosters r ON r.id = u.active_defense_roster_id AND r.owner_user_id = u.id
                    WHERE u.id <> ? AND r.roster_type = 'saved' AND r.roster_purpose = 'defending'
                      AND EXISTS (SELECT 1 FROM roster_members rm WHERE rm.roster_id = r.id)
                      AND NOT EXISTS (
                          SELECT 1 FROM multiplayer_battles b
                          WHERE b.attacker_id = ? AND b.defender_id = u.id AND b.rematch_at > ?
                      )
                    ORDER BY random() LIMIT 1
                    """, UUID.class, attacker, attacker, now);
        }

        if (candidates.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND, friendCode == null
                ? "No opponents are available. Try again later." : "No other player matches that friend code.");
        return candidates.getFirst();
    }

    private Account account(UUID id) {
        return jdbc.queryForObject("""
                SELECT display_name, avatar_url, active_defense_roster_id FROM app_users WHERE id = ?
                """, (row, index) -> new Account(row.getString("display_name"), row.getString("avatar_url"),
                row.getObject("active_defense_roster_id", UUID.class)), id);
    }

    private List<RosterMember> lineup(UUID owner, UUID roster, String purpose) {
        return jdbc.query("""
                SELECT g.id, g.name, g.class_name, g.art_url
                FROM rosters r
                JOIN roster_members rm ON rm.roster_id = r.id AND rm.owner_user_id = r.owner_user_id
                JOIN guardians g ON g.id = rm.guardian_id AND g.owner_user_id = r.owner_user_id
                WHERE r.id = ? AND r.owner_user_id = ? AND r.roster_type = 'saved' AND r.roster_purpose = ?
                ORDER BY rm.slot_number
                """, (row, index) -> new RosterMember(row.getObject("id", UUID.class),
                row.getString("name"), row.getString("class_name"), row.getString("art_url")), roster, owner, purpose);
    }

    private void addCoins(UUID player, int coins) {
        if (coins > 0) {
            jdbc.update("UPDATE app_users SET coin_balance = coin_balance + ? WHERE id = ?", coins, player);
        }
    }
}
