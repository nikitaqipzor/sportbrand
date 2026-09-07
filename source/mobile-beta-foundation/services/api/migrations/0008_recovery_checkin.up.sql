-- 0008_recovery_checkin: the recovery check-in (Э4, storage half).
--
-- This is the input the readiness domain reads: five answers a person gives
-- about their own morning, plus their own words. Three rules shape the table.
--
--   1. **Only answers are stored.** There is no score column and no band
--      column on purpose. A stored score is a second source of truth: the day
--      the formula is corrected, old rows would keep showing numbers the app
--      can no longer explain, and the product rule here is that every number
--      on a screen can be taken apart. What a person answered is a fact; what
--      it means is a calculation, and it lives in internal/readiness.
--
--   2. **One morning per day.** The unique index — not application code — is
--      what makes answering twice a correction rather than a second life. A
--      client retrying a request whose answer it never saw must not create a
--      duplicate day.
--
--   3. **The day comes from the client.** A check-in filled at 00:30 belongs
--      to the day the person says it does, and only their device knows their
--      clock. The server stores the date it was given and never derives one.
--
-- Nothing here is a diagnosis and nothing here is a measurement. These are
-- five statements someone made about themselves, and the app never pretends
-- otherwise.
CREATE TABLE recovery_checkin (
    id            uuid PRIMARY KEY,
    user_id       uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    checkin_date  date NOT NULL,

    -- Сон в часах: единственный ответ, который человек знает точно.
    sleep_hours   numeric(4, 2) NOT NULL CHECK (sleep_hours >= 0 AND sleep_hours <= 24),
    -- Остальное — шкала 1–5. Подписи ступеней живут на клиенте: голое число
    -- каждый толкует по-своему.
    sleep_quality integer NOT NULL CHECK (sleep_quality BETWEEN 1 AND 5),
    energy        integer NOT NULL CHECK (energy BETWEEN 1 AND 5),
    stress        integer NOT NULL CHECK (stress BETWEEN 1 AND 5),
    soreness      integer NOT NULL CHECK (soreness BETWEEN 1 AND 5),

    -- Свободный текст словами самого человека. Ничего его не разбирает.
    note          text NOT NULL DEFAULT '' CHECK (char_length(note) <= 500),

    created_at    timestamptz NOT NULL DEFAULT now(),
    updated_at    timestamptz NOT NULL DEFAULT now(),

    CONSTRAINT recovery_checkin_one_per_day UNIQUE (user_id, checkin_date)
);

-- Лента «последние утра» читается по этому индексу: newest first для одного
-- человека.
CREATE INDEX recovery_checkin_user_date_idx ON recovery_checkin (user_id, checkin_date DESC);
