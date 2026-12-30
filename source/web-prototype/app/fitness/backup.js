import { z } from "zod";
import { get, initial, stamp } from "./model";
import { defaults } from "./program";
import { validWatchValue } from "./wearableData.js";
const day = z
  .string()
  .regex(/^\d{4}-\d\d-\d\d$/)
  .refine((v) => stamp(new Date(v + "T12:00:00")) === v);
const id = z.number().int().positive();
const amount = z.number().finite().nonnegative().nullish();
const nutrients = { protein: amount, fat: amount, carbs: amount, kcal: amount };
const food = z
  .object({ name: z.string(), ...nutrients, grams: amount })
  .passthrough();
const strings = z.array(z.string());
const imported = (metric) =>
  z
    .object({
      value: z.number().refine((v) => validWatchValue(metric, v)),
      source: z.enum(["mi", "zepp", "csv", "apple"]),
    })
    .strict()
    .optional();
const watchDay = z
  .object({
    sleepMinutes: imported("sleepMinutes"),
    restingHR: imported("restingHR"),
    hrv: imported("hrv"),
    steps: imported("steps"),
    pulse: z
      .object({
        value: z.number().refine((v) => validWatchValue("pulse", v)),
        source: z.literal("bluetooth"),
        time: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
      })
      .strict()
      .optional(),
  })
  .strict()
  .refine((entry) => Object.keys(entry).length > 0);
const profileFields = {
  name: z.string(),
  goal: z.string(),
  sports: strings,
  gear: strings,
  limits: strings,
  excluded: z.array(id),
  preferred: z.array(id),
  days: z.array(z.number().int().min(0).max(6)),
  secondary: strings,
  priorities: strings,
  focuses: z.record(strings),
  minutes: z.number().finite().positive(),
  weeks: z.number().int().positive(),
  autoExtend: z.boolean(),
  painNow: z.boolean(),
};
const draftForm = z.object(profileFields).passthrough();
const plan = z
  .object({
    title: z.string(),
    minutes: z.number().nonnegative(),
    sport: z.string(),
    ids: z.array(id),
    targets: z.record(z.object({}).passthrough()).optional(),
  })
  .passthrough();
const item = z
  .object({
    id,
    sets: z.array(
      z
        .object({
          weight: z.number().nullish(),
          reps: z.number().nullish(),
          meters: z.number().nullish(),
          seconds: z.number().nullish(),
        })
        .passthrough(),
    ),
  })
  .passthrough();
const session = z
  .object({
    id: z.string(),
    date: day,
    items: z.array(item).min(1),
    title: z.string(),
    sport: z.string(),
    archive: z.array(item).optional(),
  })
  .passthrough();
const shape = z
  .object({
    program: z
      .object({
        start: day,
        end: day,
        weeks: z.number().int().positive(),
        autoExtend: z.boolean(),
      })
      .passthrough()
      .nullish(),
    programDraft: z
      .object({ step: z.number().int().min(0).max(5), form: draftForm })
      .passthrough()
      .nullish(),
    chat: z
      .array(
        z.object({
          q: z.string(),
          answer: z.string(),
          online: z.boolean().optional(),
          usage: z
            .object({
              input: z.number().int().nonnegative(),
              output: z.number().int().nonnegative(),
              nanoUSD: z.number().int().nonnegative().nullable(),
            })
            .optional(),
          go: z.string().optional(),
          label: z.string().optional(),
        }),
      )
      .optional(),
    measurements: z.record(day, z.record(z.number().nullable())).optional(),
    prefs: z
      .object({
        name: z.string(),
        goal: z.string(),
        limits: z.array(z.string()),
        gear: z.array(z.string()),
        sports: z.array(z.string()),
        excluded: z.array(id).optional(),
        preferred: z.array(id).optional(),
        days: z.array(z.number().int().min(0).max(6)).optional(),
        secondary: z.array(z.string()).optional(),
        priorities: z.array(z.string()).optional(),
        focuses: z.record(z.array(z.string())).optional(),
        pantry: z
          .array(
            food.extend({
              id: z.union([z.string(), id]),
              ingredients: z.array(food).optional(),
            }),
          )
          .optional(),
        favoriteFoods: z.array(z.union([z.string(), id])).optional(),
        watchDays: z.record(day, watchDay).optional(),
        water: z.record(day, z.number().finite().nonnegative()).optional(),
        nutrientGoals: z.object(nutrients).passthrough().optional(),
        proteinGoal: amount,
        rest: z.number().finite().nonnegative().optional(),
        theme: z.enum(["light", "dark"]).optional(),
        food: z.record(day, z.array(food)),
        checkins: z.record(
          day,
          z
            .object({
              sleep: z.number(),
              energy: z.number(),
              recovery: z.number(),
            })
            .passthrough(),
        ),
      })
      .passthrough(),
    plans: z.record(day, plan.extend({ extra: z.array(plan).optional() })),
    templates: z.array(plan),
    favorite: z.array(id),
    recent: z.array(id),
    active: session
      .extend({
        index: z.number().int().nonnegative(),
        startedAt: z.number(),
        archive: z.array(item),
      })
      .nullable(),
    history: z.array(session.extend({ duration: z.number().nonnegative() })),
    custom: z
      .array(
        z
          .object({
            id: id.min(10000),
            name: z.string().min(1),
            sport: z.enum(["gym", "swim", "ball", "bike"]),
            tech: z.string(),
            target: z.string(),
            eq: z.string(),
            vol: z.string(),
            gear: z.string(),
            sec: z.number(),
            zones: z.array(z.string()),
            display: z.string(),
            title: z.string(),
            variants: z.array(id),
            family: id,
          })
          .passthrough(),
      )
      .optional(),
  })
  .passthrough();
export function validate(raw) {
  if (raw?.version !== undefined && raw.version !== 4)
    throw Error("Неизвестная версия файла");
  const parsed = shape.safeParse(raw?.version === 4 ? raw.data : raw);
  if (!parsed.success) throw Error("Файл дневника повреждён или несовместим");
  const s = parsed.data,
    custom = new Set(s.custom?.map((x) => x.id));
  // Missing fields in earlier exports receive the same defaults as onboarding.
  // Explicit malformed values still override defaults and are rejected.
  if (!draftForm.safeParse({ ...defaults(s.prefs), ...s.prefs }).success)
    throw Error("Файл дневника повреждён или несовместим");
  const ids = [
    ...s.favorite,
    ...s.recent,
    ...[...Object.values(s.plans), ...s.templates].flatMap((p) => [
      ...p.ids,
      ...(p.extra || []).flatMap((e) => e.ids),
    ]),
    ...[...s.history, s.active]
      .filter(Boolean)
      .flatMap((w) => [...w.items, ...(w.archive || [])].map((i) => i.id)),
  ];
  if (
    ids.some((i) => (i >= 10000 ? !custom.has(i) : !get(i))) ||
    (s.active && s.active.index >= s.active.items.length) ||
    new Set(s.history.map((w) => w.id)).size !== s.history.length
  )
    throw Error("Проверьте занятия и номера упражнений");
  return {
    ...initial(stamp()),
    ...s,
    prefs: { ...defaults(s.prefs), ...s.prefs },
  };
}
export const pack = (data) =>
  JSON.stringify({ version: 4, savedAt: new Date().toISOString(), data });
export function csv(history) {
  const safe = (x) =>
    '"' +
    String(x ?? "")
      .replace(/^([\s]*[=+@-])/, "'$1")
      .replaceAll('"', '""') +
    '"';
  const rows = [
    [
      "Дата",
      "Занятие",
      "Упражнение",
      "Подход",
      "кг",
      "Повторы",
      "м",
      "с",
      "RPE",
      "RIR",
    ],
  ];
  for (const w of history)
    for (const it of w.items)
      it.sets.forEach((s, i) =>
        rows.push([
          w.date,
          w.title,
          get(it.id).display,
          i + 1,
          s.weight,
          s.reps,
          s.meters,
          s.seconds,
          s.rpe,
          s.rir,
        ]),
      );
  return "\ufeff" + rows.map((r) => r.map(safe).join(";")).join("\r\n");
}
