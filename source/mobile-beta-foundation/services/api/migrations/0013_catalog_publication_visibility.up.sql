-- Catalog publication is the athlete-facing visibility switch. Review and
-- media statuses remain independent workflow metadata and may still be draft.
ALTER TABLE exercise DROP CONSTRAINT IF EXISTS exercise_publication_requires_approvals;
ALTER TABLE exercise DROP COLUMN is_published;
ALTER TABLE exercise ADD COLUMN is_published boolean NOT NULL
    GENERATED ALWAYS AS (publication_status = 'published') STORED;

