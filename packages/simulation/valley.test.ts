import test from "node:test";
import assert from "node:assert/strict";
import { canFound, valley } from "./valley.ts";
import { adult, capacity } from "./families.ts";
import { day } from "./tribe.ts";
import { generate, adjacent, blocked, z } from "./world.ts";
function prepare(seed = 21) {
  const { cells, origins } = generate(seed);
  const w = valley(cells, origins);
  w.towns[0].works.auto = true;
  for (let i = 0; i < day * 5 && !w.move; i++) w.tick();
  assert.equal(w.move?.phase, "Review");
  return { w, cells, proposal: w.move! };
}
test("one resident, a duplicate, or a guardian with only a child cannot found a settlement", () => {
  const { w, proposal } = prepare();
  const founder = proposal.group[0]!,
    child = w.records.find((p) => !adult(p))!;
  assert.ok(child);
  for (const group of [[founder], [founder, founder], [founder, child]])
    assert.equal(canFound(group), false);
  assert.ok(canFound(proposal.group));
  const others = proposal.group.filter((p) => p !== founder && adult(p));
  for (const p of others) p.health = 0;
  w.tick();
  assert.equal(w.move, undefined);
  assert.equal(w.towns[1].people.length, 0);
});
test("asking a group to stay cancels the move and stale approvals do nothing", () => {
  const { w, proposal } = prepare();
  w.resolve(proposal, false);
  w.resolve(proposal, true);
  for (let i = 0; i < day * 2; i++) w.tick();
  assert.equal(w.towns[1].people.length, 0);
  assert.ok(w.records.every((p) => !p.leaving));
  assert.match(w.latest, /agreed to stay/);
});
test("an impassable river cancels migration without losing residents", () => {
  const { w, cells, proposal } = prepare();
  for (const c of cells.values()) if (z(c.i) === 66) c.water = true;
  w.resolve(proposal, true);
  for (let i = 0; i < day && w.move; i++) w.tick();
  assert.match(w.latest, /No safe route/);
  assert.equal(w.records.length, w.towns[0].people.length);
  assert.equal(w.towns[1].people.length, 0);
});
test("founders walk on open ground, arrive together and keep their households and inventories", () => {
  for (const seed of [21, 1, 120, 57, 923]) {
    const { w, cells, proposal } = prepare(seed);
    const [a, b] = w.towns;
    assert.equal(a.sources, b.sources);
    assert.notEqual(a.camp.stock, b.camp.stock);
    for (const child of proposal.group.filter((p) => !adult(p)))
      assert.ok(proposal.group.some((p) => p.name === child.life.guardian));
    const at = proposal.group.map((p) => p.at);
    let walked = false;
    for (let i = 0; i < day * 3 && !b.people.length; i++) {
      w.tick();
      if (w.move?.phase === "Traveling") {
        assert.equal(b.people.length, 0);
        proposal.group.forEach((p, k) => {
          if (p.action === "Migrating" && p.at !== at[k] && walked)
            assert.ok(adjacent(at[k]!).includes(p.at));
          assert.ok(!blocked(cells.get(p.at)!));
          at[k] = p.at;
        });
        walked = true;
      }
    }
    assert.ok(walked);
    assert.ok(canFound(b.people));
    assert.equal(b.people.length, proposal.group.length);
    for (const p of b.people) {
      assert.equal(p.home, p.at);
      assert.ok(!a.people.includes(p));
    }
    assert.equal(new Set([...a.people, ...b.people]).size, w.records.length);
    assert.equal(
      [...cells.values()].some((c) => c.transit),
      false,
    );
  }
});
test("independent camps elect leaders, produce goods, and allow solo moves to established settlements", () => {
  const { w } = prepare();
  let solo = false;
  for (let i = 0; i < day * 34; i++) {
    w.tick();
    const m = w.move;
    if (m?.phase === "Traveling" && !m.founding && m.group.length === 1)
      solo = true;
    if (i % 60 === 0)
      for (const town of w.towns)
        assert.ok(town.people.filter((p) => p.health).length <= capacity);
  }
  assert.ok(solo);
  assert.ok(w.history.some((t) => t.includes(" joined ")));
  assert.ok(
    w.towns.every(
      (t) => t.council.office && t.camp.delivered.food && t.works.done.size > 0,
    ),
  );
  assert.notEqual(
    w.towns[0].council.office!.leader,
    w.towns[1].council.office!.leader,
  );
  assert.equal(w.records.length, new Set(w.records.map((p) => p.name)).size);
});
