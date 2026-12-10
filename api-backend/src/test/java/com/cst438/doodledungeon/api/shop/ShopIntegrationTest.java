package com.cst438.doodledungeon.api.shop;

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

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(classes = com.cst438.doodledungeon.api.DoodleDungeonApiApplication.class,
        properties = {"spring.flyway.enabled=true", "app.jwt-secret=test-only-secret-at-least-32-characters-long"})
@AutoConfigureMockMvc(addFilters = false)
@Testcontainers
class ShopIntegrationTest {
    private static final UUID USER_ID = UUID.fromString("c4d57482-87ca-4f68-93d5-25b7a9d918e5");
    private static final UUID BATTLE_ID = UUID.fromString("11111111-2222-4333-8444-555555555555");
    private static final UUID SECOND_BATTLE_ID = UUID.fromString("21111111-2222-4333-8444-555555555555");
    private static final UUID THIRD_BATTLE_ID = UUID.fromString("31111111-2222-4333-8444-555555555555");

    @Container
    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:17-alpine")
            .withDatabaseName("doodledungeon_shop_test")
            .withUsername("test_user")
            .withPassword("test_password");

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @DynamicPropertySource
    static void configureDatabase(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
    }

    @BeforeEach
    void resetUser() {
        jdbcTemplate.update("DELETE FROM app_users");
        jdbcTemplate.update("INSERT INTO app_users (id, email) VALUES (?, ?)", USER_ID, "player@example.com");
    }

    @Test
    void winningBattlePaysOnceAndPurchasedFrameCanBeEquipped() throws Exception {
        mockMvc.perform(get("/api/shop").principal(() -> USER_ID.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.coinBalance").value(0))
                .andExpect(jsonPath("$.items[0].owned").value(false));

        reward(BATTLE_ID)
                .andExpect(jsonPath("$.coinsAwarded").value(10))
                .andExpect(jsonPath("$.coinBalance").value(10));
        reward(BATTLE_ID)
                .andExpect(jsonPath("$.coinsAwarded").value(0))
                .andExpect(jsonPath("$.coinBalance").value(10));

        mockMvc.perform(post("/api/shop/items/moss-frame/purchase")
                        .principal(() -> USER_ID.toString()))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value("Not enough coins to buy this item."));

        reward(SECOND_BATTLE_ID);
        reward(THIRD_BATTLE_ID);

        mockMvc.perform(post("/api/shop/items/moss-frame/purchase")
                        .principal(() -> USER_ID.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.coinBalance").value(5))
                .andExpect(jsonPath("$.items[0].owned").value(true))
                .andExpect(jsonPath("$.items[0].equipped").value(false));

        mockMvc.perform(post("/api/shop/items/moss-frame/equip")
                        .principal(() -> USER_ID.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].equipped").value(true));

        mockMvc.perform(post("/api/shop/items/moss-frame/purchase")
                        .principal(() -> USER_ID.toString()))
                .andExpect(status().isConflict());
    }

    @Test
    void shopRequiresAuthenticationAndCannotEquipUnownedItems() throws Exception {
        mockMvc.perform(get("/api/shop"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/shop/items/moss-frame/equip")
                        .principal(() -> USER_ID.toString()))
                .andExpect(status().isNotFound());
    }

    @Test
    void gearInDifferentSlotsStaysEquippedAndBrushesUnlockAtPurchase() throws Exception {
        jdbcTemplate.update("UPDATE app_users SET coin_balance = 200 WHERE id = ?", USER_ID);
        shopAction("moss-frame", "purchase").andExpect(status().isOk());
        shopAction("tide-frame", "purchase").andExpect(status().isOk());
        shopAction("ghost-avatar", "purchase").andExpect(status().isOk());
        shopAction("dungeon-palette", "purchase").andExpect(status().isOk());

        shopAction("moss-frame", "equip").andExpect(status().isOk());
        shopAction("ghost-avatar", "equip").andExpect(status().isOk());
        shopAction("tide-frame", "equip").andExpect(status().isOk());
        shopAction("dungeon-palette", "equip").andExpect(status().isBadRequest());
        assertEquals(java.util.List.of("ghost-avatar", "tide-frame"), equippedIds());

        shopAction("ghost-avatar", "unequip").andExpect(status().isOk());
        assertEquals(java.util.List.of("tide-frame"), equippedIds());
        shopAction("ghost-avatar", "equip").andExpect(status().isOk());
    }

    private java.util.List<String> equippedIds() {
        return jdbcTemplate.queryForList("""
                SELECT item_id FROM user_shop_items WHERE user_id = ? AND equipped ORDER BY item_id
                """, String.class, USER_ID);
    }

    private org.springframework.test.web.servlet.ResultActions shopAction(String id, String action) throws Exception {
        return mockMvc.perform(post("/api/shop/items/" + id + "/" + action).principal(() -> USER_ID.toString()));
    }

    private org.springframework.test.web.servlet.ResultActions reward(UUID battleId) throws Exception {
        return mockMvc.perform(post("/api/shop/rewards")
                .principal(() -> USER_ID.toString())
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"battleId\":\"" + battleId + "\"}"))
                .andExpect(status().isOk());
    }
}
