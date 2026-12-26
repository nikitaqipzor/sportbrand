import test from "node:test";
import assert from "node:assert/strict";
import { Object3D, Vector3 } from "three";
import data from "../public/anatomy/athlete.json" with { type: "json" };
import { createAthlete } from "../app/fitness/athlete.js";
import { align } from "../app/fitness/renderScene.js";
import { pose } from "../app/fitness/poses.mjs";
import { recorded } from "../app/fitness/recordings.mjs";

// Measure the actual posed mesh. Checking the ankle centre alone misses
// penetration of the toes when the foot rotates towards the floor.
test("floor drills keep the skinned feet on the mat or raised by the intended support", (context) => {
  const rig = createAthlete(data, "core");
  context.after(() => rig.dispose());
  const sides = [1, -1].map((s) => ({
    s,
    upper: new Object3D(),
    fore: new Object3D(),
    thigh: new Object3D(),
    shin: new Object3D(),
    foot: new Object3D(),
  }));
  const vertices = [];
  for (let i = 0; i < data.positions.length / 3; i++) {
    if (data.bones[data.skinIndices[4 * i]].name.startsWith("foot"))
      vertices.push(i);
  }
  assert.ok(vertices.length > 0);
  const out = new Vector3();
  const grounded = [
    143, 144, 160, 198, 199, 200, 201, 202, 203, 204, 205, 206, 207, 208, 209,
    210, 211, 212, 213, 215, 216, 230, 231, 232, 261, 262, 263, 267, 295, 345,
    374, 375, 383, 384, 385, 472, 474, 475, 476, 477, 520, 528, 529, 612, 614,
  ];
  // Knee-supported side plank, Copenhagen planks, stability ball and TRX.
  // Their feet must clear the floor instead of being pulled down to it.
  const raised = [214, 217, 218, 381, 382, 386, 495, 496, 497, 498];
  for (const id of [...grounded, ...raised]) {
    for (let n = 0; n <= 24; n++) {
      const t = n / 24;
      const p = recorded(id, t, pose(id, t));
      for (const side of sides) {
        const q = side.s < 0 ? p.other : p;
        for (const [k, a, b] of [
          ["upper", "shoulder", "elbow"],
          ["fore", "elbow", "hand"],
          ["thigh", "hip", "knee"],
          ["shin", "knee", "ankle"],
        ])
          align(side[k], q[a], q[b], [0, 0, 1]);
        side.foot.rotation.set(q.foot || 0, q.footYaw || 0, q.footRoll || 0);
      }
      rig.animate(p, sides);
      let floor = Infinity;
      for (const i of vertices) {
        rig.mesh.getVertexPosition(i, out);
        floor = Math.min(floor, out.y);
      }
      const message = `#${id} at phase ${t}: lowest foot vertex ${floor * 1000} mm`;
      assert.ok(Number.isFinite(floor), message);
      if (raised.includes(id)) assert.ok(floor >= 0.04, message);
      // Allow 1 mm of mesh tolerance and less than 1 cm of visible clearance.
      else assert.ok(floor >= -0.001 && floor < 0.01, message);
    }
  }
});
