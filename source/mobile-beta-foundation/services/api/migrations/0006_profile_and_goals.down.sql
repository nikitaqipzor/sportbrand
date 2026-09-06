DROP TABLE IF EXISTS user_restriction;
DROP TABLE IF EXISTS user_sport;
DROP TABLE IF EXISTS user_goal;
DROP TABLE IF EXISTS user_profile;

-- The goal vocabulary goes with the tables that referenced it; anything a
-- content import added under this kind goes too, because the kind itself is
-- about to stop being representable.
DELETE FROM exercise_code WHERE kind = 'training_goal';

ALTER TABLE exercise_code DROP CONSTRAINT exercise_code_kind_check;
ALTER TABLE exercise_code ADD CONSTRAINT exercise_code_kind_check
    CHECK (kind IN ('sport', 'section', 'category', 'movement_pattern',
                    'equipment', 'muscle', 'joint', 'goal_tag',
                    'difficulty', 'laterality'));
