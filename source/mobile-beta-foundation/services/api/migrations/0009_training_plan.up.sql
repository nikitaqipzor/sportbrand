-- 0009_training_plan: the weekly plan (экраны 5, 10, 11 и 12).
--
-- This is the structure the prototype drew and nothing filled: a week of
-- training days, each with its exercises, sets and rep range. Four rules shape
-- the schema.
--
--   1. **A plan is a template, a workout is a fact.** Nothing here records what
--      happened — that is what workouts and workout_sets are for. The plan says
--      what was intended; the log says what was done. Merging the two would
--      make "I skipped Thursday" unrepresentable.
--
--   2. **One active plan per person.** A partial unique index enforces it, not
--      application code. Archiving is how a plan ends: the row stays, because a
--      workout done last month was done against it.
--
--   3. **Exercises are catalogue rows.** plan_exercise references exercise by
--      the same immutable identifier the client already sends inside
--      clientMutationId. A second vocabulary would let a plan name an exercise
--      the log cannot.
--
--   4. **Nothing here is a load score.** The prototype showed "312 / 420" and
--      "баланс 92%" — numbers with no definition and no source. The schema
--      stores what a person can check: how many sets were planned, in what rep
--      range. Anything else the screen wants, it counts from the log.
CREATE TABLE training_plan (
    id          uuid PRIMARY KEY,
    user_id     uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    name        text NOT NULL DEFAULT '' CHECK (char_length(name) <= 120),
    -- How the plan came to be. 'template' is a starter week the app offered,
    -- 'custom' one the person built. It is descriptive only: the app never
    -- treats a generated plan as more authoritative than a hand-made one.
    origin      text NOT NULL DEFAULT 'custom' CHECK (origin IN ('template', 'custom')),
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now(),
    -- Set when the plan stops being the one in force. The row stays: sessions
    -- were done against it.
    archived_at timestamptz,
    is_active   boolean NOT NULL GENERATED ALWAYS AS (archived_at IS NULL) STORED
);

-- Одна действующая программа на человека. Инвариант держит индекс, а не код.
CREATE UNIQUE INDEX training_plan_one_active ON training_plan (user_id) WHERE is_active;
CREATE INDEX training_plan_user_idx ON training_plan (user_id, created_at DESC);

-- ---------------------------------------------------------------------------
-- Один день недели внутри программы.
--
-- weekday — ISO: понедельник 1, воскресенье 7. День отдыха представлен строкой
-- без вида активности, а не отсутствием строки: «в среду отдыхаем» — это
-- решение, и оно должно быть видно на экране недели, а не выводиться из
-- пустоты.
-- ---------------------------------------------------------------------------
CREATE TABLE plan_day (
    id         uuid PRIMARY KEY,
    plan_id    uuid NOT NULL REFERENCES training_plan (id) ON DELETE CASCADE,
    weekday    integer NOT NULL CHECK (weekday BETWEEN 1 AND 7),
    -- Вид активности — код из того же словаря 'sport', которым пользуется
    -- профиль. NULL означает день отдыха: строка есть, вида активности нет.
    --
    -- Внешний ключ здесь не украшение. Без него база принимала любую строку —
    -- «quidditch» в том числе, — тогда как in-memory реализация такой день
    -- отвергала. Конформанс-набор поймал это расхождение на первом же прогоне
    -- против настоящего PostgreSQL, и чинить его правильно здесь, а не
    -- проверкой в Go, которую вторая реализация обязана была бы повторить.
    sport_kind text GENERATED ALWAYS AS ('sport') STORED,
    sport_code text,
    title      text NOT NULL DEFAULT '' CHECK (char_length(title) <= 120),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),

    CONSTRAINT plan_day_one_per_weekday UNIQUE (plan_id, weekday),
    FOREIGN KEY (sport_kind, sport_code) REFERENCES exercise_code (kind, code)
);

CREATE INDEX plan_day_plan_idx ON plan_day (plan_id, weekday);

-- ---------------------------------------------------------------------------
-- Упражнение внутри дня.
--
-- Диапазон повторений хранится двумя числами, а не строкой «8–10»: экран
-- умеет их сравнить с тем, что человек сделал, а строку — нет.
-- ---------------------------------------------------------------------------
CREATE TABLE plan_exercise (
    id           uuid PRIMARY KEY,
    plan_day_id  uuid NOT NULL REFERENCES plan_day (id) ON DELETE CASCADE,
    exercise_id  text NOT NULL REFERENCES exercise (id),
    -- Порядок в списке. Уникален внутри дня, поэтому «поменять местами» —
    -- это перезапись всего дня, а не две правки, между которыми список
    -- побывал в невозможном состоянии.
    position     integer NOT NULL CHECK (position >= 1),
    target_sets  integer NOT NULL CHECK (target_sets BETWEEN 1 AND 20),
    rep_min      integer NOT NULL CHECK (rep_min BETWEEN 1 AND 100),
    rep_max      integer NOT NULL CHECK (rep_max BETWEEN 1 AND 100),
    note         text NOT NULL DEFAULT '' CHECK (char_length(note) <= 200),
    created_at   timestamptz NOT NULL DEFAULT now(),

    CONSTRAINT plan_exercise_range CHECK (rep_min <= rep_max),
    CONSTRAINT plan_exercise_position UNIQUE (plan_day_id, position) DEFERRABLE INITIALLY DEFERRED,
    CONSTRAINT plan_exercise_once_per_day UNIQUE (plan_day_id, exercise_id)
);

CREATE INDEX plan_exercise_day_idx ON plan_exercise (plan_day_id, position);
