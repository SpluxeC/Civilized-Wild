import data from "../../.generated/survival.json" with { type: "json" };
import {
  type Camp,
  type Building,
  type Project,
  type Action,
  definition,
  distance,
  take,
  time,
  items,
} from "./survival.ts";
import { adjacent, type Frame } from "./world.ts";
import { path, age, put } from "./town.ts";
import { payWorker } from "./iron.ts";
import { river } from "./medieval.ts";

function check(ok: unknown, msg: string): asserts ok {
  if (!ok) throw Error(msg);
}
export const mechanizedGate = data.mechanized;
export function mechanizedProjects(s: Camp) {
  const ids = new Set<string>();
  function visit(id: string) {
    if (ids.has(id)) return;
    ids.add(id);
    definition(id).requires.forEach(visit);
  }
  mechanizedGate.direct_technology_ids.forEach(visit);
  return [...ids].filter((id) => !s.known.includes(id));
}
const live = (b: Building) => b.hp > 4000;
// Traverse intact footprint tiles, never jump a diagonal or a damaged link.
export function route(s: Camp, a: Building, b: Building, link: string) {
  if (!live(a) || !live(b)) return Infinity;
  if (a === b) return 0;
  const links = new Set(
    s.sites
      .filter(
        (x) =>
          (x.id === link ||
            (link === "motor_road" &&
              [
                "motor_road_bridge",
                "modern_freight_road",
                "signalized_intersection",
              ].includes(x.id))) &&
          live(x),
      )
      .flatMap((x) => x.tiles),
  );
  const queue = a.tiles.map((i) => ({ i, n: 0 }));
  for (const { i, n } of queue)
    for (const t of adjacent(i)) {
      if (
        b.tiles.includes(t) &&
        (n || !["railway_track", "motor_road"].includes(link))
      )
        return n;
      if (links.delete(t)) queue.push({ i: t, n: n + 1 });
    }
  return Infinity;
}
export const boilers = [
  "steam_engineering_station",
  "steam_workshop",
  "factory",
  "power_station",
];
export const powered = [
  "steam_workshop",
  "factory_hall",
  "powered_sawmill",
  "food_processing_plant",
  "electrical_workshop",
  "materials_factory",
  "recycling_works",
];
export function draw(
  s: Camp,
  b: Building,
  units: number,
  commit = true,
  electricOnly = false,
) {
  for (const src of s.sites) {
    if (
      !live(src) ||
      !src.charge ||
      (src === b && src.id === "stationary_storage_station") ||
      (!boilers.includes(src.id) &&
        !(
          s.digital &&
          [
            "wind_generation_station",
            "solar_generation_station",
            "stationary_storage_station",
          ].includes(src.id)
        )) ||
      (src.untilPower ?? 0) <= s.minute
    )
      continue;
    let length = Infinity,
      relay: Building | undefined;
    if (
      [
        "power_station",
        "wind_generation_station",
        "solar_generation_station",
        "stationary_storage_station",
      ].includes(src.id)
    ) {
      for (const hub of s.sites)
        if (
          [
            "distribution_station",
            "grid_substation",
            "modern_grid_hub",
          ].includes(hub.id) &&
          live(hub)
        ) {
          const cost =
            route(s, src, hub, "power_line") + route(s, hub, b, "power_line");
          if (
            cost < length ||
            (cost === length && hub.id === "grid_substation")
          ) {
            length = cost;
            relay = hub;
          }
        }
    } else if (
      !electricOnly &&
      !["electrical_workshop", "street_light_network"].includes(b.id)
    ) {
      length = route(s, src, b, "utility_corridor");
      if (length > 8) continue;
    }
    const demand =
      units +
      Math.max(
        0,
        Math.ceil(length / 4) -
          Number(b.upgrade === "efficient_utility_upgrade"),
      );
    if (src.charge >= demand) {
      if (commit) {
        src.charge -= demand;
        if (relay) relay.operated = true;
      }
      return;
    }
  }
  throw Error(
    "Fire a linked boiler or connect a charged power station through distribution",
  );
}
export const rolling = [
  "steam_locomotive",
  "rail_freight_wagon",
  "passenger_rail_carriage",
];
export const staged = (id: string) =>
  rolling.includes(id) || id === "merchant_ship";
const merchant = (s: Camp, dock?: Building) =>
  s.sites.find(
    (b) =>
      b.upgrade === "shipyard_upgrade" &&
      b.vessel &&
      live(b) &&
      (!dock || distance(b.i, dock.i) <= 8),
  );
export function industrialJob(s: Camp, f: Frame, j: Project, finish = false) {
  check(s.industrial, "Enter the Industrial Age first");
  const b = s.sites.find(
    (x) => x.id === j.station && live(x) && distance(x.i, f.at) <= 3,
  );
  if (j.tools.includes("rail_freight_wagon"))
    check(
      s.fleet.some(
        (v) =>
          v.id === "rail_freight_wagon" &&
          v.hp > 4000 &&
          s.sites.some((x) => x.i === v.at && live(x)),
      ),
      "Build a working freight wagon",
    );
  if (j.tools.includes("merchant_ship") || j.cost.merchant_ship)
    check(merchant(s), "Need a berthed merchant ship");
  if (j.id === "r_steam_cargo_vessel") {
    check(
      b && !b.vessel && river(f, b) && merchant(s, b),
      "Need an empty waterfront steam dock within eight tiles of the shipyard",
    );
    if (finish) {
      delete merchant(s, b)!.vessel;
      b.vessel = ++s.serial;
    }
    return true;
  }
  const vehicle = rolling.find((id) => j.output[id]);
  if (vehicle) {
    check(b, "Need an engine shed");
    if (finish)
      s.fleet.push({ id: vehicle, uid: ++s.serial, hp: 10000, at: b.i });
    return true;
  }
  if (j.kind === "recipes" && powered.includes(j.station)) {
    check(b, "Need a nearby working factory");
    draw(s, b, Math.ceil(j.minutes / 30), finish);
  }
  if (finish) {
    if (b && j.kind === "recipes") b.operated = true;
    if (j.station === "recycling_works")
      s.pollution = Math.max(0, s.pollution - 4);
    else if (
      ["steelworks", "cement_aggregate_works", "materials_factory"].includes(
        j.station,
      ) ||
      j.id === "powered_farm_cycle"
    )
      s.pollution += j.cost.coal ? 8 : 3;
  }
  return false;
}
function burn(s: Camp, coal: boolean, extra: Record<string, number> = {}) {
  take(s, {
    water: 2,
    [coal ? "coal" : "fuel_bundle"]: coal ? 1 : 2,
    ...extra,
  });
  s.pollution += coal ? 6 : 3;
}
export function operate(s: Camp, b: Building | undefined, a: Action) {
  check(
    s.industrial &&
      b &&
      live(b) &&
      (!s.work || a.type === "fire") &&
      s.energy &&
      s.health,
    "Approach a working Industrial facility and finish other work first",
  );
  if (a.type === "overhaul") {
    const v = s.fleet.find(
      (v) => v.at === b.i && v.uid === a.slot && rolling.includes(v.id),
    );
    check(v && v.hp < 10000, "Select a damaged rail vehicle here");
    take(s, { standardized_machine_part: 1 });
    time(s, 60);
    v.hp = Math.min(10000, v.hp + 2500);
    return;
  }
  if (a.type === "fire") {
    check(boilers.includes(b.id), "Choose a boiler");
    burn(s, a.id === "coal");
    time(s, 30);
    check(live(b), "Repair the boiler");
    b.charge = b.id === "power_station" ? 20 : 24;
    b.untilPower = s.minute + 1440;
    return;
  }
  if (a.type === "utility") {
    draw(s, b, 4);
    if (b.id === "industrial_cold_store") {
      check((b.chilled ?? 0) <= s.minute, "Already cooling");
      b.chilled = s.minute + 360;
    } else if (b.id === "street_light_network") b.lit = s.minute + 720;
    else {
      check(b.id === "pumped_irrigation_station", "Choose a utility");
      const farm = s.sites.find(
        (x) =>
          x.id === "farmland" &&
          live(x) &&
          x.planted !== undefined &&
          (x.tended ?? 0) <
            data.profiles[
              (x.crop ?? "trial_crop") as keyof typeof data.profiles
            ].reference_days &&
          route(s, b, x, "industrial_water_main") < Infinity &&
          !s.town.people.some((p) => p.order?.source === x.i) &&
          (x.tended ?? 0) === Math.floor((s.minute - x.planted) / 1440),
      );
      check(farm, "Connect an untended planted field to the water main");
      take(s, { water: 1 });
      farm.tended = (farm.tended ?? 0) + 1;
    }
    time(s, 15);
    b.operated = true;
    return;
  }
  const passenger = b.id === "passenger_railway_station",
    dest = s.sites.find((x) => x.i === a.slot && x.id === b.id && live(x));
  check(
    (passenger || b.id === "rail_freight_station") && dest && dest !== b,
    "Select two matching stations",
  );
  const length = route(s, b, dest, "railway_track");
  check(Number.isFinite(length), "No continuous track");
  const pair = s.sites
    .filter((x) => live(x) && (x === b || x.id === "engine_shed"))
    .map((x) => ({
      distance: route(s, x, b, "railway_track"),
      cars: [
        "steam_locomotive",
        passenger ? "passenger_rail_carriage" : "rail_freight_wagon",
      ].map((id) =>
        s.fleet.find((v) => v.at === x.i && v.id === id && v.hp > 4000),
      ),
    }))
    .find((v) => Number.isFinite(v.distance) && v.cars.every(Boolean));
  check(pair, "Need a locomotive and matching car here or in a connected shed");
  const people = s.town.people.filter(
    (p) =>
      !p.hungry &&
      !p.retired &&
      !p.order &&
      age(s, p) >= 18 &&
      age(s, p) < 65 &&
      !s.studies.some((t) => t.worker === p.id && t.remaining) &&
      path(s, p.at, b.i),
  );
  const crew = people.find((p) => p.id === a.person),
    rider = people.find((p) => p !== crew);
  check(
    crew && (!passenger || rider),
    "Choose a free adult driver and provide a second adult for passenger trips",
  );
  const minutes =
    30 +
    2 * (length + pair.distance) +
    Math.max(
      path(s, crew.at, b.i)!.length,
      passenger ? path(s, rider!.at, b.i)!.length : 0,
    );
  const pay = Math.ceil(minutes / 60);
  check(
    s.civic.budget >= pay &&
      crew.worked + minutes <= 600 &&
      (s.minute % 1440) + minutes < 1440,
    "Fund wages and allow shift time today",
  );
  const load = s.town.stock[b.i] ?? [];
  if (!passenger) {
    check(
      load.length &&
        load.reduce((n, l) => n + l.n * items[l.id]!.grams, 0) <= 160000,
      "Deposit up to 160 kg of freight",
    );
    check(
      load.every((l) => l.until > s.minute + minutes),
      "Freight would spoil in transit",
    );
    s.town.stock[b.i] = [];
  }
  burn(s, a.id === "coal", passenger ? {} : { rail_freight_manifest: 1 });
  s.civic.budget -= pay;
  time(s, minutes);
  crew.worked += minutes;
  payWorker(s, crew.id, pay);
  const stop = dest.tiles
    .flatMap((t) => adjacent(t))
    .find(
      (i) =>
        !s.sites.some((x) => x.tiles.includes(i) && x.id !== "railway_track") &&
        s.town.roads.includes(i),
    );
  check(stop !== undefined, "Clear the arrival platform");
  crew.at = stop;
  if (passenger) rider!.at = stop;
  else check(put(s, dest, load), "Destination full");
  for (const v of pair.cars) {
    v!.at = dest.i;
    v!.hp = Math.max(0, v!.hp - 50 - length - pair.distance);
  }
  b.operated = dest.operated = true;
  if (!passenger) {
    b.partner = dest.i;
    dest.partner = b.i;
  }
}
export function mechanizedEvidence(s: Camp) {
  const sites = s.sites.filter(live),
    active = (id: string) => sites.some((b) => b.id === id && b.operated);
  const n = s.town.people.length + 1;
  return [
    active("steelworks") &&
      (active("factory_hall") || active("steam_workshop")),
    sites.some(
      (b) => b.id === "pumping_station" && (b.servedUntil ?? 0) > s.minute,
    ),
    active("wholesale_market") &&
      sites.some(
        (b) =>
          b.id === "rail_freight_station" &&
          sites.some(
            (x) =>
              x.i === b.partner &&
              x.id === b.id &&
              route(s, b, x, "railway_track") < Infinity,
          ),
      ),
    sites.some(
      (b) =>
        b.id === "industrial_research_institute" &&
        (b.servedUntil ?? 0) > s.minute &&
        s.town.people.some((p) => p.id === b.staff && !p.hungry && !p.retired),
    ),
    (sites.filter((b) => b.id === "industrial_housing_block").length * 24 >=
      n ||
      active("safety_service_station") ||
      active("fire_service_station")) &&
      sites.some(
        (b) =>
          [
            "cellar",
            "emergency_depot",
            "industrial_cold_store",
            "warehouse",
          ].includes(b.id) &&
          ["water", "preserved_food"].every(
            (id) =>
              (s.town.stock[b.i] ?? []).reduce(
                (v, l) => v + (l.id === id && l.until > s.minute ? l.n : 0),
                0,
              ) >= n,
          ),
      ),
  ];
}
