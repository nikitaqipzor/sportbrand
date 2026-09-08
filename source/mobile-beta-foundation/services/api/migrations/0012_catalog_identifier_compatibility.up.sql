-- The canonical exercise content uses immutable IDs such as exercise_0001
-- and contains a small number of machine codes longer than 64 characters.
-- Accept those source values instead of rewriting IDs at the API boundary.
ALTER TABLE exercise_code DROP CONSTRAINT IF EXISTS exercise_code_code_check;
ALTER TABLE exercise_code ADD CONSTRAINT exercise_code_code_check
    CHECK (code ~ '^[a-z0-9]+(?:[-_][a-z0-9]+)*$' AND char_length(code) <= 96);
ALTER TABLE exercise DROP CONSTRAINT IF EXISTS exercise_id_check;
ALTER TABLE exercise ADD CONSTRAINT exercise_id_check
    CHECK (id ~ '^[a-z0-9]+(?:[-_][a-z0-9]+)*$' AND char_length(id) BETWEEN 1 AND 96);
ALTER TABLE exercise DROP CONSTRAINT IF EXISTS exercise_slug_check;
ALTER TABLE exercise ADD CONSTRAINT exercise_slug_check
    CHECK (slug ~ '^[a-z0-9]+(?:[-_][a-z0-9]+)*$' AND char_length(slug) BETWEEN 1 AND 96);
