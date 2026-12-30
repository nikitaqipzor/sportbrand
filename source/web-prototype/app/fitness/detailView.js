import { Vector3 } from "three";

// Track the same landmarks on every frame. The view width stays constant
// over a repetition and the orbit never jumps to the opposite hand.
const focusAreas = {
  chest: ["hip", "shoulder", 0.82, 0.85],
  shoulder: ["hip", "shoulder", 0.92, 0.94],
  trap: ["hip", "shoulder", 0.89, 0.84],
  back: ["hip", "shoulder", 0.69, 0.9],
  core: ["hip", "shoulder", 0.46, 0.79],
  serratus: ["hip", "shoulder", 0.63, 0.78],
  glute: ["hip", "knee", 0.13, 0.84],
  hipFlexor: ["hip", "knee", 0.19, 0.84],
  quad: ["hip", "knee", 0.54, 0.89],
  hamstring: ["hip", "knee", 0.5, 0.89],
  adductor: ["hip", "knee", 0.5, 0.91],
  calf: ["knee", "ankle", 0.56, 0.79],
  foot: ["knee", "ankle", 0.94, 0.68],
  biceps: ["shoulder", "elbow", 0.56, 0.66, true],
  triceps: ["shoulder", "elbow", 0.56, 0.66, true],
  forearm: ["elbow", "hand", 0.48, 0.67, true],
};

export function detailView(p, primary, mode, gripSide, id, bellCenters) {
  const side = gripSide || 1;
  function joint(name, one) {
    const a = p[name];
    const b = (p.other || p)[name];
    if (!one)
      return new Vector3(
        (a[0] - b[0]) / 2,
        (a[1] + b[1]) / 2,
        (a[2] + b[2]) / 2,
      );
    return side === 1 ? new Vector3(...a) : new Vector3(-b[0], b[1], b[2]);
  }
  if (mode === "hand" && gripSide) {
    // The cast rolls around the grip. Track its actual centre, not the old
    // placeholder sphere. Fixed framing keeps the shot steady through a rep.
    if (bellCenters?.length) {
      const horns = [327, 330, 331, 332, 333].includes(id);
      const cast = bellCenters[gripSide === -1 ? 1 : 0] ?? bellCenters[0];
      return {
        center: joint("hand", !horns).lerp(cast, 0.51),
        width: horns ? 0.48 : 0.505,
      };
    }
    if ([19, 327, 330, 331, 332, 333].includes(id))
      return { center: joint("hand", false), width: 0.4 };
    return {
      center: joint("hand", true).lerp(joint("elbow", true), 0.065),
      width: p.db ? 0.49 : 0.375,
    };
  }
  const [a, b, ratio, width, one] = focusAreas[primary] || focusAreas.core;
  return { center: joint(a, one).lerp(joint(b, one), ratio), width };
}
