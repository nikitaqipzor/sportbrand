import test from "node:test";
import assert from "node:assert/strict";

import {
  basicsFromProfile,
  basicsToPatch,
  emptyBasics,
  orDash
} from "../src/features/profile/basics-form.ts";
import { MAX_SPORTS, orderedCodes, priorityLabel, toggleSport } from "../src/features/profile/sport-selection.ts";
import { emptyRestriction, restrictionToInput, SEVERITY_LABELS } from "../src/features/profile/restriction-form.ts";
import { ONBOARDING_STEPS } from "../src/features/profile/steps.ts";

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

test("пустое поле очищает значение, а не оставляет прежнее", () => {
  const result = basicsToPatch({ ...emptyBasics, displayName: "  " });

  assert.equal(result.ok, true);
  // Человек, стёрший вес, ожидает, что вес пропадёт. Отсутствие ключа
  // означало бы «не трогать» — это другой смысл.
  assert.equal(result.patch.weightKg, null);
  assert.equal(result.patch.displayName, null);
  assert.equal("weightKg" in result.patch, true);
});

test("запятая — это дробная часть, а не мусор", () => {
  const result = basicsToPatch({ ...emptyBasics, weightKg: "74,5" });

  assert.equal(result.ok && result.patch.weightKg, 74.5);
});

test("невозможные значения не уезжают на сервер", () => {
  const height = basicsToPatch({ ...emptyBasics, heightCm: "12" });
  const year = basicsToPatch({ ...emptyBasics, birthYear: "1799" });
  const text = basicsToPatch({ ...emptyBasics, weightKg: "много" });

  assert.equal(height.ok, false);
  assert.equal(year.ok, false);
  assert.equal(text.ok, false);
  assert.match(height.errors.heightCm, /50/);
});

test("дробный год рождения — не год", () => {
  const result = basicsToPatch({ ...emptyBasics, birthYear: "1994.5" });

  assert.equal(result.ok, false);
});

test("профиль возвращается в форму без потерь и без выдумок", () => {
  const form = basicsFromProfile(profile({ displayName: "Ника", heightCm: 178, sex: "female" }));

  assert.equal(form.displayName, "Ника");
  assert.equal(form.heightCm, "178");
  assert.equal(form.sex, "female");
  // Незаполненное остаётся пустым: ноль здесь был бы выдуманным весом.
  assert.equal(form.weightKg, "");
});

test("неизвестный сервером пол не подставляется вместо ответа", () => {
  const form = basicsFromProfile(profile({ sex: "unknown-value" }));

  assert.equal(form.sex, null);
});

test("не указанное значение рисуется прочерком, а не нулём", () => {
  assert.equal(orDash(null), "—");
  assert.equal(orDash(""), "—");
  assert.equal(orDash(0), "0");
  assert.equal(orDash(178, " см"), "178 см");
});

test("порядок выбора видов спорта — это приоритет", () => {
  let selected = [];
  selected = toggleSport(selected, "strength");
  selected = toggleSport(selected, "swimming");

  assert.deepEqual(selected, ["strength", "swimming"]);
  assert.equal(priorityLabel(0), "Основной");
});

test("снятый и выбранный заново вид уходит в конец", () => {
  let selected = ["strength", "swimming", "cycling"];
  selected = toggleSport(selected, "strength");
  selected = toggleSport(selected, "strength");

  // Человек сам решил, что этот вид теперь менее важен.
  assert.deepEqual(selected, ["swimming", "cycling", "strength"]);
});

test("список видов спорта не растёт сверх серверного предела", () => {
  let selected = Array.from({ length: MAX_SPORTS }, (_, index) => `sport-${index}`);
  selected = toggleSport(selected, "one-more");

  assert.equal(selected.length, MAX_SPORTS);
  assert.equal(selected.includes("one-more"), false);
});

test("сохранённые виды раскладываются по приоритету, а не по порядку ответа", () => {
  const codes = orderedCodes([
    { code: "cycling", priority: 3 },
    { code: "strength", priority: 1 },
    { code: "swimming", priority: 2 }
  ]);

  assert.deepEqual(codes, ["strength", "swimming", "cycling"]);
});

test("ограничение без указанного места не отправляется", () => {
  const result = restrictionToInput(emptyRestriction);

  assert.equal(result.ok, false);
});

test("заметка обрезается по краям, а шкала подписана словами", () => {
  const result = restrictionToInput({ ...emptyRestriction, bodyCode: "knee", note: "  болит после приседаний  " });

  assert.equal(result.ok && result.input.note, "болит после приседаний");
  // Число без подписи человек толкует как угодно — подпись обязана быть у каждой ступени.
  for (const severity of [1, 2, 3, 4, 5]) {
    assert.equal(typeof SEVERITY_LABELS[severity], "string");
  }
});

test("слишком длинная заметка отклоняется до запроса", () => {
  const result = restrictionToInput({ ...emptyRestriction, bodyCode: "knee", note: "я".repeat(501) });

  assert.equal(result.ok, false);
});

test("шагов онбординга ровно пять и порядок закреплён", () => {
  assert.deepEqual([...ONBOARDING_STEPS], ["welcome", "basics", "goal", "sports", "restrictions"]);
});
