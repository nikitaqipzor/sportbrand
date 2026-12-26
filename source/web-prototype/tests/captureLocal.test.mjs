import { test } from "node:test";
import assert from "node:assert/strict";
import { indexedDB } from "fake-indexeddb";
import {
  readLandmarks,
  compileClip,
  applyCapture,
  localRecording,
} from "../app/fitness/captureLocal.mjs";

const point = (x, y, z) => ({ x, y: -y, z: -z, visibility: 1 });
function synthetic(progress) {
  const world = Array(33).fill(null);
  for (const [offset, sign] of [
    [0, 1],
    [1, -1],
  ]) {
    for (const [id, x, y, z] of [
      [11, 0.21, 0.54, 0.08],
      [13, 0.29, 0.22, 0.18],
      [15, 0.32, 0.08, 0.42],
      [23, 0.11, 0, 0],
      [25, 0.12, -0.43, progress * 0.19],
      [27, 0.12, -0.87 + progress * 0.15, 0],
      [31, 0.13, -0.93 + progress * 0.15, 0.12],
    ]) {
      world[id + offset] = point(sign * x, y, z);
    }
  }
  return { worldLandmarks: [world] };
}

test("local motion keeps only body landmarks and rejects lengthy tracking losses", () => {
  const first = readLandmarks(synthetic(0));
  assert.equal(first.length, 14);
  assert.equal(readLandmarks({ worldLandmarks: [] }), null);
  assert.throws(() => compileClip(Array(15).fill(null), 1000));
  assert.throws(() =>
    compileClip([...Array(45).fill(first), ...Array(8).fill(null)], 3500),
  );
  assert.throws(() => compileClip(Array(11).fill(first), 15100));
});
test("retargeted movement keeps measured directions and avatar limb lengths on both sides", () => {
  const input = Array.from({ length: 30 }, (_, i) =>
    i === 9 ? null : readLandmarks(synthetic(i / 29)),
  );
  const clip = compileClip(input, 2000),
    base = { bar: true, focus: "quad", props: [{}] };
  assert.equal(clip.coverage, 97);
  assert.equal(applyCapture(null, 0.44, base), base);
  for (let i = 0; i <= 60; i++) {
    const p = applyCapture(clip, i / 60, base);
    assert.equal(p.bar, false);
    assert.equal(p.props.length, 0);
    for (const q of [p, p.other])
      for (const [a, b, len] of [
        ["shoulder", "elbow", 0.315],
        ["elbow", "hand", 0.35],
        ["hip", "knee", 0.44],
        ["knee", "ankle", 0.435],
      ]) {
        assert.ok(
          Math.abs(Math.hypot(...q[a].map((v, i) => v - q[b][i])) - len) < 1e-6,
        );
        assert.ok(q[b][1] >= 0);
      }
  }
  assert.ok(
    applyCapture(clip, 1, base).knee[2] >
      applyCapture(clip, 0, base).knee[2] + 0.12,
  );
});
test("IndexedDB stores only the requested exercise and supports deletion", async () => {
  const old = globalThis.indexedDB;
  globalThis.indexedDB = indexedDB;
  try {
    const clip = compileClip(Array(15).fill(readLandmarks(synthetic(0))), 1000);
    await localRecording(918, clip);
    assert.deepEqual(await localRecording(918), clip);
    assert.equal(await localRecording(917), undefined);
    await localRecording(918, null);
    assert.equal(await localRecording(918), undefined);
  } finally {
    if (old) globalThis.indexedDB = old;
    else delete globalThis.indexedDB;
  }
});

test("arm-only clips need six visible arm landmarks and never contribute leg targets", () => {
  const input = synthetic(0);
  const world = input.worldLandmarks[0];
  for (const idx of [25, 26, 27, 28, 31, 32]) world[idx] = null;
  assert.equal(readLandmarks(input), null);
  const points = readLandmarks(input, true);
  assert.equal(points.length, 8);
  world[15].visibility = 0.1;
  assert.equal(readLandmarks(input, true), null);
  const base = {
    ankle: [0.21, 0.09, 0],
    knee: [0.22, 0.54, 0],
    other: { ankle: [0.24, 0.09, 0], knee: [0.24, 0.54, 0] },
  };
  const clip = {
    ...compileClip(Array(15).fill(points), 1400),
    upperOnly: true,
  };
  const fitted = applyCapture(clip, 0.5, base);
  assert.deepEqual(fitted.ankle, base.ankle);
  assert.deepEqual(fitted.other.knee, base.other.knee);
  assert.ok(fitted.hand.every(Number.isFinite));
});
