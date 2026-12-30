import { detailView } from "./detailView.js";
import { muscleMap } from "./muscleMap.mjs";
import { fitTrainers } from "./trainers.js";
import { gripPart } from "./gripParts.js";
import { studioGear, finishPlates } from "./studioGear.js";
import { waveRopes } from "./waveRopes.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { studioLights } from "./studioLights.js";
import { createAthlete, loadAthlete, handleGrips } from "./athlete.js";
export { loadAthlete };
import * as T from "three";
import { pose, angle } from "./poses.mjs";
const V = (...args) => new T.Vector3(...args),
  Y = V(0, 1, 0);
const group = (parent, x = 0, y = 0, z = 0) => {
  const g = new T.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
};
const axis = V(),
  temp = V(),
  matrix = new T.Matrix4();
export function align(o, a, b, ref) {
  o.position.fromArray(a);
  axis.fromArray(b).sub(o.position).normalize();
  const right = temp.crossVectors(axis, V(...ref));
  if (right.lengthSq() < 1e-7)
    right.crossVectors(axis, Math.abs(axis.y) < 0.9 ? Y : V(1, 0, 0));
  right.normalize();
  o.quaternion.setFromRotationMatrix(
    matrix.makeBasis(right, axis, V().crossVectors(right, axis)),
  );
}
// Parallel transport preserves axial orientation at straight joints. Correct only
// the twist component, leaving the two joint positions fixed on every frame.
export function orient(part, a, b, guide, front, delta) {
  const direction = V(...b)
    .sub(V(...a))
    .normalize();
  const strength = guide.length();
  const ref = strength > 0.055 ? guide.toArray() : front;
  if (!part.userData.oriented || delta > 0.12) {
    align(part, a, b, ref);
    part.userData.oriented = true;
    return;
  }
  part.position.fromArray(a);
  const previous = Y.clone().applyQuaternion(part.quaternion);
  part.quaternion.premultiply(
    new T.Quaternion().setFromUnitVectors(previous, direction),
  );
  const normal = V(0, 0, 1).applyQuaternion(part.quaternion);
  const target = guide
    .clone()
    .addScaledVector(direction, -guide.dot(direction));
  if (target.lengthSq() > 1e-6) {
    target.normalize();
    const twist = Math.atan2(
      direction.dot(V().crossVectors(normal, target)),
      normal.dot(target),
    );
    const amount = T.MathUtils.smoothstep(strength, 0.025, 0.28);
    const correction = T.MathUtils.clamp(
      twist * (1 - Math.exp(-delta * 18)) * amount,
      -delta * 5,
      delta * 5,
    );
    part.quaternion.premultiply(
      new T.Quaternion().setFromAxisAngle(direction, correction),
    );
  }
  part.quaternion.normalize();
}
// At extension a small lateral displacement of the knee can dominate its
// bending plane. Keep the kneecap aligned with the foot until the bend is
// large enough to supply a useful direction. Neither endpoint is displaced.
export function kneeGuide(axis, guide, forward, flexCos) {
  const weight = T.MathUtils.smoothstep(flexCos, 0.77, 0.976);
  if (!weight) return guide;
  const toe = forward.clone().addScaledVector(axis, -axis.dot(forward));
  if (toe.lengthSq() < 1e-4) return guide;
  const direction = guide.clone().normalize().lerp(toe.normalize(), weight);
  if (direction.lengthSq() < 1e-5) return toe;
  return direction.normalize();
}
// Both WebGL and the mesh audit use this exact solve, including twist history.
export function orientSide(side, p, rotation, dt) {
  const { s, thigh, shin, upper, fore, foot } = side;
  const q = s < 0 && p.other ? p.other : p;
  const { hip, knee, ankle, shoulder, elbow, hand } = q;
  const forward = V(0, 0, 1).applyQuaternion(rotation);
  forward.x *= s;
  const front = forward.toArray();
  const armDir = V(...hand)
    .sub(V(...elbow))
    .normalize();
  const armAxis = V(...elbow)
    .sub(V(...shoulder))
    .normalize();
  const biceps = armDir.addScaledVector(armAxis, -armDir.dot(armAxis));
  const legDir = V(...knee)
    .sub(V(...ankle))
    .normalize();
  const thighAxis = V(...knee)
    .sub(V(...hip))
    .normalize();
  const quad = legDir.addScaledVector(thighAxis, -legDir.dot(thighAxis));
  const tibia = V(...ankle)
    .sub(V(...knee))
    .normalize();
  const shinFront = thighAxis
    .clone()
    .addScaledVector(tibia, -thighAxis.dot(tibia));
  foot.rotation.set(
    q.foot ?? (p.heel || 0) * 5.66,
    q.footYaw || 0,
    q.footRoll || 0,
  );
  const toeAxis = V(0, 0, 1).applyQuaternion(foot.quaternion);
  const flexCos = thighAxis.dot(tibia);
  orient(
    thigh,
    hip,
    knee,
    kneeGuide(thighAxis, quad, toeAxis, flexCos),
    front,
    dt,
  );
  orient(
    shin,
    knee,
    ankle,
    kneeGuide(tibia, shinFront, toeAxis, flexCos),
    front,
    dt,
  );
  orient(upper, shoulder, elbow, biceps, front, dt);
  const foreDir = V(...hand)
    .sub(V(...elbow))
    .normalize();
  const foreFront = armAxis
    .clone()
    .negate()
    .addScaledVector(foreDir, armAxis.dot(foreDir));
  orient(fore, elbow, hand, foreFront, front, dt);
  thigh.scale.y = V(...hip).distanceTo(V(...knee)) / 0.44;
  shin.scale.y = V(...knee).distanceTo(V(...ankle)) / 0.435;
  const flex = 1 - armAxis.dot(foreDir);
  upper.scale.set(
    1 + 0.03 * flex,
    V(...shoulder).distanceTo(V(...elbow)) / 0.315,
    1 + 0.052 * flex,
  );
  fore.scale.y = V(...hand).distanceTo(V(...elbow)) / 0.35;
  return toeAxis;
}

export function studioRig(data, id, start, samplePose) {
  let closed;
  if (start.bar || start.db) closed = { 1: true, "-1": true, db: start.db };
  else {
    closed = handleGrips([
      start,
      samplePose(0.25),
      samplePose(0.5),
      samplePose(0.75),
    ]);
    if (
      start.props?.length &&
      ((id >= 618 && id <= 627) || [349, 503, 504, 505].includes(id))
    ) {
      closed[1] ??= true;
      if (id !== 349) closed[-1] ??= true;
    }
  }
  return createAthlete(data, start.focus, closed, id);
}

export function mount(
  canvas,
  overlay,
  id,
  data = null,
  samplePose = (t) => pose(id, t),
) {
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 30);
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
  });
  const ctx = overlay.getContext("2d");
  const start = samplePose(0),
    bench = start.bench;
  const material = (color, metalness = 0, roughness = 0.62) =>
    new T.MeshStandardMaterial({ color, metalness, roughness });
  const skin = material(0xc4ccd6),
    active = material(0xff542c),
    dark = material(0x292d37),
    iron = material(0x505460, 0.5, 0.4),
    silver = material(0xbac6d9, 0.55, 0.27),
    rubber = material(0x1f2229),
    accent = material(0xf97438);
  const muscle = (k) => (start.focus === k ? active : skin);
  function mesh(p, geo, m, x, y, z) {
    const o = new T.Mesh(geo, m);
    p.add(o);
    o.position.set(x, y, z);
    return o;
  }
  const sphere = new T.SphereGeometry(1, 28, 20);
  function oval(p, m, x, y, z, w, h, d) {
    const o = mesh(p, sphere, m, x, y, z);
    o.scale.set(w, h, d);
    return o;
  }
  function box(p, m, x, y, z, w, h, d) {
    const pad = mesh(
      p,
      new RoundedBoxGeometry(w, h, d, 2, Math.min(0.016, h * 0.2)),
      m,
      x,
      y,
      z,
    );
    pad.castShadow = pad.receiveShadow = true;
    return pad;
  }
  function roll(p, m, x, r, w) {
    const o = mesh(p, new T.CylinderGeometry(r, r, w, 56), m, x, 0, 0);
    o.rotation.z = Math.PI / 2;
  }
  // Smooth elliptical cross sections, each specified by height, width, depth and forward offset.

  // Blend anatomical relief into one surface per segment. Each patch specifies
  // angular centre, height, angular and vertical radii, depth, muscle, slant.
  const tinted = material(0xffffff);
  tinted.vertexColors = true;
  function shape(p, m, rows, patches = []) {
    const colors = [];
    const color = new T.Color();
    const steps = patches.length ? 10 : 4;
    const curve = new T.CatmullRomCurve3(rows.map(([y, w, d]) => V(w, y, d)));
    const points = [],
      faces = [],
      n = patches.length ? 56 : 28;
    for (let j = 0; j <= steps * (rows.length - 1); j++) {
      const v = curve.getPoint(j / (steps * (rows.length - 1))),
        i = Math.min(rows.length - 2, Math.floor(j / steps)),
        a = rows[i][3] || 0,
        b = rows[i + 1][3] || 0;
      for (let k = 0; k < n; k++) {
        const rad = (k * 2 * Math.PI) / n,
          h = j * n + k,
          l = j * n + ((k + 1) % n);
        let depth = 0,
          tint = 0;
        for (const [
          theta,
          level,
          spread,
          height,
          amplitude,
          name,
          slope = 0,
        ] of patches) {
          const dy = (v.y - level) / height;
          const dx = Math.acos(Math.cos(rad - theta - slope * dy)) / spread;
          const radius = dx * dx + dy * dy;
          const weight = Math.max(0, 1 - radius) ** 1.65;
          depth += weight * amplitude;
          if (name === start.focus)
            tint = Math.max(tint, Math.min(1, weight * 4.2));
        }
        color.copy(m.color).lerp(active.color, tint);
        colors.push(color.r, color.g, color.b);
        points.push(
          (v.x + depth) * Math.sin(rad),
          v.y,
          (v.z + depth) * Math.cos(rad) + a + (b - a) * (j / steps - i),
        );
        if (j) faces.push(h - n, l - n, h, h, l - n, l);
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(points, 3));
    if (patches.length)
      geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
    geo.setIndex(faces);
    geo.computeVertexNormals();
    return mesh(p, geo, patches.length ? tinted : m, 0, 0, 0);
  }
  const studio = studioLights(scene, renderer, !!data, start.water);
  // Soft projected contact shadows are small and independent of GPU shadow support.
  const pixels = new Uint8Array(64 * 64 * 4);
  for (let j = 0; j < 64; j++)
    for (let i = 0; i < 64; i++) {
      const alpha = Math.max(0, 1 - ((i - 31.5) ** 2 + (j - 31.5) ** 2) / 1024);
      pixels[4 * (64 * j + i) + 3] = Math.round(245 * alpha ** 2);
    }
  const falloff = new T.DataTexture(pixels, 64, 64);
  falloff.magFilter = T.LinearFilter;
  falloff.needsUpdate = true;
  const blobs = [];
  function shadow(w, d) {
    const mat = new T.MeshBasicMaterial({
      map: falloff,
      transparent: true,
      depthWrite: false,
    });
    const obj = mesh(scene, new T.PlaneGeometry(w, d), mat, 0, 0.004, 0);
    obj.rotation.x = -Math.PI / 2;
    if (start.water) obj.visible = false;
    blobs.push(mat);
    return obj;
  }
  const baseShadow = shadow(1.34, 1.93);
  const body = group(scene);
  const torso = [];
  for (const s of [-1, 1]) {
    torso.push(
      [s * 0.54, 0.515, 0.63, 0.022, 0.009, "chest", s * 0.48],
      [s * 0.17, 0.477, 0.15, 0.081, 0.008, "chest"],
      [s * 1.65, 0.386, 0.48, 0.156, 0.01, "back", s * 0.14],
      [s * 2.31, 0.475, 0.48, 0.074, 0.012, "back", s * 0.26],
      [s * 0.56, 0.45, 0.65, 0.088, 0.033, "chest", s * 0.18],
      [s * 0.97, 0.482, 0.59, 0.074, 0.021, "chest", s * 0.26],
      [s * 1.14, 0.303, 0.52, 0.139, 0.012, "core", s * 0.22],
      [s * 2.27, 0.368, 0.71, 0.19, 0.034, "back", -s * 0.32],
      [s * 2.86, 0.431, 0.39, 0.174, 0.023, "trap", -s * 0.17],
      [s * 2.87, 0.244, 0.27, 0.17, 0.013, "back"],
    );
    for (let j = 0; j < 4; j++) {
      torso.push([
        s * 0.294,
        0.346 - j * 0.059,
        0.314,
        0.043,
        0.01,
        "core",
        s * 0.035,
      ]);
      torso.push([
        s * 0.88,
        0.365 - j * 0.037,
        0.34,
        0.026,
        0.008,
        "core",
        s * 0.18,
      ]);
    }
  }
  shape(
    body,
    skin,
    [
      [0, 0.134, 0.095],
      [0.139, 0.132, 0.101],
      [0.21, 0.137, 0.097],
      [0.31, 0.161, 0.11],
      [0.387, 0.19, 0.115],
      [0.463, 0.207, 0.119],
      [0.514, 0.201, 0.103],
      [0.542, 0.166, 0.089],
      [0.574, 0.091, 0.072],
      [0.603, 0.052, 0.055],
    ],
    torso,
  );
  shape(body, dark, [
    [-0.086, 0.079, 0.065],
    [-0.04, 0.157, 0.12],
    [0.023, 0.16, 0.119],
    [0.105, 0.136, 0.106],
    [0.117, 0.13, 0.101],
  ]);
  oval(body, rubber, 0, 0.102, 0, 0.14, 0.024, 0.108);
  const head = group(body, 0, 0.598, 0);
  shape(
    body,
    skin,
    [
      [0.524, 0.098, 0.076],
      [0.566, 0.075, 0.067],
      [0.607, 0.059, 0.061],
      [0.666, 0.064, 0.067],
      [0.681, 0.059, 0.056],
    ],
    [
      [0.6, 0.601, 0.25, 0.073, 0.009, "neck", 0.39],
      [-0.6, 0.601, 0.25, 0.073, 0.009, "neck", -0.39],
    ],
  );
  const cuff = material(0x46516a);
  const seam = material(0x74849a);
  const bare =
    [213, 215, 216, 475, 580, 681, 682, 683].includes(id) ||
    (id >= 708 && id <= 783);

  shape(
    head,
    skin,
    [
      [0.037, 0.011, 0.018, 0.061],
      [0.046, 0.042, 0.039, 0.053],
      [0.067, 0.063, 0.065, 0.032],
      [0.099, 0.075, 0.088, 0.019],
      [0.132, 0.077, 0.095, 0.012],
      [0.154, 0.08, 0.103, 0.009],
      [0.199, 0.076, 0.095],
      [0.228, 0.057, 0.07],
      [0.244, 0.026, 0.035],
      [0.248, 0, 0],
    ],
    [
      [0, 0.109, 0.193, 0.037, 0.019, "nose"],
      [0, 0.131, 0.22, 0.034, 0.006, "nose"],
      [0, 0.066, 0.41, 0.011, 0.006, "face"],
      [0, 0.076, 0.39, 0.005, -0.004, "face"],
      [0, 0.058, 0.391, 0.018, 0.007, "face"],
      ...[1, -1].flatMap((s) => [
        [s * 0.43, 0.128, 0.32, 0.014, -0.009, "face"],
        [s * 0.51, 0.098, 0.35, 0.026, 0.006, "face"],
        [s * 0.95, 0.081, 0.31, 0.036, 0.007, "face"],
      ]),
      [0, 0.084, 0.41, 0.013, 0.009, "face"],
      ...[1, -1].flatMap((s) => [
        [s * 0.417, 0.146, 0.32, 0.015, 0.007, "face", s * 0.1],
        [s * 0.542, 0.101, 0.34, 0.023, 0.009, "face"],
      ]),
    ],
  );
  const sides = [];
  for (const s of [-1, 1]) {
    const side = group(scene);
    side.scale.x = s;
    oval(head, skin, s * 0.079, 0.122, -0.002, 0.009, 0.019, 0.011);
    oval(head, skin, s * 0.078, 0.12, 0, 0.012, 0.022, 0.015);
    oval(
      body,
      muscle("trap"),
      s * 0.096,
      0.553,
      -0.035,
      0.112,
      0.038,
      0.044,
    ).rotation.z = -s * 0.32;
    oval(
      body,
      muscle("glute") === active ? active : dark,
      s * 0.082,
      0.005,
      -0.067,
      0.088,
      0.094,
      0.077,
    );
    const thigh = group(side),
      shin = group(side),
      upper = group(side),
      fore = group(side),
      foot = group(side),
      grip = group(side);
    // Limb groups use local +Y toward the distal joint and +Z toward the front.
    shape(
      thigh,
      skin,
      [
        [0, 0.078, 0.09],
        [0.18, 0.086, 0.094],
        [0.33, 0.067, 0.071],
        [0.414, 0.055, 0.058],
        [0.455, 0.041, 0.043],
      ],
      [
        [0, 0.24, 0.76, 0.184, 0.023, "quad", 0.14],
        [0.76, 0.24, 0.65, 0.178, 0.021, "quad", -0.18],
        [-0.69, 0.307, 0.59, 0.114, 0.018, "quad", 0.25],
        [2.77, 0.258, 0.58, 0.177, 0.021, "hamstring"],
        [-2.62, 0.252, 0.61, 0.183, 0.024, "hamstring"],
      ],
    );
    shape(thigh, dark, [
      [-0.044, 0.082, 0.094],
      [0.01, 0.098, 0.109],
      [0.079, 0.104, 0.116],
      [0.138, 0.106, 0.123],
      [0.161, 0.105, 0.121],
      [0.165, 0.091, 0.09],
    ]);
    shape(thigh, cuff, [
      [0.149, 0.106, 0.124],
      [0.159, 0.106, 0.123],
      [0.164, 0.104, 0.12],
      [0.165, 0.097, 0.108],
    ]);
    shape(thigh, seam, [
      [0.151, 0.1064, 0.1245],
      [0.154, 0.1064, 0.1243],
    ]);
    oval(thigh, skin, 0, 0.422, 0.036, 0.036, 0.047, 0.022);
    oval(thigh, skin, 0, 0.44, 0.002, 0.054, 0.056, 0.054);
    shape(
      shin,
      skin,
      [
        [0, 0.05, 0.051],
        [0.083, 0.058, 0.062, -0.009],
        [0.16, 0.056, 0.056, -0.012],
        [0.258, 0.042, 0.047, -0.009],
        [0.34, 0.034, 0.037, -0.003],
        [0.388, 0.031, 0.033],
        [0.424, 0.036, 0.036],
        [0.451, 0.027, 0.025],
      ],
      [
        [2.69, 0.137, 0.874, 0.143, 0.026, "calf", 0.14],
        [-2.61, 0.15, 0.864, 0.15, 0.028, "calf", -0.17],
        [0.31, 0.187, 0.41, 0.202, 0.009, "shin", 0.26],
        [3.14, 0.346, 0.39, 0.09, 0.007, "calf"],
      ],
    );
    const sole = shadow(0.29, 0.55);
    const toes = [],
      arch = group(foot);
    if (bare) {
      oval(foot, skin, 0, -0.039, -0.012, 0.039, 0.052, 0.059);
      oval(arch, skin, 0, -0.041, 0.056, 0.043, 0.035, 0.09);
      oval(foot, skin, 0, -0.061, 0.114, 0.054, 0.028, 0.046);
      for (let i = 0; i < 5; i++) {
        const toe = group(foot, (i - 2) * 0.02, -0.073, 0.132);
        const l = 0.037 - i * 0.003;
        oval(toe, skin, 0, 0, l * 0.83, 0.0125 - i * 0.001, 0.015, l);
        toes.push(toe);
      }
    } else {
      const last = group(foot, 0, -0.06, 0);
      last.rotation.x = Math.PI / 2;
      shape(last, dark, [
        [-0.067, 0.005, 0.006],
        [-0.057, 0.038, 0.041, -0.008],
        [0, 0.046, 0.056, -0.018],
        [0.063, 0.047, 0.041, -0.015],
        [0.123, 0.055, 0.032, -0.003],
        [0.174, 0.048, 0.024],
        [0.201, 0.025, 0.013],
        [0.206, 0.003, 0.003],
      ]);
      shape(last, skin, [
        [-0.066, 0.012, 0.006, 0.016],
        [-0.055, 0.042, 0.012, 0.016],
        [0.025, 0.046, 0.013, 0.019],
        [0.109, 0.056, 0.012, 0.021],
        [0.173, 0.05, 0.012, 0.019],
        [0.204, 0.025, 0.009, 0.008],
        [0.208, 0.005, 0.004],
      ]);
      oval(foot, rubber, 0, -0.011, 0.003, 0.045, 0.039, 0.056);
      for (let i = 0; i < 4; i++)
        oval(
          foot,
          seam,
          0,
          -0.002 - i * 0.006,
          0.043 + i * 0.016,
          0.031,
          0.003,
          0.004,
        );
      for (const d of [-1, 1])
        oval(
          foot,
          cuff,
          d * 0.044,
          -0.042,
          0.059,
          0.004,
          0.007,
          0.046,
        ).rotation.x = 0.31;
    }

    shape(
      upper,
      skin,
      [
        [-0.071, 0, 0],
        [-0.057, 0.047, 0.045],
        [-0.021, 0.072, 0.07],
        [0.026, 0.078, 0.075],
        [0.078, 0.067, 0.068],
        [0.128, 0.056, 0.066],
        [0.19, 0.054, 0.065],
        [0.285, 0.04, 0.044],
        [0.322, 0.037, 0.04],
      ],
      [
        ...[0, 1.55, 3.14, -1.55].map((theta) => [
          theta,
          0.027,
          1.36,
          0.104,
          0.006,
          "shoulder",
        ]),
        [0.14, 0.176, 0.99, 0.134, 0.022, "biceps"],
        [-0.73, 0.177, 0.67, 0.137, 0.012, "biceps"],
        [2.89, 0.146, 1.05, 0.152, 0.022, "triceps"],
        [-2.31, 0.155, 0.83, 0.13, 0.02, "triceps"],
      ],
    );
    oval(fore, skin, 0, 0, 0, 0.042, 0.044, 0.043);
    shape(
      fore,
      skin,
      [
        [0, 0.039, 0.04],
        [0.076, 0.052, 0.052],
        [0.155, 0.043, 0.044],
        [0.273, 0.027, 0.031],
        [0.325, 0.03, 0.031],
      ],
      [
        [0.51, 0.129, 0.91, 0.158, 0.009, "forearm", -0.51],
        [-0.59, 0.12, 0.68, 0.134, 0.009, "forearm", -0.44],
        [2.33, 0.12, 1.05, 0.154, 0.009, "forearm"],
      ],
    );
    oval(grip, skin, -0.041, 0.002, -0.008, 0.019, 0.039, 0.02).rotation.x =
      0.6;
    const openPalm =
      (id === 349 && s < 0) ||
      [
        106, 465, 466, 467, 468, 469, 470, 198, 199, 200, 201, 202, 209, 210,
        295, 472, 230, 231, 232, 476, 498, 614,
      ].includes(id) ||
      (id >= 708 && id <= 783);
    oval(grip, skin, 0, -0.008, 0, 0.048, openPalm ? 0.023 : 0.041, 0.043);
    for (let f = 0; f < 4; f++) {
      const x = 0.021 * f - 0.032,
        l = [0.035, 0.038, 0.034, 0.027][f];
      if (openPalm)
        oval(grip, skin, x, -0.009, 0.031 + l * 0.77, 0.0103, 0.011, l);
      else {
        oval(grip, skin, x, 0.016, 0.022, 0.0117, 0.026, 0.021);
        oval(grip, skin, x, 0.029, -0.003, 0.011, 0.013, 0.026);
      }
    }
    if (data) grip.children.forEach((o) => (o.visible = false));
    if (start.db) {
      roll(grip, silver, 0, 0.015, 0.32);
      for (const sign of [-1, 1]) {
        roll(grip, rubber, sign * 0.117, 0.094, 0.079);
        roll(grip, iron, sign * 0.158, 0.081, 0.008);
        roll(grip, accent, sign * 0.164, 0.019, 0.007);
      }
    }
    sides.push({ s, thigh, shin, upper, fore, foot, grip, sole, toes, arch });
  }
  const athlete = data ? studioRig(data, id, start, samplePose) : null;
  const { primary } = muscleMap(id, start.focus);
  // Floor drills that load the toes or instep retain the bare foot rig.
  const shoes =
    !bare &&
    !start.water &&
    (id >= 859 ||
      ((start.bench || start.bar || start.db || start.root[1] > 0.38) &&
        Math.abs(start.pitch) < 1.57 &&
        Math.abs(start.foot || 0) < 1.11 &&
        Math.abs(start.other?.foot || 0) < 1.11 &&
        !start.headRest));
  const trainers = athlete && shoes ? fitTrainers(athlete.mesh, id) : null;
  if (athlete) {
    body.visible = false;
    for (const side of sides)
      for (const key of ["shin", "thigh", "fore", "upper", "foot"])
        side[key].visible = false;
    athlete.mesh.castShadow = athlete.mesh.receiveShadow = true;
    scene.add(athlete.mesh);
  }
  const bar = group(scene);
  if (start.bar) {
    roll(bar, silver, 0, 0.016, 2.09);
    for (const s of [-1, 1]) {
      roll(bar, iron, s * 0.408, 0.017, 0.39);
      roll(bar, silver, s * 0.403, 0.0176, 0.009);
      roll(bar, silver, s * 0.852, 0.027, 0.405);
      roll(bar, iron, s * 0.657, 0.045, 0.034);
      const r = [443, 447].includes(id) ? 0.151 : 0.222;
      roll(bar, rubber, s * 0.717, r, 0.078);
      for (const sign of [-1, 1]) {
        const x = s * (0.717 + sign * 0.04);
        roll(bar, iron, x, r * 0.91, 0.008);
        roll(bar, rubber, x, r * 0.82, 0.013);
        roll(bar, silver, x, 0.059, 0.023);
      }
      roll(bar, accent, s * 0.782, 0.041, 0.022);
      roll(bar, rubber, s * 1.056, 0.023, 0.005);
    }
    finishPlates(bar, id, { iron, silver, rubber });
  }
  if (bench) {
    box(scene, dark, 0, 0.385, -0.38, 0.302, 0.085, 1.27);
    box(scene, iron, 0, 0.31, -0.38, 0.08, 0.07, 1.18);
    for (const z of [0.125, -0.88]) {
      box(scene, iron, 0, 0.17, z, 0.072, 0.31, 0.073);
      box(scene, iron, 0, 0.033, z, 0.59, 0.066, 0.085);
    }
  }
  const plates = bar.children.filter((o) => Math.abs(o.position.x) > 0.65);
  const fade = rubber.clone();
  fade.transparent = true;
  fade.opacity = 0.075;
  fade.depthWrite = false;
  for (const o of plates) o.userData.solid = o.material;

  const palette = new Map();
  const ropes =
    id >= 618 && id <= 627 && start.props?.length === 36
      ? waveRopes(scene)
      : null;
  if (ropes) {
    for (const end of [start.props[17].b, start.props[35].b]) {
      const [x, y, z] = end;
      box(scene, iron, x, y / 2, z, 0.105, y, 0.115);
      box(scene, rubber, x, 0.007, z, 0.14, 0.014, 0.15);
      const ring = mesh(
        scene,
        new T.TorusGeometry(0.041, 0.012, 10, 24),
        silver,
        x,
        y,
        z,
      );
      ring.castShadow = true;
    }
  }
  const props = (ropes ? [] : start.props || []).map(
    ({ type, color = 0x738197, size }) => {
      if (!palette.has(color)) palette.set(color, material(color, 0.18));
      const geo =
        type === "rod"
          ? new T.CylinderGeometry(1, 1, 1, 16)
          : type === "ball"
            ? sphere
            : new RoundedBoxGeometry(
                ...size,
                1,
                Math.min(0.015, 0.22 * Math.min(...size)),
              );
      return mesh(scene, geo, palette.get(color), 0, 0, 0);
    },
  );
  for (const part of [...bar.children, ...props])
    part.castShadow = part.receiveShadow = true;
  const gear = studioGear(scene, id, start.props, props, {
    iron,
    silver,
    rubber,
    accent,
  });
  // Let the user inspect the back, without changing the support geometry.
  const backrest =
    id === 26
      ? props[
          start.props?.findIndex((o) => o.type === "box" && o.size[1] === 0.62)
        ]
      : null;
  const padMaterial = backrest?.material;
  const points = [];
  function sample(a, r = 0.09) {
    points.push([V(...a), r]);
  }
  for (let i = 0; i <= 20; i++) {
    const p = samplePose(i / 20);
    trainers?.sample(p);
    if (p.headRest)
      sample([p.headRest[0], p.headRest[1], p.headRest[2] - 0.11], 0.128);
    else
      sample(
        V(0, 0.775, 0)
          .applyEuler(new T.Euler(p.pitch, p.yaw || 0, p.roll || 0))
          .add(V(...p.root))
          .toArray(),
        0.128,
      );
    for (const sign of [-1, 1]) {
      const side = sign < 0 && p.other ? p.other : p;
      for (const key of ["hip", "knee", "ankle", "shoulder", "elbow", "hand"]) {
        const [x, y, z] = side[key];
        sample(
          [x * sign, y, z],
          key === "ankle"
            ? 0.184
            : key !== "hand"
              ? 0.102
              : p.db
                ? 0.188
                : [136, 137, 293, 546, 563].includes(id)
                  ? 0.156
                  : 0.102,
        );
      }
      if (p.bar) sample([sign * 1.025, p.hand[1], p.hand[2]], 0.103);
    }
    for (const o of p.props || []) {
      if (o.type === "rod") {
        sample(o.a, o.r);
        sample(o.b, o.r);
      } else if (o.type === "box") {
        const rot = new T.Euler(o.pitch || 0, o.yaw || 0, o.roll || 0);
        for (let mask = 0; mask < 8; mask++) {
          const corner = V(
            ...o.size.map((d, j) => d * (mask & (1 << j) ? 0.5 : -0.5)),
          );
          sample(
            corner
              .applyEuler(rot)
              .add(V(...o.at))
              .toArray(),
            0.02,
          );
        }
      } else sample(o.at, o.r);
    }
  }
  const target = V();
  let priorAz, priorEl, rangeX, rangeY;
  function fit(az, el) {
    if (az === priorAz && el === priorEl) return;
    priorAz = az;
    priorEl = el;
    const right = V(Math.cos(az), 0, -Math.sin(az));
    const up = V(
      -Math.sin(az) * Math.sin(el),
      Math.cos(el),
      -Math.cos(az) * Math.sin(el),
    );
    function bounds(axis) {
      let lo = Infinity,
        hi = -Infinity;
      for (const [v, r] of points) {
        const d = v.dot(axis);
        lo = Math.min(lo, d - r);
        hi = Math.max(hi, d + r);
      }
      target.addScaledVector(axis, (hi + lo) / 2);
      return hi - lo;
    }
    target.set(0, 0, 0);
    rangeX = bounds(right);
    rangeY = bounds(up);
  }
  let lastTime;
  function draw(
    time,
    az,
    el,
    zoom,
    show,
    detail = false,
    duration = 4200,
    muscleMode = 2,
  ) {
    const gap = Math.abs(time - (lastTime ?? time));
    const dt = (Math.min(gap, 1 - gap) * duration) / 1000;
    lastTime = time;
    const p = samplePose(time);
    const visibleSide = Math.sin(az) < 0 && p.other ? p.other : p;
    const { hip, knee, ankle, shoulder, elbow, hand } = visibleSide;
    body.position.fromArray(p.root);
    body.rotation.set(p.pitch, p.yaw || 0, p.roll || 0);
    baseShadow.position.set(p.root[0], 0.003, p.root[2]);
    baseShadow.material.opacity = Math.max(0, 0.32 - p.root[1] * 0.14);
    body.scale.z = 1 + (p.breath || 0);
    head.rotation.set(p.neck || 0, p.headTurn || 0, p.headTilt || 0);
    for (const side of sides) {
      const { s, foot, grip, sole, toes, arch } = side;
      const q = s < 0 && p.other ? p.other : p;
      const { ankle, hand } = q;
      const toeAxis = orientSide(side, p, body.quaternion, dt);
      grip.position.fromArray(hand);
      if (id === 349 && s < 0)
        grip.position.y -= 0.017 * (1 - Math.min(1, (hand[1] - 0.048) * 5));
      grip.rotation.set(q.wrist || 0, q.turn || 0, 0);
      foot.position.fromArray(ankle);
      sole.position.set(
        s * (ankle[0] + toeAxis.x * 0.06),
        0.005,
        ankle[2] + toeAxis.z * 0.06,
      );
      sole.rotation.z = s * (q.footYaw || 0);
      const lowPoint = ankle[1] + Math.min(-0.04 * toeAxis.y, 0.19 * toeAxis.y);
      sole.material.opacity =
        0.64 * (1 - T.MathUtils.smoothstep(lowPoint, 0.065, 0.25));
      arch.position.y = (q.arch ?? p.arch ?? 0) * 0.019;
      toes.forEach(
        (toe, i) =>
          (toe.rotation.x = i
            ? (q.toe ?? p.toe ?? 0)
            : (q.bigToe ?? p.bigToe ?? 0)),
      );
    }
    ropes?.update(p.props);
    gear?.update(p.props, p);
    for (let i = 0; i < props.length; i++) {
      const o = props[i],
        info = gripPart(id, p, i);
      if (!o.visible) continue;
      if (info.type === "rod") {
        const a = V(...info.a),
          b = V(...info.b),
          d = b.clone().sub(a);
        o.position.copy(a).lerp(b, 0.5);
        o.scale.set(info.r, d.length(), info.r);
        o.quaternion.setFromUnitVectors(Y, d.normalize());
      } else {
        o.position.fromArray(info.at);
        if (info.type === "box") {
          const [x, y, z] = start.props[i].size;
          o.scale.set(info.size[0] / x, info.size[1] / y, info.size[2] / z);
        } else o.scale.setScalar(info.r);
        o.rotation.set(info.pitch || 0, info.yaw || 0, info.roll || 0);
      }
    }
    if (backrest)
      backrest.material =
        detail === "muscle" && Math.cos(az) < -0.18 ? fade : padMaterial;
    const sight = Math.sin(az) * Math.cos(el);
    for (const o of plates)
      o.material =
        o.position.x * sight > 0 && Math.abs(sight) > 0.86
          ? fade
          : o.userData.solid;
    bar.position.set(0, hand[1], hand[2]);
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(window.devicePixelRatio, 2);
    if (
      canvas.width !== Math.floor(w * dpr) ||
      canvas.height !== Math.floor(h * dpr)
    ) {
      renderer.setPixelRatio(dpr);
      renderer.setSize(w, h, false);
      overlay.width = canvas.width;
      overlay.height = canvas.height;
    }
    fit(az, el);
    const header = show && !detail ? 36 : 0;
    const usableHeight = Math.max(h * 0.65, h - header);
    const focusView =
      typeof detail === "string"
        ? detailView(p, primary, detail, athlete?.gripSide, id, gear?.bellCenters)
        : null;
    const span = focusView
      ? (Math.max(0.88, h / w) * focusView.width) / zoom
      : detail
        ? Math.max(0.61, (0.87 * h) / w) / zoom
        : (Math.max((rangeY * h) / usableHeight, (rangeX * h) / w) * 1.075) /
          zoom;
    camera.top = (span / 2) * (1 + header / h);
    camera.bottom = camera.top - span;
    camera.right = (span * w) / h / 2;
    camera.left = -camera.right;
    const center = focusView?.center ?? (detail ? V(0, 0.156, 0.07) : target);
    camera.position
      .copy(center)
      .addScaledVector(
        V(
          Math.sin(az) * Math.cos(el),
          Math.sin(el),
          Math.cos(az) * Math.cos(el),
        ),
        6,
      );
    camera.lookAt(center);
    camera.updateProjectionMatrix();
    if (athlete) {
      athlete.intensity.value = muscleMode;
      athlete.animate(p, sides, dt);
      gear?.fitSeat?.(athlete.mesh);
    }
    studio.rotate(az);
    renderer.render(scene, camera);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (!show || detail) return;
    const project = (a) => {
      const v = V(a[0] * (Math.sin(az) < 0 ? -1 : 1), a[1], a[2]).project(
        camera,
      );
      return [((1 + v.x) * w) / 2, ((1 - v.y) * h) / 2];
    };
    const nodes = [hand, elbow, shoulder, hip, knee, ankle].map(project);
    ctx.strokeStyle = "rgba(255,255,255,0.74)";
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    nodes.forEach((q) => ctx.lineTo(...q));
    ctx.stroke();
    for (const [index, q] of nodes.entries()) {
      ctx.beginPath();
      ctx.arc(...q, 3.1, 0, Math.PI * 2);
      ctx.fillStyle = index === 4 ? "#4ce1d2" : "#ff652c";
      ctx.fill();
      ctx.stroke();
    }
    // A fixed readout above the fitted scene avoids crossing the hands,
    // head or weights and prevents labels swapping sides during rotation.
    function tag(centerX, label, value, color) {
      const width = Math.min(106, w / 2 - 6);
      ctx.fillStyle = "#111720";
      ctx.beginPath();
      ctx.roundRect(centerX - width / 2, 5, width, 26, 8);
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = color;
      ctx.stroke();
      ctx.font = "600 12px system-ui";
      ctx.textAlign = "center";
      ctx.fillStyle = "#fff";
      ctx.fillText(label + " " + value + "°", centerX, 22, width - 8);
    }
    const spacing = Math.min(58, w / 4);
    tag(w / 2 - spacing, "Локоть", angle(shoulder, elbow, hand), "#ff834d");
    tag(w / 2 + spacing, "Колено", angle(hip, knee, ankle), "#4ce1d2");
  }
  return {
    draw,
    gripSide: athlete?.gripSide || 0,
    dispose() {
      trainers?.dispose();
      athlete?.dispose();
      scene.traverse((o) => o.geometry?.dispose());
      studio.dispose();
      ropes?.dispose();
      blobs.forEach((m) => m.dispose());
      falloff.dispose();
      cuff.dispose();
      seam.dispose();
      [skin, active, dark, iron, silver, rubber, accent].forEach((m) =>
        m.dispose(),
      );
      palette.forEach((m) => m.dispose());
      tinted.dispose();
      fade.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
