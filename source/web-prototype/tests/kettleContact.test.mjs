import assert from "node:assert/strict";
import test from "node:test";
import { Group, Matrix4, MeshBasicMaterial, Vector3 } from "three";
import { studioGear } from "../app/fitness/studioGear.js";
import { probe } from "../scripts/anatomy/probe.mjs";

// Use the actual merged meshes. The cast is a lathe with 48 facets. Its
// continuous swept profile is a conservative envelope of the triangle skin.
// For the handle, the opposing samples of each ring give its centreline.
function surfaces(bell, radius) {
  const cast = bell.children[0].geometry.attributes.position;
  const profile = [];
  for (let i = 0; i < cast.count; i++) {
    const r = Math.hypot(cast.getX(i), cast.getZ(i));
    profile.push([r, cast.getY(i)]);
    if (i > 0 && r === 0) break;
  }
  assert.ok(profile.length > 10 && profile.at(-1)[0] === 0);
  const tube = bell.children[1].geometry.attributes.position;
  const points = [];
  for (let i = 0; i <= 64; i++) {
    const a = new Vector3().fromBufferAttribute(tube, i * 17);
    const b = new Vector3().fromBufferAttribute(tube, i * 17 + 8);
    assert.ok(Math.abs(a.distanceTo(b) - 2 * radius) < 1e-6);
    points.push(a.lerp(b, 0.5));
  }
  const segments = points.slice(1).map((p, i) => {
    const step = p.clone().sub(points[i]);
    return { a: points[i], step, lengthSq: step.lengthSq() };
  });
  return { bell, profile, segments, inverse: new Matrix4() };
}

function castGap(point, profile) {
  const radius = Math.hypot(point.x, point.z);
  let inside = false,
    best = Infinity;
  for (let i = 1; i < profile.length; i++) {
    const [r, y] = profile[i - 1];
    const dx = profile[i][0] - r,
      dy = profile[i][1] - y;
    const x = radius - r,
      h = point.y - y;
    if (h >= 0 && h < dy && x * dy <= h * dx) inside = true;
    const t = Math.max(0, Math.min(1, (x * dx + h * dy) / (dx * dx + dy * dy)));
    best = Math.min(best, (x - t * dx) ** 2 + (h - t * dy) ** 2);
  }
  return (inside ? -1 : 1) * Math.sqrt(best);
}

function handleGap(point, segments, radius) {
  let best = Infinity;
  for (const { a, step, lengthSq } of segments) {
    const x = point.x - a.x,
      y = point.y - a.y,
      z = point.z - a.z;
    const t = Math.max(
      0,
      Math.min(1, (x * step.x + y * step.y + z * step.z) / lengthSq),
    );
    best = Math.min(
      best,
      (x - t * step.x) ** 2 + (y - t * step.y) ** 2 + (z - t * step.z) ** 2,
    );
  }
  return Math.sqrt(best) - radius;
}

function measure(id, steps) {
  const rig = probe(id);
  const scene = new Group(),
    material = new MeshBasicMaterial();
  const props = rig.sample(0).props;
  const gear = studioGear(
    scene,
    id,
    props,
    props.map(() => ({ visible: true })),
    {
      rubber: material,
      iron: material,
      accent: material,
    },
  );
  const offset = props[0].r === 0.099;
  const radius = offset ? 0.014 : 0.016;
  const bells = scene.children.map((bell) => surfaces(bell, radius));
  const rows = [];
  const horns = [327, 330, 331, 332, 333].includes(id);
  const hands = horns || id === 329 ? ["L", "R"] : ["L"];
  const arms = rig.vertices(
    hands.length === 2 ? /^(hand|fore)/ : /^(hand|fore)L/,
  );
  if (id === 338) arms.push(...rig.vertices(/^(thigh|shin)L/));
  try {
    assert.equal(bells.length, id === 329 ? 2 : 1);
    for (let frame = 0; frame <= steps; frame++) {
      const p = rig.frame(frame / steps, frame ? rig.duration / steps : 0);
      gear.update(p.props, p);
      scene.updateMatrixWorld(true);
      for (const shape of bells)
        shape.inverse.copy(shape.bell.matrixWorld).invert();
      const contacts = hands.map(() => ({
        metal: Infinity,
        hand: Infinity,
        fore: Infinity,
        shin: Infinity,
        thigh: Infinity,
      }));
      for (const { name, i, point } of arms) {
        const side = name.endsWith("L") ? 0 : 1;
        const { profile, segments, inverse } = bells[side] || bells[0];
        const contact = contacts[side];
        rig.mesh.getVertexPosition(i, point).applyMatrix4(inverse);
        const bone = name.slice(0, -1);
        contact[bone] = Math.min(contact[bone], castGap(point, profile));
        // The offset handle curves 37 mm out from the centre plane.
        if (
          Math.abs(point.z) < (offset ? 0.055 : 0.018) &&
          Math.abs(point.x) < 0.111 &&
          point.y > 0
        )
          contact.metal = Math.min(
            contact.metal,
            handleGap(point, segments, radius),
          );
      }
      for (const [side, contact] of contacts.entries()) {
        const q = side === 1 ? p.other : p;
        const pivot = new Vector3(
          (side ? -1 : 1) * q.hand[0],
          q.hand[1],
          q.hand[2],
        );
        pivot.applyMatrix4((bells[side] || bells[0]).inverse);
        const anchor = horns
          ? new Vector3(side ? -0.092 : 0.092, 0.132, 0)
          : offset
            ? new Vector3(0, 0.143, 0.037)
            : new Vector3(0, 0.121, 0);
        rows.push({
          frame,
          side: hands[side],
          roll: (bells[side] || bells[0]).bell.rotation.x,
          ...contact,
          slip: pivot.distanceTo(anchor),
        });
      }
    }
  } finally {
    rig.dispose();
    scene.traverse((o) => o.geometry?.dispose());
    material.dispose();
  }
  return rows;
}

test("goblet squat and lunges clear the horn bends with both hands", () => {
  for (const id of [327, 330, 331, 332, 333]) {
    for (const row of measure(id, id === 327 ? 32 : 8)) {
      const label = id + " " + JSON.stringify(row);
      assert.ok(row.slip < 1e-6, label);
      assert.ok(row.metal > 0 && row.metal < 0.001, label);
      assert.ok(row.hand > 0 && row.fore > 0, label);
    }
  }
});

test("cleans, presses and snatches keep the handle in the palm through the turnover", () => {
  for (const id of [337, 338, 339, 340, 341, 342, 346]) {
    const rows = measure(id, 64);
    for (const [i, row] of rows.entries()) {
      const label = id + " " + JSON.stringify(row);
      assert.ok(row.slip < 1e-6, label);
      assert.ok(row.metal > 0 && row.metal < 0.001, label);
      assert.ok(row.hand > 0 && row.fore > 0, label);
      if (id === 338) assert.ok(row.shin > 0 && row.thigh > 0, label);
      if (i)
        assert.ok(Math.abs(row.roll - rows[i - 1].roll) < Math.PI / 6, label);
    }
    assert.ok(Math.abs(rows[0].roll - rows.at(-1).roll) < 1e-6, id);
    assert.ok(
      rows.some((row) => row.fore < 0.005),
      id,
    );
  }
});

test("single and double rack bells roll around the grip and stay against each forearm", () => {
  for (const id of [328, 329]) {
    for (const row of measure(id, 32)) {
      const label = id + " " + JSON.stringify(row);
      assert.ok(row.slip < 1e-6, label);
      assert.ok(row.metal > 0 && row.metal < 0.001, label);
      assert.ok(row.hand > 0, label);
      assert.ok(row.fore > 0 && row.fore < 0.003, label);
    }
  }
});
