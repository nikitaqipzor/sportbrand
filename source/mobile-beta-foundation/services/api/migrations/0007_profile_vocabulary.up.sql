-- 0007_profile_vocabulary: the words the onboarding needs in order to ask.
--
-- Migration 0006 built the profile domain on the existing dictionary and seeded
-- one new kind, 'training_goal'. Running it against a real database showed the
-- hole that left: the sports and body-part vocabularies are written by the
-- content import, so what the onboarding could offer depended on which
-- exercises happened to be imported. With the starter set loaded, the sports
-- screen offered exactly one option ('strength') and the injuries screen no
-- joints at all — no knee, no shoulder, the two things people actually report.
--
-- That is the wrong dependency. Which sports a person practises and which
-- joints can hurt are product vocabulary, like the goals: they exist before any
-- exercise is imported and they do not shrink when an import is narrow. So they
-- are seeded here, in the same table and served by the same endpoint.
--
-- ON CONFLICT DO NOTHING throughout: where the import already wrote a code, its
-- names win. This migration adds words, it never renames them.

-- ---------------------------------------------------------------------------
-- Sports. The application is multi-sport by design, and a person is entitled to
-- say they swim long before the app can log a swim. The sports screen says
-- plainly that only the gym is covered so far, which is exactly why the answer
-- must be recordable: an unanswerable question is worse than an honest "not yet".
-- ---------------------------------------------------------------------------
INSERT INTO exercise_code (kind, code, name_ru, name_en, sort_order) VALUES
    ('sport', 'strength',      'Тренажёрный зал', 'Gym',           1),
    ('sport', 'swimming',      'Плавание',        'Swimming',      2),
    ('sport', 'cycling',       'Велосипед',       'Cycling',       3),
    ('sport', 'basketball',    'Баскетбол',       'Basketball',    4),
    ('sport', 'running',       'Бег',             'Running',       5),
    ('sport', 'football',      'Футбол',          'Football',      6),
    ('sport', 'tennis',        'Теннис',          'Tennis',        7),
    ('sport', 'martial-arts',  'Единоборства',    'Martial arts',  8),
    ('sport', 'yoga',          'Йога',            'Yoga',          9),
    ('sport', 'other-sport',   'Другое',          'Other',        99)
ON CONFLICT (kind, code) DO NOTHING;

-- ---------------------------------------------------------------------------
-- Joints. A restriction is coded as a muscle or a joint, and the joint half was
-- empty. These are body parts, not diagnoses: the row records where it hurts,
-- and nothing in the system turns that into a medical claim.
-- ---------------------------------------------------------------------------
INSERT INTO exercise_code (kind, code, name_ru, name_en, sort_order) VALUES
    ('joint', 'neck',           'Шея',                  'Neck',            1),
    ('joint', 'shoulder',       'Плечо',                'Shoulder',        2),
    ('joint', 'elbow',          'Локоть',               'Elbow',           3),
    ('joint', 'wrist',          'Запястье',             'Wrist',           4),
    ('joint', 'thoracic-spine', 'Грудной отдел спины',  'Thoracic spine',  5),
    ('joint', 'lower-back',     'Поясница',             'Lower back',      6),
    ('joint', 'hip',            'Тазобедренный сустав', 'Hip',             7),
    ('joint', 'knee',           'Колено',               'Knee',            8),
    ('joint', 'ankle',          'Голеностоп',           'Ankle',           9),
    ('joint', 'foot',           'Стопа',                'Foot',           10)
ON CONFLICT (kind, code) DO NOTHING;
