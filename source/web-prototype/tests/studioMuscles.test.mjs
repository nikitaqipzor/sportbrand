import { test } from "node:test";
import assert from "node:assert/strict";
import { Scene, Vector3 } from "three";
import data from "../public/anatomy/athlete.json" with { type: "json" };
import db from "../app/fitness/db.json" with { type: "json" };
import { pose } from "../app/fitness/poses.mjs";
import { createAthlete } from "../app/fitness/athlete.js";
import { muscleMap, muscleNames } from "../app/fitness/muscleMap.mjs";
import { waveRopes } from "../app/fitness/waveRopes.js";

test("catalogue has valid, distinct muscle labels and complete paint masks", () => {
  const seen = new Set();
  for (const [id] of db) {
    const { focus } = pose(id, 0);
    const { primary, secondary } = muscleMap(id, focus);
    const labels = [primary, ...secondary];
    assert.equal(labels.length, new Set(labels).size);
    for (const key of labels) assert.ok(muscleNames[key], id + " / " + key);
    if (seen.has(primary)) continue;
    seen.add(primary);
    const rig = createAthlete(data, focus, false, id);
    try {
      const { color, paint, position } = rig.mesh.geometry.attributes;
      assert.equal(paint.count, position.count);
      let red = 0,
        yellow = 0;
      for (let i = 0; i < position.count; i++) {
        const r = color.getY(i),
          y = paint.getX(i);
        assert.ok(r >= 0 && r <= 1 && y >= 0 && y <= 1);
        if (r > 0.65) red++;
        if (y > 0.65 && r < 0.5) yellow++;
      }
      assert.ok(red > 10, primary + " missing");
      assert.equal(yellow > 0, secondary.length > 0);
    } finally {
      rig.dispose();
    }
  }
  assert.deepEqual(seen, new Set(Object.keys(muscleNames)));
});

test("drills with the same template can have different highlighted groups", () => {
  const map = (id) => muscleMap(id, pose(id, 0).focus);
  assert.deepEqual(map(439), {
    primary: "chest",
    secondary: ["triceps", "shoulder"],
  });
  assert.equal(map(441).primary, "triceps");
  assert.deepEqual(map(499), map(668));
  assert.equal(map(501).secondary.includes("biceps"), false);
  assert.deepEqual(map(257), { primary: "serratus", secondary: [] });
  assert.equal(map(682).primary, "foot");
  assert.equal(map(555).primary, "quad");
  assert.equal(map(553).secondary.length, 0);
});

test("continuous rope tubes follow the solver and stay above ground", () => {
  const scene = new Scene(),
    ropes = waveRopes(scene),
    v = new Vector3();
  try {
    assert.equal(scene.children.length, 2);
    for (let id = 618; id <= 627; id++) {
      for (let j = 0; j <= 20; j++) {
        const { props } = pose(id, j / 20);
        assert.equal(props.length, 36);
        ropes.update(props);
        for (const [side, mesh] of scene.children.entries()) {
          const { position, normal } = mesh.geometry.attributes;
          for (let k = 0; k < position.count; k += 3) {
            assert.ok(position.getY(k) >= -1e-6);
            assert.ok(
              Math.abs(v.fromBufferAttribute(normal, k).length() - 1) < 1e-5,
            );
          }
          for (let n = 1; n <= 18; n++) {
            const center = new Vector3();
            for (let i = 0; i < 12; i++)
              center.add(v.fromBufferAttribute(position, n * 4 * 12 + i));
            center.divideScalar(12);
            const part = props[side * 18 + n - 1];
            v.fromArray(part.b);
            v.y = Math.max(v.y, part.r);
            assert.ok(center.distanceTo(v) < 1e-5);
          }
        }
      }
    }
  } finally {
    ropes.dispose();
    scene.children.forEach((m) => m.geometry.dispose());
  }
});
