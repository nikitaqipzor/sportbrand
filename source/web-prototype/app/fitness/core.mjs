// Local +Z faces forward. Rotate the torso in XYZ order, then solve each side separately.
const { sin, cos, PI, abs, sqrt, hypot } = Math,
  H = PI / 2;
const add = (a, b, k = 1) => a.map((x, i) => x + b[i] * k);
const unit = (a) => a.map((x) => x / (hypot(...a) || 1));
function link(a, b, l) {
  return add(a, unit(b), l);
}
function reach(a, target, pole, l = 0.315, r = 0.35) {
  const delta = add(target, a, -1),
    d = Math.min(l + r - 0.0001, Math.max(abs(l - r) + 0.001, hypot(...delta))),
    v = unit(delta);
  const proj = pole.reduce((s, x, i) => s + x * v[i], 0);
  let side = add(pole, v, -proj);
  if (hypot(...side) < 1e-5) side = abs(v[1]) < 0.9 ? [0, 1, 0] : [0, 0, 1];
  const x = (l * l - r * r + d * d) / (2 * d);
  return [
    link(add(a, v, x), side, sqrt(Math.max(0, l * l - x * x))),
    add(a, v, d),
  ];
}
export function core(id, t, k) {
  // A full repetition includes the prescribed pauses and changes of side.
  const ease = (x) => (1 - cos(PI * Math.max(0, Math.min(1, x)))) / 2;
  const hold = (x, a, b) =>
    x < a ? ease(x / a) : x < b ? 1 : ease((1 - x) / (1 - b));
  const phase = t * 2 * PI,
    u =
      id === 703
        ? t < 0.5
          ? ease(4 * t)
          : 1 - ease(4 * t - 2)
        : id === 704 || id === 701
          ? hold(t, 0.4, 0.4)
          : [238, 240, 239, 527, 529, 554, 473, 237, 259].includes(id)
            ? hold(t, 0.39, 0.59)
            : 0.5 - 0.5 * cos(phase),
    s = sin(phase),
    is = (...ids) => ids.includes(id);
  const openBook = is(264, 527);
  const pelvisYaw = 1.43,
    pelvisHeight = 0.179,
    cushionHeight = 0.094;
  const props = [],
    rod = (a, b, r = 0.013, color = 0x9eaeca) =>
      props.push({ type: "rod", a, b, r, color }),
    ball = (at, r = 0.12) =>
      props.push({ type: "ball", at, r, color: 0xe67139 });
  let pitch = 0,
    roll = 0,
    yaw = 0,
    y = 0.958,
    z = 0,
    focus = "core",
    neck = 0,
    headTurn = 0,
    headTilt = 0;
  const child = is(546, 563, 705),
    prone = is(572, 575, 700),
    sit = is(89, 224, 225, 226, 371),
    kneel = is(90, 92, 155, 237, 239, 240),
    half = is(155, 239),
    bear = is(211, 212, 477),
    low = is(198, 203, 204, 208, 384, 385, 474, 495, 496, 497),
    trx = is(495, 496, 497, 498),
    onBall = is(208, 384, 385),
    onFeet = is(381, 382, 386),
    supine =
      (id !== 226 && ["crunch", "backleg", "deadbug"].includes(k)) ||
      (k === "breath" && !child && !is(703, 704, 700)) ||
      (k === "massage" && id < 580 && !prone) ||
      is(264, 527, 549, 349);
  // Roll to the support arm, bridge, sweep the free leg, kneel and stand.
  const progress = Math.min(t, 1 - t) * 2;
  const stage = (start, end) => ease((progress - start) / (end - start));
  const sitUp = stage(0.02, 0.29),
    bridge = stage(0.26, 0.43),
    sweep = stage(0.42, 0.63),
    kneeling = stage(0.635, 0.76),
    stand = stage(0.76, 0.98),
    step = stage(0.858, 0.988);
  if (supine) {
    y = 0.143;
    pitch = -H;
    if (k === "crunch") {
      pitch += (id === 372 ? 1.21 : 0.37) * u;
      if (is(378, 379)) {
        y = 0.502;
        ball([0, 0.231, -0.225], 0.231);
      }
      if (id === 379) yaw = 0.44 * s;
    }
    if (id === 227 || id === 380) pitch += 1.1 * u;
    if (id === 194) y += 0.13 * u;
    if (is(196, 197, 229)) pitch += 0.23 + (id === 197 ? 0.14 * s : 0);
    if (id === 229) yaw = 0.37 * s;
    if (is(264, 527, 549)) {
      yaw = 1.23 * (1 - u);
      y = 0.143 + 0.128 * (1 - u);
    }
    if (id === 349) {
      pitch += 1.04 * sitUp + 0.53 * kneeling;
      roll = 0.56 * sitUp + 0.44 * bridge - 1.0 * kneeling;
      y += 0.06 * sitUp + 0.316 * bridge - 0.026 * kneeling + 0.458 * stand;
      z = 0.079 * bridge + 0.381 * stand;
      neck = 0.1 * sitUp - 0.1 * kneeling;
      headTurn = 0.42 * sitUp * (1 - kneeling);
    }
    if (k === "massage") {
      y = 0.242;
      z = 0.096 * s;
    }
  } else if (k === "quad" || child || id === 559) {
    pitch = H - (child ? 0.47 : 0.22);
    y = child ? 0.272 : 0.49;
    z = child ? -0.28 : id === 520 ? -0.2 * u : 0;
    if (is(261, 529)) {
      // Keep both knees planted through the spinal flexion cycle.
      const curve = id === 261 ? s : 2 * u - 1;
      pitch += 0.15 * curve;
      neck = 0.42 * curve;
    }
    if (is(262, 263, 528)) yaw = id === 528 ? 0.74 * (2 * u - 1) : 0.85 * s;
  } else if (k === "plank" || k === "climber") {
    y = bear
      ? 0.56
      : onFeet
        ? 0.614
        : low && !onBall
          ? is(198, 474, 495, 496)
            ? 0.25
            : id === 203
              ? 0.229
              : id === 204
                ? 0.265
                : 0.28
          : k === "climber"
            ? 0.518
            : 0.445;
    pitch = H - (bear ? 0.21 : onFeet ? 0.11 : low && !onBall ? 0.21 : 0.36);
    if (id === 382 || id === 267) {
      y += 0.42 * u;
      // Keep the hand target reachable at the apex of the pike.
      pitch = Math.acos(((onFeet ? 0.672 : 0.63) - y) / 0.526);
    }
    if (is(204, 496)) z = 0.081 * s;
    if (id === 496) {
      // Rock the shoulders around planted elbows without stretching the arms.
      y += sqrt(0.315 ** 2 - z ** 2) - 0.315;
    }
    if (id === 497) {
      // Pivot around the shoulder above the planted elbow. The pelvis
      // lifts as both knees move in, leaving space for the shins.
      pitch = H - 0.035 + 0.62 * u;
      y = 0.363 - 0.526 * cos(pitch);
      z = 0.5 - 0.526 * sin(pitch);
    }
    if (onBall) y = 0.593;
    if (is(374, 375, 612)) y = 0.565;
    if (id === 498) {
      const press = t < 0.5 ? sin(phase) ** 2 : 0;
      pitch += 0.28 * press;
      y -= 0.149 * press;
    }
  } else if (k === "rollout") {
    y = id === 206 ? 0.84 - 0.49 * u : 0.49 - 0.2 * u;
    if (id === 206) {
      // Rotate around the planted toes instead of sliding the feet.
      z = sqrt(0.875 ** 2 - (y - 0.211) ** 2) - 0.61;
      pitch = 1.9 - 0.44 * u;
    } else {
      // Keep the knees fixed while the hips travel forward.
      z = sqrt(0.447 ** 2 - (y - 0.053) ** 2) - 0.094;
      pitch = id === 205 ? 1.13 + 0.33 * u : 0.66 + 0.8 * u;
    }
  } else if (k === "sideplank") {
    roll = -H + 0.19;
    y = 0.46;
  } else if (k === "back" || prone) {
    pitch = H - (prone ? 0 : 0.24 * u);
    if (id === 471 || id === 700) pitch -= 0.093;
    y = k === "massage" ? 0.27 : is(471, 700) ? 0.162 : 0.15;
    z = k === "massage" ? 0.08 * s : 0;
    focus = "back";
  } else if (k === "crab") {
    pitch = -0.81;
    y = 0.37;
  } else if (sit || id === 88) {
    y = is(88, 89) ? 0.52 : 0.151;
    pitch = id === 88 ? 0.67 * u : is(89) ? 0 : -0.48;
  } else if (kneel) {
    y = 0.49;
    pitch = k === "bend" ? 0.2 + 0.9 * u : 0;
  }
  if (k === "twist") yaw = (id === 371 ? 0.63 : id === 656 ? 0.55 : 0.83) * s;
  if (id === 371) pitch = -0.31;
  if (id === 236) {
    y = 0.41;
    pitch = -H - 0.32 + 0.56 * u;
  }
  if (id === 244) {
    pitch = -H + 0.19 * u;
    neck = -0.11 * u;
  }
  if (id === 702) y += 0.038 * u;
  if (id === 705) {
    pitch -= 0.11;
    y -= 0.009;
  }
  if (id === 243) {
    pitch = H - 0.19;
    y = 0.68;
  }
  if (id === 204) pitch += 0.024;
  if (id === 203) pitch -= 0.036;
  if (id === 475) roll = -H + 0.237;
  if (id === 383) {
    pitch -= 0.16;
  }
  if (is(217, 218)) {
    roll = -H + 0.062;
    y = 0.531;
  }
  if (id === 570) {
    neck = 0.38 * u;
    headTilt = 0.19 * u;
    headTurn = -0.48 * u;
  }

  if (k === "chop")
    yaw = (is(156, 157) ? 0.64 : is(241, 242) ? 0.72 : 0.83) * cos(phase);
  if (k === "reach") {
    focus = "back";
    roll = is(181, 266, 348) ? 0.76 * u : 0;
    pitch = is(191, 530, 166) ? 0.97 + 0.26 * u : id === 192 ? -0.28 * u : 0;
  }
  if (k === "arc" || k === "wrist")
    focus = k === "arc" ? "shoulder" : "forearm";
  if (id === 550) {
    pitch = 0.72 * u;
    roll = 0.14 * s;
  }
  if (k === "neck" && id !== 570) {
    neck = 0.25 * u;
    headTilt = 0.38 * s;
    headTurn = id === 569 ? 0 : 0.44 * u;
    focus = "trap";
  }
  if (id === 570) focus = "trap";
  if (k === "breath") focus = "core";
  if (id === 297) {
    pitch = 0.48 * u;
    y -= 0.389 * u;
    z = -0.16 * u;
    focus = "quad";
  }
  if (id === 154) y -= 0.14;
  if (k === "massage") {
    if (id === 571) {
      pitch = -1.02;
      y = 0.211;
    }
    if (id === 573) {
      pitch = -0.83;
      y = 0.254;
    }
    if (id === 574) {
      pitch = -0.65;
      y = 0.282;
      yaw = 0.29;
    }
    if (id === 575) {
      pitch = 1.29;
      y = 0.254;
      yaw = 0.2;
    }
    if (id === 576) {
      pitch = -H;
      y = 0.304;
      yaw = 1.23;
    }
    if (id === 577) {
      pitch = -H;
      y = 0.314;
      yaw = 1.07;
    }
    if (id === 578) {
      pitch = -1.44;
      y = 0.223;
    }
    if (id === 579) {
      pitch = -1.39 - 0.19 * u;
      y = 0.27;
      z = 0.01 * s;
    }
    if (id === 580) y = 0.924;
    if (id === 581 || id === 582) {
      y = 0.886 + 0.048 * s;
      pitch = id === 581 ? 0.08 : -0.08;
    }
    focus = [
      "calf",
      "quad",
      "hamstring",
      "glute",
      "quad",
      "quad",
      "back",
      "back",
      "back",
      "calf",
      "chest",
      "shoulder",
    ][id - 571];
    if (id < 580) {
      const pos = [0.65, 0.26, 0.29, 0, 0.29, 0.3, -0.31, -0.38, -0.34][
        id - 571
      ];
      rod([-0.31, 0.092, pos], [0.31, 0.092, pos], 0.092, 0x467597);
    } else
      ball(
        id === 580
          ? [0.19, 0.041, 0.085 + 0.02 * s]
          : [0.154, 1.39 + 0.06 * s, id === 581 ? 0.146 : -0.139],
        0.045,
      );
  }
  function side(sign) {
    const alt = sign * s,
      v = (1 - cos(phase) * sign) / 2;
    function local(x, h, d) {
      const a = x * sign * cos(roll) - h * sin(roll),
        b = h * cos(roll) + x * sign * sin(roll),
        c = d * cos(yaw) - a * sin(yaw);
      return [
        sign * (a * cos(yaw) + d * sin(yaw)),
        y + b * cos(pitch) - c * sin(pitch),
        z + b * sin(pitch) + c * cos(pitch),
      ];
    }
    let hip = local(0.102, 0, 0),
      shoulder = local(0.203, 0.526, 0),
      knee,
      ankle,
      elbow,
      hand,
      foot = 0,
      footRoll = 0,
      turn = 0,
      wrist = 0;
    function leg(a, b, x = 0) {
      knee = link(hip, [x, -cos(a), sin(a)], 0.447);
      ankle = link(knee, [0, -cos(b), sin(b)], 0.435);
    }
    function arm(a, b = a, x = 0) {
      elbow = link(shoulder, [x, -cos(a), sin(a)], 0.315);
      hand = link(elbow, [x, -cos(b), sin(b)], 0.35);
    }
    function grip(target, pole = [0.55, -1, -0.45]) {
      [elbow, hand] = reach(shoulder, target, pole);
    }
    function stance(target, pole = [0.12, 0, 1]) {
      [knee, ankle] = reach(hip, target, pole, 0.447, 0.435);
    }
    stance([0.19, 0.09, 0]);
    arm(0.1, 0.21, 0.13);
    if (supine) {
      leg(H, H);
      arm(H, H);
      if (k === "crunch" || id === 549 || is(544, 701, 558, 349)) {
        stance([0.165, 0.09, 0.543], [0.03, 1, 0]);
        arm(1.95);
      }
      if (is(228, 246, 227, 380, 167, 554, 547, 707)) {
        const a =
          H +
          (is(547, 707, 228)
            ? H
            : is(167, 554)
              ? 1.21 + 0.18 * u
              : 0.14 + 1.29 * u);
        leg(a, a);
        if (is(228, 227, 380)) arm(PI + 0.28 * (1 - u));
      }
      if (is(545, 702) || k === "deadbug") {
        const f =
          k === "deadbug" ? (id === 473 ? (sign > 0 ? u : 1 - u) : v) : 0;
        leg(PI - 1.28 * f, H + 0.16 * f);
        arm(k === "deadbug" ? PI + (id === 158 ? 0.11 : 1.33 * (1 - f)) : H);
        if (id === 294) {
          leg(PI - 0.91 * f, H + 0.12 * f);
          arm(PI + 0.98 * (1 - f));
        }
        if (id === 159) leg(PI - 1.1 * f, H + 0.43 * f);
        if (is(373, 395)) {
          if (sign > 0) {
            leg(PI - 0.22, H + 0.05);
            grip([0.113, 0.63, -0.28], [0.71, 0.1, -0.35]);
          } else {
            leg(PI - 1.22 * u, H + 0.06 * u);
            arm(PI + 1.18 * u);
          }
        }
      }
      if (is(194, 245, 548, 558, 229)) {
        const f = id === 229 ? v : u;
        leg(2.13 + 1.39 * f, 1.64 - 0.6 * f);
        if (is(548, 558)) {
          if (sign < 0) {
            stance([0.17, 0.1, 0.48], [0, 1, 0]);
            arm(H);
          } else if (id === 558) {
            knee = link(hip, [0.85, 0.82, 0.43], 0.447);
            ankle = link(knee, [-1, -0.18, 0.37], 0.435);
            grip(knee);
          } else grip(knee);
        }
        if (id === 245) leg(PI - 0.91 * u, H - 0.28 * u);

        if (id === 229) grip(local(0.086, 0.732, 0.042));
      }
      if (is(196, 197, 247, 248)) {
        leg(
          1.87 + (is(247, 248) ? 0.24 * alt : id === 197 ? -0.14 * s : 0),
          1.86 + (is(247, 248) ? 0.24 * alt : 0),
          id === 248 ? 0.36 * alt : 0,
        );
        if (is(196, 197)) arm(4.38);
      }
      if (openBook) {
        // Keep both hips, knees and ankles stacked. Only the ribcage and
        // upper arm open, while the lower side and bent legs stay planted.
        hip = [
          0.102 * cos(pelvisYaw),
          pelvisHeight - sign * 0.102 * sin(pelvisYaw),
          0,
        ];
        const level = sign > 0 ? 0.081 : 0.208;
        const rise = level - hip[1];
        knee = add(hip, [
          sign * sqrt(0.447 ** 2 - rise ** 2 - 0.041 ** 2),
          rise,
          0.041,
        ]);
        const d = (sign > 0 ? 0.054 : 0.14) - level;
        ankle = add(knee, [
          -sign * 0.02,
          d,
          sqrt(0.435 ** 2 - 0.02 ** 2 - d ** 2),
        ]);
        foot = 0;
        footRoll = -sign * H;
        // Let the top shoulder reach across and the bottom elbow soften
        // as the palms meet. Keep the forearm above the mat.
        shoulder[1] += sign > 0 ? 0.004 * (1 - u) : 0;
        shoulder[0] -= (sign > 0 ? 0.061 : 0.092) * (1 - u);
        if (sign > 0) {
          const lift = 0.069 - shoulder[1];
          const bend = 0.081 * (1 - u);
          elbow = add(shoulder, [
            sqrt(0.315 ** 2 - lift ** 2 - bend ** 2),
            lift,
            bend,
          ]);
          hand = add(elbow, [
            sqrt(0.35 ** 2 - 0.051 ** 2 - bend ** 2),
            -0.051,
            -bend,
          ]);
        } else {
          const sweep = PI * u - 0.496 * (1 - u) + 0.188 * u;
          const dir = [-cos(sweep), sin(sweep), 0];
          elbow = link(shoulder, dir, 0.315);
          hand = link(elbow, dir, 0.35);
        }
      }
      if (id === 349) {
        if (sign > 0) {
          turn = H;
          arm(PI);
          stance([0.185, 0.09, 0.46], [0.07, 0, 1]);
        } else {
          // The supporting hand stays on the mat until the rear knee bears weight.
          const lift = stage(0.63, 0.81);
          wrist = H * lift;
          turn = 1.12 * (1 - lift);
          grip(
            [
              0.604 - 0.34 * lift,
              0.048 + (0.748 + 0.084 * stand) * lift,
              -0.23 + 0.32 * lift + 0.4 * stand,
            ],
            [0.34, 0.06, -1],
          );
          // Move the ankle around the hip, then lift the rear foot into a step.
          const b = PI * sweep;
          const a = 1.48 - 1.58 * sweep;
          knee = link(hip, [0.28 + 0.68 * sin(b), -cos(a), sin(a)], 0.447);
          if (progress < 0.63) {
            const dy = Math.max(
              -0.431,
              Math.min(0.431, 0.09 + 0.091 * sin(b) - knee[1]),
            );
            const d = sqrt(0.435 ** 2 - dy ** 2);
            ankle = add(knee, [d * sin(b), dy, d * cos(b)]);
            if (progress > 0.58) {
              const f = stage(0.58, 0.63);
              const target = add(
                ankle,
                add([0.176, 0.09, -0.319], ankle, -1),
                f,
              );
              const direction = add(knee, hip, -1);
              stance(
                target,
                add(direction, add([0.126, 0, 1], direction, -1), f),
              );
            }
          } else {
            const target = [
              0.176,
              0.09 +
                0.112 * stage(0.76, 0.86) * (1 - step) +
                0.09 * sin(PI * step),
              -0.319 + 0.779 * step,
            ];
            stance(target, [0.126, 0, 1]);
          }
          foot = 0.855 * stage(0.76, 0.86) * (1 - step);
        }
      }
      if (id === 244) {
        if (sign < 0) leg(H, H);
        arm(H);
      }
      if (id === 701) grip(local(0.061, 0.295, 0.149), [1, 0.22, -0.1]);
      if (id === 707) arm(H, H, 0.96);
      if (is(167, 554)) {
        if (sign < 0) leg(H, H);
        else grip([0.154, 0.573, 0.122]);
      }
      if (id === 236) stance([0.185, 0.536, 0.587], [0, 1, 0]);
      if (id === 380) arm(PI + 1.24 * (1 - u));
    } else if (k === "quad" || child || id === 559) {
      knee = [
        hip[0],
        0.053,
        z + sqrt(Math.max(0, 0.447 ** 2 - (hip[1] - 0.053) ** 2)),
      ];
      if (hip[1] > 0.5) knee = link(hip, [0, -1, 0.1], 0.447);
      ankle = link(knee, [0, 0.087, -1], 0.435);
      grip([0.22, 0.049, 0.542], [0.15, 0.22, -1]);
      if (child)
        grip(
          [0.23 + (id === 563 ? 0.17 * sign : 0), 0.055, 0.77],
          [0.25, 1, -0.13],
        );
      if (is(143, 144, 160, 209, 210, 295, 472) && sign < 0)
        leg(-1.59 * u, id === 144 ? -H - 1.15 * u : -H, id === 143 ? 2 * u : 0);
      if (is(160, 209, 210, 295, 472) && sign > 0)
        grip([0.219, 0.05 + 0.56 * u, 0.54 + (id === 160 ? -0.27 : 0.65) * u]);
      if (id === 210) {
        if (sign < 0) leg(0.68 - 2.26 * u, -1.49 - 0.09 * u);
        else {
          elbow = link(
            shoulder,
            [0.08, -cos(-0.76 + 2.33 * u), sin(-0.76 + 2.33 * u)],
            0.315,
          );
          hand = link(elbow, [0.04, 0.19, 1], 0.35);
        }
      }
      if (id === 295 && sign > 0)
        grip([0.221, 0.052 + 0.42 * u, 0.544 + 0.53 * u]);
      if (id === 472) {
        const f = sign > 0 ? Math.max(0, s) ** 2 : Math.min(0, s) ** 2;
        leg(-1.58 * Math.max(0, -alt) ** 2, -H);
        grip([0.22, 0.05 + 0.55 * f, 0.542 + 0.66 * f]);
      }
      if (is(262, 263, 528) && sign > 0)
        grip(
          id === 263 ? local(0.12, 0.722, 0) : [0.58 * s, 0.36 + 0.3 * s, 0.49],
        );
      if (id === 528 && sign > 0)
        grip([0.64 * (2 * u - 1), 0.08 + 0.66 * u, 0.538]);
      if (id === 520 && sign > 0) stance([0.799, 0.095, 0]);
      else {
        // Rest the instep on the mat, progressively flex the ankle as
        // the leg clears it. Preserve shin length through the knee tuck.
        if (ankle[1] < 0.091) {
          const rise = 0.091 - knee[1];
          ankle = add(knee, [0, rise, -sqrt(0.435 ** 2 - rise ** 2)]);
        }
        foot = 2.38 - Math.min(1, (ankle[1] - 0.091) / 0.26) * 1.06;
      }
    } else if (k === "plank" || k === "climber" || k === "rollout") {
      const tuck =
        k === "climber"
          ? id === 498
            ? t > 0.5
              ? sin(phase) ** 2
              : 0
            : is(381, 497)
              ? u
              : id === 231
                ? (1 - sign * cos(phase * 2)) / 2
                : id === 476
                  ? 0.86 * v
                  : v
          : 0;
      // The anatomical mesh extends 210 mm below the ankle at 1.1 rad.
      // Raise the swinging foot, never the loaded one, during a knee drive.
      const toeHeight = 0.211;
      const legY = onFeet
        ? 0.545
        : trx
          ? 0.31
          : toeHeight + 0.045 * Math.max(0, 2 * tuck - 1) ** 2;
      const legZ =
        id === 206
          ? -0.61
          : -sqrt(Math.max(0.02, 0.875 ** 2 - (y - legY) ** 2)) + 0.62 * tuck;
      let target = [0.141, legY, legZ];
      if (trx) {
        // The feet trace an arc around the bar. Calibrate the strap length
        // at rest, including the different hip height for the push-up.
        const restY = id === 498 ? 0.518 : is(495, 496) ? 0.25 : 0.28;
        const restZ = 0.97 - sqrt(0.875 ** 2 - (restY - legY) ** 2);
        const length2 =
          id === 497 ? 1.412 ** 2 : (1.72 - legY) ** 2 + restZ ** 2;
        // In a body saw both feet travel with the pelvis.
        const forward = id === 497 ? 0.066 + 0.658 * tuck : 0.97 + legZ + z;
        target = [0.141, 1.72 - sqrt(length2 - forward ** 2), -0.97 + forward];
      }
      stance(target, [id === 232 ? 0.05 - 0.94 * tuck : 0.05, -1, 1.35]);
      foot = 1.1;
      if (bear) {
        const stride = id === 211 ? 0 : id === 477 ? 0.18 : 0.15;
        const swing = id === 211 ? 0 : sign * cos(phase);
        const lift = (x) => 0.062 * Math.max(0, x) ** 2;
        stance(
          [
            id === 477 ? 0.122 : 0.145,
            toeHeight + lift(swing),
            (id === 477 ? -0.404 : -0.429) + stride * alt,
          ],
          [0.05, -1, id === 477 ? 0.56 : 0.34],
        );
        // Opposite hand and foot advance as a pair.
        grip([0.22, 0.05 + lift(-swing), 0.51 - stride * alt], [0.28, 0.1, -1]);
      } else if (k === "rollout" && id !== 206) {
        knee = [hip[0], 0.053, -0.094];
        ankle = link(knee, [0, 0.087, -1], 0.435);
        foot = 2.38;
      }
      if (id === 201 && sign > 0) {
        const start = -Math.acos((hip[1] - toeHeight) / (0.447 + 0.435));
        const lift = start + (-1.99 - start) * u;
        leg(lift, lift);
      }
      if (id === 496) {
        elbow = [
          shoulder[0],
          0.25 + 0.526 * sin(0.21) - 0.315,
          0.526 * cos(0.21),
        ];
        hand = link(elbow, [0, 0, 1], 0.35);
      } else if (id === 497) {
        elbow = link(shoulder, [0, -1, 0], 0.315);
        hand = link(elbow, [-0.315, 0.026, 1], 0.35);
      } else if (low) {
        elbow = link(
          shoulder,
          [
            id === 203
              ? -0.15
              : is(208, 384)
                ? (id === 384 ? -0.27 : 0.32) * s * sign
                : 0,
            -1,
            -z * 3 + (is(208, 384) ? 0.34 * cos(phase) : 0),
          ],
          0.315,
        );
        hand = link(elbow, [0, 0, 1], 0.35);
      } else if (k === "rollout") {
        // Solve forward reach from the axle (or ball surface), keeping the
        // arm length consistent as the shoulder travels towards the floor.
        const wheel = is(205, 206);
        const x = wheel ? 0.213 : 0.156;
        const height = wheel ? 0.103 : 0.47;
        const length = wheel ? 0.66 : 0.55 + 0.108 * u;
        const forward = sqrt(
          length ** 2 - (shoulder[1] - height) ** 2 - (shoulder[0] - x) ** 2,
        );
        grip(
          [x, height, shoulder[2] + forward],
          wheel ? [0.28, 0.1, -1] : [0.74, 0.72, -0.39],
        );
      } else if (!bear)
        grip(
          [0.213, is(374, 375, 612) ? 0.245 : 0.044, 0.506],
          [0.28, 0.1, -1],
        );
      if (sign > 0 && id === 200)
        grip([0.21 - 0.39 * u, 0.05 + 0.53 * u, 0.51]);
      if (sign > 0 && id === 202) grip([0.22, 0.05 + 0.63 * u, 0.5 + 0.67 * u]);
      if (id === 345) grip([0.222, 0.11 + 0.39 * v, 0.49 - 0.19 * v]);
    } else if (k === "sideplank") {
      const lean =
        sign < 0 && id === 215
          ? 0.43 * u - 0.39
          : sign > 0 && is(213, 215, 216, 475)
            ? -0.35
            : -0.39;
      knee = link(hip, [-sign, lean, 0], 0.447);
      ankle = link(knee, id === 214 ? [0, 0.04, -1] : [-sign, lean, 0], 0.435);
      if (is(217, 218)) {
        knee = link(hip, [-sign, sign > 0 ? -0.31 : -0.08, 0], 0.447);
        ankle = link(
          knee,
          id === 217 ? [0, 0.03, -1] : [-sign, sign > 0 ? -0.31 : -0.08, 0],
          0.435,
        );
      }
      // Roll with the torso so the outside edge, not the toe, bears weight.
      if (is(213, 215, 216, 475)) footRoll = sign * roll;
      else foot = 0.16;
      if (sign > 0) {
        elbow = link(shoulder, [0.26, -1, 0], 0.315);
        hand = link(elbow, [0, 0.01, 1], 0.35);
      } else if (id === 475) grip(local(0.139, 0.121, 0.139));
      else arm(PI - (id === 216 ? 1.66 * u : 0));
    } else if (prone || k === "back") {
      const extension = id === 700 ? 0 : 0.27 * u;
      leg(-H - extension, -H - extension);
      arm(H + (id === 700 ? 0 : 0.29 * u));
      // Extend the ankle as the prone leg comes to rest on the mat.
      foot =
        (is(471, 700) ? 2.022 : 2.04) -
        0.7 * Math.max(0, Math.min(1, (ankle[1] - 0.15) / 0.126));
      if (id === 243) {
        leg(-0.91, -0.91);
        foot = 2.093;
        grip(local(0.12, 0.472, 0.156));
      }
    } else if (k === "crab") {
      stance([0.26, 0.09, 0.51 + 0.12 * alt], [0, 1, 0]);
      grip([0.282, 0.05, -0.48 - 0.1 * alt]);
    } else if (sit || id === 88) {
      stance(
        [0.15, y > 0.45 ? 0.09 : 0.116, id === 226 ? 0.77 - 0.37 * u : 0.53],
        [0, 1, 0],
      );
      if (id === 226) grip([0.23, 0.053, -0.23]);
    } else if (kneel) {
      if (half && sign > 0) stance([0.14, 0.09, 0.45]);
      else {
        stance([0.15, 0.084, -0.408], [0, -1, 0.19]);
        foot = 2.406;
      }
    }
    if (k === "bend") grip(local(0.109, 0.648, 0.125));
    if (["pallof", "twist", "chop"].includes(k)) {
      const h =
        k === "chop"
          ? 0.44 + (is(94, 157, 242) ? -1 : 1) * 0.41 * cos(phase)
          : 0.412;
      grip(
        local(
          0.049,
          h,
          k === "pallof" ? 0.177 + 0.422 * (id === 153 ? 1 : u) : 0.44,
        ),
      );
      if (is(656, 657))
        grip([
          0.053 + (id === 656 ? 0.53 * sign * s : 0),
          1.19 + 0.32 * u,
          0.251 + 0.31 * u,
        ]);
      if (id === 180) grip(local(0.54, 0.55, -0.083));
    }
    if (k === "arc") {
      const a =
        id === 169
          ? 0.13 + 3.01 * hold(t, 0.35, 0.65)
          : 0.13 + (id === 533 ? 3.82 : 4.54) * u;
      arm(a, a, id === 164 ? 0.46 + 0.095 * u : 0.38);
      if (id === 182) arm(a + sign * 0.68 * s, a + sign * 0.68 * s, 0.52);
      if (id === 254) arm(phase, phase, 1.5 - 0.75 * u);
      if (id === 532 && sign > 0) arm(phase, phase, 0.29);
      if (id === 255) arm(1.4 * alt);
      if (id === 256) arm(H, H, 1.9 - 3 * u);
      if (is(347, 350))
        grip([
          0.05 + sign * 0.26 * s,
          id === 347 ? 1.71 : 1.1,
          0.234 * cos(phase),
        ]);
    }
    if (k === "reach") {
      arm(PI - 0.16, PI - 0.16, 0.24);
      if (is(191, 166, 530)) arm(id === 530 ? 1.47 : id === 166 ? 1.98 : 1.81);
      if (is(266, 348) && sign > 0) arm(0.04);
      if (is(562, 565, 566))
        arm(id === 566 ? -0.65 : H, H, id === 565 ? -0.94 : 1.4);
    }
    if (k === "wrist") {
      arm(0.34, H);
      wrist = is(567, 568)
        ? (id === 567 ? 1 : -1) * (0.54 + 0.35 * u)
        : is(671, 672)
          ? (id === 671 ? 1 : -1) * 0.78 * s
          : id === 536
            ? 0
            : 0.84 * s;
      turn = id === 536 ? 1.25 * s : 0;
    }
    if (id === 704) grip(local(0.077, 0.223, 0.145));
    if (id === 297) {
      stance([0.198, 0.09, 0]);
      grip(local(0.43, 0.56, -0.1));
    }

    if (is(571, 573, 574)) {
      grip([0.262, 0.045, z - 0.49], [0.32, 0.26, -1]);
      if (id === 574 || sign < 0)
        stance([0.182, 0.095, 0.621], [0.18, 1, 0.15]);
      else leg(id === 571 ? 1.69 : 1.62, 1.34);
    }
    if (is(576, 577)) {
      if (sign > 0) arm(id === 577 ? 4.65 : H);
      else grip([0.43, 0.068, -0.53], [0.24, 1, 0.04]);
    }
    if (is(578, 579)) {
      stance([0.167, 0.089, 0.486], [0.09, 1, 0.12]);
      grip(local(0.099, 0.713, 0.094), [1, 0.08, 0.14]);
    }
    if (id === 575 && sign > 0) {
      leg(-1.26, -1.48, 1.3);
      foot = 2.02;
    }
    if (id === 580 && sign > 0) {
      stance([0.19, 0.152, 0.066 * s]);
      foot = 0.079 * s;
    }
    if (is(581, 582) && sign > 0) arm(id === 581 ? 1.3 : 0.66, 1.57, 1.5);
    if (id === 152)
      grip(local(0.056, 0.413, 0.149 + 0.451 * hold(t, 0.43, 0.48)));
    if (id === 225) grip(local(0.103, 0.329, 0.37));
    if (is(612, 614)) grip([0.187, 0.216, 0.48], [0.28, 0.1, -1]);
    if (id === 348 && sign < 0) arm(PI - 0.024);
    if (id === 395 && sign > 0)
      grip([0.144, 0.745, -0.232], [0.85, 0.15, -0.23]);
    if (id === 670) {
      arm(0.86, H);
      wrist = 0.62 * alt;
    }
    return {
      hip,
      knee,
      ankle,
      shoulder,
      elbow,
      hand,
      foot,
      footRoll,
      turn,
      wrist,
      ...(openBook ? { footYaw: sign * H } : {}),
    };
  }
  const main = side(1),
    other = side(-1),
    a = main.hand,
    b = [-other.hand[0], ...other.hand.slice(1)],
    mid = add(a, add(b, a, -1), 0.5);
  if (is(373, 395)) ball([0, 0.639, -0.14], id === 395 ? 0.213 : 0.122);
  if (is(225, 371, 347, 350, 380, 372)) ball(mid, id === 395 ? 0.247 : 0.108);
  if (is(168, 169, 180, 181, 182, 259, 533, 670, 297, 164))
    rod(add(a, add(a, b, -1), 0.31), add(b, add(b, a, -1), 0.31));
  if (is(656, 657)) rod(mid, [0, 0.021, 1.51], 0.027);
  else if (k === "pallof" || k === "chop" || is(90, 237))
    rod(
      mid,
      [
        is(152, 153, 156, 157) ? -1.18 : is(90, 237) ? 0 : 1.04,
        k === "chop"
          ? is(94, 157, 242)
            ? 0.08
            : 1.9
          : k === "bend"
            ? 2
            : 1.38,
        0,
      ],
      0.009,
      0x44aab9,
    );
  if (trx) {
    rod([-0.5, 1.72, -0.97], [0.5, 1.72, -0.97], 0.028, 0x526279);
    for (const sign of [-1, 1]) {
      const a = sign === 1 ? main.ankle : other.ankle;
      rod(
        [sign * 0.18, 1.72, -0.97],
        [sign * a[0], a[1], a[2]],
        0.015,
        0xf2ac37,
      );
      const x = sign * 0.48;
      rod([x, 0.03, -0.97], [x, 1.72, -0.97], 0.032, 0x354357);
      rod([x, 0.03, -1.21], [x, 0.03, -0.49], 0.03, 0x354357);
    }
  }
  const pad = (at, size, pitch = 0) =>
    props.push({ type: "box", at, size, pitch, color: 0x36485e });
  if (is(581, 582)) pad([0, 1, id === 581 ? 0.245 : -0.225], [0.84, 2, 0.036]);
  if (id === 670) {
    const end = add(mid, [0, -0.49 + 0.24 * u, 0]);
    rod(mid, end, 0.005);
    ball(end, 0.073);
  }
  if (is(217, 218))
    pad(
      [id === 217 ? -0.43 : -0.878, id === 217 ? 0.268 : 0.245, 0],
      [0.234, id === 217 ? 0.536 : 0.49, 0.42],
    );
  if (id === 236) pad([0, 0.243, -0.198], [0.36, 0.078, 1.38], -0.32);
  if (id === 243) pad([0, 0.273, 0], [0.37, 0.546, 0.43]);
  if (is(547, 707, 545, 702))
    pad([0, 0.564, is(547, 707) ? 0.199 : 0.575], [0.68, 1.128, 0.039]);
  if (is(88, 89)) pad([0, 0.183, 0], [0.41, 0.366, 0.41]);
  if (id === 158) rod(a, b, 0.01, 0xf08f39);
  if (id === 159)
    rod(main.ankle, [-other.ankle[0], ...other.ankle.slice(1)], 0.01, 0xf08f39);
  if (is(143, 144))
    rod(main.knee, [-other.knee[0], ...other.knee.slice(1)], 0.016, 0xf08f39);
  if (id === 160) rod(a, [-0.24, 0.038, 0.56], 0.011, 0xef864b);
  if (is(167, 554)) rod(main.ankle, a, 0.012, 0xdf803f);
  if (id === 166) rod(mid, [0, 1.91, 1.55], 0.015);
  if (id === 191 || id === 530) pad([0, 0.48, a[2]], [0.89, 0.12, 0.34]);
  if (is(348, 349)) {
    const h = id === 349 ? a : b;
    const bell = add(h, [id === 349 ? 0.076 : -0.076, -0.104, 0]);
    const sign = id === 349 ? 1 : -1;
    const center = add(bell, [0.031 * sign, -0.018, 0]);
    props.push({ type: "ball", at: center, r: 0.083, color: 0x435567 });
    rod(add(h, [0, 0, -0.068]), add(h, [0, 0, 0.068]), 0.014, 0x8993a3);
    for (const dir of [-1, 1]) {
      const corner = add(h, [0.03 * sign, -0.019, dir * 0.077]);
      rod(add(h, [0, 0, dir * 0.064]), corner, 0.014, 0x8993a3);
      rod(corner, add(center, [0, 0.021, dir * 0.044]), 0.014, 0x8993a3);
    }
    rod(
      add(center, [0, -0.063, 0]),
      add(center, [0, -0.074, 0]),
      0.049,
      0xee7029,
    );
  }
  if (openBook)
    pad([0, cushionHeight / 2, -0.727], [0.325, cushionHeight, 0.24]);
  if (is(612, 614)) pad([0, 0.053, 0.509], [0.48, 0.105, 0.48]);
  if (is(671, 672))
    for (const point of [a, b])
      rod(add(point, [-0.1, 0, 0]), add(point, [0.1, 0, 0]), 0.028);
  if (is(374, 375, 612, 614)) ball([0, 0.126, 0.51], 0.126);
  if (onBall || onFeet || is(207, 383))
    ball([0, 0.24, onFeet ? main.ankle[2] : a[2]], 0.24);
  if (is(205, 206)) {
    rod(a, b);
    rod([-0.039, 0.103, a[2]], [0.039, 0.103, a[2]], 0.105, 0x333e54);
  }
  return {
    ...main,
    ...(openBook
      ? { sideRest: { pelvisYaw, pelvisHeight, cushionHeight } }
      : {}),
    other,
    root: [0, y, z],
    pitch,
    roll,
    yaw,
    focus,
    props,
    neck,
    headTilt,
    headTurn,
    breath: k === "breath" ? 0.046 * u : 0.015 * u,
  };
}
