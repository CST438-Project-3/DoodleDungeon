CREATE TABLE multiplayer_battles (
    attacker_id UUID NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
    defender_id UUID NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
    request_id UUID NOT NULL,
    reward_day DATE NOT NULL,
    attacker_coins INTEGER NOT NULL CHECK (attacker_coins IN (0, 10)),
    rematch_at TIMESTAMPTZ,
    replay JSONB NOT NULL,
    PRIMARY KEY (attacker_id, request_id),
    CHECK (attacker_id <> defender_id)
);

CREATE UNIQUE INDEX multiplayer_battles_paid_win_per_day
    ON multiplayer_battles (attacker_id, defender_id, reward_day)
    WHERE attacker_coins > 0;

CREATE INDEX multiplayer_battles_cooldown
    ON multiplayer_battles (attacker_id, defender_id, rematch_at)
    WHERE rematch_at IS NOT NULL;

CREATE INDEX multiplayer_battles_defender
    ON multiplayer_battles (defender_id);

ALTER TABLE multiplayer_battles ENABLE ROW LEVEL SECURITY;
