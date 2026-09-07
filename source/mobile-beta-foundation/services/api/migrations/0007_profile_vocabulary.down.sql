-- Removes only the words this migration added, and only those nobody chose.
--
-- Deleting the whole kind would take the content import's sports with it, and
-- deleting a code someone selected would either fail on the foreign key or
-- erase part of that person's profile. A rollback is not allowed to do either,
-- so a code in use simply stays: it is a word, and the word is still true.
DELETE FROM exercise_code
WHERE kind = 'sport'
  AND code IN ('swimming', 'cycling', 'basketball', 'running', 'football',
               'tennis', 'martial-arts', 'yoga', 'other-sport')
  AND NOT EXISTS (SELECT 1 FROM user_sport WHERE user_sport.sport_code = exercise_code.code)
  AND NOT EXISTS (SELECT 1 FROM exercise WHERE exercise.sport = exercise_code.code)
  AND NOT EXISTS (SELECT 1 FROM exercise_code_link
                  WHERE exercise_code_link.kind = exercise_code.kind
                    AND exercise_code_link.code = exercise_code.code);

DELETE FROM exercise_code
WHERE kind = 'joint'
  AND code IN ('neck', 'shoulder', 'elbow', 'wrist', 'thoracic-spine',
               'lower-back', 'hip', 'knee', 'ankle', 'foot')
  AND NOT EXISTS (SELECT 1 FROM user_restriction
                  WHERE user_restriction.body_kind = exercise_code.kind
                    AND user_restriction.body_code = exercise_code.code)
  AND NOT EXISTS (SELECT 1 FROM exercise_code_link
                  WHERE exercise_code_link.kind = exercise_code.kind
                    AND exercise_code_link.code = exercise_code.code);
