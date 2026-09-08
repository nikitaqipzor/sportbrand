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

const profile = (over = {}) => ({
  displayName: "",
  birthDate: null,
  birthYear: null,
  age: null,
  sex: null,
  heightCm: null,
  weightKg: null,
  timezone: "",
  units: "metric",
  updatedAt: "",
  ...over
});

test("пустой профиль — это ответ, а не ошибка", async () => {
  const { api } = client([json(200, profile())]);

  const result = await api.profile("token");

  assert.equal(result.ok, true);
  // Ни одно поле не подменяется значением по умолчанию: «не указано» обязано
  // доехать до экрана как null, иначе экран нарисует выдуманный рост.
  assert.equal(result.value.heightCm, null);
  assert.equal(result.value.age, null);
});

test("не упомянутое поле не уезжает на сервер, а null — уезжает", async () => {
  const { api, calls } = client([json(200, profile({ weightKg: null }))]);

  await api.updateProfile("token", { weightKg: null });

  const body = JSON.parse(calls[0].init.body);
  assert.deepEqual(Object.keys(body), ["weightKg"]);
  assert.equal(body.weightKg, null);
  assert.equal("heightCm" in body, false);
});

test("частичное обновление не ретраится", async () => {
  const { api, calls } = client([json(503, { error: { code: "internal_error", message: "" } })]);

  const result = await api.updateProfile("token", { displayName: "Ника" });

  assert.equal(result.ok, false);
  // Одна попытка: PATCH без ключа идемпотентности повторять нельзя.
  assert.equal(calls.length, 1);
});

test("201 — цель сменилась, 200 — та же самая", async () => {
  const changed = client([json(201, { code: "build-muscle", startedAt: "2026-09-07T00:00:00Z", endedAt: null })]);
  const same = client([json(200, { code: "build-muscle", startedAt: "2026-09-01T00:00:00Z", endedAt: null })]);

  const first = await changed.api.setGoal("token", "build-muscle");
  const second = await same.api.setGoal("token", "build-muscle");

  assert.equal(first.ok && first.value.changed, true);
  assert.equal(second.ok && second.value.changed, false);
});

test("история целей приходит списком, даже когда её нет", async () => {
  const { api } = client([json(200, { current: null })]);

  const result = await api.goal("token");

  assert.equal(result.ok, true);
  assert.equal(result.value.current, null);
  assert.deepEqual(result.value.history, []);
});

test("виды спорта уезжают массивом и возвращаются с приоритетами", async () => {
  const { api, calls } = client([
    json(200, { items: [{ code: "swimming", priority: 1 }, { code: "strength", priority: 2 }] })
  ]);

  const result = await api.replaceSports("token", [
    { code: "swimming", priority: 1 },
    { code: "strength", priority: 2 }
  ]);

  assert.equal(calls[0].init.method, "PUT");
  assert.deepEqual(JSON.parse(calls[0].init.body).items.map((item) => item.code), ["swimming", "strength"]);
  assert.equal(result.ok && result.value[0].code, "swimming");
});

test("добавление ограничения не ретраится: повтор завёл бы вторую травму", async () => {
  const { api, calls } = client([json(500, { error: { code: "internal_error", message: "" } })]);

  const result = await api.addRestriction("token", { bodyKind: "joint", bodyCode: "knee", side: "left" });

  assert.equal(result.ok, false);
  assert.equal(calls.length, 1);
});

test("ограничение закрывается патчем, а не удалением", async () => {
  const { api, calls } = client([
    json(200, {
      id: "r1",
      bodyKind: "joint",
      bodyCode: "knee",
      side: "left",
      severity: 2,
      note: "",
      active: false,
      createdAt: "2026-08-01T00:00:00Z",
      resolvedAt: "2026-09-07T00:00:00Z"
    })
  ]);

  const result = await api.updateRestriction("token", "r1", { active: false });

  assert.equal(calls[0].init.method, "PATCH");
  assert.equal(result.ok && result.value.active, false);
  assert.equal(result.ok && result.value.resolvedAt !== null, true);
});

test("идентификатор ограничения кодируется в пути", async () => {
  const { api, calls } = client([json(200, { id: "a/b" })]);

  await api.updateRestriction("token", "a/b", { note: "" });

  assert.equal(calls[0].url, "http://api.test/api/v1/profile/restrictions/a%2Fb");
});

test("состояние онбординга приходит с сервера целиком", async () => {
  const { api } = client([
    json(200, { goalSet: true, sportsChosen: true, restrictionsSeen: true, profileStarted: false, complete: true })
  ]);

  const result = await api.onboarding("token");

  assert.equal(result.ok && result.value.complete, true);
  assert.equal(result.ok && result.value.profileStarted, false);
});
