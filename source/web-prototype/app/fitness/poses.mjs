import { patterns } from "../../scripts/technique/patterns.mjs";
import { upper } from "./upper.mjs";
import { lower } from "./lower.mjs";
import { sports } from "./sports.mjs";
import { core } from "./core.mjs";
const generators = new Map();
for (const k of "chest fly bench dip lat row bentrow pullover reverse pullup press lateral front rotation shrug curl down tricep kickback skull push hangleg".split(
  " ",
))
  generators.set(k, upper);
for (const k of "legpress squat lunge side extend legcurl pronecurl standingcurl spread hip abduct knee bridge hinge calf ankle clams jump step swing clean".split(
  " ",
))
  generators.set(k, lower);
for (const k of "walk bike rope pass shoot swim waves sled course pool dribble route".split(
  " ",
))
  generators.set(k, sports);
// Body dimensions in metres. Local forward is +Z.
const originals = {
  396: "benchDB",
  398: "neutral",
  405: "pressDB",
  407: "lateral",
  408: "front",
  410: "shrugDB",
  411: "curlDB",
  412: "hammer",
  419: "frontDB",
  423: "rdlDB",
  426: "high",
  427: "low",
  428: "rack",
  430: "pause",
  434: "rdl",
  436: "good",
  439: "bench",
  441: "close",
  443: "press",
  447: "curl",
  449: "calfBar",
  453: "shrug",
  454: "air",
  463: "hinge",
  464: "calf",
  673: "calf",
};
export const motions = { ...patterns, ...originals };
export const hasScene = (id) => Object.hasOwn(motions, id);
const { sin, cos, sqrt, acos, PI } = Math;
const plus = (a, b, k = 1) => a.map((x, i) => x + b[i] * k);
const diff = (a, b) => plus(a, b, -1);
const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
const len = (a) => sqrt(dot(a, a));
const unit = (a) => a.map((x) => x / len(a));
export function angle(a, b, c) {
  return Math.round(
    (acos(Math.max(-1, Math.min(1, dot(unit(diff(a, b)), unit(diff(c, b)))))) *
      180) /
      PI,
  );
}
// Solve shoulder-elbow-grip triangle in a plane selected by the elbow pole.
function solve(a, b, pole) {
  const delta = diff(b, a),
    d = len(delta),
    axis = unit(delta),
    side = unit(plus(pole, axis, -dot(pole, axis)));
  const along = (d * d + 0.315 ** 2 - 0.35 ** 2) / (2 * d);
  return plus(
    plus(a, axis, along),
    side,
    sqrt(Math.max(0, 0.315 ** 2 - along ** 2)),
  );
}
export function pose(id, t) {
  const pattern = patterns[id];
  if (!pattern) throw Error("Unknown exercise " + id);
  t = t === 1 ? 0 : t;
  if (!originals[id]) {
    const p = (generators.get(pattern) || core)(+id, t, pattern);
    p.breath ??= 0.012 * (1 - cos(2 * PI * t));
    return p;
  }
  const m = originals[id],
    bench = [396, 398, 439, 441].includes(id),
    backSquat = [426, 427, 430].includes(id),
    squat = [419, 426, 427, 428, 430, 454].includes(id),
    hinge = [423, 434, 436, 463].includes(id),
    calf = [449, 464, 673].includes(id),
    shrug = [410, 453].includes(id);
  const down =
    m === "pause"
      ? Math.min(1, t / 0.4, (1 - t) / 0.4)
      : Math.min(t, 1 - t) * 2;
  const u = (1 - cos(PI * down)) / 2;
  let pitch = bench
    ? -PI / 2 + 0.042
    : hinge
      ? 1.18 * u
      : squat
        ? (m === "low" ? 0.84 : [419, 428].includes(id) ? 0.37 : 0.6) * u
        : 0;

  const shin = backSquat ? 0.08 + 0.49 * u + 0.067 * sin(PI * u)
      : squat ? 0.57 * u : hinge ? 0.12 * u : 0,
    thigh = backSquat ? 0.03 + 1.66 * u : squat ? 1.69 * u : hinge ? 0.54 * u : 0;
  const heel = calf ? (id === 673 ? 0.072 : 0.085) * u : 0;
  const ankle = bench
    ? [0.27, 0.09, 0.41]
    : [
        squat ? 0.22 : 0.19,
        0.09 + heel,
        calf ? 0.195 - sqrt(0.195 ** 2 - heel ** 2) : 0,
      ];
  // Track the knee over the turned-out foot. Adjust the sagittal projection
  // as the thigh abducts, keeping the actual femur length constant.
  const toeOut = backSquat ? 0.15 : 0;
  const knee = bench
    ? [0.25, 0.52, 0.41]
    : plus(ankle, [sin(toeOut) * sin(shin), cos(shin), cos(toeOut) * sin(shin)], 0.435);
  const inward = knee[0] - 0.102;
  const projected = backSquat ? sqrt(0.44 ** 2 - inward ** 2) : squat ? 0.424 : 0.438;
  const hip = bench
    ? [0.102, 0.515, 0]
    : plus(knee, [-inward, projected * cos(thigh), -projected * sin(thigh)]);
  // The lower rack rests farther behind the shoulder blades on the bind
  // mesh. Use one offset for the torso solve and both grip targets.
  const rackHeight = m === "low" ? 0.496 : 0.566;
  const rackDepth = m === "low" ? 0.143 : 0.090;
  if (backSquat) {
    pitch =
      Math.atan2(rackDepth, rackHeight) +
      Math.asin((0.046 - hip[2]) / Math.hypot(rackDepth, rackHeight));
  }
  const up = [0, cos(pitch), sin(pitch)],
    forward = [0, -sin(pitch), cos(pitch)];
  const root = [0, hip[1], hip[2]],
    local = (x, y, z) => plus(plus([x, ...root.slice(1)], up, y), forward, z);
  const shoulder = local(0.203, 0.526 + (shrug ? 0.058 * u : 0), 0);
  let hand,
    elbow,
    bar = false,
    turn = 0,
    wrist = 0,
    tilt = 0,
    pole = [0.7, -0.1, -1];
  if (bench) {
    bar = id >= 439;
    // Sweep the humerus first. The old wrist-first pole solve forced the
    // elbows out to the sides and then back in under an unchanged grip.
    const width = m === "close" ? 0.232 : m === "neutral" ? 0.278 :
      id === 396 ? 0.266 + 0.123 * u : 0.39;
    const offset = width - shoulder[0];
    const elbowX = offset * (0.315 / 0.665 + (0.35 / 0.665) * (2 - u) * u);
    const radius = sqrt(0.315 ** 2 - elbowX ** 2);
    const bottomRadius = sqrt(0.315 ** 2 - ((id === 396 ? 0.389 : width) - shoulder[0]) ** 2);
    const lower = m === "close" ? 0.166 : 0.172;
    const arc = 0.072 + u * (acos((lower - 0.35) / bottomRadius) - 0.072);
    elbow = plus(shoulder, [elbowX, radius * cos(arc), radius * sin(arc)]);
    // At the chest the forearm is vertical. Near extension the hand
    // finishes over the shoulder with a small residual elbow bend.
    const dx = offset - elbowX;
    const dz = -(0.315 * sin(0.072) + 0.043 * sin(PI * u)) * (1 - u);
    hand = plus(elbow, [dx, sqrt(0.35 ** 2 - dx ** 2 - dz ** 2), dz]);
    turn = m === "neutral" ? PI / 2 : 0;
  } else if ([426, 427, 430, 436, 449].includes(id)) {
    hand = local(0.441, rackHeight, -rackDepth);
    bar = true;
    pole = [0.25, -1, -0.44];
  } else if ([428, 419].includes(id)) {
    hand = local(id === 419 ? 0.384 : 0.302, id === 419 ? 0.657 : 0.59, 0.118);
    pole = [0.15, -0.22, 1];
    bar = id === 428;
    turn = bar ? 0 : PI / 2;
  } else if ([405, 443].includes(id)) {
    hand = plus(shoulder, [
      (id === 405 ? 0.049 : 0.089) + (id === 405 ? 0.172 : 0.11) * (1 - u),
      0.073 + 0.58 * u,
      id === 405 ? 0.041 * (1 - u) : 0.16 * Math.min(1, (1 - u) * 2),
    ]);
    pole = [0.65, -1, 0.4];
    bar = id === 443;
  } else if ([411, 412, 447].includes(id)) {
    const a = id === 447 ? 0.36 + 2.07 * u : 0.12 + 2.31 * u;
    elbow = plus(shoulder, id === 447
      ? [0.036, -0.312, 0.024]
      : [0.116, -sqrt(0.315 ** 2 - 0.116 ** 2 - 0.024 ** 2), 0.024]);
    // The handle rotates with the forearm through the horizontal position.
    if (id !== 447) wrist = -a;
    hand = plus(elbow, [0, -cos(a), sin(a)], 0.35);
    bar = id === 447;
    turn = id === 412 ? PI / 2 : id === 411 ? ((1 - u) * PI) / 2 : 0;
  } else if ([407, 408, 454].includes(id)) {
    const a = id === 408 ? 0.336 + 1.194 * u : 0.1 + 1.43 * u,
      side = id === 407;
    const arm = (b) =>
      side
        ? [sin(b) * 0.98, -cos(b), sin(b) * 0.199]
        : [0.066, -cos(b) * 0.998, sin(b) * 0.998];
    elbow = plus(shoulder, arm(a), 0.315);
    hand = plus(elbow, arm(a + 0.12), 0.35);
    turn = side ? PI / 2 : 0;
  } else {
    bar = [434, 453].includes(id);
    const dz = bar ? 0.148 * (1 - u * (hinge ? 1 : 0)) : hinge ? 0.08 : 0;
    const dx = id === 410 || id === 423 ? 0.119 : 0.062;
    hand = plus(shoulder, [
      dx,
      -sqrt(0.659 ** 2 - dx ** 2 - dz ** 2),
      dz,
    ]);
    turn = bar ? 0 : PI / 2;
    if (id === 463) {
      hand = local(0.15, 0.04, 0.085);
      pole = [0.55, -0.4, -1];
    }
  }
  elbow ??= solve(shoulder, hand, pole);
  const focus = squat
    ? "quad"
    : hinge
      ? "glute"
      : bench
        ? "chest"
        : calf
          ? "calf"
          : shrug
            ? "trap"
            : [411, 412, 447].includes(id)
              ? "biceps"
              : "shoulder";
  return {
    root,
    pitch,
    hip,
    knee,
    ankle,
    shoulder,
    elbow,
    hand,
    bar,
    turn,
    ...(wrist ? { wrist } : {}),
    tilt,
    bench,
    heel,
    foot: calf ? Math.asin(heel / 0.195) : 0,
    footYaw: toeOut,
    headTilt: 0,
    neck: squat || hinge ? -pitch * 0.36 : 0,
    focus,
    db: m.endsWith("DB") || [398, 407, 408, 412].includes(id),
  };
}
