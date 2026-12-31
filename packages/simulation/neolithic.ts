import data from "../../.generated/survival.json" with { type: "json" };
import {
  type Camp,
  type Building,
  type Project,
  definition,
  items,
  distance,
  left,
  take,
  time,
} from "./survival.ts";
import type { Frame } from "./world.ts";
export type Animal = {
  id: number;
  female: boolean;
  age: number;
  health: number;
  daysFed: number;
  fiber: boolean;
  pregnancy: number;
  mother: number;
  father: number;
  mate: number;
};
export type Herd = { animals: Animal[]; fedUntil: number; next: number };
export const bronzeGate = data.bronze;
export const plots = [
  "trial_crop",
  "field_harvest",
  "grain_harvest",
  "nursery_growth",
  "transplanted_field_harvest",
  "improved_field_harvest",
  "orchard_sapling_growth",
  "orchard_harvest",
  "iron_field_harvest",
  "graded_seed_harvest",
  "improved_implement_harvest",
  "horticulture_nursery_growth",
  "specialty_garden_harvest",
  "woodland_nursery_growth",
  "community_garden_harvest",
  "selected_seed_field_cycle",
  "mechanical_farm_cycle",
  "protected_crop_cycle",
  "certified_seed_crop_cycle",
  "powered_farm_cycle",
  "tractor_farm_cycle",
  "mechanized_harvest_cycle",
  "modern_protected_crop_cycle",
  "controlled_growing_crop_cycle",
  "urban_garden_harvest",
  "rooftop_crop_harvest",
];
export const mature = (a: Animal) => a.age >= 40 && a.health >= 60;
export function pasture(s: Camp, pen: Building) {
  const pens = s.sites.filter((b) => b.id === "animal_pen" && b.hp > 4000);
  return s.sites.filter(
    (b) =>
      b.id === "pasture" &&
      b.hp > 4000 &&
      pens.find((p) => distance(p.i, b.i) <= 4) === pen,
  ).length;
}
function check(ok: unknown, why: string): asserts ok {
  if (!ok) throw Error(why);
}
function animal(h: Herd, age: number, mother = 0, father = 0) {
  const id = h.next++;
  h.animals.push({
    id,
    age,
    female: id % 2 === 1,
    health: 100,
    daysFed: 0,
    fiber: false,
    pregnancy: 0,
    mother,
    father,
    mate: 0,
  });
}
export function care(
  s: Camp,
  f: Frame,
  b: Building | undefined,
  capture: boolean,
) {
  check(
    s.approved &&
      s.known.includes("N-A2") &&
      b?.id === "animal_pen" &&
      b.hp > 4000 &&
      !s.work,
    "Use a sound pen while idle",
  );
  const h = (b.herd ??= { animals: [], fedUntil: 0, next: 1 });
  if (capture) {
    check(h.animals.length < 4, "Four founding places per pen");
    const source = f.cells.find(
      (c) =>
        c.visible &&
        distance(c.i, f.at) <= 3 &&
        ["oak", "pine"].includes(c.feature ?? "") &&
        left(s, c.i, "hunt_game") > 0,
    );
    check(
      source,
      "Stand near a tree with game and within three tiles of this pen",
    );
    take(s, { animal_feed: 1, water: 1 });
    const key = source.i + ":hunt_game";
    s.used[key] = (s.used[key] ?? 0) + 1;
    time(s, 90);
    animal(h, 40);
  } else {
    check(
      h.animals.length && h.fedUntil <= s.minute,
      "Empty or already provisioned",
    );
    take(s, {
      animal_feed: Math.ceil(h.animals.length / 4),
      water: Math.ceil(h.animals.length / 2),
    });
    h.fedUntil = s.minute + 1440;
    time(s, 15);
  }
}
export function livestockDay(s: Camp, b: Building) {
  const h = b.herd;
  if (!h) return;
  const capacity = 4 + pasture(s, b);
  for (const a of [...h.animals]) {
    a.age++;
    if (h.fedUntil < s.minute || b.hp <= 4000) {
      a.health -= 15;
      a.fiber = false;
      continue;
    }
    a.health = Math.min(100, a.health + 5);
    if (!mature(a)) continue;
    a.daysFed++;
    a.fiber = true;
    if (!a.female) continue;
    if (a.pregnancy > 0) {
      if (a.pregnancy === 1 && h.animals.length >= capacity) continue;
      if (--a.pregnancy === 0) animal(h, 0, a.id, a.mate);
    } else if (h.animals.length < capacity) {
      const male = h.animals.find(
        (v) =>
          !v.female &&
          mature(v) &&
          a.father !== v.id &&
          v.mother !== a.id &&
          (!a.mother || a.mother !== v.mother),
      );
      if (male) {
        a.pregnancy = 20;
        a.mate = male.id;
      }
    }
  }
  h.animals = h.animals.filter((a) => a.health > 0);
}
export function operation(
  s: Camp,
  f: Frame,
  b: Building,
  j: Project,
  commit: boolean,
) {
  const h = b.herd,
    id = j.id;
  if (id === "livestock_fiber" || id === "managed_livestock_product") {
    const shear = id === "livestock_fiber";
    const a = h?.animals.find(
      (v) => mature(v) && (shear ? v.fiber : !v.pregnancy && v.daysFed > 0),
    );
    check(
      h && a && h.fedUntil >= s.minute,
      shear
        ? "Feed and water a mature grazer through midnight"
        : "Need a healthy, fed mature animal",
    );
    if (!shear)
      check(
        h.animals.filter(mature).length > 4,
        "Protect four mature breeders",
      );
    if (commit) {
      if (shear) a.fiber = false;
      else h.animals.splice(h.animals.indexOf(a), 1);
    }
  }
  if (id.startsWith("import_")) {
    const key = "trade:" + id;
    check((s.used[key] ?? 0) < 12, "Supplier stock exhausted");
    if (commit) s.used[key] = (s.used[key] ?? 0) + 1;
  }
  if (id === "net_fishing") {
    const c = f.cells.find(
      (v) =>
        v.water &&
        v.visible &&
        distance(v.i, b.i) <= 3 &&
        distance(v.i, f.at) <= 3 &&
        left(s, v.i, "catch_fish") >= 3,
    );
    check(c, "Need a stocked fishing tile close to both rack and founder");
    if (commit) s.used[c.i + ":catch_fish"] = 3;
  }
  if (id === "well_water" && commit) b.operated = true;
}
export function bronzeProjects(s: Camp) {
  const needed = new Set<string>();
  function visit(id: string) {
    if (needed.has(id)) return;
    needed.add(id);
    definition(id).requires.forEach(visit);
  }
  bronzeGate.direct_technology_ids.forEach(visit);
  return [...needed].filter((id) => !s.known.includes(id));
}
export function bronzeEvidence(s: Camp) {
  const live = s.sites.filter((b) => b.hp > 4000);
  return [
    live.some((b) => b.id === "farmland" && b.harvested),
    live.some((b) => b.id === "permanent_house" && b.operated),
    live.some(
      (b) =>
        ["seed_store", "food_store", "granary", "communal_store"].includes(
          b.id,
        ) &&
        (s.town.stock[b.i] ?? []).reduce(
          (v, l) =>
            v +
            (l.until <= s.minute
              ? 0
              : l.id === "seed_stock"
                ? 25000
                : items[l.id]!.food) *
              l.n,
          0,
        ) >=
          100000 * (1 + s.town.people.length),
    ),
    live.some(
      (b) =>
        ["workshop_shelter", "village_workshop"].includes(b.id) && b.operated,
    ),
    live.some((b) => b.id === "well" && b.operated),
  ];
}
