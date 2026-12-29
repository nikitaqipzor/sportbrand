import assert from "node:assert/strict";
import test from "node:test";
import * as T from "three";
import { createAthlete } from "../app/fitness/athlete.js";
import { pose } from "../app/fitness/poses.mjs";
import { recorded } from "../app/fitness/recordings.mjs";
import { orientSide } from "../app/fitness/renderScene.js";
import { studioGear } from "../app/fitness/studioGear.js";
import data from "../public/anatomy/athlete.json" with { type: "json" };

// Probe the rendered triangles independently of the fitter's crown function.
function bicycle(id) {
  const sample = (t) => recorded(id, t, pose(id, t));
  const start = sample(0);
  const rider = createAthlete(data, start.focus, false, id);
  const scene = new T.Scene(),
    material = new T.MeshBasicMaterial();
  const props = start.props.map(() => ({ visible: true, material }));
  const gear = studioGear(scene, id, start.props, props, {
    silver: material,
    iron: material,
    rubber: material,
    accent: material,
  });
  const seat = scene.getObjectByName("bike-seat-cushion");
  const index = start.props.findIndex((o) => o.size?.[0] === 0.147);
  assert.ok(seat && !props[index].visible);
  const sides = [1, -1].map((s) =>
    Object.fromEntries([
      ["s", s],
      ...["thigh", "shin", "fore", "upper", "foot"].map((n) => [
        n,
        new T.Object3D(),
      ]),
    ]),
  );
  const points = rider.mesh.geometry.attributes.position;
  const ids = [];
  for (let i = 0; i < points.count; i++) {
    if (Math.abs(points.getX(i)) < 0.17 && Math.abs(points.getY(i)) < 0.32)
      ids.push(i);
  }
  const point = new T.Vector3(),
    ray = new T.Raycaster();
  function draw(t) {
    const p = sample(t);
    const rotation = new T.Quaternion().setFromEuler(
      new T.Euler(p.pitch, p.yaw || 0, p.roll || 0),
    );
    for (const s of sides) orientSide(s, p, rotation, 1 / 30);
    rider.animate(p, sides, 1 / 30);
    gear.update(p.props);
    gear.fitSeat(rider.mesh);
    scene.updateMatrixWorld(true);
    const anchor = scene.getObjectByName("bike-seat-frame");
    assert.ok(
      anchor.position.distanceTo(new T.Vector3(...p.props[index].at)) < 1e-8,
    );
    const down = new T.Vector3(0, -1, 0).transformDirection(seat.matrixWorld);
    const inv = seat.matrixWorld.clone().invert();
    let gap = Infinity;
    for (const i of ids) {
      rider.mesh.getVertexPosition(i, point).applyMatrix4(inv);
      if (
        Math.abs(point.x) > 0.08 ||
        point.z < -0.16 ||
        point.z > 0.04 ||
        point.y > 0.08
      )
        continue;
      point.applyMatrix4(seat.matrixWorld).addScaledVector(down, -0.25);
      ray.set(point, down);
      const [hit] = ray.intersectObject(seat, false);
      if (hit) gap = Math.min(gap, hit.distance - 0.25);
    }
    return gap;
  }
  return draw;
}

test("indoor and road saddles stay under the seated rider through bends and braking", () => {
  for (const id of [250, 540, 861, 865, 876, 880, 894]) {
    const draw = bicycle(id);
    for (let i = 0; i <= 12; i++) {
      const gap = draw(i / 12);
      assert.ok(Math.abs(gap) < 0.003, id + " phase " + i + "/12 gap " + gap);
    }
  }
});

test("the seat releases standing riders and recovers after a rise", () => {
  for (const id of [860, 881, 897, 898, 907]) {
    const draw = bicycle(id);
    for (const t of [0, 0.25, 0.5, 0.75])
      assert.ok(draw(t) > 0.03, "standing " + id);
  }
  for (const id of [882, 908]) {
    const draw = bicycle(id);
    assert.ok(Math.abs(draw(0)) < 0.003, "seated " + id);
    assert.ok(draw(0.5) > 0.03, "raised " + id);
    assert.ok(Math.abs(draw(1)) < 0.003, "back on saddle " + id);
  }
});
