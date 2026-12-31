import { marketOpen } from "../packages/simulation/bronze.ts";
// Prepared village for a browser check through the same portable importer used by players.
import { encode } from "../packages/simulation/checkpoint.ts";
import { explore } from "../packages/simulation/world.ts";
import {
  definition,
  empty,
  jobs,
  footprint,
  suitable,
  distance,
  act,
  add,
} from "../packages/simulation/survival.ts";
export async function villageFixture(
  bronze = false,
  seedValue = bronze ? 1 : 21,
  iron = false,
  medieval = false,
  renaissance = false,
  industrial = false,
  mechanized = false,
  digital = false,
) {
  const valley = explore(seedValue, 0),
    world = digital
      ? explore(seedValue, 0, { at: 11176, seen: [11176] }).frame()
      : mechanized
        ? explore(seedValue, 0, { at: 7203, seen: [7203] }).frame()
        : industrial
          ? explore(seedValue, 0, { at: 7074, seen: [7074] }).frame()
          : renaissance
            ? explore(seedValue, 0, { at: 5705, seen: [5705] }).frame()
            : medieval
              ? explore(seedValue, 0, { at: 3377, seen: [3377] }).frame()
              : valley.step(valley.frame().at - 1, 0),
    at = world.at;
  let s = empty(seedValue);
  s.approved = true;
  s.known = [
    ...new Set(
      jobs
        .filter(
          (j) =>
            j.kind === "technologies" &&
            (digital || j.era !== "Digital") &&
            (mechanized || j.era !== "Mechanized") &&
            (industrial || j.era !== "Industrial") &&
            (renaissance || j.era !== "Renaissance") &&
            (medieval || j.era !== "Medieval") &&
            (iron || j.era !== "Iron") &&
            (bronze || j.era !== "Bronze"),
        )
        .map((j) => j.id),
    ),
  ];
  const choices = world.cells
    .filter((c) => c.i !== at && distance(c.i, at) <= (renaissance ? 9 : 3))
    .sort((a, b) => distance(a.i, at) - distance(b.i, at));
  function place(id, anchor) {
    const j = definition(id);
    const c = choices.find(
      (c) =>
        (anchor === undefined || anchor === c.i) &&
        suitable(s, world, c.i, j, false) &&
        !footprint(c.i, j, false).includes(at),
    );
    if (!c) throw Error("No clear ground for " + id);
    const b = {
      id,
      i: c.i,
      tiles: footprint(c.i, j, false),
      hp: 10000,
      turned: false,
      option: 1,
    };
    s.sites.push(b);
    return b;
  }
  if (digital) {
    s.bronze =
      s.iron =
      s.medieval =
      s.renaissance =
      s.industrial =
      s.mechanized =
      s.digital =
        true;
    marketOpen(s);
    place("computing_laboratory", 11301);
    place("wind_generation_station", 11307);
    place("network_exchange", 11812);
    place("grid_substation", 11816);
    add(s, { water: 6, preserved_food: 6 });
  } else if (renaissance) {
    s.bronze = s.iron = s.medieval = s.renaissance = true;
    if (!industrial)
      s.known = s.known.filter((k) => !["R-A2", "R-M2"].includes(k));
    marketOpen(s);
    if (mechanized) {
      s.industrial = s.mechanized = true;
      place("industrial_research_institute", 6820);
      place("municipal_treatment_works", 7457);
      place("power_station", 6687);
      place("grid_substation", 7197);
      add(s, { fuel_bundle: 2, water: 2 });
      s = act(s, { ...world, at: 6686 }, { type: "fire", i: 6687 });
    } else if (industrial) {
      s.industrial = true;
      place("industrial_research_institute", 6820);
      place("pumping_station", 7331);
      place("steam_workshop", 7455);
      place("steelworks", 6302).operated = true;
    } else {
      place("academy", 5579);
      place("exchange_office", 5319);
    }
    const store = place("cellar", mechanized ? 7461 : industrial ? 6816 : 5959),
      home = place(
        "permanent_house",
        mechanized ? 6439 : industrial ? 7071 : 6218,
      );
    if (!industrial)
      for (const [id, anchor] of [
        ["engineering_workshop", 4940],
        ["precision_metal_shop", 5956],
        ["instrument_workshop", 6340],
      ])
        place(id, anchor).operated = true;
    s.evidence.push("assembly");
    for (const [id, name] of [
      [1, "Mira"],
      [2, "Sage"],
    ])
      s.town.people.push({
        name,
        id,
        family: 1,
        born: -3000,
        home: home.i,
        at,
        skills: {},
        worked: 0,
        trust: 15,
        hungry: false,
      });
    s.town.next = 3;
    s.town.arrivals = 2;
    s.civic.budget = 60;
    for (const id of ["water", "preserved_food"]) {
      add(s, { [id]: 30 });
      for (let k = 0; k < 6; k++)
        s = act(s, world, { type: "deposit", id, i: store.i });
    }
    if (mechanized)
      add(s, {
        water: 6,
        municipal_filter_media: 2,
        research_journal: 1,
        preserved_food: 2,
      });
    else if (industrial)
      add(s, {
        fuel_bundle: 2,
        water: 6,
        precision_gauge: 1,
        precision_steel_stock: 3,
        machine_part: 2,
        research_journal: 1,
        preserved_food: 2,
      });
    else
      add(s, {
        standard_contract: 1,
        machine_part: 2,
        seed_stock: 3,
        agronomy_ledger: 1,
        lime: 2,
        window_glass: 1,
        stone_block: 2,
        water: 4,
        preserved_food: 4,
      });
  } else if (medieval) {
    s.bronze = s.iron = s.medieval = true;
    marketOpen(s);
    place("learning_hall", 3380);
    place("administration_hall", 3760);
    const home = place("lean_to", 2996),
      store = place("cellar", 3506);
    place("municipal_firebreak", 2990);
    s.town.people.push({
      name: "Mira",
      id: 1,
      family: 1,
      born: -3000,
      home: home.i,
      at,
      skills: {},
      worked: 0,
      trust: 15,
      hungry: false,
    });
    s.town.next = 2;
    s.town.arrivals = 1;
    s.civic.budget = 10;
    add(s, {
      training_reference: 1,
      policy_register: 2,
      preserved_food: 5,
      water: 4,
    });
    for (const id of ["water", "preserved_food"])
      s = act(s, world, { type: "deposit", id, i: store.i });
  } else if (iron) {
    s.bronze = s.iron = true;
    marketOpen(s);
    const home = place("stone_house");
    place("clinic");
    place("treasury");
    place("register_office");
    place("smokehouse");
    s.town.people.push({
      name: "Mira",
      id: 1,
      family: 1,
      born: -3000,
      home: home.i,
      at,
      skills: {},
      worked: 0,
      trust: 15,
      hungry: false,
    });
    s.town.next = 2;
    s.town.arrivals = 1;
    add(s, {
      currency_token: 10,
      water: 4,
      treatment_kit: 2,
      household_register: 1,
      crop_food: 10,
      branch: 4,
    });
  } else if (bronze) {
    s.bronze = true;
    marketOpen(s);
    place("permanent_house");
    place("market");
    place("bronze_furnace");
    const store = place("food_store");
    add(s, {
      preserved_food: 5,
      copper_ingot: 2,
      tin_ingot: 1,
      fuel_bundle: 1,
      copper_ore: 2,
      handcart: 1,
    });
    s = act(s, world, { type: "deposit", i: store.i, id: "preserved_food" });
  } else {
    place("permanent_house");
    const pen = place("animal_pen");
    place("well");
    const seed = place("seed_store");
    place("farmland");
    place("pasture");
    add(s, { bucket: 1, seed_stock: 5, animal_feed: 3, water: 4 });
    for (const a of [
      { type: "capture", i: pen.i },
      { type: "feed", i: pen.i },
      { type: "deposit", id: "seed_stock", i: seed.i },
      { type: "sleep" },
    ])
      s = act(s, world, a);
  }
  return encode({
    version: 9,
    content: "valley-a12",
    guide: -1,
    at,
    seen: world.cells.map((c) => c.i),
    camp: s,
    revision: 4,
    founder: "Rowan",
    start: 0,
    build: 0,
    dye: 0,
    detail: 0,
    saved: 1,
  });
}
