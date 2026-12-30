import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ZipWriter,
  BlobWriter,
  TextReader,
} from "@zip.js/zip.js/lib/zip-native.js";
import Papa from "papaparse";
import {
  readWatchFile,
  readWatchCsv,
  appleParser,
} from "../app/fitness/wearableImport.js";
import { decodePulse, proposeWatch } from "../app/fitness/wearableData.js";

const day = "2027-01-01",
  time = Date.parse("2026-12-31T21:10:00Z") / 1000;
const csv = (rows) =>
  Papa.unparse([
    ["Uid", "Sid", "Key", "Time", "Value", "UpdateTime", "Tag"],
    ...rows.map(
      ([k, v, t = time, s = "MY-DEVICE-ID", u = 0, tag = "sample"]) => [
        "MY-UID",
        s,
        k,
        t,
        JSON.stringify({ timezone: 12, ...v }),
        u,
        tag,
      ],
    ),
  ]);
const file = (text, name = "steps.csv") => new File([text], name);
async function zip(files) {
  const writer = new ZipWriter(new BlobWriter("application/zip"), {
    useWebWorkers: false,
  });
  for (const [name, text] of Object.entries(files))
    await writer.add(name, new TextReader(text));
  return file(await writer.close(), "data.zip");
}
test("Mi Fitness ZIP with JSON readings keeps only per-day fields, respects UTC offsets and separate devices", async () => {
  const table = csv([
    ["steps", { steps: 100 }],
    ["steps", { steps: 100 }],
    ["steps", { steps: 200 }, time + 60],
    ["resting_heart_rate", { bpm: 56, date_time: time }],
    ["heart_rate", { bpm: 135 }],
    [
      "watch_sleep_report",
      {
        wake_up_time: time,
        sleep_light_duration: 240,
        sleep_deep_duration: 100,
        sleep_rem_duration: 60,
        sleep_awake_duration: 28,
        avg_hrv: 83,
      },
    ],
    ["steps", { steps: 58 }, time, "OTHER-SENSOR"],
    ["steps", { steps: 400 }, time + 86400],
  ]);
  const archive = await zip({
    "folder/2027_123_MiFitness_hlth_center_fitness_data.csv": table,
    "2027_123_MiFitness_user_fitness_data_other.csv":
      "private,code\nnot,a-reading",
    "contacts.csv": "private",
    "photo.jpg": "invalid",
  });
  const data = await readWatchFile(archive, day);
  assert.equal(data.sources.length, 2);
  assert.equal(data.duplicates, 1);
  assert.equal(data.excluded, 1);
  assert.deepEqual(data.sources[0].records, {
    [day]: {
      steps: { value: 300, source: "mi" },
      sleepMinutes: { value: 400, source: "mi" },
      restingHR: { value: 56, source: "mi" },
    },
  });
  assert.equal(data.sources[1].records[day].steps.value, 58);
  assert.doesNotMatch(JSON.stringify(data), /MY-UID|MY-DEVICE-ID|OTHER-SENSOR/);
});
test("Xiaomi reports beat minute samples, revisions replace earlier readings without summing", async () => {
  const rows = [
    ["steps", { steps: 30 }],
    ["steps", { steps: 900 }, time, undefined, 0, "daily_report"],
    ["watch_steps_report", { steps: 990 }, time, undefined, time + 40],
    ["watch_hrm_report", { avg_hrm: 144, rhr_avg: 61 }],
    [
      "watch_night_sleep",
      {
        wake_up_time: time,
        items: [
          { state: 3, start_time: time - 3600, end_time: time - 1200 },
          { state: 4, start_time: time - 1300, end_time: time - 600 },
          { state: 5, start_time: time - 600, end_time: time },
        ],
      },
    ],
  ];
  for (const ordered of [rows, [...rows].reverse()]) {
    const result = await readWatchFile(file(csv(ordered)), day);
    const d = result.sources[0].records[day];
    assert.equal(d.steps.value, 990);
    assert.equal(d.sleepMinutes.value, 50);
    assert.equal(d.restingHR.value, 61);
  }
});
test("Mi Fitness daily records distinguish DID devices and prefer the last modified value for each", async () => {
  const row = (did, steps, updated) => [
    "uid-private",
    did,
    "days",
    "watch_steps_report",
    time,
    updated,
    0,
    JSON.stringify({ timezone: 12, steps }),
  ];
  const text = Papa.unparse([
    ["uid", "did", "tag", "key", "time", "last_modify", "metric", "value"],
    row("watch-private", 8210, time + 100),
    row("watch-private", 7200, time + 10),
    row("band-private", 4530, time + 30),
  ]);
  const archive = await zip({
    "MiFitness_user_fitness_data_records.csv": text,
  });
  const data = await readWatchFile(archive, day);
  assert.deepEqual(
    data.sources.map((s) => s.records[day].steps.value),
    [8210, 4530],
  );
  assert.ok(!JSON.stringify(data).includes("-private"));
});
test("Mi Fitness does not merge devices sharing a source or sources sharing a device", async () => {
  for (const ids of [
    ["sid", "did"],
    ["did", "sid"],
  ]) {
    const table = Papa.unparse([
      ["uid", ...ids, "key", "time", "value"],
      ...[20, 24].map((steps, i) => [
        "private-uid",
        "private-shared",
        "private-" + i,
        "steps",
        time,
        JSON.stringify({ timezone: 12, steps }),
      ]),
    ]);
    const data = await readWatchFile(file(table), day);
    assert.deepEqual(
      data.sources.map((s) => s.records[day].steps.value),
      [20, 24],
    );
    assert.ok(!JSON.stringify(data).includes("private-"));
  }
});
test("Multi-day minute samples can be read in chunks, missing and conflicting values don't silently count", async () => {
  const records = Array.from({ length: 2800 }, (_, i) => [
    "steps",
    { steps: 1 },
    time + i * 60,
  ]);
  const result = await readWatchFile(file(csv(records)), "2027-01-03");
  assert.equal(
    Object.values(result.sources[0].records).reduce(
      (n, v) => n + v.steps.value,
      0,
    ),
    2800,
  );
  await assert.rejects(
    readWatchFile(
      file(
        csv([
          ["steps", { steps: 40 }],
          ["steps", { steps: 200 }],
        ]),
      ),
      day,
    ),
    /Нет подходящих/,
  );
  await assert.rejects(
    readWatchFile(
      file(csv([["watch_hrm_report", { avg_hrm: 80, bpm: 143 }]])),
      day,
    ),
    /Нет подходящих/,
  );
});
test("Zepp Life daily ACTIVITY and SLEEP combine without adding wake time, naps or minute rows", async () => {
  const archive = await zip({
    "ACTIVITY/ACTIVITY_20270101.csv":
      "date,steps,distance,runDistance,calories\n2027-01-01,4567,4000,0,70",
    "SLEEP/SLEEP_20270101.csv":
      "date,deepSleepTime,shallowSleepTime,wakeTime,start,stop,REMTime,naps\n2027-01-01,60,320,18,0,1,70,25\n2026-12-31,80,225,45,0,1,,",
    "ACTIVITY_MINUTE/ACTIVITY_MINUTE_20270101.csv":
      "date,time,steps\n2027-01-01,10:25,4",
  });
  const s = await readWatchFile(archive, day);
  assert.deepEqual(s.sources[0].records[day], {
    steps: { source: "zepp", value: 4567 },
    sleepMinutes: { source: "zepp", value: 450 },
  });
  assert.equal(s.sources[0].records["2026-12-31"].sleepMinutes.value, 305);
  await assert.rejects(
    readWatchFile(file("date,time,steps\n2027-01-01,10:25,4"), day),
    /дневную/,
  );
});
test("localized CSV accepts partial rows, refuses ambiguous or invalid dates and never overwrites implicitly", () => {
  const t = readWatchCsv(
    "Дата;Сон (ч);Пульс покоя;Шаги\n01.01.2027;7,5;56;0\n2027-01-02;8,5;54;123",
    day,
  );
  assert.equal(t.excluded, 1);
  const records = t.sources[0].records;
  const old = {
    [day]: {
      sleepMinutes: { value: 480, source: "mi" },
      pulse: { value: 100, time: "11:05", source: "bluetooth" },
    },
  };
  const plan = proposeWatch(old, records);
  assert.equal(plan.changed, 2);
  assert.equal(plan.conflicts, 1);
  assert.equal(plan.next[day].sleepMinutes.value, 480);
  assert.equal(plan.next[day].steps.value, 0);
  const accepted = proposeWatch(old, records, true);
  assert.equal(accepted.next[day].sleepMinutes.value, 450);
  assert.equal(accepted.next[day].pulse.value, 100);
  assert.equal(proposeWatch(accepted.next, records, true).changed, 0);
  assert.equal(old[day].sleepMinutes.value, 480);
  for (const row of [
    "2027-02-30,8",
    "2027-01-01,25",
    "2027-01-01,-1",
    "2027-01-01,6\n2027-01-01,4",
  ])
    assert.throws(() => readWatchCsv("date,sleep_hours\n" + row, day));
});
const record = (kind, a, b, value, unit = "count") =>
  '<Record type="' +
  kind +
  '" startDate="' +
  a +
  '" endDate="' +
  b +
  '" sourceName="Test" unit="' +
  unit +
  '" value="' +
  value +
  '"/>';
const steps = (a, b, n) => record("HKQuantityTypeIdentifierStepCount", a, b, n);
const sleep = (a, b, k) =>
  record(
    "HKCategoryTypeIdentifierSleepAnalysis",
    a,
    b,
    "HKCategoryValueSleepAnalysis" + k,
  );
function xml(data, date = day) {
  const result = appleParser(date);
  result.write(
    '<?xml version="1.0"?><!DOCTYPE HealthData [<!ELEMENT HealthData ANY>]><HealthData>',
  );
  result.write(data);
  result.write("</HealthData>");
  return result.complete();
}
test("Health XML merges overlapping stages, ignores time in bed, includes midnight and prior window boundary", () => {
  const a = "2026-01-01 21:00:00 +0300",
    b = "2026-01-01 23:00:00 +0300",
    c = "2026-01-02 05:00:00 +0300";
  const data = xml(
    sleep(a, c, "InBed") +
      sleep(a, b, "AsleepDeep") +
      sleep(b, c, "AsleepCore") +
      sleep(b, c, "AsleepREM") +
      sleep(b, "2026-01-01 23:15:00 +0300", "Awake"),
    "2027-01-02",
  );
  assert.equal(data.sources[0].records["2026-01-02"].sleepMinutes.value, 465);
});
test("Health XML de-duplicates instants before date assignment, detects cross-day overlaps and conflicting values", () => {
  const a = "2026-12-31 23:15:00 +0000",
    b = "2026-12-31 23:24:00 +0000",
    c = "2027-01-01 02:15:00 +0300",
    d = "2027-01-01 02:24:00 +0300";
  const result = xml(steps(a, b, 100) + steps(c, d, 100));
  assert.equal(result.duplicates, 1);
  assert.equal(Object.values(result.sources[0].records)[0].steps.value, 100);
  assert.throws(() => xml(steps(a, b, 100) + steps(c, d, 175)), /интервал/);
  assert.throws(
    () =>
      xml(
        steps(a, "2027-01-01 00:07:00 +0000", 50) +
          steps("2027-01-01 00:06:00 +0000", "2027-01-01 00:08:00 +0000", 24),
      ),
    /Нет подходящих/,
  );
  const fractional = xml(
    steps(a, "2026-12-31 23:15:00.500 +0000", 3) +
      steps("2026-12-31 23:15:00.500 +0000", b, 4),
  );
  assert.equal(fractional.sources[0].records["2026-12-31"].steps.value, 7);
});
test("Bluetooth HRS accepts both encodings and rejects missing sensor contact, zero and truncated flags", () => {
  const read = (...v) => decodePulse(new DataView(Uint8Array.from(v).buffer));
  assert.equal(read(0, 56), 56);
  assert.equal(read(7, 2, 1), 258);
  assert.equal(read(22, 80, 32, 5), 80);
  for (const bytes of [
    [],
    [0],
    [1, 33],
    [4, 80],
    [0, 0],
    [16, 80],
    [8, 72, 1],
    [1, 250, 22],
  ])
    assert.equal(read(...bytes), null);
});
