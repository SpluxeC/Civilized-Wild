import test from "node:test";
import assert from "node:assert/strict";
import { valley } from "./valley.ts";
import { adult } from "./families.ts";
import { day } from "./tribe.ts";
import { generate } from "./world.ts";
function campaign() {
  const { cells, origins } = generate(98);
  const w = valley(cells, origins);
  w.towns[0].works.auto = true;
  function until(condition: () => boolean, days: number) {
    for (let i = 0; i < days * day && !condition(); i++) w.tick();
    assert.ok(condition());
  }
  until(() => !!w.control.pending, 15);
  const first = w.control.pending!;
  assert.equal(first.kind, "Occupation");
  assert.equal(first.ruler, w.towns[1]);
  return { w, until, first, control: w.control };
}
test("a victorious camp can occupy and annex without losing residents, buildings or inventory, then release the camp", () => {
  const { w, until, control, first } = campaign();
  const { ruler, subject } = first;
  const residents = subject.people.filter((p) => p.health);
  const buildings = [...subject.works.done];
  until(() => control.rule?.phase === "Occupied", 1);
  assert.equal(subject.council.office, undefined);
  assert.equal(subject.council.pending, undefined);
  until(() => control.rule?.phase === "Annexed", 4);
  assert.ok(control.history.some((e) => e.includes("paid 1")));
  assert.ok(control.history.some((e) => e.includes("collapsed")));
  assert.equal(subject.council.policy, ruler.council.policy);
  assert.ok(residents.every((p) => p.health && subject.people.includes(p)));
  for (const [tile, type] of buildings)
    assert.equal(subject.works.done.get(tile), type);
  for (const t of w.towns)
    for (const k of ["food", "water"] as const)
      assert.equal(t.camp.stock[k], t.camp.delivered[k] - t.camp.used[k]);
  until(() => control.pending?.kind === "Independence", 8);
  assert.equal(w.move, undefined);
  assert.equal(w.war.plan, undefined);
  assert.equal(w.relations.pending, undefined);
  until(() => !control.rule, 1);
  assert.equal(w.relations.state, "Neutral");
  assert.equal(w.war.owner, undefined);
  until(() => !!subject.council.office, 1);
});
test("blocking annexation restores local control and a stale acceptance is ignored", () => {
  const { control, first, until } = campaign();
  control.resolve(first, true);
  until(() => control.pending?.kind === "Annexation", 3);
  const choice = control.pending!;
  control.resolve(choice, false);
  control.resolve(choice, true);
  assert.equal(control.rule, undefined);
  assert.equal(control.pending, undefined);
  assert.match(control.history[0]!, /regained independence/);
});
test("losing the adult majority during review cancels occupation", () => {
  const { control, first } = campaign();
  first.ruler.people.find(adult)!.health = 0;
  control.resolve(first, true);
  assert.equal(control.rule, undefined);
  assert.match(control.history[0]!, /withdrew/);
});
test("an abandoned settlement releases its claim and can be resettled by a group", () => {
  const { control, first, w, until } = campaign();
  control.resolve(first, true);
  for (const p of first.ruler.people) p.health = 0;
  w.tick();
  assert.ok(control.ruins.has(first.ruler));
  assert.equal(control.rule, undefined);
  assert.equal(w.relations.contact, false);
  until(() => !control.ruins.has(first.ruler), 40);
  assert.ok(first.ruler.people.filter(adult).length >= 2);
  assert.ok(control.history.some((e) => e.includes("resettled")));
});
test("a delayed independence decision is reconsidered after three days", () => {
  const { w, control, until } = campaign();
  until(() => control.pending?.kind === "Independence", 10);
  control.resolve(control.pending!, false);
  for (let i = 0; i < day * 3 - 1; i++) w.tick();
  assert.equal(control.pending, undefined);
  assert.equal(control.rule?.phase, "Annexed");
  until(() => control.pending?.kind === "Independence", 8);
});
