// Source identifiers are deliberately generic. The device name and raw samples
// stay out of the diary and the coach's context.
export const watchMetrics = {
  sleepMinutes: { label: "Сон", unit: "мин", max: 1440, integer: true },
  restingHR: { label: "Пульс покоя", unit: "уд/мин", max: 300, min: 1 },
  hrv: { label: "ВСР · SDNN", unit: "мс", max: 1000 },
  steps: { label: "Шаги", unit: "шагов", max: 250000, integer: true },
  pulse: {
    label: "Замер пульса",
    unit: "уд/мин",
    max: 300,
    min: 1,
    integer: true,
  },
};
export const sourceLabels = {
  mi: "Mi Fitness",
  zepp: "Zepp Life",
  apple: "Apple Здоровье",
  csv: "CSV",
  bluetooth: "Bluetooth",
};
export function validWatchValue(key, value) {
  const m = watchMetrics[key];
  return (
    !!m &&
    Number.isFinite(value) &&
    value >= (m.min ?? 0) &&
    value <= m.max &&
    (!m.integer || Number.isInteger(value))
  );
}
export function dayOK(d) {
  if (!/^\d{4}-\d\d-\d\d$/.test(d)) return false;
  const stamp = Date.parse(d + "T00:00:00Z");
  return (
    Number.isFinite(stamp) && new Date(stamp).toISOString().slice(0, 10) === d
  );
}
export function displayWatch(k, v) {
  if (v == null) return "—";
  if (k === "sleepMinutes")
    return Math.floor(v / 60) + " ч " + (v % 60) + " мин";
  return (
    v.toLocaleString("ru-RU", { maximumFractionDigits: 1 }) +
    (k === "steps" ? "" : " " + watchMetrics[k].unit)
  );
}

// Import is additive by default. Changed fields need separate approval.
// A second import of the same file is idempotent and never adds steps.
export function proposeWatch(current = {}, records = {}, replace = false) {
  const next = { ...current },
    days = [];
  let added = 0,
    conflicts = 0,
    same = 0,
    changed = 0;
  for (const date of Object.keys(records).sort().reverse()) {
    const existing = current[date] || {},
      values = { ...existing },
      preview = [];
    for (const [key, point] of Object.entries(records[date])) {
      const old = existing[key],
        identical = old?.value === point.value;
      const apply = !old || (!identical && replace);
      if (identical) same++;
      else if (old) conflicts++;
      else added++;
      if (apply) {
        values[key] = point;
        changed++;
      }
      preview.push({
        key,
        before: old?.value,
        after: point.value,
        apply,
        identical,
      });
    }
    if (preview.some((p) => p.apply)) next[date] = values;
    days.push({ date, preview });
  }
  return { next, days, added, conflicts, same, changed };
}

export function decodePulse(view) {
  if (!view || view.byteLength < 2) return null;
  const flags = view.getUint8(0);
  if ((flags & 6) === 4) return null; // contact supported, but not detected
  const wide = flags & 1;
  const offset = (wide ? 3 : 2) + (flags & 8 ? 2 : 0);
  const rest = view.byteLength - offset;
  if (rest < 0 || (flags & 16 && (rest < 2 || rest % 2))) return null;
  const bpm = wide ? view.getUint16(1, true) : view.getUint8(1);
  return validWatchValue("pulse", bpm) ? bpm : null;
}
