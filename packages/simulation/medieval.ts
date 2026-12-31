import data from "../../.generated/survival.json" with { type: "json" };
import {
  definition,
  left,
  distance,
  items,
  take,
  time,
  type Camp,
  type Project,
  type Building,
} from "./survival.ts";
import { path, day } from "./town.ts";
import type { Frame } from "./world.ts";

export const renaissanceGate = data.renaissance;
export function renaissanceProjects(s: Camp) {
  const ids = new Set<string>();
  function visit(id: string) {
    if (ids.has(id)) return;
    ids.add(id);
    definition(id).requires.forEach(visit);
  }
  renaissanceGate.direct_technology_ids.forEach(visit);
  return [...ids].filter((id) => !s.known.includes(id));
}
export function renaissanceEvidence(s: Camp) {
  const live = s.sites.filter((b) => b.hp > 4000);
  const active = (...ids: string[]) =>
    live.filter((b) => ids.includes(b.id) && b.operated);
  const workers = (b: Building) =>
    s.town.people.some(
      (p) => !p.retired && p.skills[b.id] && path(s, p.at, b.i) !== null,
    );
  const stores = live.filter((b) =>
    [
      "large_warehouse",
      "warehouse",
      "communal_store",
      "cellar",
      "granary",
      "food_store",
    ].includes(b.id),
  );
  return [
    active("steelworking_furnace").some((b) =>
      active(
        "specialized_craft_workshop",
        "guild_workshop",
        "iron_workshop",
      ).some((v) => distance(b.i, v.i) <= 10 && path(s, b.i, v.i) !== null),
    ),
    active("community_clinic").some(
      (b) =>
        workers(b) &&
        active("well", "urban_reservoir").some(
          (v) =>
            (v.id === "well" || (v.ready ?? 0) > s.minute) &&
            path(s, b.i, v.i) !== null,
        ),
    ),
    active("learning_hall", "guild_hall").some(workers),
    live.some(
      (b) =>
        ["municipal_firebreak", "watchtower"].includes(b.id) &&
        stores.some((v) => {
          if (!path(s, b.i, v.i)) return false;
          const stock = (s.town.stock[v.i] ?? []).filter(
            (l) => l.until > s.minute + 1440,
          );
          const people = 1 + s.town.people.length;
          return (
            stock.reduce((n, l) => n + (l.id === "water" ? l.n : 0), 0) >=
              people * 2 &&
            stock.reduce((n, l) => n + items[l.id]!.food * l.n, 0) >=
              50000 * people
          );
        }),
    ),
    active("administration_hall", "civic_hall").some(
      (b) => workers(b) && (b.sessions ?? 0) >= 2,
    ),
  ];
}
function check(ok: unknown, msg: string): asserts ok {
  if (!ok) throw Error(msg);
}
export function river(f: Frame, b: Building) {
  return f.cells.some(
    (c) => c.visible && c.water && b.tiles.some((i) => distance(i, c.i) <= 2),
  );
}
export function windy(s: Camp) {
  return (s.seed + Math.floor(s.minute / 360)) % 3 !== 0;
}
export function station(s: Camp, f: Frame, id: string) {
  return s.sites.find(
    (b) => b.id === id && b.hp > 4000 && distance(b.i, f.at) <= 3,
  );
}
export function verifyMedieval(s: Camp, f: Frame, j: Project, i: number) {
  check(s.medieval, "Enter the Medieval Age first");
  if (j.observation)
    check(s.evidence.includes("observed"), "Observe a resource first");
  if (j.id === "local_tree_seed_collection")
    check(day(s) % 120 < 90, "Collect tree seeds outside winter");
  if (j.id === "managed_timber_harvest") {
    const b = s.sites.find((b) => b.i === i && b.id === "managed_woodland");
    check(
      b && b.matures !== undefined && b.matures <= s.minute,
      "Plant nursery stock and allow 30 days to mature",
    );
  }
  if (j.kind !== "recipes") return;
  const b = station(s, f, j.station);
  if (["watermill", "windmill"].includes(j.station)) {
    check(
      b && (j.station === "watermill" ? river(f, b) : windy(s)),
      "Need flowing water within two tiles or a windy shift",
    );
    check((b.ready ?? 0) <= s.minute, "Mill is at capacity");
  }
  if (j.id === "r_commercial_cargo_vessel")
    check(
      b && river(f, b) && !b.vessel,
      "Need an empty dockyard within two tiles of water",
    );
}
export function finishMedieval(s: Camp, f: Frame, j: Project, i: number) {
  if (j.id === "managed_timber_harvest")
    delete s.sites.find((b) => b.i === i)!.matures;
  if (j.kind !== "recipes") return;
  const b = station(s, f, j.station);
  if (!b) return;
  if (["watermill", "windmill"].includes(b.id)) {
    b.operated = true;
    const drive = s.sites.find(
      (v) =>
        v.id === "mechanical_fitting_station" &&
        v.hp > 4000 &&
        distance(b.i, v.i) <= 3 &&
        (v.ready ?? 0) <= s.minute,
    );
    if (drive) {
      drive.ready = s.minute + 90;
      drive.operated = true;
    }
    b.ready = s.minute + (drive ? 45 : 90);
  }
  if (
    [
      "r_steel_stock",
      "r_specialist_tool_set",
      "r_guild_workbench",
      "r_transmission_gear_set",
      "r_mechanical_shaft",
    ].includes(j.id)
  )
    b.operated = true;
  if (j.id === "r_commercial_cargo_vessel") b.vessel = ++s.serial;
}
export function plantTrees(s: Camp, b?: Building) {
  check(
    s.medieval &&
      !s.work &&
      b?.id === "managed_woodland" &&
      b.hp > 4000 &&
      b.matures === undefined,
    "Select an empty managed woodland",
  );
  take(s, { tree_nursery_stock: 2, water: 1 });
  time(s, 60);
  b.matures = s.minute + 43200;
}
export function reservoir(s: Camp, b?: Building) {
  check(
    s.medieval &&
      !s.work &&
      b?.id === "urban_reservoir" &&
      b.hp > 4000 &&
      s.sites.some(
        (a) =>
          a.id === "aqueduct" &&
          a.hp > 4000 &&
          distance(a.i, b.i) <= 5 &&
          path(s, b.i, a.i),
      ),
    "Connect an aqueduct within five tiles",
  );
  take(s, { water: 4 });
  time(s, 30);
  b.operated = true;
  b.ready = s.minute + 1440;
}
// A pump still draws from a real spring. A busy or dry installation leaves manual watering available.
export function pump(s: Camp, f: Frame, plot: Building) {
  if (!s.medieval) return false;
  for (const b of s.sites) {
    if (
      b.id !== "water_powered_irrigation" ||
      b.hp <= 4000 ||
      distance(b.i, plot.i) > 4 ||
      (b.ready ?? 0) > s.minute ||
      !river(f, b)
    )
      continue;
    const source = f.cells.find(
      (c) =>
        c.visible &&
        c.feature === "spring" &&
        distance(c.i, b.i) <= 4 &&
        left(s, c.i, "freshwater_access") > 0 &&
        !s.town.people.some((p) => p.order?.source === c.i),
    );
    if (!source) continue;
    const key = source.i + ":freshwater_access";
    s.used[key] = (s.used[key] ?? 0) + 1;
    b.ready = s.minute + 120;
    b.operated = true;
    return true;
  }
  return false;
}
