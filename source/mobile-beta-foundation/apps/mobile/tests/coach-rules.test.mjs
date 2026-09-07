import test from "node:test";
import assert from "node:assert/strict";

import { DISCLAIMER, EMPTY_TEXT, notesFor } from "../src/features/coach/rules.ts";

const today = (patch = {}) => ({
  date: "2026-09-07",
  checkIn: null,
  readiness: null,
  session: null,
  adjusted: false,
  suggestions: [],
  ...patch
});

const week = (patch = {}) => ({
  from: "2026-09-07",
  to: "2026-09-13",
  plan: null,
  days: [],
  plannedSessions: 0,
  completedSessions: 0,
  ...patch
});

const profile = (patch = {}) => ({
  displayName: "Ник",
  birthDate: "1994-01-01",
  birthYear: 1994,
  age: 32,
  sex: "male",
  heightCm: 178,
  weightKg: 74,
  timezone: "Europe/Moscow",
  units: "metric",
  updatedAt: "2026-09-07T06:00:00Z",
  ...patch
});

const ids = (notes) => notes.map((note) => note.id);

test("без данных не выводится ничего", () => {
  // Пустой разбор — нормальное состояние. Заполнять экран ради заполненности
  // значит выдумывать.
  assert.deepEqual(notesFor({ today: null, week: null, profile: null, progress: null }), []);
  assert.match(EMPTY_TEXT, /Сказать пока нечего/);
});

test("экран всегда обязан говорить, что он не ИИ", () => {
  assert.match(DISCLAIMER, /не ИИ/);
  assert.match(DISCLAIMER, /правил/);
});

test("у каждой строки есть основание, и оно не пустое", () => {
  // Правило без основания неотличимо от мнения, а мнения у приложения нет.
  const notes = notesFor({
    today: today({ suggestions: [{ exerciseId: "e", previousWeightKg: 60, previousSets: 3, suggestedWeightKg: 57.5, suggestedSets: 3, changed: true }] }),
    week: week({ plannedSessions: 3, completedSessions: 1 }),
    profile: profile({ weightKg: null }),
    progress: null
  });
  assert.ok(notes.length > 0);
  for (const note of notes) {
    assert.ok(note.basis.trim() !== "", `${note.id}: нет основания`);
    assert.ok(note.title.trim() !== "" && note.text.trim() !== "", `${note.id}: пустая строка`);
  }
});

test("незаполненное утро — первая строка и повод действовать", () => {
  const notes = notesFor({ today: today(), week: null, profile: null, progress: null });
  assert.deepEqual(ids(notes), ["check-in-missing"]);
  assert.equal(notes[0].tone, "attention");
  assert.equal(notes[0].action.href, "/recovery");
  assert.match(notes[0].basis, /2026-09-07/);
});

test("готовность пересказывается вместе с баллом и его происхождением", () => {
  const notes = notesFor({
    today: today({
      checkIn: { date: "2026-09-07" },
      readiness: { score: 62, components: [], decision: { band: "easier", intensityFactor: 0.9, setFactor: 1 } }
    }),
    week: null,
    profile: null,
    progress: null
  });
  const note = notes.find((item) => item.id === "readiness");
  assert.equal(note.title, "Полегче обычного");
  assert.match(note.basis, /62 из 100/);
  // Балл — пересказ ответов человека, и это сказано прямо.
  assert.match(note.basis, /из ваших ответов/);
  assert.equal(note.tone, "attention");
});

test("ограничение по одному ответу называется отдельной строкой", () => {
  const notes = notesFor({
    today: today({
      checkIn: { date: "2026-09-07" },
      readiness: { score: 71, components: [], decision: { band: "light", intensityFactor: 0.8, setFactor: 0.8, cap: "soreness" } }
    }),
    week: null,
    profile: null,
    progress: null
  });
  const cap = notes.find((item) => item.id === "readiness-cap");
  assert.match(cap.text, /боль/i);
  assert.match(cap.basis, /soreness/);
});

test("сегодняшний день плана виден, пока по нему ничего не записано", () => {
  // 7 сентября 2026 — понедельник, ISO-день 1.
  const notes = notesFor({
    today: today({ checkIn: { date: "2026-09-07" } }),
    week: week({
      plan: { id: "p", name: "Сила 3×", origin: "template", createdAt: "", days: [] },
      days: [{ date: "2026-09-07", weekday: 1, planned: { weekday: 1, kind: "gym", title: "Ноги", rest: false, exercises: [] }, workouts: [] }],
      plannedSessions: 3,
      completedSessions: 0
    }),
    profile: null,
    progress: null
  });
  const note = notes.find((item) => item.id === "today-planned");
  assert.equal(note.title, "Сегодня по плану: Ноги");
  assert.equal(note.action.href, "/plan/day/1");
});

test("начатая тренировка убирает напоминание о дне плана", () => {
  const notes = notesFor({
    today: today({ checkIn: { date: "2026-09-07" } }),
    week: week({
      plan: { id: "p", name: "Сила 3×", origin: "template", createdAt: "", days: [] },
      days: [
        {
          date: "2026-09-07",
          weekday: 1,
          planned: { weekday: 1, kind: "gym", title: "Ноги", rest: false, exercises: [] },
          workouts: [{ id: "w", title: "Ноги", status: "completed" }]
        }
      ],
      plannedSessions: 3,
      completedSessions: 1
    }),
    profile: null,
    progress: null
  });
  assert.equal(ids(notes).includes("today-planned"), false);
});

test("день отдыха не превращается в лёгкую тренировку", () => {
  const notes = notesFor({
    today: today({ checkIn: { date: "2026-09-07" } }),
    week: week({
      plan: { id: "p", name: "Сила 3×", origin: "template", createdAt: "", days: [] },
      days: [{ date: "2026-09-07", weekday: 1, planned: { weekday: 1, kind: "rest", title: "Отдых", rest: true, exercises: [] }, workouts: [] }]
    }),
    profile: null,
    progress: null
  });
  const note = notes.find((item) => item.id === "today-rest");
  assert.match(note.text, /отсутствие нагрузки/);
});

test("счёт недели назван счётом строк, а не оценкой нагрузки", () => {
  const notes = notesFor({ today: null, week: week({ plannedSessions: 4, completedSessions: 2 }), profile: null, progress: null });
  const note = notes.find((item) => item.id === "week-count");
  assert.equal(note.title, "Неделя: 2 из 4");
  assert.match(note.text, /счёт строк/);
});

test("пустой профиль называет, что именно не считается без этих полей", () => {
  const notes = notesFor({
    today: null,
    week: null,
    profile: profile({ weightKg: null, sex: null }),
    progress: null
  });
  const note = notes.find((item) => item.id === "profile-incomplete");
  assert.match(note.text, /вес/);
  assert.match(note.text, /пол/);
  assert.match(note.text, /расход в покое/);
});

test("заполненный профиль не поминается вовсе", () => {
  const notes = notesFor({ today: null, week: null, profile: profile(), progress: null });
  assert.equal(ids(notes).includes("profile-incomplete"), false);
});

test("без начатых тренировок про доведённые до конца молчим", () => {
  const empty = {
    window: { from: "2026-06-09", to: "2026-09-07" },
    strength: [],
    weeklyVolume: [],
    adherence: { weeks: [], totals: { started: 0, completed: 0, cancelled: 0, inProgress: 0, completionRate: 0, weeksInWindow: 13, weeksWithTraining: 0 } }
  };
  assert.equal(ids(notesFor({ today: null, week: null, profile: null, progress: empty })).includes("adherence"), false);
});

test("разбор детерминирован: те же данные — те же строки", () => {
  const input = {
    today: today({ checkIn: { date: "2026-09-07" }, readiness: { score: 80, components: [], decision: { band: "full", intensityFactor: 1, setFactor: 1 } } }),
    week: week({ plannedSessions: 3, completedSessions: 3 }),
    profile: profile(),
    progress: null
  };
  assert.deepEqual(notesFor(input), notesFor(input));
});
