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
    version: 9,
    content: "valley-a12",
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
            j.era !== "Digital" &&
            j.era !== "Mechanized" &&
            j.era !== "Industrial" &&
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
import {
  staged,
  powered,
  rolling,
  mechanizedProjects,
  mechanizedEvidence,
} from "./industrial.ts";
function industry() {
  const s = renaissance();
  s.industrial = true;
  s.known.push(
    ...new Set(
      jobs
        .filter((j) => j.kind === "technologies" && j.era === "Industrial")
        .map((j) => j.id),
    ),
  );
  return s;
}
function boiler(s: Camp, at: number) {
  site(s, "steam_engineering_station", at);
  Object.assign(s.sites.at(-1)!, { charge: 24, untilPower: s.minute + 1440 });
}
import {
  electric,
  mounted,
  motors,
  digitalProjects,
  digitalEvidence,
} from "./mechanized.ts";
import { put } from "./town.ts";
function motor() {
  const s = industry();
  s.mechanized = true;
  s.known.push(
    ...new Set(
      jobs
        .filter((j) => j.kind === "technologies" && j.era === "Mechanized")
        .map((j) => j.id),
    ),
  );
  return s;
}
function grid(s: Camp, at: number) {
  boiler(s, at - 2);
  s.sites.at(-1)!.id = "power_station";
  site(s, "grid_substation", at - 1);
}
function park(s: Camp, id: string, at: number) {
  s.fleet.push({ id, at, hp: 8000, uid: ++s.serial });
}
import { onGrid, digitalCrops } from "./digital.ts";
function digital() {
  const s = motor();
  s.digital = true;
  s.known.push(
    ...new Set(
      jobs
        .filter((j) => j.kind === "technologies" && j.era === "Digital")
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
  const carry = (id: string) =>
    ["floor_support", "production_line_module"].includes(id);
  for (const [id, q] of Object.entries(cost).sort(
    ([a], [b]) => Number(carry(a)) - Number(carry(b)),
  )) {
    if (
      s.medieval
        ? !items[id]!.wear && !(total > 160000 && carry(id))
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
test("Iron through Digital studies, recipes and buildings use physical inputs including heavy construction", async () => {
  for (const j of jobs.filter(
    (j) =>
      [
        "Iron",
        "Medieval",
        "Renaissance",
        "Industrial",
        "Mechanized",
        "Digital",
      ].includes(j.era) && j.kind !== "operations",
  )) {
    let s =
      j.era === "Digital"
        ? digital()
        : j.era === "Mechanized"
          ? motor()
          : j.era === "Industrial"
            ? industry()
            : j.era === "Renaissance"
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
        ["watermill", "motor_cargo_dock", "steam_dock", "dockyard"].includes(
          j.station,
        )
          ? 3901
          : i - 1,
      );
    if (j.tools.includes("rail_freight_wagon")) {
      site(s, "engine_shed", i + 1);
      s.fleet.push({
        id: "rail_freight_wagon",
        uid: ++s.serial,
        hp: 10000,
        at: i + 1,
      });
    }
    if (j.cost.merchant_ship || j.tools.includes("merchant_ship")) {
      site(s, "dockyard", 3902);
      Object.assign(s.sites.at(-1)!, {
        upgrade: "shipyard_upgrade",
        vessel: ++s.serial,
      });
    }
    if (j.id === "rooftop_food_plot")
      site(s, "apartment_building", ground.at - 4);
    if (j.cost.rail_freight_wagon) {
      site(s, "engine_shed", i + 2);
      park(s, "rail_freight_wagon", i + 2);
    }
    if (j.station === "civilian_aircraft_service_hangar")
      site(s, "modern_airport_terminal", i + 2);
    if (j.era === "Digital" && onGrid(j.station)) {
      grid(s, i - 1);
      s.sites.at(-2)!.untilPower = s.minute + 4000;
    } else if (j.era === "Mechanized" && electric.includes(j.station))
      grid(s, i - 1);
    else if (powered.includes(j.station)) {
      if (j.station === "electrical_workshop") {
        boiler(s, i - 3);
        s.sites.at(-1)!.id = "power_station";
        site(s, "distribution_station", i - 2);
      } else boiler(s, i - 2);
    }
    if (j.cost.steam_cargo_vessel || j.tools.includes("steam_cargo_vessel")) {
      site(s, "steam_dock", 3902);
      s.sites.at(-1)!.vessel = ++s.serial;
    }
    if (j.station === "hangar") site(s, "airfield", i + 3);
    for (const t of [...j.tools, ...Object.keys(j.cost)])
      if (motors.includes(t)) park(s, t, i - 1);
    for (const t of j.tools) if (!staged(t) && !mounted(t)) equip(s, t);
    const heavy =
      (j.era === "Digital" &&
        (j.kind === "facilities" || j.kind === "recipes")) ||
      [
        "refrigerated_warehouse",
        "apartment_building",
        "assembly_factory",
        "applied_engineering_laboratory",
      ].includes(j.id);
    if (!heavy)
      s = materials(
        s,
        Object.fromEntries(
          Object.entries(j.cost).filter(
            ([k]) => k !== "merchant_ship" && !mounted(k),
          ),
        ),
      );
    const frame =
      j.size[0] === 6
        ? explore(1, 0, { at: 14827, seen: [14827] }).frame()
        : j.size[1] === 5 || j.id === "apartment_building"
          ? explore(1, 0, { at: 1926, seen: [1926] }).frame()
          : j.id === "airfield"
            ? explore(1, 0, { at: 262, seen: [262] }).frame()
            : j.id === "motor_road_bridge"
              ? explore(1, 0, { at: 62, seen: [62] }).frame()
              : j.size[0] === 5
                ? explore(1, 0, { at: 5705, seen: [5705] }).frame()
                : [
                      "watermill",
                      "motor_cargo_dock",
                      "steam_dock",
                      "dockyard",
                      "shipyard_upgrade",
                    ].includes(j.station)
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
    if (heavy) {
      site(s, "factory_yard", at - 5);
      const savedBag = s.bag;
      s.bag = [];
      for (const [id, n] of Object.entries(j.cost))
        if (!mounted(id) && id !== "rail_freight_wagon")
          for (let k = 0; k < n; k++) {
            add(s, { [id]: 1 });
            assert(put(s, s.sites.at(-1)!, s.bag));
            s.bag = [];
          }
      s.bag = savedBag;
    }

    const start = act(s, frame, {
      type: "begin",
      id: j.id,
      option: j.option,
      i: at,
    });
    assert(!start.exchange.cargo.length, j.id);
    if (s.exchange.cargo.length || heavy) {
      const reload = (await decode(await encode(checkpoint(start)))).camp;
      const canceled = send(reload, { type: "cancel" });
      assert.deepEqual(canceled.exchange.cargo, s.exchange.cargo);
      assert.deepEqual(canceled.bag, s.bag);
      if (heavy)
        assert.equal(
          canceled.town.stock[at - 5]!.reduce((n, l) => n + l.n, 0),
          Object.entries(j.cost).reduce(
            (a, [k, b]) =>
              a + (mounted(k) || k === "rail_freight_wagon" ? 0 : b),
            0,
          ),
        );
    }
    s = act(start, frame, { type: "finish" });
    if (j.kind === "facilities")
      assert.equal(
        s.sites.find((b) => b.i === at)?.upgrade ?? s.sites.at(-1)?.id,
        j.id,
      );
    if (j.kind === "technologies") assert(s.known.includes(j.id));
    for (const [id, n] of Object.entries(j.output))
      assert.equal(
        motors.includes(id) || rolling.includes(id)
          ? s.fleet.filter((v) => v.id === id).length
          : id === "motorized_cargo_vessel" ||
              id === "steam_cargo_vessel" ||
              id === "merchant_ship" ||
              id === "commercial_cargo_vessel"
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
test("all Renaissance through Digital service profiles require supplies and wages", () => {
  const profiles = services.filter(
    (r) =>
      r.age === "Renaissance" ||
      r.age === "Industrial" ||
      r.age === "Mechanized" ||
      r.age === "Digital",
  );
  assert.equal(profiles.length, 36);
  for (const r of profiles) {
    let s = digital();
    site(s, r.facility_id, i + 1);
    if (r.age === "Mechanized" || r.age === "Digital") grid(s, i + 1);
    if (r.facility_id === "ambulance_station") {
      site(s, "motor_road", i + 2);
      site(s, "vehicle_garage", i + 3);
      park(s, "civilian_ambulance", i + 3);
    }
    if (r.facility_id === "pumping_station") boiler(s, i + 2);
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
    (j) =>
      (j.era === "Renaissance" ||
        (j.era === "Industrial" && j.id !== "local_coal_extraction") ||
        (j.era === "Mechanized" && !!j.buildings.length) ||
        j.era === "Digital") &&
      j.kind === "operations",
  )) {
    let s = digital();
    for (const [k, id] of j.buildings.entries()) site(s, id, i + k);
    if (j.id === "modern_reclaimed_water_cycle") s.sites[0]!.waste = 10;
    if (j.id === "automated_plot_irrigation") {
      site(s, "farmland", i + 1);
      Object.assign(s.sites.at(-1)!, {
        planted: s.minute,
        tended: 0,
        crop: "field_harvest",
      });
    }
    if (j.station === "municipal_treatment_works" || onGrid(j.station))
      grid(s, i);
    for (const id of j.tools)
      if (mounted(id)) {
        site(s, "engine_workshop", i + 1);
        park(s, id, i + 1);
      } else equip(s, id);
    add(s, j.cost);
    s = run(s, j.id);
    if (
      digitalCrops.includes(j.id) ||
      (j.era !== "Digital" &&
        j.id.endsWith("_cycle") &&
        j.station !== "municipal_treatment_works")
    ) {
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
test("finite coal deposits and no-coal steam production, failed draws and network losses", () => {
  let s = industry();
  equip(s, "iron_pick");
  const cell = f.cells.find((c) => c.i % 2 === 0 && Math.abs(c.i - i) <= 2)!;
  const frame = {
    ...f,
    cells: [
      { ...cell, visible: true, water: false, feature: "stone" as const },
    ],
  };
  const mine = { type: "begin", id: "local_coal_extraction", i: cell.i };
  for (let n = 0; n < 5; n++)
    s = act(act(s, frame, mine), frame, { type: "finish" });
  assert.equal(count(s, "coal"), 20);
  assert.throws(() => act(s, frame, mine));
  s = industry();
  site(s, "steam_engineering_station", i - 2);
  site(s, "steam_workshop", i);
  const id = "r_standardized_machine_part";
  equip(s, "precision_gauge");
  add(s, { ...definition(id).cost, fuel_bundle: 2, water: 2 });
  const fire = { type: "fire", i: i - 2 };
  assert.throws(() => run(s, id), /Fire/);
  s = send(s, fire);
  assert.equal(count(s, "water"), 0);
  assert.equal(count(s, "fuel_bundle"), 0);
  assert.throws(() => send(s, fire));
  assert.throws(() => run(s, id), /Fire/);
  site(s, "utility_corridor", i - 1);
  const start = send(s, { type: "begin", id });
  assert.equal(start.sites[0]?.charge, 24);
  const partial = send(start, { type: "work" });
  assert.equal(partial.sites[0]?.charge, 24);
  partial.sites[2]!.hp = 4000;
  assert.throws(() => send(partial, { type: "finish" }), /Fire/);
  partial.sites[2]!.hp = 10000;
  s = send(partial, { type: "finish" });
  assert.equal(s.sites[0]?.charge, 17);
  assert.equal(count(s, "standardized_machine_part"), 4);
  time(s, 1440, true);
  add(s, definition(id).cost);
  assert.throws(() => run(s, id), /Fire/);
});
test("rail checks track, driver, cargo, spoilage and stored fleet across reloads", async () => {
  for (const passenger of [false, true]) {
    let s = industry();
    resident(s);
    s.civic.budget = 6;
    const station = passenger
      ? "passenger_railway_station"
      : "rail_freight_station";
    site(s, station, i + 1);
    site(s, station, i + 3);
    site(s, "engine_shed", i - 1);
    site(s, "railway_track", i);
    for (const id of [
      "steam_locomotive",
      passenger ? "passenger_rail_carriage" : "rail_freight_wagon",
    ])
      s.fleet.push({ id, at: i - 1, uid: ++s.serial, hp: 10000 });
    add(s, {
      coal: 1,
      water: 2,
      rail_freight_manifest: 1,
      industrial_steel: 2,
    });
    if (!passenger)
      s = send(s, { type: "deposit", id: "industrial_steel", i: i + 1 });
    const a = { type: "train", id: "coal", person: 1, i: i + 1, slot: i + 3 };
    assert.throws(() => send(s, a), /continuous/);
    site(s, "railway_track", i + 2);
    s.town.roads.push(i + 2);
    if (passenger) {
      assert.throws(() => send(s, a), /adult/);
      s.town.people.push({ ...s.town.people[0]!, id: 2, name: "Sage" });
    } else {
      const lot = s.town.stock[i + 1]![0]!,
        life = lot.until;
      lot.until = s.minute + 1;
      assert.throws(() => send(s, a), /spoil/);
      lot.until = life;
    }
    const start = s.minute;
    s = send(s, a);
    assert(s.minute >= start + 34);
    assert.equal(count(s, "coal"), 0);
    assert.equal(count(s, "rail_freight_manifest"), passenger ? 1 : 0);
    assert(s.town.people.every((p) => p.at !== i));
    if (!passenger) {
      assert.equal(s.town.stock[i + 3]![0]?.n, 2);
      assert.equal(s.town.stock[i + 1]?.length, 0);
    }
    const saved = (await decode(await encode(checkpoint(s)))).camp;
    assert(saved.fleet.every((v) => v.at === i + 3 && v.hp < 10000));
    assert.throws(() => send(saved, a));
  }
});
test("Mechanized entry needs 147 studies, three working milestones and manual advancement", async () => {
  let s = industry();
  s.known = mechanizedProjects(empty(21));
  assert.equal(s.known.length, 147);
  resident(s);
  site(s, "steelworks");
  site(s, "steam_workshop", i + 1);
  site(s, "industrial_research_institute", i - 1);
  site(s, "pumping_station", i + 2);
  for (const b of s.sites)
    Object.assign(b, {
      operated: true,
      staff: 1,
      servedUntil: s.minute + 1440,
    });
  assert.deepEqual(mechanizedEvidence(s), [true, true, false, true, false]);
  const enter = { type: "mechanized" };
  assert.throws(() => send({ ...s, known: s.known.slice(1) }, enter));
  s.sites[0]!.hp = 4000;
  assert.throws(() => send(s, enter));
  s.sites[0]!.hp = 8000;
  const v = checkpoint(s),
    { mechanized, pollution, fleet, ...camp } = v.camp;
  const body = JSON.stringify({ ...v, camp, version: 6, content: "valley-a9" });
  const checksum = Buffer.from(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(body)),
  ).toString("hex");
  assert.deepEqual(await decode(JSON.stringify({ body, checksum })), v);
  const next = send(s, enter);
  assert((await decode(await encode(checkpoint(next)))).camp.mechanized);
  assert.throws(() => send(next, enter));
  time(s, 1440, true);
  assert.throws(() => send(s, enter));
});
test("electricity needs distribution, cooling expires and disconnected irrigation cannot spend power", () => {
  let s = industry();
  site(s, "power_station", i);
  site(s, "industrial_cold_store", i + 2);
  add(s, { water: 3, coal: 1, preserved_food: 2 });
  s = send(s, { type: "deposit", i: i + 2, id: "preserved_food" });
  s = send(s, { type: "fire", id: "coal" });
  const cool = { type: "utility", i: i + 2 };
  assert.throws(() => send(s, cool), /Fire/);
  site(s, "distribution_station", i + 1);
  const expiry = s.town.stock[i + 2]![0]!.until;
  s = send(s, cool);
  assert.throws(() => send(s, cool), /cooling/);
  time(s, 400, true);
  assert.equal(s.town.stock[i + 2]![0]?.until, expiry + 180);
  assert.equal(s.sites[0]?.charge, 16);
  site(s, "pumped_irrigation_station", i + 129);
  site(s, "farmland", i + 385);
  Object.assign(s.sites.at(-1)!, {
    planted: s.minute,
    tended: 0,
    crop: "field_harvest",
  });
  const pumpField = { type: "utility", i: i + 129 };
  assert.throws(() => send(s, pumpField), /field/);
  site(s, "industrial_water_main", i + 257);
  s = send(s, pumpField);
  assert.equal(count(s, "water"), 0);
  assert.equal(s.sites[4]?.tended, 1);
  assert.throws(() => send(s, pumpField), /field/);
});
test("wholesale consumes a paid order once and sanitation clears pollution", () => {
  let s = industry();
  marketOpen(s);
  site(s, "wholesale_market", i);
  site(s, "sanitation_works", i + 1);
  resident(s);
  add(s, {
    industrial_steel: 1,
    commercial_order_record: 1,
    sanitation_service_record: 1,
  });
  const sale = { type: "sell", id: "industrial_steel" };
  s = send(s, sale);
  assert.equal(count(s, "commercial_order_record"), 0);
  assert.equal(count(s, "currency_token"), 9);
  assert.throws(() => send(s, sale));
  s.pollution = 30;
  s.civic.budget = 20;
  s = send(s, { type: "service", i: i + 1, person: 1 });
  assert(s.pollution <= 22);
});
test("motor delivery conserves inventory, seats, payroll and fuel across road and flight failures", async () => {
  for (const id of [
    "civilian_truck",
    "civilian_bus",
    "civilian_propeller_aircraft",
  ]) {
    const air = id === "civilian_propeller_aircraft",
      bus = id === "civilian_bus",
      bay = air ? "hangar" : "vehicle_garage";
    let s = motor();
    s.minute = 60;
    resident(s);
    s.civic.budget = 15;
    site(s, bay, i + 1);
    site(s, bay, i + 3);
    park(s, id, i + 1);
    if (bus) s.town.people.push({ ...s.town.people[0]!, id: 2, name: "Sage" });
    add(s, { industrial_steel: 2, transfer_ticket: 1 });
    s = send(s, { type: "deposit", id: "industrial_steel", i: i + 1 });
    const a = {
      type: "drive",
      option: s.fleet[0]!.uid,
      person: 1,
      i: i + 1,
      slot: i + 3,
    };
    assert.throws(() => send(s, a), air ? /airfield/ : /continuous/);
    if (air) {
      site(s, "airfield", i - 6);
      site(s, "airfield", i + 10);
    } else site(s, "motor_road", i + 2);
    assert.throws(() => send(s, a), /Need/);
    add(s, { refined_transport_fuel: air ? 3 : 1 });
    s.town.people[0]!.hungry = true;
    assert.throws(() => send(s, a), /available/);
    s.town.people[0]!.hungry = false;
    if (air) assert.throws(() => send({ ...s, minute: 1440 }, a), /weather/);
    s = send(s, a);
    assert.equal(count(s, "refined_transport_fuel"), 0);
    assert.equal(s.fleet[0]!.at, i + 3);
    assert.equal(s.town.stock[bus ? i + 1 : i + 3]![0]?.n, 2);
    assert.equal(count(s, "transfer_ticket"), bus ? 0 : 1);
    assert.equal(digitalEvidence(s)[2], !air && !bus);
    assert.equal(s.civic.gross, 1);
    assert(s.fleet[0]!.hp < 8000);
    assert.throws(() => send(s, a));
    const v = await decode(await encode(checkpoint(s)));
    assert.deepEqual(v.camp.fleet, s.fleet);
  }
});
test("loss of power pauses assembly without drawing twice or crediting output", () => {
  let s = motor();
  site(s, "assembly_factory");
  grid(s, i);
  equip(s, "precision_gauge");
  const j = definition("r_assembly_standard_part_batch");
  add(s, j.cost);
  s = send(s, { type: "begin", id: j.id });
  s = send(s, { type: "work" });
  s.sites[2]!.hp = 4000;
  assert.throws(() => send(s, { type: "finish" }), /Fire/);
  assert.equal(count(s, "standardized_machine_part"), 0);
  assert.equal(s.sites[1]!.charge, 24);
  s.sites[2]!.hp = 5000;
  s = send(s, { type: "finish" });
  assert.equal(count(s, "standardized_machine_part"), 10);
  assert.equal(s.sites[1]!.charge, 24 - Math.ceil(j.minutes / 45));
  assert.equal(digitalEvidence(s)[1], true);
  s.sites[1]!.charge = 3;
  assert.equal(digitalEvidence(s)[1], false);
});
test("medical dispatch needs both a live road and electricity before debiting treatment", () => {
  let s = motor();
  site(s, "ambulance_station");
  grid(s, i);
  site(s, "vehicle_garage", i + 2);
  park(s, "civilian_ambulance", i + 2);
  resident(s);
  s.civic.budget = 20;
  add(s, supplies.ambulance_station!);
  const a = { type: "service", i, person: 1 };
  assert.throws(() => send(s, a), /ambulance/);
  site(s, "motor_road", i + 1);
  s.sites[1]!.charge = 0;
  assert.throws(() => send(s, a), /Fire/);
  assert.equal(s.civic.budget, 20);
  assert.equal(count(s, "packaged_medical_supply"), 1);
  s.sites[1]!.charge = 8;
  s = send(s, a);
  assert.equal(digitalEvidence(s)[3], true);
  assert.equal(s.sites[1]!.charge, 5);
  assert.equal(count(s, "packaged_medical_supply"), 0);
});
test("Digital entry requires 173 completed prerequisites, manual consent and three current milestones", async () => {
  let s = motor();
  s.known = digitalProjects(empty(21));
  assert.equal(s.known.length, 173);
  site(s, "municipal_treatment_works");
  grid(s, i);
  site(s, "industrial_research_institute", i + 1);
  resident(s);
  s.civic.budget = 50;
  add(s, { water: 2, municipal_filter_media: 1, research_journal: 1 });
  s = send(s, { type: "service", i, person: 1 });
  const enter = { type: "digital" };
  assert.throws(() => send(s, enter));
  s = send(s, { type: "service", i: i + 1, person: 1 });
  assert.deepEqual(digitalEvidence(s), [false, true, false, true, true]);
  assert.throws(() => send({ ...s, known: s.known.slice(1) }, enter));
  assert.throws(() => send({ ...s, mechanized: false }, enter));
  const next = send(s, enter);
  assert((await decode(await encode(checkpoint(next)))).camp.digital);
  assert.throws(() => send(next, enter));
  const v = checkpoint(s),
    { digital, ...camp } = v.camp;
  const body = JSON.stringify({
    ...v,
    camp,
    version: 7,
    content: "valley-a10",
  });
  const checksum = Buffer.from(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(body)),
  ).toString("hex");
  assert.deepEqual(await decode(JSON.stringify({ body, checksum })), v);
  time(s, 1440, true);
  assert.throws(() => send(s, enter));
});
test("local alloy, salt and elastomer supplies run out after five batches", () => {
  for (const [id, feature, mod] of [
    ["local_light_alloy_feedstock", "stone", 1],
    ["local_industrial_salt", "stone", 0],
    ["local_elastomer_feedstock", "fiber", 0],
  ] as const) {
    const c = f.cells.find((x) => Math.abs(x.i - i) <= 2 && x.i % 3 === mod)!;
    const frame = {
      ...f,
      cells: [{ ...c, visible: true, feature, water: false }],
    };
    let s = motor();
    for (const t of definition(id).tools) equip(s, t);
    const a = { type: "begin", id, i: c.i };
    for (let k = 0; k < 5; k++)
      s = act(act(s, frame, a), frame, { type: "finish" });
    assert.throws(() => act(s, frame, a));
  }
});
test("an exhausted generator can be refired while a saved job is interrupted", async () => {
  let s = motor();
  site(s, "assembly_factory");
  grid(s, i);
  equip(s, "precision_gauge");
  const j = definition("r_assembly_standard_part_batch");
  add(s, { ...j.cost, water: 2, fuel_bundle: 2 });
  s = send(s, { type: "begin", id: j.id });
  s = send(s, { type: "work" });
  s.sites[1]!.untilPower = s.minute;
  s = (await decode(await encode(checkpoint(s)))).camp;
  assert.throws(() => send(s, { type: "finish" }), /Fire/);
  const held = s.work!.held;
  s = send(s, { type: "fire", i: i - 2 });
  assert.deepEqual(s.work!.held, held);
  assert.equal(count(s, "fuel_bundle"), 0);
  s = send(s, { type: "finish" });
  assert.equal(count(s, "standardized_machine_part"), 10);
});
import { online } from "./digital.ts";
test("all nine eras, no tenth gate, A11 worlds keep optional research and inventory", async () => {
  const s = digital();
  assert.equal(new Set(s.known).size, 360);
  assert.equal(Object.keys(items).length, 689);
  for (const [kind, n] of Object.entries({
    operations: 97,
    recipes: 677,
    facilities: 369,
    technologies: 360,
  }))
    assert.equal(
      new Set(jobs.filter((j) => j.kind === kind).map((j) => j.id)).size,
      n,
    );
  assert.equal(new Set(jobs.map((j) => j.era)).size, 9);
  s.known = s.known.filter((k) => !k.startsWith("O-"));
  add(s, { water: 3 });
  const v = checkpoint(s),
    body = JSON.stringify({ ...v, version: 8, content: "valley-a11" });
  const checksum = Buffer.from(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(body)),
  ).toString("hex");
  assert.deepEqual(await decode(JSON.stringify({ body, checksum })), v);
  assert.throws(() => send(s, { type: "digital" }));
});
test("one full 120-day year of wind storage, relays, interruption and recovery conserves charge", async () => {
  let s = digital();
  site(s, "wind_generation_station", i - 1);
  site(s, "modern_grid_hub", i);
  site(s, "stationary_storage_station", i + 128);
  site(s, "computing_laboratory", i + 2);
  site(s, "network_exchange", i + 2 - 128);
  site(s, "power_line", i + 1);
  site(s, "power_line", i + 1 - 128);
  const fire = { type: "operateDigital", i: i - 1 },
    store = { type: "operateDigital", i: i + 128 },
    lab = { type: "operateDigital", i: i + 2 };
  for (let d = 0; d < 120; d++) {
    const start = s.minute;
    for (const b of s.sites)
      if (b.hp <= 4200) {
        add(s, { [Object.keys(definition(b.id).cost)[0]!]: 1 });
        s = send(s, { type: "repair", i: b.i });
      }
    const remainder =
      (s.sites[0]!.untilPower ?? 0) > s.minute ? s.sites[0]!.charge! : 0;
    const production = 8 + ((s.seed + Math.floor(s.minute / 360)) % 5) * 2;
    s = send(s, fire);
    assert.throws(() => send(s, fire), /six hours/);
    const amount = s.sites[0]!.charge!;
    assert.equal(amount, Math.min(24, remainder + production));
    s = send(s, store);
    assert.equal(s.sites[0]!.charge, amount - 8);
    const battery = s.sites[2]!;
    assert.equal(battery.charge, 6);
    const outage = structuredClone(s);
    outage.sites[1]!.hp = 4000;
    assert.throws(() => send(outage, lab), /Fire/);
    // A disconnected turbine leaves the battery as the only possible supply.
    const turbine = s.sites[0]!;
    const hp = turbine.hp;
    turbine.hp = 4000;
    s = send(s, lab);
    assert(online(s, s.sites[3]!));
    assert.equal(s.sites[2]!.charge, 0);
    s.sites[0]!.hp = hp;
    if (d % 10 === 0) s = (await decode(await encode(checkpoint(s)))).camp;
    time(s, start + 1440 - s.minute, true);
    assert(!online(s, s.sites[3]!));
  }
  assert.equal(s.minute, 120 * 1440);
});
test("water recovery requires five real visits and cannot turn wastewater into drinking stock", () => {
  let s = digital();
  site(s, "modern_water_reuse_plant");
  grid(s, i);
  site(s, "sanitation_works", i + 1);
  resident(s);
  s.civic.budget = 100;
  add(s, { water: 10, advanced_water_filter: 6 });
  equip(s, "test_meter");
  const id = "modern_reclaimed_water_cycle";
  for (let k = 0; k < 5; k++) {
    assert.throws(() => run(s, id), /wastewater/);
    s = send(s, { type: "service", person: 1, i });
  }
  s = run(s, id);
  assert.equal(count(s, "water"), 0);
  assert.equal(count(s, "reclaimed_water_lot"), 8);
  assert.equal(s.sites[0]!.waste, 0);
  assert.throws(() => run(s, id), /wastewater/);
});
test("fixed robot cell takes only factory inputs and fails atomically without power", () => {
  let s = digital();
  site(s, "automated_factory");
  grid(s, i);
  equip(s, "calibration_instrument");
  const a = { type: "operateDigital", i };
  add(s, definition("r_automated_precision_assembly").cost);
  assert.throws(() => send(s, a), /Deposit/);
  for (const id of [
    "standardized_machine_part",
    "standardized_machine_part",
    "advanced_structural_material",
  ])
    s = send(s, { type: "deposit", id, i });
  s.sites[1]!.charge = 0;
  assert.throws(() => send(s, a), /Fire/);
  s.sites[1]!.charge = 3;
  s = send(s, a);
  assert.equal(s.sites[1]!.charge, 0);
  assert.deepEqual(
    s.town.stock[i]!.map((l) => [l.id, l.n]),
    [["precision_assembly", 4]],
  );
  assert.throws(() => send(s, a), /Deposit/);
});
test("an electric car uses exactly one saved charge and one physical load", async () => {
  let s = digital();
  resident(s);
  s.civic.budget = 20;
  site(s, "vehicle_garage", i + 1);
  site(s, "motor_road", i + 2);
  site(s, "vehicle_garage", i + 3);
  site(s, "charging_depot", i);
  grid(s, i);
  park(s, "electric_car", i + 1);
  add(s, { board: 2 });
  s = send(s, { type: "deposit", i: i + 1, id: "board" });
  const trip = {
    type: "drive",
    i: i + 1,
    slot: i + 3,
    option: s.fleet[0]!.uid,
    person: 1,
  };
  assert.throws(() => send(s, trip), /Charge/);
  s = send(s, { ...trip, type: "chargeVehicle" });
  assert.equal(s.sites[4]!.charge, 19);
  assert.throws(() => send(s, { ...trip, type: "chargeVehicle" }));
  s = send((await decode(await encode(checkpoint(s)))).camp, trip);
  assert.equal(s.fleet[0]!.charged, false);
  assert.equal(s.town.stock[i + 3]![0]!.n, 2);
  assert.equal(s.town.stock[i + 1]!.length, 0);
});
test("refrigerated conversion retains one vehicle and cancellation keeps the original", async () => {
  let s = digital();
  site(s, "vehicle_garage");
  park(s, "commercial_freight_vehicle", i);
  add(s, { refrigerated_vehicle_module: 1 });
  const before = s.fleet[0]!,
    a = { type: "begin", id: "r_refrigerated_freight_vehicle" };
  const pending = (await decode(await encode(checkpoint(send(s, a))))).camp;
  assert.deepEqual(send(pending, { type: "cancel" }).fleet, [before]);
  s = send(pending, { type: "finish" });
  assert.deepEqual(s.fleet, [
    { ...before, id: "refrigerated_freight_vehicle" },
  ]);
  assert.equal(count(s, "refrigerated_freight_vehicle"), 0);
  assert.throws(() => send(s, a));
});
test("a severed exchange blocks transfers, reconnection moves five actual coins", () => {
  let s = digital();
  site(s, "computing_laboratory", i + 1);
  site(s, "network_exchange", i + 2);
  site(s, "digital_administration_office", i + 3);
  site(s, "power_station", i + 130);
  Object.assign(s.sites.at(-1)!, { charge: 20, untilPower: s.minute + 1440 });
  site(s, "grid_substation", i + 129);
  site(s, "power_line", i + 257);
  site(s, "power_line", i + 258);
  site(s, "power_line", i + 259);
  site(s, "power_line", i + 131);
  // Power the exchange over a separate line from the lab.
  site(s, "power_line", i);
  site(s, "power_line", i - 128);
  site(s, "power_line", i - 127);
  site(s, "power_line", i - 126);
  site(s, "power_line", i + 128);
  add(s, { currency_token: 5, digital_account_record: 1 });
  const a = { type: "operateDigital", i: i + 3 };
  s = send(s, { type: "operateDigital", i: i + 1 });
  s.sites[1]!.hp = 0;
  assert.throws(() => send(s, a), /exchange/);
  assert.equal(count(s, "currency_token"), 5);
  s.sites[1]!.hp = 10000;
  s = send(s, a);
  assert.equal(s.civic.budget, 5);
  assert.equal(count(s, "currency_token"), 0);
  assert.throws(() => send(s, a));
});
test("workshops can use their own boilers but battery banks cannot charge themselves", () => {
  let s = industry();
  site(s, "steam_workshop");
  equip(s, "precision_gauge");
  add(s, {
    ...definition("r_standardized_machine_part").cost,
    fuel_bundle: 2,
    water: 2,
  });
  s = run(send(s, { type: "fire" }), "r_standardized_machine_part");
  assert.equal(s.sites[0]!.charge, 18);
  s = digital();
  site(s, "stationary_storage_station");
  Object.assign(s.sites[0]!, { charge: 10, untilPower: 1440 });
  site(s, "grid_substation", i + 1);
  assert.throws(() => send(s, { type: "operateDigital" }), /Fire/);
  assert.equal(s.sites[0]!.charge, 10);
});
