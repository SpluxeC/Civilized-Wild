import data from "../../.generated/survival.json" with { type: "json" };
import {
  type Camp,
  type Action,
  type Building,
  type Lot,
  type Project,
  definition,
  items,
  take,
  distance,
  mass,
  count,
} from "./survival.ts";
import { age, path } from "./town.ts";
import { payWorker } from "./iron.ts";
import { river } from "./medieval.ts";
import type { Frame } from "./world.ts";
import { online } from "./digital.ts";
export const industrialGate = data.industrial;
export const labs: Record<string, number> = {
  guild_workshop: 1,
  engineering_workshop: 1,
  academy: 2,
  industrial_research_institute: 3,
  applied_engineering_laboratory: 4,
  university: 4,
  computing_laboratory: 2,
  optical_observation_laboratory: 1,
};
export const parents: Record<string, string[]> = {
  ventilated_dwelling_upgrade: [
    "permanent_house",
    "multiroom_home",
    "stone_house",
    "planned_housing_block",
    "heated_dwelling",
    "large_house",
    "multi_family_dwelling",
    "multi_story_dwelling",
  ],
  aqueduct_upgrade: ["aqueduct"],
  efficient_dwelling_upgrade: [
    "apartment_building",
    "high_rise_residential",
    "suburban_house",
  ],
  efficient_utility_upgrade: [
    "pumping_station",
    "modern_water_reuse_plant",
    "modern_hospital",
    "automated_factory",
  ],
  shipyard_upgrade: ["dockyard"],
};
export type Study = {
  id: string;
  option: number;
  site: number;
  worker: number;
  remaining: number;
  held: Lot[];
  tools: Lot[];
  walk: number[];
};
function check(ok: unknown, msg: string): asserts ok {
  if (!ok) throw Error(msg);
}
export function industrialProjects(s: Camp) {
  const ids = new Set<string>();
  function visit(id: string) {
    if (ids.has(id)) return;
    ids.add(id);
    definition(id).requires.forEach(visit);
  }
  industrialGate.direct_technology_ids.forEach(visit);
  return [...ids].filter((id) => !s.known.includes(id));
}
export function industrialEvidence(s: Camp) {
  const live = s.sites.filter((b) => b.hp > 4000);
  const active = (id: string) => live.some((b) => b.id === id && b.operated);
  const people = s.town.people.length + 1;
  return [
    active("engineering_workshop") && live.some((b) => b.studied),
    active("precision_metal_shop") &&
      active("instrument_workshop") &&
      s.evidence.includes("assembly"),
    s.evidence.includes("freight"),
    active("health_office") && active("water_treatment_basin"),
    active("exchange_office") &&
      live.some((b) => {
        if (
          ![
            "emergency_depot",
            "large_warehouse",
            "communal_store",
            "warehouse",
            "cellar",
          ].includes(b.id)
        )
          return false;
        const stock = (s.town.stock[b.i] ?? []).filter(
          (l) => l.until > s.minute + 2880,
        );
        return (
          stock.reduce((n, l) => n + l.n * items[l.id]!.food, 0) >=
            people * 100000 &&
          stock.reduce((n, l) => n + (l.id === "water" ? l.n : 0), 0) >=
            people * 4
        );
      }),
  ];
}
export const costOfStudy = (minutes: number) => Math.ceil(minutes / 60);
export function delegate(s: Camp, b: Building | undefined, a: Action) {
  const j = definition(a.id ?? "", a.option),
    p = s.town.people.find((p) => p.id === a.person);
  check(
    s.renaissance &&
      b &&
      b.hp > 4000 &&
      labs[b.id] &&
      ((s.digital &&
        j?.era === "Digital" &&
        [
          "applied_engineering_laboratory",
          "university",
          "computing_laboratory",
        ].includes(b.id) &&
        !j.cost.agricultural_harvester &&
        !j.tools.some((k) =>
          [
            "commercial_freight_vehicle",
            "civilian_ambulance",
            "civilian_truck",
            "civilian_propeller_aircraft",
          ].includes(k),
        )) ||
        (s.mechanized &&
          j?.era === "Mechanized" &&
          [
            "industrial_research_institute",
            "applied_engineering_laboratory",
          ].includes(b.id) &&
          !j.tools.some((k) =>
            ["civilian_bus", "steam_cargo_vessel"].includes(k),
          )) ||
        j?.era === "Renaissance" ||
        (s.industrial &&
          j?.era === "Industrial" &&
          !j.tools.some((id) =>
            ["merchant_ship", "rail_freight_wagon"].includes(id),
          ))) &&
      j.kind === "technologies",
    "Choose an eligible research institution",
  );
  check(
    !s.known.includes(j.id) &&
      s.work?.id !== j.id &&
      !s.studies.some((t) => t.id === j.id) &&
      j.requires.every((k) => s.known.includes(k)),
    "Check prerequisites or existing project",
  );
  check(
    s.studies.filter((t) => t.site === b.i && t.remaining).length < labs[b.id]!,
    "All research slots in use",
  );
  check(
    p &&
      !p.order &&
      !p.retired &&
      !p.hungry &&
      age(s, p) >= 18 &&
      age(s, p) < 65 &&
      !s.studies.some((t) => t.worker === p.id && t.remaining),
    "Choose a free, fed adult",
  );
  if (b.id === "computing_laboratory")
    check(online(s, b), "Connect the lab in Digital first");
  const walk = path(s, p.at, b.i);
  check(walk, "Institution unreachable");
  const pay = costOfStudy(j.minutes);
  check(s.civic.budget >= pay, "Fund research wages first");
  s.civic.budget -= pay;
  const held = take(s, j.cost),
    tools = take(s, Object.fromEntries(j.tools.map((id) => [id, 1])));
  check(
    tools.every((l) => l.hp > 4000),
    "Supply usable tools",
  );
  s.studies.push({
    id: j.id,
    option: j.option,
    site: b.i,
    worker: p.id,
    remaining: j.minutes,
    held,
    tools,
    walk,
  });
}
export function researchTick(s: Camp) {
  for (const t of s.studies) {
    if (!t.remaining) continue;
    const p = s.town.people.find((v) => v.id === t.worker),
      b = s.sites.find((v) => v.i === t.site);
    if (
      !p ||
      !b ||
      b.hp <= 4000 ||
      (b.id === "computing_laboratory" && !online(s, b)) ||
      p.retired ||
      p.order ||
      p.hungry ||
      p.worked >= 600 ||
      age(s, p) >= 65 ||
      t.held.some((l) => l.until <= s.minute)
    )
      continue;
    if (t.walk.length) {
      const route = path(s, p.at, b.i);
      if (!route) continue;
      t.walk = route;
      if (route.length) {
        p.at = t.walk.shift()!;
        p.worked++;
        continue;
      }
    }
    p.worked++;
    if (--t.remaining) continue;
    const j = definition(t.id, t.option);
    payWorker(s, p.id, costOfStudy(j.minutes));
    s.known.push(t.id);
    b.studied = true;
    t.held = [];
    for (const l of t.tools)
      l.hp = Math.max(
        0,
        l.hp - Math.ceil((items[l.id]!.wear * j.minutes) / 60),
      );
    p.skills.research = (p.skills.research ?? 0) + 1;
  }
  s.studies = s.studies.filter((t) => t.remaining || t.tools.length);
}
export function recall(s: Camp, at: number, id: string) {
  const t = s.studies.find((t) => t.id === id);
  check(t && distance(at, t.site) <= 3, "Return to the research site");
  const j = definition(t.id, t.option),
    done = j.minutes - t.remaining;
  if (t.remaining) {
    const paid = costOfStudy(done);
    s.civic.budget += costOfStudy(j.minutes) - paid;
    if (paid) payWorker(s, t.worker, paid);
  }
  for (const l of [...t.tools, ...(!done ? t.held : [])])
    if (l.until > s.minute) s.bag.push({ ...l, uid: ++s.serial });
  check(s.bag.length <= 24 && mass(s) <= 50000, "Make room in pack");
  s.studies.splice(s.studies.indexOf(t), 1);
}
export function verifyRenaissance(s: Camp, f: Frame, j: Project) {
  check(s.renaissance, "Enter the Renaissance first");
  if (j.id === "r_merchant_ship")
    check(
      s.sites.some(
        (b) =>
          b.upgrade === "shipyard_upgrade" &&
          distance(f.at, b.i) <= 3 &&
          b.hp > 4000 &&
          !b.vessel &&
          river(f, b),
      ),
      "Need an empty upgraded dockyard by water",
    );
}
export function recordProduction(s: Camp, f: Frame, j: Project, i: number) {
  const b = s.sites.find(
    (b) => b.id === j.station && b.hp > 4000 && distance(b.i, f.at) <= 3,
  );
  if (j.id === "r_merchant_ship")
    s.sites.find(
      (b) =>
        b.upgrade === "shipyard_upgrade" &&
        distance(f.at, b.i) <= 3 &&
        b.hp > 4000 &&
        !b.vessel &&
        river(f, b),
    )!.vessel = ++s.serial;
  if (
    b &&
    [
      "r_precision_steel_stock",
      "r_machine_part",
      "r_laboratory_equipment",
      "r_sample_cabinet",
    ].includes(j.id)
  )
    b.operated = true;
  if (j.id === "r_mechanical_assembly" && !s.evidence.includes("assembly"))
    s.evidence.push("assembly");
  if (j.id === "treated_water_service")
    s.sites.find((v) => v.i === i)!.operated = true;
}
export function exchangeSite(s: Camp, at: number) {
  const b = s.sites.find(
    (v) => v.id === "exchange_office" && v.hp > 4000 && distance(v.i, at) <= 3,
  );
  check(
    s.renaissance &&
      s.known.includes("R-V2") &&
      b &&
      count(s, "standard_contract"),
    "Bring a standard contract to a working exchange office",
  );
  return b;
}
