import { z } from "zod";
import { get, initial, stamp } from "./model";
const day = z
  .string()
  .regex(/^\d{4}-\d\d-\d\d$/)
  .refine((v) => stamp(new Date(v + "T12:00:00")) === v);
const id = z.number().int().positive();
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
  })
  .passthrough();
const shape = z
  .object({
    chat: z
      .array(
        z.object({
          q: z.string(),
          answer: z.string(),
          online: z.boolean().optional(),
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
        food: z.record(
          day,
          z.array(z.object({ name: z.string() }).passthrough()),
        ),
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
  return { ...initial(stamp()), ...s };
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
