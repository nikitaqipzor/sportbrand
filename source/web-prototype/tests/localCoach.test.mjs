import assert from "node:assert/strict";
import test, { after } from "node:test";
import { createServer } from "vite";
import { fileURLToPath } from "node:url";

const vite = await createServer({
  configFile: false,
  envDir: false,
  appType: "custom",
  root: fileURLToPath(new URL("..", import.meta.url)),
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
after(async () => await vite.close());
const { localReply } = await vite.ssrLoadModule("/app/fitness/localCoach.js");
const { initial, get } = await vite.ssrLoadModule("/app/fitness/model.js");
const today = "2026-12-31",
  tomorrow = "2027-01-01";
const ask = (text, state = initial(today)) => localReply(text, state, today);
test("questions and negative statements never propose a plan edit", () => {
  const state = initial(today);
  const before = structuredClone(state);
  for (const text of [
    "Нужна ли разминка?",
    "Хочу заминку",
    "Переставить на завтра?",
    "Перенести на завтра?",
    "Сколько минут осталось?",
    "Как тренироваться дома?",
    "Сколько времени займёт тренировка?",
    "Какая тренировка завтра?",
    "Я не хочу менять план",
    "Не переноси на завтра",
    "Что делать, если у меня 15 минут?",
    "Не заменяй штангу гантелями",
    "Куда перенести тренировку?",
    "Сегодня дома плохая погода",
    "У меня 30 минут и я не хочу менять план",
    "Как заменить упражнение дома?",
    "У меня 30 минут?",
    "Я вчера тренировался 30 минут",
    "У меня 15 минут завтра",
    "Через 15 минут занятие",
    "15 минут назад",
  ])
    assert.equal(ask(text, state).changes, undefined, text);
  assert.deepEqual(state, before);
  assert.equal(ask("Нужна ли разминка?").go, "library");
});

test("today, next day and weekly questions use the intended dates over New Year", () => {
  const state = initial(today);
  assert.match(ask("Какая нагрузка на сегодня?", state).text, /Верх тела/);
  assert.match(ask("Какая тренировка завтра?", state).text, /Техника кроля/);
  assert.match(ask("Какие мышцы за неделю?", state).text, /7 дней/);
  assert.match(ask("Что на сегодня?", state).text, /65 мин/);
  assert.equal(ask("Что с питанием?", state).go, "nutrition");
  assert.equal(ask("Восстановление", state).go, "wellness");
  state.plans[tomorrow] = {
    ...state.plans[tomorrow],
    extra: [state.plans[today]],
  };
  const next = ask("Завтра", state);
  assert.match(next.text, /Техника кроля/);
  assert.match(next.text, /Верх тела/);
  delete state.plans[tomorrow];
  assert.match(ask("Что завтра?", state).text, /нет плана/);
  assert.equal(ask("Что завтра?", state).changes, undefined);
  assert.equal(ask("Не переноси на завтра", state).changes, undefined);
  assert.equal(ask("Перенести на завтра?", state).changes, undefined);
});

test("plan commands stay local even when an edit is refused or unnecessary", () => {
  const state = initial(today);
  const move = "Перенести на завтра";
  const shorten = "У меня 30 минут";
  for (const text of [
    move,
    shorten,
    "У меня 120 минут",
    "Замени штангу на гантели",
    "Адаптируй тренировку для дома",
  ]) {
    assert.equal(ask(text, state).localOnly, true, text);
    const empty = ask(text, initial());
    assert.equal(empty.changes, undefined, text);
    assert.equal(empty.localOnly, true, text);
  }
  assert.equal(ask(move, state).changes, undefined);
  delete state.plans[tomorrow];
  assert.equal(ask(move, state).localOnly, true);
  state.prefs.painNow = true;
  assert.equal(ask(shorten, state).localOnly, true);
  assert.equal(ask(shorten, state).changes, undefined);
  assert.equal(ask("Как прошла неделя?", state).localOnly, undefined);
});

test("a requested move is a preview only and preserves existing sessions", () => {
  const state = initial(today);
  assert.equal(ask("Перенести на завтра", state).changes, undefined);
  delete state.plans[tomorrow];
  const preview = ask("Перенести на завтра", state).changes;
  assert.deepEqual(preview[tomorrow], state.plans[today]);
  assert.deepEqual(preview[today].ids, []);
  assert.equal(state.plans[tomorrow], undefined);
  assert.deepEqual(
    ask("Пожалуйста, перенеси тренировку на завтра.", state).changes,
    preview,
  );
  state.plans[today] = { ...state.plans[today], extra: [state.plans[today]] };
  assert.equal(ask("Перенести на завтра", state).changes, undefined);
});

test("completed workouts protect their dates without blocking other days", () => {
  const state = initial(today);
  delete state.plans[tomorrow];
  const move = "Перенести на завтра";
  const shorten = "У меня 30 минут";
  const done = {
    date: today,
    title: state.plans[today].title,
    duration: 900,
    items: [{ id: 19, sets: [{ reps: 10 }] }],
  };
  for (const text of [move, shorten]) {
    assert.ok(ask(text, state).changes, text);
    state.history = [{ ...done, date: "2026-12-30" }];
    assert.ok(ask(text, state).changes, text);
    state.history.push(done);
    const before = structuredClone(state);
    const reply = ask(text, state);
    assert.equal(reply.localOnly, true);
    assert.equal(reply.go, "plan");
    assert.match(reply.text, /завершённая тренировка/);
    assert.equal(reply.changes, undefined);
    assert.deepEqual(state, before);
    state.history = [];
  }
  state.history = [{ ...done, date: tomorrow }];
  assert.equal(ask(move, state).changes, undefined);
  assert.ok(ask(shorten, state).changes);
});

test("time limits shorten only when needed, including repeated imported IDs", () => {
  for (const limit of [
    "У меня 30 минут",
    "  У МЕНЯ   30 мин. ",
    "Сократи тренировку до 30 минут",
    "Есть только 30 мин",
    "30мин",
  ]) {
    const state = initial(today);
    const next = ask(limit, state).changes?.[today];
    assert.ok(next && next.ids.length > 0 && next.minutes <= 30, limit);
    assert.ok(next.ids.length < state.plans[today].ids.length);
    state.plans[today] = next;
    assert.equal(ask(limit, state).changes, undefined);
  }
  assert.equal(ask("У меня 1 минута").changes, undefined);
  assert.equal(ask("У меня 120 минут").changes, undefined);
  const state = initial(today);
  state.plans[today] = { ...state.plans[today], ids: [19, 19] };
  assert.match(ask("У меня 5 минут", state).text, /недостаточно/);
});

test("a home adaptation previews the venue once and keeps an already suitable plan", () => {
  const state = initial(today);
  const command = "Адаптируй тренировку для дома";
  state.plans[today] = { ...state.plans[today], ids: [1], place: "gym" };
  const preview = ask(command, state);
  const home = preview.changes[today];
  assert.equal(home.place, "home");
  assert.equal(get(home.ids[0]).gear, "body");
  assert.equal(state.plans[today].place, "gym");
  assert.match(preview.text, /Дома/);
  state.plans[today] = home;
  const repeated = ask(command, state);
  assert.equal(repeated.changes, undefined);
  assert.equal(repeated.localOnly, true);
  assert.equal(repeated.go, "plan");
  assert.match(repeated.text, /уже запланирована дома/);
  state.plans[today] = { ...home, place: "gym", minutes: 42 };
  assert.deepEqual(ask(command, state).changes[today], { ...home, minutes: 42 });
});

test("explicit equipment commands preserve exclusions and workout restrictions", () => {
  const state = initial(today);
  state.plans[today] = { ...state.plans[today], ids: [426] };
  const weights = ask("Замени штангу на гантели", state).changes[today].ids;
  assert.equal(get(weights[0]).gear, "dumbbell");
  assert.equal(
    ask("Как заменить штангу на гантели?", state).changes,
    undefined,
  );
  state.prefs.excluded = weights;
  assert.ok(
    !ask("Замени штангу на гантели", state).changes?.[today].ids.includes(
      weights[0],
    ),
  );
  state.plans[today] = { ...state.plans[today], ids: [1] };
  const home = ask("Адаптируй тренировку для дома", state);
  assert.equal(get(home.changes[today].ids[0]).gear, "body");
  assert.equal(ask("Болит плечо, хочу 20 минут", state).go, "wellness");
  state.prefs.checkins[today] = {
    sleep: 8,
    energy: 4,
    recovery: 4,
    discomfort: ["Колени"],
  };
  assert.equal(ask("Адаптируй тренировку для дома", state).changes, undefined);
  const active = {
    ...initial(today),
    active: { items: [{ id: 1, sets: [] }], index: 0 },
  };
  assert.equal(ask("У меня 30 минут", active).go, "resume");
  assert.equal(ask("У меня 30 минут", active).localOnly, true);
});
