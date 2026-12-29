import test from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import data from "../public/anatomy/athlete.json" with { type: "json" };
import { createAthlete, handleGrips } from "../app/fitness/athlete.js";
import { powerGrip } from "../app/fitness/grasp.js";
import { probe } from "../scripts/anatomy/probe.mjs";

const v = (...values) => new Vector3(...values);
function cylinder(p, s, grip, side) {
  if (p.db) {
    const d = v(1, 0, 0).applyQuaternion(side.grip.quaternion);
    d.x *= s;
    const q = s < 0 && p.other ? p.other : p;
    return { at: v(q.hand[0] * s, q.hand[1], q.hand[2]), axis: d, r: 0.015 };
  }
  if (p.bar)
    return { at: v(0, p.hand[1], p.hand[2]), axis: v(1, 0, 0), r: 0.017 };
  const { a, b, r } = p.props[grip.i];
  return {
    at: v(...a),
    axis: v(...b)
      .sub(v(...a))
      .normalize(),
    r,
  };
}

test("closed hands wrap the actual handle, including edges between contact points", () => {
  for (const id of [1, 19, 96, 327, 349, 396, 426, 439, 503, 505, 876]) {
    const rig = probe(id);
    try {
      const grips = handleGrips([0, 0.25, 0.5, 0.75].map(rig.sample));
      const indices = rig.mesh.geometry.index.array;
      const contacts = rig.vertices(/^hand/);
      const byIndex = [];
      for (const pt of contacts) byIndex[pt.i] = pt.point;
      const edges = [];
      for (let j = 0; j < indices.length; j++) {
        const i = indices[j],
          k = indices[j % 3 === 2 ? j - 2 : j + 1];
        if (i < k && byIndex[i] && byIndex[k]) edges.push([i, k]);
      }
      const edge = v(),
        closest = v();
      for (let f = 0; f <= 12; f++) {
        const p = rig.frame(f / 12);
        for (const side of rig.sides) {
          const s = side.s;
          if (id === 349 && s < 0) continue;
          const { at, axis, r } = cylinder(p, s, grips[s], side);
          const suffix = s > 0 ? "L" : "R";
          const name = "hand" + suffix;
          for (const pt of contacts)
            if (pt.name === name)
              rig.mesh
                .getVertexPosition(pt.i, pt.point)
                .sub(at)
                .projectOnPlane(axis);
          let min = Infinity;
          for (const [i, k] of edges) {
            if (rig.names[i] !== name) continue;
            edge.subVectors(byIndex[k], byIndex[i]);
            const t = Math.min(
              1,
              Math.max(0, -byIndex[i].dot(edge) / (edge.lengthSq() || 1)),
            );
            min = Math.min(
              min,
              closest.copy(byIndex[i]).addScaledVector(edge, t).length() - r,
            );
          }
          assert.ok(
            min > -0.001 && min < 0.001,
            id + " " + suffix + " handle gap " + min,
          );
          for (const chain of data.fingers[suffix]) {
            let gap = Infinity;
            for (const { blend } of chain)
              for (let j = 0; j < blend.length; j += 2)
                if (blend[j + 1] > 0.45)
                  gap = Math.min(gap, byIndex[blend[j]].length() - r);
            assert.ok(gap < 0.003, id + " floating finger " + gap);
          }
        }
      }
    } finally {
      rig.dispose();
    }
  }
});

test("the distal thumb stays tucked around the grip across handle sizes", () => {
  for (const radius of [
    0.012, 0.014, 0.015, 0.016, 0.017, 0.019, 0.022, 0.026, 0.032,
  ]) {
    const rig = createAthlete(
      data,
      "chest",
      { 1: { radius }, [-1]: { radius } },
      1,
    );
    try {
      const { position } = rig.mesh.geometry.attributes;
      for (const s of [1, -1]) {
        const g = powerGrip(data, new Float32Array(data.positions), s, radius);
        const { blend } = data.fingers[s > 0 ? "L" : "R"][0][2];
        let nearest = Infinity;
        for (let k = 0; k < blend.length; k += 2) {
          if (blend[k + 1] <= 0.55) continue;
          const gap =
            v()
              .fromBufferAttribute(position, blend[k])
              .sub(g.center)
              .projectOnPlane(g.across)
              .length() - radius;
          nearest = Math.min(nearest, gap);
        }
        // On a thin shaft the other fingertips occupy the space between
        // the pad and the shaft. On a thick one the pad can touch it.
        assert.ok(
          nearest >= 0 && nearest < 0.014,
          s + " thumb at radius " + radius + " gap " + nearest,
        );
      }
    } finally {
      rig.dispose();
    }
  }
});
