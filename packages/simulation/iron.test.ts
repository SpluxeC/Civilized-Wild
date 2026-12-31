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
    version: 6,
    content: "valley-a9",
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
    ...new Set(
      jobs
        .filter(
          (j) =>
            j.kind === "technologies" &&
            j.era !== "Medieval" &&
            j.era !== "Renaissance",
        )
        .map((j) => j.id),
    ),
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
function medieval() {
  const s = iron();
  s.medieval = true;
  s.known.push(
    ...new Set(
      jobs
        .filter((j) => j.kind === "technologies" && j.era === "Medieval")
        .map((j) => j.id),
    ),
  );
  return s;
}
import {
  parents,
  industrialEvidence,
  industrialProjects,
} from "./renaissance.ts";
function renaissance() {
  const s = medieval();
  s.renaissance = true;
  s.known.push(
    ...new Set(
      jobs
        .filter((j) => j.era === "Renaissance" && j.kind === "technologies")
        .map((j) => j.id),
    ),
  );
  return s;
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
  const vehicle = s.medieval ? "heavy_wagon" : "handcart";
  add(s, { [vehicle]: 1 });
  s = send(s, { type: "hitch", id: vehicle });
  for (const [id, q] of Object.entries(cost).sort(
    ([a], [b]) => Number(a === "floor_support") - Number(b === "floor_support"),
  )) {
    if (
      s.medieval
        ? !items[id]!.wear && !(total > 160000 && id === "floor_support")
        : ["stone_block", "stone_wall_section"].includes(id)
    ) {
      for (let n = 0; n < q; n += Math.min(5, items[id]!.stack)) {
        add(s, { [id]: Math.min(5, items[id]!.stack, q - n) });
        s = send(s, { type: "load", id });
      }
    } else add(s, { [id]: q });
  }
  return s;
}
const ground = explore(21, 0, { at: 915, seen: [915] }).frame();
test("Iron through Renaissance studies, recipes and buildings use physical inputs including heavy construction", async () => {
  for (const j of jobs.filter(
    (j) =>
      ["Iron", "Medieval", "Renaissance"].includes(j.era) &&
      j.kind !== "operations",
  )) {
    let s =
      j.era === "Renaissance"
        ? renaissance()
        : j.era === "Iron"
          ? iron()
          : medieval();
    if (j.observation) s.evidence.push("observed");
    if (j.id === "r_windmill_flour") s.minute = 360;
    s.known = s.known.filter((k) => k !== j.id);
    if (parents[j.id]) site(s, parents[j.id]![0]!, ground.at);
    if (j.station === "shipyard_upgrade") {
      site(s, "dockyard", 3901);
      s.sites[0]!.upgrade = "shipyard_upgrade";
    } else if (j.station !== "hand" && j.station !== "field_or_hand")
      site(
        s,
        j.station,
        ["watermill", "dockyard"].includes(j.station) ? 3901 : i - 1,
      );
    for (const t of j.tools) equip(s, t);
    s = materials(s, j.cost);
    const frame =
      j.size[0] === 5
        ? explore(1, 0, { at: 5705, seen: [5705] }).frame()
        : ["watermill", "dockyard", "shipyard_upgrade"].includes(j.station)
          ? { ...f, at: 3901 }
          : ["stone_arch_bridge", "bridge"].includes(j.id)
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
    if (j.kind === "facilities")
      assert.equal(s.sites.at(-1)?.upgrade ?? s.sites.at(-1)?.id, j.id);
    if (j.kind === "technologies") assert(s.known.includes(j.id));
    for (const [id, n] of Object.entries(j.output))
      assert.equal(
        id === "merchant_ship" || id === "commercial_cargo_vessel"
          ? Number(!!s.sites[0]?.vessel)
          : count(s, id),
        n,
        j.id,
      );
  }
});
test("all eight services require actual staff, supplies, full wage and remaining daily capacity", () => {
  const earlier = services.filter((r) => r.age === "Iron");
  assert.equal(earlier.length, 8);
  for (const r of earlier) {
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
import { renaissanceProjects, renaissanceEvidence, pump } from "./medieval.ts";
import { visitKey } from "./iron.ts";
test("Medieval services require a reachable worker, supplies, money and a free slot", () => {
  const profiles = services.filter((r) => r.age === "Medieval");
  assert.equal(profiles.length, 10);
  for (const r of profiles) {
    let s = medieval();
    site(s, r.facility_id, i + 1);
    const a = { type: "service", role: r.category, person: 1, i: i + 1 };
    assert.throws(() => send({ ...s, medieval: false }, a));
    assert.throws(() => send(s, a), /adult/);
    resident(s);
    s.town.people[0]!.at = 0;
    assert.throws(() => send(s, a), /unreachable/);
    s.town.people[0]!.at = i;
    assert.throws(() => send(s, a), /wage/);
    s.civic.budget = wage(r);
    assert.throws(() => send(s, a), /Need/);
    add(s, supplies[r.facility_id]!);
    const key = visitKey(s.sites[0]!, r.category);
    s.civic.visits[key] = r.nominal_units_per_day;
    assert.throws(() => send(s, a), /capacity/);
    s.civic.visits[key]!--;
    s = send(s, a);
    assert.equal(s.civic.visits[key], r.nominal_units_per_day);
    assert.equal(s.bag.length, 0);
    assert.equal(s.civic.purses[1], wage(r));
  }
});
test("104 Renaissance requirements and current evidence are independently enforced", async () => {
  let s = medieval();
  s.known = renaissanceProjects(empty(21));
  assert.equal(s.known.length, 104);
  site(s, "learning_hall", i + 1);
  site(s, "administration_hall", i - 1);
  site(s, "municipal_firebreak", i + 128);
  site(s, "cellar", i + 129);
  resident(s);
  s.civic.budget = 5;
  add(s, {
    water: 4,
    preserved_food: 5,
    training_reference: 1,
    policy_register: 2,
  });
  for (const id of ["water", "preserved_food"])
    s = send(s, { type: "deposit", id, i: i + 129 });
  for (const at of [i + 1, i - 1])
    s = send(s, { type: "service", i: at, person: 1 });
  assert.throws(() => send(s, { type: "renaissance" }));
  s = send(s, { type: "service", i: i - 1, person: 1 });
  assert.deepEqual(renaissanceEvidence(s), [false, false, true, true, true]);
  for (const id of s.known)
    assert.throws(() =>
      send(
        { ...s, known: s.known.filter((k) => k !== id) },
        { type: "renaissance" },
      ),
    );
  const next = send(s, { type: "renaissance" });
  assert((await decode(await encode(checkpoint(next)))).camp.renaissance);
  assert.throws(() => send(next, { type: "renaissance" }));
  s = send(s, { type: "withdraw", id: "water", i: i + 129 });
  assert.throws(() => send(s, { type: "renaissance" }));
});
test("wind and river power require fuel-free natural sources, real grain and recovery time", () => {
  let s = medieval();
  site(s, "windmill");
  add(s, { grain: 8 });
  assert.throws(() => run(s, "r_windmill_flour"), /windy/);
  s.minute = 360;
  s = run(s, "r_windmill_flour");
  assert.equal(count(s, "grain"), 4);
  assert.equal(count(s, "flour"), 4);
  assert.throws(() => run(s, "r_windmill_flour"), /capacity/);
  site(s, "watermill", i + 1);
  assert.throws(() => run(s, "r_watermill_flour"), /flowing/);
  site(s, "water_powered_irrigation", i + 2);
  const world = {
    ...f,
    cells: [
      { ...f.cells[0]!, i: i + 3, visible: true, water: true },
      {
        ...f.cells[0]!,
        i: i + 4,
        visible: true,
        water: false,
        feature: "spring" as const,
      },
    ],
  };
  assert(pump(s, world, s.sites[0]!));
  assert(!pump(s, world, s.sites[0]!));
  assert.equal(s.used[i + 4 + ":freshwater_access"], 1);
});
test("five new crops consume seed and water and mature before harvest", () => {
  for (const id of [
    "improved_implement_harvest",
    "horticulture_nursery_growth",
    "specialty_garden_harvest",
    "woodland_nursery_growth",
    "community_garden_harvest",
  ]) {
    let s = medieval();
    const j = definition(id);
    site(s, j.station);
    for (const t of j.tools) equip(s, t);
    add(s, j.cost);
    add(s, { water: 3 });
    s = run(s, id);
    const start = s.minute;
    assert.throws(() => send(s, { type: "harvest" }));
    for (let d = 1; d <= 3; d++) {
      s = send(s, { type: "tend" });
      time(s, start + 1440 * d - s.minute, true);
    }
    s = send(s, { type: "harvest" });
    for (const [k, n] of Object.entries(j.output))
      assert.equal(count(s, k), n, id);
  }
});
test("forest seed season and mature stands prevent repeated unbacked harvest", () => {
  let s = medieval();
  equip(s, "woven_basket");
  const tree = f.cells.find(
    (c) => c.feature === "oak" || c.feature === "pine",
  )!;
  const near = { ...f, at: tree.i };
  const gather = (s: Camp) =>
    act(
      act(s, near, {
        type: "begin",
        id: "local_tree_seed_collection",
        i: tree.i,
      }),
      near,
      { type: "finish" },
    );
  assert.throws(() => gather({ ...s, minute: 90 * 1440 }), /winter/);
  s = gather(s);
  assert.equal(count(s, "tree_seed_lot"), 2);
  site(s, "managed_woodland");
  equip(s, "iron_axe");
  add(s, { tree_nursery_stock: 2, water: 1 });
  s = send(s, { type: "plantTrees" });
  assert.throws(() => run(s, "managed_timber_harvest"), /mature/);
  time(s, 43200, true);
  s.health = s.energy = 40000;
  s = run(s, "managed_timber_harvest");
  assert.equal(count(s, "log"), 3);
  assert.throws(() => run(s, "managed_timber_harvest"), /mature/);
});
test("A7 migration keeps payroll and the current era without granting Renaissance", async () => {
  const v = checkpoint(medieval());
  v.camp.civic.budget = 14;
  const { renaissance, ...camp } = v.camp;
  const body = JSON.stringify({ ...v, camp, version: 4, content: "valley-a7" });
  const checksum = Buffer.from(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(body)),
  ).toString("hex");
  assert.deepEqual(await decode(JSON.stringify({ body, checksum })), v);
});
import { marketOpen } from "./bronze.ts";
import { travel } from "./iron.ts";
test("two simultaneous academy studies reserve distinct samples and staff, persist, pause and pay once", async () => {
  let s = renaissance();
  site(s, "academy", i + 1);
  site(s, "guild_workshop", i - 1);
  site(s, "permanent_house", i + 2);
  site(s, "cellar", i + 128);
  resident(s);
  s.town.people[0]!.home = i + 2;
  s.town.people.push({ ...s.town.people[0]!, id: 2, name: "Sage" });
  for (const id of ["preserved_food", "water"]) {
    add(s, { [id]: 10 });
    for (let j = 0; j < 2; j++)
      s = send(s, { type: "deposit", id, i: i + 128 });
  }
  const a = { type: "delegate", id: "R-S1", person: 1, i: i + 1 },
    b = { ...a, id: "R-M1", person: 2 };
  s.known = s.known.filter((k) => k !== a.id && k !== b.id);
  add(s, {
    ...definition(a.id).cost,
    ...definition(b.id).cost,
    standard_measure: 1,
  });
  assert.throws(() => send(s, a), /Fund/);
  s.civic.budget = 32;
  s = send(s, a);
  assert.throws(() => send(s, { ...a, person: 2 }));
  assert.throws(() => send(s, { ...b, person: 1 }));
  assert.throws(() => run(s, a.id));
  s = send(s, b);
  assert.equal(s.civic.budget, 0);
  assert.equal(s.bag.length, 0);
  const canceled = send(s, { type: "recall", id: b.id });
  assert.equal(count(canceled, "standard_measure"), 1);
  assert.equal(canceled.civic.budget, 16);
  time(s, 120);
  assert.deepEqual(
    s.studies.map((t) => t.remaining),
    [840, 840],
  );
  s = (await decode(await encode(checkpoint(s)))).camp;
  s.sites[0]!.hp = 4000;
  time(s, 10);
  assert.equal(s.studies[0]?.remaining, 840);
  s.sites[0]!.hp = 10000;
  time(s, 1800, true);
  assert(s.known.includes(a.id) && s.known.includes(b.id));
  assert.equal(s.civic.gross, 32);
  assert.equal(s.studies.length, 1);
  s = send(s, { type: "recall", id: b.id });
  assert.equal(count(s, "standard_measure"), 1);
  assert.throws(() => send(s, { type: "recall", id: b.id }));
});
test("standard contract sale and repurchase conserve finite vendor lots and cash", () => {
  let s = renaissance();
  marketOpen(s);
  site(s, "exchange_office");
  add(s, { machine_part: 1, currency_token: 1 });
  const sell = { type: "sell", id: "machine_part" },
    buy = { ...sell, type: "buy" };
  assert.throws(() => send(s, sell), /contract/);
  add(s, { standard_contract: 1 });
  s = send(s, sell);
  assert.equal(count(s, "machine_part"), 0);
  assert.equal(count(s, "currency_token"), 9);
  assert.throws(() => send(s, sell));
  s = send(s, buy);
  assert.equal(count(s, "machine_part"), 1);
  assert.equal(count(s, "currency_token"), 0);
  assert.equal(count(s, "standard_contract"), 1);
  add(s, { currency_token: 9 });
  assert.throws(() => send(s, buy), /sold out/);
  assert.equal(
    s.exchange.vendor
      .filter((l) => l.id === "currency_token")
      .reduce((n, l) => n + l.n, 0),
    37,
  );
});
test("Industrial entry checks all 124 studies, manual consent and three live milestones", async () => {
  let s = renaissance();
  s.known = industrialProjects(empty(21));
  assert.equal(s.known.length, 124);
  site(s, "engineering_workshop");
  site(s, "academy", i + 1);
  site(s, "precision_metal_shop", i - 1);
  site(s, "instrument_workshop", i + 128);
  site(s, "guild_workshop", i - 128);
  add(s, {
    steel_stock: 4,
    fuel_bundle: 2,
    standard_measure: 1,
    precision_gauge: 1,
    copper_ingot: 1,
  });
  s = run(s, "r_precision_steel_stock");
  s = run(s, "r_machine_part");
  add(s, { precision_drive_gear: 2, drive_shaft: 1 });
  s = run(s, "r_mechanical_assembly");
  add(s, { board: 5, forged_iron_part: 2 });
  s = run(s, "r_sample_cabinet");
  s.sites[1]!.studied = true;
  assert.throws(() => send(s, { type: "industrial" }));
  site(s, "engineered_road", i + 2);
  site(s, "freight_depot", i + 3);
  add(s, { handcart: 1, water: 1 });
  s = send(s, { type: "hitch" });
  s = send(s, { type: "load", id: "water" });
  assert(travel(s, i + 2));
  s = send(s, { type: "unload", id: "water" });
  assert.deepEqual(industrialEvidence(s), [true, true, true, false, false]);
  for (const k of s.known)
    assert.throws(() =>
      send(
        { ...s, known: s.known.filter((v) => v !== k) },
        { type: "industrial" },
      ),
    );
  const next = send(s, { type: "industrial" });
  assert((await decode(await encode(checkpoint(next)))).camp.industrial);
  assert.throws(() => send(next, { type: "industrial" }));
  s.sites[0]!.hp = 0;
  assert.throws(() => send(s, { type: "industrial" }));
});
test("all Renaissance service profiles require supplies and wages", () => {
  const profiles = services.filter((r) => r.age === "Renaissance");
  assert.equal(profiles.length, 8);
  for (const r of profiles) {
    let s = renaissance();
    site(s, r.facility_id, i + 1);
    resident(s);
    const a = { type: "service", person: 1, i: i + 1, role: r.category };
    assert.throws(() => send(s, a), /wage/);
    s.civic.budget = wage(r);
    assert.throws(() => send(s, a), /Need/);
    add(s, supplies[r.facility_id]!);
    s = send(s, a);
    assert.equal(s.civic.budget, 0);
    assert.equal(s.civic.gross, wage(r));
    assert.equal(s.bag.length, 0);
  }
});
test("Renaissance field cycles, filtered water and finite seed and pulp shipments", () => {
  for (const j of jobs.filter(
    (j) => j.era === "Renaissance" && j.kind === "operations",
  )) {
    let s = renaissance();
    for (const [k, id] of j.buildings.entries()) site(s, id, i + k);
    for (const id of j.tools) equip(s, id);
    add(s, j.cost);
    s = run(s, j.id);
    if (j.id.endsWith("_cycle")) {
      add(s, { water: 3 });
      const start = s.minute;
      for (let d = 1; d <= 3; d++) {
        s = send(s, { type: "tend" });
        time(s, start + d * 1440 - s.minute, true);
      }
      s = send(s, { type: "harvest" });
    } else if (s.exchange.shipment) {
      assert.throws(() => send(s, { type: "collect" }));
      time(s, 4320, true);
      s = send(s, { type: "collect" });
      assert.throws(() => send(s, { type: "collect" }));
    }
    for (const [id, n] of Object.entries(j.output))
      assert.equal(count(s, id), n, j.id);
  }
});
test("A8 saves retain Renaissance progress without active studies or Industrial entry", async () => {
  const v = checkpoint(renaissance()),
    { industrial, studies, ...camp } = v.camp;
  const body = JSON.stringify({ ...v, camp, version: 5, content: "valley-a8" });
  const checksum = Buffer.from(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(body)),
  ).toString("hex");
  assert.deepEqual(await decode(JSON.stringify({ body, checksum })), v);
});
