ALTER TABLE user_shop_items ADD COLUMN equip_slot TEXT NOT NULL DEFAULT 'guardian-frame';

DROP INDEX IF EXISTS user_shop_items_one_equipped_idx;

CREATE UNIQUE INDEX user_shop_items_one_per_slot_idx
    ON user_shop_items (user_id, equip_slot)
    WHERE equipped;
