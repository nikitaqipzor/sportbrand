// Xiaomi's data copy has separate tables for daily reports and samples.
// Never add a report to its samples, and never treat an ordinary pulse as RHR.
import { validWatchValue } from "./wearableData.js";
const fields = new Set([
  "steps",
  "watch_steps_report",
  "resting_heart_rate",
  "watch_hrm_report",
  "sleep",
  "watch_night_sleep",
  "watch_sleep_report",
  "watch_night_sleep_record",
]);
function number(value) {
  if (
    (typeof value !== "number" && typeof value !== "string") ||
    String(value).trim() === ""
  )
    return NaN;
  const n = Number(value);
  return Number.isFinite(n) ? n : NaN;
}
function seconds(value) {
  const n = number(value);
  return n >= 1e12 ? n / 1000 : n;
}
function localDay(time, tz) {
  if (!Number.isFinite(time) || time < 0 || time > 9e9) return "";
  // Mi Fitness exports offsets in quarter hours. Records without an offset
  // are interpreted in the browser's time zone and flagged in the preview.
  if (Number.isInteger(tz) && tz >= -48 && tz <= 56)
    return new Date((time + tz * 900) * 1000).toISOString().slice(0, 10);
  const d = new Date(time * 1000);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
function duration(data) {
  // Prefer explicit sleep stages over time in bed.
  const light = number(data.sleep_light_duration ?? data.light_duration);
  const deep = number(data.sleep_deep_duration ?? data.deep_duration);
  const rem = number(data.sleep_rem_duration ?? data.rem_duration ?? 0);
  if (light >= 0 && deep >= 0 && rem >= 0 && light + deep + rem > 0)
    return Math.round(light + deep + rem);
  if (Array.isArray(data.items)) {
    const spans = [];
    for (const item of data.items) {
      if (![2, 3, 4].includes(number(item?.state))) continue;
      const start = seconds(item.start_time),
        end = seconds(item.end_time);
      if (start >= 0 && end > start) spans.push({ start, end });
    }
    let minutes = 0,
      last = 0;
    for (const { start, end } of spans.sort((a, b) => a.start - b.start)) {
      minutes += Math.max(0, end - Math.max(start, last)) / 60;
      last = Math.max(last, end);
    }
    if (minutes > 0) return Math.round(minutes);
  }
  return number(data.night_duration ?? data.sleep_duration ?? data.duration);
}

export function miFitness(min, today, stats) {
  const devices = new Map();
  let count = 0;
  function ingest(key, source, v, stamp, updated, tag) {
    if (!v || typeof v !== "object") {
      stats.skipped++;
      return;
    }
    const step = key === "steps" || key === "watch_steps_report";
    const sleep = key.includes("sleep");
    const isSummary =
      key.endsWith("_report") || tag === "daily_report" || tag === "daily";
    const metric = sleep ? "sleepMinutes" : step ? "steps" : "restingHR";
    const time = seconds(
      (sleep ? v.wake_up_time : undefined) ?? v.date_time ?? v.time ?? stamp,
    );
    const tz = number(v.timezone);
    const date = localDay(time, tz);
    if (!date) {
      stats.skipped++;
      return;
    }
    if (date < min || date > today) {
      stats.excluded++;
      return;
    }
    const value = step
      ? number(v.steps)
      : sleep
        ? duration(v)
        : number(
            key === "resting_heart_rate"
              ? (v.bpm ?? v.rhr_avg)
              : (v.rhr_avg ?? v.avg_rhr),
          );
    if (!validWatchValue(metric, value) || (sleep && !value)) {
      stats.skipped++;
      return;
    }
    if (!Number.isInteger(tz) || tz < -48 || tz > 56) stats.browserZone = true;
    if (++count > 900000)
      throw Error(
        "Слишком много записей. Выберите таблицу с дневными итогами.",
      );
    if (!devices.has(source)) {
      if (devices.size >= 48) throw Error("Слишком много устройств в файле.");
      devices.set(source, new Map());
    }
    const days = devices.get(source);
    if (!days.has(date)) days.set(date, {});
    const day = days.get(date);
    const metricData = (day[metric] ??= {});
    const summary = isSummary || !step;
    if (summary) {
      const rank = isSummary ? 2 : 1;
      const prev = metricData.summary;
      const change = seconds(updated) || time;
      if (prev) {
        stats.duplicates++;
        if (prev.rank > rank || (prev.rank === rank && prev.change > change))
          return;
        if (
          rank === prev.rank &&
          change === prev.change &&
          value !== prev.value
        ) {
          prev.conflict = true;
          return;
        }
        if (rank === prev.rank && change === prev.change) return;
      }
      metricData.summary = { rank, change, value };
    } else {
      const samples = (metricData.samples ??= new Map());
      const prev = samples.get(time),
        change = seconds(updated) || 0;
      if (prev) {
        stats.duplicates++;
        if (change < prev.change) return;
        if (change === prev.change) {
          if (value !== prev.value) prev.conflict = true;
          return;
        }
      }
      samples.set(time, { change, value });
    }
  }
  function table(header) {
    const cols = header.map((s) =>
      s
        .trim()
        .toLowerCase()
        .replace(/[\s_-]/g, ""),
    );
    const index = (...names) => cols.findIndex((k) => names.includes(k));
    const k = index("key"),
      v = index("value"),
      sid = index("sid", "sourceid", "datasourceid"),
      did = index("did", "deviceid"),
      uid = index("uid", "userid"),
      time = index("time"),
      edit = index("updatetime", "uptimedata", "lastmodify"),
      tag = index("tag", "category", "categroy");
    if (k < 0 || v < 0 || time < 0) return null;
    return (row) => {
      const key = row[k]?.trim().toLowerCase();
      if (!fields.has(key)) return;
      let parsed;
      try {
        parsed = JSON.parse(row[v]);
      } catch {
        stats.skipped++;
        return;
      }
      // Some tables can identify both the account source and the physical device.
      const source = JSON.stringify(
        [uid, sid, did].map((i) => row[i]?.trim() || null),
      );
      const type = row[tag]?.trim().toLowerCase();
      if (
        key === "sleep" &&
        Array.isArray(parsed?.segment_details) &&
        parsed.segment_details.length &&
        !parsed.wake_up_time &&
        !parsed.night_duration
      ) {
        for (const part of parsed.segment_details) {
          if (!part || !part.wake_up_time) continue;
          ingest(
            key,
            source,
            { timezone: parsed.timezone, ...part },
            row[time],
            row[edit],
            type,
          );
        }
      } else ingest(key, source, parsed, row[time], row[edit], type);
    };
  }
  function finish() {
    const result = [];
    for (const days of devices.values()) {
      const records = {};
      for (const [date, metrics] of days)
        for (const [key, { samples, summary }] of Object.entries(metrics)) {
          let value = summary?.value;
          if (!summary && samples) {
            value = 0;
            for (const point of samples.values()) {
              if (point.conflict) {
                value = NaN;
                break;
              }
              value += point.value;
            }
          }
          if (summary?.conflict || !validWatchValue(key, value)) {
            stats.skipped++;
            continue;
          }
          (records[date] ??= {})[key] = { value, source: "mi" };
        }
      result.push({
        label:
          "Mi Fitness" +
          (devices.size > 1 ? " · источник " + (result.length + 1) : ""),
        records,
      });
    }
    return result;
  }
  return { table, finish };
}
