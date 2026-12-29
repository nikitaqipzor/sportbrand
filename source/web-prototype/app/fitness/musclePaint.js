import { muscleMap } from "./muscleMap.mjs";
import { BufferAttribute, MathUtils } from "three";

const smooth = MathUtils.smoothstep;
const sq = (x) => x * x;
const oval = (x, y) => 1 - sq(x) - sq(y);
const width = (x) => Math.min(1, Math.max(0, x + 0.5));

// Signed fields in the bind pose, in metres. Use the actual bone axes for
// flexors/extensors. A skin weight alone would light the entire upper arm.
function field(region, x, y, z, arm, fore, leg, shin) {
  switch (region) {
    case "serratus": {
      const edge = y - 0.87 * (x - 0.126);
      const slips = Math.max(
        ...[0.233, 0.276, 0.319].map((h) =>
          oval((x - 0.138) / 0.049, (edge - h) / 0.027),
        ),
      );
      return Math.min(slips, (z - 0.008) * 22, (0.396 - y) * 28);
    }
    case "foot":
      return Math.min((z - 0.027) * 19, (0.176 - z) * 25, (-y - 0.863) * 24);
    case "hipFlexor":
      return Math.min(
        oval((x - 0.106) / 0.062, (y + 0.025) / 0.129),
        (z - 0.063) * 23,
      );
    case "chest": {
      const fold = 0.358 + 3.3 * sq(x - 0.065) + 0.55 * Math.max(0, x - 0.122);
      const clavicle = 0.53 - 0.22 * x - 0.017 * Math.exp(-sq(x / 0.042));
      return Math.min(
        (x - 0.006 - 0.31 * Math.max(0, 0.396 - y)) * 67,
        oval((x - 0.083) / 0.097, (y - 0.441 - 0.11 * (x - 0.08)) / 0.096) *
          2.1,
        (y - fold) * 45,
        (clavicle - y) * 43,
        (z - 0.039) * 19,
      );
    }
    case "back": {
      const lat = Math.min(
        y - (0.146 + 1.06 * x + 0.77 * sq(x - 0.089)),
        0.372 + 0.58 * x - y,
        0.064 + 0.37 * (y - 0.128) - x,
        x - 0.016 - 0.2 * Math.max(0, y - 0.276),
      );
      const upper = Math.min(
        0.568 - y - x * 0.56,
        y - 0.301 - 0.78 * x,
        0.151 - x,
        x - 0.006,
      );
      const blade = oval(
        (x - 0.113) / 0.059,
        (y - 0.456 + 0.16 * (x - 0.115)) / 0.042,
      );
      return Math.min(
        Math.max(lat * 54, upper * 55, 1.7 * blade),
        (-0.009 - z) * 24,
      );
    }
    case "trap":
      return Math.min(
        (y - 0.291 - x * 1.11) * 28,
        (0.597 - y - 0.44 * x) * 31,
        (0.17 - x) * 27,
        (-0.025 - z) * 24,
        (x - 0.006) * 60,
      );
    case "core": {
      const abs = Math.min(
        0.343 - y - 1.8 * sq(x - 0.041),
        0.072 + (y - 0.25) * 0.062 - x,
      );
      const side = Math.min(
        0.34 - y - x * 0.27,
        0.16 - x,
        x - 0.086,
        y - 0.115 - 0.39 * (x - 0.08),
      );
      return Math.min(
        Math.max(abs, side) * 39,
        (y - 0.101) * 30,
        (z - 0.022) * 16,
        (x - 0.005) * 54,
      );
    }
    case "shoulder":
      return Math.min(
        (0.427 - arm.u - Math.abs(z) * 1.78) * 9,
        (x - 0.149 - 0.81 * Math.max(0, 0.49 - y)) * 41,
        (y - 0.412) * 35 + Math.max(0, arm.l * 15),
      );
    case "biceps":
    case "triceps": {
      const bulge = oval((arm.u - 0.552) / 0.336, arm.l / 0.061);
      return Math.min(
        bulge * 1.4,
        ((region === "biceps" ? arm.f : -arm.f) - 0.003) * 26,
      );
    }
    case "forearm":
      return Math.min(
        (fore.u - 0.033) * 9,
        (0.81 - fore.u) * 8,
        (0.067 - Math.abs(fore.l)) * 33,
      );
    case "quad": {
      const u = leg.u,
        l = leg.l;
      const outer = oval((u - 0.43) / 0.39, (l - 0.053 + 0.018 * u) / 0.052);
      const inner = oval((u - 0.618) / 0.282, (l + 0.039) / 0.042);
      const center = oval((u - 0.442) / 0.393, (l + 0.002) / 0.048);
      return Math.min(
        1.87 * Math.max(outer, inner, center),
        (leg.f + 0.008 + 0.19 * l) * 28,
        (u - 0.137 + 0.81 * l) * 10,
      );
    }
    case "hamstring":
      return Math.min(
        oval((leg.u - 0.576) / 0.35, leg.l / 0.084) * 1.3,
        (-leg.f - 0.004) * 23,
      );
    case "adductor":
      return Math.min(
        oval((leg.u - 0.34) / 0.33, (leg.l + 0.054) / 0.052),
        (leg.f + 0.013) * 23,
      );
    case "glute":
      return Math.min(
        oval((x - 0.101 + 0.16 * y) / 0.101, (y + 0.016 - 0.23 * x) / 0.127) *
          1.5,
        (-0.003 - z) * 25,
        (x - 0.01) * 42,
      );
    case "calf":
      return Math.min(
        oval((shin.u - 0.33) / 0.302, (shin.l + 0.005) / 0.063) * 1.5,
        (-shin.f - 0.002) * 26,
      );
    default:
      return -1;
  }
}

// Derive longitudinal and radial coordinates for each limb in the A-pose.
function axes(bones, name) {
  const { head, tail } = bones.find((b) => b.name === name + "L");
  const [dx, dy, dz] = tail.map((v, k) => v - head[k]);
  const span = Math.hypot(dx, dy);
  const len2 = dx * dx + dy * dy + dz * dz;
  return (x, y, z) => {
    x -= head[0];
    y -= head[1];
    z -= head[2];
    const u = (x * dx + y * dy + z * dz) / len2;
    return { u, l: (y * dx - x * dy) / span, f: z - u * dz };
  };
}

export function paintMuscles(geometry, bones, id, focus) {
  const { primary, secondary } = muscleMap(id, focus);
  const { position, color, skinIndex, skinWeight } = geometry.attributes;
  const paint = new Float32Array(position.count);
  const [arm, fore, leg, shin] = ["upper", "fore", "thigh", "shin"].map((k) =>
    axes(bones, k),
  );
  const zones = bones.map((b) => b.name.replace(/[LR]$/, ""));
  for (let i = 0; i < position.count; i++) {
    const x = Math.abs(position.getX(i)),
      y = position.getY(i),
      z = position.getZ(i);
    const u = arm(x, y, z),
      f = fore(x, y, z),
      l = leg(x, y, z),
      s = shin(x, y, z);
    let upper = 0,
      lower = 0,
      trunk = 0;
    for (let k = 0; k < 4; k++) {
      const j = 4 * i + k,
        b = zones[skinIndex.array[j]],
        mass = skinWeight.array[j];
      if (b === "upper" || b === "fore" || b === "collar") upper += mass;
      if (b === "thigh" || b === "shin" || b === "pelvis" || b === "foot")
        lower += mass;
      if (b === "spine" || b === "torso" || b === "collar" || b === "pelvis")
        trunk += mass;
    }
    function weight(group) {
      const limb = ["biceps", "triceps", "shoulder", "forearm"].includes(group)
        ? upper
        : [
              "quad",
              "glute",
              "hamstring",
              "calf",
              "adductor",
              "foot",
              "hipFlexor",
            ].includes(group)
          ? lower
          : trunk;
      return (
        smooth(limb, 0.06, 0.49) * width(field(group, x, y, z, u, f, l, s))
      );
    }
    color.setY(i, weight(primary));
    for (const part of secondary) paint[i] = Math.max(paint[i], weight(part));
  }
  geometry.setAttribute("paint", new BufferAttribute(paint, 1));
}
