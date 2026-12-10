ALTER TABLE app_users
    ADD COLUMN active_defense_since TIMESTAMPTZ,
    ADD COLUMN active_defense_coins BIGINT NOT NULL DEFAULT 0 CHECK (active_defense_coins >= 0);

CREATE FUNCTION track_active_defense_since() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.active_defense_roster_id IS DISTINCT FROM OLD.active_defense_roster_id THEN
        NEW.active_defense_since := CASE
            WHEN NEW.active_defense_roster_id IS NOT NULL THEN clock_timestamp()
            ELSE NULL
        END;
        NEW.active_defense_coins := 0;
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER track_active_defense_since
    BEFORE UPDATE OF active_defense_roster_id ON app_users
    FOR EACH ROW EXECUTE FUNCTION track_active_defense_since();
