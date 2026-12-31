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
) {
  const valley = explore(seedValue, 0),
    world = valley.step(valley.frame().at - 1, 0),
    at = world.at;
  let s = empty(seedValue);
  s.approved = true;
  s.known = [
    ...new Set(
      jobs
        .filter(
          (j) => j.kind === "technologies" && (bronze || j.era !== "Bronze"),
        )
        .map((j) => j.id),
    ),
  ];
  const choices = world.cells
    .filter((c) => c.i !== at && distance(c.i, at) <= 3)
    .sort((a, b) => distance(a.i, at) - distance(b.i, at));
  function place(id) {
    const j = definition(id);
    const c = choices.find(
      (c) =>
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
  if (bronze) {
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
    version: 3,
    content: "valley-a6",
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
