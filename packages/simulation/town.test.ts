import { test } from "node:test";
import assert from "node:assert/strict";
import { explore } from "./world.ts";
import { act, add, empty, time, projects, type Camp } from "./survival.ts";
import { reason, age } from "./town.ts";
const f = explore(21, 0).frame(),
  ration = f.at + 1,
  store = f.at + 2;
function build(s: Camp, id: string, i: number) {
  s.sites.push({ i, id, tiles: [i], hp: 10000, option: 1, turned: false });
}
function fixture() {
  let s = empty(21);
  s.known = ["P-V2"];
  build(s, "lean_to", f.at - 2);
  build(s, "sleeping_mat", f.at - 1);
  build(s, "sleeping_mat", f.at - 129);
  build(s, "communal_ration_point", ration);
  build(s, "covered_stockpile", store);
  time(s, 300);
  add(s, { wild_food: 5, water: 5 });
  for (const id of ["wild_food", "water"])
    s = act(s, f, { type: "deposit", id, i: ration });
  assert.equal(reason(s, 1), "");
  time(s, 1440 - s.minute);
  assert(!s.town.offer);
  time(s, 1440);
  s.health = s.energy = s.food = s.drink = 45000;
  assert(s.town.offer);
  return s;
}
function admitted() {
  let s = fixture();
  s = act(s, f, { type: "invite", person: s.town.offer!.id });
  assert.equal(s.town.people.length, 0);
  time(s, 60);
  assert.equal(s.town.people[0]?.name, "Mira");
  time(s, 360);
  return s;
}
test("admission checks consent, sleeping places, reserves and access again before entry", () => {
  const s = fixture(),
    a = { type: "invite", person: s.town.offer!.id };
  assert(!act(s, f, { ...a, type: "decline" }).town.offer);
  for (const change of [
    (v: Camp) => v.sites.pop() && v.sites.pop(),
    (v: Camp) => (v.town.stock = {}),
    (v: Camp) => (v.town.offer!.consent = false),
    (v: Camp) => (v.sites[1]!.hp = 0),
    (v: Camp) => (v.known = []),
  ]) {
    const v = structuredClone(s);
    change(v);
    assert.throws(() => act(v, f, a));
  }
  const v = act(s, f, a);
  v.town.resources = {};
  time(v, 60);
  assert.equal(v.town.people.length, 0);
  assert.match(reason(s, 2), /mat/);
});
test("one worker, one source and physical finite delivery before hauling", () => {
  let s = admitted();
  const a = {
    type: "assign",
    id: "water",
    i: store,
    person: s.town.people[0]!.id,
  };
  s = act(s, f, a);
  assert.throws(() => act(s, f, a));
  s = act(s, f, { ...a, type: "prioritize" });
  assert.equal(s.town.people[0]!.order?.priority, 2);
  for (let n = 0; n < 100 && !s.town.people[0]!.order?.cargo.length; n++)
    time(s, 1);
  const cargo = s.town.people[0]!.order!.cargo[0]!;
  assert(cargo.n > 0);
  assert.equal(Object.hasOwn(s.town.stock, store), false);
  assert.throws(() => act(s, f, { ...a, type: "release" }));
  time(s, 50);
  assert.equal(s.town.stock[store]?.[0]?.n, cargo.n);
  assert.equal(s.town.people[0]!.skills.gather, 1);
  s = act(s, f, { ...a, role: "haul", i: ration });
  time(s, 70);
  assert.equal(s.town.served, 1);
  assert.equal(s.town.stock[store]?.[0]?.n ?? 0, cargo.n - 1);
  assert.equal(
    s.town.stock[ration]!.filter((l) => l.id === "water").reduce(
      (n, l) => n + l.n,
      0,
    ),
    6,
  );
  s.town.targets.water = 0;
  assert.throws(() => act(s, f, a));
});
test("farm worker fetches water, tends once and delivers one harvest", () => {
  let s = admitted();
  const i = f.at + 128;
  build(s, "experimental_garden", i);
  Object.assign(s.sites.at(-1)!, {
    planted: s.minute,
    tended: 0,
    crop: "trial_crop",
  });
  const a = {
    type: "assign",
    person: s.town.people[0]!.id,
    role: "farm",
    i: ration,
  };
  s = act(s, f, a);
  time(s, 60);
  assert.equal(s.sites.at(-1)!.tended, 1);
  assert.equal(s.town.stock[ration]!.find((l) => l.id === "water")!.n, 4);
  assert.throws(() => act(s, f, a));
  Object.assign(s.sites.at(-1)!, { planted: s.minute - 2880, tended: 2 });
  s = act(s, f, a);
  time(s, 60);
  assert.equal(s.town.stock[ration]!.find((l) => l.id === "crop_food")!.n, 3);
  assert.throws(() => act(s, f, a));
});
test("coming of age, retirement and death keep goods accounted for", () => {
  let s = admitted();
  const p = s.town.people[0]!,
    person = p.id;
  p.born = 3 - 18 * 120;
  assert.equal(age(s, p), 17);
  assert.throws(() =>
    act(s, f, { type: "assign", person, id: "water", i: store }),
  );
  assert.throws(() => act(s, f, { type: "succession", person }));
  time(s, 1440);
  assert.equal(age(s, p), 18);
  add(s, { branch: 8 });
  for (const dead of [false, true]) {
    s.health = dead ? 0 : 10000;
    const v = act(s, f, { type: "succession", person });
    assert.equal(v.town.leader, "Mira");
    assert.equal(
      v.town.archives.flatMap((a) => a.lots).reduce((n, l) => n + l.n, 0),
      8,
    );
    assert.equal(v.town.people.length, dead ? 0 : 1);
    assert.equal(v.bag.length, 0);
  }
});
test("entry studies need manual advancement, which remains unlocked", () => {
  let s = admitted();
  s.known = projects(empty(21));
  build(s, "craft_bench", f.at + 128);
  add(s, { plant_fiber: 4, water: 2, wild_food: 2 });
  const a = { type: "begin", id: "N-M2" };
  assert.throws(() => act(s, f, a), /Neolithic/);
  assert.throws(() => act(s, f, { type: "advance" }));
  s.evidence.push("sheltered");
  s = act(s, f, { type: "advance" });
  s.evidence = [];
  s = act(s, f, a);
  assert(act(s, f, { type: "finish" }).known.includes("N-M2"));
});
