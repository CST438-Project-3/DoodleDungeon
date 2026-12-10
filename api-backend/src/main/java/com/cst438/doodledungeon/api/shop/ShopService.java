package com.cst438.doodledungeon.api.shop;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class ShopService {
    public static final int WIN_REWARD = 10;

    private static final List<CatalogItem> CATALOG = List.of(
            new CatalogItem("moss-frame", "Moss Frame", "A leafy green frame for guardian portraits.", 25, "#477b5c", "guardian-frame", null),
            new CatalogItem("ember-frame", "Ember Frame", "A warm frame from the dungeon forge.", 50, "#a65345", "guardian-frame", null),
            new CatalogItem("arcane-frame", "Arcane Frame", "A violet frame with a little magic.", 75, "#7656a8", "guardian-frame", null),
            new CatalogItem("tide-frame", "Tide Frame", "Deep blue with a hint of sea glass.", 30, "#256b8b", "guardian-frame", null),
            new CatalogItem("gold-frame", "Gold Frame", "A flash of brass around your art.", 40, "#aa761a", "guardian-frame", null),
            new CatalogItem("warrior-flair", "Iron Oath", "A shield badge for your Warriors.", 25, "#963d45", "flair-warrior", null),
            new CatalogItem("brawler-flair", "Forge Fist", "A fist badge for your Brawlers.", 25, "#925027", "flair-brawler", null),
            new CatalogItem("ranger-flair", "Treetop Scout", "A bow badge for your Rangers.", 25, "#326448", "flair-ranger", null),
            new CatalogItem("mage-flair", "Storm Sigil", "A lightning badge for your Mages.", 25, "#69469b", "flair-mage", null),
            new CatalogItem("copper-avatar-ring", "Copper Ring", "A copper rim around your profile picture.", 20, "#ad5737", "avatar-border", null),
            new CatalogItem("mint-avatar-ring", "Jade Ring", "A jade rim around your profile picture.", 20, "#32836b", "avatar-border", null),
            new CatalogItem("violet-avatar-ring", "Amethyst Ring", "An amethyst rim around your profile picture.", 25, "#7656a8", "avatar-border", null),
            new CatalogItem("ghost-avatar", "Candle Ghost", "A tiny ghost carrying a candle.", 35, "#584586", "avatar", "ghost"),
            new CatalogItem("frog-avatar", "Pond Knight", "A frog in a tiny knight’s helmet.", 35, "#34684f", "avatar", "frog"),
            new CatalogItem("moth-avatar", "Lantern Moth", "A moth drawn to the dungeon lanterns.", 40, "#905a28", "avatar", "moth"),
            new CatalogItem("dungeon-palette", "Treasure Inks", "Unlock gold, plum, and turquoise brushes.", 30, "#764497", "palette", null),
            new CatalogItem("moss-backdrop", "Mossy Ruins", "An old stone clearing for your rosters.", 30, "#dceadd", "roster-backdrop", "ruins"),
            new CatalogItem("moon-backdrop", "Moonlit Keep", "A quiet violet sky over your rosters.", 35, "#e6dff3", "roster-backdrop", "moon"),
            new CatalogItem("forge-backdrop", "Ember Forge", "A warm glow behind your rosters.", 35, "#f4e2cf", "roster-backdrop", "flame")
    );

    private final JdbcTemplate jdbc;

    public ShopService(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Transactional(readOnly = true)
    public ShopState getState(UUID userId) {
        int balance = balance(userId);
        Map<String, Boolean> inventory = jdbc.query("""
                SELECT item_id, equipped
                FROM user_shop_items
                WHERE user_id = ?
                """, rs -> {
            Map<String, Boolean> items = new java.util.HashMap<>();
            while (rs.next()) {
                items.put(rs.getString("item_id"), rs.getBoolean("equipped"));
            }
            return items;
        }, userId);

        List<ShopItem> items = CATALOG.stream()
                .map(item -> {
                    boolean owned = inventory.containsKey(item.id());
                    return new ShopItem(item.id(), item.name(), item.description(), item.price(),
                            item.frameColor(), owned, owned && inventory.get(item.id()), item.slot(), item.mark());
                })
                .toList();
        return new ShopState(balance, items);
    }

    @Transactional
    public BattleReward rewardWin(UUID userId, UUID battleId) {
        if (battleId == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Battle ID is required.");
        }
        lockUser(userId);
        int inserted = jdbc.update("""
                INSERT INTO coin_rewards (user_id, battle_id, amount)
                VALUES (?, ?, ?)
                ON CONFLICT (user_id, battle_id) DO NOTHING
                """, userId, battleId, WIN_REWARD);
        if (inserted == 1) {
            jdbc.update("UPDATE app_users SET coin_balance = coin_balance + ? WHERE id = ?",
                    WIN_REWARD, userId);
        }
        return new BattleReward(balance(userId), inserted == 1 ? WIN_REWARD : 0);
    }

    @Transactional
    public ShopState purchase(UUID userId, String itemId) {
        lockUser(userId);
        CatalogItem item = findItem(itemId);
        if (isOwned(userId, itemId)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "You already own this item.");
        }
        int updated = jdbc.update("""
                UPDATE app_users
                SET coin_balance = coin_balance - ?
                WHERE id = ? AND coin_balance >= ?
                """, item.price(), userId, item.price());
        if (updated == 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Not enough coins to buy this item.");
        }
        jdbc.update("INSERT INTO user_shop_items (user_id, item_id, equip_slot) VALUES (?, ?, ?)",
                userId, itemId, item.slot());
        return getState(userId);
    }

    @Transactional
    public ShopState equip(UUID userId, String itemId) {
        lockUser(userId);
        CatalogItem item = findOwnedItem(userId, itemId);
        if (item.slot().equals("palette")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Brush colors unlock at purchase.");
        }
        jdbc.update("UPDATE user_shop_items SET equipped = FALSE WHERE user_id = ? AND equip_slot = ? AND equipped",
                userId, item.slot());
        jdbc.update("UPDATE user_shop_items SET equipped = TRUE WHERE user_id = ? AND item_id = ?", userId, itemId);
        return getState(userId);
    }

    @Transactional
    public ShopState unequip(UUID userId, String itemId) {
        lockUser(userId);
        findOwnedItem(userId, itemId);
        jdbc.update("UPDATE user_shop_items SET equipped = FALSE WHERE user_id = ? AND item_id = ?", userId, itemId);
        return getState(userId);
    }

    private void lockUser(UUID userId) {
        List<UUID> users = jdbc.query("""
                SELECT id
                FROM app_users
                WHERE id = ?
                FOR UPDATE
                """, (rs, row) -> rs.getObject("id", UUID.class), userId);
        if (users.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Please sign in again.");
        }
    }

    private int balance(UUID userId) {
        List<Integer> balances = jdbc.query("""
                SELECT coin_balance
                FROM app_users
                WHERE id = ?
                """, (rs, row) -> rs.getInt("coin_balance"), userId);
        if (balances.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Please sign in again.");
        }
        return balances.getFirst();
    }

    private boolean isOwned(UUID userId, String itemId) {
        return Boolean.TRUE.equals(jdbc.queryForObject("""
                SELECT EXISTS (
                    SELECT 1 FROM user_shop_items WHERE user_id = ? AND item_id = ?
                )
                """, Boolean.class, userId, itemId));
    }

    private CatalogItem findItem(String itemId) {
        return CATALOG.stream()
                .filter(item -> item.id().equals(itemId))
                .findFirst()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Shop item not found."));
    }

    private CatalogItem findOwnedItem(UUID userId, String itemId) {
        CatalogItem item = findItem(itemId);
        if (!isOwned(userId, itemId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "You do not own this item.");
        }
        return item;
    }

    private record CatalogItem(String id, String name, String description, int price, String frameColor,
                               String slot, String mark) {
    }
}
