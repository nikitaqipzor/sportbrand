import type { UserSport } from "@athletica/api-client";

export const MAX_SPORTS = 20;

/**
 * Выбор видов спорта — упорядоченный список, а не множество.
 *
 * Порядок и есть приоритет: первый выбранный вид основной. Поэтому снятие и
 * повторный выбор ставят вид в конец — человек сам решил, что он теперь менее
 * важен, и приложение не вправе возвращать его на прежнее место.
 */
export function toggleSport(selected: readonly string[], code: string): string[] {
  if (selected.includes(code)) return selected.filter((entry) => entry !== code);
  if (selected.length >= MAX_SPORTS) return [...selected];
  return [...selected, code];
}

/** Сохранённый набор в порядок экрана: приоритет — это и есть порядок. */
export function orderedCodes(sports: readonly UserSport[]): string[] {
  return [...sports].sort((left, right) => left.priority - right.priority).map((sport) => sport.code);
}

/** Подпись места в списке: «основной» понятнее, чем «приоритет 1». */
export function priorityLabel(position: number): string {
  return position === 0 ? "Основной" : `${position + 1}-й по важности`;
}
