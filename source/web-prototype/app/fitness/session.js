// Session timestamps use milliseconds, durations returned to the UI use seconds.
// Keep the state plain JSON: a reload must not depend on reattaching a timer.
function requireValue(ok, message) {
  if (!ok) throw new Error(message);
}

function exercise(id) {
  requireValue(Number.isSafeInteger(id) && id > 0, 'Выберите упражнение из каталога.');
  return { id, sets: [], done: false };
}

function stamp(now) {
  requireValue(Number.isSafeInteger(now) && now >= 0 && now <= 8640000000000000,
    'Некорректное время занятия.');
  return now;
}

export function start(ids, now = Date.now()) {
  requireValue(Array.isArray(ids) && ids.length > 0, 'Добавьте упражнение в план.');
  stamp(now);
  const id = globalThis.crypto?.randomUUID?.() ?? (now + '-' + Math.random().toString(36).slice(2));
  return {
    id, startedAt: now, pausedAt: null, pausedMs: 0, restUntil: 0,
    items: Array.from(ids, exercise), index: 0, archive: [], undo: null
  };
}

export function elapsed(s, now = Date.now()) {
  return Math.max(0, Math.floor(((s.pausedAt ?? stamp(now)) - s.startedAt - s.pausedMs) / 1000));
}

export function restLeft(s, now = Date.now()) {
  return Math.max(0, Math.ceil((s.restUntil - (s.pausedAt ?? stamp(now))) / 1000));
}

export function pause(s, now = Date.now()) {
  if (s.pausedAt == null) s.pausedAt = Math.max(s.startedAt + s.pausedMs, stamp(now));
}

export function resume(s, now = Date.now()) {
  if (s.pausedAt == null) return;
  const delta = Math.max(0, stamp(now) - s.pausedAt);
  s.pausedMs += delta;
  s.restUntil = s.restUntil > s.pausedAt ? s.restUntil + delta : 0;
  if (s.lastAction?.restUntil > s.pausedAt) s.lastAction.restUntil += delta;
  s.pausedAt = null;
}

export function skipRest(s) {
  s.restUntil = 0;
}

export function changeRest(s, seconds, now = Date.now()) {
  active(s);
  requireValue(Number.isSafeInteger(seconds), 'Укажите секунды.');
  const remaining = Math.max(0, s.restUntil - stamp(now)) + seconds * 1000;
  s.restUntil = remaining > 0 ? stamp(now + remaining) : 0;
}

// Keep replaced exercise history attached to the right slot after reordering.
export function moveExercise(s, from, to) {
  active(s);
  for (const i of [from,to]) requireValue(Number.isInteger(i) && s.items[i], 'Выберите упражнение.');
  const order = s.items.map((_,i)=>i);
  order.splice(to,0,...order.splice(from,1));
  const remap = i => order.indexOf(i);
  s.items = order.map(i=>s.items[i]);
  s.index = remap(s.index);
  for (const item of s.archive) item.index = remap(item.index);
  if (s.undo) s.undo.index = remap(s.undo.index);
  if (s.pair) s.pair = s.pair.map(remap);
  s.lastAction = null;
}

export function selectExercise(s, index) {
  active(s);
  requireValue(Number.isInteger(index) && s.items[index], 'Выберите упражнение.');
  s.index = index;
  s.items[index].done = false;
  delete s.items[index].skipped;
  s.undo = null;
  s.lastAction = null;
  s.pair = null;
  skipRest(s);
}

// Store only the affected exercise, never the session or a chain of undo states.
export function recordAction(s, action) {
  const index = s.index;
  const before = structuredClone(active(s));
  const restUntil = s.restUntil;
  action(s);
  delete s.items[index].form;
  s.lastAction = { index, before, restUntil };
}

export function undoAction(s) {
  if (!s.lastAction || s.pausedAt != null) return false;
  const {index, before, restUntil} = s.lastAction;
  s.index = index;
  s.items[index] = before;
  s.restUntil = restUntil;
  s.lastAction = null;
  return true;
}

export function pairExercises(s, partner) {
  active(s);
  requireValue(Number.isInteger(partner) && partner!==s.index && s.items[partner] && !s.items[partner].done,
    'Для суперсета нужно второе незавершённое упражнение.');
  s.pair=[s.index,partner];
  s.lastAction=null;
}

export function logInterval(s, fields, restSec, now = Date.now()) {
  const item=active(s);
  const alternating=s.pair?.includes(s.index) && fields.kind!=='warmup';
  const partner=alternating ? s.pair.find(i=>i!==s.index) : null;
  if (alternating) requireValue(s.items[partner] && !s.items[partner].done, 'Проверьте состав суперсета.');
  const noRest=fields.kind==='drop' || (alternating && s.index===s.pair[0]);
  logSet(s,fields,noRest?0:restSec,now);
  if (alternating) {
    item.superset=s.items[partner].id;
    s.index=partner;
  }
}

function current(s) {
  const item = s.items[s.index];
  requireValue(item && !item.done, 'Упражнение завершено.');
  return item;
}

function active(s) {
  requireValue(s.pausedAt == null, 'Сначала продолжите тренировку.');
  return current(s);
}

function amount(raw, min, label, integer = true) {
  const value = typeof raw === 'string' && /^\d+(?:[.,]\d+)?$/.test(raw.trim())
    ? Number(raw.trim().replace(',', '.')) : raw;
  requireValue(Number.isFinite(value) && value >= min && value <= Number.MAX_SAFE_INTEGER &&
    (!integer || Number.isInteger(value)), label);
  return value;
}

// The caller submits only the fields applicable to this exercise. Reject mixed
// input so that stale weight/reps never leak into a distance or time entry.
export function normalize(values) {
  requireValue(values && typeof values === 'object', 'Заполните результат подхода.');
  const keys = Object.keys(values).filter(k=>!['kind','rpe','rir','laps'].includes(k)).sort().join(',');
  requireValue(['reps', 'reps,weight', 'seconds', 'meters', 'meters,seconds'].includes(keys),
    'Проверьте поля подхода.');
  const set = {};
  if (values.kind !== undefined) {
    requireValue(['work','warmup','drop'].includes(values.kind), 'Выберите тип подхода.');
    set.kind = values.kind;
  }
  for (const [key,min,max] of [['rpe',1,10],['rir',0,10],['laps',1,9999]]) {
    if (values[key] === undefined) continue;
    const message = 'Допустимый диапазон ' + min + '–' + max + '.';
    const n = amount(values[key], min, message);
    requireValue(n <= max, message);
    set[key] = n;
  }
  if (Object.hasOwn(values, 'weight')) {
    set.weight = amount(values.weight, 0, 'Укажите вес в кг, от нуля.', false);
  }
  if (Object.hasOwn(values, 'reps')) {
    set.reps = amount(values.reps, 1, 'Укажите целое число повторений от 1.');
  }
  if (Object.hasOwn(values, 'meters')) {
    set.meters = amount(values.meters, Number.MIN_VALUE, 'Укажите дистанцию больше нуля.', false);
  }
  if (Object.hasOwn(values, 'seconds')) {
    set.seconds = amount(values.seconds, 1, 'Укажите целое число секунд от 1.');
  }
  return set;
}

export function logSet(s, values, restSec = 60, now = Date.now()) {
  const item = active(s);
  const set = normalize(values);
  const rest = amount(restSec, 0, 'Укажите отдых в целых секундах, от нуля.');
  const end = stamp(stamp(now) + rest * 1000);
  item.sets.push(set);
  s.restUntil = rest ? end : 0;
  s.undo = null;
  return set;
}

function setsAt(s, index) {
  const { sets } = current(s);
  requireValue(Number.isInteger(index) && index >= 0 && index < sets.length,
    'Выберите записанный подход.');
  return sets;
}

export function editSet(s, setIndex, values) {
  const sets = setsAt(s, setIndex);
  const set = normalize(values);
  const fields = x => ['weight','reps','seconds','meters'].filter(k=>k in x).join();
  const addingTime = fields(sets[setIndex])==='meters' && fields(set)==='seconds,meters';
  requireValue(addingTime || fields(set)===fields(sets[setIndex]), 'Исправьте все поля выбранного подхода.');
  sets[setIndex] = set;
  return set;
}

export function removeSet(s, setIndex) {
  const sets = setsAt(s, setIndex);
  if (setIndex === sets.length - 1) skipRest(s);
  return sets.splice(setIndex, 1)[0];
}

export function advance(s) {
  if (s.items.every(item => item.done)) return true;
  const item = active(s);
  item.done = true;
  if (!item.sets.length) item.skipped = true;
  skipRest(s);
  s.undo = null;
  s.lastAction = null;
  s.pair = null;
  const next = s.items.findIndex((x, i) => i > s.index && !x.done);
  const index = next === -1 ? s.items.findIndex(x => !x.done) : next;
  if (index === -1) return true;
  s.index = index;
  return false;
}

export function replaceExercise(s, newId) {
  const previous = active(s);
  const replacement = exercise(newId);
  requireValue(previous.id !== newId, 'Выберите другое упражнение.');
  s.lastAction = null;
  s.pair = null;
  s.undo = { index: s.index, previous };
  if (previous.sets.length) {
    s.archive.push({ ...previous, index: s.index, done: true, replaced: true });
  }
  s.items[s.index] = replacement;
  skipRest(s);
}

export function undoReplace(s) {
  if (!s.undo || s.undo.index !== s.index || s.items[s.index].sets.length) return false;
  const { previous } = s.undo;
  if (previous.sets.length) s.archive.pop();
  s.items[s.index] = previous;
  s.undo = null;
  skipRest(s);
  return true;
}

// finish is pure. Use the session ID as the key in history to make retries safe.
export function finish(s, now = Date.now()) {
  const items = [];
  function append(item) {
    const { id, done, sets, skipped, replaced } = item;
    items.push({
      id, sets: sets.map(set => ({ ...set })), done: done || sets.length > 0,
      ...(item.note ? {note:item.note} : {}),
      ...(item.sport ? {sport:item.sport} : {}),
      ...(item.superset ? {superset:item.superset} : {}),
      ...(skipped ? { skipped: true } : {}), ...(replaced ? { replaced: true } : {})
    });
  }
  s.items.forEach((item, index) => {
    for (const old of s.archive) if (old.index === index) append(old);
    append(item);
  });
  return {
    id: s.id, startedAt: s.startedAt,
    finishedAt: Math.max(s.startedAt + s.pausedMs, s.pausedAt ?? 0, stamp(now)),
    duration: elapsed(s, now), items,
    ...(s.note ? {note:s.note} : {}),
    ...(s.effort ? {effort:s.effort} : {}),
    ...(s.targets ? {targets:structuredClone(s.targets)} : {})
  };
}

// Prefer the first unit given by the catalogue for mixed prescriptions.
export function units(exercise) {
  const { sec, sport, name = '', eq = '', vol = '' } = exercise;
  if (sport === 'bike' || sec === 33 || sec === 34) return 'ride';
  if (sport === 'swim' || sec === 29 || sec === 30) return 'meters';
  if (sport === 'ball' || sec === 31 || sec === 32) {
    return /×\d+[–-]\d+ с |раундов/.test(vol) ? 'seconds' : 'reps';
  }
  if (/\bcarry\b/i.test(name) || sec === 22) return 'meters';
  if (sec === 25) return /curl/i.test(name) ? 'strength' : 'seconds';
  if ([16, 17, 18, 20, 21, 27, 28].includes(sec)) return 'seconds';
  const first = vol.split(/ или | \/ /)[0];
  if (/\d м(?:$|[ /])/.test(first)) return 'meters';
  if (/\d (?:с(?! паузой)|мин)(?:$|[ /])/.test(first)) return 'seconds';
  if (/wall sit|^trx plank|планка (?:на предплечьях|локтями|ногами)|^боковая планка/i.test(name)) {
    return 'seconds';
  }
  if ([1, 7, 8, 10, 11, 23, 24].includes(sec) ||
      /гантел|штанг|верхний блок|кроссовер|медбол/i.test(eq + ' ' + name)) return 'strength';
  return 'reps';
}
