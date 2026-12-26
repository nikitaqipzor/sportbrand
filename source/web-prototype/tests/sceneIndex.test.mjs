import assert from "node:assert/strict";
import test from "node:test";
import * as index from "../app/fitness/sceneIndex.mjs";
import * as data from "../app/fitness/recordings.mjs";
import { motions } from "../app/fitness/poses.mjs";
import { patterns } from "../scripts/technique/patterns.mjs";

test("the small library index matches all lazy 3D tracks", () => {
  assert.deepEqual(index.videoIDs, data.videoIDs);
  assert.deepEqual(index.recordedIDs, data.recordedIDs);
  assert.deepEqual(Object.keys(patterns), Object.keys(motions));
});
