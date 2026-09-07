-- 0011_nutrition: питание (экран 9).
--
-- Прототип показывал здесь «1 840 из 2 650 ккал», полоски белков-жиров-
-- углеводов с целями 190/75/280 и кнопку «Добавить через AI». Цель дня не
-- считал никто, макросы тоже, а парсера еды не существует. Всё это было бы
-- выдумкой того же рода, что «готовность 78».
--
-- База продуктов у проекта тоже отсутствует, и придумывать калорийность
-- «творога 5%» сервер не вправе. Поэтому человек записывает то, что съел, и —
-- если знает — числа с упаковки. Не знает: запись всё равно сохранится, а
-- сводка честно скажет, по скольким приёмам она сложена.
CREATE TABLE meal_entry (
    id         uuid PRIMARY KEY,
    user_id    uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,

    -- Локальный день человека: его присылает клиент.
    entry_date date NOT NULL,
    -- Приём пищи. Закрытый список: экран группирует записи по нему.
    slot       text NOT NULL CHECK (slot IN ('breakfast', 'lunch', 'dinner', 'snack')),

    -- Что съели, словами самого человека. Единственное обязательное поле.
    title      text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 200),

    -- Числа с упаковки. NULL значит «не знаю» и рисуется прочерком, а не нулём:
    -- ноль калорий — это утверждение, и почти всегда ложное.
    kcal       integer CHECK (kcal BETWEEN 0 AND 10000),
    protein_g  numeric(6, 1) CHECK (protein_g >= 0 AND protein_g <= 1000),
    fat_g      numeric(6, 1) CHECK (fat_g >= 0 AND fat_g <= 1000),
    carbs_g    numeric(6, 1) CHECK (carbs_g >= 0 AND carbs_g <= 1000),

    note       text NOT NULL DEFAULT '' CHECK (char_length(note) <= 500),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX meal_entry_user_date_idx ON meal_entry (user_id, entry_date DESC, created_at);

-- ---------------------------------------------------------------------------
-- Вода: одна строка на день, потому что это счётчик, а не список событий.
-- Человек добавляет стакан за стаканом, и хранить двадцать строк по 250 мл
-- значит хранить не то, что он хочет увидеть.
-- ---------------------------------------------------------------------------
CREATE TABLE hydration_day (
    user_id    uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    entry_date date NOT NULL,
    water_ml   integer NOT NULL DEFAULT 0 CHECK (water_ml BETWEEN 0 AND 20000),
    updated_at timestamptz NOT NULL DEFAULT now(),

    PRIMARY KEY (user_id, entry_date)
);
