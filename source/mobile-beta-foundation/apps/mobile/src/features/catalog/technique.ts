import type { ExerciseCard, ExerciseProgramming, ExerciseSafety, ExerciseTechnique } from "@athletica/api-client";

/**
 * Разбор карточки упражнения для экрана «Техника» (экран 15 прототипа).
 *
 * Блоки C (техника) и E (безопасность) в исходной энциклопедии пусты. Экран
 * не заполняет их правдоподобным текстом: по описанию техники человек
 * выполняет движение, а по противопоказанию решает, делать ли его вообще.
 * Вместо выдумки экран показывает, каких именно полей нет и почему.
 */

export type Block = { key: string; label: string; lines: string[] };

/** Порядок блока C — тот же, что в мастер-шаблоне, и он же порядок на экране. */
const TECHNIQUE_LABELS: [keyof ExerciseTechnique, string][] = [
  ["setup", "Подготовка"],
  ["startPosition", "Исходное положение"],
  ["executionSteps", "Выполнение"],
  ["keyCues", "Ключевые подсказки"],
  ["breathing", "Дыхание"],
  ["tempo", "Темп"],
  ["rangeOfMotion", "Амплитуда"],
  ["finishReturn", "Завершение"]
];

const SAFETY_LABELS: [keyof ExerciseSafety, string][] = [
  ["commonErrors", "Типичные ошибки"],
  ["stopSigns", "Когда прекратить"],
  ["contraindications", "Противопоказания"],
  ["regressions", "Упростить"],
  ["progressions", "Усложнить"],
  ["injuryNotes", "При травме"]
];

function lines(value: string | string[]): string[] {
  if (Array.isArray(value)) return value.filter((line) => line.trim() !== "");
  return value.trim() === "" ? [] : [value.trim()];
}

function rows<T extends object>(source: T, labels: [keyof T, string][]): Block[] {
  return labels.map(([key, label]) => ({
    key: String(key),
    label,
    lines: lines(source[key] as string | string[])
  }));
}

export const techniqueBlocks = (technique: ExerciseTechnique): Block[] => rows(technique, TECHNIQUE_LABELS);
export const safetyBlocks = (safety: ExerciseSafety): Block[] => rows(safety, SAFETY_LABELS);

/**
 * Сколько полей блока заполнено из скольких.
 *
 * Это единственное число экрана, и оно пересчитывается глазами: столько же
 * заголовков, сколько названо, и видно, у каких из них есть текст.
 */
export function coverage(blocks: Block[]): { filled: number; total: number } {
  return { filled: blocks.filter((block) => block.lines.length > 0).length, total: blocks.length };
}

export function coverageLabel(blocks: Block[]): string {
  const { filled, total } = coverage(blocks);
  if (filled === 0) return `Не заполнено ни одного поля из ${total}`;
  if (filled === total) return `Заполнены все ${total} полей`;
  return `Заполнено ${filled} полей из ${total}`;
}

/**
 * Почему блок пуст.
 *
 * Ответ берётся из статусов записи, которые сервер отдаёт именно для этого:
 * «нет данных» без причины выглядит поломкой приложения, хотя это состояние
 * содержания.
 */
export function whyEmpty(reviewStatus: string): string {
  switch (reviewStatus) {
    case "draft":
      return "Запись — черновик: эксперт её ещё не смотрел.";
    case "in_review":
      return "Запись на экспертной проверке.";
    case "approved":
      return "Запись проверена экспертом, но текста в исходной энциклопедии нет — его пишут отдельно.";
    case "rejected":
      return "Экспертная проверка отклонила запись, поэтому текст не показывается.";
    default:
      return "Статус проверки неизвестен приложению.";
  }
}

export function whyNoMedia(mediaStatus: string): string {
  switch (mediaStatus) {
    case "approved":
      return "Медиа помечено готовым, но файлов у записи нет.";
    case "rejected":
      return "Съёмка отклонена на проверке.";
    default:
      return "Своих съёмок у продукта пока нет, а чужое видео нельзя показывать без прав.";
  }
}

/** Диапазон из источника. Одна граница — тоже ответ, обе пустые — нет ответа. */
export function formatRange(min: number | null, max: number | null, unit: string): string | null {
  const withUnit = (text: string) => (unit === "" ? text : `${text} ${unit}`);
  if (min === null && max === null) return null;
  if (min !== null && max !== null) return withUnit(min === max ? `${min}` : `${min}–${max}`);
  return min !== null ? withUnit(`от ${min}`) : withUnit(`до ${max}`);
}

export type ProgrammingRow = { label: string; value: string };

/**
 * Блок D — то немногое, что в источнике действительно есть.
 *
 * Строка появляется, только если число пришло. Пустых строк с прочерком
 * здесь нет: их шестнадцать, и они утопили бы то, что известно.
 */
export function programmingRows(programming: ExerciseProgramming): ProgrammingRow[] {
  const result: ProgrammingRow[] = [];
  const push = (label: string, value: string | null) => {
    if (value !== null && value !== "") result.push({ label, value });
  };
  push("Подходы", formatRange(programming.setsMin, programming.setsMax, "×"));
  push("Повторения", formatRange(programming.repsMin, programming.repsMax, "раз"));
  push("Длительность", formatRange(programming.durationMinSeconds, programming.durationMaxSeconds, "с"));
  push("Дистанция", formatRange(programming.distanceMinMeters, programming.distanceMaxMeters, "м"));
  push("Циклы", formatRange(programming.cyclesMin, programming.cyclesMax, "×"));
  push("Отдых", programming.restSeconds === null ? null : `${programming.restSeconds} с`);
  push(
    programming.intensityType === "" ? "Интенсивность" : `Интенсивность (${programming.intensityType})`,
    formatRange(programming.intensityMin, programming.intensityMax, "")
  );
  push("Останавливаться", programming.stopCondition);
  return result;
}

/** Заголовок экрана: имя упражнения известно всегда, остальное — нет. */
export function cardHeading(card: Pick<ExerciseCard, "nameRu" | "section" | "sport">): string {
  return `${card.section} · ${card.sport}`;
}
