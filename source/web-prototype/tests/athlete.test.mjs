import test from "node:test";
import assert from "node:assert/strict";
import { Object3D, Vector3 } from "three";
import data from "../public/anatomy/athlete.json" with { type: "json" };
import { createAthlete } from "../app/fitness/athlete.js";
import { align } from "../app/fitness/renderScene.js";
import { pose } from "../app/fitness/poses.mjs";
import { recorded, recordedIDs } from "../app/fitness/recordings.mjs";
test("all catalog poses drive a single connected skeleton and finite skinned vertices", () => {
  const rig = createAthlete(data, "core");
  const skeleton = rig.mesh.skeleton;
  assert.equal(skeleton.bones.length, 19);
  assert.equal(skeleton.bones.filter((b) => b.parent === rig.mesh).length, 1);
  const sides = [1, -1].map((s) => ({
    s,
    upper: new Object3D(),
    fore: new Object3D(),
    thigh: new Object3D(),
    shin: new Object3D(),
    foot: new Object3D(),
  }));
  const out = new Vector3();
  for (let id = 1; id <= 918; id++) {
    for (let n = 0; n <= 8; n++) {
      const time = n / 8,
        p = recorded(id, time, pose(id, time));
      for (const side of sides) {
        const q = side.s < 0 && p.other ? p.other : p;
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
      assert.ok(
        skeleton.boneMatrices.every(Number.isFinite),
        id + " frame " + n,
      );
      for (let v = 0; v < data.positions.length / 3; v += 241) {
        rig.mesh.getVertexPosition(v, out);
        assert.ok(out.length() < 5, "vertex " + v + " in " + id);
      }
    }
  }
  rig.dispose();
});
test("measured lifts differ from the procedural demonstration and have fixed foot contacts", () => {
  for (const id of recordedIDs) {
    const start = recorded(id, 0, pose(id, 0));
    assert.notDeepEqual(start.hand, pose(id, 0).hand);
    for (let i = 0; i <= 400; i++) {
      const p = recorded(id, i / 400, pose(id, i / 400));
      for (const side of [p, p.other]) {
        for (const [a, b, l] of [
          ["hip", "knee", 0.44],
          ["knee", "ankle", 0.435],
          ["shoulder", "elbow", 0.315],
          ["elbow", "hand", 0.35],
        ])
          assert.ok(
            Math.abs(
              new Vector3(...side[a]).distanceTo(new Vector3(...side[b])) - l,
            ) < 0.002,
          );
        if ([274, 454].includes(id))
          assert.ok(
            new Vector3(...side.ankle).distanceTo(
              new Vector3(...(side === p ? start : start.other).ankle),
            ) < 0.005,
          );
      }
    }
  }
});
import {
  videoIDs,
  videoSource,
  recordedDuration,
} from "../app/fitness/recordings.mjs";
import { applyCapture } from "../app/fitness/captureLocal.mjs";
test("each video has a unique source and a continuous fitted cycle", () => {
  const urls = new Set();
  assert.ok(videoIDs.length);
  for (const id of videoIDs) {
    const v = videoSource(id);
    assert.ok(!recordedIDs.includes(id));
    assert.ok(
      !urls.has(v.url) && v.url.startsWith("https://") && v.license && v.author,
    );
    urls.add(v.url);
    assert.ok(v.coverage >= 76 && v.startMs >= 0);
    assert.equal(v.duration, recordedDuration(id));
    assert.deepEqual(v.frames[0], v.frames.at(-1));
    assert.equal(v.phase.length, v.frames.length);
    assert.ok(Math.abs(v.phase.at(-1) - v.phase[0] - 1) < 1e-5);
    for (let i = 0; i < v.frames.length; i++) {
      if (i) assert.ok(v.phase[i] > v.phase[i - 1]);
      const t = i / (v.frames.length - 1),
        base = pose(id, t);
      const a = recorded(id, t, base),
        raw = applyCapture(v, t, base);
      const reference = pose(id, v.phase[i] % 1);
      for (const side of [0, 1]) {
        const q = side ? a.other : a,
          p = side ? reference.other : reference;
        if (!q) continue;
        for (const k of ["hand", "ankle"])
          assert.ok(
            new Vector3(...q[k]).distanceTo(new Vector3(...p[k])) < 1e-5,
            id + " contact",
          );
        for (const k of ["hip", "ankle", "hand", "elbow", "shoulder", "knee"])
          assert.ok((side ? raw.other : raw)[k].every(Number.isFinite));
      }
    }
  }
});
