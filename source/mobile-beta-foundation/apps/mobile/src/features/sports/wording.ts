/**
 * Слова и правила экранов «вне зала».
 *
 * Каждый вид спорта спрашивает своё: у плавания есть дистанция и бассейн, у
 * велосипеда — дистанция, у игровых видов — броски. Общее у всех одно —
 * длительность. Ни пульса, ни мощности, ни зон здесь нет: датчиков у продукта
 * нет, и такие поля пришлось бы заполнять выдумкой.
 */

export type SportKey = "swimming" | "cycling" | "basketball";

export type SportForm = {
  key: SportKey;
  title: string;
  kicker: string;
  /** Спрашивать ли дистанцию и в каких единицах её вводит человек. */
  distance: "metres" | "kilometres" | null;
  pool: boolean;
  shots: boolean;
  /** Что приложение честно говорит о своих возможностях на этом экране. */
  limits: string;
};

export const SPORT_FORMS: Record<SportKey, SportForm> = {
  swimming: {
    key: "swimming",
    title: "Плавание",
    kicker: "БАССЕЙН",
    distance: "metres",
    pool: true,
    shots: false,
    limits: "Темп и пульс приложение не измеряет — датчиков нет. Запишите то, что знаете сами."
  },
  cycling: {
    key: "cycling",
    title: "Велосипед",
    kicker: "ВЕЛО",
    distance: "kilometres",
    pool: false,
    shots: false,
    limits: "Скорость, мощность и каденс приложение не измеряет. Дистанцию и время возьмите с велокомпьютера или из памяти."
  },
  basketball: {
    key: "basketball",
    title: "Баскетбол",
    kicker: "ПЛОЩАДКА",
    distance: null,
    pool: false,
    shots: true,
    limits: "Точность считается из ваших же двух чисел: попаданий и попыток."
  }
};

/** Подписи шкалы тяжести. Голое число от одного до десяти каждый толкует по-своему. */
export const EFFORT_LABELS: Record<number, string> = {
  1: "Совсем легко",
  2: "Очень легко",
  3: "Легко",
  4: "Умеренно",
  5: "Средне",
  6: "Заметно тяжело",
  7: "Тяжело",
  8: "Очень тяжело",
  9: "На пределе",
  10: "Максимум"
};

export const MIN_EFFORT = 1;
export const MAX_EFFORT = 10;

export function effortLabel(effort: number): string {
  return EFFORT_LABELS[effort] ?? `${effort} из ${MAX_EFFORT}`;
}

/**
 * Дистанция в метрах из того, что ввёл человек.
 *
 * Километры переводятся в метры здесь, один раз: хранение в метрах — решение
 * сервера, и экран не должен отправлять то одну единицу, то другую.
 * Возвращает null для пустого поля и NaN для мусора, чтобы «не указано» и
 * «указано неверно» не смешивались.
 */
export function distanceToMetres(raw: string, unit: "metres" | "kilometres"): number | null {
  const text = raw.trim().replace(",", ".");
  if (text === "") return null;
  const value = Number(text);
  if (!Number.isFinite(value) || value <= 0) return Number.NaN;
  return unit === "kilometres" ? Math.round(value * 1000) : Math.round(value);
}

/** Метры для показа: в километрах, когда их больше тысячи. */
export function formatDistance(metres: number | null): string {
  if (metres === null || metres <= 0) return "—";
  if (metres >= 1000) {
    const km = metres / 1000;
    return `${Number.isInteger(km) ? km : km.toFixed(1)} км`;
  }
  return `${metres} м`;
}

/** Длительность словами: «1 ч 15 мин» читается быстрее, чем «75 мин». */
export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} мин`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours} ч` : `${hours} ч ${rest} мин`;
}

/** Точность в процентах; для занятия без бросков — прочерк, а не ноль. */
export function formatAccuracy(accuracy: number | null): string {
  return accuracy === null ? "—" : `${Math.round(accuracy * 100)}%`;
}
