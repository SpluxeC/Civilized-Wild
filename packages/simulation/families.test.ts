import test from "node:test";
import assert from "node:assert/strict";
import { capacity, stage } from "./families.ts";
import { tribe, day } from "./tribe.ts";
import { generate } from "./world.ts";
function camp() {
  const { cells, origins } = generate(21);
  return tribe(cells, origins[0]!);
}
function newborn() {
  const s = camp();
  s.works.auto = true;
  while (s.people.length === 5 && s.minute < day * 5) s.tick();
  const child = s.people[5]!;
  assert.ok(child);
  assert.equal(stage(child), "Infant");
  return { s, child };
}
test("households wait for housing and real supplies", () => {
  const s = camp();
  for (let i = 0; i < day * 4; i++) s.tick();
  assert.ok(s.people.some((p) => p.life.partner));
  assert.equal(s.people.length, 5);
  const { s: family, child } = newborn();
  assert.equal(child.life.generation, 2);
  for (const name of child.life.parents) {
    const parent = family.people.find((p) => p.name === name)!;
    assert.ok(parent.life.children.includes(child.name));
    assert.ok(family.family.related(child, parent));
  }
  child.food = 30;
  child.water = 30;
  const { stock } = family.camp;
  stock.water = stock.food = 2;
  family.family.care(child, family.minute);
  assert.equal(stock.water, 1);
  assert.equal(stock.food, 1);
});
test("a surviving parent takes over care when a guardian dies", () => {
  const { s, child } = newborn();
  const first = s.people.find((p) => p.name === child.life.guardian)!;
  first.health = 0;
  s.tick();
  assert.equal(first.life.death, "hardship");
  assert.equal(child.life.guardian, child.life.parents[1]);
  assert.ok(!s.council.office?.members.includes(first.name));
});
test("children learn without working or voting and join adult society at 18", () => {
  const { s, child } = newborn();
  let voted = false,
    worked = false;
  for (let i = 0; i < day * 24; i++) {
    s.tick();
    const voter =
      s.council.pending?.kind === "Leadership" &&
      s.council.pending.votes.some((v) => v.voter === child.name);
    if (child.life.age < 18) {
      assert.equal(child.work.role, undefined);
      assert.notEqual(s.works.site?.builder, child);
      assert.ok(!voter && !s.council.office?.members.includes(child.name));
      assert.equal(child.life.partner, "");
    } else {
      if (voter) voted = true;
      if (child.work.role) worked = true;
    }
  }
  assert.ok(voted && worked);
  assert.ok(child.life.mentor);
  assert.equal(child.life.guardian, "");
});
test("four generations keep distinct records, respect kinship and replace elders", () => {
  const s = camp();
  s.works.auto = true;
  const founders = s.people.slice();
  for (let i = 0; i < day * 75; i++) {
    s.tick();
    if (i % 60) continue;
    const living = s.people.filter((p) => p.health);
    assert.ok(living.length <= capacity);
    assert.equal(new Set(living.map((p) => p.home)).size, living.length);
    for (const p of living) {
      if (!p.life.partner) continue;
      const partner = living.find((q) => q.name === p.life.partner)!;
      assert.equal(partner.life.partner, p.name);
      assert.ok(!s.family.related(p, partner));
    }
  }
  assert.ok(founders.every((p) => p.life.death === "old age"));
  assert.ok(s.people.some((p) => p.life.generation >= 4 && p.health));
  assert.equal(new Set(s.people.map((p) => p.name)).size, s.people.length);
  assert.ok(
    s.council.office &&
      !founders.some((p) => p.name === s.council.office?.leader),
  );
});
