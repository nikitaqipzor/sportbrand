// Distances are in metres. The far side is returned in reflected X coordinates.
const { sin, cos, sqrt, hypot, PI, abs, min, max } = Math;
const add = (a, b, k = 1) => a.map((x, i) => x + b[i] * k);
const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
const unit = (a) => a.map((x) => x / (hypot(...a) || 1));
const sag = (angle, side = 0) => [
  sin(side),
  -cos(angle) * cos(side),
  sin(angle) * cos(side),
];

const mirrored = ([x, y, z]) => [-x, y, z];
function chain(base, target, pole, a, b) {
  const diff = add(target, base, -1),
    n = hypot(...diff) > 1e-8 ? unit(diff) : [0, -1, 0];
  const d = min(a + b - 0.0003, max(abs(a - b) + 0.002, hypot(...diff)));
  let side = add(pole, n, -dot(pole, n));
  if (hypot(...side) < 1e-5) side = add([1, 0, 0], n, -n[0]);
  const reach = (a * a + d * d - b * b) / (2 * d);
  return [
    add(add(base, n, reach), unit(side), sqrt(max(0, a * a - reach * reach))),
    add(base, n, d),
  ];
}
export function lower(id, t, pattern) {
  if (t === 1) t = 0;
  const is = (...ids) => ids.includes(id),
    kind = (...names) => names.includes(pattern);
  // Activation drills pause at end range, sustained stretches stay close to the hold.
  const hold = is(187, 292, 516, 519, 521, 538, 678, 679, 680, 429, 676, 844);
  const a = 2 * PI * (hold ? min(1, max(0, (t - 0.08) / 0.84)) : t),
    u = (1 - cos(a)) / 2,
    v = sin(a);
  const props = [],
    steel = 0x607185,
    pad = 0x273144,
    band = 0xfc7a36;
  const box = (at, size, pitch = 0, color = pad) =>
    props.push({ type: "box", at, size, pitch, color });
  const ball = (at, r, color = steel) =>
    props.push({ type: "ball", at, r, color });
  const rod = (a, b, r = 0.02, color = steel) =>
    props.push({ type: "rod", a, b, r, color });
  const line = (at, w, r, c) =>
    rod(add(at, [-w, 0, 0]), add(at, [w, 0, 0]), r, c);
  const block = (height, z, width = 0.58, depth = 0.42) =>
    box([0, height / 2, z], [width, height, depth]);
  let y = 0.96,
    z = 0,
    x = 0,
    pitch = 0,
    roll = 0,
    yaw = 0,
    focus = "quad",
    bar = false,
    db = false;
  let legs, arms, gear;
  const standing = (p) => p.place(0.168, 0.092, 0);
  // The athlete holds the two vertical horns of one bell. The ball hangs
  // plumb, so its clearance from the chest changes with torso pitch.
  const goblet = is(327, 330, 331, 332, 333);
  const hornWidth = 0.092;
  const holdBell = (p) =>
    p.reach(hornWidth, 0.474, 0.273 - 0.09 * sin(pitch), [0.34, -1, -0.54]);
  const relaxed = (p) => p.arm(0.04, 0.18, 0.125);
  const rack = (p) => p.reach(0.281, 0.59, 0.141, [0.2, 0, 1]);
  const back = (p) => p.reach(0.425, 0.566, -0.104, [0.3, -1, -0.42]);
  const overhead = (p) => p.arm(PI - pitch - 0.06, PI - pitch, 0.21);
  const seat = (h = 0.408) => {
    block(h, 0, 0.44, 0.4);
    box([0, h + 0.275, -0.154], [0.41, 0.53, 0.075], -0.08);
  };
  const smooth = (value) => (1 - cos(PI * min(1, max(0, value)))) / 2;
  const carry = (p) => p.reach(0.148, 0.32, 0.202);
  const landmine = (p) =>
    p.to([0.047, y + 0.416, z + 0.304], [0.67, -1, -0.25]);
  const jump = kind("jump");
  legs = standing;
  arms = relaxed;
  if (kind("squat")) {
    const f = is(455)
      ? 1
      : is(706)
        ? 0.91 + 0.027 * u
        : is(187)
          ? min(1, u * 1.45)
          : u;
    const wall = is(455, 706, 390),
      front = is(126, 176, 328, 329, 368, 637),
      high = is(165, 170, 187);
    const shin = wall ? 0.04 : is(127) ? 0.07 : high || front ? 0.68 : 0.56;
    const thigh = (is(429) ? 1.55 : wall ? 1.48 : 1.65) * f;
    y = 0.092 + 0.435 * cos(shin * f) + 0.43 * cos(thigh);
    z = 0.435 * sin(shin * f) - 0.43 * sin(thigh);
    pitch = wall
      ? 0.04
      : is(127)
        ? 0.12 * f
        : (high || front ? 0.36 : is(61) ? 0.82 : 0.58) * f;
    if (is(275, 538)) {
      pitch = 1.48 - 0.77 * f;
      y -= 0.113 * (1 - f);
      z -= 0.167 * (1 - f);
    }
    if (wall) {
      z = -0.408;
      y = Math.min(y, 0.856);
      box([0, 0.87, z - (id === 390 ? 0.58 : 0.15)], [1, 1.74, 0.04]);
      if (id === 390) ball([0, y + 0.28, z - 0.337], 0.219);
    }
    if (is(60, 61, 62)) {
      if (id === 60) {
        pitch = -0.27;
        z = -0.229 - 0.134 * f;
        y -= 0.046 * (1 - f);
      }
      if (id === 62) {
        pitch = 0.032 + 0.322 * f;
        z = -0.14 - 0.138 * f;
        y -= 0.032 * (1 - f);
        for (const sign of [-1, 1])
          rod(
            [sign * 0.29, 1.31, -0.86],
            [sign * 0.29, y + 0.481, z - 0.066],
            0.032,
          );
      }

      for (const s of [-1, 1])
        rod([s * 0.36, 0.05, -0.31], [s * 0.36, 1.84, 0.12], 0.034);
      box(
        [0, y + 0.34, z + (id === 61 ? 0.23 : -0.056)],
        [0.4, 0.45, 0.08],
        pitch,
      );
    }
    if (is(609, 616)) {
      y += 0.125;
      legs = (p) => p.place(0.17, 0.217, 0);
      box([0, 0.105, 0], [0.58, 0.04, 0.48]);
      if (id === 609)
        for (let i = 0; i < 6; i++)
          line([0, 0.009 + i * 0.014, 0], 0.106 + i * 0.024, 0.009, pad);
      else line([0, 0.044, 0], 0.088, 0.044, steel);
    }
    if (is(490))
      legs = (p) =>
        p.s > 0 ? standing(p) : p.leg(1.32 * f + 0.38, 1.12 * f + 0.22);
    if (is(60, 61, 62)) arms = (p) => p.reach(0.294, 0.544, 0.116);
    else if (is(63, 429)) {
      pitch =
        Math.atan2(0.104, 0.566) +
        Math.asin((0.04 - z) / Math.hypot(0.104, 0.566));
      bar = true;
      arms = back;
    } else if (id === 431) {
      bar = true;
      arms = (p) => p.reach(0.206, 0.315, 0.279, [0, -1, 0.18]);
    } else if (id === 171) arms = (p) => p.arm(1.55, 1.59, 0.28);
    else if (id === 165) arms = (p) => p.arm(PI - 0.04, PI, 0.37);
    else if (id === 125) arms = back;
    else if (id === 126)
      arms = (p) => p.reach(0.319, 0.568, 0.118, [0.2, 0, 1]);
    else if (id === 124) arms = (p) => p.reach(0.062, 0.432, 0.262);
    else if (id === 127) {
      arms = (p) => p.arm(1.49, 1.56);
      gear = (p, q) => {
        rod(p.knee, [0.18, 0.49, 1.06], 0.024, band);
        rod(mirrored(q.knee), [-0.18, 0.49, 1.06], 0.024, band);
      };
    } else if (id === 328)
      arms = (p) =>
        p.s > 0
          ? p.reach(0.281, 0.59, 0.141, [0.2, -1, 0.3])
          : p.arm(1.49, 1.76, 0.163);
    else if (id === 329)
      arms = (p) => p.reach(0.269, 0.562, 0.14, [0.2, -1, 0.3]);
    else if (id === 368) arms = (p) => p.reach(0.126, 0.411, 0.268);
    else if (id === 636) arms = carry;
    else if (id === 637) arms = (p) => p.reach(0.183, 0.519, 0.221);
    else if (id === 418) arms = (p) => p.reach(0.066, 0.494, 0.19);
    else if (id === 649) arms = landmine;
    else if (id === 650) arms = (p) => p.reach(0.073, 0.555, 0.196);
    else if (id === 616) arms = (p) => p.arm(0.15, 0.22, 1.34);
    else if (high) arms = overhead;
    else if (front) arms = rack;
    else if (is(275, 538)) arms = (p) => p.to([0.176, 0.15, 0.123]);
    else if (is(489, 490)) arms = (p) => p.arm(1.58, 1.83);
    else if (goblet) arms = holdBell;
    else arms = (p) => p.arm(0.16 + 1.32 * f, 0.28 + 1.31 * f);
    if (id === 429) block(0.357, -0.41);
  } else if (kind("lunge", "step")) {
    const step = kind("step"),
      rear = is(65, 128, 422, 459),
      stretch = is(268, 269, 521, 522, 523, 556, 557),
      lean = is(268, 269, 521, 522),
      fixed = rear || stretch || is(64, 177, 330, 452, 610);
    const stride = step ? 0.225 : fixed ? 0.39 : 0.39 * smooth(u * 2.1);
    const f = stretch ? 0.91 + 0.09 * u : fixed ? 0.24 + 0.76 * u : u;
    const h = step ? 0.33 : is(610, 611) ? 0.13 : 0;
    const walk = is(179, 270, 421, 450, 457);
    const walkingSide = t < 0.5 ? 1 : -1;
    const walkPhase = (t * 2) % 1;
    const strideF = walk ? smooth(2 * min(walkPhase, 1 - walkPhase)) : f;
    const reverse = is(
      129,
      178,
      271,
      331,
      370,
      420,
      451,
      456,
      491,
      492,
      642,
      651,
    );
    y = step
      ? 0.932 + 0.326 * (id === 607 ? 1 - u : u)
      : 0.955 - 0.432 * strideF + h * 0.55;
    z = step ? -0.04 + 0.244 * (id === 607 ? 1 - u : u) : -0.04 * f;
    pitch = lean ? 1.23 + 0.15 * f : stretch ? -0.07 * f : 0.24 * strideF;
    // Grounded split stance, or alternate lead legs for forward steps in place.
    if (walk) z = -0.04 * strideF;
    if (reverse) z = -stride - 0.04 * f;
    if (is(64, 65, 452)) {
      z = -0.037 - 0.027 * f;
      pitch =
        id === 452
          ? 0.28 * f
          : Math.atan2(0.104, 0.566) +
            Math.asin((0.03 - z) / Math.hypot(0.104, 0.566));
    }

    legs = (p) => {
      if (walk) {
        const lead = p.s === walkingSide,
          spread = 0.368 * smooth(strideF * 1.94);
        const foot = lead ? 0 : 0.98 * smooth(strideF * 2.5);
        p.place(
          0.152,
          0.092 * cos(foot) +
            0.184 * sin(foot) +
            (lead ? 0.07 * sin(PI * min(1, strideF * 2)) : 0),
          lead ? spread : -spread - 0.087 * strideF,
          foot,
        );
      } else if (p.s > 0) p.place(0.138, 0.092 + h, reverse ? 0 : stride);
      else if (step)
        p.place(
          0.138,
          0.092 + max(0, y - 0.987) * 1.74,
          -0.225 + 0.213 * max(0, y - 0.98),
        );
      else {
        const heel =
          rear || id === 557 ? 1.39 : step ? 0 : 1.02 * min(1, f * 2.5);
        p.place(
          id === 492 ? 0.138 - 0.35 * f : 0.138,
          rear || id === 557 ? 0.435 : 0.092 * cos(heel) + 0.184 * sin(heel),
          rear || id === 557 ? -0.633 : -(reverse ? 2 : 1) * stride - 0.095 * f,
          heel,
        );
      }
    };
    if (h) block(h, 0.358, 0.59, 0.416);
    if (rear || id === 557) block(0.343, -0.706);
    if (is(64, 65, 450, 451, 452)) {
      bar = true;
      arms = back;
    } else if (is(420, 421, 422)) {
      db = true;
      arms = (p) => p.arm(0.04, 0.18, 0.236);
    } else if (is(128, 129)) arms = (p) => p.reach(0.372, 0.532, 0.069);
    else if (id === 642) arms = carry;
    else if (id === 651) arms = landmine;
    else if (id === 179)
      arms = (p) => p.arm(0.22 + 3.57 * strideF, 0.25 + 3.53 * strideF, 0.562);
    else if (id === 271)
      arms = (p) => p.arm(0.16 + 2.83 * f, 0.36 + 2.72 * f, 0.113);
    else if (walk)
      arms = (p) =>
        p.arm(
          -p.s * walkingSide * 0.55 * strideF,
          id === 270
            ? 0.58 - 0.47 * p.s * walkingSide * strideF
            : 1.03 - 0.79 * p.s * walkingSide * strideF,
        );
    else if (id === 522)
      arms = (p) =>
        p.s === 1
          ? p.arm(0.218 + 2.77 * u, 0.24 + 2.78 * u, 0.63)
          : p.to([0.177, 0.055, 0.47]);
    else if (lean)
      arms = (p) =>
        p.s === 1 && is(268, 521, 522)
          ? p.arm(0.224 + 2.65 * u, 0.236 + 2.69 * u, 0.5)
          : p.to([0.255, 0.056, 0.54]);
    else if (is(271, 178, 369, 523))
      arms = id === 369 ? (p) => p.reach(0.093, 1.16, 0.119) : overhead;
    else if (goblet) arms = holdBell;
    else if (id === 370)
      arms = (p) => p.reach(0.097 + p.s * 0.186 * u, 0.451, 0.24);
    else if (is(491, 492)) arms = (p) => p.arm(1.49, 1.85);
    else if (is(177)) arms = (p) => p.reach(0.34, 0.47, 0.47);
    else arms = (p) => p.arm(p.s * 0.47 * f, 0.6 + p.s * 0.54 * f);
  } else if (kind("side")) {
    const f = id === 561 ? 1 : is(273, 519) ? v : u;
    x = 0.29 * f;
    y = 0.092 + sqrt(0.871 ** 2 - (0.478 + abs(x)) ** 2 - (0.171 * f) ** 2);
    z = -0.171 * abs(f);
    pitch = 0.49 * abs(f);
    // Keep the extended ankle planted throughout a lateral transfer.
    legs = (p) => p.place(0.58, 0.092, 0, 0, [0.55, 0, 1]);
    if (id === 652) arms = landmine;
    else if (id === 130) arms = (p) => p.reach(0.07, 0.395, 0.249);
    else if (id === 189) arms = (p) => p.arm(1.49, 1.55, 0.32);
    else if (id === 272) arms = (p) => p.reach(0.062, 0.48, 0.169);
    else arms = goblet ? holdBell : (p) => p.arm(1.5, 1.57);
  } else if (kind("legpress")) {
    const f = id === 85 ? 0.16 : u,
      w = id === 58 ? 0.092 : 0.18;
    y = 0.29;
    z = -0.39;
    pitch = -0.74;
    const run = 0.846 - 0.351 * f,
      theta = id === 57 ? 0.876 : 0.726;
    const footpos = [0, y + run * sin(theta), z + run * cos(theta)];
    const calf = id === 85 ? 0.42 * u : 0;
    // Project the skinned sole, then the ball of the foot and the toe,
    // onto the carriage travel axis as the ankle plantarflexes.
    const contact = max(
      0.0868 * cos(calf) + 0.1002 * sin(calf),
      0.0856 * cos(calf) + 0.1735 * sin(calf),
      0.0843 * cos(calf) + 0.1864 * sin(calf),
      0.0824 * cos(calf) + 0.1921 * sin(calf),
    );
    legs = (p) =>
      id === 59 && p.s < 0
        ? p.place(0.172, 0.092, 0.128)
        : p.place(
            w,
            footpos[1],
            footpos[2],
            -PI / 2 - theta + calf,
            [0.21, 1, -1],
          );
    arms = (p) => p.reach(0.295, 0.076, 0.235);
    box([0, 0.19, z], [0.48, 0.095, 0.39]);
    box([0, 0.478, z - 0.336], [0.47, 0.75, 0.08], pitch);
    box(
      add(footpos, [0, sin(theta), cos(theta)], contact + 0.03),
      [0.59, 0.5, 0.06],
      -theta,
    );
    for (const sign of [-1, 1]) {
      const axis = [0, sin(theta), cos(theta)];
      const rail = [sign * 0.32, y - 0.16 * cos(theta), z + 0.16 * sin(theta)];
      rod(rail, add(rail, axis, 1.1), 0.023);
      rod([rail[0], 0.022, rail[2]], rail, 0.023);
      const support = add(rail, axis, 1.042);
      rod([support[0], 0.022, support[2]], support, 0.024);
      rod([rail[0], 0.022, z - 0.38], [support[0], 0.022, support[2]], 0.021);
      rod([rail[0], 0.022, z - 0.38], [0.193 * sign, 0.19, z], 0.023);
      const slide = add(rail, axis, run + contact + 0.03);
      rod(slide, add(slide, [-sign * 0.06, 0, 0]), 0.024);
    }
    gear = (p, q) => {
      for (const handle of [p.hand, mirrored(q.hand)]) {
        const rear = add(handle, [0, 0, -0.08]);
        rod(rear, add(handle, [0, 0, 0.08]), 0.017, pad);
        rod(rear, [Math.sign(handle[0]) * 0.211, 0.19, z], 0.015);
      }
    };
    if (id === 85) focus = "calf";
  } else if (
    (kind("extend", "legcurl", "spread") && id !== 147) ||
    is(84, 674, 553, 149, 150, 151, 678, 679, 680, 683)
  ) {
    const floor = is(517, 560, 553, 149, 150, 151, 678, 679, 680);
    y = floor ? 0.128 : 0.533;
    pitch = id === 553 ? 0.54 + 0.41 * u : 0;
    if (!floor) seat();
    if (id === 683)
      box(
        [0, 0.007, 0.575],
        [0.51, 0.012 + 0.013 * u, 0.347 - 0.112 * u],
        0,
        band,
      );
    arms = (p) => p.reach(0.258, 0.068, 0.227);
    if (kind("spread")) {
      focus = "glute";
      const f = id === 73 ? 1 - u : u;
      legs = (p) => {
        const a = 0.21 + 0.71 * f,
          sw = id === 517 ? p.s * v * 1.18 : a;
        p.knee = add(p.hip, [sin(sw), 0, cos(sw)], 0.44);
        p.ankle = add(
          p.knee,
          floor
            ? unit([id === 560 ? -0.79 : -p.s * v, -0.07, 0.57])
            : [0, -1, 0],
          0.435,
        );
        p.foot = floor ? -1.4 : 0;
      };
    } else if (is(84, 674, 683)) {
      focus = "calf";
      legs = (p) => {
        if (id === 683) {
          p.place(0.145, 0.094, 0.436);
          p.toe = 0.51 * u;
          p.bigToe = 0.38 * u;
          p.arch = 0.6 * u;
        } else
          p.place(
            0.16,
            0.092 * cos(0.41 * u) + 0.184 * sin(0.41 * u),
            0.441 + 0.092 * sin(0.41 * u) + 0.184 * (1 - cos(0.41 * u)),
            0.41 * u,
          );
      };
      if (id === 84) {
        box([0, y + 0.113 + 0.062 * u, 0.409], [0.46, 0.079, 0.194]);
        arms = (p) => p.to([0.201, 0.782, 0.479]);
      }
    } else {
      if (kind("legcurl") || is(553)) focus = "hamstring";
      if (floor) {
        focus = id === 553 ? "hamstring" : "calf";
        arms = (p) => p.to([0.15, 0.15, 0.87]);
      }
      legs = (p) => {
        const f = p.s < 0 && is(67, 71, 146) ? 0 : kind("legcurl") ? 1 - u : u;
        p.leg(PI / 2, floor ? 1.516 : 1.49 * f);
        if (floor) {
          p.foot = -1.21 - (is(149, 678) ? 0.58 * f : 0);
          p.footRoll = is(150, 679) ? 0.5 * u : is(151, 680) ? -0.5 * u : 0;
        }
      };
      if (id === 146) arms = (p) => p.reach(0.226, 0.02, 0.063);
      if (!floor && id !== 146)
        gear = (p) =>
          line(
            add(p.ankle, [0, 0, kind("legcurl") ? -0.09 : 0.09]),
            0.31,
            0.061,
            pad,
          );
    }
  } else if (kind("pronecurl")) {
    focus = "hamstring";
    y = 0.574;
    pitch = PI / 2;
    block(0.426, 0.153, 0.45, 1.07);
    legs = (p) => {
      p.leg(-PI / 2, -PI / 2 - 1.82 * (id === 145 && p.s < 0 ? 0 : u));
      p.foot = 1.39 - 1.55 * (id === 145 && p.s < 0 ? 0 : u);
    };
    arms = (p) => p.to([0.262, 0.36, 0.799]);
    gear = (p) =>
      id === 145
        ? rod(p.ankle, [0.105, 0.1, -1.31], 0.009, band)
        : line(add(p.ankle, [0, 0.081, 0]), 0.26, 0.053, pad);
  } else if (kind("clams")) {
    focus = "glute";
    roll = PI / 2;
    y = 0.25;
    legs = (p) => {
      p.hip = [0, y + p.s * 0.102, 0];
      const f = p.s === 1 ? u * (id === 137 ? 0.67 : 1) : 0;
      p.knee = add(p.hip, unit([p.s, f * 0.86, id === 136 ? 0.03 : 1]), 0.44);
      p.ankle = add(
        p.knee,
        unit([p.s, id === 136 ? 0.86 * f : -0.86 * f, id === 136 ? 0.03 : -1]),
        0.435,
      );
      p.footRoll = (p.s * PI) / 2;
    };
    arms = (p) => {
      p.shoulder = [-p.s * 0.526, y + p.s * 0.203, 0];
      p.to(p.s > 0 ? [-0.197, 0.08, 0.245] : [1.106, 0.086, 0.165], [0, 1, 0]);
    };
  } else if (kind("bridge")) {
    const elevated = is(79, 134, 437),
      curl = is(387, 389, 493),
      feet = curl || is(388, 494);
    focus = curl ? "hamstring" : "glute";
    const f = curl ? 0.81 : u,
      sy = elevated ? 0.484 : 0.139;
    const az = curl
      ? 0.824 - 0.372 * u
      : feet
        ? 0.742
        : elevated
          ? 0.507
          : 0.42;
    const ay = is(493, 494) ? 0.369 : feet ? 0.4635 : 0.092;
    y = elevated ? 0.243 + 0.246 * f : 0.141 + 0.284 * f;
    if (feet) {
      // In the top position the trunk and thigh form a single segment.
      // Solve its angle against the actual heel support before applying
      // the hip lift. During a curl the support travels with the ball.
      const length = 0.526 + 0.44;
      const span = hypot(az + 0.518, ay - sy);
      const incline = Math.atan2(ay - sy, az + 0.518);
      const bend = Math.acos(
        min(1, (length ** 2 + span ** 2 - 0.435 ** 2) / (2 * span * length)),
      );
      const top = sy + 0.526 * sin(incline + bend);
      y = curl ? top : 0.141 + (top - 0.141) * u;
    }
    pitch = -PI / 2 + Math.asin((sy - y) / 0.526);
    z = -0.518 - 0.526 * sin(pitch);
    legs = (p) =>
      is(462, 389) && p.s < 0
        ? id === 389
          ? p.leg(1.84, 1.75)
          : p.leg(1.77, 1.68)
        : p.place(id === 133 ? 0.208 : 0.157, ay, az, feet ? -0.72 : 0, [
            id === 133 ? 0.45 : 0.1,
            1,
            0.2,
          ]);
    if (elevated) block(0.365, -0.596, 0.86, 0.282);
    if (is(387, 388, 389)) ball([0, 0.215, az + 0.036], 0.215);
    if (is(493, 494))
      gear = (p, q) => {
        rod(p.ankle, [0, 1.53, 0.92], 0.012, band);
        rod(mirrored(q.ankle), [0, 1.53, 0.92], 0.012, band);
      };
    if (is(79, 80)) {
      box([0, y + 0.175, z], [0.448, 0.089, 0.201]);
      arms = (p) => p.to([0.254, y + 0.204, z + 0.095], [0.56, -1, 0]);
      for (const sign of [-1, 1])
        rod([sign * 0.235, y + 0.178, z], [sign * 0.235, 0.068, -0.482], 0.036);
    } else if (is(437, 438)) {
      bar = true;
      arms = (p) => p.to([0.274, y + 0.14, z + 0.01], [0.56, -1, 0]);
    } else
      arms = (p) =>
        p.to(
          elevated ? [0.284, sy - 0.064, 0.115] : [0.284, sy - 0.035, 0.121],
          [0.5, -1, 0],
        );
  } else if (kind("hinge", "swing", "clean")) {
    focus = "hamstring";
    const lift = is(175, 323, 324, 326, 367, 432, 433, 640, 645, 185),
      wide = is(324, 433);
    const f = kind("clean")
      ? 1 - u
      : id === 336
        ? min(1, 1.19 * (1 - u))
        : kind("swing")
          ? 1 - u
          : u;
    pitch = (lift ? 0.97 : 1.17) * f;
    y = (wide ? 0.912 : 0.956) - (lift ? 0.322 : 0.127) * f;
    z = -(lift ? 0.221 : 0.292) * f;
    if (is(432, 323)) y -= 0.042 * f;
    if (id === 367) y -= 0.117 * f;
    if (is(640, 645)) y -= 0.114 * f;
    if (wide) legs = (p) => p.place(0.409, 0.092, 0, 0, [0.82, 0, 1]);
    if (is(424, 606)) {
      legs = (p) => (p.s === 1 ? standing(p) : p.leg(-1.35 * f, -1.43 * f));
      db = id === 424;
      y = 0.968 - 0.079 * f;
      z = -0.17 * f;
    }
    if (id === 435) {
      for (const s of [-1, 1])
        box([s * 0.616, 0.178, 0.118], [0.125, 0.356, 0.46]);
    }
    if (id === 435) {
      y = 0.957 - 0.142 * f;
      pitch = 0.68 * f;
      z = -0.143 * f;
    }
    if (id === 524) {
      pitch = 0.261 + 0.867 * u;
      y = 0.882 - 0.07 * u;
      z = -0.107 - 0.14 * u;
      legs = (p) =>
        p.s > 0
          ? p.place(0.149, 0.116, 0.255, -0.34)
          : p.place(0.151, 0.092, -0.117);
      arms = (p) => p.arm(0.213 + 0.82 * v, 0.294 + 0.85 * v);
    } else if (id === 424) arms = (p) => p.arm(0.04, 0.18, 0.245);
    else if (id === 606) arms = (p) => p.arm(1.39 * f, 1.52 * f, 0.131);
    else if (id === 326)
      arms = (p) =>
        p.s === 1 ? p.to([0.322, -0.325, 0.154]) : p.arm(0.33, 0.57, 0.56);
    else if (id === 132) arms = (p) => p.reach(0.368, 0.551, -0.086);
    else if (id === 131) arms = (p) => p.to([0.312, -0.33, 0.146]);
    else if (id === 653) arms = (p) => p.to([0.068, 0.158, 0.414]);
    else if (id === 367) arms = (p) => p.to([0.115, 0.107, 0.212]);
    else if (is(640, 641)) arms = (p) => p.to([0.174, 0.1, 0.219]);
    else if (id === 343)
      arms = (p) =>
        p.s < 0
          ? relaxed(p)
          : p.to(
              [0.18, p.shoulder[1] - 0.65 + 0.61 * u, p.shoulder[2] + 0.173],
              [1, 0.34, -0.23],
            );
    else if (is(638, 639, 645))
      arms = (p) =>
        p.to(
          [
            0.142 + p.s * (id === 639 ? -0.192 : 0.192) * u,
            p.shoulder[1] - 0.645 + 0.74 * u,
            p.shoulder[2] + 0.195 + 0.112 * sin(PI * u),
          ],
          [0.58, -1, -0.428],
        );
    else if (is(172)) arms = back;
    else if (id === 173)
      arms = (p) => p.reach(0.055, p.s === 1 ? 0.623 : 0.162, -0.155);
    else if (kind("swing"))
      arms = (p) =>
        id === 335 && p.s < 0
          ? p.arm(-0.35, 0.06)
          : p.to([
              0.061,
              p.shoulder[1] - 0.59 * f,
              p.shoulder[2] + 0.658 * u - 0.28 * f,
            ]);
    else if (kind("clean"))
      arms = (p) =>
        is(337, 342, 343) && p.s < 0
          ? relaxed(p)
          : p.to(
              [
                is(185, 186) ? 0.448 : 0.194,
                p.shoulder[1] - 0.651 + (is(185, 186, 342) ? 1.22 : 0.728) * u,
                p.shoulder[2] + 0.127 + 0.21 * sin(PI * u),
              ],
              [0.66, -1, -0.54],
            );
    else if (is(432, 433, 435)) {
      bar = true;
      arms = (p) => p.to([wide ? 0.205 : 0.298, 0.208, 0.157], [0, -0.1, -1]);
    } else if (id === 391) {
      ball([0, 0.375, -0.145], 0.375);
      pitch = 0.75 + 0.625 * u;
      y = 0.836;
      z = -0.136;
      legs = (p) => p.leg(-0.492, -0.615);
      arms = rack;
    } else if (id === 82) {
      seat();
      y = 0.532;
      z = 0;
      legs = (p) => p.leg(PI / 2, 0);
      arms = (p) => p.reach(0.148, 0.33, 0.222, [0.54, -0.5, 0]);
    } else
      arms = (p) =>
        p.to([
          is(323, 324, 325, 81) ? 0.066 : is(326) ? 0.321 : 0.204,
          -0.33,
          id === 81 ? -0.326 : 0.145,
        ]);
  } else if (kind("calf", "ankle")) {
    focus = "calf";
    if (is(516, 551, 552, 290, 289, 514, 190)) {
      const drill = is(190, 289, 514);
      const advance =
        id === 551
          ? 0.845 + 0.021 * u
          : id === 552
            ? 0.617 + 0.042 * u
            : id === 290
              ? 0.56 + 0.36 * v
              : u;
      y = drill
        ? 0.856 - 0.08 * advance
        : id === 552
          ? 0.731 - 0.071 * advance
          : 0.817 - 0.061 * advance;
      z = drill ? 0.145 * advance : 0.079 * advance;
      pitch = drill ? 0.112 + 0.12 * u : 0.176 + 0.14 * advance;
      legs = (p) =>
        p.place(
          0.14,
          0.092,
          p.s > 0 ? 0.315 : drill ? -0.214 : id === 551 ? -0.394 : -0.354,
        );
      if (id === 190) rod([0.24, 0.011, 0.461], [0.24, 1.53, 0.461], 0.015);
      arms = (p) =>
        id === 190
          ? p.to([0.24, p.s > 0 ? 1.184 : 1.126, 0.461])
          : id === 514
            ? p.reach(0.192, 0.149, 0.077)
            : p.to([0.24, 1.32, 0.707]);
      box([0, 0.87, 0.765], [0.89, 1.74, 0.053]);
    } else if (is(288, 515)) {
      legs = (p) => {
        if (p.s === 1) {
          p.leg(0.602, 0.439);
          p.foot = 0.476 * v;
          p.footRoll = (id === 288 ? 1 : -1) * 0.413 * cos(a);
        } else standing(p);
      };
    } else if (kind("ankle")) {
      if (id === 677) {
        z = -0.267;
        pitch = -0.146;
        y = 0.914;
        box([0, 0.91, -0.518], [0.92, 1.82, 0.062]);
      }
      if (id === 87) line([0, 0.105 + 0.062 * u, 0.142], 0.294, 0.032, pad);
      legs = (p) => {
        standing(p);
        if (id === 681) p.arch = u;
        else if (id === 682) {
          p.bigToe = -0.66 * (1 - u);
          p.toe = -0.51 * u;
        } else {
          p.foot = -0.4 * u;
          p.place(0.168, 0.092 * cos(p.foot) - 0.063 * sin(p.foot), 0, p.foot);
        }
      };
    } else {
      const h = id === 676 ? 0.146 : 0;
      const angle = id === 676 ? 0.46 - 0.68 * u : 0.465 * u;
      const rise = 0.184 * sin(angle) + 0.092 * (cos(angle) - 1);
      y += h + rise;
      legs = (p) =>
        p.s < 0 && is(86, 675)
          ? p.leg(0.12, -0.91)
          : p.place(
              0.152,
              0.092 + h + rise,
              0.184 * (1 - cos(angle)) + 0.092 * sin(angle),
              angle,
            );
      if (h) block(h, 0.265, 0.52, 0.259);
      if (is(83, 86)) {
        box([0, y + 0.653, 0], [0.585, 0.084, 0.204]);
        arms = back;
      }
    }
  } else if (jump) {
    const pogo = is(291, 583, 844, 584, 585),
      side = is(585, 592, 596, 598);

    const step = is(588, 589, 590) ? 0.215 : 0;
    // Short single-leg hops have a shallow loading phase and a much
    // quicker return to the ground than the two-foot box jump.
    const singleHop = is(595, 596);

    const pair = step || side || is(584, 591, 593, 595, 597, 600, 601, 602);
    const phase = pair
      ? (t * 2) % 1
      : id === 844
        ? 0.12 + 0.76 * t
        : id === 599
          ? t ** 1.27
          : t;
    const f =
        id === 586
          ? smooth((0.246 - min(phase, 1 - phase)) / 0.153)
          : max(0, cos(phase * 2 * PI)),
      lift = min(1, max(0, 2 * (phase - 0.25))),
      flight = 4 * lift * (1 - lift);
    const travel = t < 0.5 ? lift : 1 - lift;
    const r = is(589, 590) ? 1 - travel : travel;
    // On the paired hops the arm drive begins in the loading phase.
    // Delaying it until take-off compressed the swing into only a few frames.
    const swing = is(588, 595, 596)
      ? sin(PI * phase) ** 2
      : sin(PI * lift) ** 2;
    if (step) box([0, step / 2, 0.354], [0.56, step, 0.468]);
    if (is(584, 585))
      box(
        [0, 0.004, 0],
        id === 584 ? [0.68, 0.008, 0.029] : [0.029, 0.008, 0.84],
        0,
        band,
      );
    const offset =
      (id === 291
        ? 0.054
        : pogo
          ? 0.096
          : singleHop
            ? 0.116
            : id === 589 && t < 0.5
              ? 0.082
              : id === 590 && t > 0.5
                ? 0.349
                : id === 602
                  ? 0.302
                  : pair
                    ? 0.239
                    : 0.349) *
        flight +
      step * r;
    x = side ? 0.41 * (r - 0.5) : 0;
    z = step || is(584, 591, 595, 597, 602) ? 0.64 * (r - 0.5) : 0;
    y = 0.956 - (pogo ? 0.046 : singleHop ? 0.176 : 0.274) * f + offset;
    pitch = (singleHop ? 0.29 : 0.434) * f;
    if (id === 600) {
      yaw = PI * travel;
      pitch = 0;
    }
    legs = (p) => {
      const split = is(593, 601) ? p.s * 0.324 * (2 * r - 1) : 0;
      if (id === 594 && flight > 0) p.leg(1.718 * flight, -0.261 * flight);
      else if (is(595, 596) && p.s < 0) p.leg(0.812, -0.938);
      else p.place(0.153 + p.s * x, 0.092 + offset, z + split, flight * 0.355);
    };
    arms = (p) =>
      is(592, 597, 601)
        ? p.arm(p.s * (2 * r - 1) * 0.986, 0.783 + p.s * (2 * r - 1) * 0.975)
        : p.arm(
            -(singleHop ? 0.36 : 0.55) * f +
              (pogo ? 0.56 : singleHop ? 0.51 : pair ? 0.84 : 1.81) * swing,
            0.067 +
              (pogo ? 0.61 : singleHop ? 0.56 : pair ? 0.87 : 1.84) * swing,
          );
  } else {
    focus = kind("standingcurl") ? "hamstring" : "glute";
    const alt = is(282, 283, 284, 285),
      cycle = is(279, 525, 280, 526);
    if (id === 285) y += 0.078 * v * v;
    if (is(615)) {
      y += 0.12;
      block(0.12, 0);
    }
    legs = (p) => {
      const f = alt ? max(0, v * p.s) : u;
      if (id === 285 && f === 0)
        return p.place(0.161, 0.092 + 0.078 * v * v, 0);
      if (p.s < 0 && !alt) return p.place(0.168, id === 615 ? 0.212 : 0.092, 0);
      if (kind("standingcurl"))
        p.leg(-0.103, -0.112 - 1.91 * (id === 555 ? 1 : f));
      else if (id === 74) p.leg(-0.54 * f, -0.71 - 0.468 * f);
      else if (id === 142) p.leg(-0.418 * f, -0.534 * f);
      else if (id === 525) p.leg(0.78 * v, 0.751 * v - 0.108);
      else if (kind("hip"))
        p.leg(cycle ? v : -0.634 * f, cycle ? v - 0.1 : -0.824 * f);
      else if (is(280, 526))
        p.leg(0.216, 0.212, (id === 280 ? 0.713 : 0.584) * v + 0.302);
      else if (id === 135) p.leg(0, 0, 0.59 * f);
      else if (kind("abduct"))
        p.leg(0, 0, id === 77 ? 0.83 * (1 - f) : 0.85 * f);
      else if (is(603, 615)) p.leg(0.92 + 0.052 * v, -0.19);
      else if (is(605, 608)) {
        const sectors = id === 605 ? 3 : 8;
        const k = t * sectors,
          j = Math.floor(k),
          d = 0.615 * sin(PI * (k - j)) ** 2,
          angle = id === 605 ? (j * PI) / 2 : (j * PI) / 4;
        p.leg(d * cos(angle), d * cos(angle), d * sin(angle));
      } else if (is(277, 278, 518)) {
        const sweep = (id === 278 ? -1 : 1) * v * 0.477 + 0.52 * f;
        p.leg(
          (id === 518 ? 1.51 : 1.18) * f,
          id === 518 ? -0.448 * f : 0,
          sweep * f,
        );
      } else if (id === 147) p.place(0.137, 0.092, 0.094 * (1 - f));
      else
        p.leg(
          1.489 * f,
          id === 281 ? 1.426 * f : 0,
          is(276, 277, 278, 518) ? 0.689 * f * (id === 278 ? -v : v) : 0.05,
        );
    };
    if (id === 147) {
      y = 0.922 + 0.036 * u;
      focus = "quad";
    }
    if (id === 279)
      arms = (p) => (p.s < 0 ? p.to([0.37, 1.181, 0.109]) : relaxed(p));
    else if (id === 555) arms = (p) => (p.s === 1 ? p.to(p.ankle) : relaxed(p));
    else if (id === 284)
      arms = (p) => p.arm(-0.88 * p.s * v, 1.29 - 0.71 * p.s * v);
    else if (alt) arms = (p) => p.arm(-0.65 * p.s * v, 1.13 - 0.658 * p.s * v);
    else arms = (p) => p.arm(0.035, 0.251, 0.438);
  }
  const local = (dx, dy, dz, s) => [
    s * x + dx,
    y + cos(pitch) * dy - sin(pitch) * dz,
    z + sin(pitch) * dy + cos(pitch) * dz,
  ];
  function frame(s) {
    const p = {
      s,
      hip: local(0.102, 0, 0, s),
      shoulder: local(0.203, 0.526, 0, s),
      foot: 0,
      footRoll: 0,
      turn: db ? PI / 2 : 0,
      leg(a, b, c = 0) {
        this.knee = add(this.hip, sag(a, c), 0.44);
        this.ankle = add(this.knee, sag(b, c), 0.435);
      },
      place(x, y, z, foot = 0, pole = [0.105, 0, 1]) {
        [this.knee, this.ankle] = chain(this.hip, [x, y, z], pole, 0.44, 0.435);
        this.foot = foot;
      },
      arm(a, b, c = 0) {
        this.elbow = add(this.shoulder, sag(a, c), 0.315);
        this.hand = add(this.elbow, sag(b, c), 0.35);
      },
      to(at, pole = [0.23, -1, -0.63]) {
        [this.elbow, this.hand] = chain(this.shoulder, at, pole, 0.315, 0.35);
      },
      reach(x, y, z, pole) {
        this.to(local(x, y, z, s), pole);
      },
    };
    legs(p);
    arms(p);
    if (is(323, 324, 325)) {
      // Keep both palms on the short horizontal section of the bell.
      // Resolve reach vertically, so the IK length limit cannot push them apart.
      const x = 0.054;
      // Keep the bell in front of both thighs throughout the hinge.
      const z =
        id === 323
          ? 0.254 + 0.046 * sin((PI * pitch) / 0.97)
          : id === 324
            ? 0.193
            : 0.253 - 0.083 * min(1, pitch);
      const drop = sqrt(
        0.664 ** 2 - (x - p.shoulder[0]) ** 2 - (z - p.shoulder[2]) ** 2,
      );
      p.to([x, p.shoulder[1] - drop, z]);
    }
    if (yaw)
      for (const k of ["hip", "knee", "ankle", "shoulder", "elbow", "hand"]) {
        const [a, b, c] = p[k];
        p[k] = [
          a * cos(yaw) + s * c * sin(yaw),
          b,
          c * cos(yaw) - s * a * sin(yaw),
        ];
      }
    const { hip, knee, ankle, shoulder, elbow, hand, turn, foot, footRoll } = p;
    return {
      hip,
      knee,
      ankle,
      shoulder,
      elbow,
      hand,
      turn,
      foot,
      footRoll,
      footYaw: yaw * s + (is(324, 433, 189, 273, 519) ? 0.47 : 0),
      toe: p.toe || 0,
      bigToe: p.bigToe || 0,
      arch: p.arch || 0,
    };
  }
  const p = frame(1),
    q = frame(-1);
  gear?.(p, q);
  const midpoint = add([0, 0, 0], add(p.hand, mirrored(q.hand)), 0.5);
  if (id === 418) {
    const top = add(midpoint, [0, 0.042, 0]),
      bottom = add(midpoint, [0, -0.161, 0]);
    rod(top, bottom, 0.016);
    line(top, 0.057, 0.069, pad);
    line(bottom, 0.057, 0.069, pad);
  }
  if (is(63, 64, 65))
    for (const s of [-1, 1])
      rod([s * 0.59, 0, p.hand[2]], [s * 0.59, 2, p.hand[2]], 0.021);
  if (is(124, 133, 134, 137, 130)) rod(p.knee, mirrored(q.knee), 0.017, band);
  if (is(125, 126, 128, 129, 131, 132, 148))
    for (const [f, s] of [
      [p, 1],
      [q, -1],
    ])
      rod(
        s === 1 ? f.hand : mirrored(f.hand),
        [s * f.ankle[0], 0.025, f.ankle[2]],
        0.009,
        band,
      );
  if (is(149, 150, 151, 678, 679, 680)) {
    const anchor = [
      is(150, 679) ? 0.69 : is(151, 680) ? -0.57 : 0.126,
      0.145,
      is(149, 678) ? 1.24 : 0.922,
    ];
    const toe = add(p.ankle, [
      0.122 * sin(p.footRoll),
      -0.161 * sin(p.foot),
      0.161 * cos(p.foot),
    ]);
    rod(toe, anchor, 0.009, band);
  }
  if (is(74, 75, 76, 77, 78, 142, 146, 81, 147))
    rod(
      id === 81 ? midpoint : id === 147 ? p.knee : p.ankle,
      [
        id === 77 ? 1.03 : id === 76 ? -0.813 : 0.155,
        id === 147 ? 0.51 : 0.087,
        id === 81 ? -1.152 : is(78, 146) ? -0.821 : is(76, 77) ? 0 : 1.29,
      ],
      0.008,
      band,
    );
  if (is(489, 490, 491, 492))
    for (const f of [p.hand, mirrored(q.hand)])
      rod(f, [0, 2.031, 1.11], 0.012, band);
  if (is(165, 170, 171, 172, 174, 175, 176, 178, 179, 185, 186, 187, 189))
    line(midpoint, 0.704, 0.016, id === 165 ? band : steel);
  if (id === 279) rod([-0.37, 0, 0.109], [-0.37, 1.18, 0.109], 0.023);
  if (is(173, 177))
    rod(p.hand, id === 173 ? mirrored(q.hand) : [0.383, 0, 0.439], 0.013);
  if (is(368, 369, 370, 367)) ball(midpoint, 0.138, band);
  if (is(636, 637, 640, 641, 642, 638, 639, 645))
    line(midpoint, 0.247, 0.134, pad);
  if (is(649, 650, 651, 652, 653)) {
    rod(midpoint, [0, 0.035, 1.638], 0.028);
    ball(midpoint, 0.107);
  }
  if (goblet) {
    const top = add(midpoint, [0, 0.074, 0]);
    const bottom = add(midpoint, [0, -0.132, 0]);
    ball(bottom, 0.101, pad);
    line(top, hornWidth, 0.016);
    for (const sign of [1, -1]) {
      const base = add(midpoint, [sign * hornWidth, -0.062, 0]);
      rod(base, add(top, [sign * hornWidth, 0, 0]), 0.016);
      rod(base, add(bottom, [sign * 0.05, 0.044, 0]), 0.016);
    }
  } else if (is(323, 324, 325, 326, 328, 329, 334, 335, 336, 337, 342, 343)) {
    const hands =
      id === 329
        ? [p.hand, mirrored(q.hand)]
        : is(326, 328, 335, 337, 342, 343)
          ? [p.hand]
          : [midpoint];
    for (const h of hands) {
      const bottom = add(h, [0, is(323, 324, 325) ? -0.144 : -0.121, 0]);
      ball(bottom, 0.101, pad);
      rod(bottom, h, 0.02);
      line(h, is(323, 324, 325) ? 0.127 : 0.077, 0.016);
    }
  }
  return {
    ...p,
    // The occiput stays on the floor in a supine bridge. Hip thrusts
    // supported on a bench keep their independent head trajectory.
    ...(kind("bridge") && !is(79, 134, 437)
      ? { headRest: [0, 0.093, -0.657] }
      : {}),
    other: q,
    root: [x, y, z],
    pitch,
    yaw,
    roll,
    bar,
    db,
    bench: false,
    heel: 0,
    focus,
    props,
  };
}
