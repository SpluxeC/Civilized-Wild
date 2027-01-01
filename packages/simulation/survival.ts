import {
  type Study,
  parents,
  verifyRenaissance,
  recordProduction,
  researchTick,
  industrialProjects,
  industrialEvidence,
  industrialGate,
  delegate,
  recall,
} from "./renaissance.ts";
import {
  verifyMedieval,
  pump,
  finishMedieval,
  renaissanceGate,
  renaissanceProjects,
  renaissanceEvidence,
  plantTrees,
  reservoir,
} from "./medieval.ts";
import {
  civic,
  administration,
  closeSeason,
  medievalProjects,
  medievalGate,
  medievalEvidence,
  serve,
  production,
  reserve,
  returnFreight,
} from "./iron.ts";
import {
  exchange,
  trade,
  cart,
  mint,
  collect,
  marketOpen,
  dispatch,
  routes,
  ironProjects,
  ironGate,
  ironEvidence,
} from "./bronze.ts";
import {
  bronzeProjects,
  bronzeEvidence,
  bronzeGate,
  care,
  livestockDay,
  operation,
  plots,
  type Herd,
} from "./neolithic.ts";
import { founding, path, manage, tick, survey, type Town } from "./town.ts";
import data from "../../.generated/survival.json" with { type: "json" };
import { tile, x, z, type Cell, type Frame, blocked } from "./world.ts";
type Counts = Record<string, number>;
type Item = {
  name: string;
  ml: number;
  grams: number;
  stack: number;
  life: number;
  wear: number;
  food: number;
  slot: string | null;
};
export const items = data.items as Record<string, Item>;
export type Project = {
  observation: boolean;
  era: string;
  id: string;
  name: string;
  kind: string;
  option: number;
  cost: Counts;
  tools: string[];
  station: string;
  buildings: string[];
  requires: string[];
  minutes: number;
  output: Counts;
  size: number[];
  salvage: number;
};
export const jobs = data.jobs as unknown as Project[],
  gate = data.gate;
export const definition = (id: string, option = 1) =>
  jobs.find((j) => j.id === id && j.option === option)!;
export type Lot = {
  id: string;
  n: number;
  until: number;
  q: number;
  hp: number;
  uid: number;
  road?: number;
};
export type Building = {
  waste?: number;
  charge?: number;
  untilPower?: number;
  lit?: number;
  chilled?: number;
  servedUntil?: number;
  staff?: number;
  partner?: number;
  id: string;
  option: number;
  i: number;
  tiles: number[];
  turned: boolean;
  hp: number;
  herd?: Herd;
  ready?: number;
  matures?: number;
  vessel?: number;
  sessions?: number;
  upgrade?: string;
  studied?: boolean;
  operated?: boolean;
  harvested?: boolean;
  crop?: string;
  planted?: number;
  tended?: number;
};
type Task = {
  id: string;
  option: number;
  i: number;
  remaining: number;
  held: Lot[];
  freight?: Lot[];
  yard?: number;
  staged?: Lot[];
  turned: boolean;
};
export type Camp = {
  town: Town;
  minute: number;
  seed: number;
  serial: number;
  bag: Lot[];
  bar: string[];
  gear: Counts;
  sites: Building[];
  used: Counts;
  known: string[];
  evidence: string[];
  food: number;
  drink: number;
  energy: number;
  health: number;
  work?: Task;
  industrial: boolean;
  mechanized: boolean;
  digital: boolean;
  pollution: number;
  fleet: {
    id: string;
    at: number;
    uid: number;
    hp: number;
    charged?: boolean;
  }[];
  studies: Study[];
  renaissance: boolean;
  medieval: boolean;
  civic: ReturnType<typeof civic>;
  iron: boolean;
  exchange: ReturnType<typeof exchange>;
  bronze: boolean;
  approved: boolean;
};
export function empty(seed: number): Camp {
  return {
    town: founding(),
    minute: 0,
    seed,
    serial: 0,
    bag: [],
    bar: Array(6).fill(""),
    gear: {},
    sites: [],
    used: {},
    known: [],
    evidence: [],
    food: 50000,
    drink: 50000,
    energy: 48000,
    health: 50000,
    industrial: false,
    mechanized: false,
    digital: false,
    pollution: 0,
    fleet: [],
    studies: [],
    renaissance: false,
    medieval: false,
    civic: civic(),
    iron: false,
    exchange: exchange(),
    bronze: false,
    approved: false,
  };
}
export const distance = (a: number, b: number) =>
  Math.max(Math.abs(x(a) - x(b)), Math.abs(z(a) - z(b)));
export const mass = (s: Camp) =>
  [...s.bag, ...(s.work?.held ?? [])].reduce(
    (g, l) => g + l.n * items[l.id]!.grams,
    0,
  );
export const count = (s: Camp, id: string) =>
  s.bag.reduce((n, l) => n + (l.id === id ? l.n : 0), 0);
function check(ok: unknown, why: string): asserts ok {
  if (!ok) throw Error(why);
}
export function clean(s: Camp) {
  s.exchange.cargo = s.exchange.cargo.filter((l) => l.until > s.minute);
  s.bag = s.bag.filter((l) => l.n && l.until > s.minute);
  for (const [slot, id] of Object.entries(s.gear))
    if (!s.bag.some((l) => l.uid === id && l.hp > 0)) delete s.gear[slot];
}
export function add(
  s: Camp,
  output: Counts,
  q = 3,
  limit = Number.MAX_SAFE_INTEGER,
) {
  for (const [id, n] of Object.entries(output)) {
    const item = items[id]!;
    check(
      item?.stack && n > 0 && Number.isSafeInteger(n),
      "Invalid physical output",
    );
    const until = item.life
      ? Math.min(limit, s.minute + item.life)
      : Number.MAX_SAFE_INTEGER;
    check(until > s.minute, "Ingredients spoiled. Cancel the job.");
    for (let i = 0; i < n; i++) {
      let l = s.bag.find(
        (l) =>
          l.id === id &&
          l.q === q &&
          l.hp === 10000 &&
          l.until === until &&
          l.n < item.stack,
      );
      if (!l) {
        l = { id, n: 0, until, q, hp: 10000, uid: ++s.serial };
        s.bag.push(l);
      }
      l.n++;
    }
    if (!s.bar.includes(id) && s.bar.includes(""))
      s.bar[s.bar.indexOf("")] = id;
  }
  check(
    s.bag.length <= 24 && mass(s) <= 50000,
    "Pack full • 24 slots or 50 kg",
  );
}
export function take(s: Camp, cost: Counts) {
  const held: Lot[] = [];
  for (const [id, n] of Object.entries(cost)) {
    check(count(s, id) >= n, "Need " + n + " " + items[id]!.name);
    let need = n;
    for (const l of s.bag
      .filter((l) => l.id === id)
      .sort((a, b) => a.until - b.until)) {
      const moved = Math.min(l.n, need);
      held.push({ ...l, n: moved });
      l.n -= moved;
      need -= moved;
      if (!need) break;
    }
  }
  clean(s);
  return held;
}
export function weather(s: Camp) {
  return ["Clear", "Rain", "Clear", "Heat", "Cloud", "Clear"][
    (Math.floor(s.minute / 360) + s.seed) % 6
  ]!;
}
function profile(id?: string) {
  return data.profiles[(id ?? "trial_crop") as keyof typeof data.profiles];
}
export function time(s: Camp, minutes: number, sleep = false) {
  for (let m = 0; m < minutes; m++) {
    s.minute++;
    if (s.industrial) {
      if (s.minute % 60 === 0 && s.pollution > 0) {
        if (s.pollution >= 24) s.health = Math.max(0, s.health - 500);
        s.pollution--;
      }
      if (s.minute % 2 === 0)
        for (const b of s.sites)
          if (b.hp > 4000 && (b.chilled ?? 0) >= s.minute)
            for (const l of s.town.stock[b.i] ?? [])
              if (l.until >= s.minute && items[l.id]!.life) l.until++;
    }
    if (s.minute % 1440 === 0) {
      s.civic.day = s.minute / 1440;
      s.civic.visits = {};
      if (s.minute % 43200 === 0) closeSeason(s);
    }
    if (s.minute % 1440 === 0 && s.known.includes("B-V1")) marketOpen(s);
    tick(s);
    if (s.studies.length) researchTick(s);
    const w = weather(s);
    s.food = Math.max(0, s.food - 35);
    s.drink = Math.max(0, s.drink - (w === "Heat" ? 45 : 35));
    s.energy = Math.min(
      48000,
      Math.max(
        0,
        s.energy +
          (sleep
            ? s.mechanized &&
              s.sites.some(
                (b) =>
                  b.hp > 4000 &&
                  (b.upgrade === "efficient_dwelling_upgrade" ||
                    (b.id === "heating_service" &&
                      (b.servedUntil ?? 0) > s.minute)),
              )
              ? 120
              : 100
            : -50),
      ),
    );
    const exposed =
      w === "Rain" &&
      !s.gear.torso &&
      !s.sites.some(
        (b) =>
          [
            "lean_to",
            "permanent_house",
            "multiroom_home",
            "heated_dwelling",
            "large_house",
            "multi_family_dwelling",
            "high_rise_residential",
            "assisted_living_residence",
            "mixed_use_complex",
            "industrial_housing_block",
            "apartment_building",
            "suburban_house",
          ].includes(b.id) && b.hp > 4000,
      );
    s.health = Math.max(
      0,
      Math.min(
        50000,
        s.health +
          (!s.food || !s.drink || !s.energy
            ? -40
            : exposed
              ? -3
              : sleep
                ? 12
                : 1),
      ),
    );
    if (s.minute % 1440 === 0) {
      for (const b of s.sites) {
        b.hp = Math.max(0, b.hp - 100);
        if (b.herd) livestockDay(s, b);
      }
      // A surviving breeding pair can replenish a hunting ground. Empty sites stay empty.
      if (s.minute % 10080 === 0)
        for (const key of Object.keys(s.used)) {
          if (key.endsWith(":hunt_game") && s.used[key] === 1) s.used[key] = 0;
          if (key.endsWith(":catch_fish") && s.used[key]! < 3)
            s.used[key] = Math.max(0, s.used[key]! - 1);
        }
    }
    for (const b of s.sites)
      if (
        b.planted !== undefined &&
        s.minute - b.planted > profile(b.crop).maximum_nominal_days * 1440
      ) {
        delete b.planted;
        delete b.tended;
      }
  }
  clean(s);
}
export function sources(c: Cell) {
  if (c.water) return ["catch_fish", "clay_deposit", "local_glass_feedstock"];
  switch (c.feature) {
    case "stone":
      return [
        "loose_stone",
        ...(c.i % 3
          ? ["local_light_alloy_feedstock"]
          : ["local_industrial_salt"]),
        ...(c.i % 2 ? [] : ["local_coal_extraction"]),
        c.i % 3 ? "local_iron_extraction" : "local_limestone_extraction",
        c.i % 2 ? "local_copper_extraction" : "local_tin_extraction",
      ];
    case "wood":
      return ["loose_plant_wood"];
    case "fiber":
      return [
        "local_elastomer_feedstock",
        "local_fibers",
        "plant_observation",
        "pollinator_observation",
      ];
    case "food":
      return ["forage", "collect_seed", "plant_observation"];
    case "spring":
      return ["freshwater_access"];
    case "cover":
      return ["local_covering", "plant_observation"];
    case "oak":
    case "pine":
      return ["harvest_wood", "hunt_game", "local_tree_seed_collection"];
    default:
      return ["surface_soil_sampling", "soil_excavation"];
  }
}
const batches: Counts = {
  local_light_alloy_feedstock: 5,
  local_industrial_salt: 5,
  local_elastomer_feedstock: 5,
  local_coal_extraction: 5,
  local_iron_extraction: 5,
  local_limestone_extraction: 5,
  local_glass_feedstock: 5,
  local_copper_extraction: 4,
  local_tin_extraction: 4,
  pollinator_observation: 3,
  clay_deposit: 12,
  soil_excavation: 12,
  loose_stone: 6,
  loose_plant_wood: 5,
  local_fibers: 8,
  local_covering: 5,
  forage: 21,
  freshwater_access: 42,
  plant_observation: 4,
  collect_seed: 4,
  local_tree_seed_collection: 3,
  harvest_wood: 1,
  hunt_game: 2,
  catch_fish: 3,
  surface_soil_sampling: 1,
};
export function left(s: Camp, i: number, id: string) {
  return (batches[id] ?? 0) - (s.used[i + ":" + id] ?? 0);
}
// The visible model represents the surface resource. Secondary deposits
// (e.g. ores) retain their own independent counters on the same tile.
const primary: Record<string, string> = {
  food: "forage",
  stone: "loose_stone",
  spring: "freshwater_access",
  oak: "harvest_wood",
  pine: "harvest_wood",
  wood: "loose_plant_wood",
  fiber: "local_fibers",
  cover: "local_covering",
};
export function depleted(s: Camp, c: Cell) {
  const id = primary[c.feature ?? ""];
  return !!id && left(s, c.i, id) <= 0;
}
export function portions(j: Project) {
  return Object.entries(j.output).flatMap(([id, n]) =>
    Array<string>(n).fill(id),
  );
}
export function portionKey(i: number, id: string) {
  return i + ":" + id + ":portion";
}
export function footprint(i: number, j: Project, turned: boolean) {
  const [w, h] = turned ? [...j.size].reverse() : j.size;
  return Array.from({ length: w! * h! }, (_, k) =>
    tile(x(i) + (k % w!), z(i) + Math.floor(k / w!)),
  );
}
export function suitable(
  s: Camp,
  f: Frame,
  i: number,
  j: Project,
  turned: boolean,
) {
  if (parents[j.id])
    return s.sites.some(
      (b) =>
        b.i === i && b.hp > 4000 && !b.upgrade && parents[j.id]!.includes(b.id),
    );
  const h: number[] = [];
  for (const t of footprint(i, j, turned)) {
    const c = f.cells.find((c) => c.i === t && c.visible);
    if (
      s.town.people.some(
        (p) =>
          p.at === t || p.order?.via.includes(t) || p.order?.back.includes(t),
      ) ||
      !c ||
      (["bridge", "stone_arch_bridge", "motor_road_bridge"].includes(j.id)
        ? !c.water
        : blocked(c)) ||
      (c.feature && c.feature !== "grass") ||
      s.sites.some((b) => b.tiles.includes(t))
    )
      return false;
    h.push(...c.heights);
  }
  return (
    ["bridge", "stone_arch_bridge", "motor_road_bridge"].includes(j.id) ||
    Math.max(...h) - Math.min(...h) <= 50
  );
}
export function evidence(s: Camp) {
  const built = (id: string) => s.sites.some((b) => b.id === id && b.hp > 4000);
  return [
    built("lean_to") && s.evidence.includes("sheltered"),
    count(s, "water") >= 2 &&
      s.bag.reduce((n, l) => n + items[l.id]!.food * l.n, 0) >= 50000,
    built("covered_stockpile") &&
      s.sites.some(
        (b) =>
          b.id === "covered_stockpile" &&
          b.hp > 4000 &&
          s.town.stock[b.i]?.length,
      ),
    s.town.arrivals > 0,
    s.evidence.includes("route") &&
      Object.keys(s.town.resources).some(
        (i) =>
          s.used[i + ":forage"] &&
          Object.keys(s.town.resources).some(
            (j) => s.used[j + ":freshwater_access"] && path(s, +i, +j),
          ),
      ),
  ];
}
export function projects(s: Camp) {
  const ids = new Set<string>();
  function visit(id: string) {
    if (ids.has(id)) return;
    ids.add(id);
    definition(id).requires.forEach(visit);
  }
  gate.direct_technology_ids.forEach(visit);
  return [...ids].filter((id) => !s.known.includes(id));
}
function tool(s: Camp, id: string) {
  const replacement = (
    {
      stone_axe: "polished_axe",
      primitive_hoe: "polished_hoe",
      digging_stick: "polished_pick",
    } as Record<string, string>
  )[id];
  const slot = items[id]!.slot;
  const l = s.bag.find(
    (l) =>
      (l.id === id ||
        l.id === replacement ||
        (l.id === "steel_pick" &&
          [
            "iron_pick",
            "polished_pick",
            "digging_stick",
            "bronze_pick",
          ].includes(id)) ||
        (l.id === "steel_axe" &&
          ["iron_axe", "polished_axe", "stone_axe", "bronze_axe"].includes(
            id,
          )) ||
        (["iron_pick", "reinforced_iron_pick"].includes(l.id) &&
          [
            "digging_stick",
            "polished_pick",
            "bronze_pick",
            "iron_pick",
          ].includes(id)) ||
        (l.id === "iron_axe" &&
          ["stone_axe", "polished_axe", "bronze_axe"].includes(id)) ||
        (l.id === "iron_hoe" &&
          [
            "primitive_hoe",
            "polished_hoe",
            "bronze_hoe",
            "cultivation_tool",
          ].includes(id)) ||
        (l.id === "bronze_pick" &&
          ["polished_pick", "digging_stick"].includes(id)) ||
        (l.id === "bronze_axe" && ["stone_axe", "polished_axe"].includes(id)) ||
        (l.id === "bronze_hoe" &&
          ["primitive_hoe", "polished_hoe", "cultivation_tool"].includes(
            id,
          ))) &&
      l.hp > 4000 &&
      (!slot || s.gear[slot] === l.uid),
  );
  check(l, "Equip usable " + items[id]!.name);
  return l;
}
import {
  operate,
  industrialJob,
  staged,
  mechanizedProjects,
  mechanizedGate,
  mechanizedEvidence,
} from "./industrial.ts";
import {
  digitalGate,
  digitalProjects,
  digitalEvidence,
  stage,
  returnStage,
  mounted,
  motorJob,
  drive,
  harvestMotor,
} from "./mechanized.ts";
import { digitalJob, operateDigital } from "./digital.ts";
function verify(s: Camp, f: Frame, j: Project, i: number, turned: boolean) {
  check(j.era === "Prehistoric" || s.approved, "Enter the Neolithic first");
  check(j.era !== "Bronze" || s.bronze, "Enter the Bronze Age first");
  if (j.era === "Digital") digitalJob(s, f, j, i);
  if (j.era === "Mechanized") motorJob(s, f, j, i);
  if (j.era === "Industrial") industrialJob(s, f, j);
  if (j.era === "Medieval") verifyMedieval(s, f, j, i);
  if (j.era === "Renaissance") verifyRenaissance(s, f, j);
  check(
    !s.studies.some((t) => t.id === j.id),
    "Already assigned to a researcher",
  );
  check(j.era !== "Iron" || s.iron, "Enter the Iron Age first");
  check(!s.known.includes(j.id), "Already researched");
  for (const id of j.requires)
    check(s.known.includes(id), "Research " + id + " first");
  if (j.id === "P-K1")
    check(s.evidence.includes("observed"), "Observe a nearby resource first");
  if (j.id === "P-A3")
    check(s.evidence.includes("tracks"), "Observe wildlife tracks at a tree");
  for (const t of j.tools) if (!staged(t) && !mounted(t)) tool(s, t);
  for (const id of [j.station, ...j.buildings])
    if (!["hand", "field_or_hand", "field_site"].includes(id))
      check(
        s.sites.some(
          (b) =>
            (b.id === id || b.upgrade === id) &&
            b.hp > 4000 &&
            distance(b.i, f.at) <= 3,
        ),
        "Need nearby " + id,
      );
  if (j.kind === "operations" || j.kind === "facilities")
    check(distance(f.at, i) <= 3, "Move within three tiles");
  if (j.kind === "facilities")
    check(suitable(s, f, i, j, turned), "Choose clear, level ground");
  if (j.kind === "operations") {
    const c = f.cells.find((c) => c.i === i && c.visible);
    check(c, "Site outside sight");
    if (j.buildings.length) {
      const b = s.sites.find(
        (b) => b.i === i && j.buildings.includes(b.id) && b.hp > 4000,
      );
      check(b && b.planted === undefined, "Select a vacant working plot");
      if (routes[j.id]) dispatch(s, j.id, b, false);
      if (j.id.startsWith("barn_"))
        check(
          s.sites.some(
            (p) =>
              p.id === "animal_pen" &&
              p.hp > 4000 &&
              distance(b.i, p.i) <= 4 &&
              p.herd &&
              p.herd.fedUntil >= s.minute &&
              p.herd.animals.some((a) => a.age >= 40 && a.health >= 60),
          ),
          "Feed an adult grazer near the barn",
        );
      if (["barn_eggs", "barn_milk", "apiary_products"].includes(j.id))
        check(
          (s.used[b.i + ":" + j.id] ?? 0) <= s.minute,
          "Allow a day for replenishment",
        );
      operation(s, f, b, j, false);
    } else
      check(
        !s.town.people.some((p) => p.order?.source === i) &&
          sources(c).includes(j.id) &&
          left(s, i, j.id) > 0,
        "Source unavailable or depleted",
      );
  }
}
export type Action = {
  type: string;
  id?: string;
  option?: number;
  i?: number;
  turned?: boolean;
  role?: string;
  person?: number;
  slot?: number;
};
export function act(previous: Camp, f: Frame, a: Action): Camp {
  if (a.type === "gatherUnit") {
    const c = f.cells.find((c) => c.i === a.i && c.visible);
    check(c && a.id && sources(c).includes(a.id), "Choose a resource");
    const begun = act(previous, f, { ...a, type: "begin" });
    return perform(begun, f, { type: "finish" }, true);
  }
  return perform(previous, f, a, false);
}
function perform(previous: Camp, f: Frame, a: Action, single: boolean): Camp {
  check(typeof a.id === "undefined" || typeof a.id === "string", "Invalid ID");
  if (["drop", "use", "pin"].includes(a.type))
    check(a.id && Object.hasOwn(items, a.id), "Unknown item");
  const s = structuredClone(previous),
    i = a.i ?? f.at,
    id = a.id ?? "",
    turned = !!a.turned;
  survey(s, f);
  const site = s.sites.find(
    (b) => b.tiles.includes(i) && distance(f.at, i) <= 3,
  );
  function record(key: string) {
    if (!s.evidence.includes(key)) s.evidence.push(key);
  }
  switch (a.type) {
    case "plantTrees":
      plantTrees(s, site);
      break;
    case "reservoir":
      reservoir(s, site);
      break;
    case "delegate":
      delegate(s, site, a);
      break;
    case "recall":
      recall(s, f.at, id);
      break;
    case "overhaul":
    case "fire":
    case "utility":
    case "train":
      operate(s, site, a);
      break;
    case "operateDigital":
      operateDigital(s, site, a);
      break;
    case "chargeVehicle":
    case "drive":
    case "maintain":
    case "runUtility":
      drive(s, site, a);
      break;
    case "digital":
      check(
        s.mechanized &&
          !s.digital &&
          !s.work &&
          !digitalProjects(s).length &&
          digitalEvidence(s).filter(Boolean).length >=
            digitalGate.milestones_required,
        "Complete Mechanized studies and three milestones",
      );
      s.digital = true;
      break;
    case "mechanized":
      check(
        s.industrial &&
          !s.mechanized &&
          !s.work &&
          !mechanizedProjects(s).length &&
          mechanizedEvidence(s).filter(Boolean).length >=
            mechanizedGate.milestones_required,
        "Complete the Industrial studies and three milestones",
      );
      s.mechanized = true;
      break;
    case "industrial":
      check(
        s.renaissance &&
          !s.industrial &&
          !s.work &&
          !industrialProjects(s).length &&
          industrialEvidence(s).filter(Boolean).length >=
            industrialGate.milestones_required,
        "Complete Industrial research and three milestones",
      );
      s.industrial = true;
      break;
    case "renaissance":
      check(
        s.medieval &&
          !s.renaissance &&
          !s.work &&
          !renaissanceProjects(s).length &&
          renaissanceEvidence(s).filter(Boolean).length >=
            renaissanceGate.milestones_required,
        "Complete Renaissance research and three milestones",
      );
      s.renaissance = true;
      break;
    case "medieval":
      check(
        s.iron &&
          !s.medieval &&
          !s.work &&
          !medievalProjects(s).length &&
          medievalEvidence(s).filter(Boolean).length >=
            medievalGate.milestones_required,
        "Complete Medieval research and three milestones",
      );
      s.medieval = true;
      break;
    case "charter":
    case "settle":
    case "rate":
      administration(s, site, a.type, id);
      break;
    case "fund":
      check(
        s.iron &&
          !s.work &&
          s.known.includes("B-V1") &&
          site &&
          ["treasury", "treasury_office"].includes(site.id) &&
          site.hp > 4000,
        "Stand near an active treasury",
      );
      take(s, { currency_token: 5 });
      s.civic.budget += 5;
      break;
    case "service":
      serve(s, site, a.person, a.role);
      break;
    case "register":
      check(
        s.iron &&
          !s.work &&
          s.known.includes("I-V1") &&
          site?.id === "register_office" &&
          site.hp > 4000 &&
          !s.evidence.includes("registered"),
        "Open a new register at a working register office",
      );
      take(s, { household_register: 1 });
      time(s, 60);
      record("registered");
      break;
    case "buy":
    case "sell":
      trade(s, f.at, id, a.type === "buy");
      break;
    case "load":
    case "unload":
    case "hitch":
      cart(s, a.type, id, f.at);
      break;
    case "collect":
      collect(s, site);
      break;
    case "iron":
      check(
        s.bronze &&
          !s.iron &&
          !s.work &&
          !ironProjects(s).length &&
          ironEvidence(s).filter(Boolean).length >=
            ironGate.milestones_required,
        "Complete Iron research and three milestones",
      );
      s.iron = true;
      break;
    case "observe": {
      const c = f.cells.find((c) => c.i === i && c.visible);
      check(c && distance(i, f.at) <= 3, "Move closer");
      check(c.feature || c.water, "Select a resource to observe");
      record("observed");
      if (c.feature === "pine" || c.feature === "oak") record("tracks");
      time(s, 5);
      break;
    }
    case "capture":
    case "feed":
      care(s, f, site, a.type === "capture");
      break;
    case "sleep":
      for (const b of s.sites)
        if (
          ["permanent_house", "multiroom_home"].includes(b.id) &&
          b.hp > 4000 &&
          distance(b.i, f.at) <= 3
        )
          b.operated = true;
      if (
        s.sites.some(
          (b) => b.id === "lean_to" && distance(f.at, b.i) <= 3 && b.hp > 4000,
        )
      )
        record("sheltered");
      time(s, 480, true);
      break;
    case "wait":
      time(s, 60);
      break;
    case "use": {
      const item = items[id];
      check(item && count(s, id) > 0, "No stock");
      if (id === "water" || item.food) {
        take(s, { [id]: 1 });
        if (id === "water") s.drink = Math.min(50000, s.drink + 25000);
        else s.food = Math.min(50000, s.food + item.food);
      } else {
        const slot =
          item.slot ??
          (["forager_pouch", "carrying_pouch", "back_basket"].includes(id)
            ? "accessory"
            : "");
        check(slot, "Crafting material");
        const l = s.bag.find((l) => l.id === id && l.hp > 4000);
        check(l, "No usable equipment");
        if (s.gear[slot] === l.uid) delete s.gear[slot];
        else s.gear[slot] = l.uid;
      }
      break;
    }
    case "pin":
      check(
        Number.isInteger(a.slot) &&
          a.slot! >= 0 &&
          a.slot! < 6 &&
          count(s, id) > 0,
        "Choose a slot",
      );
      s.bar[a.slot!] = id;
      break;
    case "drop":
      take(s, { [id]: 1 });
      break;
    case "begin": {
      check(!s.work, "Finish or cancel your current project");
      const j = definition(id, a.option);
      check(j, "Unknown project");
      verify(s, f, j, i, turned);
      s.work = {
        id,
        option: j.option,
        i,
        turned,
        ...(j.era === "Digital" || j.era === "Mechanized"
          ? stage(s, j, j.kind === "facilities" ? i : f.at)
          : reserve(
              s,
              j.cost.merchant_ship
                ? Object.fromEntries(
                    Object.entries(j.cost).filter(
                      ([k]) => k !== "merchant_ship",
                    ),
                  )
                : j.cost,
              j.era === "Industrial" ||
                j.kind === "facilities" ||
                j.id === "r_merchant_ship" ||
                j.id === "r_commercial_cargo_vessel",
            )),
        remaining: plots.includes(id)
          ? profile(id).plant_active_minutes
          : j.minutes,
      };
      break;
    }
    case "cancel": {
      check(s.work, "No work");
      const held = s.work.held;
      returnStage(s);
      returnFreight(s, s.work.freight ?? []);
      delete s.work;
      for (const l of held)
        if (l.until > s.minute) {
          const original = s.bag.find((o) => o.uid === l.uid);
          if (original) original.n += l.n;
          else s.bag.push(l);
        }
      check(s.bag.length <= 24, "Make room to return the reserved items");
      break;
    }
    case "work":
    case "finish": {
      const w = s.work;
      check(w, "No project");
      const j = definition(w.id, w.option);
      verify(s, f, j, w.i, w.turned);
      // Existing saves count whole batches. Keep the offset in the same
      // ledger so stopping or reloading never duplicates a partial harvest.
      const source = j.kind === "operations" && !j.buildings.length;
      const key = portionKey(w.i, j.id);
      const units = source ? portions(j) : [];
      const offset = source ? (s.used[key] ?? 0) : 0;
      if (single) check(source && offset < units.length, "Invalid harvest");
      const last = !single || offset + 1 === units.length;
      const duration = single
        ? Math.ceil((j.minutes * (offset + 1)) / units.length) -
          Math.ceil((j.minutes * offset) / units.length)
        : a.type === "work"
          ? Math.min(w.remaining, 15)
          : w.remaining;
      check(s.energy > 0 && s.health > 0, "Eat, drink and rest first");
      time(s, duration);
      w.remaining -= duration;
      if (!single && w.remaining) break;
      check(
        [...w.held, ...(w.staged ?? []), ...(w.freight ?? [])].every(
          (l) => l.until > s.minute,
        ),
        "Spoiled inputs • cancel project",
      );
      for (const t of j.tools)
        if (!staged(t) && !mounted(t)) {
          const wear = Math.ceil((items[t]!.wear * j.minutes) / 60);
          const paid = offset ? Math.ceil((wear * offset) / units.length) : 0;
          tool(s, t).hp -=
            (last ? wear : Math.ceil((wear * (offset + 1)) / units.length)) -
            paid;
        }
      if (j.kind === "operations" && j.buildings.length)
        operation(
          s,
          f,
          s.sites.find((b) => b.i === w.i)!,
          j,
          true,
        );
      if (
        j.kind === "recipes" &&
        ["workshop_shelter", "village_workshop"].includes(j.station)
      )
        s.sites.find(
          (b) => b.id === j.station && b.hp > 4000 && distance(f.at, b.i) <= 3,
        )!.operated = true;
      if (j.era === "Medieval") finishMedieval(s, f, j, w.i);
      if (j.era === "Iron" && j.kind === "recipes")
        production(
          s,
          j.id,
          s.sites.find(
            (b) =>
              b.id === j.station && b.hp > 4000 && distance(b.i, f.at) <= 3,
          ),
        );
      if (j.era === "Renaissance") recordProduction(s, f, j, w.i);
      delete s.work;
      if (["loose_stone", "r_stone_blank", "camp_work_area"].includes(j.id))
        record(j.id);
      if (j.era === "Digital" && digitalJob(s, f, j, w.i, true)) break;
      if (j.era === "Mechanized" && motorJob(s, f, j, w.i, true)) break;
      if (j.era === "Industrial" && industrialJob(s, f, j, true)) break;
      if (parents[j.id]) {
        s.sites.find((b) => b.i === w.i)!.upgrade = j.id;
        break;
      }
      if (["r_merchant_ship", "r_commercial_cargo_vessel"].includes(j.id))
        break;
      if (j.id === "r_mint_currency_token") mint(s, f.at);
      else if (routes[j.id])
        dispatch(
          s,
          j.id,
          s.sites.find((b) => b.i === w.i)!,
          true,
        );
      else if (j.kind === "technologies") {
        s.known.push(j.id);
        if (j.id === "B-V1") marketOpen(s);
      } else if (j.kind === "facilities")
        s.sites.push({
          id: j.id,
          option: j.option,
          i: w.i,
          turned: w.turned,
          tiles: footprint(w.i, j, w.turned),
          hp: 10000,
        });
      else if (plots.includes(j.id)) {
        const b = s.sites.find((b) => b.i === w.i)!;
        b.harvested = false;
        b.crop = j.id;
        b.planted = s.minute;
        b.tended = 0;
      } else {
        let output = j.output;
        if (source) {
          if (last) {
            const batch = w.i + ":" + j.id;
            s.used[batch] = (s.used[batch] ?? 0) + 1;
            delete s.used[key];
          } else s.used[key] = offset + 1;
          if (single || offset) {
            output = {};
            for (const id of units.slice(
              offset,
              single ? offset + 1 : undefined,
            ))
              output[id] = (output[id] ?? 0) + 1;
          }
          if (j.id === "forage" || j.id === "freshwater_access") record(j.id);
        }
        if (j.id === "r_bronze_ingot")
          s.sites.find(
            (b) =>
              b.id === "bronze_furnace" &&
              b.hp > 4000 &&
              distance(f.at, b.i) <= 3,
          )!.operated = true;
        if (["barn_eggs", "barn_milk", "apiary_products"].includes(j.id))
          s.used[w.i + ":" + j.id] = s.minute + 1440;
        const q = w.held.length
          ? Math.min(...w.held.map((l) => l.q))
          : 1 + ((w.i + s.seed) % 5);
        let limit =
          j.era !== "Prehistoric"
            ? Number.MAX_SAFE_INTEGER
            : Math.min(Number.MAX_SAFE_INTEGER, ...w.held.map((l) => l.until));
        // Consecutive portions of a perishable batch share its oldest
        // freshness date, so they can stack without extending shelf life.
        if (single && offset && units[offset] === units[offset - 1]) {
          const product = units[offset]!;
          const life = items[product]!.life;
          if (life) {
            const first =
              s.minute -
              Math.ceil((j.minutes * (offset + 1)) / units.length) +
              Math.ceil(j.minutes / units.length);
            limit = Math.min(limit, first + life);
          }
        }
        add(s, output, q, limit);
      }
      break;
    }
    case "repair":
    case "salvage": {
      check(site && !s.work, "Select a nearby building while idle");
      const j = definition(site.id, site.option);
      if (a.type === "repair") {
        check(site.hp < 10000, "Already sound");
        const material = Object.keys(j.cost)[0] ?? "branch";
        take(s, { [material]: 1 });
        time(s, 30);
        site.hp = Math.min(10000, site.hp + 2500);
      } else {
        check(
          !(
            ["bridge", "stone_arch_bridge", "motor_road_bridge"].includes(
              site.id,
            ) && site.tiles.includes(f.at)
          ) &&
            !s.studies.some((t) => t.site === site.i) &&
            !s.fleet.some((v) => v.at === site.i) &&
            !site.vessel &&
            s.exchange.shipment?.stop !== site.i &&
            !site.herd?.animals.length &&
            !s.town.stock[site.i]?.length &&
            !s.town.people.some(
              (p) =>
                p.home === site.i ||
                p.order?.source === site.i ||
                p.order?.dest === site.i,
            ) &&
            s.town.offer?.home !== site.i,
          "Occupied or reserved site",
        );
        let budget = Math.floor((j.salvage * site.hp) / 10000);
        for (const [key, n] of Object.entries(j.cost)) {
          const recovered = Math.min(n, Math.floor(budget / items[key]!.grams));
          if (recovered) {
            add(s, { [key]: recovered }, 1);
            budget -= recovered * items[key]!.grams;
          }
        }
        s.sites.splice(s.sites.indexOf(site), 1);
        time(s, 15);
      }
      break;
    }
    case "tend":
    case "harvest": {
      check(
        site && site.planted !== undefined && site.hp > 4000,
        "No active crop",
      );
      check(
        !s.town.people.some((p) => p.order?.source === site.i),
        "Plot reserved by resident",
      );
      if (a.type === "tend") {
        const day = Math.floor((s.minute - site.planted) / 1440);
        check(
          site.tended === day && day < profile(site.crop).reference_days,
          "Tend once per growing day",
        );
        if (weather(s) !== "Rain" && !pump(s, f, site))
          take(
            s,
            s.digital && count(s, "reclaimed_water_lot")
              ? { reclaimed_water_lot: 1 }
              : { water: 1 },
          );
        const channel = s.sites.some(
          (b) =>
            b.id === "field_channel" &&
            b.hp > 4000 &&
            distance(b.i, site.i) <= 2,
        );
        time(
          s,
          Math.ceil(
            profile(site.crop).tend_active_minutes_per_cohort_day *
              (channel ? 0.5 : 1),
          ),
        );
        site.tended = day + 1;
      } else {
        check(
          site.tended === profile(site.crop).reference_days &&
            s.minute - site.planted >= profile(site.crop).reference_days * 1440,
          "Tend the crop each day until mature",
        );
        for (const id of definition(site.crop ?? "trial_crop").tools)
          if (!mounted(id)) tool(s, id);
        harvestMotor(s, site, definition(site.crop ?? "trial_crop"));
        time(s, profile(site.crop).harvest_active_minutes);
        check(site.planted !== undefined, "Crop expired");
        add(s, profile(site.crop).outputs);
        site.harvested = true;
        delete site.planted;
        delete site.tended;
      }
      break;
    }
    case "bronze":
      check(
        s.approved &&
          !s.bronze &&
          !s.work &&
          !bronzeProjects(s).length &&
          bronzeEvidence(s).filter(Boolean).length >=
            bronzeGate.milestones_required,
        "Complete Bronze research and three milestones",
      );
      s.bronze = true;
      break;
    case "advance":
      check(
        !s.approved &&
          !s.work &&
          !projects(s).length &&
          evidence(s).filter(Boolean).length >= gate.milestones_required,
        "Complete required projects and three milestones",
      );
      s.approved = true;
      break;
    default:
      manage(s, f, a);
  }

  return s;
}
