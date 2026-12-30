import { test } from "node:test";
import assert from "node:assert/strict";
import { explore, type Frame } from "./world.ts";
import {
  act,
  add,
  count,
  empty,
  time,
  definition,
  projects,
  left,
  mass,
  weather,
  items,
  jobs,
  type Action,
  type Camp,
} from "./survival.ts";
const frame = explore(21, 0).frame();
function source(name: string) {
  return frame.cells.find(
    (c) =>
      c.feature === name &&
      Math.abs((c.i % 128) - (frame.at % 128)) <= 3 &&
      Math.abs(Math.floor(c.i / 128) - Math.floor(frame.at / 128)) <= 3,
  )!.i;
}
function start(s: Camp, id: string, i = frame.at, option = 1) {
  return act(s, frame, { type: "begin", id, i, option });
}
function finish(s: Camp) {
  return act(s, frame, { type: "finish" });
}
function run(s: Camp, id: string, i = frame.at, option = 1) {
  return finish(start(s, id, i, option));
}
test("empty founder survives one full day with physical food, water and sleep", () => {
  let s = empty(21);
  assert.equal(mass(s), 0);
  s = run(s, "forage", source("food"));
  s = run(s, "freshwater_access", source("spring"));
  for (let h = 0; h < 12; h++) s = act(s, frame, { type: "wait" });
  for (const id of ["wild_food", "water"])
    s = act(s, frame, { type: "use", id });
  for (let h = 0; h < 4; h++) s = act(s, frame, { type: "wait" });
  s = act(s, frame, { type: "sleep" });
  assert.equal(s.minute, 1461);
  assert(s.food > 0 && s.drink > 0 && s.energy > 0 && s.health > 40000);
  const poor = empty(21);
  time(poor, 1440);
  assert(poor.health < s.health && poor.food === 0 && poor.drink === 0);
  assert.notEqual(weather(s), weather(empty(21)));
  time(s, 1419);
  assert.equal(count(s, "wild_food"), 1);
  time(s, 15);
  assert.equal(count(s, "wild_food"), 0);
});
test("finite site, stale output rejection, weight and slots", () => {
  let s = empty(21);
  const rock = source("stone");
  for (let i = 0; i < 6; i++) s = run(s, "loose_stone", rock);
  assert.equal(count(s, "raw_stone"), 12);
  assert.equal(left(s, rock, "loose_stone"), 0);
  assert.throws(() => start(s, "loose_stone", rock));
  const full = empty(21);
  add(full, { log: 10 });
  const during = start(full, "forage", source("food"));
  assert.throws(() => finish(during), /Pack full/);
  assert.equal(mass(during), 50000);
  assert.equal(left(during, source("food"), "forage"), 21);
  const slots = empty(21);
  add(slots, { forager_pouch: 24 });
  assert.throws(() => add(slots, { branch: 1 }), /Pack full/);
  assert.throws(() => act(full, frame, { type: "pin", slot: 6, id: "log" }));
});
test("equipped tool required, wears and stays in one physical lot", () => {
  let s = empty(21);
  s.known = ["P-F1"];
  add(s, { stone_axe: 1 }, 5);
  const oak = source("oak");
  assert.throws(() => start(s, "harvest_wood", oak), /Equip/);
  s = act(s, frame, { type: "use", id: "stone_axe" });
  s = run(s, "harvest_wood", oak);
  assert.equal(count(s, "stone_axe"), 1);
  assert.equal(count(s, "log"), 1);
  assert(s.bag[0]!.hp < 10000);
  assert.equal(s.bag[0]!.q, 5);
  assert.throws(() => start(s, "harvest_wood", oak));
});
test("building WIP, cancellation, salvage ceiling, station and repair", () => {
  let s = empty(21);
  s.known = ["P-S2"];
  add(s, { branch: 6, raw_stone: 3, wild_food: 1 });
  assert.throws(() => start(s, "r_cook_wild"), /campfire/);
  const before = mass(s);
  s = start(s, "campfire", frame.at + 1);
  s = act(s, frame, { type: "work" });
  assert.equal(s.work!.remaining, 15);
  assert.equal(mass(s), before);
  assert.equal(mass(act(s, frame, { type: "cancel" })), before);
  s = finish(s);
  assert.equal(s.minute, 30);
  assert.throws(() => finish(s));
  s = run(s, "r_cook_wild");
  assert.equal(count(s, "cooked_food"), 1);
  assert.throws(() => start(s, "campfire", frame.at + 1));
  time(s, 1440);
  add(s, { raw_stone: 1 });
  s = act(s, frame, { type: "repair", i: frame.at + 1 });
  assert.equal(s.sites[0]!.hp, 10000);
  const load = mass(s);
  s = act(s, frame, { type: "salvage", i: frame.at + 1 });
  assert(mass(s) - load <= definition("campfire").salvage);
  assert.throws(() => act(s, frame, { type: "salvage", i: frame.at + 1 }));
});
test("garden cohorts debit inputs once and cannot be harvested twice", () => {
  let s = empty(21);
  s.known = ["P-A2"];
  add(s, {
    seed_stock: 1,
    digging_stick: 1,
    water: 4,
    plant_fiber: 1,
    branch: 1,
  });
  s = act(s, frame, { type: "use", id: "digging_stick" });
  s = run(s, "experimental_garden");
  s = run(s, "trial_crop");
  assert.equal(count(s, "seed_stock"), 0);
  for (let d = 0; d < 2; d++) {
    s = act(s, frame, { type: "tend" });
    assert.throws(() => act(s, frame, { type: "harvest" }));
    time(s, 1432);
  }
  s = act(s, frame, { type: "harvest" });
  assert.equal(count(s, "crop_food"), 3);
  assert.throws(() => act(s, frame, { type: "harvest" }));
});
test("40 projects, alternate material evidence, gates and manual approval", () => {
  let s = empty(21);
  assert.equal(
    new Set(
      jobs
        .filter((j) => j.kind === "technologies" && j.era === "Prehistoric")
        .map((j) => j.id),
    ).size,
    40,
  );
  assert.throws(() => start(s, "P-K1"), /Observe/);
  assert.throws(() => start(s, "P-S1"), /Need/);
  assert.throws(() => start(s, "P-M2"), /Research/);
  s = act(s, frame, { type: "observe", i: source("food") });
  s = run(s, "P-K1");
  assert.throws(() => start(s, "P-K1"));
  assert.equal(projects(s).length, 13);
  s = run(s, "camp_work_area");
  s.known = ["P-F1", "P-M2"];
  add(s, { branch: 1, twine: 1 });
  s = run(s, "P-F2", frame.at, 2);
  assert.equal(count(s, "branch"), 0);
  const required = projects(empty(1));
  assert.equal(required.length, 14);
  s.known = required;
  assert.throws(() => act(s, frame, { type: "advance" }));
  s.used[source("food") + ":forage"] = 1;
  s.used[source("spring") + ":freshwater_access"] = 1;
  s.evidence = ["sheltered", "route", "forage", "freshwater_access"];
  add(s, { water: 2, wild_food: 2 });
  s.sites = [
    {
      id: "lean_to",
      i: frame.at,
      tiles: [frame.at],
      hp: 10000,
      option: 1,
      turned: false,
    },
  ];
  for (const id of required)
    assert.throws(() =>
      act({ ...s, known: required.filter((x) => x !== id) }, frame, {
        type: "advance",
      }),
    );
  assert(!s.approved);
  assert(act(s, frame, { type: "advance" }).approved);
});
import { session } from "./session.ts";
test("zero-stock route through all fourteen studies and three manual milestones", () => {
  const dispatch = session(21, 0);
  let f = dispatch({ type: "new", revision: 0 });
  function send(a: Action & { next?: number }) {
    const r = dispatch({ ...a, revision: f.revision });
    assert.equal(r.error, "", JSON.stringify(a) + " " + r.error);
    f = r;
  }
  function job(id: string, i = frame.at) {
    send({ type: "begin", id, i });
    send({ type: "finish" });
  }
  function collect(id: string, name: string, n: number) {
    for (let k = 0; k < n; k++) job(id, source(name));
  }
  function refresh() {
    collect("freshwater_access", "spring", 2);
    collect("forage", "food", 1);
    for (let k = 0; k < 2; k++) {
      send({ type: "use", id: "wild_food" });
      send({ type: "use", id: "water" });
    }
    send({ type: "sleep" });
  }
  collect("forage", "food", 3);
  collect("freshwater_access", "spring", 2);
  send({ type: "step", next: frame.at + 1 });
  send({ type: "step", next: frame.at });
  send({ type: "observe", i: source("food") });
  job("camp_work_area");
  collect("loose_stone", "stone", 2);
  collect("loose_plant_wood", "wood", 4);
  collect("local_fibers", "fiber", 5);
  collect("local_covering", "cover", 3);
  job("plant_observation", source("food"));
  for (const id of [
    "P-S1",
    "P-M1",
    "P-S2",
    "P-A1",
    "P-K1",
    "P-C1",
    "P-M2",
    "P-M4",
    "P-F1",
    "P-T1",
  ])
    job(id);
  refresh();
  for (let k = 0; k < 6; k++) {
    job("r_twine");
    job("r_lashings");
    job("r_shaped_pole");
  }
  job("P-C2");
  job("r_shelter_panel");
  job("r_shelter_panel");
  job("lean_to", frame.at - 2);
  refresh();
  for (const id of ["P-F3", "P-V1", "P-V2"]) job(id);
  collect("forage", "food", 2);
  collect("freshwater_access", "spring", 2);
  assert.equal(f.camp.known.length, 14);
  assert(!f.camp.approved);
  send({ type: "advance" });
  assert(f.camp.approved);
  const replay = dispatch({ type: "advance", revision: f.revision - 1 });
  assert.equal(replay.error, "Stale action");
});
