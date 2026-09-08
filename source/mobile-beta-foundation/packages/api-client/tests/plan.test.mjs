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

const day = (weekday, over = {}) => ({
  weekday,
  kind: "strength",
  title: "Силовая",
  rest: false,
  exercises: [{ exerciseId: "back-squat", position: 1, targetSets: 3, repMin: 8, repMax: 10, note: "" }],
  ...over
});

test("отсутствие программы — это null, а не пустая программа", async () => {
  const { api } = client([json(200, { plan: null })]);

  const result = await api.plan("token");

  assert.equal(result.ok, true);
  // Экран должен предложить собрать программу, а не рисовать неделю без дней.
  assert.equal(result.value, null);
});

test("создание программы не ретраится: повтор завёл бы вторую", async () => {
  const { api, calls } = client([json(503, { error: { code: "internal_error", message: "" } })]);

  const result = await api.createPlan("token", "База", [{ kind: "rest", weekday: 1 }]);

  assert.equal(result.ok, false);
  assert.equal(calls.length, 1);
});

test("шаблоны приходят списком с объяснениями", async () => {
  const { api } = client([
    json(200, {
      goal: "get-stronger",
      items: [{ key: "strength-3", name: "Сила, три дня", goal: "get-stronger", days: 3, explanation: "Три дня." }]
    })
  ]);

  const result = await api.planTemplates("token");

  assert.equal(result.ok, true);
  assert.equal(result.value.goal, "get-stronger");
  // Объяснение — не украшение: человек вправе знать, почему предложили это.
  assert.equal(result.value.items[0].explanation, "Три дня.");
});

test("пустой ответ со шаблонами читается как пустой список", async () => {
  const { api } = client([json(200, {})]);

  const result = await api.planTemplates("token");

  assert.equal(result.ok, true);
  assert.deepEqual(result.value.items, []);
  assert.equal(result.value.goal, "");
});

test("день недели уезжает в путь, а тело — целиком", async () => {
  const { api, calls } = client([json(200, day(3))]);

  await api.replacePlanDay("token", 3, {
    kind: "strength",
    title: "Силовая",
    exercises: [{ exerciseId: "row", targetSets: 4, repMin: 6, repMax: 8 }]
  });

  assert.equal(calls[0].url, "http://api.test/api/v1/plan/days/3");
  assert.equal(calls[0].init.method, "PUT");
  const body = JSON.parse(calls[0].init.body);
  assert.equal(body.exercises.length, 1);
});

test("неделя приходит с планом и журналом раздельно", async () => {
  const { api } = client([
    json(200, {
      from: "2026-09-07",
      to: "2026-09-13",
      plan: { id: "p1", name: "База", origin: "template", createdAt: "", days: [day(1)] },
      days: [
        { date: "2026-09-07", weekday: 1, planned: day(1), workouts: [] },
        { date: "2026-09-08", weekday: 2, workouts: [{ id: "w1", title: "", status: "completed" }] }
      ],
      plannedSessions: 1,
      completedSessions: 1
    })
  ]);

  const result = await api.week("token", "2026-09-07");

  assert.equal(result.ok, true);
  // День с планом и без тренировки — пропуск; день без плана — не запланирован.
  assert.notEqual(result.value.days[0].planned, null);
  assert.deepEqual(result.value.days[0].workouts, []);
  assert.equal(result.value.days[1].planned, null);
  assert.equal(result.value.days[1].workouts.length, 1);
});

test("неделя без единого дня в ответе не ломает экран", async () => {
  const { api } = client([json(200, { from: "2026-09-07", to: "2026-09-13" })]);

  const result = await api.week("token");

  assert.equal(result.ok, true);
  assert.deepEqual(result.value.days, []);
  assert.equal(result.value.plan, null);
  assert.equal(result.value.plannedSessions, 0);
});

test("закрытие программы не возвращает тела", async () => {
  const { api, calls } = client([json(204)]);

  const result = await api.archivePlan("token");

  assert.equal(result.ok, true);
  assert.equal(calls[0].init.method, "DELETE");
});

test("созданная из шаблона программа возвращается целиком", async () => {
  const { api, calls } = client([
    json(201, { plan: { id: "p1", name: "Сила, три дня", origin: "template", createdAt: "", days: [day(1)] } })
  ]);

  const result = await api.createPlanFromTemplate("token", "strength-3", ["back-squat"]);

  assert.equal(result.ok, true);
  assert.equal(result.value.origin, "template");
  assert.deepEqual(JSON.parse(calls[0].init.body).exercises, ["back-squat"]);
});
