ALTER TABLE app_users
    ADD COLUMN coin_balance INTEGER NOT NULL DEFAULT 0
        CHECK (coin_balance >= 0);

CREATE TABLE user_shop_items (
    user_id UUID NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
    item_id TEXT NOT NULL,
    equipped BOOLEAN NOT NULL DEFAULT FALSE,
    purchased_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, item_id)
);

CREATE UNIQUE INDEX user_shop_items_one_equipped_idx
    ON user_shop_items (user_id)
    WHERE equipped;

CREATE TABLE coin_rewards (
    user_id UUID NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
    battle_id UUID NOT NULL,
    amount INTEGER NOT NULL CHECK (amount > 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, battle_id)
);
