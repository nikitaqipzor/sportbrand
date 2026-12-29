import { Vector3 } from "three";

// Known rigid handles and their radii in metres. The T-bar rows use the
// separate cross-grip only. Ropes, straps and structural bars are excluded.
const radius = {
  6: 0.023,
  22: 0.028,
  23: 0.028,
  24: 0.028,
  25: 0.018,
  654: 0.018,
  28: 0.025,
  32: 0.025,
  33: 0.025,
  34: 0.025,
  35: 0.025,
  55: 0.025,
  43: 0.021,
  205: 0.013,
  206: 0.013,
  541: 0.02,
};
const halfGrip = 0.055;

// Extend only the free end beyond a palm on the existing axis. An axle with
// a hand at either end needs both extensions, a one-arm machine only one.
export function gripPart(id, pose, i) {
  const rod = pose.props[i];
  if (
    rod.type !== "rod" ||
    !radius[id] ||
    rod.r !== radius[id] ||
    pose.bar ||
    pose.db
  )
    return rod;
  const a = new Vector3(...rod.a),
    b = new Vector3(...rod.b);
  const axis = b.clone().sub(a),
    length = axis.length();
  if (length < 0.09) return rod;
  axis.normalize();
  let start = 0,
    end = 0;
  for (const side of [1, -1]) {
    const q = side < 0 && pose.other ? pose.other : pose;
    const hand = new Vector3(side * q.hand[0], q.hand[1], q.hand[2]).sub(a);
    const u = hand.dot(axis);
    if (
      u < -0.001 ||
      u > length + 0.001 ||
      hand.addScaledVector(axis, -u).lengthSq() > 1e-6
    )
      continue;
    start = Math.max(start, halfGrip - u);
    end = Math.max(end, halfGrip - (length - u));
  }
  if (start < 1e-6 && end < 1e-6) return rod;
  return {
    ...rod,
    a: start > 1e-6 ? a.addScaledVector(axis, -start).toArray() : rod.a,
    b: end > 1e-6 ? b.addScaledVector(axis, end).toArray() : rod.b,
  };
}
