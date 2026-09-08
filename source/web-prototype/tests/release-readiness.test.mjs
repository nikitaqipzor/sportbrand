import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));

test("dev and start scripts run on Windows without POSIX env assignment", async () => {
  const packageJson = JSON.parse(await readFile(path.join(root, "package.json"), "utf8"));

  assert.equal(packageJson.scripts.dev, "vite");
  assert.equal(packageJson.scripts.start, "vinext start");
});

test("library filtering matches query and selected sport", async () => {
  const { filterLibraryExercises } = await import("../lib/library-filter.mjs");
  const exercises = [
    { name: "Тяга верхнего блока", description: "Широчайшие", sport: "Зал" },
    { name: "Техника кроля", description: "Плавание", sport: "Плавание" },
  ];

  assert.deepEqual(
    filterLibraryExercises(exercises, "широчайшие", "Все"),
    [exercises[0]],
  );
  assert.deepEqual(
    filterLibraryExercises(exercises, "", "Плавание"),
    [exercises[1]],
  );
  assert.deepEqual(filterLibraryExercises(exercises, "несуществующее", "Все"), []);
});

test("exercise artwork is a decodable PNG asset", async () => {
  const asset = await readFile(path.join(root, "public", "exercise-lat-pulldown.png"));
  assert.deepEqual([...asset.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
});

test("phone content can scroll long screens without clipping them", async () => {
  const css = await readFile(path.join(root, "app", "globals.css"), "utf8");

  assert.match(css, /\.phone-content\{[^}]*overflow-y:auto/);
  assert.match(css, /\.phone-content\{[^}]*overflow-x:hidden/);
});

test("maps all screen IDs to deep links with browser history navigation", async () => {
  const page = await readFile(path.join(root, "app", "page.tsx"), "utf8");
  const ids = [...page.matchAll(/\{ id: "([^"]+)", label:/g)].map((match) => match[1]);

  assert.equal(ids.length, 26);
  assert.equal(new Set(ids).size, 26);
  assert.match(page, /window\.history\.pushState/);
  assert.match(page, /window\.addEventListener\("popstate"/);
  assert.match(page, /return `\/screens\/\$\{id\}`/);
});
