import { alignCycle } from "./align.mjs";
import fs from "node:fs";
import { compileClip, applyCapture } from "../../app/fitness/captureLocal.mjs";
import { pose, angle } from "../../app/fitness/poses.mjs";
import optical from "../../app/fitness/capture/optitrack.json" with { type: "json" };
import db from "../../app/fitness/db.json" with { type: "json" };
const root = ".motion-work/",
  best = {},
  scores = {},
  seen = new Set();
const dist = (a, b) =>
  Math.sqrt(a.reduce((s, x, j) => s + (x - b[j]) ** 2, 0) / a.length);
// Preview an isolated batch before accepting its reviewed camera windows.
const mode = process.argv[2];
const preview = mode === "--preview";
const append = mode === "--append";
const manifests = process.argv
  .slice(preview || append ? 3 : 2)
  .flatMap((f) =>
    JSON.parse(fs.readFileSync(f, "utf8").replace(/^\uFEFF/, "")),
  );
if (!manifests.length)
  throw Error("Provide source manifests before rebuilding video tracks");
for (const smoothInput of [true, false])
  for (const file of fs
    .readdirSync(root)
    .filter((f) => f.endsWith(".track"))
    .sort()) {
    const { meta, points: raw } = JSON.parse(fs.readFileSync(root + file));
    const src = manifests.find(
      (x) =>
        x.id === meta.id &&
        x.url === meta.url &&
        x.view === meta.view &&
        !!x.upperOnly === !!meta.upperOnly &&
        (x.start ?? (x.url.includes("huggingface") ? 6 : 0)) ===
          (meta.start ?? (meta.url.includes("huggingface") ? 6 : 0)),
    );
    if (!src || optical[meta.id]) continue;
    const { id, title, url, license, author } = src;
    // The leg and support checks below require both knees and ankles.
    if (meta.upperOnly && [251, 498, 499, 509, 606].includes(id)) continue;
    if (!smoothInput && best[id]) continue;
    seen.add(id);
    const start = meta.start ?? (url.includes("huggingface") ? 6 : 0);
    if (!raw.length) continue;
    // These titles show simultaneous camera angles. Require an isolated view.
    if (
      [
        405, 397, 406, 436, 444, 480, 481, 483, 485, 486, 495, 123, 110, 103,
        353, 213, 357, 358, 474, 656, 344,
      ].includes(id) &&
      url.includes("dvidshub") &&
      !meta.view
    )
      continue;
    // Assisted stretch and overhead spotter footage don't match the catalogue.
    if ([566, 401, 591].includes(id)) continue;
    // Reject single-frame outliers in the landmark sequence before scoring a cycle.
    const points = !smoothInput
      ? raw
      : raw.map((q, k) =>
          !q || !raw[k - 1] || !raw[k + 1]
            ? q
            : q.map((v, j) =>
                v.map((x, d) => {
                  const a = raw[k - 1][j][d],
                    b = raw[k + 1][j][d];
                  return (
                    0.25 * a +
                    0.25 * b +
                    0.5 * Math.max(Math.min(a, b), Math.min(x, Math.max(a, b)))
                  );
                }),
              ),
        );
    if (id === 426 && points.length < 30) continue;
    const flat = points.map((q) => q?.slice(0, 12).flat());
    const knees = [
      56, 60, 63, 64, 66, 69, 327, 329, 332, 418, 421, 422, 426, 428, 432, 433,
      451, 452, 456, 457, 489, 490, 491, 492, 588, 165, 170, 70, 68, 493,
      637, 636, 458, 586, 538, 593, 460, 508, 590,
    ].includes(id);
    const elbows = [
      1, 3, 15, 19, 30, 44, 46, 49, 50, 52, 53, 396, 402, 404, 411, 412, 415,
      20, 22, 24, 30, 416, 439, 443, 445, 446, 467, 32, 103, 110, 339, 344, 397,
      405, 406, 440, 444, 447, 448, 465, 479, 480, 481, 483, 484, 485, 486, 503,
      511,
    ].includes(id);
    const ranges = points.map(
      (p) =>
        p &&
        [0, 1].map((k) =>
          knees
            ? angle(p[k + 6], p[k + 8], p[k + 10])
            : angle(p[k], p[k + 2], p[k + 4]),
        ),
    );
    const hold = [
      198, 199, 213, 455, 474, 495, 499, 546, 548, 549, 555, 556, 567, 568, 569, 553, 554, 557, 558, 560, 564, 565, 566,
    ].includes(id);
    let candidates = [];
    for (let i = 0; i < points.length; i++) {
      if (!flat[i]) continue;
      const lo = [180, 180],
        hi = [0, 0];
      let peak = 0,
        jump = 0,
        missing = 0;
      for (let j = i + 1; j < Math.min(i + 61, points.length); j++) {
        if (!flat[j]) {
          missing++;
          continue;
        }
        for (let k = 0; k < 2; k++) {
          lo[k] = Math.min(lo[k], ranges[j][k]);
          hi[k] = Math.max(hi[k], ranges[j][k]);
        }
        if (!flat[j - 1]) continue;
        jump = Math.max(jump, dist(flat[j], flat[j - 1]));
        const seam = dist(flat[i], flat[j]);
        peak = Math.max(peak, seam);
        if (hold && ![198, 199].includes(id) && peak > 0.105) continue;
        if (id === 606 && j - i < 18) continue;
        if (
          id === 444 &&
          !points.slice(i, j).some((p) => p && (p[4][1] + p[5][1]) / 2 > 0.75)
        )
          continue;
        if (
          id === 348 &&
          (j - i < 20 ||
            !points
              .slice(i, j)
              .some((p) => p && (p[0][1] + p[1][1]) / 2 < 0.25))
        )
          continue;
        if (id === 338 && (j - i < 23 || peak < 0.13)) continue;
        if (
          j - i < (hold ? 25 : 10) ||
          missing > (j - i) * 0.18 ||
          jump > 0.173 ||
          seam > 0.08 ||
          (!hold && (peak < 0.037 || seam > peak * 0.55))
        )
          continue;
        const span = Math.max(hi[0] - lo[0], hi[1] - lo[1]);
        if ((knees || elbows) && (span < 48 || j - i < 13)) continue;
        if ([325, 423, 434].includes(id) && peak < 0.094) continue;
        const score =
          (knees || elbows ? Math.min(95, span) * 0.0008 : 0) +
          Math.min(0.16, peak) * (hold ? 0 : 1) -
          seam * 1.5 -
          jump * 0.36 -
          0.003 * missing -
          0.0003 * (j - i);
        candidates.push({ i, j, score });
      }
    }
    for (const { i, j, score } of candidates
      .sort((a, b) => b.score - a.score)
      .slice(0, 30)) {
      if (scores[id] >= score) break;
      let clip;
      try {
        clip = compileClip(points.slice(i, j + 1), (j - i) * 100);
      } catch {
        continue;
      }
      if (meta.upperOnly) clip.upperOnly = true;
      const frames = clip.frames,
        n = j - i;
      const delta = frames[n].map((p, l) =>
        p.map((x, m) => x - frames[0][l][m]),
      );
      for (let k = 0; k <= n; k++)
        frames[k] = frames[k].map((p, l) =>
          p.map(
            (x, m) =>
              Math.round(1000 * (x + delta[l][m] * (0.5 - k / n))) / 1000,
          ),
        );
      frames[n] = frames[0];
      for (let pass = 0; pass < 2; pass++) {
        const smooth = frames
          .slice(0, n)
          .map((q, k) =>
            q.map((a, l) =>
              a.map(
                (x, m) =>
                  Math.round(
                    (x * 2 +
                      frames[(k + n - 1) % n][l][m] +
                      frames[k + 1][l][m]) *
                      250,
                  ) / 1000,
              ),
            ),
          );
        frames.splice(0, n + 1, ...smooth, smooth[0]);
      }
      let prev,
        ok = true;
      // A dismount can resemble a pull-up if only elbow excursion is tested.
      // Require sustained overhead contact on both sides of hanging exercises.
      if ([499, 503, 509].includes(id) && frames.some((frame) =>
        [0, 1].some((side) => frame[side + 4][1] < frame[side][1] - 0.035)
      )) continue;
      if (id === 499 && frames.some((frame) =>
        [0, 1].some((side) => angle(frame[side], frame[side + 2], frame[side + 4]) < 135)
      )) continue;
      if (id === 509 && frames.some((frame) =>
        [0, 1].some((side) => angle(frame[6 + side], frame[8 + side], frame[10 + side]) < 125)
      )) continue;
      if (id === 509 && !frames.some((frame) =>
        [0, 1].every((side) => angle(frame[side], frame[6 + side], frame[8 + side]) < 110)
      )) continue;
      // Both the press and the tuck must be visible in an atomic push-up.
      // Reject incomplete rowing strokes and isolated arm movements too.
      if ([251, 498].includes(id) && ![0, 1].some((side) => {
        const elbow = frames.map((p) => angle(p[side], p[side + 2], p[side + 4]));
        const knee = frames.map((p) => angle(p[side + 6], p[side + 8], p[side + 10]));
        return Math.max(...elbow) - Math.min(...elbow) > 45 &&
          Math.max(...knee) - Math.min(...knee) > 45;
      })) continue;
      // Exclude standing setup and the partial return in the single-leg hinge.
      if (id === 606 && ![0, 1].some((side) => {
        const flexion = frames.map((p) => angle(p[side], p[side + 6], p[side + 8]));
        return Math.min(...flexion) < 110 && Math.max(...flexion) > 155;
      })) continue;
      const limits = [
        [180, 0],
        [180, 0],
      ];
      const base = pose(id, 0);
      for (let k = 0; k <= 100 && ok; k++) {
        const p = applyCapture(clip, k / 100, base);
        for (const side of [true, false]) {
          const q = side ? p : p.other,
            b = side ? prev : prev?.other;
          if (
            !q ||
            angle(q.shoulder, q.elbow, q.hand) < 22 ||
            angle(q.hip, q.knee, q.ankle) < 22
          ) {
            ok = false;
            break;
          }
          const joint = knees
            ? angle(q.hip, q.knee, q.ankle)
            : angle(q.shoulder, q.elbow, q.hand);
          const l = limits[Number(side)];
          l[0] = Math.min(l[0], joint);
          l[1] = Math.max(l[1], joint);
          for (const key of [
            "shoulder",
            "elbow",
            "hand",
            "hip",
            "knee",
            "ankle",
          ])
            if (
              !q[key].every(Number.isFinite) ||
              (!meta.upperOnly && q[key][1] < 0) ||
              (b && dist(q[key], b[key]) * Math.sqrt(3) > 0.13)
            )
              ok = false;
        }
        prev = p;
      }
      if (
        !ok ||
        ((knees || elbows) && Math.max(...limits.map(([a, b]) => b - a)) < 40)
      )
        continue;
      scores[id] = score;
      best[id] = {
        title,
        ...(meta.upperOnly ? { upperOnly: true } : {}),
        ...(meta.view ? { view: meta.view } : {}),
        url,
        license,
        author: author || "anonymousatom / PushUpBench",
        startMs: start * 1000 + i * 100,
        duration: clip.duration,
        coverage: clip.coverage,
        frames,
      };
      break;
    }
  }
if (!Object.keys(best).length)
  throw Error("No valid video tracks, current library preserved");
for (const [id, clip] of Object.entries(best))
  clip.phase = alignCycle(+id, clip);
console.log(
  "accepted",
  Object.keys(best).length,
  "of",
  seen.size,
  "rejected",
  [...seen].filter((id) => !best[id]),
);
if (preview) {
  fs.writeFileSync(root + "preview.json", JSON.stringify(best));
  process.exit(0);
}
if (append) {
  const existing = JSON.parse(fs.readFileSync("app/fitness/capture/video.json"));
  for (const item of manifests) {
    if (!best[item.id] || existing[item.id] || optical[item.id])
      throw Error("Rejected or previously recorded ID " + item.id);
  }
  Object.assign(best, existing);
  manifests.unshift(...JSON.parse(fs.readFileSync("scripts/capture/sources.json")));
  for (const line of fs.readFileSync("scripts/capture/coverage.csv", "utf8").split(/\r?\n/)) {
    const rejected = /^"(\d+)";.*?;"Отклонено";/.exec(line);
    if (rejected) seen.add(Number(rejected[1]));
  }
}
const sources = new Set();
for (const [id, clip] of Object.entries(best)) {
  if (!db.some(([key]) => key === Number(id)) || !clip.url?.startsWith("https://") ||
      !clip.author || !clip.license || sources.has(clip.url) || clip.coverage < 76)
    throw Error("Invalid or reused source for " + id);
  sources.add(clip.url);
}
fs.writeFileSync("app/fitness/capture/video.json", JSON.stringify(best));
fs.writeFileSync("app/fitness/capture/videoIds.json", JSON.stringify(Object.keys(best).map(Number))+"\n");
fs.writeFileSync(
  "scripts/capture/sources.json",
  JSON.stringify(
    manifests.map(({ file, ...item }) => item),
    null,
    2,
  ),
);
fs.writeFileSync(
  "scripts/capture/coverage.csv",
  "\ufeff" +
    [
      [
        "ID",
        "Упражнение",
        "Статус",
        "Источник",
        "Начало, мс",
        "Длительность, мс",
        "Область захвата по видео",
        "Распознано кадров, %",
        "Автор",
        "Лицензия",
      ],
      ...db.map(([id, , name]) => [
        id,
        name,
        optical[id]
          ? "OptiTrack"
          : best[id]
            ? "Видео"
            : seen.has(id)
              ? "Отклонено"
              : manifests.some((x) => x.id === id)
                ? "Кандидат"
                : "Нет записи",
        best[id]?.url ||
          (optical[id] ? "https://doi.org/10.5281/zenodo.18399031" : "") ||
          manifests.find((x) => x.id === id)?.url ||
          "",
        best[id]?.startMs,
        best[id]?.duration,
        best[id] ? (best[id].upperOnly ? "Только руки" : "Тело") : "",
        best[id]?.coverage,
        best[id]?.author,
        best[id]?.license,
      ]),
    ]
      .map((r) =>
        r
          .map((x) => '"' + String(x ?? "").replaceAll('"', '""') + '"')
          .join(";"),
      )
      .join("\r\n"),
);
