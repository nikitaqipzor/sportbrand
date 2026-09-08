import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const source = await readFile(path.join(root, "app", "page.tsx"), "utf8");

function assertControl(id, expected) {
  const marker = `data-control="${id}"`;
  const start = source.indexOf(marker);
  assert.notEqual(start, -1, `${id} must expose a stable interaction marker`);
  const end = source.indexOf("</", start);
  const fragment = source.slice(start, end === -1 ? start + 500 : end);
  for (const value of expected) {
    assert.match(fragment, value, `${id} must provide ${value}`);
  }
}

test("library body map has a visible action", () => {
  assertControl("library-body-map", [/onClick=/, /announce\(/, /Карта тела/]);
});

test("library goal controls and all control have visible actions", () => {
  assertControl("library-all", [/onClick=/, /setLibraryQuery\(""\)/]);
  for (const id of ["goal-strength", "goal-swimming", "goal-mobility", "goal-pain-free"]) {
    assertControl(id, [/onClick=/, /announce\(/]);
  }
});

test("nutrition items and add product expose visible actions", () => {
  for (const id of ["meal-cottage-cheese", "meal-banana", "meal-rice-chicken", "nutrition-add-product"]) {
    assertControl(id, [/onClick=/, /announce\(/]);
  }
});

test("builder exercise menus expose visible actions", () => {
  assertControl("builder-exercise-menu", [/onClick=/, /announce\(/]);
});

test("profile items expose visible actions", () => {
  for (const id of ["profile-goals", "profile-schedule", "profile-limits", "profile-settings"]) {
    assertControl(id, [/onClick=/, /announce\(/]);
  }
});

test("device sources expose visible actions", () => {
  for (const id of ["source-health-connect", "source-strava", "source-pool"]) {
    assertControl(id, [/onClick=/, /announce\(/]);
  }
});
