-- 0010_sport_session: тренировки вне зала (экраны 17, 18, 19 и 22).
--
-- Приложение мультиспортивное с первого экрана онбординга: человек отмечает,
-- что плавает и ездит на велосипеде, — и до сих пор приложение ничего с этим
-- не делало. Эта таблица закрывает разрыв между обещанием и продуктом.
--
-- Главное решение — чего здесь НЕТ. Прототип показывал на этих экранах пульс
-- 132, мощность 168 Вт, каденс 88, скорость 28,4 км/ч и «зону 2». Ни одного
-- датчика у продукта нет (Health Connect — Фаза 5), то есть все эти числа
-- были бы выдуманы. Здесь хранится только то, что человек знает сам и вводит
-- руками: сколько занимался, сколько проплыл или проехал, насколько тяжело
-- это было и что он об этом думает.
--
-- Одна таблица на все виды спорта, а не три. Плавание, велосипед и баскетбол
-- отличаются не структурой записи, а тем, какие поля осмысленны: NULL здесь
-- честно значит «неприменимо или не указано», и экран каждого вида решает,
-- что спрашивать. Три почти одинаковые таблицы разошлись бы на первом же
-- четвёртом виде спорта.
CREATE TABLE sport_session (
    id           uuid PRIMARY KEY,
    user_id      uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,

    -- Вид спорта — код из того же словаря, что и в профиле и в плане.
    sport_kind   text GENERATED ALWAYS AS ('sport') STORED,
    sport_code   text NOT NULL,

    -- Локальный день человека: его присылает клиент, потому что только
    -- устройство знает часовой пояс своего владельца.
    session_date date NOT NULL,

    -- Длительность — единственное обязательное измерение: занятие, о котором
    -- неизвестно даже сколько оно длилось, ничего не сообщает.
    duration_min integer NOT NULL CHECK (duration_min BETWEEN 1 AND 1440),

    -- Субъективная тяжесть по шкале 1–10. Не физиологический показатель:
    -- это число человек выбрал сам, и подписи ступеней живут на клиенте.
    effort       integer CHECK (effort BETWEEN 1 AND 10),

    -- Дистанция в метрах: осмысленна для плавания и велосипеда, NULL для
    -- игровых видов. Метры, а не километры, чтобы бассейн на 650 м не
    -- превращался в 0,65 с потерей точности.
    distance_m   integer CHECK (distance_m BETWEEN 1 AND 1000000),
    -- Длина бассейна: без неё «20 отрезков» ничего не значит.
    pool_length_m integer CHECK (pool_length_m BETWEEN 5 AND 100),

    -- Броски: попадания и попытки. Точность не хранится — она считается из
    -- этих двух чисел, и хранить её значило бы завести второй источник истины.
    shots_made      integer CHECK (shots_made >= 0),
    shots_attempted integer CHECK (shots_attempted >= 0),

    note         text NOT NULL DEFAULT '' CHECK (char_length(note) <= 500),
    created_at   timestamptz NOT NULL DEFAULT now(),
    updated_at   timestamptz NOT NULL DEFAULT now(),

    -- Попаданий не может быть больше, чем попыток. Это не вопрос интерфейса:
    -- такая строка сделала бы точность больше ста процентов.
    CONSTRAINT sport_session_shots CHECK (
        (shots_made IS NULL AND shots_attempted IS NULL) OR
        (shots_made IS NOT NULL AND shots_attempted IS NOT NULL AND shots_made <= shots_attempted)
    ),
    FOREIGN KEY (sport_kind, sport_code) REFERENCES exercise_code (kind, code)
);

-- Лента и сводка читаются по одному индексу: свои занятия, свежие сверху.
CREATE INDEX sport_session_user_date_idx ON sport_session (user_id, session_date DESC, created_at DESC);
CREATE INDEX sport_session_user_sport_idx ON sport_session (user_id, sport_code, session_date DESC);
