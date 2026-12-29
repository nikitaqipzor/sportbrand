import test from "node:test";
import assert from "node:assert/strict";
import { Object3D, Vector3 } from "three";
import data from "../public/anatomy/athlete.json" with { type: "json" };
import { createAthlete, handleGrips } from "../app/fitness/athlete.js";
import { pose } from "../app/fitness/poses.mjs";
import { recorded } from "../app/fitness/recordings.mjs";

const sample = (id, t) => recorded(id, t, pose(id, t));

test("TRX body saw pivots around planted forearms without stretching limbs", () => {
  const distance = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
  const start = pose(496, 0);
  let travel = 0;
  for (let i = 0; i <= 100; i++) {
    const p = pose(496, i / 100);
    for (const q of [p, p.other]) {
      assert.ok(distance(q.elbow, start.elbow) < 1e-9);
      assert.ok(distance(q.hand, start.hand) < 1e-9);
      for (const [a, b, length] of [["shoulder", "elbow", 0.315], ["elbow", "hand", 0.35], ["hip", "knee", 0.447], ["knee", "ankle", 0.435]]) {
        assert.ok(Math.abs(distance(q[a], q[b]) - length) < 1e-6, a + " to " + b);
      }
    }
    travel = Math.max(travel, Math.abs(p.shoulder[2] - start.shoulder[2]));
  }
  assert.ok(travel > 0.08);
});

test("suspended feet follow the same radius around fixed TRX anchors", () => {
  for (const id of [495, 496, 497, 498]) {
    const straps = (t) => pose(id, t).props.filter((r) => r.color === 0xf2ac37);
    const start = straps(0);
    const length = (rod) => Math.hypot(...rod.a.map((v, i) => v - rod.b[i]));
    assert.equal(start.length, 2);
    for (let i = 1; i <= 100; i++) {
      const pair = straps(i / 100);
      assert.equal(pair.length, 2);
      pair.forEach((rod, j) => {
        assert.deepEqual(rod.a, start[j].a);
        assert.ok(
          Math.abs(length(rod) - length(start[j])) < 1e-6,
          id + " phase " + i,
        );
      });
    }
  }
});

test("TRX crunch keeps both forearms planted and suspension straps taut", () => {
  const distance = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
  for (const getPose of [pose, sample]) {
    const start = getPose(497, 0);
    let peak = 0;
    for (let i = 0; i <= 100; i++) {
      const p = getPose(497, i / 100);
      const straps = p.props.filter((r) => r.color === 0xf2ac37);
      assert.equal(straps.length, 2);
      for (const strap of straps) {
        const sign = Math.sign(strap.a[0]);
        const q = sign > 0 ? p : p.other;
        assert.ok(distance(q.elbow, start.elbow) < 1e-6);
        assert.ok(distance(q.hand, start.hand) < 1e-6);
        assert.ok(q.elbow[1] < 0.05 && q.hand[1] < 0.06);
        assert.ok(q.knee[1] > 0.075);
        assert.ok(
          distance(strap.b, [q.ankle[0] * sign, ...q.ankle.slice(1)]) < 1e-6,
        );
        assert.ok(
          Math.abs(distance(strap.a, strap.b) - Math.hypot(1.412, 0.039)) <
            1e-6,
        );
        peak = Math.max(peak, q.hip[1] - start.hip[1]);
      }
    }
    assert.ok(peak > 0.29);
  }
});

test("row and press footboards support the sole throughout each stroke", () => {
  // Project the shoe vertices into the moving board frame.
  const sole = [];
  for (let i = 0; i < data.positions.length / 3; i++) {
    const bone = data.bones[data.skinIndices[i * 4]];
    if (bone.name !== "footL") continue;
    sole.push([
      data.positions[i * 3 + 1] - bone.head[1],
      data.positions[i * 3 + 2] - bone.head[2],
    ]);
  }
  assert.ok(sole.length > 0);
  for (const id of [19, 20, 21, 251, 542, 56, 57, 58, 59, 85]) {
    const row = [19, 20, 21, 251, 542].includes(id);
    for (let i = 0; i <= 40; i++) {
      const p = sample(id, i / 40);
      const plate = p.props.find(
        (o) =>
          o.type === "box" && o.size[0] > (row ? 0.45 : 0.5) && o.pitch < 0,
      );
      const a = plate.pitch,
        c = Math.cos(a),
        s = Math.sin(a);
      for (const q of p.other && id !== 59 ? [p, p.other] : [p]) {
        const dy = q.ankle[1] - plate.at[1],
          dz = q.ankle[2] - plate.at[2];
        const baseY = c * dy + s * dz,
          baseZ = c * dz - s * dy;
        const C = Math.cos(q.foot - a),
          S = Math.sin(q.foot - a);
        let gap = Infinity,
          overhang = -Infinity;
        for (const [y, z] of sole) {
          const u = baseY + y * C - z * S,
            v = baseZ + y * S + z * C;
          gap = Math.min(
            gap,
            row ? u - plate.size[1] / 2 : -v - plate.size[2] / 2,
          );
          overhang = Math.max(
            overhang,
            row
              ? Math.abs(v) - plate.size[2] / 2
              : Math.abs(u) - plate.size[1] / 2,
          );
        }
        assert.ok(Math.abs(gap) < 0.001, id + " sole gap " + gap);
        assert.ok(overhang < 0, id + " overhang " + overhang);
      }
    }
  }
});

test("goblet grips follow opposite horns and the weight clears the trunk", () => {
  for (const id of [327, 330, 331, 332, 333]) {
    const frames = Array.from({ length: 51 }, (_, i) => sample(id, i / 50));
    const grips = handleGrips(frames);
    assert.ok(grips[1] && grips[-1] && grips[1].i !== grips[-1].i);
    for (const p of frames) {
      const ball = p.props.find((part) => part.type === "ball");
      const depth =
        (ball.at[2] - p.root[2]) * Math.cos(p.pitch) -
        (ball.at[1] - p.root[1]) * Math.sin(p.pitch);
      assert.ok(depth - ball.r > 0.165, id + " bell is too close to the torso");
      for (const s of [1, -1]) {
        const h = (s < 0 ? p.other : p).hand;
        const rod = p.props[grips[s].i];
        assert.ok(
          Math.abs(rod.a[0] - h[0] * s) < 1e-6 &&
            Math.abs(rod.a[2] - h[2]) < 1e-6,
        );
        assert.ok(rod.a[1] < h[1] && rod.b[1] > h[1]);
      }
    }
  }
});

test("bench support and forearm alignment survive retargeting", () => {
  for (const id of [396, 398, 439, 441]) {
    const start = pose(id, 0);
    let bottom = Infinity;
    for (let i = 0; i <= 120; i++) {
      const p = sample(id, i / 120);
      assert.deepEqual(p.knee, start.knee);
      assert.deepEqual(p.ankle, start.ankle);
      const off = Math.hypot(p.hand[0] - p.elbow[0], p.hand[2] - p.elbow[2]);
      assert.ok(off < 0.105);
      if (p.hand[1] < 0.715) {
        bottom = Math.min(bottom, p.hand[1]);
        assert.ok(off < 0.025);
      }
    }
    assert.ok(Number.isFinite(bottom));
  }
});

test("back rack and bench bar meet the deformed torso at the bottom", (context) => {
  const rig = createAthlete(data, "quad", true);
  context.after(() => rig.dispose());
  const sides = [1, -1].map((s) => ({
    s,
    upper: new Object3D(),
    fore: new Object3D(),
    thigh: new Object3D(),
    shin: new Object3D(),
    foot: new Object3D(),
  }));
  const { skinIndex } = rig.mesh.geometry.attributes;
  const out = new Vector3();
  for (const id of [426, 427, 430, 436, 449, 439, 441]) {
    const p = pose(id, 0.5);
    rig.animate(p, sides);
    let gap = Infinity;
    for (let i = 0; i < skinIndex.count; i++) {
      const bone = data.bones[skinIndex.getX(i)].name;
      if (!/^(spine|torso|collar|neck)/.test(bone)) continue;
      rig.mesh.getVertexPosition(i, out);
      gap = Math.min(
        gap,
        Math.hypot(out.y - p.hand[1], out.z - p.hand[2]) - 0.017,
      );
    }
    assert.ok(gap > -0.002 && gap < 0.006, id + " bar gap " + gap);
  }
});
