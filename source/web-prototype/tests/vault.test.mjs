import test from "node:test";
import assert from "node:assert/strict";
import "fake-indexeddb/auto";
import { readVault, writeVault } from "../app/fitness/vault.ts";
test("IndexedDB recovery and concurrent changes", async () => {
  assert.equal(await readVault(), undefined);
  assert.equal(await writeVault({ a: 1 }, 0), 1);
  const results = await Promise.allSettled([
    writeVault({ a: 2 }, 1),
    writeVault({ a: 3 }, 1),
  ]);
  assert.equal(results.filter((x) => x.status === "fulfilled").length, 1);
  assert.equal((await readVault()).rev, 2);
  assert.deepEqual((await readVault("previous")).data, { a: 1 });
});
