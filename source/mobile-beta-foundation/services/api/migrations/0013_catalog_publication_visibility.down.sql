ALTER TABLE exercise DROP COLUMN is_published;
ALTER TABLE exercise ADD COLUMN is_published boolean NOT NULL
    GENERATED ALWAYS AS (publication_status = 'published'
                         AND review_status = 'approved'
                         AND media_status = 'approved') STORED;
ALTER TABLE exercise ADD CONSTRAINT exercise_publication_requires_approvals
    CHECK (publication_status <> 'published'
           OR (review_status = 'approved' AND media_status = 'approved'));
