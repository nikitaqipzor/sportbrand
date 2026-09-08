import type { ReadinessBand, ReadinessComponentKey } from "@athletica/api-client";

/**
 * Слова, которыми приложение говорит о готовности.
 *
 * Голое число человек толкует как угодно, поэтому каждая ступень шкалы
 * подписана, у каждого слагаемого есть название, а у каждой полосы — прямое
 * указание, что делать. Ни одна из этих подписей не является медицинским
 * утверждением: это пересказ того, что человек сам ответил.
 */

export const SCALE_MIN = 1;
export const SCALE_MAX = 5;

/** Подписи шкал. Ключ — ответ, значение — что он означает. */
export const SLEEP_QUALITY_LABELS: Record<number, string> = {
  1: "Совсем не выспался",
  2: "Спал плохо",
  3: "Так себе",
  4: "Нормально",
  5: "Отлично выспался"
};

export const ENERGY_LABELS: Record<number, string> = {
  1: "Сил нет",
  2: "Мало сил",
  3: "Средне",
  4: "Бодро",
  5: "Полон сил"
};

export const STRESS_LABELS: Record<number, string> = {
  1: "Спокойно",
  2: "Немного напряжён",
  3: "Заметный стресс",
  4: "Тяжёлый день",
  5: "На пределе"
};

export const SORENESS_LABELS: Record<number, string> = {
  1: "Ничего не болит",
  2: "Лёгкая крепатура",
  3: "Мышцы заметно ноют",
  4: "Больно двигаться",
  5: "Больно даже без нагрузки"
};

export const COMPONENT_LABELS: Record<ReadinessComponentKey, string> = {
  sleepDuration: "Сколько спал",
  sleepQuality: "Качество сна",
  energy: "Силы",
  stress: "Стресс",
  soreness: "Болезненность"
};

/** Что полоса означает для сегодняшней тренировки. */
export const BAND_TITLES: Record<ReadinessBand, string> = {
  full: "Полная нагрузка",
  steady: "Обычная тренировка",
  easier: "Полегче обычного",
  light: "Лёгкая сессия",
  rest: "Сегодня отдых"
};

export const BAND_EXPLANATIONS: Record<ReadinessBand, string> = {
  full: "Ответы говорят, что вы восстановились. Работайте как планировали.",
  steady: "Обычный день. Ничего особенного и никакого героизма.",
  easier: "Снизили вес и убрали часть подходов — на сегодня этого достаточно.",
  light: "Оставили лёгкую работу: техника и объём вместо весов.",
  rest: "Сегодня лучше не нагружаться. Это не «поменьше», а отдых."
};

/** Почему полосу опустил один ответ, а не общий балл. */
export const CAP_EXPLANATIONS: Record<string, string> = {
  sleepDuration: "Решил недосып: остальные ответы его не перевешивают.",
  soreness: "Решила боль: тренироваться через неё нельзя, даже когда всё остальное в порядке.",
  energy: "Решило отсутствие сил.",
  stress: "Решил стресс."
};

/** Ответ на шкале в слова; неизвестное значение остаётся числом, а не выдумкой. */
export function labelFor(labels: Record<number, string>, answer: number): string {
  return labels[answer] ?? `${answer} из ${SCALE_MAX}`;
}
