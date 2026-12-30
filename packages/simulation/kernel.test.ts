import { test } from "node:test";
import assert from "node:assert/strict";
import {
  apply,
  initial,
  demo,
  grams,
  checkpoint,
  restore,
  type State,
} from "./kernel.ts";
function send(s: State, type: string, payload = {}) {
  const result = apply(s, {
    id: "c" + s.revision,
    revision: s.revision,
    worldId: s.worldId,
    type,
    ...payload,
  });
  assert.equal(result.receipt.revision, s.revision + 1);
  assert.equal(grams(result.state), grams(s));
  return result.state;
}
const reserved = send(demo(), "reserve"),
  active = send(reserved, "start", { target: "c0" });
const half = send(active, "advance", { minutes: 15 });
test("atomic failure, oversubscription and duplicate delivery", () => {
  const full = send(reserved, "reserve"),
    before = structuredClone(full);
  assert.throws(() => send(full, "reserve"));
  assert.deepEqual(full, before);
  assert.throws(
    () => send(reserved, "reserve", { id: "c0", revision: 0 }),
    /Stale/,
  );
  assert.throws(() => send(full, "advance", { minutes: 0.5 }));
  assert.throws(() => send(full, "reserve", { worldId: "unknown" }));
  assert.equal(grams(initial("founder", 1)), 0);
});
test("cancel reservation or WIP exactly once", () => {
  for (const state of [reserved, half]) {
    const cancelled = send(state, "cancel", { target: "c0" });
    assert.deepEqual(cancelled.entities, demo().entities);
    assert.throws(() => send(cancelled, "cancel", { target: "c0" }));
  }
});
test("deterministic minute ticks, no offline time and mid-job restore", async () => {
  const restored = await restore(
    JSON.parse(JSON.stringify(await checkpoint(half))),
  );
  assert.deepEqual(restored, half);
  const complete = send(restored, "advance", { minutes: 15 });
  assert.equal(complete.entities.forager_pouch, 1);
  assert.equal(complete.jobs.length, 0);
  assert.equal(complete.rng, send(active, "advance", { minutes: 30 }).rng);
  assert.deepEqual(complete, send(half, "advance", { minutes: 15 }));
  assert.equal(
    send(complete, "advance", { minutes: 100 }).entities.forager_pouch,
    1,
  );
});
test("migration preserves original, rejects unknown versions, corruption and wrong content", async () => {
  const { checksum, residualGrams, ...body } = await checkpoint(half);
  const sign = async <T extends object>(data: T) => ({
    ...data,
    checksum: (await import("node:crypto"))
      .createHash("sha256")
      .update(JSON.stringify(data))
      .digest("hex"),
  });
  const old = await sign({ ...body, schemaVersion: 0 });
  assert.deepEqual(await restore(old), half);
  assert.equal(old.schemaVersion, 0);
  await assert.rejects(restore({ ...old, tick: 400 }));
  for (const patch of [
    { schemaVersion: 3 },
    { contentHash: "wrong" },
    { jobs: [...half.jobs, ...half.jobs] },
    { tick: -1 },
  ])
    await assert.rejects(restore(await sign({ ...half, ...patch })));
});
