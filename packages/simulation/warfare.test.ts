import test from "node:test";
import assert from "node:assert/strict";
import { valley } from "./valley.ts";
import { adult } from "./families.ts";
import { day } from "./tribe.ts";
import { generate, blocked, z, adjacent } from "./world.ts";

function setup() {
  const { cells, origins } = generate(98);
  const w = valley(cells, origins);
  w.towns[0].works.auto = true;
  for (let i = 0; i < limit && !w.war.plan; i++) w.tick();
  const c = w.war.plan!;
  assert.equal(c?.phase, "Review");
  assert.equal(w.relations.state, "Rivalry");
  assert.equal(c.raiders.length, 2);
  assert.ok(c.from.people.filter(adult).length > c.raiders.length);
  assert.ok([...c.raiders, ...c.guards].every(adult));
  return { cells, w, c };
}
const limit = 14 * day;
test("the player can prevent an invasion and stale decisions cannot launch one", () => {
  const { w, c } = setup();
  w.war.resolve(c, false);
  w.war.resolve(c, true);
  for (let i = 0; i < 2 * day; i++) w.tick();
  assert.equal(w.war.plan, undefined);
  assert.equal(w.war.owner, undefined);
  assert.match(w.war.history[0]!, /called off/);
  assert.ok(w.records.every((p) => !p.leaving));
});
test("blocked approaches cause a stand down and no losses", () => {
  const { w, c, cells } = setup();
  for (const tile of cells.values()) if (z(tile.i) === 66) tile.water = true;
  w.war.resolve(c, true);
  for (let i = 0; i < day && w.war.plan; i++) w.tick();
  assert.match(w.war.history[0]!, /No safe approach/);
  assert.ok([...cells.values()].every((t) => !t.transit));
  assert.ok(w.records.every((p) => !p.leaving));
});
test("automatic invasion walks both ways, resolves three rounds, reconciles supplies and releases territory at truce", () => {
  const { w, c, cells } = setup();
  const all = [...c.raiders, ...c.guards];
  const last = all.map((p) => p.at);
  let steps = 0;
  for (let i = 0; i < 3 * day && w.war.plan; i++) {
    w.tick();
    assert.equal(w.move, undefined);
    all.forEach((p, j) => {
      if (p.at !== last[j]) {
        assert.ok(adjacent(last[j]!).includes(p.at));
        assert.ok(!blocked(cells.get(p.at)!));
        last[j] = p.at;
        steps++;
      }
    });
  }
  assert.ok(steps > 300);
  assert.equal(c.round, 3);
  assert.equal(w.war.owner, c.from);
  assert.ok(w.war.history.some((e) => e.includes("Seized 1 food")));
  assert.ok(
    all.every(
      (p) => p.health > 0 && p.health < 100 && p.at === p.home && !p.leaving,
    ),
  );
  assert.ok([...cells.values()].every((t) => !t.transit));
  for (const t of w.towns)
    for (const k of ["food", "water"] as const)
      assert.equal(t.camp.stock[k], t.camp.delivered[k] - t.camp.used[k]);
  assert.equal(w.control.pending?.kind, "Occupation");
  w.control.resolve(w.control.pending!, false);
  for (let i = 0; i < 5 * day && w.war.owner; i++) w.tick();
  assert.equal(w.war.owner, undefined);
  assert.equal(w.war.front, undefined);
});
test("exhausted raiders can be repelled without taking supplies", () => {
  const { w, c } = setup();
  for (let i = 0; i < day * 2 && c.phase !== "Battle"; i++) w.tick();
  assert.equal(c.phase, "Battle");
  for (const p of c.raiders) {
    p.energy = 0;
    p.health = 60;
  }
  for (const p of c.guards) {
    p.energy = p.health = 100;
  }
  for (let i = 0; i < day && w.war.plan; i++) w.tick();
  assert.equal(w.war.owner, c.target);
  assert.ok(w.war.history.some((e) => e.includes("repelled")));
  assert.ok(!w.war.history.some((e) => e.includes("Seized")));
});
test("loss of an eligible adult cancels a proposed raid", () => {
  const { w, c } = setup();
  c.raiders[0]!.health = 40;
  w.tick();
  assert.equal(w.war.plan, undefined);
  assert.match(w.war.history[0]!, /readiness/);
});
