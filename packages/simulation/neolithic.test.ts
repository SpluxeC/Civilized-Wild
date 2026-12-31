import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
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
import { bronzeEvidence, bronzeProjects, plots } from "./neolithic.ts";
import { encode, decode, type Checkpoint } from "./checkpoint.ts";
const f = explore(21, 0).frame(),
  i = f.at;
const send = (s: Camp, a: Action) => act(s, f, a);
const run = (s: Camp, id: string, at = i, option = 1) =>
  send(send(s, { type: "begin", id, i: at, option }), { type: "finish" });
function village() {
  const s = empty(21);
  s.approved = true;
  s.known = [
    ...new Set(
      jobs
        .filter(
          (j) =>
            j.kind === "technologies" &&
            j.era !== "Bronze" &&
            j.era !== "Iron" &&
            j.era !== "Digital" &&
            j.era !== "Mechanized" &&
            j.era !== "Industrial" &&
            j.era !== "Renaissance" &&
            j.era !== "Medieval",
        )
        .map((j) => j.id),
    ),
  ];
  return s;
}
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
const era = jobs.filter((j) => j.era === "Neolithic");
test("Neolithic through Digital dependencies close and all 344 facility meshes ship", () => {
  const reachable = new Set(["hand", "field_site", "field_or_hand"]);
  for (let old = -1; old !== reachable.size;) {
    old = reachable.size;
    for (const j of jobs)
      if (
        [
          ...j.requires,
          ...j.tools,
          ...Object.keys(j.cost),
          ...j.buildings,
          j.station,
        ].every((k) => reachable.has(k))
      ) {
        reachable.add(j.id);
        for (const id of Object.keys(j.output)) reachable.add(id);
      }
  }
  assert.equal(Object.keys(items).length, 689);
  for (const period of [
    "Neolithic",
    "Bronze",
    "Iron",
    "Medieval",
    "Digital",
    "Mechanized",
    "Industrial",
    "Renaissance",
  ])
    for (const [kind, n] of Object.entries(
      period === "Digital"
        ? { recipes: 120, operations: 14, facilities: 62, technologies: 40 }
        : period === "Mechanized"
          ? { recipes: 93, operations: 14, facilities: 51, technologies: 40 }
          : period === "Industrial"
            ? { recipes: 70, operations: 7, facilities: 44, technologies: 40 }
            : period === "Renaissance"
              ? { recipes: 67, operations: 7, facilities: 37, technologies: 40 }
              : period === "Medieval"
                ? {
                    recipes: 70,
                    operations: 7,
                    facilities: 46,
                    technologies: 40,
                  }
                : period === "Iron"
                  ? {
                      recipes: 69,
                      operations: 7,
                      facilities: 37,
                      technologies: 40,
                    }
                  : period === "Bronze"
                    ? {
                        recipes: 67,
                        operations: 13,
                        facilities: 36,
                        technologies: 40,
                      }
                    : {
                        recipes: 64,
                        operations: 14,
                        facilities: 31,
                        technologies: 40,
                      },
    )) {
      const ids = new Set(
        jobs
          .filter((j) => j.era === period && j.kind === kind)
          .map((j) => j.id),
      );
      assert.equal(ids.size, n);
      for (const id of ids) {
        assert(reachable.has(id), id);
        if (kind === "facilities")
          assert.equal(
            readFileSync("apps/web/public/camp/arch/" + id + ".glb").toString(
              "ascii",
              0,
              4,
            ),
            "glTF",
          );
      }
    }
});
test("each study, facility and recipe option spends physical inputs and completes", () => {
  for (const j of era.filter((j) => j.kind !== "operations")) {
    let s = village();
    s.known = s.known.filter((k) => k !== j.id);
    if (j.station !== "hand") site(s, j.station, i - 1);
    for (const t of j.tools) equip(s, t);
    add(s, j.cost);
    const at =
      j.kind === "facilities"
        ? f.cells.find(
            (c) =>
              Math.abs((c.i % 128) - (i % 128)) <= 3 &&
              Math.abs(Math.floor(c.i / 128) - Math.floor(i / 128)) <= 3 &&
              suitable(s, f, c.i, j, false),
          )?.i
        : i;
    assert(at !== undefined, j.id);
    const start = send(s, { type: "begin", i: at, id: j.id, option: j.option });
    for (const id of Object.keys(j.cost))
      assert.equal(count(start, id), 0, j.id);
    s = send(start, { type: "finish" });
    for (const [id, n] of Object.entries(j.output))
      assert.equal(count(s, id), n, j.id);
    if (j.kind === "facilities") assert.equal(s.sites.at(-1)?.id, j.id);
    if (j.kind === "technologies") assert(s.known.includes(j.id));
    assert.throws(() => send(s, { type: "finish" }));
  }
});
test("nursery seedlings, transplant, grain and crop harvest require three care days", () => {
  for (const crop of plots.slice(1, 5)) {
    let s = village();
    const j = definition(crop);
    site(s, j.station);
    equip(s, "primitive_hoe");
    add(s, j.cost);
    add(s, { water: 4 });
    s = run(s, crop);
    assert.throws(() => send(s, { type: "harvest" }));
    const start = s.minute;
    for (let day = 1; day <= 3; day++) {
      s = send(s, { type: "tend" });
      assert.throws(() => send(s, { type: "tend" }));
      time(s, start + day * 1440 - s.minute);
    }
    s = send(s, { type: "harvest" });
    for (const [id, n] of Object.entries(j.output))
      assert.equal(count(s, id), n, crop);
    assert.throws(() => send(s, { type: "harvest" }));
  }
});
test("capture shares game, daily care accrues once, breeding protects the reserve", async () => {
  let s = village();
  site(s, "animal_pen");
  site(s, "pasture", i + 1);
  add(s, { animal_feed: 10, water: 12 });
  s = send(s, { type: "capture", i });
  const tree = f.cells.find((c) => s.used[c.i + ":hunt_game"])!;
  assert.equal(s.used[tree.i + ":hunt_game"], 1);
  equip(s, "stone_scraper");
  assert.throws(() => run(s, "livestock_fiber"));
  s = send(s, { type: "feed", i });
  assert.throws(() => send(s, { type: "feed", i }));
  time(s, 1440 - s.minute, true);
  s = run(s, "livestock_fiber");
  assert.equal(count(s, "animal_fiber"), 2);
  assert.throws(() => run(s, "livestock_fiber"));
  const h = s.sites[0]!.herd!;
  for (let id = 2; id <= 4; id++)
    h.animals.push({ ...h.animals[0]!, id, female: id % 2 === 1 });
  h.next = 5;
  h.animals[0]!.pregnancy = 1;
  h.animals[0]!.mate = 2;
  s = (await decode(await encode(checkpoint(s)))).camp;
  time(s, 1600 - s.minute);
  s = send(s, { type: "feed", i });
  time(s, 2880 - s.minute, true);
  assert.equal(s.sites[0]!.herd!.animals.length, 5);
  equip(s, "primitive_knife");
  s.energy = 48000;
  s.health = 50000;
  assert.throws(() => run(s, "managed_livestock_product"));
  s.sites[0]!.herd!.animals.at(-1)!.age = 40;
  s = run(s, "managed_livestock_product");
  assert.equal(count(s, "game_meat"), 3);
  assert.equal(s.sites[0]!.herd!.animals.length, 4);
});
test("barter consumes goods and finite offers exactly once", () => {
  for (const j of era.filter((j) => j.id.startsWith("import_"))) {
    let s = village();
    site(s, "exchange_point");
    equip(s, "barter_record");
    assert.throws(() => run(s, j.id));
    add(s, j.cost);
    s.used["trade:" + j.id] = 11;
    s = run(s, j.id);
    for (const [id, n] of Object.entries(j.output))
      assert.equal(count(s, id), n);
    assert.equal(count(s, "woven_sack"), 0);
    add(s, j.cost);
    assert.throws(() => run(s, j.id), /exhausted/);
  }
});
test("real shelter, stored surplus and well gate 31 studies, independent of optional trade", async () => {
  let s = village();
  s.known = bronzeProjects(empty(21));
  assert.equal(s.known.length, 31);
  assert(!s.known.includes("N-V2"));
  site(s, "permanent_house", i - 1);
  site(s, "seed_store", i + 1);
  site(s, "well");
  s = send(s, { type: "sleep" });
  add(s, { seed_stock: 4 });
  s = send(s, { type: "deposit", id: "seed_stock", i: i + 1 });
  assert.throws(() => send(s, { type: "bronze" }));
  equip(s, "bucket");
  s.known.push("N-S3");
  s = run(s, "well_water");
  s.known.pop();
  assert.deepEqual(bronzeEvidence(s), [false, true, true, false, true]);
  for (const id of s.known)
    assert.throws(() =>
      send(
        { ...s, known: s.known.filter((k) => k !== id) },
        { type: "bronze" },
      ),
    );
  const missing = send(s, { type: "withdraw", id: "seed_stock", i: i + 1 });
  assert.throws(() => send(missing, { type: "bronze" }));
  s = send(s, { type: "bronze" });
  assert(s.bronze);
  assert.throws(() => send(s, { type: "bronze" }));
  assert((await decode(await encode(checkpoint(s)))).camp.bronze);
});
test("A4 migration keeps active work, fog and supplies and never grants Bronze", async () => {
  let s = village();
  add(s, { seed_stock: 2, water: 2 });
  site(s, "farmland");
  equip(s, "primitive_hoe");
  s = send(s, { type: "begin", id: "field_harvest", i });
  const v = checkpoint(s),
    { bronze, iron, exchange, ...camp } = s;
  const body = JSON.stringify({ ...v, camp, version: 1, content: "valley-a4" });
  const checksum = Buffer.from(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(body)),
  ).toString("hex");
  const upgraded = await decode(JSON.stringify({ body, checksum }));
  assert.deepEqual(upgraded, v);
  assert(send(upgraded.camp, { type: "finish" }).sites[0]?.crop);
});
test("clay and soil debit field sites and nets share the fishing supply", () => {
  const near = { ...f, at: i + 129 };
  const water = f.cells.find((c) => c.water && c.i === i + 516)!;
  const start = (s: Camp, id: string, at: number) =>
    act(s, near, { type: "begin", id, i: at });
  const finish = (s: Camp) => act(s, near, { type: "finish" });
  let s = village();
  equip(s, "digging_stick");
  s = finish(start(s, "clay_deposit", water.i));
  s = finish(start(s, "soil_excavation", near.at));
  assert.equal(count(s, "clay"), 3);
  assert.equal(count(s, "soil"), 3);
  site(s, "net_drying_rack", near.at);
  equip(s, "fishing_net");
  s = finish(start(s, "net_fishing", near.at));
  assert.equal(count(s, "fish_catch"), 5);
  assert.throws(() => start(s, "catch_fish", water.i), /Equip|depleted/);
  equip(s, "simple_fishing_line");
  assert.throws(() => start(s, "catch_fish", water.i), /depleted/);
});
test("Bronze can be earned without optional studies or imports", () => {
  let s = village();
  s.known = bronzeProjects(empty(21));
  site(s, "farmland");
  site(s, "permanent_house", i - 1);
  site(s, "workshop_shelter", i + 1);
  equip(s, "primitive_hoe");
  add(s, { seed_stock: 2, water: 6 });
  s = run(s, "field_harvest");
  const planted = s.minute;
  for (let day = 1; day <= 3; day++) {
    s = send(s, { type: "tend" });
    time(s, planted + day * 1440 - s.minute, true);
  }
  s = send(s, { type: "harvest" });
  s = send(s, { type: "sleep" });
  assert.throws(() => send(s, { type: "bronze" }));
  const fitting = definition("r_workstation_fitting");
  add(s, fitting.cost);
  for (const tool of fitting.tools) equip(s, tool);
  s.health = s.energy = s.food = s.drink = 40000;
  s = run(s, fitting.id);
  assert.deepEqual(bronzeEvidence(s), [true, true, false, true, false]);
  assert(send(s, { type: "bronze" }).bronze);
});

import { marketOpen, ironProjects, ironEvidence, available } from "./bronze.ts";
function bronze() {
  const s = village();
  s.bronze = true;
  s.known.push(
    ...new Set(
      jobs
        .filter((j) => j.kind === "technologies" && j.era === "Bronze")
        .map((j) => j.id),
    ),
  );
  marketOpen(s);
  return s;
}
test("each Bronze study, facility and recipe option spends physical inputs and completes", () => {
  for (const j of jobs
    .filter((j) => j.era === "Bronze")
    .filter((j) => j.kind !== "operations")) {
    let s = bronze();
    s.known = s.known.filter((k) => k !== j.id);
    if (j.station !== "hand") site(s, j.station, i - 1);
    for (const t of j.tools) equip(s, t);
    add(s, j.cost);
    const at =
      j.kind === "facilities"
        ? f.cells.find(
            (c) =>
              Math.abs((c.i % 128) - (i % 128)) <= 3 &&
              Math.abs(Math.floor(c.i / 128) - Math.floor(i / 128)) <= 3 &&
              suitable(s, f, c.i, j, false),
          )?.i
        : i;
    assert(at !== undefined, j.id);
    const start = send(s, { type: "begin", i: at, id: j.id, option: j.option });
    for (const id of Object.keys(j.cost))
      assert.equal(count(start, id), 0, j.id);
    s = send(start, { type: "finish" });
    for (const [id, n] of Object.entries(j.output))
      assert.equal(
        id === "currency_token" ? s.town.stock[i - 1]?.[0]?.n : count(s, id),
        n,
        j.id,
      );
    if (j.kind === "facilities") assert.equal(s.sites.at(-1)?.id, j.id);
    if (j.kind === "technologies") assert(s.known.includes(j.id));
    assert.throws(() => send(s, { type: "finish" }));
  }
});
test("market debits both parties and rolls back on empty purse, stock or pack", () => {
  let s = bronze();
  site(s, "market");
  const buy = { type: "buy", id: "tin_ore" },
    sell = { type: "sell", id: "copper_ingot" };
  assert.throws(() => send(s, buy), /Need/);
  add(s, { copper_ingot: 8 });
  for (let k = 0; k < 7; k++) s = send(s, sell);
  assert.equal(count(s, "currency_token"), 35);
  assert.throws(() => send(s, sell), /cannot pay/);
  assert.equal(count(s, "copper_ingot"), 1);
  for (let k = 0; k < 6; k++) s = send(s, buy);
  assert.throws(() => send(s, buy), /sold out/);
  assert.equal(count(s, "currency_token"), 23);
  assert.equal(
    s.exchange.vendor
      .filter((l) => l.id === "currency_token")
      .reduce((n, l) => n + l.n, 0),
    13,
  );
  assert.throws(() => send(s, { type: "sell", id: "currency_token" }));
  s.bag = Array.from({ length: 24 }, (_, i) => ({
    ...s.bag.find((l) => l.id === "currency_token")!,
    uid: 100 + i,
  }));
  assert.throws(() => send(s, { type: "buy", id: "copper_ore" }), /Pack full/);
  assert.equal(s.exchange.trades, 13);
});
test("mint policy caps physical treasury batches, never credits the pack", () => {
  let s = bronze();
  site(s, "treasury");
  add(s, { copper_ingot: 5 });
  for (let k = 0; k < 4; k++) s = run(s, "r_mint_currency_token");
  assert.equal(s.exchange.issued, 48);
  assert.equal(count(s, "currency_token"), 0);
  assert.throws(() => run(s, "r_mint_currency_token"), /issue rights/);
  s = send(s, { type: "withdraw", i, id: "currency_token" });
  assert.equal(count(s, "currency_token"), 5);
  assert.equal(s.town.stock[i]![0]!.n, 43);
});
test("caravan debits once, survives save and delivers only at original stop", async () => {
  let s = bronze();
  site(s, "caravan_stop");
  add(s, { barter_record: 1, caravan_load: 4 });
  const id = "caravan_import_iron";
  const start = send(s, { type: "begin", id, i });
  assert.equal(count(send(start, { type: "cancel" }), "caravan_load"), 4);
  s = send(start, { type: "finish" });
  assert.equal(available(s, id), 7);
  assert.equal(count(s, "iron_ore"), 0);
  assert.throws(() => run(s, id), /busy/);
  assert.throws(() => send(s, { type: "salvage", i }), /reserved/);
  assert.throws(() => send(s, { type: "collect", i }), /Wait/);
  s = (await decode(await encode(checkpoint(s)))).camp;
  time(s, 4320, true);
  assert.throws(() => send(s, { type: "collect", i: i + 1 }));
  s = send(s, { type: "collect", i });
  assert.equal(count(s, "iron_ore"), 3);
  assert.equal(count(s, "caravan_load"), 2);
  assert.throws(() => send(s, { type: "collect", i }));
  assert(ironEvidence(s)[2]);
  s.used[id + ":0"] = 8;
  s.health = 40000;
  assert.throws(() => run(s, id), /out of stock/);
  time(s, 7 * 1440 - s.minute, true);
  assert.equal(available(s, id), 8);
});
test("cart has one physical form and preserves cargo life across reload", async () => {
  let s = bronze();
  add(s, { handcart: 1, dried_food: 4 });
  const until = s.bag[1]!.until;
  s = send(s, { type: "hitch" });
  assert.equal(count(s, "handcart"), 0);
  s = send(s, { type: "load", id: "dried_food" });
  assert.equal(count(s, "dried_food"), 0);
  assert.throws(() => send(s, { type: "hitch" }));
  s = (await decode(await encode(checkpoint(s)))).camp;
  s = send(s, { type: "unload", id: "dried_food" });
  assert.equal(s.bag[0]?.until, until);
  s = send(s, { type: "hitch" });
  assert.equal(count(s, "handcart"), 1);
});
test("all 47 Iron prerequisites plus three current milestones and manual consent", () => {
  let s = bronze();
  s.known = ironProjects(empty(1));
  assert.equal(s.known.length, 47);
  site(s, "permanent_house", i + 1);
  site(s, "food_store", i - 1);
  site(s, "bronze_furnace");
  add(s, { preserved_food: 5, copper_ingot: 2, tin_ingot: 1, fuel_bundle: 1 });
  s = send(s, { type: "deposit", i: i - 1, id: "preserved_food" });
  assert.throws(() => send(s, { type: "iron" }));
  assert.throws(() => run({ ...s, bronze: false }, "r_bronze_ingot"), /Bronze/);
  s = run(s, "r_bronze_ingot");
  assert.equal(count(s, "bronze_ingot"), 2);
  assert.deepEqual(ironEvidence(s), [true, true, false, false, true]);
  for (const id of s.known)
    assert.throws(() =>
      send({ ...s, known: s.known.filter((k) => k !== id) }, { type: "iron" }),
    );
  assert(!s.iron);
  assert(send(s, { type: "iron" }).iron);
  s.sites[0]!.hp = 4000;
  assert.throws(() => send(s, { type: "iron" }));
});
test("A5 converts without granting currency, orders or Iron", async () => {
  const v = checkpoint(village());
  v.camp.bronze = true;
  const { exchange, iron, ...camp } = v.camp;
  const body = JSON.stringify({ ...v, camp, version: 2, content: "valley-a5" });
  const checksum = Buffer.from(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(body)),
  ).toString("hex");
  assert.deepEqual(await decode(JSON.stringify({ body, checksum })), v);
});
test("local ore is finite and the copper, tin and bronze chain consumes fuel", () => {
  let s = bronze();
  const rock = f.cells.find((c) => c.feature === "stone" && c.visible)!;
  const near = { ...f, at: rock.i };
  equip(s, "polished_pick");
  const id = rock.i % 2 ? "local_copper_extraction" : "local_tin_extraction";
  for (let k = 0; k < 4; k++)
    s = act(act(s, near, { type: "begin", i: rock.i, id }), near, {
      type: "finish",
    });
  assert.throws(
    () => act(s, near, { type: "begin", i: rock.i, id }),
    /depleted/,
  );
  assert.equal(count(s, rock.i % 2 ? "copper_ore" : "tin_ore"), 12);
  s = bronze();
  site(s, "copper_furnace", i + 1);
  site(s, "bronze_furnace");
  add(s, { fuel_bundle: 7, copper_ore: 6, tin_ore: 3 });
  for (const recipe of [
    "r_copper_ingot",
    "r_copper_ingot",
    "r_tin_ingot",
    "r_bronze_ingot",
  ])
    s = run(s, recipe);
  assert.equal(count(s, "bronze_ingot"), 2);
  assert.equal(s.bag.length, 1);
});
