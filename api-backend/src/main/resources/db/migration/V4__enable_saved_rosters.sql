ALTER TABLE rosters
    DROP CONSTRAINT rosters_roster_type_check,
    ADD CONSTRAINT rosters_roster_type_check
        CHECK (roster_type IN ('defense', 'raid', 'saved'));

ALTER TABLE guardians
    ADD CONSTRAINT guardians_id_owner_unique UNIQUE (id, owner_user_id);

ALTER TABLE roster_members
    ADD COLUMN owner_user_id UUID;

UPDATE roster_members members
SET owner_user_id = rosters.owner_user_id
FROM rosters
WHERE rosters.id = members.roster_id;

ALTER TABLE roster_members
    ALTER COLUMN owner_user_id SET NOT NULL,
    ADD CONSTRAINT roster_members_roster_owner_fk
        FOREIGN KEY (roster_id, owner_user_id)
        REFERENCES rosters (id, owner_user_id) ON DELETE CASCADE,
    ADD CONSTRAINT roster_members_guardian_owner_fk
        FOREIGN KEY (guardian_id, owner_user_id)
        REFERENCES guardians (id, owner_user_id) ON DELETE CASCADE;
