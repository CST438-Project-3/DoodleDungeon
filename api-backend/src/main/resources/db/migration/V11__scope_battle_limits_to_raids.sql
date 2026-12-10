-- Earlier battles did not record their mode. Preserve their existing raid reward limits.
ALTER TABLE multiplayer_battles ADD COLUMN is_raid BOOLEAN NOT NULL DEFAULT TRUE;

DROP INDEX multiplayer_battles_paid_win_per_day;

CREATE UNIQUE INDEX multiplayer_battles_paid_raid_win_per_day
    ON multiplayer_battles (attacker_id, defender_id, reward_day)
    WHERE is_raid AND attacker_coins > 0;
