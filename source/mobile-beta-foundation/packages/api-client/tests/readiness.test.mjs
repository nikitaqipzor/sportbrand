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

test("незаполненное утро — это null, а не нулевая готовность", async () => {
  const { api } = client([json(200, { date: "2026-09-07", checkIn: null })]);

  const result = await api.checkIn("token", "2026-09-07");

  assert.equal(result.ok, true);
  // Балл ноль значит «ответил, и всё плохо». Отсутствие балла значит «не
  // отвечал». Спутать эти два состояния нельзя.
  assert.equal(result.value.readiness, null);
  assert.equal(result.value.checkIn, null);
  assert.deepEqual(result.value.suggestions, []);
  assert.equal(result.value.adjusted, false);
});

test("201 — утро появилось, 200 — утро исправлено", async () => {
  const created = client([json(201, { date: "2026-09-07", checkIn: null, suggestions: [] })]);
  const corrected = client([json(200, { date: "2026-09-07", checkIn: null, suggestions: [] })]);

  const first = await created.api.saveCheckIn("token", {
    sleepHours: 7, sleepQuality: 4, energy: 4, stress: 2, soreness: 2
  });
  const second = await corrected.api.saveCheckIn("token", {
    sleepHours: 5, sleepQuality: 4, energy: 4, stress: 2, soreness: 2
  });

  assert.equal(first.ok && first.value.created, true);
  assert.equal(second.ok && second.value.created, false);
});

test("чек-ин не ретраится: повтор перезаписал бы чужую правку", async () => {
  const { api, calls } = client([json(503, { error: { code: "internal_error", message: "" } })]);

  const result = await api.saveCheckIn("token", {
    sleepHours: 7, sleepQuality: 4, energy: 4, stress: 2, soreness: 2
  });

  assert.equal(result.ok, false);
  assert.equal(calls.length, 1);
});

test("готовность приходит со слагаемыми и решением", async () => {
  const { api } = client([
    json(200, {
      date: "2026-09-07",
      checkIn: { date: "2026-09-07", sleepHours: 4.5, sleepQuality: 2, energy: 2, stress: 5, soreness: 4, note: "", updatedAt: "" },
      readiness: {
        score: 29,
        components: [{ key: "sleepDuration", answer: 4.5, points: 14.1, maxPoints: 25 }],
        decision: { band: "rest", intensityFactor: 0, setFactor: 0 }
      },
      adjusted: true,
      suggestions: [
        { exerciseId: "back-squat", previousWeightKg: 100, previousSets: 3, suggestedWeightKg: 0, suggestedSets: 0, changed: true }
      ]
    })
  ]);

  const result = await api.today("token", "2026-09-07");

  assert.equal(result.ok, true);
  assert.equal(result.value.readiness.score, 29);
  // Слагаемые — не подробность: без них число нечем проверить.
  assert.equal(result.value.readiness.components.length, 1);
  assert.equal(result.value.readiness.decision.band, "rest");
  assert.equal(result.value.adjusted, true);
  // «Было» обязано доехать до экрана рядом с «станет».
  assert.equal(result.value.suggestions[0].previousWeightKg, 100);
});

test("дата уезжает в строку запроса, а без неё — не уезжает", async () => {
  const withDate = client([json(200, { date: "2026-09-07" })]);
  const withoutDate = client([json(200, { date: "2026-09-07" })]);

  await withDate.api.today("token", "2026-09-07");
  await withoutDate.api.today("token");

  assert.equal(withDate.calls[0].url, "http://api.test/api/v1/today?date=2026-09-07");
  assert.equal(withoutDate.calls[0].url, "http://api.test/api/v1/today");
});

test("история приходит списком, даже когда её нет", async () => {
  const { api } = client([json(200, {})]);

  const result = await api.checkInHistory("token");

  assert.equal(result.ok, true);
  assert.deepEqual(result.value, []);
});
