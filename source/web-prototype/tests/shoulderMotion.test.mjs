import { test } from "node:test";
import assert from "node:assert/strict";
import { Vector3, Scene, Quaternion } from "three";
import { probe } from "../scripts/anatomy/probe.mjs";
import { pose } from "../app/fitness/poses.mjs";
import { waveRopes } from "../app/fitness/waveRopes.js";
import data from "../public/anatomy/athlete.json" with { type: "json" };

test("the elevated shoulder cap deforms independently on each side and preserves the axillary fold", () => {
  const rig = probe(503);
  try {
    const geo = rig.mesh.geometry;
    for (const [index, side] of [1, -1].entries()) {
      const shape = geo.morphAttributes.position[index],
        shading = geo.morphAttributes.normal[index];
      assert.equal(shape.count, geo.attributes.position.count);
      assert.equal(shading.count, shape.count);
      assert.ok(shading.array.every(Number.isFinite));
      assert.ok(shading.array.some((x) => Math.abs(x) > 0.01));
      for (let i = 0; i < shape.count; i++)
        if (geo.attributes.position.getX(i) * side < 0)
          assert.equal(shape.getY(i), 0);
    }
    // Compare exactly the same initial triangles before and after a change in
    // tessellation. The reference frame is the start of a wide-grip pull-up.
    rig.frame(0.05);
    const bind = [],
      moved = [];
    for (let i = 0; i < data.positions.length / 3; i++) {
      const v = new Vector3().fromArray(data.positions, 3 * i);
      if (Math.hypot(Math.abs(v.x) - 0.203, v.y - 0.526, v.z) < 0.13) {
        bind[i] = v;
        moved[i] = rig.mesh.getVertexPosition(i, new Vector3());
      }
    }
    const a = new Vector3(),
      b = new Vector3();
    const area = (pts, i, j, k) =>
      a.subVectors(pts[j], pts[i]).cross(b.subVectors(pts[k], pts[i])).length();
    let all = 0,
      pinched = 0;
    for (let n = 0; n < data.indices.length; n += 3) {
      const i = data.indices[n],
        j = data.indices[n + 1],
        k = data.indices[n + 2];
      if (!bind[i] || !bind[j] || !bind[k]) continue;
      const before = area(bind, i, j, k);
      if (before < 2e-7) continue;
      all += before;
      if (area(moved, i, j, k) < before * 0.33) pinched += before;
    }
    assert.ok(
      all > 0 && pinched / all < 0.085,
      "shoulder compression " + pinched / all,
    );
  } finally {
    rig.dispose();
  }
});

test("swivels preserve wrist length after recorded elbow adjustments", () => {
  for (const id of [
    37, 47, 52, 96, 107, 113, 114, 116, 118, 119, 120, 121, 123, 483, 485,
  ]) {
    const rig = probe(id);
    const wrist = new Vector3(),
      elbow = new Vector3();
    try {
      for (let k = 0; k <= 24; k++) {
        const p = rig.frame(k / 24);
        assert.ok(p.swivels.length);
        for (const { s, i } of p.swivels) {
          const q = s < 0 && p.other ? p.other : p;
          const rod = p.props[i],
            suffix = s > 0 ? "L" : "R";
          const centre = new Vector3(...rod.a).lerp(new Vector3(...rod.b), 0.5);
          assert.ok(
            centre.distanceTo(
              new Vector3(s * q.hand[0], q.hand[1], q.hand[2]),
            ) < 0.0001,
          );
          rig.mesh.skeleton
            .getBoneByName("hand" + suffix)
            .getWorldPosition(wrist);
          rig.mesh.skeleton
            .getBoneByName("fore" + suffix)
            .getWorldPosition(elbow);
          const length = wrist.distanceTo(elbow);
          assert.ok(length > 0.249 && length < 0.254, id + " wrist " + length);
        }
      }
    } finally {
      rig.dispose();
    }
  }
});

test("rubber sleeves join the travelling rope with outward-facing triangles", () => {
  const scene = new Scene(),
    ropes = waveRopes(scene);
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3(),
    n = new Vector3();
  try {
    for (let id = 618; id <= 627; id++)
      for (let phase = 0; phase <= 32; phase++) {
        ropes.update(pose(id, phase / 32).props);
        for (const mesh of scene.children) {
          const {
            index,
            attributes: { position, normal },
          } = mesh.geometry;
          // First twelve rings, including both ends of the sleeve transition.
          for (let j = 0; j < 12 * 12 * 6; j += 3) {
            const i = index.getX(j),
              k = index.getX(j + 1),
              l = index.getX(j + 2);
            a.fromBufferAttribute(position, i);
            b.fromBufferAttribute(position, k).sub(a);
            c.fromBufferAttribute(position, l).sub(a);
            b.cross(c);
            n.fromBufferAttribute(normal, i)
              .add(a.fromBufferAttribute(normal, k))
              .add(c.fromBufferAttribute(normal, l));
            assert.ok(b.dot(n) > 0, id + " rope joint at " + phase);
          }
        }
      }
  } finally {
    ropes.dispose();
    scene.children.forEach((m) => m.geometry.dispose());
  }
});

test("open book rests on the shoulder throughout the side-lying phase", () => {
  for (const id of [264, 527]) {
    const rig = probe(id);
    const shoulder = rig.vertices(/^collarL$/);
    try {
      for (let k = 0; k <= 80; k++) {
        const p = rig.frame(k / 80);
        let low = Infinity;
        for (const { i, point } of shoulder)
          low = Math.min(low, rig.mesh.getVertexPosition(i, point).y);
        assert.ok(low >= -0.002, id + " shoulder below floor " + low);
        if (p.yaw > 0.9) assert.ok(low < 0.005, id + " shoulder lifted " + low);
      }
    } finally {
      rig.dispose();
    }
  }
});

test("wrist and forearm avoid opposite rotations during curls, presses and dips", () => {
  const a = new Quaternion(),
    b = new Quaternion();
  for (const id of [
    14, 43, 45, 46, 48, 51, 54, 55, 348, 349, 398, 402, 406, 414, 416, 419, 511,
    512, 655,
  ]) {
    const rig = probe(id);
    try {
      const steps = Math.round(rig.duration * 30);
      const side = id === 348 ? "R" : "L";
      const wrist = rig.mesh.skeleton.getBoneByName("hand" + side);
      const elbow = rig.mesh.skeleton.getBoneByName("fore" + side);
      for (let i = 0; i <= steps; i++) {
        rig.frame(i / steps, i ? rig.duration / steps : 0);
        const angle = wrist
          .getWorldQuaternion(a)
          .normalize()
          .angleTo(elbow.getWorldQuaternion(b).normalize());
        assert.ok(
          angle < Math.PI * 0.75,
          id + " wrist twist " + angle + " at " + i,
        );
      }
    } finally {
      rig.dispose();
    }
  }
});

test("open book keeps both legs still and the head and foot in contact with their supports", () => {
  for (const id of [264, 527]) {
    const rig = probe(id);
    try {
      const points = rig.vertices(/^(head|foot[LR]|shinL|thighL)$/);
      const start = rig.frame(0);
      for (let j = 0; j <= 40; j++) {
        const p = rig.frame(j / 40);
        for (const key of ["hip", "knee", "ankle"]) {
          assert.deepEqual(p[key], start[key]);
          assert.deepEqual(p.other[key], start.other[key]);
        }
        const pad = p.props.find((item) => item.type === "box");
        const low = {};
        let bottomFootTop = -Infinity;
        for (const { name, i, point } of points) {
          rig.mesh.getVertexPosition(i, point);
          if (!low[name] || point.y < low[name].y) low[name] = point;
          if (name === "footL")
            bottomFootTop = Math.max(bottomFootTop, point.y);
        }
        const top = pad.at[1] + pad.size[1] / 2;
        assert.ok(
          Math.abs(low.head.y - top) < 0.001,
          id + " head above cushion " + (low.head.y - top),
        );
        for (const axis of [0, 2])
          assert.ok(
            Math.abs(low.head.getComponent(axis) - pad.at[axis]) <
              pad.size[axis] * 0.5,
          );
        for (const part of ["footL", "thighL", "shinL"])
          assert.ok(
            Math.abs(low[part].y) < 0.004,
            id + " " + part + " floor " + low[part].y,
          );
        assert.ok(
          Math.abs(low.footR.y - bottomFootTop) < 0.004,
          id + " foot height",
        );
      }
    } finally {
      rig.dispose();
    }
  }
});
