import test from "node:test";
import assert from "node:assert/strict";

import { emptyMeal, formatWater, orDash, parseMeal, totalsCaveat } from "../src/features/nutrition/wording.ts";

const meal = (patch) => ({ ...emptyMeal("breakfast"), ...patch });

test("без названия запись не уходит", () => {
  assert.deepEqual(parseMeal(meal({ title: "   " })), {
    ok: false,
    error: "Напишите, что вы съели"
  });
});

test("пустые числа сохраняются как «не знаю», а не как ноль", () => {
  // Ноль калорий — утверждение, и почти всегда ложное. Приложение не имеет
  // права делать его за человека.
  const parsed = parseMeal(meal({ title: "Творог" }));
  assert.equal(parsed.ok, true);
  assert.deepEqual(parsed.numbers, {});
  assert.equal("kcal" in parsed.numbers, false);
});

test("числа читаются с запятой, калории округляются до целых", () => {
  const parsed = parseMeal(meal({ title: "Творог", kcal: "146,4", proteinG: "18,5" }));
  assert.equal(parsed.ok, true);
  assert.deepEqual(parsed.numbers, { kcal: 146, proteinG: 18.5 });
});

test("мусор в числе останавливает отправку и называет поле", () => {
  assert.deepEqual(parseMeal(meal({ title: "Творог", fatG: "много" })), {
    ok: false,
    error: "Жиры: нужно положительное число или пусто"
  });
  assert.deepEqual(parseMeal(meal({ title: "Творог", carbsG: "-1" })), {
    ok: false,
    error: "Углеводы: нужно положительное число или пусто"
  });
});

test("неизвестное число показывается прочерком", () => {
  assert.equal(orDash(null, " ккал"), "—");
  assert.equal(orDash(0, " ккал"), "0 ккал");
});

test("подпись под итогом появляется, как только есть запись без чисел", () => {
  // Без неё сумма читается как весь съеденный день, хотя это лишь его часть.
  assert.equal(totalsCaveat(0, 0), null);
  assert.equal(totalsCaveat(3, 3), null);
  assert.equal(totalsCaveat(3, 2), "Сложено по 2 записям из 3: у остальных чисел нет");
  assert.equal(totalsCaveat(3, 0), "Ни у одной из 3 записей нет чисел — сумму считать не из чего");
});

test("вода показывается литрами только начиная с литра", () => {
  assert.equal(formatWater(0), "0 мл");
  assert.equal(formatWater(750), "750 мл");
  assert.equal(formatWater(1000), "1 л");
  assert.equal(formatWater(1250), "1.3 л");
});
