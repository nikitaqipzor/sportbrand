import test from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { handleGrips } from "../app/fitness/athlete.js";
import { gripPart } from "../app/fitness/gripParts.js";
import { pose } from "../app/fitness/poses.mjs";
import { probe } from "../scripts/anatomy/probe.mjs";
import data from "../public/anatomy/athlete.json" with { type: "json" };

const exercises = [
  6, 22, 23, 24, 25, 28, 32, 33, 34, 35, 43, 55, 205, 206, 541, 654,
];

test("four fingers wrap the finite handle and both ends clear the palm", () => {
  const v = new Vector3();
  for (const id of exercises) {
    const rig = probe(id);
    try {
      const hands = handleGrips([0, 0.25, 0.5, 0.75].map(rig.sample));
      assert.equal(Object.keys(hands).length, id === 34 ? 1 : 2);
      for (let n = 0; n <= 8; n++) {
        const p = rig.frame(n / 8);
        for (const s of [1, -1]) {
          if (!hands[s]) continue;
          const i = hands[s].i,
            source = p.props[i],
            part = gripPart(id, p, i);
          const a = new Vector3(...part.a),
            axis = new Vector3(...part.b).sub(a);
          const length = axis.length();
          axis.normalize();
          const hand = s < 0 && p.other ? p.other.hand : p.hand;
          const u = v
            .set(s * hand[0], hand[1], hand[2])
            .sub(a)
            .dot(axis);
          assert.ok(Math.min(u, length - u) >= 0.05, id + " grip reach");
          for (const end of [source.a, source.b]) {
            const t = v.fromArray(end).sub(a).dot(axis);
            assert.ok(
              t >= -1e-8 &&
                t <= length + 1e-8 &&
                v.addScaledVector(axis, -t).length() < 1e-8,
              id + " original axis",
            );
          }
          for (const finger of data.fingers[s > 0 ? "L" : "R"].slice(1)) {
            let gap = Infinity;
            for (const { blend } of finger)
              for (let k = 0; k < blend.length; k += 2) {
                if (blend[k + 1] <= 0.45) continue;
                rig.mesh.getVertexPosition(blend[k], v).sub(a);
                const t = v.dot(axis);
                if (t < 0 || t > length) continue;
                gap = Math.min(
                  gap,
                  Math.abs(v.addScaledVector(axis, -t).length() - part.r),
                );
              }
            assert.ok(gap < 0.003, id + " phase " + n + " finger gap " + gap);
          }
        }
      }
    } finally {
      rig.dispose();
    }
  }
});

test("unrelated parts retain their endpoints and original identity", () => {
  for (let id = 1; id <= 918; id++) {
    const p = pose(id, 0.4),
      targeted = exercises.includes(id);
    const contacts = targeted
      ? Object.values(handleGrips([p])).map((g) => g.i)
      : [];
    for (const [i, part] of (p.props || []).entries()) {
      if (part.type === "rod") {
        Object.freeze(part.a);
        Object.freeze(part.b);
      }
      const result = gripPart(id, p, i);
      if (!contacts.includes(i)) assert.equal(result, part, id + " part " + i);
    }
  }
});

test("the pulling handles and plates stay outside the chest and the T-bar clears its pad", () => {
  for (const id of [19, 20, 25, 654, 655]) {
    const rig = probe(id);
    const chest = rig.vertices(/^(torso|spine|pelvis|collar[LR])$/);
    const offset = new Vector3(),
      axis = new Vector3(),
      down = new Vector3();
    let min = Infinity,
      reach;
    try {
      for (let i = 0; i <= 32; i++) {
        const p = rig.frame(i / 32);
        for (const { i, point } of chest) rig.mesh.getVertexPosition(i, point);
        const pad = id === 25 ? p.props[0] : null;
        if (pad) {
          let support = Infinity;
          const center = new Vector3(...pad.at);
          down.set(0, -Math.sin(pad.pitch), Math.cos(pad.pitch));
          for (const { point } of chest) {
            offset.copy(point).sub(center);
            if (
              Math.abs(offset.x) < pad.size[0] / 2 &&
              Math.abs(offset.y * down.z - offset.z * down.y) < pad.size[1] / 2
            )
              support = Math.min(support, -offset.dot(down) - pad.size[2] / 2);
          }
          assert.ok(
            Math.abs(support) < 0.003,
            "pad contact at phase " + i / 32 + " gap " + support,
          );
        }
        for (const rod of p.props) {
          if (rod.type !== "rod") continue;
          const a = new Vector3(...rod.a);
          axis.fromArray(rod.b).sub(a);
          const length = axis.length();
          axis.normalize();
          if (rod.plate) {
            // Distances to the pivot must stay constant, even at full reach.
            const pivot = new Vector3(...p.props.at(-1).at);
            reach ??= pivot.distanceTo(a);
            assert.ok(Math.abs(pivot.distanceTo(a) - reach) < 1e-5);
            if (pad) {
              const depth = offset
                .copy(a)
                .sub(new Vector3(...pad.at))
                .dot(down);
              const tilt = down.dot(axis);
              const gap =
                depth +
                Math.min(tilt * length, 0) -
                rod.r * Math.sqrt(1 - tilt * tilt) -
                pad.size[2] * 0.5;
              assert.ok(gap > 0.005, "plate to pad " + gap);
            }
          }
          for (const { point } of chest) {
            offset.copy(point).sub(a);
            const t = offset.dot(axis);
            const gap = Math.max(
              -t,
              t - length,
              offset.addScaledVector(axis, -t).length() - rod.r,
            );
            min = Math.min(min, gap);
          }
        }
      }
      assert.ok(min > 0.003, id + " chest to equipment " + min);
      if (id === 25 || id === 654 || id === 655) assert.ok(reach > 1.5);
    } finally {
      rig.dispose();
    }
  }
});
