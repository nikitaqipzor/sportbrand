import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { createCoach } from "../scripts/coach.mjs";
import { defaultModel, measure } from "../scripts/coach-cost.mjs";

const input = {
  question: "Как прошла неделя?",
  context: { goal: "Цель", summary: ["Неделя", "Сон", "Сон"], local: "Неделя" },
};
const result = {
  model: defaultModel,
  status: "completed",
  usage: {
    input_tokens: 1000,
    output_tokens: 250,
    output_tokens_details: { reasoning_tokens: 180 },
  },
  output_text: JSON.stringify({ text: "Тест", section: "plan" }),
};
function database(t) {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync("scripts/001.sql", "utf8"));
  t.after(() => db.close());
  return async (sql, args = []) =>
    db.prepare(sql.replace(/\$\d/g, "?")).get(...args);
}
const enabled = {
  ATHLETICA_ONLINE: "1",
  OPENAI_API_KEY: "test-only",
  ATHLETICA_COACH_DAILY_LIMIT: "2",
};
test("standard prices use total output once and separate cached reads and writes", () => {
  assert.deepEqual(measure(result), {
    input: 1000,
    output: 250,
    nanoUSD: 18000000,
  });
  const details = {
    cached_tokens: 400,
    cache_write_tokens: 300,
    cache_write_tokens_details: { ttl_30m_tokens: 200, ttl_12h_tokens: 100 },
  };
  const mixed = {
    ...result,
    usage: { ...result.usage, input_tokens_details: details },
  };
  assert.equal(
    measure(mixed).nanoUSD,
    (300 * 8 + 400 * 0.4 + 200 * 10 + 100 * 20 + 250 * 40) * 1000,
  );
  assert.equal(measure({ ...result, model: "gpt-6-luna" }).nanoUSD, 225000);
  assert.equal(measure({ ...result, service_tier: "priority" }).nanoUSD, null);
  assert.equal(measure({ ...result, model: "unknown" }).nanoUSD, null);
  assert.equal(
    measure({
      ...result,
      usage: { ...result.usage, input_tokens_details: { cached_tokens: 1100 } },
    }).nanoUSD,
    null,
  );
  assert.equal(measure({}), null);
});
test("offline, malformed and zero-budget requests cannot reach the provider", async (t) => {
  const query = database(t);
  let calls = 0;
  for (const [opts, body, status] of [
    [{ ATHLETICA_ONLINE: "0" }, input, 503],
    [{ OPENAI_API_KEY: "" }, input, 503],
    [{ ATHLETICA_COACH_DAILY_LIMIT: "no" }, input, 429],
    [{ ATHLETICA_COACH_DAILY_LIMIT: "0" }, input, 429],
    [{}, null, 400],
    [{}, { ...input, question: "q".repeat(601) }, 400],
    [{}, { ...input, context: { ...input.context, summary: [1] } }, 400],
    [{}, { ...input, secret: "x".repeat(6000) }, 400],
  ]) {
    const coach = createCoach(query, {
      env: { ...enabled, ...opts },
      request: async () => {
        calls++;
        return result;
      },
    });
    assert.equal((await coach.ask(body)).status, status);
    assert.equal((await coach.status()).calls, 0);
  }
  assert.equal(calls, 0);
});
test("a shared slot is reserved before dispatch, survives restart and resets with the server date", async (t) => {
  const query = database(t);
  let day = "2026-12-31";
  const received = [];
  const options = {
    env: enabled,
    date: () => day,
    request: async (model, body) => {
      received.push({ model, body });
      return result;
    },
  };
  const coach = createCoach(query, options);
  const replies = await Promise.all(
    Array.from({ length: 5 }, () =>
      coach.ask({ ...input, account: "must not reach provider" }),
    ),
  );
  assert.deepEqual(
    replies.map((r) => r.status),
    [200, 200, 429, 429, 429],
  );
  assert.equal(received.length, 2);
  assert.deepEqual(received[0], {
    model: defaultModel,
    body: { ...input, context: { ...input.context, summary: ["Сон"] } },
  });
  const restarted = createCoach(query, options);
  const info = await restarted.status();
  assert.equal(info.calls, 2);
  assert.equal(info.priced, 2);
  assert.equal(info.nanoUSD, 36000000);
  assert.ok(!JSON.stringify(info).includes(enabled.OPENAI_API_KEY));
  assert.equal((await restarted.ask(input)).status, 429);
  day = "2027-01-01";
  assert.equal((await restarted.status()).calls, 0);
  assert.equal((await restarted.ask(input)).status, 200);
});
test("incomplete answers count usage, timeouts retain an unpriced slot, no retries or exception leaks", async (t) => {
  const query = database(t);
  let calls = 0;
  const coach = createCoach(query, {
    env: enabled,
    request: async () => {
      if (++calls === 1)
        return { ...result, status: "incomplete", output_text: "" };
      throw Error("private failure");
    },
  });
  const first = await coach.ask(input);
  assert.equal(first.status, 502);
  assert.equal(first.data.usage.nanoUSD, 18000000);
  const second = await coach.ask(input);
  assert.equal(second.status, 502);
  assert.equal(second.data.budget.calls, 2);
  assert.equal(second.data.budget.priced, 1);
  assert.ok(!JSON.stringify(second).includes("private failure"));
  assert.equal((await coach.ask(input)).status, 429);
  assert.equal(calls, 2);
});

test("the installed Responses SDK sends a single bounded, private request and returns real-shaped usage", async (t) => {
  const seen = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    seen.push({ path: new URL(url).pathname, body: JSON.parse(options.body) });
    return Response.json({
      ...result,
      object: "response",
      output_text: undefined,
      output: [
        {
          type: "message",
          role: "assistant",
          content: [
            { type: "output_text", text: result.output_text, annotations: [] },
          ],
        },
      ],
    });
  });
  const coach = createCoach(database(t), { env: enabled });
  const res = await coach.ask(input);
  assert.equal(seen.length, 1);
  assert.ok(seen[0].path.endsWith("/responses"));
  const { body } = seen[0];
  assert.equal(body.model, defaultModel);
  assert.equal(body.store, false);
  assert.equal(body.max_output_tokens, 650);
  assert.equal(body.text.format.strict, true);
  assert.equal(res.status, 200);
  assert.equal(res.data.text, "Тест");
  assert.equal(res.data.budget.nanoUSD, 18000000);
});
