import { MathUtils, Quaternion, Vector3 } from "three";
const vec = (...v) => new Vector3(...v);

// The reference frame follows the row of knuckles. Its origin is the centre
// of the cylinder in the curled palm, displaced from the open hand landmark.
export function powerGrip(data, vertices, sign, radius) {
  const side = sign > 0 ? "L" : "R";
  const chains = data.fingers[side];
  const { head, tail } = data.bones.find((b) => b.name === "hand" + side);
  const wrist = vec(...head);
  const z = vec(...chains[4][0].root)
    .sub(vec(...chains[1][0].root))
    .normalize();
  const x = vec(...tail)
    .sub(wrist)
    .cross(z)
    .normalize()
    .multiplyScalar(sign);
  const y = vec().crossVectors(z, x).multiplyScalar(sign);
  const center = vec(...tail)
    .addScaledVector(x, -radius - 0.019)
    .addScaledVector(y, 0.022);
  const tip = vec(),
    src = vec(),
    delta = vec(),
    rel = vec();
  const turn = new Quaternion();
  // Thinner handles let the fingertips curl underneath. Make room for the
  // distal pad of the thumb while keeping its base against the shaft.
  const narrow = 1 - MathUtils.smoothstep(radius, 0.012, 0.017);
  for (const [finger, chain] of chains.entries()) {
    const joint = vec(...chain[0].root);
    for (const [link, { root, end, blend }] of chain.entries()) {
      const base = vec(...root);
      const from = vec(...end).sub(base);
      const length = from.length();
      rel.subVectors(joint, center);
      if (finger === 0) {
        // Thumb opposition, crossing under the index and middle finger pads.
        const [u, v, w] = [
          [radius, -radius - 0.011, -0.041],
          [-radius - 0.008, -radius - 0.016 - 0.005 * narrow, -0.028],
          [-radius - 0.017 - 0.009 * narrow, 0.002, -0.031],
        ][link];
        tip
          .copy(center)
          .addScaledVector(x, u)
          .addScaledVector(y, v)
          .addScaledVector(z, w);
      } else {
        // Each link is a chord of the wrap. Preserve its measured length and
        // allow the last phalanx to reach farther under a narrow handle.
        const u = rel.dot(x),
          v = rel.dot(y);
        const span = Math.hypot(u, v);
        const r = radius + [0.018, 0.014, 0.01][link];
        const arc = Math.acos(
          MathUtils.clamp(
            (span * span + r * r - length * length) / (2 * r * span),
            -1,
            1,
          ),
        );
        const a = Math.atan2(v, u) + arc;
        tip
          .copy(center)
          .addScaledVector(x, Math.cos(a) * r)
          .addScaledVector(y, Math.sin(a) * r)
          .addScaledVector(z, rel.dot(z));
      }
      const to = tip.sub(joint).normalize();
      turn.setFromUnitVectors(from.normalize(), to);
      for (let k = 0; k < blend.length; k += 2) {
        const i = blend[k] * 3,
          w = blend[k + 1];
        src.fromArray(data.positions, i);
        delta.copy(src).sub(base).applyQuaternion(turn).add(joint).sub(src);
        vertices[i] += delta.x * w;
        vertices[i + 1] += delta.y * w;
        vertices[i + 2] += delta.z * w;
      }
      joint.addScaledVector(to, length);
    }
  }
  const arm = center.clone().sub(wrist);
  const offset = arm.dot(z);
  return { dir: arm.projectOnPlane(z), across: z, offset, center, radius };
}

// Midpoints round the small joints and allow contact on the inside of a
// curved finger even where the original palm had 20 mm wide triangles.
export function fitPalms(geometry, grips) {
  const { position: pos, normal } = geometry.attributes;
  const idx = geometry.index.array;
  const contacts = new Map(),
    pairs = [];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      g = grips[Math.sign(x)];
    if (!g || Math.abs(x) < 0.45) continue;
    const p = vec().fromBufferAttribute(pos, i);
    const d = p.clone().sub(g.center);
    if (
      Math.abs(d.dot(g.across)) > 0.082 ||
      d.projectOnPlane(g.across).length() > 0.083
    )
      continue;
    contacts.set(i, { i, g, p, d, sum: vec(), n: 0 });
  }
  for (let j = 0; j < idx.length; j++) {
    const a = contacts.get(idx[j]);
    if (!a) continue;
    const b = contacts.get(idx[j % 3 === 2 ? j - 2 : j + 1]);
    if (!b) continue;
    a.sum.add(b.p);
    a.n++;
    if (a.i < b.i) pairs.push([a, b]);
  }
  for (const a of contacts.values()) {
    const { g, d, p, sum, n } = a;
    if (n)
      p.lerp(
        sum.multiplyScalar(1 / n),
        0.41 * (1 - MathUtils.smoothstep(d.length(), 0.06, 0.082)),
      );
    d.copy(p).sub(g.center).projectOnPlane(g.across);
    const dist = d.length();
    if (dist < g.radius + 0.00035 && dist > 1e-7) {
      p.addScaledVector(d, (g.radius + 0.00035) / dist - 1);
      d.setLength(g.radius + 0.00035);
    }
  }
  // Project the closest point of each chord as well as its endpoints.
  // A vertex-only test misses the middle of wide palm edges.
  const edge = vec(),
    q = vec();
  for (const [a, b] of pairs) {
    edge.subVectors(b.d, a.d);
    const t = -a.d.dot(edge) / edge.lengthSq();
    if (!(t > 0 && t < 1)) continue;
    q.copy(a.d).addScaledVector(edge, t);
    const dist = q.length();
    if (dist < a.g.radius + 0.0001 && dist > 1e-7) {
      q.multiplyScalar((a.g.radius + 0.0001) / dist - 1);
      for (const v of [a, b]) {
        v.p.add(q);
        v.d.add(q);
      }
    }
  }
  for (const { p, i } of contacts.values()) pos.setXYZ(i, p.x, p.y, p.z);
  const rest = normal.array.slice();
  geometry.computeVertexNormals();
  for (const i of contacts.keys()) {
    rest[3 * i] = normal.getX(i);
    rest[3 * i + 1] = normal.getY(i);
    rest[3 * i + 2] = normal.getZ(i);
  }
  normal.array.set(rest);
}
