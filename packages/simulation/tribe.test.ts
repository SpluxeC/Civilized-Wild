import test from "node:test";
import assert from "node:assert/strict";
import { day, tribe } from "./tribe.ts";
import { adjacent, blocked, generate } from "./world.ts";

test("the tribe meets its own needs for ten days on different maps", () => {
  for (const seed of [21, 1, 120, 57, 923]) {
    const { cells, origins } = generate(seed),
      sim = tribe(cells, origins[0]!);
    const seen = sim.people.map(() => new Set<string>());
    const previous = sim.people.map((p) => p.at);
    for (let n = 0; n < 10 * day; n++) {
      sim.tick();
      sim.people.forEach((p, i) => {
        seen[i]!.add(p.action);
        assert.ok(
          p.health > 0,
          p.name + " on seed " + seed + " at " + sim.minute,
        );
        assert.ok(p.bag.water >= 0 && p.bag.food >= 0);
        if (previous[i] !== p.at) {
          assert.ok(adjacent(previous[i]!).includes(p.at));
          assert.ok(!blocked(cells.get(p.at)!));
          previous[i] = p.at;
        }
      });
    }
    for (const actions of seen)
      for (const task of [
        "Picking berries",
        "Filling water",
        "Sleeping",
        "Eating",
        "Drinking",
        "Going home",
      ])
        assert.ok(actions.has(task), task);
  }
});
test("one last portion cannot be claimed twice and a dry spring refills", () => {
  const { cells, origins } = generate(21),
    sim = tribe(cells, origins[0]!);
  const [site, source] = [...sim.sources].find(
    ([i]) => i === origins[0]! - 254,
  )!;
  sim.sources.clear();
  sim.sources.set(site, source);
  source.stock = 1;
  for (const p of sim.people) {
    p.water = 31;
    p.food = 100;
  }
  for (let n = 0; n < 60; n++) {
    sim.tick();
    assert.ok(sim.people.filter((p) => p.source === site).length <= 1);
  }
  assert.equal(source.stock, 0);
  assert.equal(cells.get(site)?.depleted, true);
  assert.equal(sim.people.filter((p) => p.water > 50).length, 1);
  while (sim.minute < source.ready) sim.tick();
  assert.equal(cells.get(site)?.depleted, false);
  assert.equal(source.stock, 42);
});
test("unreachable supplies do not feed residents or allow walking through a river", () => {
  const { cells, origins } = generate(21),
    sim = tribe(cells, origins[0]!);
  const p = sim.people[0]!;
  for (const i of adjacent(p.at)) {
    cells.get(i)!.water = true;
    sim.sources.delete(i);
  }
  p.water = 1;
  for (let i = 0; i < 350; i++) sim.tick();
  assert.equal(p.health, 0);
  assert.equal(p.action, "Died");
  assert.equal(p.at, p.home);
  assert.equal(p.bag.water, 0);
});
