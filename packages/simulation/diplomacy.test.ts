import test from "node:test";
import assert from "node:assert/strict";
import { valley } from "./valley.ts";
import { generate } from "./world.ts";
import { day } from "./tribe.ts";

function setup() {
  const { cells, origins } = generate(21);
  const w = valley(cells, origins);
  const [a, b] = w.towns,
    d = w.relations;
  let minute = 0;
  Object.defineProperty(a, "minute", { get: () => minute });
  const until = (n: number) => {
    while (minute < n) {
      minute++;
      d.tick(false);
    }
  };
  until(60);
  assert.equal(d.contact, false);
  b.people.push(...a.people.splice(3));
  until(240);
  assert.equal(d.pending?.kind, "Mutual aid");
  return { a, b, d, until, plan: d.pending! };
}
test("delayed talks and an obsolete speaker cannot authorize a treaty", () => {
  const { d, plan, until, a, b } = setup();
  d.resolve(plan, false);
  d.resolve(plan, true);
  for (const t of [a, b]) t.camp.stock.water = t.camp.stock.food = 2;
  until(2 * day);
  assert.equal(d.pending, undefined);
  assert.equal(d.state, "Neutral");
  until(2 * day + 240);
  assert.ok(d.pending);
  a.people.shift();
  until(3 * day);
  assert.equal(d.state, "Neutral");
  assert.match(d.history[0]!, /speaker/);
});
test("mutual aid reconciles both inventories and respects reserves, then expires", () => {
  const { a, b, d, until, plan } = setup();
  until(plan.deadline);
  assert.equal(d.state, "Mutual aid");
  a.camp.stock.food = 3;
  b.camp.stock.water = 2;
  until(day + 720);
  assert.deepEqual(
    [
      a.camp.stock.food,
      b.camp.stock.food,
      b.camp.stock.water,
      a.camp.stock.water,
    ],
    [2, 1, 2, 0],
  );
  assert.equal(a.camp.used.food, b.camp.delivered.food);
  const end = d.expires;
  for (let n = 2; n <= 5; n++) {
    until(n * day + 720);
    if (d.pending) d.resolve(d.pending, false);
  }
  until(end);
  assert.equal(d.state, "Neutral");
  assert.equal(d.expires, 0);
});
test("reciprocal trust leads to an alliance and larger deliveries, lost contact ends it", () => {
  const { a, b, d, until } = setup();
  for (const t of [a, b]) t.camp.stock.food = t.camp.stock.water = 4;
  until(5 * day + 30);
  assert.equal(d.state, "Alliance");
  b.camp.stock.food = 0;
  until(5 * day + 720);
  assert.equal(b.camp.stock.food, 2);
  b.people.length = 0;
  until(6 * day);
  assert.equal(d.contact, false);
  assert.equal(d.state, "Neutral");
  assert.deepEqual(d.opinions, [0, 0]);
});
test("unequal shortages can cause rivalry and restored supplies permit a truce", () => {
  const { a, b, d, until, plan } = setup();
  d.resolve(plan, false);
  a.camp.stock.food = a.camp.stock.water = 5;
  until(3 * day + 1);
  assert.equal(d.state, "Rivalry");
  assert.equal(b.camp.stock.food, 0);
  b.camp.stock.food = b.camp.stock.water = 5;
  until(9 * day + 5);
  assert.ok(d.history.some((e) => e.includes("Truce took effect")));
});
test("a raid without occupation can lead to truce and alliance", () => {
  const { cells, origins } = generate(98);
  const w = valley(cells, origins);
  w.towns[0].works.auto = true;
  const states: string[] = [];
  for (let i = 0; i < day * 22; i++) {
    w.tick();
    if (w.control.pending) w.control.resolve(w.control.pending, false);
    const state = w.relations.state;
    if (states.at(-1) !== state) states.push(state);
    if (state === "Rivalry") assert.equal(w.move, undefined);
  }
  assert.deepEqual(states, [
    "Neutral",
    "Rivalry",
    "Neutral",
    "Mutual aid",
    "Alliance",
  ]);
  for (const t of w.towns)
    for (const k of ["food", "water"] as const)
      assert.equal(t.camp.stock[k], t.camp.delivered[k] - t.camp.used[k]);
});
