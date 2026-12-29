import * as T from "three";

const V = (...p) => new T.Vector3(...p);
const up = V(0, 1, 0);
export const seatClamp = 0.245;
const base = -0.024;
// Longitudinal position, half-width and crown above the frame datum, metres.
// The wings support the pelvis and the short nose leaves the thigh path open.
const profile = [
  [-0.151, 0, 0.035],
  [-0.149, 0.02, 0.038],
  [-0.141, 0.043, 0.041],
  [-0.126, 0.064, 0.043],
  [-0.095, 0.075, 0.042],
  [-0.073, 0.065, 0.034],
  [-0.058, 0.048, 0.028],
  [-0.045, 0.033, 0.025],
  [-0.032, 0.022, 0.022],
  [-0.022, 0.017, 0.02],
  [-0.011, 0.016, 0.018],
  [0.004, 0.013, 0.015],
  [0.018, 0.01, 0.009],
  [0.03, 0.007, 0.004],
  [0.034, 0, 0],
];
function crown(y, u, x) {
  return y - 0.014 * u ** 4 - 0.005 * Math.exp(-10000 * x * x);
}

function cover() {
  const points = [],
    indices = [];
  const n = 24,
    stride = n + 11;
  for (const [z, w, h] of profile) {
    const first = points.length / 3;
    for (let i = 0; i <= n; i++) {
      const u = (i * 2) / n - 1,
        x = w * u;
      points.push(x, crown(h, u, x) - base, z);
    }
    const side = crown(h, 1, w) - base;
    const skirt = 0.031 * T.MathUtils.smoothstep(-z, 0.061, 0.156);
    const band = side - skirt;
    for (const s of [1, -1]) {
      const edge = [
        [1.025, 0.68],
        [1.008, 0.27],
        [0.976, 0.15],
        [0.993, 0.11],
        [0.895, 0],
      ];
      for (const [u, v] of s > 0 ? edge : edge.reverse())
        points.push(w * s * u, skirt + v * band, z);
    }
    if (!first) continue;
    for (let j = 0; j < stride; j++) {
      const a = first + j,
        b = first + ((j + 1) % stride);
      indices.push(a - stride, a, b - stride, b - stride, a, b);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

function tube(a, b, r) {
  const d = b.clone().sub(a);
  const mid = a.clone().lerp(b, 0.5);
  return new T.CylinderGeometry(r, r, d.length(), 20)
    .applyQuaternion(new T.Quaternion().setFromUnitVectors(up, d.normalize()))
    .translate(mid.x, mid.y, mid.z);
}

// Bind-space prefilter only. Contact is evaluated on the actual deformed
// surface in the current frame, never on the pelvis pivot or the camera.
function candidates(mesh) {
  const p = mesh.geometry.attributes.position,
    vertices = [];
  for (let i = 0; i < p.count; i++) {
    if (Math.abs(p.getX(i)) < 0.11 && p.getY(i) > -0.25 && p.getY(i) < 0.1)
      vertices.push(i);
  }
  return vertices;
}

function surface(x, z) {
  if (Math.abs(x) > 0.077 || z <= profile[0][0] || z >= profile.at(-1)[0])
    return -Infinity;
  let i = 1;
  while (z > profile[i][0]) i++;
  const a = profile[i - 1],
    b = profile[i],
    t = (z - a[0]) / (b[0] - a[0]);
  const width = a[1] + (b[1] - a[1]) * t;
  if (Math.abs(x) > width) return -Infinity;
  return crown(a[2] + (b[2] - a[2]) * t, x / width, x);
}

export function bikeSeat(scene, data, props, { iron, silver, rubber }, part) {
  const index = data.findIndex(
    (o) => o.type === "box" && o.size[0] === 0.147 && o.size[2] === 0.238,
  );
  if (index < 4 || data[index - 3]?.r !== 0.027 || data[index - 4]?.r !== 0.017)
    return null;
  const frame = new T.Group(),
    sprung = new T.Group();
  frame.name = "bike-seat-frame";
  sprung.name = "bike-seat-post";
  scene.add(frame);
  frame.add(sprung);
  function update(frameData) {
    const seat = frameData[index];
    frame.position.fromArray(seat.at);
    frame.rotation.set(seat.pitch || 0, seat.yaw || 0, seat.roll || 0);
  }
  update(data);
  const crank = frame.worldToLocal(V(...data[index - 3].b));
  const joint = crank.clone().multiplyScalar(seatClamp);
  const outer = [tube(crank, joint, 0.027)];
  if (props[index - 4].visible) {
    const rear = frame.worldToLocal(V(...data[index - 4].a));
    outer.push(tube(rear, joint, 0.017));
    props[index - 4].visible = false;
  }
  part(frame, props[index - 3].material, ...outer);
  props[index - 3].visible = props[index].visible = false;
  part(
    frame,
    iron,
    tube(joint, V(0, joint.y, -0.017), 0.022),
    tube(V(0, -0.186, -0.017), V(0, -0.099, -0.017), 0.021),
    tube(V(0, -0.108, -0.017), V(0, -0.098, -0.017), 0.024),
  );
  part(
    sprung,
    silver,
    tube(V(0, -0.13, -0.017), V(0, -0.038, -0.017), 0.015),
    ...[-1, 1].map(
      (s) =>
        new T.TubeGeometry(
          new T.CatmullRomCurve3([
            V(s * 0.038, base + 0.026, -0.115),
            V(s * 0.024, -0.042, -0.06),
            V(s * 0.017, -0.042, -0.017),
            V(s * 0.006, base + 0.003, 0.014),
          ]),
          16,
          0.004,
          8,
        ),
    ),
  );
  part(
    sprung,
    iron,
    tube(V(-0.026, -0.042, -0.017), V(0.026, -0.042, -0.017), 0.009),
  );
  const pad = part(sprung, rubber, cover());
  pad.name = "bike-seat-cushion";
  pad.position.y = base;

  const inv = new T.Matrix4(),
    p = V();
  let ids, samples;
  function fitSeat(mesh) {
    if (!ids) {
      ids = candidates(mesh);
      samples = new Float32Array(ids.length * 2);
    }
    frame.updateWorldMatrix(true, false);
    inv.copy(frame.matrixWorld).invert().multiply(mesh.matrixWorld);
    let count = 0,
      nearest = Infinity;
    for (const i of ids) {
      mesh.getVertexPosition(i, p).applyMatrix4(inv);
      const h = surface(p.x, p.z);
      if (!Number.isFinite(h)) continue;
      samples[count++] = p.y - base;
      samples[count++] = h - base;
      nearest = Math.min(nearest, p.y - h);
    }
    // The foam takes small changes. The sliding post has limited travel
    // so standing riders separate from the saddle without pulling it up.
    const scale = T.MathUtils.clamp(1 + nearest / 0.044, 0.69, 1.22);
    let travel = Infinity;
    for (let i = 0; i < count; i += 2)
      travel = Math.min(travel, samples[i] - scale * samples[i + 1]);
    pad.scale.y = scale;
    sprung.position.y = T.MathUtils.clamp(travel + 0.0008, -0.052, 0.011);
  }
  return { update, fitSeat };
}
