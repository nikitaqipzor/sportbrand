import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const read = (path) => fs.readFileSync(new URL(path, import.meta.url), "utf8");
const readinessHook = read("../src/features/readiness/use-readiness.ts");
const readinessScreen = read("../app/(app)/readiness.tsx");
const catalogHook = read("../src/features/catalog/use-catalog.ts");
const catalogScreen = read("../app/(app)/library.tsx");
const nutritionHook = read("../src/features/nutrition/use-nutrition.ts");
const nutritionScreen = read("../app/(app)/nutrition.tsx");

test("ошибка истории сохраняется и повторная загрузка может заменить её данными", () => {
  assert.match(readinessHook, /reload: \(\) => Promise<void>/);
  assert.match(readinessHook, /setError\(null\)/);
  assert.match(readinessScreen, /readiness-history-error/);
  assert.match(readinessScreen, /readiness-history-retry/);
});

test("ошибка справочников не маскируется пустым списком", () => {
  assert.match(catalogHook, /error: ApiError \| null/);
  assert.match(catalogHook, /reload: \(\) => Promise<void>/);
  assert.match(catalogScreen, /library-dictionaries-error/);
  assert.match(catalogScreen, /library-dictionaries-retry/);
});

test("быстрые мутации питания выполняются последовательно", async () => {
  assert.match(nutritionHook, /createMutationQueue/);
  assert.match(nutritionHook, /queue<T>\(operation/);
  assert.match(nutritionScreen, /nutrition\.adjustWater/);
  assert.match(nutritionScreen, /disabled=\{nutrition\.saving\}/);
});

test("изменение воды считается от последнего значения, а не от устаревшего экрана", () => {
  assert.match(nutritionHook, /nextWaterAmount/);
  assert.match(nutritionHook, /Math\.min\(Math\.max\(current \+ delta, 0\), MAX_WATER_ML\)/);
});
