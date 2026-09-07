import test from "node:test";
import assert from "node:assert/strict";

import { createApiClient, createAuthClient, DELETE_ACCOUNT_CONFIRMATION } from "../src/index.ts";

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

const memoryStore = () => {
  let saved = null;
  return {
    load: async () => saved,
    save: async (session) => {
      saved = session;
    },
    clear: async () => {
      saved = null;
    },
    peek: () => saved
  };
};

const session = {
  accessToken: "access",
  refreshToken: "refresh",
  accessTokenExpiresAt: new Date(Date.now() + 3_600_000).toISOString(),
  user: { id: "u1", email: "bye@example.com" }
};

test("удаление отправляет пароль и слово подтверждения", async () => {
  const { api, calls } = client([json(204)]);

  const result = await api.deleteAccount("token", "correct-horse-battery");

  assert.equal(result.ok, true);
  assert.equal(calls[0].init.method, "DELETE");
  const body = JSON.parse(calls[0].init.body);
  assert.equal(body.password, "correct-horse-battery");
  // Слово живёт в контракте, а не в тексте кнопки: разъедься они, удаление
  // молча перестало бы работать.
  assert.equal(body.confirm, DELETE_ACCOUNT_CONFIRMATION);
});

test("удаление не ретраится", async () => {
  const { api, calls } = client([json(503, { error: { code: "internal_error", message: "" } })]);

  const result = await api.deleteAccount("token", "pass");

  assert.equal(result.ok, false);
  assert.equal(calls.length, 1);
});

test("успешное удаление закрывает сессию", async () => {
  const store = memoryStore();
  const { fetchMock } = stubFetch([json(204)]);
  const auth = createAuthClient({ config, store, fetch: fetchMock, sleep: async () => {} });
  await store.save(session);
  await auth.restore();

  const events = [];
  auth.subscribe((event) => events.push(event.type));

  const result = await auth.deleteAccount("correct-horse-battery");

  assert.equal(result.ok, true);
  // Локальные данные не должны пережить аккаунт, которому принадлежали.
  assert.equal(auth.getSession(), null);
  assert.equal(store.peek(), null);
  assert.ok(events.includes("signed_out"));
});

test("неверный пароль оставляет сессию на месте", async () => {
  const store = memoryStore();
  // Сервер отвечает 403, а не 401, именно ради этого: 401 клиент читает как
  // «токен протух», уходит его обновлять и, не сумев, завершает сессию —
  // то есть опечатка в пароле выкидывала бы человека из аккаунта.
  const { fetchMock } = stubFetch([
    json(403, { error: { code: "invalid_credentials", message: "password is incorrect" } })
  ]);
  const auth = createAuthClient({ config, store, fetch: fetchMock, sleep: async () => {} });
  await store.save(session);
  await auth.restore();

  const result = await auth.deleteAccount("not-my-password");

  assert.equal(result.ok, false);
  // Неудачная попытка удаления — не повод выкидывать человека из аккаунта.
  assert.notEqual(auth.getSession(), null);
  assert.notEqual(store.peek(), null);
});

test("протухший токен по-прежнему завершает сессию", async () => {
  const store = memoryStore();
  // 401 остаётся тем, чем был: клиент пробует обновиться и, не сумев, выходит.
  // Разделение кодов не должно было это сломать.
  const { fetchMock } = stubFetch([
    json(401, { error: { code: "unauthorized", message: "token expired" } })
  ]);
  const auth = createAuthClient({ config, store, fetch: fetchMock, sleep: async () => {} });
  await store.save(session);
  await auth.restore();

  const result = await auth.deleteAccount("correct-horse-battery");

  assert.equal(result.ok, false);
  assert.equal(auth.getSession(), null);
});
