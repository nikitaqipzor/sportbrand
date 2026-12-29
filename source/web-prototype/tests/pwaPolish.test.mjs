import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { once } from "node:events";
import { mkdir, mkdtemp, readFile, readdir, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import video from "../app/fitness/capture/video.json" with { type: "json" };

test("repeated builds retain the gallery and invalidate only changed releases", async () => {
  const dir = await mkdtemp(join(tmpdir(), "athletica-pwa-"));
  const output = join(dir, "dist-web");
  const asset = join(dir, "public", "asset.json");
  const build = async () => {
    execFileSync(process.execPath, [resolve("scripts/spa.mjs")], { cwd: dir });
    return readFile(join(output, "sw.js"), "utf8");
  };
  await mkdir(output);
  await mkdir(join(dir, "public"));
  await writeFile(join(output, "overview.html"), "Local gallery");
  await writeFile(join(dir, "index.html"), "<!doctype html><p>App</p>");
  await writeFile(asset, "1");
  const first = await build();
  assert.equal(first, await build());
  assert.ok(!first.includes("overview.html"));
  await writeFile(asset, "2");
  assert.notEqual(first, await build());
  assert.equal(
    await readFile(join(output, "overview.html"), "utf8"),
    "Local gallery",
  );
});

// Explicit opt-in keeps the ordinary Node suite independent of browser binaries.
test(
  "an existing tab can still open its lazy modules offline after a worker update",
  {
    skip: process.env.ATHLETICA_PWA_BROWSER !== "1",
    timeout: 30000,
  },
  async (t) => {
    const { chromium } = await import("playwright");
    const dir = await mkdtemp(join(tmpdir(), "athletica-worker-"));
    const releases = [];
    for (const n of [1, 2, 3]) {
      const cwd = join(dir, String(n));
      await mkdir(join(cwd, "public", "assets"), { recursive: true });
      await writeFile(
        join(cwd, "index.html"),
        "<!doctype html><p>App " + n + "</p>",
      );
      await writeFile(
        join(cwd, "public", "assets", n + ".js"),
        "export default " + n,
      );
      execFileSync(process.execPath, [resolve("scripts/spa.mjs")], { cwd });
      releases.push(join(cwd, "dist-web"));
    }
    let active = 0;
    const server = createServer(async (req, res) => {
      const path = req.url === "/" ? "/index.html" : req.url;
      if (!/^\/(?:index\.html|sw\.js|assets\/(?:[123]\.js|motion-\d+-[a-f0-9]{16}\.json))$/.test(path))
        return res.writeHead(404).end();
      try {
        const data = await readFile(releases[active] + path);
        res
          .writeHead(200, {
            "Content-Type": path.endsWith(".js")
              ? "text/javascript"
              : path.endsWith(".json") ? "application/json" : "text/html",
            "Cache-Control": "no-store",
          })
          .end(data);
      } catch {
        res.writeHead(404).end();
      }
    }).listen(0, "127.0.0.1");
    t.after(() => server.close());
    await once(server, "listening");
    const browser = await chromium.launch({
      channel: process.platform === "win32" ? "msedge" : undefined,
    });
    t.after(() => browser.close());
    const page = await browser.newPage();
    const motionAsset = (await readdir(join(releases[0], 'assets'))).find(name => name.startsWith('motion-497-'));
    assert.ok(motionAsset);
    await page.goto("http://127.0.0.1:" + server.address().port);
    await page.evaluate(async () => {
      await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
    });
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    await page.evaluate(async () => {
      await caches.open("athletica-" + "0".repeat(64));
    });
    for (active = 1; active < releases.length; active++) {
      await page.evaluate(async () => {
        const sw = navigator.serviceWorker;
        const done = new Promise((r) =>
          sw.addEventListener("controllerchange", () => r(), { once: true }),
        );
        await (await sw.ready).update();
        await done;
      });
      await page.waitForFunction(() => navigator.serviceWorker.controller?.state==="activated");
      await page.context().setOffline(true);
      const actual = await page.evaluate(async (n) => {
        const module = await import("/assets/" + n + ".js");
        return [
          module.default,
          await (await fetch("/")).text(),
          await Promise.all((await caches.keys()).map(async key=>[key,...(await (await caches.open(key)).keys()).map(r=>r.url)])),
        ];
      }, active);
      assert.equal(actual[0], active);
      assert.ok(actual[1].includes("App " + (active + 1)));
      assert.equal(actual[2].length, 2, JSON.stringify(actual));
      // A clip never opened by the tab must remain available offline after
      // installing a new worker, with its original source and motion frames.
      const clip = await page.evaluate(async name => (await fetch('/assets/' + name)).json(), motionAsset);
      assert.deepEqual(clip, video[497]);
      await page.context().setOffline(false);
    }
  },
);
