import { get } from "./model";
export function workoutSports(w) {
  const sports = [
    ...new Set(
      w.items
        .filter((i) => i.sets.length)
        .map((i) => get(i.id)?.sport)
        .filter(Boolean),
    ),
  ];
  return sports.length ? sports : [w.sport];
}
export function estimateMinutes(ids, targets = {}, rest = 60) {
  if (!ids.length) return 0;
  let seconds = 180;
  for (const id of ids) {
    const t = targets?.[id] || {},
      ex = get(id);
    const sets = Number(t.sets) || 3;
    const work =
      Number(t.seconds) ||
      (Number(t.meters)
        ? Number(t.meters) * (ex?.sport === "bike" ? 0.2 : 1.6)
        : { bike: 180, ball: 100, swim: 65 }[ex?.sport] ||
          Math.min(100, (parseInt(t.reps) || 12) * 4));
    seconds += work * sets + (sets - 1) * Number(t.rest ?? rest) + 45;
  }
  return Math.ceil(seconds / 60);
}
export function compact(plan, count) {
  const rank = (id) =>
    (({ warmup: 3, main: 2, cooldown: 1 })[plan.targets?.[id]?.phase] || 0) +
    (get(id).zones.length || 0);
  const chosen = [...plan.ids]
    .sort((a, b) => rank(b) - rank(a))
    .slice(0, count);
  return plan.ids.filter((id) => chosen.includes(id));
}
