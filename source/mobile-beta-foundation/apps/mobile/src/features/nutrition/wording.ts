import type { MealSlot } from "@athletica/api-client";

/**
 * Слова и разбор формы экрана питания.
 *
 * Базы продуктов у приложения нет, поэтому числа вводит человек — и пустое
 * поле здесь значит «не знаю», а не ноль. Эти два состояния нельзя смешивать:
 * ноль калорий утверждение, и почти всегда ложное.
 */

export const MEAL_SLOTS: MealSlot[] = ["breakfast", "lunch", "dinner", "snack"];

export const SLOT_LABELS: Record<MealSlot, string> = {
  breakfast: "Завтрак",
  lunch: "Обед",
  dinner: "Ужин",
  snack: "Перекус"
};

/** Один тап по счётчику воды. Величина интерфейса, а не диетологии. */
export const GLASS_ML = 250;
export const MAX_WATER_ML = 20000;

export type MealForm = {
  slot: MealSlot;
  title: string;
  kcal: string;
  proteinG: string;
  fatG: string;
  carbsG: string;
};

export const emptyMeal = (slot: MealSlot): MealForm => ({
  slot,
  title: "",
  kcal: "",
  proteinG: "",
  fatG: "",
  carbsG: ""
});

export type MealNumbers = {
  kcal?: number;
  proteinG?: number;
  fatG?: number;
  carbsG?: number;
};

export type MealParse = { ok: true; title: string; numbers: MealNumbers } | { ok: false; error: string };

/**
 * Разбирает необязательное число.
 *
 * Возвращает null для пустого поля («не знаю») и NaN для мусора («указано
 * неверно»). Смешать их нельзя: первое сохраняется, второе обязано остановить
 * отправку.
 */
function optionalNumber(raw: string): number | null {
  const text = raw.trim().replace(",", ".");
  if (text === "") return null;
  const value = Number(text);
  if (!Number.isFinite(value) || value < 0) return Number.NaN;
  return value;
}

export function parseMeal(form: MealForm): MealParse {
  const title = form.title.trim();
  if (title === "") return { ok: false, error: "Напишите, что вы съели" };
  if (title.length > 200) return { ok: false, error: "Название не длиннее 200 символов" };

  const numbers: MealNumbers = {};
  const fields: [keyof MealNumbers, string, string][] = [
    ["kcal", form.kcal, "Калории"],
    ["proteinG", form.proteinG, "Белки"],
    ["fatG", form.fatG, "Жиры"],
    ["carbsG", form.carbsG, "Углеводы"]
  ];
  for (const [key, raw, label] of fields) {
    const value = optionalNumber(raw);
    if (value === null) continue;
    if (Number.isNaN(value)) return { ok: false, error: `${label}: нужно положительное число или пусто` };
    numbers[key] = key === "kcal" ? Math.round(value) : value;
  }
  return { ok: true, title, numbers };
}

/** Число для показа: неизвестное — прочерк, а не ноль. */
export function orDash(value: number | null, unit = ""): string {
  return value === null ? "—" : `${value}${unit}`;
}

/**
 * Подпись под итогом дня.
 *
 * Она обязана существовать всегда, когда есть хоть одна запись без чисел:
 * иначе сумма читается как весь съеденный день.
 */
export function totalsCaveat(entries: number, withNumbers: number): string | null {
  if (entries === 0) return null;
  if (withNumbers === entries) return null;
  if (withNumbers === 0) return `Ни у одной из ${entries} записей нет чисел — сумму считать не из чего`;
  return `Сложено по ${withNumbers} записям из ${entries}: у остальных чисел нет`;
}

/** Вода в удобочитаемом виде: литры, когда их больше одного. */
export function formatWater(ml: number): string {
  if (ml >= 1000) {
    const litres = ml / 1000;
    return `${Number.isInteger(litres) ? litres : litres.toFixed(1)} л`;
  }
  return `${ml} мл`;
}
