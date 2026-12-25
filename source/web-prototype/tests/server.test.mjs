import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
test("beta API isolation, stale revision, origin and logout", async (t) => {
  const handle = createServer().listen(0, "127.0.0.1");
  await once(handle, "listening");
  const port = handle.address().port;
  handle.close();
  const url = "http://127.0.0.1:" + port;
  const child = spawn(process.execPath, ["scripts/server.mjs"], {
    windowsHide: true,
    env: {
      ...process.env,
      PORT: String(port),
      ATHLETICA_DB: ":memory:",
      DATABASE_URL: "",
      ATHLETICA_ONLINE: "0",
    },
  });
  t.after(() => child.kill());
  await Promise.race([
    once(child.stdout, "data"),
    once(child, "exit").then(() => {
      throw Error("Server failed");
    }),
  ]);
  const call = (path, body, cookie = "", origin = url) =>
    fetch(url + "/api/beta/" + path, {
      method: body ? "POST" : "GET",
      headers: { "content-type": "application/json", cookie, origin },
      body: JSON.stringify(body),
    });
  const credentials = { email: "test@example.org", password: "in-memory-only" };
  assert.equal(
    (await call("register", credentials, "", "https://example.org")).status,
    403,
  );
  const create = await call("register", credentials);
  assert.equal(create.status, 200);
  const sid = create.headers.get("set-cookie").split(";")[0];
  const doc = {
    email: credentials.email,
    rev: 0,
    data: { prefs: { name: "Sample" }, plans: {}, history: [] },
  };
  assert.equal((await call("snapshot", doc, sid)).status, 200);
  assert.equal((await call("snapshot", doc, sid)).status, 409);
  const second = await call("register", {
    ...credentials,
    email: "second@example.org",
  });
  const other = second.headers.get("set-cookie").split(";")[0];
  assert.equal(
    (await (await call("snapshot", undefined, other)).json()).data,
    null,
  );
  assert.equal((await call("snapshot", doc, other)).status, 400);
  assert.equal((await call("logout", {}, sid)).status, 200);
  assert.equal((await call("snapshot", undefined, sid)).status, 401);
  const login = await call("login", credentials);
  assert.equal((await login.json()).rev, 1);
  assert.equal((await call("coach", {})).status, 503);
});
