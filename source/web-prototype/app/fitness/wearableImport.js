import { miFitness } from "./miFitness.js";
import Papa from "papaparse";
import { SaxesParser } from "saxes";
import { ZipReader, BlobReader } from "@zip.js/zip.js/lib/zip-native.js";
import { dayOK, validWatchValue } from "./wearableData.js";

const MiB = 1024 * 1024;
const MAX_XML = 1024 * MiB;
const MAX_SAMPLES = 600000;
const WINDOW = 366;
const dayLength = 86400000;

function fail(message) {
  throw Error(message);
}
function firstDay(today) {
  return new Date(Date.parse(today + "T00:00:00Z") - (WINDOW - 1) * dayLength)
    .toISOString()
    .slice(0, 10);
}
function quantity(value) {
  const text = String(value).trim().replace(",", ".");
  return /^(?:\d+(?:\.\d+)?|\.\d+)$/.test(text) ? Number(text) : NaN;
}
const aliases = {
  date: ["date", "дата", "day"],
  sleepMinutes: ["sleep_minutes", "сон_мин", "сон_минут", "sleep_min"],
  hours: ["sleep_hours", "сон_ч", "сон_часы", "sleep_h"],
  restingHR: [
    "resting_hr",
    "resting_heart_rate",
    "пульс_покоя",
    "пульс_в_покое",
    "чсс_покоя",
  ],
  hrv: ["hrv_ms", "hrv_sdnn_ms", "sdnn_ms", "вср_sdnn_мс", "sdnn_мс"],
  steps: ["steps", "шаги", "шагов"],
};
function csvDay(input) {
  const text = input.trim();
  const ru = /^(\d\d)\.(\d\d)\.(\d{4})$/.exec(text);
  const date = ru ? ru[3] + "-" + ru[2] + "-" + ru[1] : text;
  return dayOK(date) ? date : null;
}
export function readWatchCsv(text, today) {
  const { data, errors } = Papa.parse(text.replace(/^\uFEFF/, ""), {
    skipEmptyLines: "greedy",
    delimitersToGuess: [",", ";", "\t"],
  });
  if (errors.length || data.length < 2)
    fail("Проверьте заголовки и разделители CSV. Можно скачать шаблон ниже.");
  const columns = data.shift().map((s) => {
    const name = s
      .trim()
      .toLowerCase()
      .replace(/[ ()]+/g, "_")
      .replace(/_$/, "");
    return Object.keys(aliases).find((k) => aliases[k].includes(name));
  });
  const keys = columns.filter(Boolean);
  if (!keys.includes("date") || keys.length < 2)
    fail(
      "Нужны дата и хотя бы один показатель. Сверьте названия столбцов с шаблоном.",
    );
  if (
    keys.length !== new Set(keys).size ||
    (keys.includes("hours") && keys.includes("sleepMinutes"))
  )
    fail("Оставьте по одному столбцу для каждого показателя.");
  const records = {},
    min = firstDay(today);
  let skipped = 0,
    duplicates = 0,
    excluded = 0;
  for (const [i, row] of data.entries()) {
    const line = i + 2;
    if (row.length !== columns.length)
      fail("Строка " + line + " отличается от заголовка по числу столбцов.");
    const date = csvDay(row[columns.indexOf("date")]);
    if (!date)
      fail("Некорректная дата в строке " + line + ". Используйте ГГГГ-ММ-ДД.");
    if (date > today || date < min) {
      excluded++;
      continue;
    }
    for (const [j, col] of columns.entries()) {
      if (!col || col === "date" || !row[j].trim()) continue;
      const key = col === "hours" ? "sleepMinutes" : col;
      const amount = quantity(row[j]);
      const value = col === "hours" ? Math.round(amount * 60) : amount;
      if (!validWatchValue(key, value) || (col === "hours" && amount > 24))
        fail(
          "Проверьте значение в строке " +
            line +
            ", столбец " +
            (j + 1) +
            ". Данные не добавлены.",
        );
      const day = (records[date] ??= {});
      if (day[key]) {
        if (day[key].value !== value)
          fail(
            "В файле разные значения за " + date + ". Оставьте один итог дня.",
          );
        duplicates++;
      }
      day[key] = { value, source: "csv" };
    }
  }
  return finish([{ label: "Сводка CSV", records }], {
    skipped,
    duplicates,
    excluded,
  });
}

function finish(groups, stats) {
  const sources = groups.filter((s) => Object.keys(s.records).length);
  if (!sources.length)
    fail(
      "Нет подходящих данных за последние 366 дней. Проверьте даты, формат и тип показателей.",
    );
  return { sources, ...stats };
}

// Preserve the calendar date and offset recorded on the device, even if the
// diary is later opened in another time zone. Durations use actual instants.
function appleTime(s) {
  const fields =
    /^(\d{4}-\d\d-\d\d)[ T](\d\d:\d\d:\d\d)(\.\d+)? ?(Z|[+-]\d\d:?\d\d)$/.exec(
      s,
    );
  if (!fields || !dayOK(fields[1]) || fields[2].startsWith("24:")) return null;
  const ms = Date.parse(
    fields[1] + "T" + fields[2] + (fields[3] || "") + fields[4],
  );
  return Number.isFinite(ms) ? { ms, day: fields[1] } : null;
}
function merge(rows) {
  const merged = [];
  for (const row of rows.sort((a, b) => a.start - b.start)) {
    const last = merged.at(-1);
    if (!last || last.end < row.start) merged.push({ ...row });
    else if (row.end > last.end) {
      last.end = row.end;
      last.date = row.date;
    }
  }
  return merged;
}
// Join adjacent sleep stages into one night. Gaps between them are not sleep.
// Time in bed never counts on its own. Explicit awake intervals take precedence.
function nights(sleep, awake) {
  const rest = merge(sleep),
    interruptions = merge(awake),
    sessions = [];
  let i = 0;
  for (const stage of rest) {
    while (i < interruptions.length && interruptions[i].end <= stage.start) i++;
    let duration = stage.end - stage.start;
    for (
      let j = i;
      j < interruptions.length && interruptions[j].start < stage.end;
      j++
    )
      duration -=
        Math.min(stage.end, interruptions[j].end) -
        Math.max(stage.start, interruptions[j].start);
    if (duration <= 0) continue;
    const previous = sessions.at(-1);
    if (previous && stage.start - previous.end <= 2 * 3600000) {
      previous.duration += duration;
      previous.end = stage.end;
      previous.date = stage.date;
    } else sessions.push({ ...stage, duration });
  }
  const totals = new Map();
  for (const s of sessions)
    totals.set(s.date, (totals.get(s.date) || 0) + s.duration);
  return totals;
}
const appleTypes = new Map([
  ["HKCategoryTypeIdentifierSleepAnalysis", "sleep"],
  ["HKQuantityTypeIdentifierRestingHeartRate", "restingHR"],
  ["HKQuantityTypeIdentifierHeartRateVariabilitySDNN", "hrv"],
  ["HKQuantityTypeIdentifierStepCount", "steps"],
]);
const asleep = new Set([
  "Asleep",
  "AsleepUnspecified",
  "AsleepCore",
  "AsleepDeep",
  "AsleepREM",
]);
export function appleParser(today) {
  const min = firstDay(today),
    guard = new Date(Date.parse(min) - dayLength).toISOString().slice(0, 10),
    stats = { skipped: 0, duplicates: 0, excluded: 0 },
    sources = new Map();
  let root = false,
    seen = 0,
    depth = 0;
  const parser = new SaxesParser();
  parser.on("error", () =>
    fail(
      "Не удалось прочитать XML. Нужен полный экспорт приложения «Здоровье».",
    ),
  );
  parser.on("closetag", () => depth--);
  parser.on("opentag", (tag) => {
    depth++;
    if (depth > 90) fail("Слишком сложная структура XML.");
    if (!root) {
      root = true;
      if (tag.name !== "HealthData")
        fail("Нужен XML с данными Apple «Здоровье».");
      return;
    }
    if (tag.name !== "Record" || depth !== 2) return;
    const a = tag.attributes,
      k = appleTypes.get(a.type);
    if (!k) return;
    const segment =
      k === "sleep"
        ? a.value?.replace(/^HKCategoryValueSleepAnalysis/, "")
        : "";
    if (k === "sleep" && !asleep.has(segment) && segment !== "Awake") return;
    // Quickly skip historical records in large Health exports.
    if (a.endDate?.slice(0, 10) < guard) {
      stats.excluded++;
      return;
    }
    const start = appleTime(a.startDate),
      end = appleTime(a.endDate);
    if (!start || !end || start.ms > end.ms) {
      stats.skipped++;
      return;
    }
    const date = k === "sleep" ? end.day : start.day;
    if (date < guard || (date > today && k !== "sleep")) {
      stats.excluded++;
      return;
    }
    let value = quantity(a.value);
    if (k === "sleep") {
      if (end.ms === start.ms || end.ms - start.ms > dayLength) {
        stats.skipped++;
        return;
      }
    } else {
      if (k === "hrv" && a.unit === "s") value *= 1000;
      if (
        !validWatchValue(k, value) ||
        (k === "steps" && a.unit !== "count") ||
        (k === "restingHR" && !["count/min", "bpm"].includes(a.unit)) ||
        (k === "hrv" && !["ms", "s"].includes(a.unit))
      ) {
        stats.skipped++;
        return;
      }
    }
    if (++seen > MAX_SAMPLES)
      fail("Слишком много измерений. Загружайте итоги по дням в CSV.");
    const label = a.sourceName?.trim().slice(0, 140) || "Apple Здоровье";
    if (!sources.has(label)) {
      if (sources.size >= 64) fail("Слишком много источников данных.");
      sources.set(label, { samples: {}, sleep: [], awake: [] });
    }
    const src = sources.get(label);
    if (k === "sleep") {
      src[segment === "Awake" ? "awake" : "sleep"].push({
        start: start.ms,
        end: end.ms,
        date,
      });
      return;
    }
    const memory = (src.samples[k] ??= new Map());
    const id = start.ms + "/" + end.ms;
    const prev = memory.get(id);
    if (prev) {
      if (prev.value !== value)
        fail(
          "Два разных значения за один интервал. Проверьте XML или используйте итоги дня в CSV.",
        );
      if (date < prev.date) prev.date = date;
      stats.duplicates++;
      return;
    }
    memory.set(id, { start: start.ms, end: end.ms, value, date });
  });
  function complete() {
    parser.close();
    const groups = [];
    for (const [label, source] of sources) {
      const records = {};
      function save(date, key, value) {
        if (date < min || date > today) {
          stats.excluded++;
          return;
        }
        if (!validWatchValue(key, value)) {
          stats.skipped++;
          return;
        }
        (records[date] ??= {})[key] = { value, source: "apple" };
      }
      for (const [date, ms] of nights(source.sleep, source.awake))
        save(date, "sleepMinutes", Math.round(ms / 60000));
      for (const [k, values] of Object.entries(source.samples)) {
        let last = null;
        const days = new Map();
        for (const row of [...values.values()].sort(
          (a, b) => a.start - b.start || b.end - a.end,
        )) {
          if (!days.has(row.date)) days.set(row.date, { sum: 0, count: 0 });
          const day = days.get(row.date);
          if (k === "steps" && last && row.start < last.end) {
            day.overlap = true;
            days.get(last.date).overlap = true;
          }
          if (!last || last.end < row.end) last = row;
          day.sum += row.value;
          day.count++;
        }
        for (const [date, day] of days) {
          if (day.overlap) {
            stats.skipped++;
            continue;
          }
          save(
            date,
            k,
            k === "steps"
              ? day.sum
              : Math.round((day.sum / day.count) * 10) / 10,
          );
        }
      }
      groups.push({ label, records });
    }
    return finish(groups, stats);
  }
  return { write: (part) => parser.write(part), complete };
}
function zeppRecords(rows, cols, src, stats, min, today) {
  const date = cols.indexOf("date"),
    step = cols.indexOf("steps");
  const stages = ["deepsleeptime", "shallowsleeptime", "remtime"].map((k) =>
    cols.indexOf(k),
  );
  const isSleep = stages[0] >= 0 && stages[1] >= 0;
  if (date < 0 || (!isSleep && step < 0))
    fail("В архиве не найдены дневные показатели Zepp Life.");
  if (!isSleep && ["time", "start", "stop"].some((k) => cols.includes(k)))
    fail(
      "Выберите ежедневный ACTIVITY.csv. Минутные и интервальные отчёты не подходят.",
    );
  for (const row of rows) {
    const d = csvDay(row[date] || "");
    if (!d || row.length !== cols.length)
      fail("Проверьте даты и разделители Zepp Life.");
    if (d < min || d > today) {
      stats.excluded++;
      continue;
    }
    let key = isSleep ? "sleepMinutes" : "steps";
    const value = isSleep
      ? stages.reduce(
          (sum, i, part) =>
            i < 0 || (part === 2 && !row[i].trim())
              ? sum
              : sum + quantity(row[i]),
          0,
        )
      : quantity(row[step]);
    if (!validWatchValue(key, value) || (isSleep && value === 0)) {
      stats.skipped++;
      continue;
    }
    if (src[d]?.[key]) {
      if (src[d][key].value !== value)
        fail("Противоречивые данные Zepp Life за " + d + ".");
      stats.duplicates++;
      continue;
    }
    (src[d] ??= {})[key] = { value, source: "zepp" };
  }
}
// Mi Fitness files may contain many years of minute-by-minute readings.
// Decode in bounded blocks and retain just the supported metrics.
function csvSink(collector, stats, zepp, today, filename, asGeneric) {
  let text = "",
    consume,
    delimiter,
    header,
    kind,
    bytes = 0;
  const min = firstDay(today);
  function process(batch) {
    if (!batch.trim()) return;
    const parsed = Papa.parse(batch, {
      delimiter,
      skipEmptyLines: "greedy",
      delimitersToGuess: [",", ";", "\t"],
    });
    if (parsed.errors.length)
      fail("Проверьте структуру CSV и разделители в файле.");
    const rows = parsed.data;
    if (!header) {
      delimiter = parsed.meta.delimiter;
      header = rows.shift();
      const cols = header.map((k) => k.trim().toLowerCase());
      consume = collector.table(header);
      if (consume) kind = "mi";
      else if (
        (cols.includes("shallowsleeptime") && cols.includes("deepsleeptime")) ||
        (cols.includes("steps") &&
          cols.includes("date") &&
          (/(^|\/)ACTIVITY(?:_|\.|$)/i.test(filename) ||
            cols.includes("rundistance")))
      )
        kind = "zepp";
      else if (
        cols.includes("steps") &&
        ["time", "start", "stop"].some((k) => cols.includes(k))
      )
        fail("Выберите дневную сводку, а не интервальный отчёт.");
      else kind = "generic";
    }
    if (kind === "mi")
      for (const row of rows) {
        if (row.length !== header.length)
          fail("Число столбцов Mi Fitness отличается от заголовка.");
        consume(row);
      }
    else if (kind === "zepp")
      zeppRecords(
        rows,
        header.map((s) => s.trim().toLowerCase()),
        zepp,
        stats,
        min,
        today,
      );
    else {
      bytes += batch.length;
      if (bytes > 4 * MiB)
        fail("Для больших файлов нужен оригинальный CSV Mi Fitness.");
      asGeneric(batch);
    }
  }
  return {
    write(chunk) {
      text += chunk;
      const i = text.lastIndexOf("\n");
      if (i >= 0) {
        process(text.slice(0, i + 1));
        text = text.slice(i + 1);
      }
      if (text.length > 4 * MiB) fail("Слишком длинная строка CSV.");
    },
    complete() {
      process(text);
    },
  };
}

export async function readWatchFile(file, today, progress = () => {}) {
  if (!dayOK(today)) fail("Проверьте текущую дату.");
  if (!file.size) fail("Файл пуст.");
  if (!/\.(csv|xml|zip)$/i.test(file.name))
    fail("Поддерживаются CSV, XML и ZIP.");
  if (file.size > MAX_XML)
    fail("Размер больше 1 ГБ. Выберите отдельную таблицу CSV.");
  const stats = { skipped: 0, duplicates: 0, excluded: 0 };
  const collector = miFitness(firstDay(today), today, stats),
    zepp = {};
  let size = 0,
    total = file.size,
    lastPercent = -1,
    generic = "",
    apple = null;
  async function read(filename, pipe) {
    const xml = /\.xml$/i.test(filename);
    const target = xml
      ? appleParser(today)
      : csvSink(
          collector,
          stats,
          zepp,
          today,
          filename,
          (part) => (generic += part),
        );
    const decode = new TextDecoder("utf-8", { fatal: true });
    const output = new WritableStream({
      write(bytes) {
        size += bytes.length;
        if (size > MAX_XML)
          fail("Данные превышают 1 ГБ. Выберите отдельную таблицу.");
        target.write(decode.decode(bytes, { stream: true }));
        const pct = Math.min(99, Math.floor((size / total) * 100));
        if (pct !== lastPercent) {
          progress(pct);
          lastPercent = pct;
        }
      },
    });
    await pipe(output);
    target.write(decode.decode());
    const result = target.complete();
    if (xml) apple = result;
  }
  if (/\.zip$/i.test(file.name)) {
    const archive = new ZipReader(new BlobReader(file), {
      useWebWorkers: false,
    });
    try {
      const entries = await archive.getEntries();
      const selected = entries
        .filter(
          (e) =>
            !e.directory &&
            !e.filename.includes("__MACOSX") &&
            /(?:^|[/_])MiFitness_(?:(?:hlth_center_)?fitness_data|user_fitness_data(?:_records)?)(?:_\d+)?\.csv$|(?:^|\/)(?:export|экспорт)\.xml$|(?:^|\/)(?:ACTIVITY|SLEEP)(?:_\d[^/]*)?\.csv$/i.test(
              e.filename,
            ),
        )
        .filter((e) => /\.(?:csv|xml)$/i.test(e.filename));
      if (!selected.length)
        fail(
          "В ZIP нет поддерживаемых таблиц. Распакуйте архив и выберите CSV Mi Fitness.",
        );
      if (selected.some((e) => e.encrypted))
        fail(
          "Архив защищён паролем. Распакуйте его на устройстве и выберите CSV.",
        );
      if (
        selected.length > 32 ||
        (selected.some((e) => /\.xml$/i.test(e.filename)) &&
          selected.length > 1)
      )
        fail("Выберите одну выгрузку с одного устройства.");
      total = selected.reduce((sum, e) => sum + e.uncompressedSize, 0);
      if (total > MAX_XML)
        fail("Содержимое архива превышает 1 ГБ. Выберите таблицу отдельно.");
      for (const entry of selected)
        await read(entry.filename, (output) =>
          entry.getData(output, { checkSignature: true }),
        );
    } finally {
      await archive.close();
    }
  } else await read(file.name, (output) => file.stream().pipeTo(output));
  if (apple) return apple;
  const groups = collector.finish();
  if (Object.keys(zepp).length)
    groups.push({ label: "Zepp Life", records: zepp });
  if (generic && !groups.length) return readWatchCsv(generic, today);
  return finish(groups, stats);
}
