import { strict as assert } from "node:assert";
import { recorded, recordedIDs } from "../../app/fitness/recordings.mjs";
for (const id of recordedIDs) {
  let last;
  for (let i = 0; i <= 400; i++) {
    const frame = recorded(id, i / 400, {});
    for (const side of [false, true]) {
      const p = side ? frame.other : frame,
        prev = side ? last?.other : last;
      const d = (a, b) => Math.hypot(...a.map((x, j) => x - b[j]));
      for (const [a, b, l] of [
        ["hip", "knee", 0.44],
        ["knee", "ankle", 0.435],
        ["shoulder", "elbow", 0.315],
        ["elbow", "hand", 0.35],
      ]) {
        assert(Math.abs(d(p[a], p[b]) - l) < 1e-6);
        assert(p[b][1] >= 0);
        if (prev) assert(d(p[b], prev[b]) < 0.05, id + " " + i + " " + b);
      }
      if ([454, 274].includes(id)) assert.deepEqual(p.ankle, [0.253, 0.089, 0]);
    }
    last = frame;
  }
  assert.deepEqual(last, recorded(id, 0, {}));
}
console.log("Validated recorded exercises", recordedIDs);
