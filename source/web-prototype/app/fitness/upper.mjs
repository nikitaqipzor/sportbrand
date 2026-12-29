import { fitSwivels } from "./swivel.mjs";
// Right side in metres. Left side repeats in mirrored local space unless overridden.
const { PI, sin, cos, sqrt, hypot, min, max } = Math;
const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k);
const unit = (a) => a.map((x) => x / hypot(...a));
const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
const step = (a, dir, d) => add(a, unit(dir), d);
const sagittal = (a, x = 0) => [x, -cos(a), sin(a)];
const outward = (a) => [sin(a), -cos(a), 0.08];
const blend = (a, b, t) => a + (b - a) * t;
const ease = (x) => (1 - cos(PI * min(1, max(0, x)))) / 2;
const fore = 0.35,
  arm = 0.315,
  shin = 0.435,
  thigh = 0.44;
const metal = 0x607087,
  pad = 0x273448,
  band = 0xe87737,
  cable = 0x97aabd;
// Shift an unreachable target onto the reach sphere before solving the triangle.
function joint(start, target, pole, a, b) {
  const d = add(target, start, -1),
    axis = unit(d);
  const l = max(Math.abs(a - b) + 0.0002, min(a + b - 0.0002, hypot(...d)));
  const bend = unit(add(pole, axis, -dot(pole, axis)));
  const along = (l * l + a * a - b * b) / (2 * l);
  return [
    step(add(start, axis, along), bend, sqrt(max(0, a * a - along * along))),
    add(start, axis, l),
  ];
}
export function upper(id, t, pattern) {
  if (t === 1) t = 0;
  const is = (...ids) => ids.includes(id);
  const u = ease(1 - Math.abs(2 * t - 1)),
    phase = 2 * PI * t;
  // Separate concentric and eccentric timing, including optional isometric holds.
  const stroke = (pull, hold = 0) =>
    ease(t / pull) - ease((t - pull - hold) / (1 - pull - hold));
  const props = [],
    swivels = [];
  function rod(a, b, r = 0.018, color = metal) {
    props.push({ type: "rod", a, b, r, color });
  }
  function box(at, size, pitch = 0, color = pad) {
    props.push({ type: "box", at, size, pitch, color });
  }
  function ball(at, r, color = pad) {
    props.push({ type: "ball", at, r, color });
  }
  const mirror = (a) => [-a[0], a[1], a[2]];
  function cross(at, w, r = 0.018, color = metal) {
    rod([-w, ...at.slice(1)], [w, ...at.slice(1)], r, color);
  }
  function pair(a, b, r, c) {
    rod(a, b, r, c);
    rod(mirror(a), mirror(b), r, c);
  }
  function seat(z = 0, h = 0.43) {
    // Pad thickness measured to the seated surface of the skinned hips.
    // Keep the attachment point on the post fixed.
    const lift = is(13, 397, 440) ? 0.0085 : is(19, 20, 21) ? 0.024 : 0.0215;
    box([0, h - 0.035 + lift / 2, z], [0.39, 0.07 + lift, 0.35]);
    box([0, h / 2, z], [0.085, h - 0.07, 0.085], 0, metal);
    box([0, 0.026, z], [0.55, 0.052, 0.43]);
  }
  let root,
    pitch = 0,
    yaw = 0,
    shoulder,
    hip,
    knee,
    ankle,
    hand,
    elbow,
    other,
    turn = 0,
    wrist = 0,
    foot = 0,
    bar = false,
    db = false,
    bench = false,
    focus = "back";
  const local = (x, y, z) => [
    x,
    root[1] + y * cos(pitch) - z * sin(pitch),
    root[2] + y * sin(pitch) + z * cos(pitch),
  ];
  function torso(y, z = 0, a = 0) {
    root = [0, y, z];
    pitch = a;
    shoulder = local(0.203, 0.526, 0);
    hip = local(0.102, 0, 0);
  }
  function stand(a = 0, bend = 0.065) {
    ankle = [0.158, 0.09, 0];
    knee = step(ankle, [0, cos(bend), sin(bend)], shin);
    const h = step(
      knee,
      [0, cos(bend * 1.45), -sin(bend * 1.45)],
      sqrt(thigh ** 2 - (knee[0] - 0.102) ** 2),
    );
    torso(h[1], h[2], a);
  }
  function sit(a = 0, z = 0, h = 0.53, back = false) {
    torso(h, z, a);
    knee = step(hip, [0.177, -0.018, 1], thigh);
    ankle = step(knee, [0, -1, 0.125], shin);
    seat(z, h - 0.105);
    if (back)
      box(local(0, 0.325, id === 26 ? -0.1673 : -0.16), [0.32, 0.62, 0.075], a);
  }
  function reach(target, pole = [0.3, -1, -0.45]) {
    [elbow, hand] = joint(shoulder, target, pole, arm, fore);
  }
  function swing(d, e = d) {
    elbow = step(shoulder, d, arm);
    hand = step(elbow, e, fore);
  }
  function rest() {
    const oe = step(shoulder, [0.15, -1, 0.03], arm);
    other = {
      hip,
      knee,
      ankle,
      shoulder,
      elbow: oe,
      hand: step(oe, [0.06, -1, 0.22], fore),
      turn: 0,
      foot,
    };
  }
  function grip(a, b, r = 0.014, c = metal) {
    if (other) rod(a, b, r, c);
    else pair(a, b, r, c);
  }
  function swivel(s, pole, anchor, color) {
    // Route an attachment that points back along the arm past the cuff.
    const cuff = is(100, 103, 104, 113, 114, 483, 487) ? 1 : 0;
    swivels.push({
      s,
      i: props.length,
      pole,
      anchor,
      cuff,
      bandEnd: id === 96,
    });
    rod(hand, hand, 0.019, pad);
    if (!anchor) return;
    rod(hand, anchor, 0.008, color);
    for (let i = 0; i < 4; i++) rod(hand, hand, 0.006, pad);
  }
  function wire(anchor, color = cable) {
    const pole =
      pattern === "lateral" || id === 48
        ? [0, 0, 1]
        : ["rotation", "row", "reverse", "chest", "fly"].includes(pattern) &&
            !is(100, 480)
          ? [0, 1, 0]
          : [1, 0, 0];
    swivel(1, pole, anchor, color);
    if (!other) swivel(-1, pole, mirror(anchor), color);
  }
  function kettlebell() {
    const base = add(hand, [0, -0.143, -0.037]);
    ball(base, 0.099);
    for (const s of [-1, 1])
      rod(add(hand, [0.07 * s, 0, 0]), add(base, [0.066 * s, 0.032, 0]), 0.015);
    crossAtHand();
  }
  function crossAtHand() {
    rod(add(hand, [-0.078, 0, 0]), add(hand, [0.078, 0, 0]), 0.014);
  }
  function suspension(a) {
    wire([id === 483 ? 0.53 : 0.29, 2.31, 1.0 * a], band);
  }
  function lean(a) {
    ankle = [0.14, 0.09, 0];
    knee = step(ankle, [0, cos(a), sin(a)], shin);
    const h = step(
      knee,
      [0, cos(a), sin(a)],
      sqrt(thigh ** 2 - (knee[0] - 0.102) ** 2),
    );
    torso(h[1], h[2], a);
  }
  stand();
  switch (pattern) {
    case "chest": {
      focus = "chest";
      const trx = is(483, 484),
        machine = id < 10;
      if (machine) sit(id === 3 ? -0.36 : -0.09, 0, 0.53, true);
      if (id === 483) lean(0.85 - 0.33 * u);
      if (id === 484) {
        // Suspension push-up with both ankles in the straps.
        const slope = Math.asin((0.684 - 0.453 * u - 0.378) / 1.386);
        ankle = [0.13, 0.378, 0];
        knee = step(ankle, [0, sin(slope), cos(slope)], shin);
        const base = step(
          knee,
          [0, sin(slope), cos(slope)],
          sqrt(thigh ** 2 - (0.13 - 0.102) ** 2),
        );
        torso(base[1], base[2], PI / 2 - slope);
        reach([0.306, 0.047, 1.317], [0.645, 0.04, -1]);
        foot = 1.367;
        pair(ankle, [0.13, 2.01, 0], 0.016, band);
        pair(
          add(ankle, [0, -0.047, -0.042]),
          add(ankle, [0, -0.047, 0.049]),
          0.042,
          pad,
        );
        break;
      }
      // Hammer arms converge through the press; the punch moves the shoulder girdle.
      const hammer = is(4, 5),
        punch = id === 102;
      if (punch) shoulder = add(shoulder, [0, 0, 0.068 * u]);
      const d = punch ? 0.635 + 0.068 * u : 0.176 + 0.46 * u;
      const w =
        id === 2
          ? 0.22
          : hammer
            ? 0.362 - 0.185 * u
            : id === 7
              ? 0.32 - 0.096 * u
              : id === 104
                ? 0.31 - 0.157 * u
                : trx
                  ? 0.29 + 0.06 * (1 - u)
                  : 0.292;
      reach(local(w, punch ? 0.526 : 0.452, d), [
        id === 2 ? 0.29 : 1,
        -0.74,
        -0.32,
      ]);
      if (id === 2) turn = PI / 2;
      if (is(5, 104)) rest();
      if (machine) {
        const pivot = [0.475, 1.61, 0.112],
          end = [0.475, hand[1], hand[2]];
        grip(pivot, end, 0.026);
        grip(end, id === 2 ? hand : add(hand, [-0.055, 0, 0]), 0.018);
        pair(pivot, [0.475, 0.034, -0.21], 0.035);
        cross(pivot, 0.48, 0.031);
        if (id === 2)
          grip(add(hand, [0, -0.09, 0]), add(hand, [0, 0.09, 0]), 0.02, pad);
      } else if (trx) suspension(1);
      else wire([is(102, 103, 104) ? 0.836 : 0.321, 1.36, -0.6], band);
      break;
    }
    case "fly":
    case "bench":
    case "skull":
    case "pullover": {
      const skull = pattern === "skull",
        fly = pattern === "fly",
        pullover = pattern === "pullover";
      focus = skull ? "triceps" : pullover ? "back" : "chest";
      const floor = is(346, 399, 442),
        incline = is(13, 397, 440),
        lying = skull || is(400, 401) || pattern === "bench";
      if (lying) {
        const flat = !incline && !floor && id !== 393;
        const h = floor ? 0.131 : id === 393 ? 0.757 : flat ? 0.515 : 0.53;
        torso(h, 0, incline ? -1.05 : -PI / 2 + (flat ? 0.042 : 0));
        knee = step(
          hip,
          [0.3, id === 393 ? -0.58 : floor ? 0.02 : flat ? 0.012 : -0.024, 1],
          thigh,
        );
        ankle = step(knee, [0.06, floor ? -0.12 : -1, floor ? 1 : 0.15], shin);
        bench = flat;
        if (incline) {
          seat(0.104);
          box(local(0, 0.47, -0.14), [0.33, 1, 0.07], pitch);
        }
        if (id === 393) ball([0, 0.315, -0.394], 0.315, metal);
      } else if (is(6, 26)) sit(-0.035, 0, 0.53, true);
      else stand(0.115);
      if (skull) {
        const behind = id === 448 ? 0.192 : 0.317;
        const bend = behind + 0.11 + 1.392 * (1 - u);
        swing([0.08, cos(behind), -sin(behind)], [0, cos(bend), -sin(bend)]);
        if (id === 416) {
          turn = PI / 2;
          wrist = -bend;
        }
        db = id === 416;
        bar = !db;
      } else if (fly) {
        const a =
            id === 400
              ? 1.201 * (1 - u) + 0.028
              : id === 105
                ? 1.047 * (1 - u) - 0.071
                : 1.27 * (1 - u) - 0.083,
          dy = is(8) ? -0.68 * u : id === 9 ? -0.65 + 1.09 * u : 0;
        const d = (b) => add(local(sin(b), dy, cos(b)), root, -1);
        swing(d(a), d(a - 0.287));
        if (id === 11) rest();
        if (id === 400) {
          db = true;
          turn = PI / 2;
        } else if (id === 6) {
          pair(hand, [0.41, 1.72, 0], 0.023);
          pair([0.41, 1.72, 0], [0.41, 0, -0.244], 0.03);
        } else
          wire(
            [1.03, id === 8 ? 2.05 : id === 9 ? 0.09 : 1.39, -0.29],
            id === 105 ? band : cable,
          );
      } else if (pullover) {
        const a =
          id === 401
            ? -0.113 + 1.68 * u
            : id === 161
              ? 2.37 - 1.98 * stroke(0.32, 0.25)
              : id === 111
                ? 2.56 - 2.29 * u
                : 2.64 - 2.39 * u;
        if (id === 401) {
          reach(
            add(shoulder, [-0.157, 0.627 * cos(a), -0.627 * sin(a)]),
            [1, -0.3, -0.15],
          );
          const top = [0, hand[1], hand[2]];
          rod(top, add(top, [0, -0.254, 0]), 0.024);
          for (const y of [0, -0.25])
            rod(
              add(top, [0, y - 0.034, 0]),
              add(top, [0, y + 0.034, 0]),
              0.087,
              pad,
            );
        } else {
          if (id === 26) {
            // The levers pass outside the knees, with inward-facing handles.
            swing(sagittal(a, 0.24), sagittal(a + 0.194, 0.224));
            const end = add(hand, [0.089, 0, 0]);
            pair(end, [0.459, 1.062, 0], 0.028);
            pair(add(hand, [-0.065, 0, 0]), end, 0.019, pad);
          } else {
            swing(sagittal(a), sagittal(a + (is(111, 161) ? 0.081 : 0.194)));
            wire([0.22, 2.22, 1.035], is(111, 161) ? band : cable);
          }
        }
      } else {
        const w = is(393, 397) ? 0.36 : is(346, 399) ? 0.331 : 0.379;
        reach(
          add(shoulder, [
            w - 0.203,
            blend(
              0.633,
              floor ? 0.292 : id === 13 ? 0.114 : id === 440 ? 0.132 : 0.151,
              u,
            ),
            is(12, 13) ? 0.093 : blend(0.005, 0.153, u),
          ]),
          [0, -1, 0],
        );
        db = is(393, 397, 399);
        bar = is(12, 13, 440, 442);
        if (id === 346) {
          const oe = step(shoulder, [0.45, -0.175, 1], arm);
          other = {
            hip,
            knee,
            ankle,
            shoulder,
            elbow: oe,
            hand: step(oe, [0.13, -0.061, 1], fore),
            turn: 0,
            foot,
          };
          kettlebell();
        }
        if (is(12, 13)) pair([0.56, 0, hand[2]], [0.56, 1.69, hand[2]], 0.023);
      }
      break;
    }
    case "dip": {
      focus = is(14, 511) ? "chest" : "triceps";
      const d = id === 512 ? 0 : u;
      if (id === 55) {
        sit(-0.06, 0, 0.53, true);
        reach([0.319, 0.785 - 0.365 * u, 0.113], [0.13, -0.2, -1]);
        const end = add(hand, [0.091, 0, 0]);
        pair(end, [0.427, 0.68, -0.316], 0.025);
        pair(add(hand, [-0.07, 0, 0]), end, 0.019, pad);
      } else {
        torso(1.214 - 0.335 * d, 0, is(14, 511) ? 0.127 + 0.261 * d : 0.024);
        knee = step(hip, [0.091, -1, is(14, 54) ? 0.15 : -0.12], thigh);
        ankle = step(knee, [0, is(14, 54) ? 0.03 : -0.45, -1], shin);
        foot = 0.61;
        reach([0.322, 1.1, 0.035], [0.22, -0.37, -1]);
        pair([0.322, 1.1, -0.46], [0.322, 1.1, 0.53], 0.026);
        for (const z of [-0.46, 0.53])
          pair([0.322, 1.1, z], [0.322, 0, z], 0.032);
        if (is(14, 54))
          box(add([0, knee[1], knee[2]], [0, -0.088, 0]), [0.44, 0.068, 0.333]);
      }
      break;
    }
    case "lat": {
      if (id === 110) stand(-0.083);
      else sit(-0.132);
      const w = id === 15 ? 0.431 : id === 16 ? 0.148 : 0.21;
      reach(
        add(shoulder, [w - 0.203, 0.592 - 0.714 * u, 0.152 + 0.101 * u]),
        [0.55, -1, -0.49],
      );
      if (id === 18) rest();
      if (id === 16) turn = PI / 2;
      if (is(110, 18)) wire([0.257, 2.415, 0.563], id === 110 ? band : cable);
      else {
        if (id === 16) {
          pair(add(hand, [0, 0, -0.096]), add(hand, [0, 0, 0.096]), 0.017);
          for (const z of [-0.096, 0.096]) cross(add(hand, [0, 0, z]), w);
          cross(hand, w, 0.009);
        } else cross(hand, w + 0.082);
        rod([0, hand[1], hand[2]], [0, 2.106, 0.311], 0.008, cable);
        rod([0, 2.106, 0.311], [0, 0, 0.956], 0.045);
        box([0, 0.669, 0.251], [0.53, 0.118, 0.165]);
      }
      break;
    }
    case "row": {
      const erg = is(251, 542),
        trx = is(479, 480, 481, 482),
        face = is(29, 97),
        high = face || is(23, 112, 480);
      const progress =
        id === 251 ? stroke(0.385) : id === 542 ? stroke(0.34, 0.07) : u;
      // Legs initiate the rowing stroke, hands finish. The cool-down uses a shorter slide.
      const drive = erg ? ease(progress / 0.805) : u;
      if (erg || is(19, 20, 21, 107)) {
        const z = erg ? (id === 542 ? 0.291 : 0.375) * (1 - drive) : 0;
        torso(
          0.408,
          z,
          erg
            ? 0.298 - 0.53 * ease((progress - 0.28) / 0.585)
            : id === 107
              ? 0.034
              : 0.09 - 0.173 * u,
        );
        [knee, ankle] = joint(
          hip,
          [0.155, 0.168, 0.811],
          [0, 1, 0.03],
          thigh,
          shin,
        );
        if (id === 107) {
          torso(0.142, 0, 0.035);
          [knee, ankle] = joint(
            hip,
            [0.152, 0.112, 0.848],
            [0, 1, 0],
            thigh,
            shin,
          );
        } else if (erg) {
          // Only the seat travels. The rail and both feet stay in world space.
          box([0, 0.2775, z], [0.356, 0.099, 0.312]);
          box([0, 0.223, z], [0.15, 0.042, 0.21], 0, metal);
          box([0, 0.167, 0.258], [0.092, 0.074, 1.09], 0, metal);
          for (const end of [-0.253, 0.739]) {
            box([0, 0.092, end], [0.082, 0.136, 0.078], 0, metal);
            box([0, 0.021, end], [0.428, 0.042, 0.091]);
          }
        } else seat(z, 0.3);
        if (id !== 107) {
          // Plant the full sole on the top face, using the ankle as the
          // reference. The footboard stays fixed through slide and recovery.
          foot = erg ? -0.786 : -1.018;
          const board = [
            0,
            ankle[1] - 0.1068 * cos(foot) - 0.066 * sin(foot),
            ankle[2] - 0.1068 * sin(foot) + 0.066 * cos(foot),
          ];
          box(board, [0.472, 0.04, 0.309], foot);
          pair([0.158, 0.012, board[2]], [0.158, board[1], board[2]], 0.022);
        }
      } else if (is(22, 23, 24)) {
        sit(0.046);
        box([0, 0.918, 0.236], [0.26, 0.318, 0.065]);
      } else if (trx) lean(-0.936 + 0.476 * u);
      const w = face
        ? id === 97
          ? 0.157 + 0.217 * u
          : 0.105 + 0.206 * u
        : id === 107
          ? 0.24
          : id === 19
            ? 0.083
            : is(20, 480)
              ? 0.347
              : 0.226;
      const a = high ? 0.3 : is(24, 481) ? -0.498 : -0.234;
      function pull(progress) {
        // Finish just in front of the chest, including the upper lip of the V-grip.
        const d =
          0.634 - (id === 19 ? 0.423 : id === 20 ? 0.438 : 0.471) * progress;
        reach(
          local(
            w,
            0.526 + a * d + (face ? 0.109 * progress : -0.151 * progress),
            d,
          ),
          [high ? 1 : 0.28, high ? 0.02 : -0.82, -1],
        );
      }
      if (id === 633) {
        pull(1 - u);
        other = { hip, knee, ankle, shoulder, elbow, hand, turn, foot };
        rod(mirror(hand), [0, 0.108, 1.423], 0.012, band);
        box([0, 0.099, 1.423], [0.512, 0.153, 0.481]);
      }
      pull(erg ? ease((progress - 0.5) / 0.5) : u);
      if (is(21, 109, 482)) rest();
      if (id === 482) {
        // Thoracic rotation and a free-arm sweep toward the working strap.
        yaw = 0.619 * (1 - u);
        shoulder = local(0.203 * cos(yaw), 0.526, -0.203 * sin(yaw));
        pull(u);
        other.shoulder = local(0.203 * cos(yaw), 0.526, 0.203 * sin(yaw));
        const a = PI * (1 - u) * 0.71;
        other.elbow = step(other.shoulder, [sin(a) - 0.48, -0.24, cos(a)], arm);
        other.hand = step(other.elbow, [sin(a) - 0.67, -0.14, cos(a)], fore);
      }
      if (erg || is(19, 20, 21)) {
        // A single central cable leaves clearance for the athlete's knees.
        // Keep the machine end stationary instead of following the shoulder.
        const anchor = [0, erg ? 0.583 : 0.701, 1.324];
        const eye = [0, hand[1], hand[2] + (erg || id === 20 ? 0 : 0.124)];
        if (erg || id === 20) cross(hand, w + 0.055, 0.016);
        else {
          const top = add(hand, [0, 0.084, 0]);
          const bottom = add(hand, [0, -0.084, 0]);
          grip(top, bottom, 0.017, pad);
          grip(top, eye, 0.011);
          grip(bottom, eye, 0.011);
        }
        rod(eye, anchor, 0.006, cable);
        ball(eye, 0.022, metal);
        box(
          [0, anchor[1] / 2, anchor[2] + 0.044],
          [0.109, anchor[1], 0.088],
          0,
          metal,
        );
        box([0, 0.025, anchor[2]], [0.524, 0.05, 0.16]);
        ball(anchor, 0.053, pad);
      } else if (trx) suspension(1);
      else if (id === 107) wire(add(ankle, [0.071, 0, 0]), band);
      else if (is(22, 23, 24))
        pair(hand, [0.461, high ? 1.736 : 0.232, 0.737], 0.028);
      else if (id === 633) rod(hand, [0, 0.108, 1.423], 0.012, band);
      else
        wire(
          [
            face ? 0 : w,
            face ? 1.59 : high ? 1.836 : shoulder[1] - 0.235,
            1.324,
          ],
          is(97, 107, 108, 109, 112) ? band : cable,
        );
      break;
    }
    case "bentrow": {
      const support = is(25, 403);
      stand(
        id === 446 ? 1.517 : support ? 1.014 : 1.047,
        id === 446 ? 0.371 : 0.223,
      );
      if (id === 446) {
        knee = step(ankle, [0, cos(0.222), sin(0.222)], shin);
        const h = step(
          knee,
          [0, cos(0.71), -sin(0.71)],
          sqrt(thigh ** 2 - (knee[0] - 0.102) ** 2),
        );
        torso(h[1], h[2], 1.517);
      }
      if (id === 25) {
        // Keep the chest pad and stand above the full arc of the load.
        box(local(0, 0.426, 0.215), [0.232, 0.235, 0.054], pitch);
        rod(local(0, 0.491, 0.236), [0, 0.982, 0.863], 0.031);
        box([0, 0.492, 0.834], [0.072, 0.984, 0.072], 0, metal);
        box([0, 0.024, 0.834], [0.682, 0.048, 0.126]);
      } else if (support)
        box(local(0, 0.315, 0.16), [0.253, 0.562, 0.07], pitch);
      const a = 0.039 + 0.979 * (id === 25 ? stroke(0.372, 0.183) : u);
      swing(sagittal(-a, is(403, 404) ? 0.405 : 0.215), sagittal(0.09));
      if (is(445, 446)) {
        // Start Pendlay repetitions on the floor and finish near the lower ribs.
        const floor = id === 446,
          drive = floor ? stroke(0.297, 0.132) : u;
        const h = floor ? 0.222 : shoulder[1] - 0.645;
        const end = local(0.309, 0.313, 0.143);
        reach(
          [
            0.309,
            blend(h, end[1], drive),
            blend(floor ? 0.227 : shoulder[2] - 0.018, end[2], drive),
          ],
          [0.37, 0.1, -1],
        );
      }
      if (is(344, 402, 655)) rest();
      if (id === 402) {
        box([-0.262, 0.581, 0.204], [0.264, 0.08, 1.112]);
        const [e, h] = joint(
          shoulder,
          [0.268, 0.663, 0.521],
          [0, -1, -1],
          arm,
          fore,
        );
        other.elbow = e;
        other.hand = h;
      }
      if (id === 344) kettlebell();
      if (is(25, 654, 655)) {
        // Track the sleeve around its floor pivot instead of telescoping the bar.
        const side = id === 655;
        const x = side ? 0.37 : id === 25 ? 0.18 : 0.102;
        const pivot = [side ? x : 0, 0.069, -1.145];
        const height =
          shoulder[1] -
          (side ? 0.577 : 0.621) +
          (side ? 0.32 : id === 25 ? 0.288 : 0.3) *
            (id === 25 ? stroke(0.372, 0.183) : u);
        const length = side ? 1.645 : 1.598;
        const z = pivot[2] + sqrt(length ** 2 - (height - pivot[1]) ** 2);
        reach([x, height, z], [side ? 0.687 : 0.211, -0.524, -1]);
        const handle = [pivot[0], hand[1], hand[2]];
        const radial = unit(add(handle, pivot, -1));
        // A rigid raised cross-grip rotates with the lever. This leaves the
        // plate clear of the ribcage and, on the supported row, of the pad.
        const riser = side ? 0 : id === 25 ? 0.251 : 0.135;
        const end = add(handle, [0, -radial[2], radial[1]], riser);
        const axis = add(end, pivot, -1);
        const front = step(end, axis, 0.122);
        if (side) {
          const start = step(end, axis, -0.068);
          rod(pivot, start, 0.029);
          rod(start, front, 0.022);
        } else {
          rod(pivot, end, 0.029);
          rod(end, handle, 0.02);
          cross(hand, x + 0.055);
          rod(end, front, 0.022);
        }
        rod(front, step(front, axis, 0.071), side ? 0.16 : 0.122, pad);
        props.at(-1).plate = true;
        box([pivot[0], 0.031, pivot[2]], [0.324, 0.062, 0.152]);
        ball(pivot, 0.047, metal);
      }
      db = is(403, 404);
      if (id === 402) {
        rod(add(hand, [0, 0, -0.138]), add(hand, [0, 0, 0.138]), 0.016);
        for (const s of [-1, 1])
          rod(
            add(hand, [0, 0, s * 0.069]),
            add(hand, [0, 0, s * 0.148]),
            0.091,
            pad,
          );
      }
      bar = is(445, 446);
      turn = bar ? 0 : PI / 2;
      break;
    }
    case "pullup":
    case "hangleg": {
      const legs = pattern === "hangleg",
        support = is(235, 513);
      focus = legs ? "core" : "back";
      let d =
        legs || is(499, 668, 669)
          ? 0
          : id === 500
            ? 0.061
            : is(296, 501)
              ? 0.118 * u
              : id === 507
                ? 1
                : id === 506
                  ? 1 - ease(t / 0.84) + ease((t - 0.84) / 0.16)
                  : u;
      const assisted = is(30, 31),
        scap = is(296, 500, 501),
        towel = id === 669;
      const w = towel
        ? 0.175
        : id === 668
          ? 0.29
          : id === 504
            ? 0.186
            : is(505, 31)
              ? 0.219
              : id === 502
                ? 0.291
                : 0.362;
      const y = support ? 1.023 : towel ? 2.214 : 2.346;
      if (assisted) d = stroke(0.414, 0.09);
      if (id === 502) d = stroke(0.38, 0.066);
      const depth = id === 504 ? 0.081 : 0.118;
      const base = y - 0.526 - sqrt(0.662 ** 2 - (w - 0.203) ** 2 - depth ** 2);
      const shrug =
        id === 500
          ? 0.033
          : id === 296
            ? 0.032 * u
            : id === 501
              ? 0.051 * stroke(0.36, 0.155)
              : 0;
      if (scap) d = 0;
      torso(support ? 1.156 : base + 0.51 * d + shrug, -depth, -0.088 * d);
      if (scap) shoulder[1] -= shrug;
      if (id === 510) torso(base + 0.124 * u, -0.118 - 0.019 * u, -0.117 * u);
      if (is(233, 508, 509)) torso(base + 0.042 * u, -depth, -0.078 * u);
      const leg =
        id === 513
          ? PI / 2
          : legs
            ? (id === 510
                ? 2.985
                : id === 508
                  ? 1.91
                  : id === 509
                    ? 1.53
                    : 1.69) * u
            : assisted
              ? 0.193
              : id === 502
                ? -0.044
                : 0.061;
      knee = step(hip, sagittal(leg, 0.054), thigh);
      ankle = step(
        knee,
        sagittal(
          assisted
            ? -1.303
            : id === 508
              ? 0.31 * u
              : is(233, 235)
                ? 0.217 * u
                : leg,
        ),
        shin,
      );
      foot = legs ? 1.09 - (id === 510 ? 2.54 * u : 0) : 0.427;
      if (support) {
        swing([0.31, -1, 0], id === 235 ? [0, 0, 1] : [0.084, -1, 0]);
        const h = id === 235 ? elbow : hand;
        pair([h[0], h[1] - 0.044, -0.285], [h[0], h[1] - 0.044, 0.426], 0.035);
        pair([h[0], h[1] - 0.044, -0.285], [h[0], 0, -0.285], 0.034);
      } else {
        reach([w, y, 0], [id === 504 ? 0.1 : 0.72, -1, 0.562]);
        cross([0, 2.346, 0], 0.646, 0.022);
        // Rear uprights keep the hanging athlete and the bar visible.
        pair([0.624, 2.346, 0], [0.624, 2.346, -0.39], 0.029, 0x526279);
        pair([0.624, 0.034, -0.39], [0.624, 2.346, -0.39], 0.036, 0x354357);
        pair([0.624, 0.034, -0.6], [0.624, 0.034, 0.46], 0.034, 0x354357);
        if (is(505, 31, 669))
          pair(
            [w, 2.346, -0.105],
            [w, y, 0.099],
            0.025,
            id === 669 ? band : metal,
          );
        if (is(30, 31)) box([0, knee[1] - 0.09, knee[2]], [0.44, 0.072, 0.29]);
        if (id === 502) pair([0.063, y, 0], ankle, 0.009, band);
      }
      break;
    }
    case "press": {
      focus = "shoulder";
      const kb = is(338, 339, 340, 341),
        land = is(646, 647, 648),
        slide = is(101, 260, 531),
        machine = is(32, 33, 34);
      const drive = is(340, 341, 444, 648),
        dip = drive ? 0.361 * ease(1 - Math.abs((2 * t) / 0.275 - 1)) : 0;
      const clean = id === 338 ? ease(u / 0.54) : 1;
      if (id === 338) stand(0.785 * (1 - clean), 0.065 + 0.342 * (1 - clean));
      const lift =
        id === 338
          ? ease((u - 0.54) / 0.46)
          : drive
            ? ease((t - 0.148) / 0.297) - ease((t - 0.556) / 0.444)
            : u;
      if (machine) sit(-0.044, 0, 0.53, true);
      if (drive) {
        // The second dip catches the bell in a jerk. A push press has one dip.
        const catchDip =
          id === 341 ? 0.354 * ease(1 - Math.abs((t - 0.461) / 0.139)) : 0;
        stand(0.051, dip + 0.065 + catchDip);
      }
      if (id === 188) {
        knee = step(ankle, [0, 0.834, 0.552], shin);
        const h = step(
          knee,
          [0, -0.137, -0.99],
          sqrt(thigh ** 2 - (knee[0] - 0.102) ** 2),
        );
        torso(h[1], h[2], 0.364);
      }
      if (id === 647) {
        torso(0.506);
        knee = step(hip, [0.085, 0, 1], thigh);
        ankle = step(knee, [0, -1, 0.29], shin);
        const k = step(hip, [0.067, -1, -0.21], thigh);
        other = {
          hip,
          knee: k,
          ankle: step(k, [0, 0.036, -1], shin),
          foot: 2.364,
        };
      }
      if (id === 394) {
        torso(0.738);
        knee = step(hip, [0.218, -0.554, 1], thigh);
        ankle = step(knee, [0, -1, 0.2], shin);
        ball([0, 0.321, 0], 0.321, metal);
      }
      if (slide) {
        const a =
          id === 531
            ? 0.102 + 1.134 * stroke(0.415, 0.103)
            : id === 101
              ? 0.334 + 0.91 * u
              : 0.25 + 1.055 * u;
        swing(
          [sin(0.978 + a), -cos(0.978 + a), -0.28],
          [id === 101 ? 0.221 : 0.054, 1, -0.073],
        );
        box([0, 1.14, -0.186], [1.72, 2.28, 0.076], 0, metal);
        if (id === 101) cross(hand, hand[0], 0.01, band);
      } else if (land) {
        const y = shoulder[1] + 0.091 + 0.29 * lift;
        const pivot = [0.238, 0.055, id === 647 ? 1.835 : 1.86];
        const length = id === 647 ? 1.96 : 2.28;
        const end = [
          0.238,
          y,
          pivot[2] - sqrt(length ** 2 - (y - pivot[1]) ** 2),
        ];
        reach(end, [0.64, -1, 0.11]);
        rod(pivot, hand, 0.029);
        const base = step(hand, add(pivot, hand, -1), 0.156);
        rod(base, step(base, add(pivot, hand, -1), 0.064), 0.173, pad);
      } else {
        const pvc = is(183, 184, 188);
        const w =
          id === 33
            ? 0.292
            : is(113, 114)
              ? 0.271 - 0.061 * lift
              : pvc && id !== 183
                ? 0.516
                : id === 406
                  ? 0.165 + 0.161 * u
                  : kb
                    ? 0.237
                    : 0.39 - 0.115 * lift;
        reach(
          [
            w,
            shoulder[1] -
              0.644 +
              0.739 * clean +
              (w > 0.45 ? 0.479 : 0.552) * lift,
            shoulder[2] +
              (pvc ? -0.128 : id === 406 ? 0.237 : 0.163) *
                Math.min(1, (1 - lift) * 2) -
              0.244 * (1 - clean) +
              0.213 * sin(PI * clean),
          ],
          [1, -1, 0.435],
        );
        if (machine && id !== 34) pair(hand, [0.47, 1.066, -0.285], 0.025);
        if (id === 34) rod(hand, [0.47, 1.066, -0.285], 0.025);
        if (kb) kettlebell();
        if (pvc) cross(hand, 0.782, 0.014, 0xece5da);
        db = is(394, 406);
        bar = id === 444;
        turn = id === 406 ? -PI * (1 - lift) : id === 33 ? PI / 2 : 0;
      }
      if (is(34, 114, 338, 339, 340, 341) || land) {
        const legs = other;
        rest();
        if (legs) Object.assign(other, legs);
      }
      if (is(113, 114)) wire(add(ankle, [0.064, -0.06, 0.148]), band);
      break;
    }
    case "reverse":
    case "lateral":
    case "front": {
      const fly = pattern === "reverse",
        front = pattern === "front",
        y = is(38, 117, 392, 487);
      focus = fly ? "back" : "shoulder";
      if (is(28, 35)) sit();
      if (id === 409) stand(1.221, 0.23);
      if (id === 392) {
        stand(1.342, 0.371);
        ball([0, 0.347, 0.299], 0.347, metal);
      }
      if (is(487, 488)) lean(-0.761 + 0.399 * u);
      const a =
        0.108 +
        u * (y ? (id === 117 ? 2.046 : 2.234) : id === 116 ? 1.356 : 1.42);
      if (fly && id !== 409) {
        const b = id === 258 ? 1.237 * u : id === 96 ? 1.24 * u : 1.46 * u;
        const foreAngle = id === 96 ? b - 0.155 : b + 0.157;
        swing(
          [sin(b), id === 96 ? 0.384 * u : 0, cos(b)],
          [sin(foreAngle), id === 96 ? 0.384 * u : 0, cos(foreAngle)],
        );
      } else if (front) {
        const clearance = is(37, 116) ? 0.176 : 0;
        swing(sagittal(a, clearance), sagittal(a + 0.135, clearance));
      } else if (id === 392) swing([0.536, -cos(u * 1.442), sin(u * 1.442)]);
      else swing(outward(a), outward(a + 0.117));
      if (id === 36) rest();
      if (id === 96) {
        other = {
          hip,
          knee,
          ankle,
          shoulder,
          foot,
          turn,
          elbow: [elbow[0], 2 * shoulder[1] - elbow[1], elbow[2]],
          hand: [hand[0], 2 * shoulder[1] - hand[1], hand[2]],
        };
        rod(hand, mirror(other.hand), 0.009, band);
        swivel(1, [0, 1, 0]);
        swivel(-1, [0, 1, 0]);
      }
      if (is(95, 258)) cross(hand, hand[0], 0.011, band);
      if (is(28, 35)) pair(hand, [0.411, 1.036, -0.245], 0.025);
      if (is(36, 37, 38, 115, 116, 117))
        wire([0.202, 0.05, 0.145], id > 100 ? band : cable);
      if (is(487, 488)) suspension(1);
      if (id === 409) {
        db = true;
        turn = PI / 2;
      }
      break;
    }
    case "rotation": {
      focus = "shoulder";
      const f = is(40, 99) ? 1 - u : u;
      const a = is(98, 99) ? -0.529 + 1.348 * f : -0.598 + 1.536 * f;
      if (id === 100) swing([1, 0, 0], [0, sin(1.479 * u), cos(1.479 * u)]);
      else swing([0.152, -1, 0], [sin(a), 0, cos(a)]);
      rest();
      wire(
        [is(40, 99) ? 1.115 : -0.686, elbow[1], 0.416],
        id > 40 ? band : cable,
      );
      break;
    }
    case "shrug": {
      focus = "trap";
      shoulder = add(shoulder, [
        0,
        id === 42
          ? 0.057 * stroke(0.36, 0.19)
          : id === 534
            ? 0.036 * u
            : 0.057 * u,
        id === 534 ? 0.064 * sin(phase) : id === 253 ? 0.047 * sin(phase) : 0,
      ]);
      swing(sagittal(0.18, 0.1), sagittal(id === 42 ? 0.294 : 0.285, 0.1));
      if (id === 41) pair(hand, [0.567, 0.34, 0.698], 0.036);
      if (id === 42) {
        bar = true;
        pair([0.56, 0, 0.15], [0.56, 1.291, 0.15], 0.021);
      }
      break;
    }
    case "curl":
    case "down":
    case "tricep":
    case "kickback": {
      const curl = pattern === "curl",
        down = pattern === "down",
        kick = pattern === "kickback",
        trx = is(485, 486);
      focus = curl ? "biceps" : "triceps";
      if (id === 43) {
        sit();
        box([0, 0.779, 0.227], [0.535, 0.068, 0.251], 0.705);
      }
      if (id === 413) sit(-0.441, 0, 0.53, true);
      if (id === 414) sit(0.49);
      if (kick) stand(1.139, 0.224);
      if (trx) lean((curl ? -1 : 1) * (0.936 - 0.343 * u));
      if (id === 48)
        swing([1, 0.124, 0], [cos(2.265 * u), sin(2.265 * u), 0.18]);
      else if (id === 486) swing(sagittal(1.085), sagittal(1.285 + 1.143 * u));
      else if (curl) {
        // Bands anchor under the feet. Cable grips pull slightly forward.
        const b =
          id === 43
            ? 0.8
            : id === 414
              ? 0.367
              : is(118, 119, 120)
                ? 0.034
                : id === 45
                  ? 0.142
                  : id === 46
                    ? 0.238
                    : 0.09;
        const reachOut = is(47, 118, 119, 120)
          ? 0.38
          : id === 414
            ? -0.173
            : id === 45
              ? -0.105
              : id === 46
                ? -0.159
                : 0.108;
        const start =
          id === 43
            ? 0.936
            : is(118, 119, 120)
              ? 0.133
              : id === 46
                ? 0.489
                : 0.295;
        const end =
          id === 43 ? 2.606 : id === 45 ? 2.338 : id === 119 ? 2.215 : 2.413;
        swing(
          sagittal(b, id === 413 ? 0.422 : reachOut),
          sagittal(blend(start, end, u), id === 46 ? -0.147 + 0.174 * u : 0),
        );
        if (id === 413) {
          // The dumbbell stays neutral until it clears the seated thigh.
          turn = (Math.min(1, (1 - u) * 2) * PI) / 2;
          wrist = -blend(start, end, u);
        }
      } else if (down) {
        const rope = id === 49,
          reverse = id === 51;
        swing(
          sagittal(
            id === 121 ? 0.052 : 0.144,
            is(52, 121) ? 0.37 : reverse ? -0.128 : 0,
          ),
          sagittal(
            (reverse ? 1.734 : 1.923) - (reverse ? 1.52 : 1.649) * u,
            rope ? -0.317 + 0.554 * u : 0,
          ),
        );
        if (rope) turn = PI / 2;
      } else if (kick) {
        swing(
          sagittal(-1.279, id === 123 ? 0.37 : id === 417 ? 0.309 : 0),
          sagittal(0.222 - 1.411 * u, id === 417 ? 0.089 : 0),
        );
      } else if (id === 485) swing(sagittal(1.62), sagittal(3.585 - 1.85 * u));
      else {
        const b = id === 564 ? 1.925 : 2.311 - 2.123 * u;
        swing(
          [id === 415 ? -0.263 : -0.149, 1, 0.054],
          [id === 415 ? -0.218 : -0.054, cos(b), -sin(b)],
        );
      }
      if (is(47, 52, 120, 122, 414, 564)) rest();
      if (id === 564) {
        const [e, h] = joint(
          shoulder,
          mirror(elbow),
          [0.13, 0.692, 0.388],
          arm,
          fore,
        );
        other.elbow = e;
        other.hand = h;
      }
      if (is(44, 45, 50, 51)) {
        if (id === 45) {
          const inner = [0.084, hand[1], hand[2] - 0.051],
            outer = [0.258, hand[1], hand[2] + 0.046];
          cross(inner, 0.084);
          pair(inner, hand);
          pair(hand, outer);
          pair(outer, add(outer, [0.078, 0, -0.033]));
        } else cross(hand, 0.341);
        rod(
          [0, hand[1], hand[2] - (id === 45 ? 0.051 : 0)],
          [0, down ? 2.146 : 0.054, 0.742],
          0.01,
          cable,
        );
      } else if (id === 43) {
        const end = add(hand, [0.093, 0, 0]);
        pair(end, [0.387, 0.793, 0.347], 0.021);
        pair(add(hand, [-0.068, 0, 0]), end, 0.019, pad);
      } else if (id === 48) wire([1.064, 1.974, 0]);
      else if (is(46, 49)) {
        const guide = [0, id === 46 ? 0.036 : 2.14, 0.767];
        const knot = step(
          [0, hand[1], hand[2]],
          add(guide, [0, hand[1], hand[2]], -1),
          0.24,
        );
        if (id === 46) {
          const shaft = unit([0, elbow[2] - hand[2], hand[1] - elbow[1]]);
          const tip = add(hand, shaft, 0.069);
          pair(add(hand, shaft, -0.069), tip, 0.017, pad);
          pair(tip, knot, 0.011, pad);
        } else pair(hand, knot, 0.014, pad);
        rod(knot, guide, 0.008, cable);
      } else if (is(47, 118, 119, 120, 123))
        wire(
          is(118, 119, 120)
            ? add(ankle, [0.067, -0.062, 0.132])
            : [id === 123 ? 0.338 : 0.184, 0.036, id === 123 ? 0.82 : 0.292],
          id > 100 ? band : cable,
        );
      else if (is(52, 121))
        wire([0.157, 2.14, 0.767], id === 121 ? band : cable);
      else if (is(53, 122))
        wire([0.094, 0.427, -0.641], id === 122 ? band : cable);
      else if (trx) suspension(curl ? 1 : -1);
      else if (id === 415) {
        const center = [0, hand[1], hand[2]];
        cross(center, 0.187);
        for (const s of [-1, 1])
          rod(
            add(center, [s * 0.097, 0, 0]),
            add(center, [s * 0.179, 0, 0]),
            0.098,
            pad,
          );
      }
      db = is(413, 417);
      if (id === 414) {
        crossAtHand();
        for (const s of [-1, 1])
          rod(
            add(hand, [s * 0.07, 0, 0]),
            add(hand, [s * 0.14, 0, 0]),
            0.088,
            pad,
          );
      }
      if (is(46, 119, 417)) turn = PI / 2;
      break;
    }
    case "push": {
      const kneel = id === 467,
        pike = id === 469,
        scap = is(257, 470);
      focus = pike ? "shoulder" : id === 468 ? "triceps" : "chest";
      const base = id === 466 ? 0.43 : id === 613 ? 0.191 : 0;
      const depth = id === 106 ? stroke(0.582, 0.046) : u;
      const h = pike
        ? 0.632 - 0.202 * u
        : base +
          0.055 +
          (scap
            ? 0.64 - (id === 257 ? 0.034 : 0.052) * depth
            : 0.617 - 0.436 * depth);
      const angle = Math.asin(
        (h - (kneel ? 0.078 : 0.189)) / (kneel ? 0.963 : 1.396),
      );
      ankle = [0.141, 0.189, 0];
      knee = kneel
        ? [0.14, 0.078, 0.435]
        : step(ankle, [0, sin(angle), cos(angle)], shin);
      if (kneel) ankle = step(knee, [0, 0.347, -1], shin);
      if (pike) knee = step(ankle, [0, 0.824, 0.566], shin);
      // Bend at the hips slightly at the bottom of the kneeling push-up.
      const legAngle = angle + (kneel ? 0.153 * depth : 0);
      const v = step(
        knee,
        [-0.087, pike ? 0.824 : sin(legAngle), pike ? 0.566 : cos(legAngle)],
        thigh,
      );
      torso(
        v[1],
        v[2],
        pike || kneel ? PI / 2 + Math.asin((v[1] - h) / 0.526) : PI / 2 - angle,
      );
      foot = kneel ? 0.937 : PI / 2 + 0.144;
      // During scapular push-ups only the girdle glides, with straight elbows.
      if (scap) {
        const target = [id === 257 ? 0.214 : 0.243, 0.047, 1.305];
        shoulder = step(target, add(shoulder, target, -1), arm + fore);
        elbow = step(shoulder, add(target, shoulder, -1), arm);
        hand = target;
      } else
        reach(
          [
            id === 468 ? 0.052 : 0.305,
            base + 0.047,
            pike
              ? 0.973
              : kneel
                ? 1.171
                : id === 613
                  ? 1.25
                  : base
                    ? 1.084
                    : 1.271,
          ],
          [id === 468 ? 0.28 : 0.678, 0.071, -1],
        );
      if (id === 466) box([0, 0.215, 1.084], [1.026, 0.43, 0.382]);
      if (id === 613) {
        ball([0, -0.146, 1.274], 0.334, metal);
        box([0, 0.175, 1.274], [0.731, 0.037, 0.413]);
      }
      if (id === 106) {
        const edge = local(0.269, 0.468, -0.122);
        pair(hand, edge, 0.013, band);
        cross(edge, edge[0], 0.013, band);
      }
      break;
    }
    default:
      throw Error("Unsupported upper pattern " + pattern);
  }
  return fitSwivels({
    ...(swivels.length ? { swivels } : {}),
    root,
    pitch,
    yaw,
    neck: pattern === "bentrow" ? -0.19 * pitch : 0,
    hip,
    knee,
    ankle,
    shoulder,
    elbow,
    hand,
    bar,
    turn,
    ...(wrist ? { wrist } : {}),
    tilt: 0,
    bench,
    incline: is(13, 397, 440),
    heel: 0,
    focus,
    db,
    foot,
    other,
    props,
  });
}
