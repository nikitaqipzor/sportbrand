import test from "node:test";
import assert from "node:assert/strict";

import { localDay } from "../src/features/readiness/local-day.ts";
import {
  BAND_EXPLANATIONS,
  BAND_TITLES,
  COMPONENT_LABELS,
  ENERGY_LABELS,
  labelFor,
  SLEEP_QUALITY_LABELS,
  SORENESS_LABELS,
  STRESS_LABELS
} from "../src/features/readiness/wording.ts";

test("каждая ступень каждой шкалы подписана словами", () => {
  for (const labels of [SLEEP_QUALITY_LABELS, ENERGY_LABELS, STRESS_LABELS, SORENESS_LABELS]) {
    for (const answer of [1, 2, 3, 4, 5]) {
      // Голое число от одного до пяти каждый толкует по-своему, а от этих
      // ответов зависит нагрузка.
      assert.equal(typeof labels[answer], "string", `ступень ${answer} без подписи`);
      assert.ok(labels[answer].length > 0);
    }
  }
});

test("у каждой полосы есть название и объяснение", () => {
  for (const band of ["full", "steady", "easier", "light", "rest"]) {
    assert.equal(typeof BAND_TITLES[band], "string");
    assert.equal(typeof BAND_EXPLANATIONS[band], "string");
  }
  // Отдых называется отдыхом, а не «сниженной нагрузкой».
  assert.match(BAND_TITLES.rest, /отдых/i);
});

test("каждое слагаемое готовности названо по-русски", () => {
  for (const key of ["sleepDuration", "sleepQuality", "energy", "stress", "soreness"]) {
    assert.equal(typeof COMPONENT_LABELS[key], "string", `слагаемое ${key} без названия`);
  }
});

test("неизвестный ответ не подменяется выдуманной подписью", () => {
  assert.equal(labelFor(ENERGY_LABELS, 9), "9 из 5");
});

test("локальный день берётся из часов устройства, а не из UTC", () => {
  // Вечер 7 сентября в поясе UTC+3 — это всё ещё 7 сентября, хотя в UTC уже
  // может быть следующий день. toISOString здесь дал бы неверную дату.
  const evening = new Date(2026, 8, 7, 23, 30, 0);

  assert.equal(localDay(evening), "2026-09-07");
});

test("однозначные месяц и день дополняются нулём", () => {
  assert.equal(localDay(new Date(2026, 0, 5, 12, 0, 0)), "2026-01-05");
});
