import video from "./capture/video.json" with { type: "json" };
import { fitVideo } from "./fitVideo.mjs";
export const videoIDs = Object.keys(video).map(Number);
export const videoSource = (id) => video[id];
import recordings from "./capture/optitrack.json" with { type: "json" };
export const recordedIDs = Object.keys(recordings).map(Number);
export const recordedDuration = (id) =>
  video[id]?.duration ?? recordings[id]?.ms;
const add = (a, b, s = 1) => a.map((x, i) => x + s * b[i]);
const unit = (a) => a.map((x) => x / Math.hypot(...a));
// Keep a constant ankle target while projecting the measured knee onto
// the intersection of the thigh/shin length constraints.
function plant(q, index, take) {
  const ankle = [0.253, 0.089, 0];
  const delta = add(ankle, q.hip, -1);
  const d = Math.hypot(...delta),
    axis = unit(delta);
  const measured = add(q.knee, q.hip, -1);
  const side = unit(
    add(measured, axis, -axis.reduce((v, x, k) => v + x * measured[k], 0)),
  );
  const along = (d * d + 0.44 ** 2 - 0.435 ** 2) / (2 * d);
  q.knee = add(
    add(q.hip, axis, along),
    side,
    Math.sqrt(Math.max(0, 0.44 ** 2 - along ** 2)),
  );
  q.ankle = ankle;
  q.footYaw = take.rows[0][index === 0 ? 15 : 29] / 10000;
}
export function recorded(id, t, basePose) {
  if (video[id]) return fitVideo(id, video[id], t);
  const take = recordings[id];
  if (!take) return basePose;
  const { rows } = take;
  const index = (t - Math.floor(t)) * rows.length,
    j = Math.floor(index),
    f = index - j;
  const r = rows[j].map(
    (v, k) => (v + (rows[(j + 1) % rows.length][k] - v) * f) * 0.0001,
  );
  const squat = id === 274 || id === 454;
  const pitch = r[0];
  const limbs = [2, 16].map((start) => {
    const direction = (offset) =>
      unit(r.slice(start + offset, start + offset + 3));
    const hip = [0.102, 0, 0],
      knee = add(hip, direction(0), 0.44),
      ankle = add(knee, direction(3), 0.435);
    const shoulder = [0.203, 0.526 * Math.cos(pitch), 0.526 * Math.sin(pitch)];
    const elbow = add(shoulder, direction(6), 0.315),
      hand = add(elbow, direction(9), 0.35);
    return {
      hip,
      knee,
      ankle,
      shoulder,
      elbow,
      hand,
      foot: squat ? 0 : r[start + 12],
      footYaw: r[start + 13],
    };
  });
  // Restore vertical translation after retargeting so the planted shoe cannot sink through the floor.
  let height =
    r[1] +
    Math.max(
      ...limbs.map(
        ({ ankle, foot }) =>
          -ankle[1] +
          0.089 * Math.cos(foot) +
          Math.max(0.182 * Math.sin(foot), -0.055 * Math.sin(foot)),
      ),
    );
  const depth = squat ? -(limbs[0].ankle[2] + limbs[1].ankle[2]) / 2 : 0;
  if (squat)
    height = Math.min(
      height,
      0.089 + Math.sqrt(0.874 ** 2 - depth ** 2 - 0.151 ** 2),
    );
  const root = [0, height, depth];
  for (const side of limbs) {
    for (const key of ["hip", "knee", "ankle", "shoulder", "elbow", "hand"])
      side[key] = add(side[key], root);
  }
  if (squat) limbs.forEach((q, i) => plant(q, i, take));
  return {
    ...basePose,
    ...limbs[0],
    other: limbs[1],
    pitch,
    root,
    roll: 0,
    yaw: 0,
    neck: -pitch * 0.44,
    heel: 0,
    turn: 0,
  };
}
