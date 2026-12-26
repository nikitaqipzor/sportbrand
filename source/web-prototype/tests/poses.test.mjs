import test from "node:test";
import assert from "node:assert/strict";
import { Object3D, Vector3 } from "three";
import { motions, pose, angle } from "../app/fitness/poses.mjs";
import { align } from "../app/fitness/renderScene.js";
test("3D limb transforms reach their joints throughout each exercise", () => {
  const limb = new Object3D();
  assert.equal(Object.keys(motions).length, 918);
  for (const id of Object.keys(motions).map(Number)) {
    assert.deepEqual(pose(id, 0), pose(id, 1));
    let prev;
    const steps = [349, 744].includes(id) ? 400 : 100;
    for (let n = 0; n <= steps; n++) {
      const p = pose(id, n / steps);
      const message = id + " frame " + n;
      assert.ok([...p.root, p.pitch].every(Number.isFinite), message);
      assert.equal(
        p.props?.length,
        prev?.props?.length ?? p.props?.length,
        message,
      );
      for (const o of p.props ?? []) {
        const values =
          o.type === "rod"
            ? [...o.a, ...o.b, o.r]
            : o.type === "box"
              ? [...o.at, ...o.size]
              : [...o.at, o.r];
        assert.ok(values.every(Number.isFinite), message);
      }
      for (const side of ["main", "other"]) {
        const q = side === "main" ? p : p.other;
        if (!q) continue;
        const last = side === "main" ? prev : prev?.other;
        const { shoulder, elbow, hand, hip, knee, ankle } = q;
        for (const key of [
          "shoulder",
          "elbow",
          "hand",
          "hip",
          "knee",
          "ankle",
        ]) {
          assert.ok(q[key][1] >= 0, message + " " + key + " below ground");
          if (last)
            assert.ok(
              new Vector3(...q[key]).distanceTo(new Vector3(...last[key])) <
                0.19,
              message + " " + key + " discontinuity",
            );
        }
        assert.ok(
          angle(hip, knee, ankle) >= 22 && angle(shoulder, elbow, hand) >= 22,
          message + " folded joint",
        );

        for (const [a, b, length, ref] of [
          [shoulder, elbow, 0.315, p.bench ? [0, 1, 0.1] : [0, 0, 1]],
          [elbow, hand, 0.35],
          [hip, knee, 0.44],
          [knee, ankle, 0.435],
        ]) {
          align(limb, a, b, ref || [0, 0, 1]);
          const target = new Vector3(...b);
          const tip = limb.localToWorld(
            new Vector3(0, new Vector3(...a).distanceTo(target), 0),
          );
          assert.ok(tip.distanceTo(target) < 1e-6, id + " frame " + n);
          assert.ok(Math.abs(limb.position.distanceTo(target) - length) < 0.01);
        }
        assert.ok(
          Number.isFinite(
            angle(hip, knee, ankle) + angle(shoulder, elbow, hand),
          ),
        );
      }
      prev = p;
    }
  }
});
test("squat stance, bar path and bench support", () => {
  for (let i = 0; i <= 100; i++) {
    for (const id of [426, 427, 430, 439, 441]) {
      const p = pose(id, i / 100);
      assert.deepEqual(p.ankle, pose(id, 0).ankle);
      if (id < 439) assert.ok(Math.abs(p.hand[2] - 0.046) < 0.001);
      else {
        assert.deepEqual(p.hip, pose(id, 0).hip);
        assert.ok(p.hand[1] >= p.root[1] + 0.15);
      }
    }
  }
  for (const id of [439, 441]) {
    const { hand, elbow } = pose(id, 0.5);
    assert.ok(Math.hypot(hand[0] - elbow[0], hand[2] - elbow[2]) < 0.025);
  }
});

test("get-up hand, planted foot and overhead load remain supported", () => {
  for (let frame = 0; frame <= 400; frame++) {
    const p = pose(349, frame / 400),
      f = Math.min(frame, 400 - frame) / 200;
    assert.ok(
      new Vector3(...p.ankle).distanceTo(new Vector3(0.185, 0.09, 0.46)) <
        0.001,
    );
    if (f <= 0.63)
      assert.ok(
        new Vector3(...p.other.hand).distanceTo(
          new Vector3(0.604, 0.048, -0.23),
        ) < 0.001,
      );
    if (f >= 0.63 && f <= 0.75) assert.ok(p.other.knee[1] < 0.08);
    assert.ok(
      Math.hypot(p.hand[0] - p.shoulder[0], p.hand[2] - p.shoulder[2]) < 0.001,
    );
  }
});
test("straightening a limb cannot flip its muscle surface", async () => {
  const { orient } = await import("../app/fitness/renderScene.js");
  const part = new Object3D();
  for (let i = -20; i <= 20; i++) {
    const previous = part.quaternion.clone();
    orient(
      part,
      [0, 0, 0],
      [0, 1, 0],
      new Vector3(0, 0, i / 20),
      [0, 0, 1],
      1 / 60,
    );
    if (i > -20) assert.ok(previous.angleTo(part.quaternion) < 0.085);
  }
});
