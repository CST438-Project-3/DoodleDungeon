ALTER TABLE rosters
    ADD COLUMN roster_purpose TEXT NOT NULL DEFAULT 'attacking',
    ADD CONSTRAINT rosters_purpose_check CHECK (roster_purpose IN ('attacking', 'defending'));
