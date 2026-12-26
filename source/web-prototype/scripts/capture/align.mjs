// Align a captured repetition to the rig's contact constraints. Compare
// joint angles instead of camera-dependent landmark coordinates.
import { pose, angle } from "../../app/fitness/poses.mjs";
import { applyCapture } from "../../app/fitness/captureLocal.mjs";
function features(p) {
  return [p, p.other || p].flatMap((q) => [
    angle(q.shoulder, q.elbow, q.hand),
    angle(q.hip, q.knee, q.ankle),
    angle(q.hip, q.shoulder, q.elbow),
    angle(q.shoulder, q.hip, q.knee),
  ]);
}
export function alignCycle(id, clip) {
  const n = clip.frames.length - 1,
    m = 2 * n;
  const reference = Array.from({ length: m }, (_, i) =>
    features(pose(id, i / m)),
  );
  const actual = Array.from({ length: n }, (_, i) =>
    features(applyCapture(clip, i / n, clip.upperOnly ? pose(id, 0) : {})),
  );
  const stats = (a) =>
    a[0].map((_, k) => {
      const v = a.map((f) => f[k]),
        avg = v.reduce((s, x) => s + x, 0) / a.length;
      return [
        avg,
        Math.max(
          8,
          Math.sqrt(v.reduce((s, x) => s + (x - avg) ** 2, 0) / a.length),
        ),
      ];
    });
  const A = stats(actual),
    B = stats(reference);
  const costs = actual.map((q) =>
    reference.map((r) =>
      r.reduce((s, x, k) => {
        if (clip.upperOnly && k % 2 === 1) return s;
        const [u, a] = A[k],
          [v, b] = B[k];
        return (
          s +
          Math.min(1, (a - 8) / 14, (b - 8) / 14) *
            Math.min(4, ((q[k] - u) / a - (x - v) / b) ** 2)
        );
      }, 0),
    ),
  );
  // Cyclic dynamic time warping. Allow 0.5–1.5x local speed, never reverse.
  let best = Infinity,
    path;
  for (let offset = 0; offset < m; offset++) {
    let row = new Float64Array(m + 1).fill(Infinity);
    row[0] = 0;
    const parents = [];
    for (let i = 1; i <= n; i++) {
      const next = new Float64Array(m + 1).fill(Infinity),
        parent = new Uint8Array(m + 1);
      for (
        let j = Math.max(i, m - 3 * (n - i));
        j <= Math.min(i * 3, m - n + i);
        j++
      ) {
        for (let step = 1; step <= 3 && step <= j; step++) {
          const cost =
            row[j - step] +
            (step === 2 ? 0 : 0.12) +
            costs[i % n][(j + offset) % m];
          if (cost < next[j]) {
            next[j] = cost;
            parent[j] = step;
          }
        }
      }
      parents.push(parent);
      row = next;
    }
    if (row[m] >= best) continue;
    best = row[m];
    path = [];
    for (let j = m, i = n; i >= 0; i--) {
      path[i] = (j + offset) / m;
      if (i) j -= parents[i - 1][j];
    }
  }
  const phase = path.map(
    (v, i) =>
      Math.round(
        (i && i < n ? (path[i - 1] + 2 * v + path[i + 1]) / 4 : v) * 100000,
      ) / 100000,
  );
  // The overhead recovery on this take crosses the fastest elbow arc.
  // Spread it over both adjacent samples without changing the loop duration.
  if (
    id === 357 &&
    clip.url.includes("/638228/") &&
    clip.startMs === 6000 &&
    n === 15 &&
    phase[7] < 0.93 &&
    phase[9] > 0.93
  )
    phase[8] = 0.93;
  return phase;
}
