ALTER TABLE app_users
    ADD COLUMN friend_code TEXT UNIQUE CHECK (friend_code ~ '^[0-9]{4}$'),
    ADD COLUMN active_defense_roster_id UUID,
    ADD CONSTRAINT app_users_active_defense_owner_fk
        FOREIGN KEY (active_defense_roster_id, id) REFERENCES rosters (id, owner_user_id)
        ON DELETE SET NULL (active_defense_roster_id);

WITH numbered_users AS (
    SELECT id, row_number() OVER (ORDER BY id) AS position FROM app_users
), shuffled_codes AS (
    SELECT lpad(code::text, 4, '0') AS friend_code,
           row_number() OVER (ORDER BY random()) AS position
    FROM generate_series(0, 9999) AS code
)
UPDATE app_users users
SET friend_code = codes.friend_code
FROM numbered_users numbered
JOIN shuffled_codes codes USING (position)
WHERE users.id = numbered.id;

ALTER TABLE app_users ALTER COLUMN friend_code SET NOT NULL;

CREATE FUNCTION assign_friend_code() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    -- Serialize automatic allocations so two sign-ups cannot receive the same code.
    PERFORM pg_advisory_xact_lock(52104, 7);
    SELECT candidate.code INTO NEW.friend_code
    FROM (
        SELECT lpad(number::text, 4, '0') AS code
        FROM generate_series(0, 9999) AS number
    ) candidate
    WHERE NOT EXISTS (SELECT 1 FROM app_users WHERE friend_code = candidate.code)
    ORDER BY random()
    LIMIT 1;
    IF NEW.friend_code IS NULL THEN
        RAISE EXCEPTION 'No friend codes are available';
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER app_users_assign_friend_code
    BEFORE INSERT ON app_users FOR EACH ROW
    WHEN (NEW.friend_code IS NULL)
    EXECUTE FUNCTION assign_friend_code();
