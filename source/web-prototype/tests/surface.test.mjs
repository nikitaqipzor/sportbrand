import test from "node:test";
import assert from "node:assert/strict";
import { Vector3, Quaternion } from "three";
import { probe } from "../scripts/anatomy/probe.mjs";
import { fitTrainers } from "../app/fitness/trainers.js";

function minimum(r, vertices, value = (pt) => pt.y) {
  let min = Infinity;
  for (const { i, point } of vertices)
    min = Math.min(min, value(r.mesh.getVertexPosition(i, point)));
  return min;
}

test("bridges support the occiput and heels on the deformed surface", () => {
  for (const id of [80, 133, 292, 387, 388, 389, 438, 461, 462, 493, 494]) {
    const r = probe(id);
    try {
      const head = r.vertices(/^head$/),
        feet = r.vertices(/^footL$/);
      for (let i = 0; i <= 10; i++) {
        const p = r.frame(i / 10);
        const height = minimum(r, head);
        assert.ok(height >= -0.002 && height < 0.004, id + " head " + height);
        if ([387, 388, 389].includes(id)) {
          const ball = p.props.find((o) => o.type === "ball");
          const at = new Vector3(...ball.at);
          const gap = minimum(r, feet, (pt) => pt.distanceTo(at) - ball.r);
          assert.ok(Math.abs(gap) < 0.004, id + " heel " + gap);
        }
      }
    } finally {
      r.dispose();
    }
  }
});

test("seated hips and the back of the head meet their pads", () => {
  for (const id of [1, 13, 19, 20, 21, 251, 397, 440, 542]) {
    const r = probe(id);
    try {
      const hips = r.vertices(/^(pelvis|thigh)/),
        head = r.vertices(/^head$/);
      for (let i = 0; i <= 6; i++) {
        const p = r.frame(i / 6);
        const pad = p.props.find(
          (o) =>
            o.type === "box" &&
            [0.39, 0.356].includes(o.size[0]) &&
            o.size[1] < 0.145,
        );
        const gap = minimum(r, hips, (pt) =>
          Math.abs(pt.z - pad.at[2]) < pad.size[2] / 2 - 0.006 &&
          Math.abs(pt.x) < pad.size[0] / 2 - 0.006
            ? pt.y - pad.at[1] - pad.size[1] / 2
            : Infinity,
        );
        assert.ok(Math.abs(gap) < 0.007, id + " seat " + gap);
        if (p.incline) {
          const back = p.props.find((o) => o.type === "box" && o.size[1] === 1);
          const d = minimum(
            r,
            head,
            (pt) =>
              (pt.z - back.at[2]) * Math.cos(back.pitch) -
              (pt.y - back.at[1]) * Math.sin(back.pitch) -
              back.size[2] / 2,
          );
          assert.ok(Math.abs(d) < 0.003, id + " headrest " + d);
        }
      }
    } finally {
      r.dispose();
    }
  }
});

test("kneeling toes and planted hands clear the floor", () => {
  for (const id of [
    90, 92, 155, 237, 239, 240, 243, 647, 683, 106, 198, 202, 267, 382, 467,
    472, 497, 498,
  ]) {
    const r = probe(id);
    try {
      const isFoot = [90, 92, 155, 237, 239, 240, 243, 647, 683].includes(id);
      const surface = r.vertices(isFoot ? /^foot/ : /^hand/);
      for (let i = 0; i <= 8; i++) {
        r.frame(i / 8);
        const gap = minimum(r, surface);
        assert.ok(gap >= -0.004 && gap < 0.023, id + " floor " + gap);
      }
    } finally {
      r.dispose();
    }
  }
});

test("playing through vertical grips or a quarter turn does not flip a joint", () => {
  for (const id of [321, 329, 349, 412, 416, 485, 717, 744, 745]) {
    const r = probe(id);
    try {
      const bones = r.mesh.skeleton.bones.filter((b) =>
        /^(hand|collar|head)/.test(b.name),
      );
      const prev = bones.map(() => new Quaternion());
      const steps = Math.round(30 * r.duration);
      const rotation = new Quaternion();
      for (let i = 0; i <= steps; i++) {
        r.frame(i / steps, i ? r.duration / steps : 0);
        bones.forEach((bone, j) => {
          bone.getWorldQuaternion(rotation).normalize();
          if (i)
            assert.ok(
              prev[j].angleTo(rotation) < Math.PI / 4,
              id + " " + bone.name + " at " + i,
            );
          prev[j].copy(rotation);
        });
      }
    } finally {
      r.dispose();
    }
  }
});

test("trainers are paired, grounded and removable without changing the shared mesh", () => {
  const r = probe(1);
  const pos = r.mesh.geometry.attributes.position;
  const before = pos.array.slice(),
    shoes = fitTrainers(r.mesh, 1);
  try {
    for (let i = 0; i <= 20; i++) shoes.sample(r.sample(i / 20));
    r.frame(0.5);
    const parts = [];
    r.mesh.traverse((o) => {
      if (o.isMesh && o !== r.mesh) parts.push(o);
    });
    assert.equal(parts.length, 2);
    const v = new Vector3();
    for (const part of parts) {
      const vertices = part.geometry.attributes.position;
      let low = Infinity;
      for (let i = 0; i < vertices.count; i++)
        low = Math.min(
          low,
          v.fromBufferAttribute(vertices, i).applyMatrix4(part.matrixWorld).y,
        );
      assert.ok(low >= -0.001 && low < 0.002, "sole " + low);
    }
    shoes.dispose();
    assert.deepEqual(pos.array, before);
    assert.ok(parts.every((o) => !o.parent));
  } finally {
    r.dispose();
  }
});

test("slam hands stay on the outside of the ball and return continuously", () => {
  const r = probe(357);
  try {
    let prev;
    for (let i = 0; i <= 2000; i++) {
      const p = r.sample(i / 2000);
      const at = new Vector3(...p.hand);
      if (prev)
        assert.ok(at.distanceTo(prev) < 0.008, "discontinuous slam at " + i);
      prev = at;
      const ball = p.props.find((o) => o.type === "ball");
      assert.ok(ball.at[1] >= ball.r - 0.001);
    }
    const hands = r.vertices(/^hand/);
    for (let i = 0; i <= 90; i++) {
      const p = r.frame(i / 90, i ? r.duration / 90 : 0);
      const ball = p.props.find((o) => o.type === "ball");
      const center = new Vector3(...ball.at);
      const gap = minimum(r, hands, (v) => v.distanceTo(center) - ball.r);
      assert.ok(gap > -0.007, "penetration at " + i + " gap " + gap);
      if (i === 0 || i === 60 || i === 90) assert.ok(gap < 0.003);
    }
  } finally {
    r.dispose();
  }
});
