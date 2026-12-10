package com.cst438.doodledungeon.api.roster;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.cst438.doodledungeon.api.auth.SessionTokens;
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
import org.springframework.test.web.servlet.MockMvc;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;
import tools.jackson.databind.ObjectMapper;

@SpringBootTest(properties = {
        "features.rosters=true",
        "app.jwt-secret=test-only-secret-at-least-32-characters-long",
        "oauth.github.client-id=github-test", "oauth.github.client-secret=github-test-secret",
        "oauth.google.client-id=google-test", "oauth.google.client-secret=google-test-secret"
})
@AutoConfigureMockMvc
@Testcontainers
class RosterIntegrationTest {
    @Container
    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:17-alpine");

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;
    @Autowired SessionTokens tokens;
    @Autowired ObjectMapper json;

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry properties) {
        properties.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        properties.add("spring.datasource.username", POSTGRES::getUsername);
        properties.add("spring.datasource.password", POSTGRES::getPassword);
    }

    @BeforeEach
    void clearUsers() {
        jdbc.update("DELETE FROM app_users");
    }

    @Test
    void rosterCrudPersistsAndRemainsScopedToTheAuthenticatedOwner() throws Exception {
        UUID ownerId = newUser();
        UUID otherUserId = newUser();
        UUID guardianOne = guardian(ownerId, "Oak", "Mage");
        UUID guardianTwo = guardian(ownerId, "Pine", "Ranger");
        String ownerToken = token(ownerId);
        String otherToken = token(otherUserId);

        String created = mvc.perform(post("/api/user/rosters")
                        .header("Authorization", bearer(ownerToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"members\":[\"" + guardianOne + "\"]}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.userId").value(ownerId.toString()))
                .andExpect(jsonPath("$.members[0].id").value(guardianOne.toString()))
                .andExpect(jsonPath("$.members[0].name").value("Oak"))
                .andReturn().getResponse().getContentAsString();
        UUID rosterId = UUID.fromString(json.readTree(created).path("rosterId").asText());

        mvc.perform(get("/api/user/rosters").header("Authorization", bearer(ownerToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].rosterId").value(rosterId.toString()));
        mvc.perform(get("/api/user/rosters").header("Authorization", bearer(otherToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));
        mvc.perform(patch("/api/user/rosters/{rosterId}", rosterId)
                        .header("Authorization", bearer(otherToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"members\":[]}"))
                .andExpect(status().isNotFound());
        mvc.perform(put("/api/user/rosters/{rosterId}", rosterId)
                        .header("Authorization", bearer(otherToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"members\":[\"" + guardianTwo + "\"]}"))
                .andExpect(status().isNotFound());
        mvc.perform(delete("/api/user/rosters/{rosterId}", rosterId)
                        .header("Authorization", bearer(otherToken)))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/user/rosters").header("Authorization", bearer(ownerToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].members[0].id").value(guardianOne.toString()));

        mvc.perform(patch("/api/user/rosters/{rosterId}", rosterId)
                        .header("Authorization", bearer(ownerToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"members\":[\"" + guardianTwo + "\"]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.members[0].id").value(guardianTwo.toString()));
        mvc.perform(get("/api/user/rosters").header("Authorization", bearer(ownerToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].members[0].id").value(guardianTwo.toString()));
        assertEquals(1, jdbc.queryForObject(
                "SELECT count(*) FROM roster_members WHERE roster_id = ? AND guardian_id = ?",
                Integer.class, rosterId, guardianTwo));

        mvc.perform(delete("/api/user/rosters/{rosterId}", rosterId)
                        .header("Authorization", bearer(ownerToken)))
                .andExpect(status().isNoContent());
        mvc.perform(get("/api/user/rosters").header("Authorization", bearer(ownerToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void defendingPurposePersistsAndInvalidPurposeIsRejected() throws Exception {
        String authorization = bearer(token(newUser()));
        mvc.perform(post("/api/user/rosters")
                        .header("Authorization", authorization)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"members\":[],\"purpose\":\"unknown\"}"))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/user/rosters")
                        .header("Authorization", authorization)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"members\":[],\"purpose\":\"defending\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.purpose").value("defending"));
        mvc.perform(get("/api/user/rosters").header("Authorization", authorization))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].purpose").value("defending"));
    }

    @Test
    void friendCodeLoadsOnlyTheActiveDefenseAndClearsAfterDeletion() throws Exception {
        UUID defender = newUser();
        UUID attacker = newUser();
        UUID guardian = guardian(defender, "Lookout", "Ranger");
        String defenderAuth = bearer(token(defender));
        String attackerAuth = bearer(token(attacker));
        String code = jdbc.queryForObject("SELECT friend_code FROM app_users WHERE id = ?", String.class, defender);
        mvc.perform(get("/api/users/me").header("Authorization", defenderAuth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.friendCode").value(code));
        String response = mvc.perform(post("/api/user/rosters")
                        .header("Authorization", defenderAuth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"members\":[\"" + guardian + "\"],\"purpose\":\"defending\"}"))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        String roster = json.readTree(response).path("rosterId").asText();
        String lookup = "/api/user/rosters/friend-defense/" + code;
        String activate = "/api/user/rosters/" + roster + "/active-defense";
        mvc.perform(get(lookup).header("Authorization", attackerAuth)).andExpect(status().isNotFound());
        mvc.perform(put(activate).header("Authorization", attackerAuth)).andExpect(status().isNotFound());
        mvc.perform(put(activate).header("Authorization", defenderAuth)).andExpect(status().isNoContent());
        mvc.perform(get(lookup).header("Authorization", attackerAuth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.members[0].name").value("Lookout"))
                .andExpect(jsonPath("$.email").doesNotExist());
        mvc.perform(get(lookup).header("Authorization", defenderAuth)).andExpect(status().isNotFound());
        mvc.perform(delete("/api/user/rosters/" + roster).header("Authorization", defenderAuth))
                .andExpect(status().isNoContent());
        mvc.perform(get(lookup).header("Authorization", attackerAuth)).andExpect(status().isNotFound());
    }

    @Test
    void rejectsGuardiansOwnedByAnotherUserAndInvalidSelections() throws Exception {
        UUID ownerId = newUser();
        UUID otherUserId = newUser();
        UUID foreignGuardian = guardian(otherUserId, "Other", "Warrior");
        String ownerToken = token(ownerId);

        mvc.perform(post("/api/user/rosters")
                        .header("Authorization", bearer(ownerToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"members\":[\"" + foreignGuardian + "\"]}"))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/user/rosters")
                        .header("Authorization", bearer(ownerToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"members\":[\"" + foreignGuardian + "\",\"" + foreignGuardian + "\"]}"))
                .andExpect(status().isBadRequest());
        assertEquals(0, jdbc.queryForObject(
                "SELECT count(*) FROM rosters WHERE owner_user_id = ?", Integer.class, ownerId));
    }

    private UUID newUser() {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO app_users (id) VALUES (?)", id);
        return id;
    }

    private UUID guardian(UUID ownerId, String name, String guardianClass) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO guardians (id, owner_user_id, name, class_name, art_url)
                VALUES (?, ?, ?, ?, ?)
                """, id, ownerId, name, guardianClass, "https://example.test/" + name + ".png");
        return id;
    }

    private String token(UUID userId) {
        return tokens.issue(userId.toString());
    }

    private String bearer(String token) {
        return "Bearer " + token;
    }
}
