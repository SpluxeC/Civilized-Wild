import { test } from "node:test";
import assert from "node:assert/strict";

import {
  jobs,
  items,
  empty,
  add,
  act,
  time,
  definition,
  suitable,
  count,
  type Camp,
  type Action,
} from "./survival.ts";
import { explore } from "./world.ts";
import {
  medievalProjects,
  medievalEvidence,
  services,
  supplies,
  wage,
} from "./iron.ts";
import { encode, decode, type Checkpoint } from "./checkpoint.ts";
const f = explore(21, 0).frame(),
  i = f.at;
const send = (s: Camp, a: Action) => act(s, f, a);
const run = (s: Camp, id: string, at = i, option = 1) =>
  send(send(s, { type: "begin", id, i: at, option }), { type: "finish" });
function site(s: Camp, id: string, at = i) {
  s.sites.push({ id, i: at, tiles: [at], turned: false, option: 1, hp: 10000 });
}
function equip(s: Camp, id: string) {
  add(s, { [id]: 1 });
  if (items[id]!.slot)
    s.gear[items[id]!.slot!] = s.bag.find((l) => l.id === id)!.uid;
}
function checkpoint(s: Camp): Checkpoint {
  return {
    version: 4,
    content: "valley-a7",
    guide: -1,
    at: i,
    seen: f.cells.map((c) => c.i),
    revision: 11,
    camp: s,
    start: 0,
    founder: "Rowan",
    build: 0,
    dye: 0,
    detail: 0,
    saved: 1,
  };
}
function iron() {
  const s = empty(21);
  s.iron = s.bronze = s.approved = true;
  s.known = [
    ...new Set(jobs.filter((j) => j.kind === "technologies").map((j) => j.id)),
  ];
  return s;
}
function resident(s: Camp) {
  s.town.people.push({
    id: 1,
    name: "Mira",
    home: i,
    at: i,
    worked: 0,
    born: -3000,
    family: 1,
    skills: {},
    trust: 15,
    hungry: false,
  });
}
function materials(s: Camp, cost: Record<string, number>) {
  const total = Object.entries(cost).reduce(
    (n, [id, q]) => n + q * items[id]!.grams,
    0,
  );
  if (total <= 50000) {
    add(s, cost);
    return s;
  }
  add(s, { handcart: 1 });
  s = send(s, { type: "hitch" });
  for (const [id, q] of Object.entries(cost)) {
    if (["stone_block", "stone_wall_section"].includes(id)) {
      for (let n = 0; n < q; n += 5) {
        add(s, { [id]: Math.min(5, q - n) });
        s = send(s, { type: "load", id });
      }
    } else add(s, { [id]: q });
  }
  return s;
}
const ground = explore(21, 0, { at: 915, seen: [915] }).frame();
test("Iron studies, recipes and buildings use physical inputs including heavy construction", async () => {
  for (const j of jobs.filter(
    (j) => j.era === "Iron" && j.kind !== "operations",
  )) {
    let s = iron();
    s.known = s.known.filter((k) => k !== j.id);
    if (j.station !== "hand" && j.station !== "field_or_hand")
      site(s, j.station, i - 1);
    for (const t of j.tools) equip(s, t);
    s = materials(s, j.cost);
    const frame =
      j.id === "bridge"
        ? { ...f, at: i + 516 }
        : j.kind === "facilities"
          ? ground
          : f;
    const at =
      j.kind === "facilities"
        ? frame.cells.find(
            (c) =>
              Math.abs((c.i % 128) - (frame.at % 128)) <= 3 &&
              Math.abs(Math.floor(c.i / 128) - Math.floor(frame.at / 128)) <=
                3 &&
              suitable(s, frame, c.i, j, false),
          )?.i
        : i;
    assert(at !== undefined, j.id);
    const start = act(s, frame, {
      type: "begin",
      id: j.id,
      option: j.option,
      i: at,
    });
    assert(!start.exchange.cargo.length, j.id);
    if (s.exchange.cargo.length) {
      const reload = (await decode(await encode(checkpoint(start)))).camp;
      const canceled = send(reload, { type: "cancel" });
      assert.deepEqual(canceled.exchange.cargo, s.exchange.cargo);
      assert.deepEqual(canceled.bag, s.bag);
    }
    s = act(start, frame, { type: "finish" });
    if (j.kind === "facilities") assert.equal(s.sites.at(-1)?.id, j.id);
    if (j.kind === "technologies") assert(s.known.includes(j.id));
    for (const [id, n] of Object.entries(j.output))
      assert.equal(count(s, id), n, j.id);
  }
});
test("all eight services require actual staff, supplies, full wage and remaining daily capacity", () => {
  assert.equal(services.length, 8);
  for (const r of services) {
    let s = iron();
    site(s, r.facility_id, i + 1);
    const action = { type: "service", i: i + 1, person: 1 };
    assert.throws(() => send(s, action), /adult/);
    resident(s);
    assert.throws(() => send(s, action), /wage/);
    s.civic.budget = 30;
    assert.throws(() => send(s, action), /Need/);
    assert.equal(s.civic.budget, 30);
    s.town.people[0]!.worked = 600;
    assert.throws(() => send(s, action), /shift/);
    s.town.people[0]!.worked = 0;
    for (let k = 0; k < r.nominal_units_per_day; k++) {
      add(s, supplies[r.facility_id]!);
      s = send(s, action);
      assert.equal(s.civic.budget + s.civic.purses[1]!, 30);
      assert.equal(s.bag.length, 0);
    }
    assert.equal(s.civic.gross, r.nominal_units_per_day * wage(r));
    assert.equal(s.civic.income, Math.floor(s.civic.gross / 10));
    assert.throws(() => send(s, action), /capacity/);
    time(s, 1440 - s.minute);
    assert.deepEqual(s.civic.visits, {});
  }
});
test("sales tax requires I-V2 and settles once on completed trades only", async () => {
  let s = iron();
  site(s, "market");
  s.known = s.known.filter((k) => k !== "I-V2");
  s.exchange.vendor = [
    {
      id: "currency_token",
      n: 35,
      q: 3,
      hp: 10000,
      until: Number.MAX_SAFE_INTEGER,
      uid: ++s.serial,
    },
  ];
  add(s, { copper_ingot: 5 });
  const sell = { type: "sell", id: "copper_ingot" };
  s = send(s, sell);
  assert.equal(s.civic.salesRemainder, 0);
  s.known.push("I-V2");
  for (let n = 0; n < 4; n++) s = send(s, sell);
  assert.equal(count(s, "currency_token"), 24);
  assert.equal(s.civic.budget, 1);
  assert.throws(() => send(s, sell));
  assert.equal(s.civic.budget, 1);
  assert.deepEqual((await decode(await encode(checkpoint(s)))).camp, s);
});
test("70 required studies and three earned milestones allow manual Medieval entry without currency", () => {
  let s = iron();
  s.known = medievalProjects(empty(21));
  assert.equal(s.known.length, 70);
  site(s, "iron_furnace");
  site(s, "bronze_workshop", i - 1);
  site(s, "register_office", i + 1);
  site(s, "smokehouse", i + 2);
  add(s, {
    iron_ore: 4,
    fuel_bundle: 3,
    shaped_pole: 1,
    household_register: 1,
    crop_food: 10,
    branch: 4,
  });
  assert.throws(() => run({ ...s, iron: false }, "r_iron_ingot"), /Iron/);
  s = run(s, "r_iron_ingot");
  s = run(s, "r_iron_hoe", i, 2);
  s = send(s, { type: "register", i: i + 1 });
  s = run(s, "r_smoked_food");
  assert.throws(() => send(s, { type: "medieval" }));
  s = run(s, "r_smoked_food");
  assert.deepEqual(medievalEvidence(s), [true, false, false, true, true]);
  for (const id of s.known)
    assert.throws(() =>
      send(
        { ...s, known: s.known.filter((k) => k !== id) },
        { type: "medieval" },
      ),
    );
  assert(!s.medieval);
  s = send(s, { type: "medieval" });
  assert(s.medieval);
  assert.throws(() => send(s, { type: "medieval" }));
});
test("A6 conversion preserves the Iron gate and all funds without a free service", async () => {
  const v = checkpoint(iron());
  const { civic, medieval, ...camp } = v.camp;
  const body = JSON.stringify({ ...v, camp, version: 3, content: "valley-a6" });
  const checksum = Buffer.from(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(body)),
  ).toString("hex");
  assert.deepEqual(await decode(JSON.stringify({ body, checksum })), v);
});
import { session } from "./session.ts";
import { generate } from "./world.ts";
test("wagon crosses a bridge, persists mid-crossing and gets the paved travel benefit", async () => {
  let s = iron();
  add(s, { heavy_wagon: 1, water: 2 });
  s = send(s, { type: "hitch", id: "heavy_wagon" });
  s = send(s, { type: "load", id: "water" });
  site(s, "bridge", 4029);
  s.sites[0]!.tiles.push(4030);
  const start = { ...checkpoint(s), at: 3901, seen: [3901, 4029, 4030] };
  const run = session(21, 0, structuredClone(start));
  const cross = run({ type: "step", revision: start.revision, next: 4029 });
  assert.equal(cross.at, 4029);
  assert(medievalEvidence(cross.camp)[2]);
  assert.equal(cross.camp.minute, s.minute + 1);
  const save = await decode(
    await encode({ ...start, at: 4029, camp: cross.camp }),
  );
  assert.equal(session(21, 0, save)({ type: "new", revision: 0 }).at, 4029);
  s.sites[0]!.hp = 0;
  assert.equal(
    session(
      21,
      0,
      start,
    )({ type: "step", revision: start.revision, next: 4029 }).at,
    3901,
  );
});
test("seasonal liabilities remain unavailable to public payroll until settled", () => {
  let s = iron();
  site(s, "trade_office");
  site(s, "treasury_office", i + 1);
  site(s, "market", i - 1);
  s.exchange.vendor = [
    {
      id: "currency_token",
      n: 32,
      q: 3,
      hp: 10000,
      until: Number.MAX_SAFE_INTEGER,
      uid: ++s.serial,
    },
  ];
  add(s, { business_charter: 1, bronze_jewelry: 1 });
  s = send(s, { type: "charter" });
  s = send(s, { type: "sell", id: "bronze_jewelry" });
  assert.equal(s.civic.receipts, 16);
  s.minute = 43199;
  time(s, 1);
  assert.equal(s.civic.arrears, 3);
  assert.equal(s.civic.budget, 0);
  s = send(s, { type: "settle", i: i + 1 });
  assert.equal(s.civic.budget, 3);
  assert.equal(count(s, "currency_token"), 13);
  assert.throws(() => send(s, { type: "settle", i: i + 1 }));
  s = send(s, { type: "rate", i: i + 1, id: "income" });
  assert.equal(s.civic.rates.income, 15);
});
test("Iron deposits deplete and both caravan alternatives have a lead time", () => {
  const cells = [...generate(21).cells.values()];
  for (const id of [
    "local_glass_feedstock",
    "local_iron_extraction",
    "local_limestone_extraction",
  ]) {
    const c = cells.find((c) =>
      id === "local_glass_feedstock"
        ? c.water
        : c.feature === "stone" &&
          !!(c.i % 3) === (id === "local_iron_extraction"),
    )!;
    const frame = { ...f, at: c.i, cells: [c] };
    let s = iron();
    equip(s, definition(id).tools[0]!);
    for (let k = 0; k < 5; k++)
      s = act(act(s, frame, { type: "begin", id, i: c.i }), frame, {
        type: "finish",
      });
    assert.throws(
      () => act(s, frame, { type: "begin", id, i: c.i }),
      /depleted/,
    );
  }
  for (const id of ["caravan_import_glass_batch", "caravan_import_limestone"]) {
    let s = iron();
    site(s, "caravan_stop");
    add(s, { barter_record: 1, caravan_load: 2 });
    s = run(s, id);
    assert.throws(() => send(s, { type: "collect" }));
    time(s, 4320, true);
    s = send(s, { type: "collect" });
    assert.equal(count(s, Object.keys(definition(id).output)[0]!), 6);
  }
});
test("iron and sorted-seed farming support the hoe and sickle together", () => {
  for (const id of ["iron_field_harvest", "graded_seed_harvest"]) {
    let s = iron();
    site(s, "farmland");
    for (const t of definition(id).tools) equip(s, t);
    add(s, definition(id).cost);
    add(s, { water: 4 });
    s = run(s, id);
    const start = s.minute;
    for (let d = 1; d <= 3; d++) {
      s = send(s, { type: "tend" });
      time(s, start + 1440 * d - s.minute, true);
    }
    s = send(s, { type: "harvest" });
    assert.equal(count(s, "crop_food"), 12);
  }
});
