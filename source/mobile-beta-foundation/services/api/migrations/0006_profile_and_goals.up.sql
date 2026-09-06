-- 0006_profile_and_goals: the "Профиль и цели" domain (Э4, server half).
--
-- It is what the onboarding of the prototype collects — the main goal, the
-- sports a person practises and the injuries they want taken into account —
-- plus the profile card behind screen 24. Four rules shape the schema:
--
--   1. **Everything here belongs to exactly one person.** Every table carries
--      user_id with `REFERENCES users (id) ON DELETE CASCADE`, so the day
--      account deletion lands, deleting the account deletes the goal history,
--      the sports and the injuries with it — there is no row that can outlive
--      the person it describes and no cleanup job to remember.
--
--   2. **Codes come from the dictionary that already exists.** Sports are
--      exercise_code rows of kind 'sport', body parts are 'muscle' and 'joint'
--      rows, all of them by foreign key. A second vocabulary for the same thing
--      is exactly how the catalogue and the profile would drift apart. The one
--      new kind is 'training_goal', which nothing had before.
--
--   3. **A goal is a history, not a column.** Changing the main goal closes the
--      current row and opens a new one, so "when did this person switch to
--      strength" has an answer. A partial unique index — not application code —
--      is what guarantees at most one open goal per person.
--
--   4. **A restriction is closed, never deleted.** `resolved_at` is what a
--      healed shoulder sets; the row stays, because a plan generated last month
--      was generated against it.
--
-- Nothing here is a diagnosis. `severity` is the number the athlete themselves
-- moved on a 1–5 scale and `note` is their own words; the server stores what a
-- person said and never interprets it.

-- ---------------------------------------------------------------------------
-- The eleventh dictionary: the main training goal.
--
-- It lives in exercise_code with every other machine code, so GET
-- /exercise-dictionaries serves it and the client builds the goal screen from
-- the server's vocabulary instead of five hard-coded strings. Unlike the other
-- ten it is product vocabulary rather than imported content, so it is seeded
-- here; `api seed-exercises` may still add to it.
-- ---------------------------------------------------------------------------
ALTER TABLE exercise_code DROP CONSTRAINT exercise_code_kind_check;
ALTER TABLE exercise_code ADD CONSTRAINT exercise_code_kind_check
    CHECK (kind IN ('sport', 'section', 'category', 'movement_pattern',
                    'equipment', 'muscle', 'joint', 'goal_tag',
                    'difficulty', 'laterality', 'training_goal'));

-- The five goals prototype screen 2 offers, verbatim.
INSERT INTO exercise_code (kind, code, name_ru, name_en, sort_order) VALUES
    ('training_goal', 'get-stronger',       'Стать сильнее',             'Get stronger',        1),
    ('training_goal', 'build-muscle',       'Набрать мышечную массу',    'Build muscle',        2),
    ('training_goal', 'improve-endurance',  'Улучшить выносливость',     'Improve endurance',   3),
    ('training_goal', 'prepare-for-event',  'Подготовиться к событию',   'Prepare for an event',4),
    ('training_goal', 'return-to-form',     'Вернуться в форму',         'Return to form',      5)
ON CONFLICT (kind, code) DO NOTHING;

-- ---------------------------------------------------------------------------
-- The profile card. One row per account, every field optional: the onboarding
-- may be skipped entirely and filled in months later, so "not stated" has to be
-- representable for each field independently.
-- ---------------------------------------------------------------------------
CREATE TABLE user_profile (
    user_id      uuid PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    display_name text NOT NULL DEFAULT '' CHECK (char_length(display_name) <= 100),

    -- Age is stated once, in one of two shapes. A person willing to give the
    -- day gives birth_date; one who will only say "36" gives an age, which is
    -- stored as the birth year it implies — an age is a number that is wrong
    -- again next year, and storing it as typed would silently rot.
    birth_date   date    CHECK (birth_date >= DATE '1900-01-01' AND birth_date <= DATE '2200-01-01'),
    birth_year   integer CHECK (birth_year BETWEEN 1900 AND 2200),
    CONSTRAINT user_profile_age_stated_once CHECK (birth_date IS NULL OR birth_year IS NULL),

    -- 'prefer_not_to_say' is a stated answer, distinct from NULL, which means
    -- the question was never reached.
    sex          text CHECK (sex IN ('female', 'male', 'other', 'prefer_not_to_say')),

    height_cm    numeric(4, 1) CHECK (height_cm BETWEEN 50 AND 260),
    weight_kg    numeric(5, 1) CHECK (weight_kg BETWEEN 20 AND 500),

    -- An IANA zone name. It is stored, never interpreted here.
    timezone     text NOT NULL DEFAULT '' CHECK (char_length(timezone) <= 64),
    -- What the client shows. The server always stores centimetres and
    -- kilograms; this is a display preference, not a unit of storage.
    units        text NOT NULL DEFAULT 'metric' CHECK (units IN ('metric', 'imperial')),

    created_at   timestamptz NOT NULL DEFAULT now(),
    updated_at   timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- The main goal, as a history. `ended_at IS NULL` is the one in force.
-- ---------------------------------------------------------------------------
CREATE TABLE user_goal (
    id         uuid PRIMARY KEY,
    user_id    uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    goal_code  text NOT NULL,
    goal_kind  text GENERATED ALWAYS AS ('training_goal') STORED,
    started_at timestamptz NOT NULL DEFAULT now(),
    ended_at   timestamptz,
    CONSTRAINT user_goal_window CHECK (ended_at IS NULL OR ended_at >= started_at),
    FOREIGN KEY (goal_kind, goal_code) REFERENCES exercise_code (kind, code)
);

-- At most one goal in force per person — a database guarantee, not a
-- read-then-write check in Go.
CREATE UNIQUE INDEX user_goal_one_in_force_idx ON user_goal (user_id) WHERE ended_at IS NULL;
CREATE INDEX user_goal_history_idx ON user_goal (user_id, started_at DESC, id DESC);

-- ---------------------------------------------------------------------------
-- Sports, with the priority the athlete gave them. The code is a 'sport' row of
-- exercise_code — the same dictionary the catalogue classifies exercises with,
-- so a sport the app can plan for and a sport a person can choose cannot drift
-- apart.
-- ---------------------------------------------------------------------------
CREATE TABLE user_sport (
    user_id    uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    sport_code text NOT NULL,
    sport_kind text GENERATED ALWAYS AS ('sport') STORED,
    priority   integer NOT NULL CHECK (priority BETWEEN 1 AND 20),
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, sport_code),
    FOREIGN KEY (sport_kind, sport_code) REFERENCES exercise_code (kind, code)
);

-- Two sports cannot share a rank: an ordered list is what the screen shows.
CREATE UNIQUE INDEX user_sport_priority_idx ON user_sport (user_id, priority);

-- ---------------------------------------------------------------------------
-- Injuries and problem areas. The most sensitive rows in the product.
--
-- `body_kind` is which dictionary the code comes from, so one composite foreign
-- key covers both a muscle ("левое плечо" is a deltoid) and a joint (a knee).
-- ---------------------------------------------------------------------------
CREATE TABLE user_restriction (
    id          uuid PRIMARY KEY,
    user_id     uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    body_kind   text NOT NULL CHECK (body_kind IN ('muscle', 'joint')),
    body_code   text NOT NULL,
    -- The prototype's tags are sided ("левое плечо"). 'unspecified' is the
    -- honest default for an area that has no left and right.
    side        text NOT NULL DEFAULT 'unspecified'
                CHECK (side IN ('left', 'right', 'both', 'unspecified')),
    -- The 1–5 the athlete themselves chose ("3/5" on the prototype tag). It is
    -- not a clinical grade and the server never derives one.
    severity    integer NOT NULL CHECK (severity BETWEEN 1 AND 5),
    -- Free text in the athlete's own words. Nothing parses it, nothing logs it.
    note        text NOT NULL DEFAULT '' CHECK (char_length(note) <= 500),

    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now(),
    -- Closing a restriction sets this. The row stays: a plan built last month
    -- was built against it, and a shoulder that hurt is part of the history.
    resolved_at timestamptz,
    is_active   boolean NOT NULL GENERATED ALWAYS AS (resolved_at IS NULL) STORED,

    FOREIGN KEY (body_kind, body_code) REFERENCES exercise_code (kind, code)
);

CREATE INDEX user_restriction_user_idx ON user_restriction (user_id, created_at DESC, id DESC);
CREATE INDEX user_restriction_active_idx ON user_restriction (user_id) WHERE is_active;
