import test from "node:test";
import assert from "node:assert/strict";
import { buildSeed } from "./generate-exercise-seed.mjs";

const contentRoot = new URL("../../../content/", import.meta.url);

test("buildSeed maps the versioned catalog into the API import contract", async () => {
  const seed = await buildSeed({
    contentRoot,
    generatedAt: "2026-09-08T00:00:00Z",
  });

  assert.equal(seed.schemaVersion, 1);
  assert.equal(seed.contentVersion, 1);
  assert.equal(seed.contentLocale, "ru-RU");
  assert.equal(seed.generatedAt, "2026-09-08T00:00:00Z");
  assert.equal(seed.exercises.length, 918);
  assert.equal(seed.exercises[0].exerciseId, "exercise_0001");
  assert.equal(seed.exercises.at(-1).exerciseId, "exercise_0918");
  assert.equal(seed.exercises[0].nameRu, "Жим от груди сидя (Seated Chest Press)");
  assert.equal(seed.exercises[0].sport, "general_fitness");
  assert.equal(seed.exercises[0].section, "machines-and-cable-stations");
  assert.equal(seed.exercises[0].reviewStatus, "draft");
  assert.equal(seed.exercises[0].mediaStatus, "draft");
  assert.equal(seed.exercises[0].publicationStatus, "published");
  assert.ok(seed.dictionaries.sport.some((entry) => entry.code === "general_fitness"));
  assert.ok(seed.dictionaries.equipment.some((entry) => entry.code === "cable_machine"));
  assert.ok(seed.dictionaries.goal_tag.some((entry) => entry.code.startsWith("target_")));
});

test("buildSeed requires an explicit deterministic generation timestamp", async () => {
  await assert.rejects(
    buildSeed({ contentRoot }),
    /generatedAt must be provided as an RFC3339 timestamp/,
  );
});
