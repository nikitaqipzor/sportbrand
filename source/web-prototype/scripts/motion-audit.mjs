import { recorded, recordedIDs, videoIDs } from "../app/fitness/recordings.mjs";
import { pose, angle } from "../app/fitness/poses.mjs";
import db from "../app/fitness/db.json" with { type: "json" };
import { writeFileSync } from "node:fs";
const keys = ["shoulder", "elbow", "hand", "hip", "knee", "ankle"];
const signatures = new Map();
const rows = [
  [
    "ID",
    "Упражнение",
    "Источник движения",
    "Положений",
    "Локоть мин °",
    "Локоть макс °",
    "Колено мин °",
    "Колено макс °",
    "Макс. шаг сустава, мм",
    "Проверка геометрии",
    "Совпадение с ID",
  ],
];
let total = 0;
for (const [id, , name] of db) {
  const sample = (t) => recorded(id, t, pose(id, t));
  const steps = [349, 744].includes(id) ? 400 : 100,
    angles = [[], []],
    issues = new Set();
  let prev,
    maxStep = 0;
  for (let i = 0; i <= steps; i++) {
    const p = sample(i / steps);
    total++;
    for (let j = 0; j < 2; j++) {
      const q = j ? p.other : p,
        b = j ? prev?.other : prev;
      if (!q) continue;
      for (const k of keys) {
        if (q[k][1] < 0) issues.add(k + " ниже пола");
        if (!q[k].every(Number.isFinite)) issues.add("координаты");
        if (b)
          maxStep = Math.max(
            maxStep,
            Math.hypot(...q[k].map((x, l) => x - b[k][l])),
          );
      }
      angles[0].push(angle(q.shoulder, q.elbow, q.hand));
      angles[1].push(angle(q.hip, q.knee, q.ankle));
    }
    prev = p;
  }
  if (maxStep >= 0.19) issues.add("скачок");
  if (angles.some((a) => Math.min(...a) < 22)) issues.add("сгибание");
  const track = (q) => [
    ...keys.map((k) => q[k]),
    ...[
      "foot",
      "footYaw",
      "footRoll",
      "turn",
      "wrist",
      "toe",
      "bigToe",
      "arch",
    ].map((k) => q[k] || 0),
  ];
  const signature = JSON.stringify(
    Array.from({ length: 16 }, (_, n) => {
      const p = sample(n / 16);
      return [
        track(p),
        track(p.other || p),
        p.root,
        p.pitch,
        p.yaw || 0,
        p.roll || 0,
        p.neck || 0,
        p.headTilt || 0,
        p.headTurn || 0,
        p.breath || 0,
      ];
    }),
    (_, v) => (typeof v === "number" ? Math.round(v * 1000) : v),
  );
  const same = signatures.get(signature);
  if (!same) signatures.set(signature, id);
  if (same || issues.size) console.log(id, same, ...issues);
  rows.push([
    id,
    name,
    videoIDs.includes(id) ? "MediaPipe" : recordedIDs.includes(id) ? "OptiTrack" : "Расчёт",
    steps + 1,
    ...angles.flatMap((a) => [Math.min(...a), Math.max(...a)]),
    Math.round(maxStep * 1000),
    [...issues].join(", ") || "Пройдена",
    same || "",
  ]);
}
console.log(total, signatures.size);
writeFileSync(
  "motion-audit.csv",
  "\ufeff" +
    rows
      .map((r) =>
        r.map((x) => '"' + String(x).replaceAll('"', '""') + '"').join(";"),
      )
      .join("\r\n"),
);
