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
      const outer = 0.17 - Math.max(0, y - 0.425) * 0.39;
      const edge = 0.353 + 2.8 * sq(x - 0.058) + 0.31 * Math.max(0, x - 0.106);
      return Math.min(
        (x - 0.009) * 55,
        (outer - x) * 35,
        (y - edge) * 35,
        (0.525 - 0.23 * x - y) * 34,
        (z - 0.044) * 14,
      );
    }
    case "back": {
      const lower = 0.188 + 0.78 * x + 1.07 * sq(x - 0.05);
      const lat = Math.min(
        y - lower,
        0.466 - y + x * 0.12,
        0.084 + 0.27 * (y - 0.13) - x,
      );
      const upper = Math.min(
        0.538 - y - x * 0.29,
        y - 0.27 - 0.63 * x,
        0.152 - x,
      );
      return Math.min(
        Math.max(lat, upper) * 32,
        (x - 0.012) * 40,
        (0.006 - z) * 18,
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
      const abs = Math.min(0.347 - y, 0.081 + (y - 0.25) * 0.06 - x);
      const side = Math.min(0.34 - y - x * 0.27, 0.152 - x, x - 0.09);
      return Math.min(
        Math.max(abs, side) * 39,
        (y - 0.101) * 30,
        (z - 0.022) * 16,
        (x - 0.005) * 54,
      );
    }
    case "shoulder":
      return Math.min(
        (0.355 - arm.u - Math.abs(z)) * 7,
        (x - 0.155 - 0.5 * Math.max(0, 0.46 - y)) * 30,
        (y - 0.427) * 35 + Math.max(0, arm.l * 7),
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
      const outer = oval((u - 0.39) / 0.448, (l - 0.056) / 0.075);
      const inner = oval((u - 0.565) / 0.345, (l + 0.035) / 0.06);
      const center = oval((u - 0.445) / 0.4, (l + 0.003) / 0.062);
      const blend = (a, b) =>
        Math.max(a, b) + 0.7 * sq(Math.max(0, 1 - Math.abs(a - b) / 2.8));
      return Math.min(
        1.5 * blend(outer, Math.max(inner, center)),
        (leg.f + 0.008) * 19,
        (u - 0.08) * 8,
        (u - 0.17 + 5 * l) * 9,
        (0.865 - u - 0.27 * l) * 10,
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
