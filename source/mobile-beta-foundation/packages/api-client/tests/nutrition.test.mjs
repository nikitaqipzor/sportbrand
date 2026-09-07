import test from "node:test";
import assert from "node:assert/strict";

import { createApiClient } from "../src/index.ts";

const config = { environment: "development", baseUrl: "http://api.test/api/v1" };

const json = (status, body) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" }
  });

function stubFetch(responses) {
  const calls = [];
  const fetchMock = async (url, init) => {
    calls.push({ url, init });
    const next = responses[Math.min(calls.length - 1, responses.length - 1)];
    return typeof next === "function" ? next(url, init) : next;
  };
  return { fetchMock, calls };
}

const client = (responses) => {
  const { fetchMock, calls } = stubFetch(responses);
  return { api: createApiClient({ config, fetch: fetchMock, sleep: async () => {} }), calls };
};

const day = (over = {}) => ({
  date: "2026-09-07",
  meals: [],
  waterMl: 0,
  totals: { kcal: 0, proteinG: 0, fatG: 0, carbsG: 0, entries: 0, entriesWithNumbers: 0 },
  restingEnergy: null,
  ...over
});

test("отсутствие расхода в покое остаётся null, а не нулём", async () => {
  const { api } = client([json(200, day())]);

  const result = await api.nutrition("token", "2026-09-07");

  assert.equal(result.ok, true);
  // Ноль калорий в покое — невозможное число. Показать его вместо «посчитать
  // нечем» значило бы соврать.
  assert.equal(result.value.restingEnergy, null);
});

test("расход в покое приходит с формулой и входами", async () => {
  const { api } = client([
    json(200, day({
      restingEnergy: {
        kcal: 1698,
        formula: "Миффлина — Сан Жеора",
        inputs: { weightKg: 74, heightCm: 178, age: 32 }
      }
    }))
  ]);

  const result = await api.nutrition("token");

  const energy = result.value.restingEnergy;
  assert.equal(energy.kcal, 1698);
  // Число, которое нельзя пересчитать вручную, в этом продукте не показывается.
  assert.equal(energy.formula, "Миффлина — Сан Жеора");
  assert.equal(energy.inputs.weightKg, 74);
});

test("201 — запись добавлена, 200 — это был повтор", async () => {
  const meal = { id: "m1", date: "2026-09-07", slot: "breakfast", title: "Творог", kcal: 242, proteinG: null, fatG: null, carbsG: null, note: "" };
  const created = client([json(201, meal)]);
  const repeat = client([json(200, meal)]);

  const first = await created.api.addMeal("token", { id: "m1", slot: "breakfast", title: "Творог" });
  const second = await repeat.api.addMeal("token", { id: "m1", slot: "breakfast", title: "Творог" });

  assert.equal(first.ok && first.value.created, true);
  assert.equal(second.ok && second.value.created, false);
});

test("неизвестная калорийность доезжает как null", async () => {
  const { api } = client([
    json(200, day({
      meals: [
        { id: "m1", date: "2026-09-07", slot: "dinner", title: "Ужин у мамы", kcal: null, proteinG: null, fatG: null, carbsG: null, note: "" }
      ],
      totals: { kcal: 0, proteinG: 0, fatG: 0, carbsG: 0, entries: 1, entriesWithNumbers: 0 }
    }))
  ]);

  const result = await api.nutrition("token");

  assert.equal(result.value.meals[0].kcal, null);
  // И сводка говорит, что итог сложен по нулю записей из одной.
  assert.equal(result.value.totals.entriesWithNumbers, 0);
  assert.equal(result.value.totals.entries, 1);
});

test("вода заменяется и возвращает весь день", async () => {
  const { api, calls } = client([json(200, day({ waterMl: 1000 }))]);

  const result = await api.setWater("token", 1000, "2026-09-07");

  assert.equal(calls[0].init.method, "PUT");
  assert.equal(JSON.parse(calls[0].init.body).waterMl, 1000);
  assert.equal(result.value.waterMl, 1000);
});

test("удаление записи не ретраится", async () => {
  const { api, calls } = client([json(503, { error: { code: "internal_error", message: "" } })]);

  const result = await api.deleteMeal("token", "m1");

  assert.equal(result.ok, false);
  assert.equal(calls.length, 1);
});

test("пустой ответ не ломает экран", async () => {
  const { api } = client([json(200, {})]);

  const result = await api.nutrition("token");

  assert.equal(result.ok, true);
  assert.deepEqual(result.value.meals, []);
  assert.equal(result.value.totals.entries, 0);
});
