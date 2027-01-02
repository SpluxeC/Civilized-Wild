import test from "node:test";
import assert from "node:assert/strict";
import { market } from "./market.ts";
import { day } from "./tribe.ts";
import { goods } from "./work.ts";
import { valley } from "./valley.ts";
import { generate } from "./world.ts";

function setup() {
  const { cells, origins } = generate(21);
  const w = valley(cells, origins),
    [a, b] = w.towns;
  a.works.auto = true;
  for (let i = 0; i < 16 * day && !w.market.pending; i++) w.tick();
  const proposal = w.market.pending!;
  assert.ok(proposal);
  assert.equal(w.relations.state, "Alliance");
  assert.ok(w.market.swaps >= 2);
  return { w, a, b, proposal };
}
test("ordinary production leads to barter, one currency issue and paid trade with conserved balances", () => {
  const { w, a, b, proposal } = setup(),
    m = w.market;
  assert.equal(m.balance(a) + m.balance(b), 0);
  while (a.minute < proposal.deadline) w.tick();
  assert.equal(m.balance(a), 10);
  assert.equal(m.balance(b), 10);
  assert.ok(m.history.some((e) => e.includes("traded")));
  for (let i = 0; i < day * 25; i++) {
    w.tick();
    if (i % 60 === 0) {
      assert.ok(m.balance(a) >= 0 && m.balance(b) >= 0);
      assert.equal(m.balance(a) + m.balance(b), 20);
      for (const t of w.towns)
        for (const k of goods)
          assert.equal(t.camp.stock[k], t.camp.delivered[k] - t.camp.used[k]);
    }
  }
  assert.ok(m.sales > 0);
  const before = m.balance(a);
  m.resolve(proposal, true);
  assert.equal(m.balance(a), before);
});
test("deferring beads keeps barter and blocks a stale approval", () => {
  const { w, a, b, proposal } = setup(),
    m = w.market;
  m.resolve(proposal, false);
  m.resolve(proposal, true);
  for (let i = 0; i < day * 4 - 1; i++) w.tick();
  assert.equal(m.pending, undefined);
  assert.equal(m.balance(a) + m.balance(b), 0);
  assert.equal(m.beads, false);
});
function marketDay() {
  const { w, a, b } = setup();
  let open = true,
    minute = a.minute;
  Object.defineProperty(a, "minute", { get: () => minute });
  const m = market(w.towns, w.relations, () => open);
  function stock() {
    for (const t of w.towns) for (const k of goods) t.camp.stock[k] = 0;
    a.camp.stock.wood = 3;
    b.camp.stock.stone = 3;
  }
  function run(reason = "") {
    minute += day;
    m.tick(reason);
  }
  stock();
  return {
    w,
    a,
    b,
    m,
    stock,
    run,
    close() {
      open = false;
    },
  };
}
test("barter needs compatible values, an open route and available partners", () => {
  const { a, b, m, run, close } = marketDay();
  run("Migration");
  assert.equal(m.swaps, 0);
  b.camp.stock.stone = 4;
  assert.equal(m.price("stone"), 1);
  assert.equal(m.price("wood"), 2);
  run();
  assert.equal(m.swaps, 0);
  b.camp.stock.stone = 3;
  run();
  assert.equal(m.swaps, 1);
  assert.deepEqual(
    [
      a.camp.stock.wood,
      a.camp.stock.stone,
      b.camp.stock.wood,
      b.camp.stock.stone,
    ],
    [2, 1, 1, 2],
  );
  close();
  a.camp.stock.stone = b.camp.stock.wood = 0;
  run();
  assert.equal(m.swaps, 1);
  assert.match(m.report(a), /blocked/);
});
test("buyers cannot overspend and sellers keep their food reserve", () => {
  const { a, b, m, run, stock } = marketDay();
  run();
  stock();
  run();
  m.resolve(m.pending!, true);
  stock();
  b.camp.stock.stone = 0;
  a.camp.stock.wood = 0;
  a.camp.stock.food = 3;
  run();
  assert.equal(m.sales, 0);
  for (let i = 0; i < 14; i++) {
    a.camp.stock.food = 6;
    b.camp.stock.food = 0;
    run();
  }
  assert.equal(m.sales, 10);
  assert.equal(m.balance(b), 0);
  assert.equal(m.balance(a), 20);
  assert.equal(b.camp.stock.food, 0);
});
test("occupation blocks commerce even while tribute is paid", () => {
  const { cells, origins } = generate(98),
    w = valley(cells, origins);
  w.towns[0].works.auto = true;
  for (let i = 0; i < 17 * day; i++) w.tick();
  assert.ok(w.control.rule);
  assert.match(w.market.report(w.towns[0]), /foreign control/);
  assert.equal(w.market.swaps + w.market.sales, 0);
});
