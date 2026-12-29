// node scripts/surface-audit.mjs [--full] [id ...]
// This is a sampled regression screen, not a clinical assessment or an
// exhaustive triangle collision check. Units in the JSON report are mm and °.
import { Vector3, Quaternion } from "three";
import { patterns } from "./technique/patterns.mjs";
import { probe } from "./anatomy/probe.mjs";

const full = process.argv.includes("--full");
function measure(id) {
  const r = probe(id);
  try {
    const steps = Math.round(r.duration * 30);
    const points = full
      ? r.vertices(/./)
      : r.vertices(/hand|foot/, 17).concat(r.vertices(/^(?!hand|foot)/, 41));
    const last = r.mesh.skeleton.bones.map(() => new Quaternion());
    const out = new Vector3(),
      q = new Quaternion();
    const handL = new Vector3(),
      handR = new Vector3();
    const peak = {
      rotation: 0,
      relativeHand: 0,
      belowZero: 0,
      belowFloor: 0,
      travel: 0,
    };
    const worst = {};
    function update(key, value, name, frame) {
      if (!Number.isFinite(value))
        throw new Error([id, name, frame, key].join(" "));
      if (value > peak[key]) {
        peak[key] = value;
        worst[key] = { name, frame };
      }
    }
    for (let frame = 0; frame <= steps; frame++) {
      const p = r.frame(frame / steps, frame ? r.duration / steps : 0);
      const other = p.other || p;
      handL.fromArray(p.hand);
      handR.set(-other.hand[0], other.hand[1], other.hand[2]);
      r.mesh.skeleton.bones.forEach((bone, j) => {
        bone.getWorldQuaternion(q).normalize();
        if (frame)
          update(
            "rotation",
            (last[j].angleTo(q) * 180) / Math.PI,
            bone.name,
            frame,
          );
        last[j].copy(q);
      });
      for (const vertex of points) {
        const { i, name, point } = vertex;
        r.mesh.getVertexPosition(i, out);
        update("belowZero", -1000 * out.y, name, frame);
        update(
          "belowFloor",
          1000 * ((p.water ? -0.48 : -0.007) - out.y),
          name,
          frame,
        );
        if (frame) update("travel", 1000 * point.distanceTo(out), name, frame);
        point.copy(out);
        if (name === "handL" || name === "handR") {
          out.sub(name === "handL" ? handL : handR);
          if (frame)
            update(
              "relativeHand",
              1000 * vertex.relative.distanceTo(out),
              name,
              frame,
            );
          (vertex.relative ??= new Vector3()).copy(out);
        }
      }
    }
    return { id, frames: steps + 1, water: !!r.sample(0).water, peak, worst };
  } finally {
    r.dispose();
  }
}

const requested = process.argv.slice(2).filter((a) => a !== "--full");
const ids = (requested.length ? requested : Object.keys(patterns)).map(Number);
if (ids.some((id) => !Object.hasOwn(patterns, id)))
  throw Error("Unknown exercise");
const results = ids.map(measure);
const limits = {
  rotation: 90,
  relativeHand: 60,
  belowFloor: 10,
  belowZero: 10,
  travel: 180,
};
const summary = {
  full,
  count: results.length,
  frames: results.reduce((n, x) => n + x.frames, 0),
};
for (const [key, limit] of Object.entries(limits))
  summary[key] = results.filter((x) => x.peak[key] > limit).map((x) => x.id);
summary.landBelowZero = results
  .filter((x) => !x.water && x.peak.belowZero > 10)
  .map((x) => x.id);
console.log(JSON.stringify({ summary, limits, results }));
