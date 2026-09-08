import test from "node:test";
import assert from "node:assert/strict";

import {
  coverage,
  coverageLabel,
  formatRange,
  programmingRows,
  safetyBlocks,
  techniqueBlocks,
  whyEmpty,
  whyNoMedia
} from "../src/features/catalog/technique.ts";

const emptyTechnique = {
  setup: "",
  startPosition: "",
  executionSteps: [],
  keyCues: [],
  breathing: "",
  tempo: "",
  rangeOfMotion: "",
  finishReturn: ""
};

const emptySafety = {
  commonErrors: [],
  stopSigns: [],
  contraindications: [],
  regressions: [],
  progressions: [],
  injuryNotes: ""
};

const emptyProgramming = {
  volumeType: "",
  setsMin: null,
  setsMax: null,
  repsMin: null,
  repsMax: null,
  durationMinSeconds: null,
  durationMaxSeconds: null,
  distanceMinMeters: null,
  distanceMaxMeters: null,
  cyclesMin: null,
  cyclesMax: null,
  restSeconds: null,
  intensityType: "",
  intensityMin: null,
  intensityMax: null,
  stopCondition: ""
};

test("пустая запись даёт все восемь полей техники, и все — без данных", () => {
  // Экран называет каждое поле мастер-шаблона, даже когда текста нет: иначе
  // непонятно, чего именно не хватает.
  const blocks = techniqueBlocks(emptyTechnique);
  assert.equal(blocks.length, 8);
  assert.deepEqual(coverage(blocks), { filled: 0, total: 8 });
  assert.equal(coverageLabel(blocks), "Не заполнено ни одного поля из 8");
});

test("пробелы — это не текст", () => {
  // Иначе поле из одних пробелов считалось бы заполненным и экран соврал бы
  // о полноте записи.
  const blocks = techniqueBlocks({ ...emptyTechnique, setup: "   ", keyCues: ["", " "] });
  assert.deepEqual(coverage(blocks), { filled: 0, total: 8 });
});

test("заполненные поля попадают в блок и считаются", () => {
  const blocks = techniqueBlocks({
    ...emptyTechnique,
    setup: "Скамья под 30°",
    executionSteps: ["Опустить", "Выжать"]
  });
  const setup = blocks.find((block) => block.key === "setup");
  assert.deepEqual(setup.lines, ["Скамья под 30°"]);
  assert.deepEqual(blocks.find((block) => block.key === "executionSteps").lines, ["Опустить", "Выжать"]);
  assert.equal(coverageLabel(blocks), "Заполнено 2 полей из 8");
});

test("безопасность разбирается теми же правилами и своим списком полей", () => {
  const blocks = safetyBlocks({ ...emptySafety, contraindications: ["Боль в плече"] });
  assert.equal(blocks.length, 6);
  assert.deepEqual(coverage(blocks), { filled: 1, total: 6 });
});

test("диапазон читается и по одной границе", () => {
  assert.equal(formatRange(3, 5, "×"), "3–5 ×");
  assert.equal(formatRange(4, 4, "×"), "4 ×");
  assert.equal(formatRange(3, null, "раз"), "от 3 раз");
  assert.equal(formatRange(null, 12, "раз"), "до 12 раз");
  assert.equal(formatRange(null, null, "раз"), null);
  assert.equal(formatRange(60, 80, ""), "60–80");
});

test("у пустой дозировки нет ни одной строки", () => {
  // Шестнадцать прочерков утопили бы то, что известно.
  assert.deepEqual(programmingRows(emptyProgramming), []);
});

test("в дозировке показывается только то, что пришло", () => {
  const rows = programmingRows({
    ...emptyProgramming,
    setsMin: 3,
    setsMax: 4,
    repsMin: 8,
    repsMax: 12,
    restSeconds: 90,
    stopCondition: "до отказа техники"
  });
  assert.deepEqual(rows, [
    { label: "Подходы", value: "3–4 ×" },
    { label: "Повторения", value: "8–12 раз" },
    { label: "Отдых", value: "90 с" },
    { label: "Останавливаться", value: "до отказа техники" }
  ]);
});

test("тип интенсивности попадает в подпись строки", () => {
  const rows = programmingRows({ ...emptyProgramming, intensityType: "%1ПМ", intensityMin: 60, intensityMax: 80 });
  assert.deepEqual(rows, [{ label: "Интенсивность (%1ПМ)", value: "60–80" }]);
});

test("пустота объясняется статусом записи, а не молчанием", () => {
  assert.match(whyEmpty("in_review"), /проверк/i);
  assert.match(whyEmpty("approved"), /энциклопедии нет/i);
  assert.match(whyEmpty("draft"), /черновик/i);
  assert.match(whyEmpty("rejected"), /отклонил/i);
  assert.match(whyEmpty("невиданный статус"), /неизвестен/i);
  assert.match(whyNoMedia("draft"), /без прав/i);
});
