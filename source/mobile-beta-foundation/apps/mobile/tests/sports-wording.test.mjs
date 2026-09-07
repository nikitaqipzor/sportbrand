import test from "node:test";
import assert from "node:assert/strict";

import {
  distanceToMetres,
  effortLabel,
  formatAccuracy,
  formatDistance,
  formatDuration,
  MAX_EFFORT,
  SPORT_FORMS
} from "../src/features/sports/wording.ts";

test("километры переводятся в метры один раз, на клиенте", () => {
  // Хранение в метрах — решение сервера, и экран не должен отправлять то одну
  // единицу, то другую.
  assert.equal(distanceToMetres("20", "kilometres"), 20000);
  assert.equal(distanceToMetres("1500", "metres"), 1500);
  assert.equal(distanceToMetres("20,5", "kilometres"), 20500);
});

test("пустое поле — это «не указано», а мусор — ошибка", () => {
  // Их нельзя смешивать: первое сохраняется, второе обязано остановить отправку.
  assert.equal(distanceToMetres("", "metres"), null);
  assert.equal(distanceToMetres("   ", "metres"), null);
  assert.ok(Number.isNaN(distanceToMetres("далеко", "metres")));
  assert.ok(Number.isNaN(distanceToMetres("-5", "metres")));
  assert.ok(Number.isNaN(distanceToMetres("0", "metres")));
});

test("дистанция показывается в километрах, когда их больше тысячи метров", () => {
  assert.equal(formatDistance(1500), "1.5 км");
  assert.equal(formatDistance(2000), "2 км");
  assert.equal(formatDistance(650), "650 м");
});

test("неуказанная дистанция рисуется прочерком, а не нулём", () => {
  assert.equal(formatDistance(null), "—");
  assert.equal(formatDistance(0), "—");
});

test("длительность читается словами", () => {
  assert.equal(formatDuration(45), "45 мин");
  assert.equal(formatDuration(60), "1 ч");
  assert.equal(formatDuration(75), "1 ч 15 мин");
});

test("точность без бросков — прочерк, а не ноль процентов", () => {
  // Ноль означал бы «ни разу не попал»; это другое утверждение.
  assert.equal(formatAccuracy(null), "—");
  assert.equal(formatAccuracy(0), "0%");
  assert.equal(formatAccuracy(0.7), "70%");
});

test("каждая ступень тяжести подписана словами", () => {
  for (let effort = 1; effort <= MAX_EFFORT; effort += 1) {
    assert.equal(typeof effortLabel(effort), "string");
    assert.notEqual(effortLabel(effort), "");
  }
});

test("каждый вид спорта говорит, чего приложение не умеет", () => {
  for (const form of Object.values(SPORT_FORMS)) {
    // Датчиков нет, и экран обязан сказать это прямо, а не показывать
    // правдоподобные пульс и мощность, как прототип.
    assert.equal(typeof form.limits, "string");
    assert.ok(form.limits.length > 20, `${form.key}: слишком короткое объяснение`);
  }
});

test("поля спрашиваются только там, где они осмысленны", () => {
  assert.equal(SPORT_FORMS.swimming.pool, true);
  assert.equal(SPORT_FORMS.cycling.pool, false);
  // У баскетбола нет дистанции, у плавания и вело нет бросков.
  assert.equal(SPORT_FORMS.basketball.distance, null);
  assert.equal(SPORT_FORMS.basketball.shots, true);
  assert.equal(SPORT_FORMS.swimming.shots, false);
  assert.equal(SPORT_FORMS.cycling.distance, "kilometres");
});
