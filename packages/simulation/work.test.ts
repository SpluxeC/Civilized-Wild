import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { specialties } from "../content/specialties.ts";
import { generate } from "./world.ts";
import { day, tribe } from "./tribe.ts";
import { goods, jobs, targets } from "./work.ts";

test("100 additional occupations use workplaces from the correct age", () => {
  const data = JSON.parse(
    readFileSync(".generated/New_Game_Compiled_Content.json", "utf8"),
  );
  const names = new Set<string>();
  for (const r of data.professions) names.add(r.definition.name.toLowerCase());
  const before = names.size;
  const sites = new Map();
  for (const r of data.facilities) sites.set(r.definition.id, r.definition.age);
  for (const [age, groups] of Object.entries(specialties)) {
    for (const [site, titles] of Object.entries(groups)) {
      assert.equal(sites.get(site), age, site);
      for (const title of titles) names.add(title.toLowerCase());
    }
  }
  assert.equal(names.size - before, 100);
  assert.deepEqual(
    new Set(Object.values(jobs)),
    new Set(Object.values(specialties.Prehistoric).flat()),
  );
});

function valley() {
  const { cells, origins } = generate(21);
  return tribe(cells, origins[0]!);
}
test("residents respond to shortages, reserve work and respect recipe costs", () => {
  const { camp, people } = valley(),
    p = people[0]!;
  Object.assign(camp.stock, targets);
  assert.deepEqual(camp.choices(p), []);
  camp.stock.food -= 2;
  assert.deepEqual(camp.choices(p), ["food"]);
  camp.start(p, "food");
  assert.ok(!camp.choices(people[1]!).includes("food"));
  assert.equal(camp.durability, 5);
  assert.ok(camp.duration(p, "food") < camp.duration(people[1]!, "food"));
  camp.stock.cord = 0;
  assert.ok(!camp.choices(people[1]!).includes("tool"));
  camp.stock.fiber = 1;
  assert.ok(!camp.choices(people[1]!).includes("cord"));
});
test("camp goods arrive on return, are consumed, and reconcile across jobs", () => {
  const sim = valley(),
    { camp, people } = sim;
  let returning = false;
  const previous = people.map(() => 0);
  for (let i = 0; i < day * 5; i++) {
    sim.tick();
    people.forEach((p, k) => {
      const count = Object.values(p.work.experience).reduce((a, b) => a + b, 0);
      if (count !== previous[k]) assert.equal(p.at, p.home);
      previous[k] = count;
      if (p.work.cargo) {
        assert.equal(p.action, "Returning to camp");
        returning = true;
      }
    });
    for (const g of goods) {
      assert.ok(camp.stock[g] >= 0);
      assert.equal(camp.stock[g], camp.delivered[g] - camp.used[g]);
    }
  }
  assert.ok(returning);
  assert.ok(
    people.every((p) => Object.values(p.work.experience).some((n) => n > 0)),
  );
  assert.ok(
    people.some(
      (p) => Object.values(p.work.experience).filter((n) => n > 0).length > 1,
    ),
  );
  for (const g of goods) assert.ok(camp.used[g] > 0, g);
  assert.equal(camp.used.stone, camp.used.wood);
  assert.equal(camp.used.stone, camp.used.cord);
  assert.equal(camp.used.fiber % 2, 0);
  assert.ok(
    [...sim.sources.values()].some((s) => s.kind === "stone" && s.stock === 0),
  );
});
