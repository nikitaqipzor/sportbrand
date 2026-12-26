// MediaPipe world coordinates in metres, centred on the pelvis. Convert to Y-up,
// +Z towards the camera. Only body landmarks (no face) are retained.
const ids = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28, 31, 32];
const sum = (a, b, r = 1) => a.map((x, i) => x + r * b[i]);
const sub = (a, b) => sum(a, b, -1);
const mix = (a, b, t) => sum(a, sub(b, a), t);
const unit = (a) => a.map((x) => x / (Math.hypot(...a) || 1));
const cross = ([x, y, z], [i, j, k]) => [
  y * k - z * j,
  z * i - x * k,
  x * j - y * i,
];
const length = (a, b) => Math.hypot(...sub(a, b));
const clipTo = (v, lo, hi) => Math.max(lo, Math.min(v, hi));
const midpoint = (a, b) => mix(a, b, 0.5);

export function readLandmarks(result, upperOnly = false) {
  const world = result.worldLandmarks?.[0];
  if (
    !world ||
    ids.slice(0, upperOnly ? 8 : 14).some((i) => !world[i]) ||
    (upperOnly
      ? ids.slice(0, 6).some((i) => !(world[i]?.visibility >= 0.45))
      : ids.slice(0, 12).filter((i) => world[i]?.visibility >= 0.4).length < 9)
  )
    return null;
  const points = ids
    .slice(0, upperOnly ? 8 : 14)
    .map((i) => [world[i].x, -world[i].y, -world[i].z]);
  if (!points.flat().every(Number.isFinite)) return null;
  for (const [a, b] of [
    [0, 1],
    [0, 2],
    [2, 4],
    [1, 3],
    [3, 5],
    [6, 8],
    [7, 9],
    [8, 10],
    [9, 11],
  ]) {
    if (upperOnly && b >= 8) continue;
    if (length(points[a], points[b]) < 0.055) return null;
  }
  return points;
}

export function compileClip(input, duration) {
  const count = input.length;
  const found = input.filter(Boolean).length;
  const message =
    "Не удалось надёжно проследить движение. В кадре должен быть один человек в полный рост, с видимыми руками и ногами.";
  if (
    !Number.isFinite(duration) ||
    count < 6 ||
    found < count * 0.76 ||
    duration < 500 ||
    duration > 15000
  )
    throw Error(message);
  const frames = input.slice();
  for (let i = 0; i < count;) {
    if (frames[i]) {
      i++;
      continue;
    }
    const start = i;
    while (i < count && !frames[i]) i++;
    if (((i - start) * duration) / count > 420) throw Error(message);
    const left = frames[start - 1] || frames[i],
      right = frames[i] || left;
    for (let k = start; k < i; k++)
      frames[k] = left.map((p, j) =>
        mix(p, right[j], (k - start + 1) / (i - start + 1)),
      );
  }
  const track = frames.map((points, i) =>
    points.map((p, j) => {
      const before = frames[Math.max(0, i - 1)][j],
        after = frames[Math.min(count - 1, i + 1)][j];
      return mix(p, midpoint(before, after), 0.42).map(
        (x) => Math.round(x * 10000) / 10000,
      );
    }),
  );
  // Estimate the camera's horizontal bearing from shoulder/hip orientation.
  const lateral = track
    .slice(0, Math.min(count, 10))
    .reduce((v, p) => sum(v, sum(sub(p[0], p[1]), sub(p[6], p[7]))), [0, 0, 0]);
  const bearing = Math.atan2(lateral[2], lateral[0]);
  const rotate = ([x, y, z]) => [
    x * Math.cos(bearing) + z * Math.sin(bearing),
    y,
    z * Math.cos(bearing) - x * Math.sin(bearing),
  ];
  return {
    version: 1,
    uid: globalThis.crypto?.randomUUID?.() ?? String(Date.now()),
    duration,
    coverage: Math.round((100 * found) / count),
    frames: track.map((p) => p.map(rotate)),
  };
}

export function applyCapture(clip, t, basePose) {
  if (!clip?.frames?.length) return basePose;
  const last = clip.frames.length - 1;
  const cursor = clipTo(t, 0, 1) * last,
    idx = Math.floor(cursor);
  const p = clip.frames[idx].map((a, j) =>
    mix(a, clip.frames[Math.min(last, idx + 1)][j], cursor - idx),
  );
  const up = unit(sub(midpoint(p[0], p[1]), midpoint(p[6], p[7])));
  const forward = unit(cross(sum(sub(p[0], p[1]), sub(p[6], p[7])), up));
  if (Math.hypot(...forward) < 0.95) return basePose;
  const across = unit(cross(up, forward));
  const yaw = Math.asin(clipTo(forward[0], -1, 1));
  const pitch = Math.atan2(-forward[1], forward[2]);
  const roll = Math.atan2(-up[0], across[0]);
  function side(i) {
    const sign = i ? -1 : 1;
    const hip = sum([0, 0, 0], across, sign * 0.102);
    const shoulder = sum(
      up.map((v) => v * 0.526),
      across,
      sign * 0.203,
    );
    function bone(start, from, to, len) {
      const dir = unit(sub(p[to + i], p[from + i]));
      return sum(start, Math.hypot(...dir) > 0.9 ? dir : [0, -1, 0], len);
    }
    const elbow = bone(shoulder, 0, 2, 0.315),
      hand = bone(elbow, 2, 4, 0.35);
    if (clip.upperOnly) {
      const base = (i && basePose.other) || basePose;
      const mirror = (v) => [sign * v[0], v[1], v[2]];
      return {
        ...base,
        shoulder: mirror(shoulder),
        elbow: mirror(elbow),
        hand: mirror(hand),
        hip: mirror(hip),
      };
    }
    const knee = bone(hip, 6, 8, 0.44),
      ankle = bone(knee, 8, 10, 0.435);
    const toe = unit(sub(p[12 + i], p[10 + i]));
    const foot = clipTo(Math.asin(clipTo(-toe[1], -1, 1)) - 0.33, -1.25, 1.45);
    const footYaw = clipTo(sign * Math.atan2(toe[0], toe[2]), -1.5, 1.5);
    return { hip, knee, ankle, shoulder, elbow, hand, foot, footYaw, turn: 0 };
  }
  const a = side(0),
    b = side(1);
  if (clip.upperOnly) return { ...a, other: b };
  const padding = {
    hip: 0.12,
    knee: 0.05,
    ankle: 0.09,
    shoulder: 0.077,
    elbow: 0.045,
    hand: 0.043,
  };
  const y = Math.max(
    0.115,
    0.094 - up[1] * 0.75,
    ...[a, b].flatMap((q) =>
      Object.keys(padding).map((k) => padding[k] - q[k][1]),
    ),
  );
  for (const q of [a, b])
    for (const k of Object.keys(padding)) {
      q[k][1] += y;
      if (q === b) q[k][0] *= -1;
    }
  return {
    ...a,
    other: b,
    root: [0, y, 0],
    pitch,
    roll,
    yaw,
    focus: basePose.focus,
    bar: false,
    db: false,
    bench: false,
    heel: 0,
    props: [],
  };
}

// Per-device IndexedDB storage. Do not pass clips to the account/diary sync.
export async function localRecording(id, clip) {
  const db = await new Promise((resolve, reject) => {
    const open = indexedDB.open("athletica-local-motion", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("clips");
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(
        "clips",
        clip === undefined ? "readonly" : "readwrite",
      );
      const store = tx.objectStore("clips");
      const req =
        clip === undefined
          ? store.get(id)
          : clip === null
            ? store.delete(id)
            : store.put(clip, id);
      tx.oncomplete = () => resolve(req.result);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
