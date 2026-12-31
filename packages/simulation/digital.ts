import { put } from "./town.ts";
import data from "../../.generated/survival.json" with { type: "json" };
import {
  type Action,
  type Camp,
  type Building,
  type Project,
  definition,
  items,
  distance,
  take,
  time,
  weather,
} from "./survival.ts";
import { draw, route } from "./industrial.ts";
import { vehicle, motors } from "./mechanized.ts";
import type { Frame } from "./world.ts";

function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw Error(message);
}
export const generators = [
  "solar_generation_station",
  "wind_generation_station",
];
export const digitalFleet = [
  "commercial_freight_vehicle",
  "refrigerated_freight_vehicle",
  "electric_car",
  "electric_bus",
  "electric_train",
  "civilian_passenger_aircraft",
  "civilian_cargo_aircraft",
];
export const digitalCrops = [
  "modern_protected_crop_cycle",
  "controlled_growing_crop_cycle",
  "urban_garden_harvest",
  "rooftop_crop_harvest",
];
export const onGrid = (id: string) =>
  data.loads.includes(id) ||
  ["electronics_workshop", "pharmaceutical_plant"].includes(id);
const live = (b: Building) => b.hp > 4000;
export function link(s: Camp, b: Building) {
  return s.sites.find(
    (x) =>
      x.id === "network_exchange" &&
      live(x) &&
      route(s, b, x, "data_network_segment") < Infinity,
  );
}
export function online(s: Camp, b: Building) {
  return (b.servedUntil ?? 0) > s.minute && live(b) && !!link(s, b);
}
export function digitalJob(
  s: Camp,
  f: Frame,
  j: Project,
  i: number,
  finish = false,
) {
  check(s.digital, "Enter the Digital Era first");
  if (j.kind === "facilities") {
    if (j.id === "rooftop_food_plot")
      check(
        s.sites.some(
          (x) =>
            [
              "high_rise_residential",
              "mixed_use_complex",
              "apartment_building",
            ].includes(x.id) &&
            live(x) &&
            distance(x.i, i) <= 8,
        ),
        "Site the garden near an apartment or high-rise",
      );
    return false;
  }
  const b = s.sites.find(
    (x) =>
      x.id === j.station &&
      live(x) &&
      distance(x.i, f.at) <= 3 &&
      (j.kind !== "operations" || x.i === i),
  );
  check(b, "Approach the working " + j.station);
  for (const id of j.tools) if (motors.includes(id)) vehicle(s, id, b);
  if (j.id.startsWith("local_")) {
    const key = j.id + ":" + b.i;
    check((s.used[key] ?? 0) < 6, "Surveyed supply exhausted");
    if (finish) s.used[key] = (s.used[key] ?? 0) + 1;
  }
  if (j.id === "modern_reclaimed_water_cycle") {
    const collector =
      s.sites.some(
        (x) =>
          x.id === "sanitation_works" &&
          live(x) &&
          distance(f.at, x.i) <= 3 &&
          route(s, x, b, "sewer_network") < Infinity,
      ) && (b.waste ?? 0) >= 10
        ? b
        : undefined;
    check(collector, "Collect ten wastewater units at linked sanitation works");
    if (finish) collector.waste! -= 10;
  }
  if (j.id === "automated_plot_irrigation") {
    const plots = s.sites
      .filter(
        (x) =>
          live(x) &&
          x.planted !== undefined &&
          x.tended === Math.floor((s.minute - x.planted) / 1440) &&
          x.tended <
            data.profiles[
              (x.crop ?? "trial_crop") as keyof typeof data.profiles
            ].reference_days &&
          !s.town.people.some((p) => p.order?.source === x.i) &&
          route(s, b, x, "industrial_water_main") < Infinity,
      )
      .slice(0, 4);
    check(plots.length, "Connect an untended crop via water main");
    if (finish) for (const x of plots) x.tended!++;
  }
  if (onGrid(b.id)) draw(s, b, Math.ceil(j.minutes / 120), finish, true);
  if (finish && j.kind !== "technologies") b.operated = true;
  const output = digitalFleet.find((k) => j.output[k]);
  const donor = [
    "commercial_freight_vehicle",
    "agricultural_harvester",
    "rail_freight_wagon",
  ].find((k) => j.cost[k]);
  let uid: number | undefined,
    hp = 10000;
  if (donor) {
    const v = vehicle(s, donor, b);
    if (finish) {
      uid = v.uid;
      hp = v.hp;
      s.fleet.splice(s.fleet.indexOf(v), 1);
    }
  }
  if (!output) return false;
  if (output.endsWith("aircraft"))
    check(
      s.sites.some(
        (x) =>
          x.id === "modern_airport_terminal" &&
          live(x) &&
          distance(x.i, b.i) <= 8,
      ),
      "Build an airport terminal within eight tiles",
    );
  if (finish) s.fleet.push({ id: output, uid: uid ?? ++s.serial, hp, at: b.i });
  return true;
}
export const controls: Record<string, string> = {
  solar_generation_station: "Collect solar power",
  wind_generation_station: "Collect wind power",
  stationary_storage_station: "Store 6 units",
  computing_laboratory: "Connect desktop lab",
  communications_tower: "Start 2G service",
  modern_fulfillment_warehouse: "Scan stock",
  cold_distribution_center: "Cool stock",
  utility_monitoring_station: "Read grid meters",
  environmental_monitoring_center: "Run forecast",
  modern_grid_hub: "Inspect grid",
  digital_administration_office: "Transfer 5 coins",
  automated_factory: "Run robotic workcell",
  modern_animal_care_center: "Check herd",
};
export function operateDigital(s: Camp, b: Building | undefined, a: Action) {
  check(
    s.digital && b && live(b) && Object.hasOwn(controls, b.id),
    "Select a working Digital facility",
  );
  const now = s.minute;
  if (generators.includes(b.id)) {
    check((b.ready ?? 0) <= now, "Wait six hours between collections");
    const solar = b.id === "solar_generation_station";
    check(
      !solar || (now % 1440 >= 360 && now % 1440 < 1080),
      "Collect solar power during daylight",
    );
    const amount = solar
      ? weather(s) === "Rain"
        ? 6
        : 16
      : 8 + ((s.seed + Math.floor(now / 360)) % 5) * 2;
    b.charge = Math.min(
      24,
      ((b.untilPower ?? 0) > now ? (b.charge ?? 0) : 0) + amount,
    );
    b.untilPower = now + 1440;
    b.ready = now + 360;
  } else {
    check(!s.work, "Finish the current project first");
    if (b.id === "stationary_storage_station") {
      const left = (b.untilPower ?? 0) > now ? (b.charge ?? 0) : 0;
      check(left <= 18, "Storage full");
      draw(s, b, 8, true, true);
      b.charge = left + 6;
      b.untilPower = now + 10080;
    } else if (b.id === "automated_factory") {
      const j = definition("r_automated_precision_assembly");
      check(s.known.includes("O-F2"), "Research industrial robotics");
      const stock = s.town.stock[b.i] ?? [];
      for (const [id, n] of Object.entries(j.cost)) {
        let due = n;
        for (const l of stock)
          if (l.id === id && l.until > now) {
            const used = Math.min(due, l.n);
            l.n -= used;
            due -= used;
          }
        check(!due, "Deposit " + items[id]!.name + " in the factory");
      }
      s.town.stock[b.i] = stock.filter((l) => l.n);
      const gauge = take(s, { calibration_instrument: 1 })[0]!;
      check(gauge.hp > 4000, "Need a working calibration instrument");
      gauge.hp = Math.max(
        0,
        gauge.hp -
          Math.ceil((items.calibration_instrument!.wear * j.minutes) / 60),
      );
      s.bag.push(gauge);
      draw(s, b, Math.ceil(j.minutes / 120), true, true);
      time(s, j.minutes);
      check(
        live(b) &&
          put(s, b, [
            {
              id: "precision_assembly",
              n: j.output.precision_assembly!,
              uid: ++s.serial,
              until: Number.MAX_SAFE_INTEGER,
              q: 3,
              hp: 10000,
            },
          ]),
        "Repair factory or clear output space",
      );
      b.operated = true;
      return;
    } else {
      const network = [
        "computing_laboratory",
        "communications_tower",
        "digital_administration_office",
        "utility_monitoring_station",
        "modern_fulfillment_warehouse",
      ];
      if (network.includes(b.id)) {
        const hub = link(s, b);
        check(hub, "Link a network exchange by data cable");
        draw(s, hub, 1, true, true);
        if (b.id === "digital_administration_office") {
          check(
            s.sites.some(
              (x) =>
                x.id === "computing_laboratory" &&
                online(s, x) &&
                link(s, x) === hub,
            ),
            "Connect a lab to this exchange first",
          );
          take(s, { currency_token: 5, digital_account_record: 1 });
          s.civic.budget += 5;
        }
      }
      if (b.id === "modern_animal_care_center") {
        const pen = s.sites.find(
          (x) => x.herd?.animals.length && live(x) && distance(x.i, b.i) <= 8,
        );
        check(pen, "Need a nearby occupied pen");
        take(s, { herd_welfare_record: 1 });
        for (const animal of pen.herd!.animals)
          animal.health = Math.min(100, animal.health + 5);
      }
      draw(s, b, 3, true, true);
      b.servedUntil = now + 720;
      if (b.id === "cold_distribution_center") b.chilled = b.servedUntil;
    }
  }
  time(s, 15);
  b.operated = true;
}
