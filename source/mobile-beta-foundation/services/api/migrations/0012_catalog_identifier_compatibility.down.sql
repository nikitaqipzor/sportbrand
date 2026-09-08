ALTER TABLE exercise_code DROP CONSTRAINT IF EXISTS exercise_code_code_check;
ALTER TABLE exercise_code ADD CONSTRAINT exercise_code_code_check
    CHECK (code ~ '^[a-z0-9]+(?:[-_][a-z0-9]+)*$' AND char_length(code) <= 64);
ALTER TABLE exercise DROP CONSTRAINT IF EXISTS exercise_id_check;
ALTER TABLE exercise ADD CONSTRAINT exercise_id_check
    CHECK (id ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' AND char_length(id) BETWEEN 1 AND 64);
ALTER TABLE exercise DROP CONSTRAINT IF EXISTS exercise_slug_check;
ALTER TABLE exercise ADD CONSTRAINT exercise_slug_check
    CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' AND char_length(slug) BETWEEN 1 AND 96);
