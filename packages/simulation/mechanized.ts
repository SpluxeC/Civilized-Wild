import data from "../../.generated/survival.json" with { type: "json" };
import {
  type Action,
  type Building,
  type Camp,
  type Project,
  type Lot,
  definition,
  distance,
  take,
  time,
  weather,
} from "./survival.ts";
import { draw, route } from "./industrial.ts";
import { reserve, payWorker } from "./iron.ts";
import { path, age, put } from "./town.ts";
import { river } from "./medieval.ts";
import type { Frame } from "./world.ts";
function check(value: unknown, msg: string): asserts value {
  if (!value) throw Error(msg);
}
export const digitalGate = data.digital;
export function digitalProjects(s: Camp) {
  const ids = new Set<string>();
  function visit(id: string) {
    if (ids.has(id)) return;
    ids.add(id);
    definition(id).requires.forEach(visit);
  }
  digitalGate.direct_technology_ids.forEach(visit);
  return [...ids].filter((id) => !s.known.includes(id));
}
export const motors = [
  "commercial_freight_vehicle",
  "refrigerated_freight_vehicle",
  "electric_car",
  "electric_bus",
  "electric_train",
  "civilian_passenger_aircraft",
  "civilian_cargo_aircraft",
  "civilian_car",
  "civilian_truck",
  "civilian_bus",
  "civilian_ambulance",
  "civilian_propeller_aircraft",
  "tractor",
  "agricultural_harvester",
];
export const mounted = (id: string) =>
  motors.includes(id) || id === "steam_cargo_vessel";
export const electric = [
  "assembly_factory",
  "appliance_factory",
  "packaging_plant",
  "electronics_workshop",
  "instrument_laboratory",
  "electrical_workshop",
  "pharmaceutical_plant",
  "municipal_treatment_works",
  "vehicle_remanufacturing_center",
  "materials_processing_plant",
  "civilian_chemical_works",
  "engine_workshop",
  "alloy_workshop",
  "refrigerated_warehouse",
  "farm_pumping_station",
  "heating_service",
  "broadcast_station",
  "telephone_exchange",
  "weather_station",
  "signalized_intersection",
];
export const utilityDescriptions: Record<string, string> = {
  refrigerated_warehouse: "Halve food spoilage for twelve hours.",
  farm_pumping_station: "Tend one field through a water main with one water.",
  heating_service:
    "Connect a dwelling by heating segments for extra rest recovery.",
  broadcast_station:
    "Spend an educational program to train residents through educational broadcast service.",
  telephone_exchange:
    "Connect services by telephone lines to shorten appointments.",
  weather_station: "Show the flight forecast for the next six hours.",
  signalized_intersection: "Speed up road journeys through this junction.",
};
const active = (b: Building) => b.hp > 4000;
const aircraft = "civilian_propeller_aircraft";
const runway = (s: Camp, b: Building) =>
  s.sites.some(
    (x) => x.id === "airfield" && active(x) && distance(b.i, x.i) <= 8,
  );
export function vehicle(s: Camp, id: string, b: Building, repair = false) {
  const v = s.fleet
    .filter(
      (v) =>
        v.id === id &&
        (repair || v.hp > 4000) &&
        s.sites.some(
          (x) =>
            x.i === v.at && active(x) && (x === b || distance(x.i, b.i) <= 8),
        ),
    )
    .sort((a, b) => a.hp - b.hp)[0];
  check(v, "Need nearby " + id + " at a working facility");
  return v;
}
// Use nearby staging stock first, retaining its origin for cancellation.
export function stage(s: Camp, j: Project, i: number) {
  const cost = Object.fromEntries(
    Object.entries(j.cost).filter(
      ([k]) => !mounted(k) && k !== "rail_freight_wagon",
    ),
  );
  if (j.kind === "operations" && j.station === "farmland")
    delete cost.refined_transport_fuel;
  const yard =
    (j.kind === "facilities" ||
      (j.era === "Digital" && j.kind === "recipes")) &&
    s.sites.find(
      (b) => b.id === "factory_yard" && active(b) && distance(i, b.i) <= 8,
    );
  const staged: Lot[] = [];
  if (yard) {
    const stock = s.town.stock[yard.i] ?? [];
    for (const l of stock) {
      const n = Math.min(cost[l.id] ?? 0, l.n);
      if (!n) continue;
      staged.push({ ...l, n, uid: ++s.serial });
      l.n -= n;
      cost[l.id]! -= n;
      if (!cost[l.id]) delete cost[l.id];
    }
    s.town.stock[yard.i] = stock.filter((l) => l.n);
  }
  return {
    ...reserve(s, cost, true),
    ...(yard && staged.length ? { yard: yard.i, staged } : {}),
  };
}
export function returnStage(s: Camp) {
  const w = s.work!;
  if (w.yard === undefined) return;
  const yard = s.sites.find((b) => b.i === w.yard && b.id === "factory_yard");
  check(
    yard &&
      put(
        s,
        yard,
        (w.staged ?? []).filter((l) => l.until > s.minute),
      ),
    "Clear space in the original factory yard",
  );
}
export function motorJob(
  s: Camp,
  f: Frame,
  j: Project,
  i: number,
  finish = false,
) {
  check(s.mechanized, "Enter the Mechanized Age first");
  if (j.kind === "facilities" || j.station === "field_site") return false;
  const b = s.sites.find(
    (x) =>
      x.id === j.station &&
      active(x) &&
      distance(x.i, f.at) <= 3 &&
      (j.kind !== "operations" || x.i === i),
  );
  check(b, "Approach a working " + j.station);
  if (j.id === "local_crude_supply") {
    const key = "crude:" + i;
    check((s.used[key] ?? 0) < 6, "Crude supply exhausted");
    if (finish) s.used[key] = (s.used[key] ?? 0) + 1;
  }
  if (j.tools.includes("steam_cargo_vessel") || j.cost.steam_cargo_vessel) {
    const dock = s.sites.find(
      (x) =>
        x.id === "steam_dock" &&
        x.vessel &&
        active(x) &&
        (!j.cost.steam_cargo_vessel || distance(x.i, b.i) <= 8),
    );
    check(dock, "Need a working steam cargo vessel");
    if (j.cost.steam_cargo_vessel) {
      check(!b.vessel && river(f, b), "Need a free motor dock by water");
      if (finish) {
        b.vessel = dock.vessel;
        delete dock.vessel;
      }
      return true;
    }
  }
  for (const id of j.tools)
    if (motors.includes(id) && j.station !== "farmland") vehicle(s, id, b);
  if (electric.includes(b.id))
    draw(s, b, Math.ceil(j.minutes / 45), finish, true);
  const id = motors.find((k) => j.output[k]);
  if (id) {
    if (id === aircraft)
      check(runway(s, b), "Need an airfield within eight tiles of the hangar");
    if (j.cost[id]) {
      const v = vehicle(s, id, b, true);
      check(v.hp < 10000, "Vehicle already in full condition");
      if (finish)
        v.hp = Math.min(
          10000,
          v.hp +
            (j.id.includes("tire")
              ? 1000
              : j.id.includes("service")
                ? 2500
                : 5000),
        );
    } else if (finish)
      s.fleet.push({ id, uid: ++s.serial, hp: 10000, at: b.i });
  }
  if (finish && j.kind === "recipes") {
    b.operated = true;
    if (j.station === "civilian_refinery") s.pollution += 5;
  }
  return !!id;
}
export function harvestMotor(s: Camp, b: Building, j: Project) {
  for (const id of j.tools.filter((k) => motors.includes(k))) {
    const v = vehicle(s, id, b);
    take(s, { refined_transport_fuel: j.cost.refined_transport_fuel! });
    v.hp -= 200;
  }
}
export function servicePower(s: Camp, b: Building) {
  if (
    [
      "municipal_treatment_works",
      "applied_engineering_laboratory",
      "ambulance_station",
    ].includes(b.id)
  )
    draw(s, b, 3, true, true);
  if (b.id === "ambulance_station") {
    const v = s.fleet.find(
      (v) =>
        v.id === "civilian_ambulance" &&
        v.hp > 4000 &&
        s.sites.some(
          (x) =>
            x.i === v.at &&
            active(x) &&
            route(s, x, b, "motor_road") < Infinity,
        ),
    );
    check(v, "Connect a garage with an ambulance by motor road");
    v.hp -= 100;
    s.health = Math.min(50000, s.health + 10000);
  }
}
export function drive(s: Camp, b: Building | undefined, a: Action) {
  check(
    s.mechanized && b && active(b) && !s.work,
    "Approach a working garage or hangar while idle",
  );
  if (a.type === "runUtility") {
    check(Object.hasOwn(utilityDescriptions, b.id), "Select a utility");
    if (b.id !== "farm_pumping_station")
      check((b.servedUntil ?? 0) <= s.minute, "Utility already active");
    if (b.id === "heating_service")
      check(
        s.sites.some(
          (x) =>
            [
              "apartment_building",
              "suburban_house",
              "industrial_housing_block",
            ].includes(x.id) &&
            route(s, b, x, "heating_distribution_segment") < Infinity,
        ),
        "Connect housing to heating",
      );
    if (b.id === "broadcast_station") {
      check(
        s.sites.some(
          (x) =>
            x.id === "educational_broadcast_service" &&
            active(x) &&
            distance(x.i, b.i) <= 8,
        ),
        "Build nearby educational broadcast service",
      );
      take(s, { educational_program: 1 });
      for (const p of s.town.people)
        if (!p.hungry && !p.retired)
          p.skills.research = (p.skills.research ?? 0) + 1;
    }
    draw(s, b, 4, true, true);
    if (b.id === "refrigerated_warehouse") b.chilled = s.minute + 720;
    if (b.id === "farm_pumping_station") {
      const field = s.sites.find(
        (x) =>
          x.id === "farmland" &&
          active(x) &&
          x.planted !== undefined &&
          x.tended === Math.floor((s.minute - x.planted) / 1440) &&
          x.tended < 3 &&
          !s.town.people.some((p) => p.order?.source === x.i) &&
          route(s, b, x, "industrial_water_main") < Infinity,
      );
      check(field, "Connect an untended field by water main");
      take(s, { water: 1 });
      field.tended!++;
    }
    if (b.id !== "farm_pumping_station") b.servedUntil = s.minute + 720;
    b.operated = true;
    time(s, 15);
    return;
  }
  const v = s.fleet.find(
    (x) => x.uid === a.option && x.at === b.i && motors.includes(x.id),
  );
  check(v, "Select a parked vehicle");
  if (a.type === "maintain") {
    check(v.hp < 10000, "Already sound");
    take(s, { standardized_machine_part: 2, rubber_seal: 1 });
    time(s, 60);
    v.hp = Math.min(10000, v.hp + 2000);
    return;
  }
  const jet = [
      "civilian_passenger_aircraft",
      "civilian_cargo_aircraft",
    ].includes(v.id),
    air = jet || v.id === aircraft,
    rail = v.id === "electric_train",
    ev = v.id.startsWith("electric_"),
    bus = [
      "civilian_bus",
      "civilian_passenger_aircraft",
      "electric_bus",
      "electric_train",
    ].includes(v.id);
  if (a.type === "chargeVehicle") {
    check(
      s.digital && ev && !v.charged,
      "Choose a discharged electric vehicle",
    );
    const charger = rail
      ? b
      : s.sites.find(
          (x) =>
            x.id === "charging_depot" && active(x) && distance(x.i, b.i) <= 6,
        );
    check(charger, "Build a charging depot within six tiles");
    draw(s, charger, rail ? 10 : bus ? 8 : 5, true, true);
    time(s, 60);
    v.charged = true;
    return;
  }
  if (ev) check(v.charged, "Charge the vehicle first");
  const dest = s.sites.find(
    (x) => x.i === a.slot && x.id === b.id && x !== b && active(x),
  );
  check(
    dest &&
      v.hp > 4000 &&
      (jet
        ? b.id === "civilian_aircraft_service_hangar"
        : rail
          ? b.id === "electric_rail_service_depot"
          : air
            ? b.id === "hangar"
            : b.id === "vehicle_garage"),
    "Choose another working destination and a serviceable vehicle",
  );
  const length = air
    ? distance(b.i, dest.i)
    : route(s, b, dest, rail ? "railway_track" : "motor_road");
  check(Number.isFinite(length), "No continuous motor road");
  if (air)
    check(
      s.sites.some(
        (x) =>
          x.id === (jet ? "modern_airport_terminal" : "airfield") &&
          active(x) &&
          distance(b.i, x.i) <= 8 &&
          s.sites.some(
            (y) =>
              y.id === (jet ? "modern_airport_terminal" : "airfield") &&
              y !== x &&
              active(y) &&
              distance(dest.i, y.i) <= 8,
          ),
      ) && weather(s) !== "Rain",
      "Need two operational airfields and clear weather",
    );
  const staff = s.town.people.filter(
    (p) =>
      !p.order &&
      !p.hungry &&
      !p.retired &&
      age(s, p) >= 18 &&
      age(s, p) < 65 &&
      !s.studies.some((t) => t.worker === p.id && t.remaining) &&
      path(s, p.at, b.i),
  );
  const driver = staff.find((p) => p.id === a.person),
    rider = staff.find((p) => p !== driver);
  check(
    driver && (!bus || rider),
    "Need an available driver and a passenger for bus service",
  );
  const signals =
    !air &&
    s.sites.some(
      (x) =>
        x.id === "signalized_intersection" &&
        active(x) &&
        (x.servedUntil ?? 0) > s.minute &&
        route(s, b, x, "motor_road") + route(s, x, dest, "motor_road") + 1 ===
          length,
    );
  const minutes =
    30 +
    length * (air ? 1 : signals ? 2 : 3) +
    Math.max(
      path(s, driver.at, b.i)!.length,
      bus ? path(s, rider!.at, b.i)!.length : 0,
    );
  const pay = Math.ceil(minutes / 60);
  check(
    s.civic.budget >= pay &&
      driver.worked + minutes <= 600 &&
      (s.minute % 1440) + minutes < 1440,
    "Fund wages and leave enough shift time",
  );
  const load = s.town.stock[b.i] ?? [];
  if (!bus) {
    check(
      load.length && load.every((l) => l.until > s.minute + minutes),
      "Deposit viable cargo at departure",
    );
    check(
      load.reduce(
        (m, l) => m + data.items[l.id as keyof typeof data.items].grams * l.n,
        0,
      ) <=
        ([
          "civilian_truck",
          "commercial_freight_vehicle",
          "refrigerated_freight_vehicle",
          "civilian_cargo_aircraft",
        ].includes(v.id)
          ? 240000
          : air
            ? 100000
            : 50000),
      "Reduce cargo weight",
    );
    s.town.stock[b.i] = [];
  }
  take(s, {
    ...(ev
      ? {}
      : {
          refined_transport_fuel:
            (jet ? 5 : air ? 3 : 1) + Math.floor(length / 16),
        }),
    ...(bus ? { transfer_ticket: 1 } : {}),
  });
  s.civic.budget -= pay;
  time(s, minutes);
  if (air) check(weather(s) !== "Rain", "Flight interrupted by weather");
  if (v.id === "refrigerated_freight_vehicle")
    for (const lot of load)
      if (data.items[lot.id as keyof typeof data.items].life)
        lot.until += Math.floor(minutes / 2);
  if (!bus) check(put(s, dest, load), "Destination full");
  const stop = s.town.roads.find(
    (t) =>
      distance(t, dest.i) === 1 &&
      !s.sites.some((x) => x.tiles.includes(t) && x.id !== "motor_road"),
  );
  check(stop !== undefined, "Clear destination access");
  driver.at = stop;
  driver.worked += minutes;
  payWorker(s, driver.id, pay);
  if (bus) rider!.at = stop;
  v.at = dest.i;
  v.hp = Math.max(0, v.hp - 100 - length);
  if (ev) v.charged = false;
  else s.pollution += air ? 4 : 2;
  if (!air && !bus) {
    b.partner = dest.i;
    dest.partner = b.i;
  }
}
export function digitalEvidence(s: Camp) {
  const sites = s.sites.filter(active);
  const staffed = (ids: string[]) =>
    sites.some(
      (b) =>
        ids.includes(b.id) &&
        (b.servedUntil ?? 0) > s.minute &&
        s.town.people.some((p) => p.id === b.staff && !p.hungry && !p.retired),
    );
  return [
    sites.some(
      (b) =>
        (b.id === "farmland" &&
          b.harvested &&
          ["tractor_farm_cycle", "mechanized_harvest_cycle"].includes(
            b.crop ?? "",
          )) ||
        (b.id === "packaging_plant" && b.operated),
    ),
    sites.some(
      (b) =>
        b.id === "grid_substation" &&
        b.operated &&
        sites.some(
          (x) =>
            x.id === "power_station" &&
            (x.untilPower ?? 0) > s.minute &&
            (x.charge ?? 0) >= 4 + Math.ceil(route(s, x, b, "power_line") / 4),
        ),
    ),
    sites.some(
      (b) =>
        b.id === "vehicle_garage" &&
        sites.some(
          (x) =>
            x.i === b.partner &&
            x.id === b.id &&
            route(s, b, x, "motor_road") < Infinity &&
            s.fleet.some(
              (v) =>
                v.hp > 4000 &&
                [x.i, b.i].includes(v.at) &&
                ["civilian_truck", "civilian_car"].includes(v.id),
            ),
        ),
    ),
    staffed(["municipal_treatment_works", "ambulance_station"]),
    staffed([
      "applied_engineering_laboratory",
      "industrial_research_institute",
      "technical_college",
    ]),
  ];
}
