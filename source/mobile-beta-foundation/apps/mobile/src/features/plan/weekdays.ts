/**
 * Дни недели в ISO: понедельник 1, воскресенье 7.
 *
 * Та же нумерация, что в хранилище. Клиент не переводит её в свою: два
 * представления одного порядка дней разъехались бы на первом же воскресенье,
 * которое в JavaScript ноль, а в плане — семь.
 */
export const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const;

export const WEEKDAY_SHORT: Record<number, string> = {
  1: "ПН",
  2: "ВТ",
  3: "СР",
  4: "ЧТ",
  5: "ПТ",
  6: "СБ",
  7: "ВС"
};

export const WEEKDAY_FULL: Record<number, string> = {
  1: "Понедельник",
  2: "Вторник",
  3: "Среда",
  4: "Четверг",
  5: "Пятница",
  6: "Суббота",
  7: "Воскресенье"
};

/** ISO-день недели для даты: JavaScript считает воскресенье нулём, план — семёркой. */
export function isoWeekday(date: Date): number {
  const day = date.getDay();
  return day === 0 ? 7 : day;
}

/** Понедельник недели, в которую попадает дата. */
export function mondayOf(date: Date): Date {
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  monday.setDate(monday.getDate() - (isoWeekday(monday) - 1));
  return monday;
}

/** Короткая дата для строки недели: «7 сен». */
const MONTHS = ["янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];

export function shortDate(iso: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  if (!year || !month || !day) return iso;
  return `${day} ${MONTHS[month - 1] ?? ""}`.trim();
}
