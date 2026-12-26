import { pose } from "./poses.mjs";
import { applyCapture } from "./captureLocal.mjs";
const sub = (a, b) => a.map((v, i) => v - b[i]);
const dot = (a, b) => a.reduce((s, x, k) => s + x * b[k], 0);
const scale = (a, n) => a.map((x) => x * n);
const cross = ([x, y, z], [a, b, c]) => [
  y * c - z * b,
  z * a - x * c,
  x * b - y * a,
];

// Rotate the elbow/knee around the line between the constrained endpoints.
// This preserves both bone lengths and keeps the contact with the prop or floor.
function bend(q, observed, from, joint, to) {
  const a = q[from],
    line = sub(q[to], a),
    len = Math.hypot(...line);
  if (len < 0.05) return;
  const axis = scale(line, 1 / len),
    v = sub(q[joint], a);
  const radial = sub(v, scale(axis, dot(axis, v))),
    tangent = cross(axis, radial);
  const hint = sub(observed[joint], observed[from]);
  const r = Math.hypot(...radial);
  if (r < 0.008) return;
  const delta = 0.32 * Math.tanh(dot(hint, tangent) / (r * 0.14));
  const adjusted = q[joint].map(
    (x, i) =>
      x + radial[i] * (Math.cos(delta) - 1) + tangent[i] * Math.sin(delta),
  );
  if (adjusted[1] >= 0.04) q[joint] = adjusted;
}
export function fitVideo(id, clip, t) {
  const phase = t - Math.floor(t),
    x = phase * (clip.phase.length - 1),
    i = Math.floor(x);
  const u = clip.phase[i] + (clip.phase[i + 1] - clip.phase[i]) * (x - i);
  const target = pose(id, u - Math.floor(u)),
    measured = applyCapture(clip, phase, target);
  if (!measured.other) return target;
  for (const [q, hint] of [
    [target, measured],
    [target.other, measured.other],
  ]) {
    if (!q) continue;
    bend(q, hint, "shoulder", "elbow", "hand");
    if (!clip.upperOnly) bend(q, hint, "hip", "knee", "ankle");
  }
  return target;
}
