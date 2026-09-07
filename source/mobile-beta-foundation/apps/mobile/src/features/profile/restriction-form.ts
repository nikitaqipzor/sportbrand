import type { RestrictionInput } from "@athletica/api-client";

/**
 * Форма «что беспокоит».
 *
 * Приложение не ставит диагнозов и не называет это болезнью. Severity — не
 * медицинская шкала, а собственная оценка человека, и подписи это говорят
 * прямо. Ничего из введённого не толкуется автоматически.
 */
export const BODY_KINDS = ["muscle", "joint"] as const;
export type BodyKind = (typeof BODY_KINDS)[number];

export const BODY_KIND_LABELS: Record<BodyKind, string> = {
  muscle: "Мышца",
  joint: "Сустав"
};

export const SIDES = ["unspecified", "left", "right", "both"] as const;
export type Side = (typeof SIDES)[number];

export const SIDE_LABELS: Record<Side, string> = {
  unspecified: "Без стороны",
  left: "Слева",
  right: "Справа",
  both: "С обеих"
};

export const MIN_SEVERITY = 1;
export const MAX_SEVERITY = 5;
export const MAX_NOTE_LENGTH = 500;

/** Подписи шкалы. Числа без слов человек толкует как угодно. */
export const SEVERITY_LABELS: Record<number, string> = {
  1: "Почти не мешает",
  2: "Чувствую при нагрузке",
  3: "Мешает тренироваться",
  4: "Сильно ограничивает",
  5: "Не могу нагружать"
};

export type RestrictionForm = {
  bodyKind: BodyKind;
  bodyCode: string | null;
  side: Side;
  severity: number;
  note: string;
};

export const emptyRestriction: RestrictionForm = {
  bodyKind: "muscle",
  bodyCode: null,
  side: "unspecified",
  severity: 3,
  note: ""
};

export type RestrictionResult =
  | { ok: true; input: RestrictionInput }
  | { ok: false; error: string };

export function restrictionToInput(form: RestrictionForm): RestrictionResult {
  if (!form.bodyCode) return { ok: false, error: "Выберите, что именно беспокоит" };
  if (form.severity < MIN_SEVERITY || form.severity > MAX_SEVERITY) {
    return { ok: false, error: `Оценка от ${MIN_SEVERITY} до ${MAX_SEVERITY}` };
  }
  const note = form.note.trim();
  if (note.length > MAX_NOTE_LENGTH) return { ok: false, error: `Заметка не длиннее ${MAX_NOTE_LENGTH} символов` };
  return {
    ok: true,
    input: { bodyKind: form.bodyKind, bodyCode: form.bodyCode, side: form.side, severity: form.severity, note }
  };
}
