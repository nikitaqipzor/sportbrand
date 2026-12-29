// Metres, Y up and Z forward. Each side is expressed in its own mirrored space.
const { sin, cos, sqrt, PI, abs, min, max } = Math,
  TAU = 2 * PI;
const add = (a, b, k = 1) => a.map((x, i) => x + b[i] * k);
const sub = (a, b) => add(a, b, -1);
const scale = (a, k) => a.map((x) => x * k);
const unit = (a) => scale(a, 1 / Math.hypot(...a));
const clamp = (x) => max(0, min(1, x));
const ease = (x) => (1 - cos(PI * clamp(x))) * 0.5;
const blend = (a, b, t) => add(a, sub(b, a), t);
const world = (a, s) => [a[0] * s, a[1], a[2]];
const pitch = (a, r) => [
  a[0],
  a[1] * cos(r) - a[2] * sin(r),
  a[1] * sin(r) + a[2] * cos(r),
];
const steel = 0x6e829a,
  carbon = 0x283548,
  gold = 0xf29136,
  blue = 0x35b7d8,
  orange = 0xe57331;
function ik(a, goal, pole, l, r) {
  const delta = sub(goal, a),
    d = min(l + r - 0.0004, max(abs(l - r) + 0.002, Math.hypot(...delta)));
  const axis = unit(delta);
  const side = unit(
    add(pole, axis, -axis.reduce((v, x, i) => v + x * pole[i], 0)),
  );
  const along = (d * d + l * l - r * r) / (2 * d);
  return [
    add(add(a, axis, along), side, sqrt(max(0, l * l - along * along))),
    add(a, axis, d),
  ];
}
// Rotations are applied to joints in world coordinates, then translated back into
// mirrored limb coordinates. Compose them into the renderer's intrinsic XYZ frame.
const rotateY = ([x, y, z], a) => [
  x * cos(a) + z * sin(a),
  y,
  z * cos(a) - x * sin(a),
];
const rotateZ = ([x, y, z], a) => [
  x * cos(a) - y * sin(a),
  x * sin(a) + y * cos(a),
  z,
];
function transform(p, heading, bank, offset, twist = 0) {
  if (!heading && !bank && !twist && !offset.some(Boolean)) return p;
  const orient = (v) => rotateY(rotateZ(v, bank), heading);
  const convert = (v) => add(orient(v), offset);
  const old = p.root;
  const local = (v) => pitch(rotateY(pitch(v, -p.pitch), twist), p.pitch);
  p.root = convert(old);
  for (const sign of [1, -1]) {
    const q = sign === 1 ? p : p.other;
    for (const k of ["hip", "shoulder", "ankle", "knee", "hand", "elbow"]) {
      const pt = world(q[k], sign);
      q[k] = world(convert(twist ? add(old, local(sub(pt, old))) : pt), sign);
    }
    q.footYaw = (q.footYaw || 0) + sign * heading;
    q.footRoll = (q.footRoll || 0) + sign * bank;
  }
  for (const o of p.props) {
    if (o.fixed) continue;
    if (o.at) {
      o.at = convert(o.at);
      o.yaw = heading;
      o.roll = bank;
    } else {
      o.a = convert(o.a);
      o.b = convert(o.b);
    }
  }
  // All three Euler components must come from one unmodified basis.
  // Reading the new pitch while computing roll spins the shoulders near 90°.
  const initialPitch = p.pitch;
  const axis = (v) => orient(pitch(rotateY(v, twist), initialPitch));
  const [x, y, z] = axis([0, 0, 1]);
  p.pitch = Math.atan2(-y, z);
  p.yaw = Math.asin(max(-1, min(1, x)));
  p.roll = Math.atan2(-axis([0, 1, 0])[0], axis([1, 0, 0])[0]);
  return p;
}
// Normalized cycles for riding drills. The number of turns and load profile
// illustrate effort changes; elapsed interval duration belongs to the workout.
function riding(id, t) {
  const a = t * TAU,
    w = sin(a),
    u = (1 - cos(a)) / 2;
  const braking =
    { 863: 0.24, 864: 0.45, 865: 0.74, 866: 0.36, 873: 0.17 }[id] || 0;
  const grade =
    { 880: 0.16, 881: 0.19, 906: 0.13, 907: 0.23, 908: 0.15, 909: 0.12 }[id] ||
    0;
  const shift = { 872: 0.14, 873: 0.28, 895: 0.056 }[id] || 0;
  const turns =
    {
      889: 2,
      890: 2,
      891: 2,
      892: 2,
      896: 2,
      897: 2,
      898: 1,
      899: 2,
      900: 2,
      901: 2,
      902: 2,
      903: 2,
      904: 2,
      905: 2,
      913: 2,
      914: 2,
      915: 2,
    }[id] || 1;
  const surge =
    {
      876: 0.31,
      884: 0.13,
      887: 0.1,
      888: 0.19,
      889: 0.49,
      890: 0.57,
      891: 0.34,
      892: 0.24,
      896: 0.39,
      897: 0.38,
      898: 0.66,
      899: 0.18,
      900: 0.29,
      901: 0.35,
      902: 0.54,
      903: 0.37,
      904: 0.52,
      905: 0.46,
      909: 0.155,
      913: 0.115,
      914: 0.26,
      915: 0.351,
    }[id] || 0;
  const acceleration =
    {
      889: 0.44,
      891: 0.2,
      896: 0.17,
      897: 0.13,
      899: 0.14,
      903: 0.22,
      904: 0.16,
      905: 0.42,
      914: 0.27,
      915: 0.35,
    }[id] || 0;
  const effort =
    {
      250: -0.36,
      540: -0.51,
      879: 0.43,
      880: 0.32,
      881: 0.43,
      893: 0.41,
      894: -0.21,
      906: 0.36,
      907: 0.46,
      908: 0.3,
      909: 0.58,
      910: 0.22,
      911: 0.33,
      912: 0.48,
      913: 0.62,
      914: 0.44,
      915: 0.53,
      916: 0.1,
      917: -0.31,
      918: 0.15,
    }[id] || 0;
  const rotation =
    turns *
    (a + (braking - surge) * w + acceleration * u + (shift * sin(2 * a)) / 2);
  const turn =
    {
      866: 0.55,
      867: 0.36,
      868: 0.49,
      873: 0.38,
      874: 0.72,
      875: 0.59,
      876: 0.46,
      877: 0.39,
      878: 0.28,
      904: 0.63,
    }[id] || 0;
  const heading = turn * (id === 867 ? w : id === 868 ? sin(2 * a) : u);
  const lean = heading * 0.38;
  const drift =
    {
      862: 0.025,
      867: 0.29,
      868: 0.32,
      874: 0.29,
      877: -0.23,
      878: 0.22,
      885: 0.19,
      887: 0.33,
      888: -0.31,
      903: 0.24,
    }[id] || 0;
  const spacing =
    {
      883: 0.054,
      884: 0.22,
      885: -0.106,
      886: 0.113,
      887: 0.176,
      888: 0.221,
      903: 0.254,
    }[id] || 0;
  return {
    rotation,
    grade,
    effort,
    braking,
    heading,
    lean,
    drift: drift * (id === 867 || id === 868 ? w : u),
    spacing: spacing * u,
    surge: surge * u,
  };
}
// Paths show direction changes relative to the floor markers. They are
// intentionally compressed into the small training viewport.
function drillPath(id, t) {
  const a = t * TAU,
    w = sin(a),
    u = 0.5 - 0.5 * cos(a),
    v = sin(2 * a),
    corner = Math.tanh(3 * w);
  const routes = {
    685: [0, 0.31 * w],
    686: [0, 0.18 * w],
    687: [0.23 * v, 0.28 * w],
    688: [0.33 * w, 0],
    689: [0.17 * w, 0.17 * v],
    690: [0, 0.22 * u],
    691: [0.4 * w, 0],
    692: [0.53 * w, 0],
    693: [0.43 * v * u, 0.39 * u],
    694: [0.42 * w, 0.34 * v],
    695: [0.33 * Math.tanh(2 * w), 0.31 * Math.tanh(2 * cos(a))],
    696: [0, 0.47 * w],
    697: [0.35 * v, 0.49 * w],
    698: [0, 0.43 * ease(2 * u)],
    699: [0.27 * corner, 0.1 * w],
    792: [0, -0.33 * u],
    795: [0, 0.29 * w],
    796: [0, 0.32 * ease(2 * u)],
    797: [0.22 * v, 0.34 * w],
    814: [0, 0.17 * u],
    815: [0, 0.24 * u],
    816: [0.138 * u, 0],
    817: [0, 0.28 * u],
    818: [0, -0.27 * u],
    820: [0.086 * u, 0.29 * u],
    821: [-0.086 * u, 0.29 * u],
    822: [-0.185 * u, 0.32 * u],
    823: [0.215 * w, 0.34 * u],
    825: [0, 0.232 * u],
    826: [0, 0.269 * u],
    832: [0.36 * w, 0.44 * u],
    833: [0.38 * ease(2 * u - 1), 0.32 * ease(2 * u)],
    834: [-0.32 * u, 0.43 * ease(1.65 * u - 0.65)],
    836: [0.36 * w, 0],
    837: [0, 0.44 * ease(2 * u)],
    838: [0.34 * ease(2 * u - 1), 0.35 * ease(2 * u)],
    839: [0.276 * w, -0.278 * u],
    840: [0.29 * corner, 0.144 * v],
    841: [0.4 * Math.tanh(2 * w), 0.3 * Math.tanh(2 * cos(a))],
    842: [0.414 * w, 0.13 * v],
    843: [0, 0.35 * ease(2 * u)],
    845: [0, 0.31 * u],
    847: [0.31 * u, 0.283 * u],
    849: [-0.108 * u, 0],
    850: [0.34 * v, 0.381 * u],
    851: [0.287 * w, 0.47 * u],
    852: [0.3 * u, 0.397 * u],
    853: [0.245 * corner, 0.158 * w],
    854: [0.23 * w, 0.314 * u],
    855: [0.19 * v, 0.428 * u],
    856: [-0.32 * u, 0.37 * u],
    857: [0.335 * w, 0.276 * w],
    858: [0.152 * w, -0.49 * u],
  };
  return routes[id] || [0, 0];
}
export function sports(id, t, pattern) {
  if (t === 1) t = 0;
  const is = (...ids) => ids.includes(id),
    between = (a, b) => id >= a && id <= b;
  const phase = TAU * t,
    wave = sin(phase),
    u = (1 - cos(phase)) / 2;
  const props = [];
  const rod = (a, b, r = 0.018, color = steel) =>
    props.push({ type: "rod", a, b, r, color });
  const ball = (at, r = 0.12, color = orange) =>
    props.push({ type: "ball", at, r, color });
  const box = (at, size, color = carbon, pitch = 0) =>
    props.push({ type: "box", at, size, color, pitch });
  const bike = pattern === "bike" || pattern === "route";
  const ride = bike ? riding(id, t) : null;
  const water = (pattern === "swim" || pattern === "pool") && id !== 782;
  const rope = pattern === "rope",
    battle = pattern === "waves",
    sled = pattern === "sled",
    course = pattern === "course";
  const carry = pattern === "walk",
    shoot = pattern === "shoot",
    pass = pattern === "pass",
    bounce = pattern === "dribble";
  const hold = between(824, 831),
    defense = between(835, 841) || is(846, 853, 858);
  const jumping = (shoot && !is(365, 812, 813, 819)) || is(825, 843);
  const running =
    (course && !hold && !is(835, 846)) || sled || is(792, 794, 795, 797, 782);
  const lateral = is(
    140,
    141,
    286,
    287,
    632,
    687,
    688,
    689,
    690,
    691,
    699,
    836,
    838,
    839,
    840,
  );
  const still = is(604, 666, 835, 846);
  const jumpHeight = jumping ? 0.205 * Math.pow(max(0, -cos(phase)), 2) : 0;
  const double = is(315, 316);
  const standing = is(860, 881, 897, 898, 907) ? 1 : is(882, 908) ? u : 0;
  const back =
    is(709, 734, 741, 747, 766, 769, 773, 751, 762, 763) || between(726, 732);
  const breast = between(733, 739) || is(767, 771, 774) || between(754, 758);
  const fly = between(740, 746) || is(765, 766, 770, 775, 783);
  const flip = between(748, 750) || is(752, 753);
  const glide =
    is(708, 709, 710, 726, 733, 734, 740, 741, 742, 765, 766) ||
    between(759, 764);
  const reverse = id === 314 ? -1 : 1;
  const root = [0, 0.958, 0];
  let lean = 0,
    focus = "quad";
  let ballAt;
  const forwardSled = is(631, 632),
    drag = between(630, 632);
  const split = is(362, 363, 364, 827, 828, 829, 831, 815, 818, 627);
  const oneHand = is(360, 805, 808, 810, 812, 820, 821, 822, 823);
  const overhead = is(355, 356, 357, 804, 807, 809);
  const throwing = shoot || pass;
  const release = 0.34;
  const load = t < release ? 1 - ease(t / release) : ease((t - 0.69) / 0.31);
  const flight = clamp((t - release) / 0.37);
  const handFlight = 4 * flight * (1 - flight);
  const rotational = is(358, 359, 362, 363, 830);
  const toLeft = id === 821 ? -1 : 1;
  const carrier = is(376, 377, 643, 644, 664);
  const medicine = between(353, 377);
  const rack = is(221, 352, 660);
  const high = is(222, 661, 662);
  const highKnee = is(162, 163, 223, 617, 782, 301, 302, 318);
  const band = between(138, 141);
  const wheelAngle = bike ? -ride.rotation : 0;
  const crank = [0, 0.36, 0];
  const barZ = 0.48,
    barY = is(250, 540, 917) ? 1.165 : 1.055;
  let heading = 0,
    bank = 0,
    twist = 0,
    neck = 0,
    headTurn = 0;
  const [lateralPath, forwardPath] = drillPath(id, t);
  let offset = [lateralPath, 0, forwardPath];
  if (is(827, 828, 831))
    heading = (id === 827 ? 1.12 : id === 828 ? -1.12 : -0.68) * u;
  if (id === 793) heading = TAU * ease(t);
  if (is(358, 359, 362, 363)) heading = (id === 359 ? 0.49 : 0.36) * wave;
  if (id === 822) heading = -0.94 * u;
  if (is(841, 694)) heading = 0.44 * sin(phase * 2);
  if (id === 858) headTurn = 0.81 * wave;
  if (bike) {
    lean =
      (is(250, 540) ? 0.49 : is(879, 865) ? 0.91 : 0.8) -
      standing * 0.11 +
      (id === 861 ? 0.16 * wave : 0);
    root[1] = 0.926 + 0.065 * standing + 0.009 * cos(2 * wheelAngle);
    root[2] = -0.14 + 0.098 * standing + (id === 861 ? 0.056 * wave : 0);
    const { grade, effort, braking, surge } = ride;
    lean += effort * 0.16 + surge * 0.21 + grade * 0.46 - braking * 0.17 * u;
    root[2] += grade * 0.19 - braking * 0.135 * u;
    root[1] -= braking * 0.042 * u;
    heading = ride.heading;
    bank = -ride.lean + (standing ? 0.054 * sin(wheelAngle) : 0);
    offset = [ride.drift, 0, ride.spacing];
    headTurn = id === 869 ? 1.21 * u : heading * 0.47;
    neck = -lean * 0.57;
    if (id === 869) lean -= 0.085 * u;
    const indoor = is(250, 540, 894);
    for (const z of [-0.52, 0.56]) {
      const center = [0, 0.325, z];
      const rim = (a) => [0, 0.325 + 0.303 * sin(a), z + 0.303 * cos(a)];
      if (indoor) {
        rod(center, [0, 0.044, z], 0.036);
        rod([-0.26, 0.044, z], [0.26, 0.044, z], 0.041, carbon);
      } else {
        for (let i = 0; i < 24; i++) {
          rod(rim((i * TAU) / 24), rim(((i + 1) * TAU) / 24), 0.023, carbon);
          if (i % 4 === 0)
            rod(center, rim((i * TAU) / 24 + wheelAngle), 0.004, steel);
        }
      }
      rod(center, z > 0 ? [0, 0.86, 0.414] : crank, 0.021, blue);
    }
    const seat = [0, 0.82, -0.14],
      front = [0, 0.86, 0.414];
    rod([0, 0.325, -0.52], seat, 0.017, blue);
    rod(seat, crank, 0.027, blue);
    rod(crank, front, 0.03, blue);
    rod([0, 0.706, -0.108], front, 0.025, blue);
    box(seat, [0.147, 0.043, 0.238]);
    rod(front, [0, barY, barZ]);
    rod([-0.312, barY, barZ], [0.312, barY, barZ], 0.022, carbon);
    if (pattern === "route" || id === 862)
      for (const s of [-1, 1]) {
        rod([s * 0.48, 0.012, -0.84], [s * 0.48, 0.012, 0.84], 0.011, blue);
        props.at(-1).fixed = true;
        box([s * 0.48, 0.07, s * 0.66], [0.105, 0.135, 0.105], gold);
        props.at(-1).fixed = true;
      }
  } else if (water) {
    const dir = back ? -1 : 1;
    lean = dir * (PI / 2 + (fly ? 0.132 * sin(phase * 2) : 0.035 * wave));
    if (flip) {
      const start = {
        748: 0.12,
        749: 0.165,
        750: 0.205,
        752: 0.135,
        753: 0.19,
      }[id];
      lean = PI / 2 + TAU * ease((t - start) / (1 - 2 * start));
      if (is(752, 753)) twist = PI * (1 - u);
    }
    if (is(711, 742)) twist = PI / 2;
    if (is(712, 729)) twist = 0.97 * Math.tanh(2.4 * wave);
    if (is(722, 723, 724, 751)) twist = wave * (id === 723 ? 0.79 : 0.44);
    if (id === 722) headTurn = 0.67 * wave;
    if (id === 781) {
      headTurn = 0.89 * max(0, wave);
      twist = 0.41 * wave;
    }
    if (is(776, 781)) neck = -0.49 * u;
    if (id === 777) lean -= 0.78 * (1 - u);
    if (id === 783) lean += 0.38 * wave;
    if (id === 780) {
      heading = 0.44 * wave;
      offset = [0.251 * u, 0, 0.24 * wave];
    }
    if (id === 779) offset = [0.218, 0, 0];
    if (id === 778) offset = [0, 0, -0.24 * u];
    if (id === 543) lean -= 0.093;
    if (is(765, 766)) lean += 0.091 * wave;
    if (id === 769) lean -= 0.11 * wave;
    if (id === 768) lean += 0.126 * wave;
    if (id === 770) lean += 0.148 * wave;
    if (between(754, 758)) {
      const rotation = {
        754: 0.69,
        755: 0.88,
        756: 0.99,
        757: 1.12,
        758: 0.81,
      }[id];
      lean -= rotation * u;
      twist = is(756, 757) ? PI * u : 0;
    }
    if (between(759, 764))
      lean =
        dir *
        (PI / 2 +
          {
            759: 0.42,
            760: 0.48,
            761: 0.294,
            762: 0.339,
            763: 0.52,
            764: 0.61,
          }[id] *
            (1 - u) -
          0.106);
    if (is(776, 781)) lean -= 0.217 * u;
    root[1] = 0.69 + 0.046 * sin(phase * (fly ? 2 : 1));
    root[2] = -0.18 * dir;
    if (
      is(
        722,
        723,
        724,
        751,
        711,
        712,
        729,
        742,
        752,
        753,
        754,
        755,
        756,
        757,
        758,
        759,
        760,
        761,
        762,
        763,
        764,
        777,
        783,
      )
    )
      root[1] += 0.32;
    if (is(748, 749, 750, 752, 753)) root[1] += 0.13;
    if (is(770, 781)) root[1] += 0.095;
    if (is(772, 773, 774, 775)) root[2] += 0.198 * u * dir;
    const laneStart = props.length;
    focus =
      glide && id !== 708 && id !== 709 ? "quad" : fly ? "shoulder" : "back";
    for (const s of [-1, 1]) {
      rod([s * 0.945, 0.57, -1.51], [s * 0.945, 0.57, 1.51], 0.016, blue);
      for (let i = -3; i <= 3; i++)
        ball([s * 0.945, 0.57, i * 0.41], 0.04, abs(i) === 3 ? gold : blue);
    }
    for (let j = laneStart; j < props.length; j++) props[j].fixed = true;
    if (between(748, 758) || between(772, 775))
      box([0, 0.79, dir * 1.37], [1.62, 1.43, 0.061], steel);

    if (id === 780) {
      ball([0.72, 0.781, 0.845], 0.165, gold);
      props.at(-1).fixed = true;
    }
  } else if (rope) {
    root[1] = 0.91 + (double ? 0.235 : 0.134) * Math.pow(u, 1.45);
    root[0] = is(306, 319, 322) ? 0.14 * wave : 0;
    root[2] = is(307, 320) ? 0.14 * wave : 0;
    lean = 0.07;
    if (id === 252) root[1] = 0.914 + 0.091 * u;
    if (id === 317) root[1] = 0.937 + 0.086 * u;
    if (id === 308 || id === 321)
      heading = id === 308 ? 0.42 * wave : PI * 0.5 * u;
    if (id === 319) root[0] = 0.248 * wave;
    if (id === 320) root[2] = 0.265 * wave;
    if (id === 311) root[1] = 0.93;
    if (id === 300) root[0] = 0.092 * wave;
    if (id === 322) root[0] = 0.211 * wave;
    if (id === 314) lean = -0.034;
    focus = "calf";
  } else if (battle) {
    root[1] =
      0.834 - (is(620, 626, 627) ? 0.19 * u : 0) + (id === 625 ? 0.156 * u : 0);
    lean = 0.27 + 0.27 * (id === 620 ? u : 0);
    focus = "shoulder";
  } else if (sled) {
    lean = id === 630 ? -0.24 : id === 632 ? 0.12 : id === 629 ? 1.02 : 0.65;
    root[1] = 0.808 + 0.023 * cos(2 * phase);
    if (id === 634) {
      lean = 0.84;
      root[1] += 0.062;
    }
    if (id === 635) {
      lean = 0.94;
      root[1] -= 0.069;
    }
    focus = "glute";
    const z = forwardSled ? -0.93 : id === 630 ? 1 : 1.22;
    box([0, 0.084, z], [0.61, 0.091, 0.61]);
    for (const s of [-1, 1]) {
      box([s * 0.269, 0.045, z], [0.065, 0.078, 0.776]);
      rod([s * 0.251, 0.082, z - 0.186], [s * 0.251, 1.226, z - 0.186], 0.025);
    }
    box([0, 0.2, z], [0.346, 0.17, 0.344], steel);
    if (forwardSled) rod([0, 0.18, z], [0, root[1], -0.09], 0.022, gold);
  } else if (throwing || hold || bounce || course) {
    root[1] = throwing
      ? 0.931 - (id === 365 || id === 366 ? 0.385 : 0.149) * load + jumpHeight
      : bounce
        ? 0.802 + 0.057 * cos(phase)
        : 0.8 + jumpHeight;
    if (id === 364) root[1] -= 0.258 * load;
    if (id === 819) {
      lean = 0.048 + 0.18 * load;
      root[1] += 0.073 * load;
    }

    if (id === 826) root[1] += 0.043 * wave;
    if (id === 361 || id === 362) root[1] = 0.477;
    if (id === 800) root[1] = 0.514;
    lean = throwing ? 0.06 + 0.29 * load : bounce ? 0.389 : 0.27;
    if (id === 846) lean = -0.123;
    if (id === 357) lean = 0.15 + 0.7 * handFlight;
    if (id === 800) box([0, 0.382, -0.084], [0.398, 0.072, 0.312]);
    if (lateral || id === 797) root[0] = 0.183 * wave;
    if (bounce || hold) focus = "core";
    if (pass) focus = overhead ? "shoulder" : "chest";
    if (shoot) focus = "triceps";
    const markerStart = props.length;
    if (course && between(685, 691)) {
      for (let i = -2; i <= 2; i++)
        rod([-0.405, 0.009, 0.424 * i], [0.405, 0.009, 0.424 * i], 0.009, gold);
      for (const x of [-0.404, 0.404])
        rod([x, 0.009, -0.858], [x, 0.009, 0.858], 0.011, steel);
    } else if ((course && !hold) || id === 797) {
      for (const s of [-1, 1])
        box([s * 0.657, 0.069, s * 0.46], [0.117, 0.135, 0.117], gold);
    }
    for (let i = markerStart; i < props.length; i++) props[i].fixed = true;
  } else {
    root[1] =
      (band ? 0.812 : highKnee ? 0.945 : 0.927) +
      (still ? 0 : 0.017 * cos(2 * phase));
    lean = band ? 0.29 : id === 163 ? 0.4 : 0.065;
    if (lateral) root[0] = 0.141 * wave;
    if (id === 141) root[2] = 0.16 * wave;
    if (id === 287) heading = 0.44 * wave;
    if (is(351, 352)) root[1] -= 0.019;
    if (is(658, 659, 660, 661)) lean += 0.049;
    if (is(643, 644)) lean += 0.104;
    if (id === 684) lean = -0.042;
    if (band) focus = "glute";
    if (
      carrier ||
      rack ||
      high ||
      is(219, 220, 223, 351, 425) ||
      between(658, 667)
    )
      focus = "core";
    if (id === 541)
      for (const s of [-1, 1])
        rod([s * 0.285, 0.02, -0.543], [s * 0.285, 0.02, 0.551], 0.022);
    if (id === 617) box([0, 0.027, 0], [0.582, 0.054, 0.396], blue);
    if (id === 539) box([0, 0.017, 0], [0.704, 0.031, 1.462]);
    if (id === 162 || id === 163)
      rod([0, 0.684, -0.91], [0, root[1], -0.09], 0.017, gold);
  }
  if (throwing || hold) {
    const from = shoot
      ? [toLeft * 0.109, 1.19, 0.381]
      : overhead
        ? [0, 1.815, 0.076]
        : [
            rotational ? 0.324 : oneHand ? 0.269 : 0,
            id === 359 ? 0.846 : 1.174,
            0.436,
          ];
    const launch = shoot
      ? [toLeft * 0.153, 2.051 + jumpHeight, 0.401]
      : overhead
        ? [0, 1.889, id === 356 ? -0.383 : 0.528]
        : [oneHand ? 0.247 : 0, id === 810 ? 0.971 : 1.412, 0.792];
    const end = shoot
      ? [0, 2.345, 1.274]
      : [
          0,
          id === 357 ? 0.143 : id === 803 ? 0.124 : 1.374,
          id === 356 ? -1.27 : 1.357,
        ];
    if (id === 804) from[2] = 0.216;
    if (id === 354) from[1] += 0.061;
    if (id === 802) {
      from[1] += 0.133;
      launch[2] = 0.721;
    }
    if (is(361, 362)) {
      launch[1] = 1.17;
      launch[2] = 0.649;
    }
    if (id === 810) launch[2] = 0.582;
    if (id === 807) {
      from[0] = 0.19;
      launch[0] = 0.28;
    }
    if (id === 809) {
      from[0] = -0.219;
      launch[0] = 0.36;
    }
    if (id === 808) {
      from[1] = 1.603;
      from[2] = -0.118;
      launch[1] = 1.692;
    }
    if (id === 805) {
      from[1] = 1.324;
      launch[0] = 0.345;
    }
    if (is(806, 811, 817)) {
      from[0] = 0.36;
      from[1] = 0.81;
      from[2] = 0.308;
    }
    if (is(845, 847, 848, 849)) {
      from[1] = 1.678;
      from[2] = 0.333;
      launch[0] = 0;
      end[1] = 2.44;
      end[2] = 0.36;
    }
    if (hold)
      ballAt = [rotational ? 0.413 * wave : 0.096, 1.039 + 0.115 * wave, 0.491];
    else if (t < release) ballAt = blend(from, launch, 1 - load);
    else if (t < 0.71) {
      ballAt = blend(launch, end, flight);
      ballAt[1] +=
        (shoot
          ? 0.361
          : id === 356
            ? 0.475
            : id === 803 || id === 357
              ? 0
              : 0.161) * handFlight;
    } else {
      const recovery = ease((t - 0.71) / 0.29);
      ballAt = blend(end, from, recovery);
      // Return the ball around the chest instead of drawing the wrist
      // through the shoulder at the end of a slam.
      if (id === 357) {
        const rise = (t - 0.71) / 0.29;
        ballAt = blend(end, from, rise);
        ballAt[1] = from[1] - (from[1] - end[1]) * (1 - rise) ** 2;
      }
    }
    if (is(845, 847, 848, 849)) {
      const contact = jumpHeight / 0.205;
      ballAt = [0, 1.24 + 0.93 * u + 0.205 * contact, 0.36 - 0.16 * u];
    }
    if (is(806, 811, 817) && t < 0.18)
      ballAt[1] -= 0.68 * sin((PI * t) / 0.18) ** 2;
    ball(ballAt, medicine ? 0.143 : 0.119, medicine ? blue : orange);
  }
  const sides = [];
  for (const s of [1, -1]) {
    const c = s * cos(phase),
      swing = s * wave;
    const hip = [root[0] * s + 0.102, root[1], root[2]];
    const shoulder = add(
      [root[0] * s + 0.203, root[1], root[2]],
      pitch([0, 0.526, 0], lean),
    );
    let knee,
      ankle,
      elbow,
      hand,
      foot = 0,
      turn = 0;
    const leg = (goal, pole = [0.161, 0, 1]) => {
      [knee, ankle] = ik(hip, goal, pole, 0.44, 0.435);
    };
    const arm = (goal, pole = [0.22, -0.41, -1]) => {
      [elbow, hand] = ik(shoulder, goal, pole, 0.315, 0.35);
    };
    const fk = (a, b) => {
      elbow = add(shoulder, unit(a), 0.315);
      hand = add(elbow, unit(b), 0.35);
    };
    if (bike) {
      const phasePedal = wheelAngle + (s < 0 ? PI : 0);
      const pedal = [
        0.13,
        0.36 + 0.166 * sin(phasePedal),
        0.166 * cos(phasePedal),
      ];
      foot =
        0.125 +
        (id === 893 ? 0.078 : id === 894 && s === 1 ? 0.245 : 0.17) *
          cos(phasePedal) +
        0.045 * ride.effort;
      leg(sub(pedal, pitch([0, -0.09, 0.1], foot)), [0.043, 0, 1]);
      rod(crank, world(pedal, s), 0.019, steel);
      box(world(pedal, s), [0.119, 0.023, 0.081], carbon, foot);
      if (s === 1 && is(870, 871)) {
        arm(
          blend(
            [0.261, barY, barZ],
            id === 871
              ? add(shoulder, [-0.113, 0.103, 0.215])
              : [0.694, 1.361, 0.317],
            u,
          ),
        );
        if (id === 871)
          rod(
            world(hand, s),
            add(world(hand, s), [0, 0.092, -0.073]),
            0.037,
            blue,
          );
      } else arm([0.262, barY, barZ], [0.339, -1, -0.272]);
    } else if (water) {
      const dir = back ? -1 : 1;
      const rhythm =
        {
          713: 0,
          724: 0.37,
          737: 0.58,
          739: 0.21,
          772: -0.195,
          773: -0.205,
          775: 0.198,
        }[id] || 0;
      const a =
        phase -
        rhythm * wave +
        (s < 0 && !breast && !fly && id !== 731 ? PI : 0);
      const tuck = flip ? u : between(754, 758) ? 0.941 * u : 0;
      const kick = breast
        ? 0.5 +
          0.5 *
            sin(
              (is(735, 736) ? 2 : 1) * a -
                (id === 735 ? PI : id === 736 ? 0 : id === 739 ? 1.47 : 0.77),
            )
        : 0;
      const legAngle = breast
        ? 0.57 * kick
        : fly
          ? 0.216 * sin(phase * 2)
          : is(708, 709)
            ? 0
            : between(759, 764)
              ? 0.083 * sin(phase * 2)
              : (id === 717 ? 0.101 : id === 725 ? 0.189 : 0.144) * sin(3 * a);
      const shinAngle =
        legAngle -
        (is(708, 709)
          ? 0.063
          : breast
            ? 1.89 * kick
            : fly
              ? 0.44 * (1 + sin(phase * 2 - 0.66))
              : 0.167 * (1 + sin(3 * a - 0.58)));
      knee = add(
        hip,
        pitch(
          unit([
            0.03 + 0.71 * kick,
            -cos(legAngle + 2 * tuck),
            sin(legAngle + 2 * tuck),
          ]),
          lean,
        ),
        0.44,
      );
      ankle = add(
        knee,
        pitch(
          unit([0.027 + kick * 0.34, -cos(shinAngle), sin(shinAngle)]),
          lean,
        ),
        0.435,
      );
      foot = lean + 1.27 - shinAngle;
      const local = (x, y, z) => pitch([x, y, z], lean);
      if (id === 744) {
        const b = TAU * ((9 * t) % 1);
        const rest = (t < 1 / 3 && s < 0) || (t >= 1 / 3 && t < 2 / 3 && s > 0);
        const ang = rest ? 0 : b;
        fk(
          local(0.17 + 0.23 * abs(sin(ang)), cos(ang), sin(ang)),
          local(-0.11, cos(ang), sin(ang)),
        );
      } else if (id === 745) {
        const b = TAU * ease(2 * t - 1),
          scull = t < 0.5 ? 0.28 * sin(6 * phase) : 0;
        fk(
          local(0.165 + scull, cos(b), sin(b)),
          local(-0.13 + scull, cos(b), sin(b)),
        );
      } else if (id === 721) {
        const pull = 0.5 - 0.5 * cos(a);
        arm(
          add(
            shoulder,
            local(0.091, 0.53 - 0.71 * pull, 0.231 + 0.101 * sin(a)),
          ),
          local(0.66, 0.11, -0.41),
        );
      } else if (id === 767) {
        const sweep = 0.5 - 0.5 * cos(a);
        fk(
          local(0.45 * sin(a), cos(PI * sweep), sin(PI * sweep)),
          local(0.05 * sin(a), cos(PI * sweep), sin(PI * sweep)),
        );
      } else if (glide || (is(715, 743, 711) && s < 0))
        fk(local(-0.231, 1, 0), local(-0.23, 1, 0.042));
      else if (id === 727 || (is(716, 728) && s < 0) || flip)
        fk(local(0.122, -1, 0), local(-0.163, -1, 0.081));
      else if (is(718, 719, 720, 732, 747)) {
        const reach =
          id === 747
            ? -0.417
            : is(720, 732)
              ? -0.532
              : id === 719
                ? 0.041
                : 0.529;
        arm(
          add(shoulder, local(0.151 + 0.156 * wave, reach, 0.261)),
          local(1, 0.18, -0.1),
        );
      } else if (breast) {
        const sweep = 0.5 + 0.5 * sin(a + (id === 736 ? PI : 0));
        arm(
          add(
            shoulder,
            local(
              -0.132 +
                0.391 * sweep +
                (id === 738
                  ? 0.119 * sin(phase * 3)
                  : id === 771
                    ? 0.097 * wave
                    : 0),
              0.632 - 0.548 * sweep,
              0.082 + 0.159 * sweep,
            ),
          ),
          local(1, -1, -0.13),
        );
      } else {
        const b = is(713, 730)
          ? ease((((a % TAU) + TAU) % TAU) / 5.6) * TAU
          : a;
        const depth = dir * sin(b);
        const bend =
          (back ? 0.39 : id === 714 ? 1.21 : 0.74) * (1 - abs(cos(b)));
        fk(
          local(
            0.179 + (id === 725 ? 0.47 : 0.27) * abs(sin(b)),
            cos(b),
            depth,
          ),
          local(-0.059, cos(b + bend), dir * sin(b + bend) + bend),
        );
      }
    } else {
      const march =
        (carry && !still) ||
        (running && !is(825, 843)) ||
        is(299, 300, 301, 302, 304, 305, 310, 318);
      const step = highKnee ? 0.353 : running ? 0.221 : 0.155;
      const lift = march ? max(0, swing) : 0;
      const x = hip[0] + (rope ? 0.019 : carry && !band ? 0.009 : 0.127);
      const floor = id === 617 ? 0.145 : id === 539 ? 0.121 : 0.091;
      let z =
        hip[2] +
        (split ? s * 0.268 : march ? -step * c * (id === 139 ? -1 : 1) : 0);
      let y =
        floor +
        (highKnee ? 0.411 : running ? 0.166 : 0.088) * lift +
        jumpHeight;
      let w = x + (lateral ? 0.121 * c : 0);
      if (highKnee) z += 0.312 * lift;
      if (is(820, 821, 822, 823) && s === toLeft) {
        z += 0.322 * u;
        y += 0.33 * u;
      }
      if (rope || id === 625) {
        y += max(0, root[1] - 0.937);
        if (is(303, 625)) w += 0.218 * u;
        if (id === 309 && s === -1) {
          y += 0.213;
          z -= 0.24;
        }
        if (id === 304) z += 0.211 * lift;
        foot = id === 311 ? 0 : 0.19 * u;
        y = max(y, 0.092 * cos(foot) + 0.195 * sin(foot));
      }
      if (id === 361 || (id === 362 && s === -1)) {
        z = -0.453;
        y = 0.207;
        foot = 1.515;
        w = 0.142;
      }
      if (id === 287 || id === 691) {
        w -= 0.188 * max(0, c);
        z += s * 0.16 * max(0, c);
      }
      if (id === 689) w = 0.15 + 0.224 * u;
      if (id === 690) {
        w = 0.13 + 0.224 * u;
        y += 0.113 * abs(wave);
      }
      if (id === 305) z += s * 0.138 * wave;
      if (id === 310) {
        foot -= 0.49 * lift;
        z += 0.139 * lift;
      }
      if (id === 302) y -= 0.168 * lift;
      if (id === 318) z += 0.135 * lift;
      if (id === 684) y += 0.019;
      if (id === 627 && s === -1) z -= 0.24 * u;
      if (id === 792) z *= -1;
      if (id === 811) z += 0.164 * c * load;
      if (id === 826) z += 0.152 * s * load;
      if (id === 831 && s === -1) z -= 0.21 * u;
      if (id === 800) z = 0.389;
      if (id === 604) {
        z = s * 0.146;
        w = 0.046;
      }
      if (id === 684) foot = -0.214;
      if (id === 829 && s === 1) z += 0.269 * u;
      if (id === 790) z = s * 0.221;
      leg([w, y, z]);
      if (id === 541) {
        box(world(add(ankle, [0, -0.07, 0.052]), s), [0.119, 0.027, 0.328]);
        arm([0.273, 1.234, 0.374 + 0.164 * c]);
        rod(world(hand, s), [s * 0.278, 0.021, 0.412], 0.02);
      } else if (battle) {
        const circles = is(621, 622),
          side = is(623, 624);
        const sign = is(619, 620, 625, 626) ? 1 : s;
        const a = phase + (sign === 1 ? 0 : PI);
        arm([
          0.291 +
            (side
              ? 0.223 * wave * (id === 623 ? s : 1)
              : circles
                ? 0.173 * cos(a)
                : id === 625
                  ? 0.342 * u
                  : 0),
          root[1] +
            0.151 +
            (side
              ? 0
              : circles
                ? 0.177 * sin(a) * (id === 622 ? -1 : 1)
                : id === 620
                  ? 0.488 * cos(a)
                  : 0.236 * sin(a)),
          0.587,
        ]);
        const start = world(hand, s);
        // Keep the rubber grip across the forearm as the wave changes sign.
        // Turn down towards the floor before joining the travelling wave.
        const shaft = unit([0, elbow[2] - hand[2], hand[1] - elbow[1]]);
        let prev = start;
        for (let i = 1; i <= 18; i++) {
          const k = i / 18,
            b = a - TAU * k * 2;
          const p = blend(start, [s * 0.171, 0.058, 2.102], k);
          p[1] = max(0.035, p[1] + (side ? 0 : 0.207 * sin(b) * sin(PI * k)));
          if (side || circles) p[0] += 0.161 * sin(b) * sin(PI * k);
          // Ease out of the straight sleeve before joining the wave.
          if (i > 1 && i < 6) p[1] = max(0.035, p[1] - (0.14 * (6 - i)) / 4);
          const point =
            i === 1
              ? add(start, shaft, 0.105)
              : i === 2
                ? blend(add(start, shaft, 0.205), p, 0.33)
                : i === 3
                  ? blend(add(start, shaft, 0.265), p, 0.71)
                  : p;
          rod(prev, point, i === 1 ? 0.02461 : 0.023, gold);
          prev = point;
        }
      } else if (rope) {
        const cross = is(313, 316) ? u : 0;
        arm([
          0.373 - 0.55 * cross + (is(311, 312) ? s * 0.337 * wave : 0),
          0.901 + root[1] - 0.904,
          0.156 + 0.052 * sin(phase) * reverse,
        ]);
      } else if (sled && !forwardSled) {
        arm(
          drag
            ? [0.221, 1.069, 0.428]
            : [0.251, id === 629 ? 0.596 : 1.102, 1.034],
        );
        if (drag) rod(world(hand, s), [s * 0.251, 0.24, 0.816], 0.019, gold);
      } else if (bounce) {
        const crossover = is(787, 790, 791, 794);
        const paired = is(798, 799);
        const active = paired || crossover || s === (id === 785 ? -1 : 1);
        const a =
          phase * (crossover ? 2 : 1) + (s === -1 && id === 799 ? PI : 0);
        const b = abs(((a / PI) % 2) - 1);
        const targetX = crossover
          ? 0.413 * cos(phase)
          : s * (0.419 + (id === 788 ? 0.137 * wave : 0));
        const targetZ =
          id === 791
            ? -0.232
            : id === 790
              ? 0.001
              : id === 789
                ? 0.226 + 0.225 * wave
                : 0.349;
        const h = id === 800 ? 0.652 : id === 786 ? 0.875 + 0.154 * wave : 0.92;
        const point = [targetX, 0.119 + (h - 0.119) * (2 * b - b * b), targetZ];
        if (active && (!crossover || s === 1)) ball(point, 0.119);
        if (active)
          arm(
            blend(
              [0.491, 1.114, 0.444],
              [s * targetX, h + 0.015 + 0.123 * cos(a), targetZ],
              crossover ? ease(0.5 + targetX * s * 1.7) : 1,
            ),
            [0.33, -0.16, -1],
          );
        else arm([0.491, id === 801 ? 1.16 + 0.129 * u : 1.114, 0.444]);
        if (id === 801 && s === -1)
          ball(add(world(hand, s), [0, 0.072 + 0.325 * u, 0]), 0.034, 0xcdef53);
      } else if (throwing || hold) {
        const aim = world(ballAt, s);
        aim[0] += id === 357 ? 0.1885 : 0.104;
        aim[1] -= 0.044;
        aim[2] -= 0.062;
        if (id === 357 && t >= 0.67) {
          // Let the ball rebound back into reach. Extending both arms to
          // chase it all the way to the floor makes the elbows snap straight.
          const catchPhase = ease((t - 0.71) / 0.135);
          const approach = ease((t - 0.67) / 0.04);
          aim[1] += approach * max(0, 0.924 + 0.264 * catchPhase - aim[1]);
          aim[2] += approach * min(0, 0.541 + 0.076 * catchPhase - aim[2]);
        }
        if (is(806, 811, 817) && t < 0.18) aim[1] = max(0.77, aim[1]);
        if (oneHand && s !== toLeft) arm([0.357, 1.164, 0.416]);
        else arm(aim, overhead ? [1, -0.44, -0.366] : [0.415, -1, -0.335]);
      } else if (defense) {
        arm([0.806, 1.19 + 0.125 * swing, 0.269]);
      } else if (carrier) {
        arm([
          id === 644 ? 0.23 : 0.158,
          id === 377 ? 2.044 : id === 644 ? 1.495 : id === 664 ? 1.203 : 1.346,
          0.262,
        ]);
        if (s === 1) ball([0, hand[1], hand[2]], 0.179, blue);
      } else if (s === -1 && is(352, 662, 663)) {
        fk([0.11, -1, 0.21 * c], [0.09, -1, 0.343 * c]);
      } else if (rack || high || id === 663) {
        arm([
          id === 663 ? 0.312 : 0.273,
          high ? 2.071 : 1.551,
          id === 662 ? 0.078 : id === 663 ? 0.224 : id === 660 ? 0.197 : 0.132,
        ]);
        ball(
          add(world(hand, s), [s * 0.082, id === 663 ? 0.107 : -0.075, 0]),
          0.093,
          carbon,
        );
      } else if (
        is(219, 220, 223, 351, 425, 658, 659, 665, 666, 667) &&
        !(s === -1 && is(219, 223, 659))
      ) {
        fk(
          [
            id === 665
              ? 0.276
              : id === 667
                ? 0.241
                : id === 425
                  ? 0.201
                  : 0.168,
            -1,
            0.048,
          ],
          [0.032, -1, 0.05],
        );
        const p = world(hand, s);
        if (is(666, 667)) {
          rod(
            add(p, [-0.019, -0.132, 0]),
            add(p, [0.019, -0.132, 0]),
            0.141,
            carbon,
          );
        } else if (id === 351) {
          rod(p, add(p, [0, -0.086, 0]));
          ball(add(p, [0, -0.149, 0]), 0.101, carbon);
        } else if (id === 665) {
          rod(add(p, [0, 0, -0.215]), add(p, [0, 0, 0.215]));
          if (s === 1)
            for (const z of [-0.215, 0.215])
              rod([p[0], p[1], p[2] + z], [-p[0], p[1], p[2] + z]);
        } else {
          rod(add(p, [0, 0, -0.148]), add(p, [0, 0, 0.148]), 0.018);
          for (const z of [-0.107, 0.107])
            ball(add(p, [0, 0, z]), 0.083, carbon);
        }
      } else {
        const a = (still ? 0 : c) * (running ? 0.78 : 0.411);
        fk(
          [0.093, -cos(a), sin(a)],
          [
            0.028,
            -cos(a + (running ? 1.29 : 0.633)),
            sin(a + (running ? 1.29 : 0.633)),
          ],
        );
      }
    }
    sides.push({ hip, knee, ankle, shoulder, elbow, hand, foot, turn });
  }
  const [p, other] = sides;
  // Distinguish fingertip drag from recovery with a closed fist.
  if (id === 717) {
    p.turn = PI / 2;
    other.turn = PI / 2;
  }
  if (id === 714) {
    p.wrist = 0.55 * max(0, -wave);
    other.wrist = 0.55 * max(0, wave);
  }

  if (is(710, 733))
    box([0, p.hand[1] - 0.038, p.hand[2] + 0.084], [0.337, 0.049, 0.433], blue);
  if (band) rod(p.knee, world(other.knee, -1), 0.031, blue);
  if (rope) {
    const r = reverse * phase * (double ? 2 : 1);
    let prev = p.hand;
    for (let i = 1; i <= 24; i++) {
      const k = i / 24,
        h = sin(k * PI) * (1.034 + (double ? 0.09 : 0.012) * cos(r));
      const next = add(blend(p.hand, world(other.hand, -1), k), [
        0.18 * sin(k * TAU),
        cos(r) * h,
        sin(r) * h,
      ]);
      rod(prev, next, 0.009, gold);
      prev = next;
    }
  }
  return transform(
    {
      neck,
      headTurn,
      water,
      ...p,
      other,
      props,
      root,
      pitch: lean,
      focus,
      bar: false,
      db: false,
      bench: false,
      heel: 0,
    },
    heading,
    bank,
    offset,
    twist,
  );
}
