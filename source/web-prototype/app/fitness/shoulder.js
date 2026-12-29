import {
  BufferAttribute,
  MathUtils,
  Vector3,
  Quaternion,
  Matrix4,
} from "three";
const { smoothstep, lerp } = MathUtils;

// Keep the biceps and elbow on the original motion. Transfer the cap of
// the deltoid to the shoulder girdle and blend over the proximal humerus.
// Only replace influences that were already on the upper arm or clavicle.
export function bindShoulders(geometry, bones) {
  const { position, skinIndex, skinWeight } = geometry.attributes;
  const ids = Object.fromEntries(bones.map((b, i) => [b.name, i]));
  for (let i = 0; i < position.count; i++) {
    const x = Math.abs(position.getX(i)),
      y = position.getY(i);
    if (x > 0.38 || y < 0.29 || y > 0.65) continue;
    const side = position.getX(i) < 0 ? "R" : "L";
    const arm = ids["upper" + side],
      joint = ids["collar" + side];
    const items = new Map();
    function add(key, weight) {
      if (weight > 0) items.set(key, (items.get(key) || 0) + weight);
    }
    let amount = 0,
      affected = false;
    for (let j = 4 * i; j < 4 * i + 4; j++) {
      const b = skinIndex.array[j],
        w = skinWeight.array[j];
      if (!w) continue;
      if (b === arm) {
        amount += w;
        affected = true;
      } else if (b === ids.collarL || b === ids.collarR) {
        add(ids.torso, w);
        affected = true;
      } else add(b, w);
    }
    if (!affected) continue;
    if (amount > 0) {
      const t = (x - 0.203) * 0.657 - (y - 0.526) * 0.754;
      const ramp = smoothstep(x + 0.1 * (y - 0.526), 0.145, 0.277);
      const blend =
        0.9 * smoothstep(y, 0.31, 0.36) * (1 - smoothstep(x, 0.31, 0.37));
      const total = lerp(amount, ramp, blend);
      const original = [...items.values()].reduce((a, b) => a + b, 0);
      if (original > 0)
        for (const [b, w] of items) items.set(b, (w * (1 - total)) / original);
      else add(ids.torso, 1 - total);
      const distal = smoothstep(t, 0.057, 0.225);
      add(arm, total * distal);
      add(joint, total * (1 - distal));
    }
    const entries = [...items].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const sum = entries.reduce((s, e) => s + e[1], 0);
    for (let k = 0; k < 4; k++) {
      skinIndex.array[i * 4 + k] = entries[k]?.[0] ?? 0;
      skinWeight.array[i * 4 + k] = (entries[k]?.[1] ?? 0) / sum;
    }
  }
}

// Counter the loss of deltoid volume on overhead and forward reaches.
// Work relative to the thorax, including on the bench or in the pool.
export function supportShoulder(
  collar,
  upper,
  shoulder,
  elbow,
  rotation,
  sign,
  dt,
  contactLift = 0,
) {
  const dir = elbow.clone().sub(shoulder);
  const rel = dir
    .clone()
    .normalize()
    .applyQuaternion(rotation.clone().invert());
  const up = smoothstep(rel.y, -0.25, 0.8),
    reach = smoothstep(rel.z, 0.2, 0.9);
  const shift = new Vector3(
    sign * (0.012 * up + 0.016 * reach),
    0.047 * up,
    0.017 * reach,
  ).applyQuaternion(rotation);
  // On the mat the supported deltoid compresses upwards in world space.
  shift.y += contactLift;
  dir.sub(shift);
  const axis = upper.dir.clone().normalize();
  const from = axis.clone().applyQuaternion(rotation);
  const to = dir.clone().normalize();
  const swing = new Quaternion()
    .setFromUnitVectors(from, to)
    .multiply(rotation);
  const twist = new Quaternion().setFromRotationMatrix(upper.world).normalize();
  // Fade out the twist near the ambiguity between clockwise and anticlockwise.
  swing.slerp(twist, 0.12 * smoothstep(Math.abs(twist.dot(swing)), 0, 0.32));
  if (collar.rotation && dt <= 0.12)
    swing.copy(collar.rotation.rotateTowards(swing, dt * 12));
  collar.rotation = swing;
  collar.world.compose(
    shoulder.clone().add(shift),
    swing,
    new Vector3(1, 1, 1),
  );
  // Shorten along the humerus only. Keep the original collar bind transform
  // so the elbow, hand, overlay and measured pose use their own landmarks.
  const stretch = dir.length() / upper.length - 1;
  const adjust = new Matrix4();
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++)
      adjust.elements[4 * i + j] +=
        stretch * axis.getComponent(i) * axis.getComponent(j);
  const offset = collar.origin.clone().sub(upper.origin);
  collar.world
    .multiply(adjust)
    .multiply(new Matrix4().makeTranslation(offset.x, offset.y, offset.z));
  return up;
}

// Blend the trapezius up into the elevated clavicle and allow the inner
// deltoid to compress against the upper arm at the top of a reach.
export function shoulderShapes(geometry) {
  const { position, normal } = geometry.attributes;
  geometry.morphTargetsRelative = true;
  geometry.morphAttributes.position = [1, -1].map((s) => {
    const shape = new BufferAttribute(new Float32Array(position.count * 3), 3);
    for (let i = 0; i < position.count; i++) {
      const x = s * position.getX(i),
        y = position.getY(i),
        z = position.getZ(i);
      if (x < 0.048 || x > 0.394 || y < 0.35 || y > 0.63) continue;
      const trap =
        smoothstep(x, 0.064, 0.211) *
        (1 - smoothstep(x, 0.2, 0.29)) *
        smoothstep(y, 0.442, 0.567) *
        (1 - smoothstep(y, 0.605, 0.63));
      const cap =
        smoothstep(x, 0.211, 0.28) *
        (1 - smoothstep(x, 0.295, 0.394)) *
        smoothstep(y, 0.38, 0.526);
      shape.setXYZ(
        i,
        s *
          ((0.008 + 0.014 * smoothstep(x, 0.145, 0.224)) * trap - 0.009 * cap),
        0.032 * trap - 0.014 * cap,
        -0.08 * z * cap,
      );
    }
    return shape;
  });
  // Use the difference between the neutral and elevated surface normals.
  // This preserves the relief detail on the unaffected skin and on clothing.
  const saved = normal.array.slice();
  geometry.computeVertexNormals();
  const neutral = normal.array.slice();
  geometry.morphAttributes.normal = geometry.morphAttributes.position.map(
    (shape) => {
      const elevated = position.clone();
      for (let i = 0; i < elevated.array.length; i++)
        elevated.array[i] += shape.array[i];
      geometry.setAttribute("position", elevated);
      geometry.computeVertexNormals();
      const delta = normal.clone();
      for (let i = 0; i < delta.array.length; i++) delta.array[i] -= neutral[i];
      return delta;
    },
  );
  geometry.setAttribute("position", position);
  normal.array.set(saved);
}
