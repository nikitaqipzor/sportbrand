import type { Profile, ProfilePatch } from "@athletica/api-client";

/**
 * Разбор формы «О себе».
 *
 * Границы повторяют CHECK-ограничения миграции 0006. Проверка на клиенте не
 * заменяет серверную: она нужна, чтобы человек увидел «рост указан неверно»
 * рядом с полем, а не общей ошибкой после запроса.
 */
export const MIN_BIRTH_YEAR = 1900;
export const MAX_BIRTH_YEAR = 2200;
export const MIN_HEIGHT_CM = 50;
export const MAX_HEIGHT_CM = 260;
export const MIN_WEIGHT_KG = 20;
export const MAX_WEIGHT_KG = 500;
export const MAX_DISPLAY_NAME = 100;

export const SEX_ANSWERS = ["female", "male", "other", "prefer_not_to_say"] as const;
export type SexAnswer = (typeof SEX_ANSWERS)[number];

export const SEX_LABELS: Record<SexAnswer, string> = {
  female: "Женский",
  male: "Мужской",
  other: "Другой",
  prefer_not_to_say: "Не хочу отвечать"
};

export type BasicsForm = {
  displayName: string;
  birthYear: string;
  sex: SexAnswer | null;
  heightCm: string;
  weightKg: string;
};

export const emptyBasics: BasicsForm = {
  displayName: "",
  birthYear: "",
  sex: null,
  heightCm: "",
  weightKg: ""
};

/** Профиль в поля формы. Отсутствующее значение остаётся пустой строкой. */
export function basicsFromProfile(profile: Profile | null): BasicsForm {
  if (!profile) return emptyBasics;
  const sex = SEX_ANSWERS.find((answer) => answer === profile.sex) ?? null;
  return {
    displayName: profile.displayName,
    birthYear: profile.birthYear === null ? "" : String(profile.birthYear),
    sex,
    heightCm: profile.heightCm === null ? "" : String(profile.heightCm),
    weightKg: profile.weightKg === null ? "" : String(profile.weightKg)
  };
}

export type BasicsField = keyof BasicsForm;
export type BasicsErrors = Partial<Record<BasicsField, string>>;

/** Запятая — обычный способ записать дробное число на русской раскладке. */
const toNumber = (raw: string): number | null => {
  const text = raw.trim().replace(",", ".");
  if (text === "") return null;
  const value = Number(text);
  return Number.isFinite(value) ? value : Number.NaN;
};

export type BasicsResult =
  | { ok: true; patch: ProfilePatch }
  | { ok: false; errors: BasicsErrors };

/**
 * Форма в частичное обновление.
 *
 * Пустое поле означает «очистить», а не «не трогать»: человек, стёрший вес,
 * ожидает, что вес пропадёт. Поэтому в патч уезжает null, а не отсутствие ключа
 * — различие, ради которого сервер и читает три состояния поля.
 */
export function basicsToPatch(form: BasicsForm): BasicsResult {
  const errors: BasicsErrors = {};
  const patch: ProfilePatch = {};

  const name = form.displayName.trim();
  if (name.length > MAX_DISPLAY_NAME) {
    errors.displayName = `Не длиннее ${MAX_DISPLAY_NAME} символов`;
  } else {
    patch.displayName = name === "" ? null : name;
  }

  const year = toNumber(form.birthYear);
  if (year === null) {
    patch.birthYear = null;
  } else if (!Number.isInteger(year) || year < MIN_BIRTH_YEAR || year > MAX_BIRTH_YEAR) {
    errors.birthYear = `Год между ${MIN_BIRTH_YEAR} и ${MAX_BIRTH_YEAR}`;
  } else {
    patch.birthYear = year;
  }

  const height = toNumber(form.heightCm);
  if (height === null) {
    patch.heightCm = null;
  } else if (Number.isNaN(height) || height < MIN_HEIGHT_CM || height > MAX_HEIGHT_CM) {
    errors.heightCm = `Рост между ${MIN_HEIGHT_CM} и ${MAX_HEIGHT_CM} см`;
  } else {
    patch.heightCm = height;
  }

  const weight = toNumber(form.weightKg);
  if (weight === null) {
    patch.weightKg = null;
  } else if (Number.isNaN(weight) || weight < MIN_WEIGHT_KG || weight > MAX_WEIGHT_KG) {
    errors.weightKg = `Вес между ${MIN_WEIGHT_KG} и ${MAX_WEIGHT_KG} кг`;
  } else {
    patch.weightKg = weight;
  }

  patch.sex = form.sex;

  return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, patch };
}

/** Значение для показа: «не указано» рисуется прочерком, а не нулём. */
export const orDash = (value: string | number | null | undefined, unit = ""): string =>
  value === null || value === undefined || value === "" ? "—" : `${value}${unit}`;
