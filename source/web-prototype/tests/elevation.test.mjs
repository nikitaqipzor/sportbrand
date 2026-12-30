import assert from "node:assert/strict";
import { test } from "node:test";
import { Vector3 } from "three";
import data from "../public/anatomy/athlete.json" with { type: "json" };
import { probe } from "../scripts/anatomy/probe.mjs";

// The old surface is a stable reference across changes in tessellation.
// Also check the actual rendered triangles all the way to the upper arm,
// since a pose can simply move a pinched fold beyond the shoulder cap.
function shoulderPatch(mesh, refined) {
  const { geometry } = mesh;
  const points = [];
  const indices = refined ? geometry.index.array : data.indices;
  const count = refined
    ? geometry.attributes.position.count
    : data.positions.length / 3;
  for (let i = 0; i < count; i++) {
    const v = refined
      ? new Vector3().fromBufferAttribute(geometry.attributes.position, i)
      : new Vector3().fromArray(data.positions, 3 * i);
    const x = Math.abs(v.x);
    const d = Math.hypot(x - 0.203, v.y - 0.526, v.z);
    if (refined ? d < 0.215 && x > 0.09 && v.y < 0.618 : d < 0.13)
      points[i] = { index: i, p: v };
  }
  const a = new Vector3(),
    b = new Vector3();
  function area(u, v, w) {
    return a.subVectors(v.p, u.p).cross(b.subVectors(w.p, u.p)).length();
  }
  const faces = [];
  let reference = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const u = points[indices[i]],
      v = points[indices[i + 1]],
      w = points[indices[i + 2]];
    if (!u || !v || !w) continue;
    const initial = area(u, v, w);
    if (initial < 2e-7) continue;
    reference += initial;
    faces.push({ u, v, w, initial });
  }
  const active = points.filter(Boolean);
  assert.ok(reference > 0.01);
  return () => {
    for (const { index, p } of active) mesh.getVertexPosition(index, p);
    let small = 0,
      large = 0;
    for (const { u, v, w, initial } of faces) {
      const ratio = area(u, v, w) / initial;
      assert.ok(Number.isFinite(ratio));
      if (ratio < 0.33) small += initial;
      if (ratio > 2) large += initial;
    }
    return { compressed: small / reference, stretched: large / reference };
  };
}

for (const [id, capLimit, skinLimit] of [
  [503, 0.023, 0.02],
  [711, 0.041, 0.036],
]) {
  test(
    "elevated arm " +
      id +
      " preserves shoulder area and elbow landmarks across a cycle",
    () => {
      const rig = probe(id);
      try {
        const cap = shoulderPatch(rig.mesh, false);
        const skin = shoulderPatch(rig.mesh, true);
        const world = new Vector3(),
          elbow = new Vector3();
        for (let i = 0; i <= 100; i++) {
          const pose = rig.frame(i / 100, i ? rig.duration / 100 : 0);
          const original = cap(),
            actual = skin();
          const detail = " at " + i + "%";
          assert.ok(
            original.compressed < capLimit,
            "cap " + original.compressed + detail,
          );
          assert.ok(
            actual.compressed < skinLimit,
            "fold " + actual.compressed + detail,
          );
          assert.ok(
            actual.stretched < 0.047,
            "stretch " + actual.stretched + detail,
          );
          for (const sign of [1, -1]) {
            const side = sign === 1 ? "L" : "R";
            const p = sign === -1 && pose.other ? pose.other : pose;
            elbow.fromArray(p.elbow);
            elbow.x *= sign;
            const bone = (name) => rig.mesh.skeleton.getBoneByName(name + side);
            assert.ok(
              bone("collar").matrixWorld.determinant() > 0.5,
              "collar inversion" + detail,
            );
            bone("fore").getWorldPosition(world);
            assert.ok(world.distanceTo(elbow) < 1e-5, "elbow drift" + detail);
          }
        }
      } finally {
        rig.dispose();
      }
    },
  );
}
