import test from "node:test";
import assert from "node:assert/strict";
import { generate } from "./world.ts";
import { day, tribe } from "./tribe.ts";
import { buildings, plans } from "./construction.ts";
function valley(seed = 21) {
  const { cells, origins } = generate(seed);
  return { cells, s: tribe(cells, origins[0]!) };
}
function ready() {
  const { cells, s } = valley();
  const w = s.works;
  while (!w.offer && s.minute < day) s.tick();
  assert.ok(w.offer);
  const at = w.plots.find((i) => !w.problem(i))!;
  assert.ok(at >= 0);
  return { s, cells, w, at, kind: w.offer.kind };
}
test("manual approval validates the site and charges the selected recipe exactly once", () => {
  const { s, w, at, cells } = ready();
  const before = { ...s.camp.stock };
  assert.equal(w.auto, false);
  assert.equal(w.done.size, 0);
  const kind = "campfire";
  assert.ok(w.available(kind));
  for (const i of [s.people[0]!.home, -1, [...s.sources.keys()][0]!])
    assert.ok(w.approve(kind, i));
  assert.deepEqual(s.camp.stock, before);
  const c = cells.get(at)!;
  c.water = true;
  assert.ok(w.problem(at));
  c.water = false;
  const h = c.heights;
  c.heights = [0, 0, 0, 100];
  assert.ok(w.problem(at));
  c.heights = h;
  s.people[0]!.path.push(at);
  assert.ok(w.problem(at));
  s.people[0]!.path.pop();
  assert.equal(w.approve(kind, at), "");
  assert.ok(w.approve(kind, at));
  assert.equal(c.occupied, true);
  assert.equal(before.wood - s.camp.stock.wood, plans[kind].cost.wood);
  assert.equal(before.stone - s.camp.stock.stone, plans[kind].cost.stone);
  assert.equal(w.done.size, 0);
  for (let i = 0; i < day && !w.done.size; i++) s.tick();
  assert.equal(w.done.get(at), kind);
  assert.ok(w.problem(at));
});
test("deferring a proposal spends nothing and construction waits for approval", () => {
  const { s, w } = ready();
  const before = { ...s.camp.stock };
  w.decline();
  assert.deepEqual(s.camp.stock, before);
  for (let n = 0; n < day * 2; n++) s.tick();
  assert.equal(w.site, undefined);
  assert.equal(w.done.size, 0);
});
test("a second resident can finish a site after the first builder dies", () => {
  const { s, w, at, kind } = ready();
  assert.equal(w.approve(kind, at), "");
  for (let i = 0; i < day && !w.site?.builder; i++) s.tick();
  const first = w.site!.builder!;
  first.health = 0;
  for (let i = 0; i < day * 2 && !w.done.size; i++) s.tick();
  assert.equal(w.done.get(at), kind);
});
test("Auto-build finishes each plan once and leaves paths usable over ten days", () => {
  for (const seed of [21, 1, 120, 57, 923]) {
    const { s, cells } = valley(seed);
    s.works.auto = true;
    for (let i = 0; i < day * 10; i++) {
      s.tick();
      for (const p of s.people) {
        assert.ok(p.health > 0);
        assert.ok(!cells.get(p.at)!.occupied);
      }
    }
    assert.deepEqual(new Set(s.works.done.values()), new Set(buildings));
    assert.equal(s.works.done.size, buildings.length);
    assert.deepEqual(s.camp.upgrades, { storage: true, bench: true });
  }
});
test("switching Auto-build off preserves the current project without approving another", () => {
  const { w, s } = ready();
  w.auto = true;
  for (let i = 0; i < 100 && !w.site; i++) s.tick();
  assert.ok(w.site);
  w.auto = false;
  for (let i = 0; i < day * 3; i++) s.tick();
  assert.equal(w.done.size, 1);
});
