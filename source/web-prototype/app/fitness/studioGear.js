import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { bikeSeat, seatClamp } from "./bikeSeat.js";

const V = (...xyz) => new T.Vector3(...xyz);
const half = Math.PI / 2;

// Batch rigid components by finish. Scene disposal owns the resulting meshes,
// and all finishes are borrowed from the existing studio palette.
function part(parent, material, ...pieces) {
  const geometry = pieces.length === 1 ? pieces[0] : mergeGeometries(pieces);
  const obj = new T.Mesh(geometry, material);
  obj.castShadow = obj.receiveShadow = true;
  parent.add(obj);
  return obj;
}
const ring = (r, tube) => new T.TorusGeometry(r, tube, 8, 64);
const cylinder = (r, depth, sides = 32) =>
  new T.CylinderGeometry(r, r, depth, sides);
const pad = (w, h, d) => new RoundedBoxGeometry(w, h, d, 2, 0.008);

// One continuous cast handle, with straight sections at the hand targets.
// Its endpoints are buried inside the bell, away from the opening.
function bellHandle(horns, width, height, offset, radius) {
  const w = width,
    top = height;
  // Keep at least 48 mm of straight horn above the centre of the palm.
  // A larger bend cuts across the inside of the index finger.
  const bend = horns ? 0.026 : 0.022;
  const x = w - bend;
  const path = new T.CurvePath();
  let p = V(-0.049, 0.031, 0);
  function to(next, a, b) {
    path.add(
      a ? new T.CubicBezierCurve3(p, a, b, next) : new T.LineCurve3(p, next),
    );
    p = next;
  }
  const lower = horns ? 0.093 : 0.076;
  const z = offset * 0.52;
  to(V(-w, lower, z), V(-0.066, 0.055, 0), V(-w, 0.056, z));
  to(V(-w, top - bend, offset));
  to(
    V(-x, top, offset),
    V(-w, top - bend * 0.45, offset),
    V(-x - bend * 0.55, top, offset),
  );
  to(V(x, top, offset));
  to(
    V(w, top - bend, offset),
    V(x + bend * 0.55, top, offset),
    V(w, top - bend * 0.45, offset),
  );
  to(V(w, lower, z));
  to(V(0.049, 0.031, 0), V(w, 0.056, z), V(0.066, 0.055, 0));
  return new T.TubeGeometry(path, 64, radius, 16);
}

function bell(scene, data, index, handle, horns, { rubber, iron, accent }, id) {
  const model = new T.Group();
  const center = data[index].at;
  const width = (handle.b[0] - handle.a[0]) / 2;
  const height = handle.b[1] - center[1],
    offset = handle.b[2] - center[2];
  const grip = bellHandle(horns, width, height, offset, handle.r);
  const profile = [
    [0, -0.094],
    [0.055, -0.094],
    [0.06, -0.093],
    [0.062, -0.09],
    [0.062, -0.086],
    [0.076, -0.073],
    [0.089, -0.055],
    [0.098, -0.032],
    [0.101, -0.008],
    [0.099, 0.015],
    [0.093, 0.034],
    [0.083, 0.049],
    [0.068, 0.059],
    [0.048, 0.066],
    [0, 0.068],
  ];
  const cast = new T.LatheGeometry(
    profile.map(([r, y]) => new T.Vector2(r, y)),
    48,
  );
  const bezel = cylinder(0.037, 0.012, 40)
    .rotateX(half)
    .translate(0, -0.009, 0.096);
  part(model, rubber, cast, bezel);
  part(
    model,
    iron,
    grip,
    ring(0.033, 0.0027).translate(0, -0.009, 0.102),
    ring(0.06, 0.002).rotateX(half).translate(0, -0.09, 0),
  );
  part(model, accent, ring(0.024, 0.0018).translate(0, -0.009, 0.102));
  model.position.fromArray(center);
  scene.add(model);
  const rack = [328, 329, 337, 338, 339, 340, 341, 342, 346].includes(id);
  if (!rack)
    return {
      center: model.position,
      move: (props) => model.position.fromArray(props[index].at),
    };

  // In the front rack each bell rolls independently about the straight
  // handle. The bell's local down axis clears the forearm at approximately
  // 60 degrees to its projection onto the handle's normal plane.
  // Move the entire casting as a rigid body, leaving the hand IK untouched.
  const pivot = V(0, height, offset);
  const rotated = V();
  function move(props, pose) {
    const arm = center[0] < 0 && pose?.other ? pose.other : pose;
    model.position.fromArray(props[index].at);
    if (!arm) {
      model.rotation.x = 0;
      return;
    }
    const { hand, elbow, knee } = arm;
    const raised = hand[1] - elbow[1];
    const tilt = Math.atan2(hand[2] - elbow[2], raised);
    // The offset handle sits slightly closer when the elbow flares. Release
    // smoothly as the arm drops to avoid a flip across atan2's branch cut.
    const flare = offset
      ? 0.035 * T.MathUtils.smoothstep(Math.abs(elbow[0] - hand[0]), 0.13, 0.23)
      : 0;
    // The snatch passes through a more extended wrist on the turnover.
    const clearance = Math.PI / 3 + (id === 342 ? 0.018 : 0);
    const roll = Math.min(0, tilt - clearance + flare);
    model.rotation.x = roll * T.MathUtils.smoothstep(raised, -0.12, 0.12);
    // At the bottom of the clean and press, the bell swings in front of
    // the knee before the handle rises into the rack.
    if (id === 338)
      model.rotation.x -=
        0.8 * (1 - T.MathUtils.smoothstep(hand[1] - knee[1], 0.16, 0.55));
    rotated.copy(pivot).applyQuaternion(model.quaternion);
    model.position.add(pivot).sub(rotated);
  }
  return { center: model.position, move };
}

// Local XY is the rolling plane. Two consecutive spokes give the moving
// basis, including the bank, steering and exact non-uniform crank phase.
function wheel({ rubber, iron, silver }) {
  const model = new T.Group();
  part(model, rubber, ring(0.303, 0.023));
  const rim = new T.LatheGeometry(
    [
      [0.263, -0.008],
      [0.28, -0.016],
      [0.294, -0.016],
      [0.294, 0.016],
      [0.28, 0.016],
      [0.263, 0.008],
      [0.263, -0.008],
    ].map(([r, y]) => new T.Vector2(r, y)),
    64,
  ).rotateX(half);
  part(model, iron, rim, cylinder(0.024, 0.095).rotateX(half));
  const spokes = Array.from({ length: 12 }, (_, i) =>
    cylinder(0.0021, 0.26, 6)
      .translate(0, 0.137, 0)
      .rotateZ((i * Math.PI) / 6),
  );
  part(
    model,
    silver,
    ...spokes,
    ring(0.291, 0.0021).translate(0, 0, 0.016),
    ring(0.291, 0.0021).translate(0, 0, -0.016),
    cylinder(0.014, 0.104, 10).rotateX(half),
  );
  return model;
}

// In the bicycle frame, +X points forward and +Z points to the rider's right.
// The paired stays clear the tyre. Only the cranks turn with the spokes.
function drivetrain(frame, crank, data, props, rods, { silver, iron, rubber }) {
  const point = (xyz) => frame.worldToLocal(V(...xyz));
  const axle = point(data[30].b);
  const side = [-1, 1];
  const stays = side.flatMap((s) =>
    [30, 61, 62].map((i) => {
      const rod = data[i],
        a = point(rod.a),
        b = point(rod.b);
      a.z = s * 0.047;
      if (i === 30) b.z = s * 0.04;
      if (i === 62) b.lerp(axle, seatClamp);
      const path = new T.CubicBezierCurve3(
        a,
        a.clone().lerp(b, 0.42).setZ(a.z),
        a.clone().lerp(b, 0.85).setZ(a.z),
        b,
      );
      return new T.TubeGeometry(path, 12, rod.r * 0.73, 12);
    }),
  );
  part(frame, props[30].material, ...stays);
  for (const i of [30, 61, 62]) props[i].visible = false;
  const bar = point(data[68].a);
  part(
    frame,
    rubber,
    ...side.map((s) =>
      cylinder(0.023, 0.131)
        .rotateX(half)
        .translate(bar.x, bar.y, s * (bar.z - 0.064)),
    ),
  );
  const drive = 0.066,
    sprocket = 0.038,
    chainring = 0.088;
  const slope = Math.acos((sprocket - chainring) / axle.length());
  const chain = side.map((s) => {
    const v = axle
      .clone()
      .normalize()
      .applyAxisAngle(V(0, 0, 1), s * slope);
    const a = v.clone().multiplyScalar(sprocket).setZ(drive);
    const b = v.multiplyScalar(chainring).add(axle).setZ(drive);
    return new T.TubeGeometry(new T.LineCurve3(a, b), 1, 0.004, 8);
  });
  part(
    frame,
    iron,
    ...chain,
    cylinder(sprocket, 0.012).rotateX(half).translate(0, 0, drive),
    cylinder(0.013, 0.094)
      .rotateX(half)
      .translate(0, 0, drive / 2),
  );
  for (const i of rods) props[i].visible = false;
  const pedal = point(data[rods[0]].b).sub(axle);
  const reach = Math.hypot(pedal.x, pedal.y);
  part(
    crank,
    iron,
    cylinder(0.032, 0.17).rotateX(half),
    ring(chainring, 0.007).translate(0, 0, drive),
    ...side.map((s) =>
      cylinder(0.014, reach, 12)
        .rotateZ(half)
        .translate((s * reach) / 2, 0, -s * 0.084),
    ),
  );
  part(
    crank,
    silver,
    cylinder(0.014, 0.18, 6).rotateX(half),
    ...side.map((s) =>
      cylinder(0.012, 0.058)
        .rotateX(half)
        .translate(s * reach, 0, s * pedal.z * 0.81),
    ),
    ...Array.from({ length: 5 }, (_, i) =>
      cylinder(0.007, chainring, 8)
        .translate(0, chainring / 2, drive)
        .rotateZ(i * Math.PI * 0.4),
    ),
  );
}

function wheels(scene, initial, props, palette) {
  // Keep the original props if a future bicycle layout changes the anchors.
  const rods = [];
  initial.forEach((o, i) => {
    if (o.r === 0.019 && initial[i + 1]?.type === "box") rods.push(i);
  });
  if (
    rods.length !== 2 ||
    initial[66]?.type !== "box" ||
    initial[68]?.type !== "rod" ||
    ![0, 1, 6, 30, 31, 32, 37, 61, 62].every((i) => initial[i]?.type === "rod")
  )
    return null;
  const back = wheel(palette),
    front = back.clone(),
    frame = new T.Group(),
    crank = new T.Group();
  scene.add(back, front, frame, crank);
  const x = V(),
    y = V(),
    z = V(),
    basis = new T.Matrix4();
  // Each wheel is a run of 24 chords and six spokes followed by its fork.
  for (const start of [0, 31])
    for (let i = start; i < start + 30; i++) props[i].visible = false;
  function align(model, center, first, second) {
    model.position.fromArray(center);
    x.fromArray(first).sub(model.position).normalize();
    y.fromArray(second).sub(model.position);
    z.crossVectors(x, y).normalize();
    y.crossVectors(z, x);
    model.quaternion.setFromRotationMatrix(basis.makeBasis(x, y, z));
  }
  function update(data) {
    align(back, data[1].a, data[1].b, data[6].b);
    align(front, data[32].a, data[32].b, data[37].b);
    align(frame, data[1].a, data[0].a, data[0].b);
    crank.position.fromArray(data[30].b);
    crank.quaternion.copy(back.quaternion);
  }
  update(initial);
  drivetrain(frame, crank, initial, props, rods, palette);
  return { update };
}

function pressFrame(scene, data, props, { iron, silver, rubber, accent }) {
  const side = [-1, 1];
  const back = data[3];
  const post = V(0, 0, -0.066)
    .applyAxisAngle(V(1, 0, 0), back.pitch)
    .add(V(...back.at));
  const length = (post.y - 0.052) / Math.cos(back.pitch);
  part(
    scene,
    iron,
    ...side.map((s) =>
      pad(0.092, 0.058, 0.59).translate(s * 0.475, 0.048, -0.2),
    ),
    pad(0.95, 0.056, 0.076).translate(0, 0.048, -0.376),
    pad(0.075, 0.056, 0.36).translate(0, 0.048, -0.211),
    pad(0.064, length, 0.054)
      .translate(0, -length / 2, 0)
      .rotateX(back.pitch)
      .translate(...post.toArray()),
  );
  part(
    scene,
    rubber,
    ...side.flatMap((s) =>
      [-0.45, 0.05].map((z) =>
        pad(0.106, 0.038, 0.098).translate(s * 0.475, 0.019, z),
      ),
    ),
  );
  part(
    scene,
    iron,
    ...side.map((s) =>
      cylinder(0.061, 0.084)
        .rotateZ(half)
        .translate(s * 0.475, 1.61, 0.112),
    ),
  );
  part(
    scene,
    silver,
    ...side.map((s) =>
      cylinder(0.021, 0.105, 6)
        .rotateZ(half)
        .translate(s * 0.475, 1.61, 0.112),
    ),
  );
  part(
    scene,
    accent,
    ...side.map((s) =>
      ring(0.041, 0.004)
        .rotateY(half)
        .translate(s * 0.517, 1.61, 0.112),
    ),
  );
  for (const [i, o] of data.entries()) {
    if (o.r === 0.035) props[i].material = iron;
    if (o.r === 0.018 || o.r === 0.02) props[i].material = rubber;
  }
}

// The host cylinder already follows the sleeve axis and size. Use its
// unit coordinates so both metal inserts stay within the audited plate.
function rowPlate(plate, { iron, silver, rubber, accent }) {
  plate.geometry.dispose();
  plate.geometry = cylinder(1, 0.89, 64);
  plate.material = rubber;
  const lip = (radius, thickness, h) =>
    ring(radius, thickness).rotateX(half).translate(0, h, 0);
  const ridges = [],
    nuts = [];
  for (const side of [1, -1]) {
    ridges.push(
      lip(0.936, 0.042, 0.445 * side),
      lip(0.722, 0.018, 0.446 * side),
      lip(0.285, 0.026, 0.446 * side),
    );
    for (let j = 0; j < 6; j++) {
      const a = (j * Math.PI) / 3;
      nuts.push(
        cylinder(0.032, 0.03, 6).translate(
          Math.cos(a) * 0.367,
          0.454 * side,
          Math.sin(a) * 0.367,
        ),
      );
    }
  }
  part(plate, iron, ...ridges, cylinder(0.121, 1));
  part(plate, silver, ...nuts, cylinder(0.218, 0.942));
  part(plate, accent, lip(0.17, 0.021, 0.473));
}
export function studioGear(scene, id, data, props, palette) {
  if (!data?.length || !props.length) return null;
  for (const [i, part] of data.entries())
    if (part.plate) rowPlate(props[i], palette);
  if ([1, 2, 3, 4, 5, 7].includes(id) && data[3]?.type === "box")
    pressFrame(scene, data, props, palette);
  if ((id >= 859 && id <= 918) || id === 250 || id === 540) {
    const drive =
      data[0].r === 0.023 && data[37]?.r === 0.004
        ? wheels(scene, data, props, palette)
        : null;
    const seat = bikeSeat(scene, data, props, palette, part);
    if (!drive || !seat) return drive || seat;
    return {
      update(frame) {
        drive.update(frame);
        seat.update(frame);
      },
      fitSeat: seat.fitSeat,
    };
  }
  if (id < 323 || id > 346) return null;
  const updates = [];
  for (const [i, o] of data.entries()) {
    if (o.type !== "ball" || (o.r !== 0.101 && o.r !== 0.099)) continue;
    const horns = data[i + 1]?.r === 0.016;
    const count = horns ? 6 : o.r === 0.099 ? 4 : 3;
    const handle = data[i + (horns ? 1 : count - 1)];
    if (
      !data[i + count - 1] ||
      handle?.type !== "rod" ||
      handle.b[0] <= handle.a[0]
    )
      continue;
    updates.push(bell(scene, data, i, handle, horns, palette, id));
    for (let j = i; j < i + count; j++) props[j].visible = false;
  }
  return updates.length
    ? {
        bellCenters: updates.map(({ center }) => center),
        update(frame, pose) {
          for (const bell of updates) bell.move(frame, pose);
        },
      }
    : null;
}

// Keep every added mesh directly under the bar at its plate's signed x.
// Side-on transparency is selected by renderScene from this coordinate.
export function finishPlates(bar, id, { iron, silver }) {
  const r = [443, 447].includes(id) ? 0.151 : 0.222;
  const faces = [-1, 1];
  const ridges = faces.flatMap((s) => [
    ring(0.945 * r, 0.003)
      .rotateY(half)
      .translate(s * 0.039, 0, 0),
    ring(0.745 * r, 0.003)
      .rotateY(half)
      .translate(s * 0.046, 0, 0),
    ring(0.068, 0.004)
      .rotateY(half)
      .translate(s * 0.046, 0, 0),
  ]);
  const bolts = Array.from({ length: 6 }, (_, i) =>
    cylinder(0.005, 0.107, 6)
      .rotateZ(half)
      .translate(0, 0.046, 0)
      .rotateX((i * Math.PI) / 3),
  );
  const ridge = part(bar, iron, ...ridges),
    bolt = part(bar, silver, ...bolts);
  ridge.position.x = bolt.position.x = 0.717;
  for (const mesh of [ridge, bolt]) {
    const copy = mesh.clone();
    copy.position.x = -0.717;
    bar.add(copy);
  }
}
