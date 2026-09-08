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

const session = (over = {}) => ({
  id: "44444444-4444-4444-8444-444444444444",
  sport: "swimming",
  date: "2026-09-07",
  durationMin: 45,
  effort: 6,
  distanceM: 1500,
  poolLengthM: 25,
  shotsMade: null,
  shotsAttempted: null,
  accuracy: null,
  note: "",
  createdAt: "2026-09-07T09:00:00Z",
  ...over
});

test("201 — занятие записано, 200 — это был повтор", async () => {
  const created = client([json(201, session())]);
  const repeat = client([json(200, session())]);

  const first = await created.api.logSportSession("token", { id: "x", sport: "swimming", durationMin: 45 });
  const second = await repeat.api.logSportSession("token", { id: "x", sport: "swimming", durationMin: 45 });

  assert.equal(first.ok && first.value.created, true);
  assert.equal(second.ok && second.value.created, false);
});

test("запись занятия ретраится: идентификатор придумал клиент", async () => {
  const { api, calls } = client([
    json(503, { error: { code: "internal_error", message: "" } }),
    json(201, session())
  ]);

  const result = await api.logSportSession("token", { id: "x", sport: "swimming", durationMin: 45 });

  // Повтор безопасен по построению, поэтому обрыв связи у бассейна не теряет
  // тренировку.
  assert.equal(result.ok, true);
  assert.ok(calls.length > 1);
});

test("отсутствие точности не превращается в ноль", async () => {
  const { api } = client([json(200, { items: [session()] })]);

  const result = await api.sportSessions("token");

  assert.equal(result.ok, true);
  // null значит «броски не считали»; ноль означал бы «ни разу не попал».
  assert.equal(result.value[0].accuracy, null);
});

test("фильтры уезжают в строку запроса", async () => {
  const { api, calls } = client([json(200, { items: [] })]);

  await api.sportSessions("token", { sport: "swimming", from: "2026-09-01", to: "2026-09-30", limit: 10 });

  assert.equal(
    calls[0].url,
    "http://api.test/api/v1/sport-sessions?sport=swimming&from=2026-09-01&to=2026-09-30&limit=10"
  );
});

test("пустая лента — это пустой список, а не сбой", async () => {
  const { api } = client([json(200, {})]);

  const result = await api.sportSessions("token");

  assert.equal(result.ok, true);
  assert.deepEqual(result.value, []);
});

test("сводка говорит, по скольким занятиям сложена дистанция", async () => {
  const { api } = client([
    json(200, {
      from: "2026-09-01",
      to: "2026-09-30",
      items: [
        {
          sport: "swimming",
          sessions: 3,
          minutes: 135,
          distanceM: 2500,
          sessionsWithDistance: 2,
          shotsMade: 0,
          shotsAttempted: 0,
          accuracy: null
        }
      ]
    })
  ]);

  const result = await api.sportTotals("token", { from: "2026-09-01", to: "2026-09-30" });

  assert.equal(result.ok, true);
  const total = result.value.items[0];
  // Средняя дистанция считается по двум занятиям из трёх, а не по всем трём:
  // занятие без дистанции — не ноль.
  assert.equal(total.sessionsWithDistance, 2);
  assert.equal(total.distanceM / total.sessionsWithDistance, 1250);
});

test("пустая сводка не ломает экран", async () => {
  const { api } = client([json(200, {})]);

  const result = await api.sportTotals("token");

  assert.equal(result.ok, true);
  assert.deepEqual(result.value.items, []);
});
