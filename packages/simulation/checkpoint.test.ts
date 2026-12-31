import { test } from "node:test";
import assert from "node:assert/strict";
import { session } from "./session.ts";
import { lessons } from "./guide.ts";
import { encode, decode, type Checkpoint } from "./checkpoint.ts";
function snapshot(f: ReturnType<ReturnType<typeof session>>): Checkpoint {
  return {
    content: "valley-a11",
    version: 8,
    guide: f.revision,
    at: f.at,
    revision: f.revision,
    camp: f.camp,
    seen: f.cells.map((c) => c.i),
    start: 0,
    build: 1,
    dye: 0,
    founder: "Ada",
    saved: 42,
    detail: 1,
  };
}
test("resume every guide step including mid-job and fog with no offline time or extra stock", async () => {
  const play = session(21, 0);
  let f = play({ type: "new", revision: 0 });
  for (const { action } of lessons(f.at)) {
    const save = await decode(await encode(snapshot(f)));
    const resume = session(21, 0, save);
    const a = { ...action, revision: f.revision };
    f = play(a);
    assert(!f.error && f.camp.health > 0);
    assert.deepEqual(resume(a), f);
  }
  assert(f.camp.approved);
});
test("reject corruption, unknown formats, invalid items and unsafe markup", async () => {
  const v = snapshot(session(21, 0)({ type: "new", revision: 0 }));
  const raw = await encode(v);
  await assert.rejects(decode(raw.replace("Ada", "Eve")));
  await assert.rejects(encode({ ...v, version: 12 } as unknown as Checkpoint));
  v.camp.town.message = "<iframe>";
  await assert.rejects(encode(v));
  v.camp.town.message = "";
  v.camp.bar[1] = "missing";
  await assert.rejects(encode(v));
});
