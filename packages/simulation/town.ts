import data from "../../.generated/survival.json" with { type: "json" };
import { adjacent, blocked, type Frame } from "./world.ts";
import {
  type Camp,
  type Action,
  type Lot,
  type Building,
  items,
  definition,
  left,
  portionKey,
  distance,
  time,
  take,
  clean,
} from "./survival.ts";

type Order = {
  fieldRoute?: number[];
  irrigation?: Lot;
  role: string;
  priority: number;
  source: number;
  dest: number;
  item: string;
  via: number[];
  back: number[];
  cargo: Lot[];
  remaining: number;
};
type Person = {
  retired?: boolean;
  id: number;
  name: string;
  born: number;
  family: number;
  home: number;
  at: number;
  skills: Record<string, number>;
  worked: number;
  trust: number;
  hungry: boolean;
  order?: Order;
};
type Offer = {
  id: number;
  names: string[];
  expires: number;
  consent: boolean;
  path?: number[];
  home?: number;
  at: number;
};
export type Town = {
  people: Person[];
  next: number;
  eligible: number;
  again: number;
  offer?: Offer;
  stock: Record<number, Lot[]>;
  targets: Record<string, number>;
  leader: string;
  skills: Record<string, number>;
  yearBorn: number;
  archives: { name: string; at: number; lots: Lot[]; dead: boolean }[];
  served: number;
  message: string;
  roads: number[];
  resources: Record<number, string>;
  arrivals: number;
};
export function founding(): Town {
  return {
    people: [],
    next: 1,
    eligible: 0,
    again: 0,
    stock: {},
    targets: { water: 4, wild_food: 4 },
    leader: "",
    skills: {},
    yearBorn: -25 * 120,
    archives: [],
    served: 0,
    message: "",
    roads: [],
    resources: {},
    arrivals: 0,
  };
}
export const day = (s: Camp) => Math.floor(s.minute / 1440);
export const age = (s: Camp, p: Person) => Math.floor((day(s) - p.born) / 120);
export const stores = (s: Camp) =>
  s.sites.filter((b) => Object.hasOwn(data.stores, b.id) && b.hp > 4000);
const total = (lots: Lot[], id: string) =>
  lots.reduce((v, l) => v + (l.id === id ? l.n : 0), 0);
function check(value: unknown, why: string): asserts value {
  if (!value) throw Error(why);
}
export function survey(s: Camp, f: Frame) {
  const t = s.town,
    road = new Set(t.roads);
  for (const c of f.cells)
    if (c.visible) {
      if (!blocked(c)) road.add(c.i);
      if (c.feature === "food" || c.feature === "spring")
        t.resources[c.i] = c.feature;
    }
  t.roads = [...road];
}
// Walk on surveyed land. Buildings have an interaction point on a neighboring tile.
function network(s: Camp) {
  const allowed = new Set(s.town.roads);
  for (const b of s.sites)
    if (
      ![
        "camp_work_area",
        "camp_site",
        "marked_footpath",
        "prepared_path",
        "graded_road",
        "paved_road",
        "engineered_road",
        "modern_freight_road",
        "data_network_segment",
        "modern_utility_corridor",
        "motor_road",
        "motor_road_bridge",
        "signalized_intersection",
        "telephone_line",
        "heating_distribution_segment",
        "railway_track",
        "power_line",
        "industrial_water_main",
        "sewer_network",
        "utility_corridor",
        "civic_square",
        "bridge",
        "stone_arch_bridge",
        "road_junction",
        "protective_gate",
        "public_square",
        "simple_gate",
      ].includes(b.id)
    )
      for (const i of b.tiles) allowed.delete(i);
  for (const b of s.sites)
    if (
      ["bridge", "stone_arch_bridge", "motor_road_bridge"].includes(b.id) &&
      b.hp > 4000
    )
      for (const i of b.tiles) allowed.add(i);
  return allowed;
}
export function path(s: Camp, from: number, to: number) {
  const open = network(s),
    queue = [from],
    prev = new Map([[from, -1]]);
  for (const i of queue) {
    if (i === to || adjacent(i).includes(to)) {
      const route: number[] = [];
      for (let k = i; k !== from; k = prev.get(k)!) route.unshift(k);
      return route;
    }
    for (const n of adjacent(i))
      if (open.has(n) && !prev.has(n)) {
        prev.set(n, i);
        queue.push(n);
      }
  }
  return null;
}
function supplies(s: Camp, root: number) {
  return stores(s)
    .filter((b) => path(s, root, b.i))
    .flatMap((b) => s.town.stock[b.i] ?? []);
}
function access(s: Camp, root: number, key: string) {
  return Object.entries(s.town.resources)
    .filter(([i, k]) => k === key && path(s, root, +i) !== null)
    .map(([i]) => +i);
}
function housing(s: Camp, n: number) {
  const homes = s.sites.filter(
    (b) =>
      [
        "lean_to",
        "permanent_house",
        "multiroom_home",
        "stone_house",
        "planned_housing_block",
        "heated_dwelling",
        "large_house",
        "multi_story_dwelling",
        "multi_family_dwelling",
        "industrial_housing_block",
        "high_rise_residential",
        "assisted_living_residence",
        "mixed_use_complex",
        "suburban_house",
        "apartment_building",
      ].includes(b.id) && b.hp > 4000,
  );
  // One sleeping mat per place. Assign each mat to just one home.
  const mats = s.sites.filter(
    (b) => ["rest_mat", "sleeping_mat"].includes(b.id) && b.hp > 4000,
  );
  for (const [index, b] of homes.entries()) {
    const capacity =
      b.id === "high_rise_residential"
        ? 48
        : b.id === "assisted_living_residence"
          ? 12
          : b.id === "mixed_use_complex"
            ? 24
            : b.id === "apartment_building"
              ? 32
              : b.id === "suburban_house"
                ? 6
                : b.id === "industrial_housing_block"
                  ? 24
                  : b.id === "multi_story_dwelling"
                    ? 18
                    : b.id === "multi_family_dwelling"
                      ? 12
                      : b.id === "large_house"
                        ? 8
                        : b.id === "heated_dwelling"
                          ? 6
                          : b.id === "planned_housing_block"
                            ? 10
                            : ["stone_house", "multiroom_home"].includes(b.id)
                              ? 6
                              : b.id === "permanent_house"
                                ? 4
                                : Math.min(
                                    2,
                                    mats.filter(
                                      (m) =>
                                        homes
                                          .filter(
                                            (h) =>
                                              h.id === "lean_to" &&
                                              distance(h.i, m.i) <= 3 &&
                                              path(s, m.i, h.i),
                                          )
                                          .sort(
                                            (a, b) =>
                                              distance(a.i, m.i) -
                                              distance(b.i, m.i),
                                          )[0] === b,
                                    ).length,
                                  );
    const used =
      s.town.people.filter((p) => p.home === b.i).length +
      (index === 0 ? 1 : 0);
    if (capacity - used >= n) return b;
  }
}
export function reason(s: Camp, n: number) {
  const home = housing(s, n);
  if (!home)
    return "Fit a mat for each person near a lean-to. The founder uses the first place.";
  const root = home.i,
    people = 1 + s.town.people.length + n,
    lots = supplies(s, root);
  if (
    stores(s).filter(
      (b) => b.id === "communal_ration_point" && path(s, root, b.i),
    ).length *
      4 <
    people
  )
    return "Connect a communal ration point.";
  if (
    lots
      .filter((l) => l.until > s.minute + 60)
      .reduce((q, l) => q + items[l.id]!.food * l.n, 0) <
      50000 * people ||
    total(lots, "water") < people * 2
  )
    return "Store a day of food and water for everyone, including visitors.";
  if (
    access(s, root, "food").reduce((v, i) => v + left(s, i, "forage"), 0) <
      people * 3 ||
    access(s, root, "spring").reduce(
      (v, i) => v + left(s, i, "freshwater_access"),
      0,
    ) <
      people * 6
  )
    return "Survey three days of reachable food and water.";
  if (!s.known.includes("P-V2")) return "Research Welcoming Settlers.";
  return "";
}
function canFit(b: Building, lots: Lot[]) {
  const cap = data.stores[b.id as keyof typeof data.stores];
  return (
    !!cap &&
    lots.length <= cap.slot_limit &&
    lots.reduce((v, l) => v + items[l.id]!.grams * l.n, 0) <= cap.mass_g &&
    lots.reduce((v, l) => v + items[l.id]!.ml * l.n, 0) <= cap.bulk_ml
  );
}
export function put(s: Camp, b: Building, lots: Lot[]) {
  const next = structuredClone(s.town.stock[b.i] ?? []);
  for (const lot of lots) {
    let n = lot.n;
    for (const l of next)
      if (
        l.id === lot.id &&
        l.q === lot.q &&
        l.until === lot.until &&
        l.hp === lot.hp
      ) {
        const add = Math.min(items[l.id]!.stack - l.n, n);
        n -= add;
        l.n += add;
      }
    if (n) next.push({ ...lot, n });
  }
  if (!canFit(b, next)) return false;
  s.town.stock[b.i] = next;
  return true;
}
function extract(lots: Lot[], id: string, n: number, serial: number) {
  const l = lots
    .filter((l) => l.id === id)
    .sort((a, b) => a.until - b.until)[0];
  check(l, "No remaining stock");
  n = Math.min(n, l.n);
  l.n -= n;
  if (!l.n) lots.splice(lots.indexOf(l), 1);
  return { ...l, n, uid: serial };
}
function pack(s: Camp, lot: Lot) {
  const next = [...s.bag, lot];
  check(
    next.length <= 24 &&
      [...next, ...(s.work?.held ?? [])].reduce(
        (n, l) => n + items[l.id]!.grams * l.n,
        0,
      ) <= 50000,
    "Pack full",
  );
  s.bag = next;
}
function arrive(s: Camp, o: Offer) {
  const t = s.town;
  if (reason(s, o.names.length) || housing(s, o.names.length)?.i !== o.home) {
    delete o.path;
    t.message = "Arrival delayed. Recheck housing and supplies.";
    return;
  }
  for (const [k, name] of o.names.entries())
    t.people.push({
      name,
      id: t.next++,
      family: o.id,
      home: o.home!,
      at: o.at,
      born: day(s) - (k ? 12 : 26) * 120,
      trust: 15,
      worked: 0,
      hungry: false,
      skills: {},
    });
  t.message = o.names.join(" and ") + " arrived together.";
  t.arrivals += o.names.length;
  delete t.offer;
  t.again = day(s) + 3;
}
function daily(s: Camp) {
  const t = s.town;
  t.served = 0;
  for (const p of t.people) {
    p.worked = 0;
    const lots = supplies(s, p.home);
    const meal = lots.filter((l) => items[l.id]!.food > 0);
    p.hungry =
      !s.sites.some((b) => b.i === p.home && b.hp > 4000) ||
      total(lots, "water") < 2 ||
      meal.reduce((n, l) => n + l.n * items[l.id]!.food, 0) < 50000;
    if (!p.hungry) {
      const real = stores(s)
        .filter((b) => path(s, p.home, b.i))
        .map((b) => t.stock[b.i] ?? []);
      let water = 2,
        food = 50000;
      for (const stack of real)
        for (const lot of [...stack]) {
          const value = items[lot.id]!.food;
          if (lot.id === "water" && water > 0)
            water -= extract(stack, lot.id, water, 0).n;
          if (value && food > 0)
            food -=
              value * extract(stack, lot.id, Math.ceil(food / value), 0).n;
        }
      p.trust = Math.min(100, p.trust + 1);
    } else p.trust = Math.max(0, p.trust - 5);
  }
  if (t.offer && !t.offer.path && day(s) >= t.offer.expires) delete t.offer;
  const n = t.arrivals ? 2 : 1;
  t.eligible = reason(s, n) ? 0 : t.eligible + 1;
  if (!t.offer && t.eligible >= 2 && day(s) >= t.again) {
    const id = t.next++,
      names = t.arrivals ? ["Sage " + id, "Pip " + id] : ["Mira"];
    t.offer = { id, names, consent: true, at: -1, expires: day(s) + 3 };
    t.message = "Visitors request a home. Review their offer.";
  }
}
function labor(s: Camp, p: Person) {
  const o = p.order!,
    t = s.town;
  if (
    p.retired ||
    age(s, p) < 18 ||
    age(s, p) >= 65 ||
    p.hungry ||
    p.worked >= 600
  )
    return;
  p.worked++;
  const dest = stores(s).find((b) => b.i === o.dest);
  if (!dest) return;
  if (o.via.length) {
    if (network(s).has(o.via[0]!)) p.at = o.via.shift()!;
    return;
  }
  if (o.fieldRoute) {
    const stock = t.stock[o.dest] ?? [];
    if (!total(stock, "water")) {
      delete p.order;
      return;
    }
    o.irrigation = extract(stock, "water", 1, ++s.serial);
    o.via = o.fieldRoute;
    delete o.fieldRoute;
    return;
  }
  if (o.remaining > 0) {
    o.remaining--;
    return;
  }
  if (!o.cargo.length) {
    if (o.role === "haul") {
      const stock = t.stock[o.source] ?? [];
      if (!total(stock, o.item)) {
        delete p.order;
        return;
      }
      o.cargo = [extract(stock, o.item, 1, ++s.serial)];
    } else if (o.role === "farm") {
      const plot = s.sites.find((b) => b.i === o.source && b.hp > 4000);
      if (
        s.work?.i === o.source ||
        !plot ||
        plot.planted === undefined ||
        plot.tended === undefined
      ) {
        delete p.order;
        return;
      }
      const duration =
        data.profiles[(plot.crop ?? "trial_crop") as keyof typeof data.profiles]
          .reference_days;
      const d = Math.floor((s.minute - plot.planted) / 1440);
      if (d < duration) {
        if (plot.tended === d && o.irrigation) {
          plot.tended++;
          p.skills.farm = (p.skills.farm ?? 0) + 1;
        }
        delete p.order;
        return;
      }
      if (
        plot.tended < duration ||
        ["tractor_farm_cycle", "mechanized_harvest_cycle"].includes(
          plot.crop ?? "",
        )
      ) {
        delete p.order;
        return;
      }
      o.cargo = Object.entries(
        definition(plot.crop ?? "trial_crop").output,
      ).map(([id, n]) => ({
        id,
        n,
        uid: ++s.serial,
        q: 3,
        hp: 10000,
        until: items[id]!.life
          ? s.minute + items[id]!.life
          : Number.MAX_SAFE_INTEGER,
      }));
      plot.harvested = true;
      delete plot.planted;
      delete plot.tended;
    } else {
      const op = o.item === "water" ? "freshwater_access" : "forage";
      const key = o.source + ":" + op;
      if (left(s, o.source, op) <= 0) {
        delete p.order;
        return;
      }
      const cursor = portionKey(o.source, op);
      const amount = definition(op).output[o.item]! - (s.used[cursor] ?? 0);
      delete s.used[cursor];
      s.used[key] = (s.used[key] ?? 0) + 1;
      o.cargo = [
        {
          id: o.item,
          n: amount,
          uid: ++s.serial,
          q: 3,
          hp: 10000,
          until: items[o.item]!.life
            ? s.minute + items[o.item]!.life
            : Number.MAX_SAFE_INTEGER,
        },
      ];
    }
    o.via = o.back;
    return;
  }
  if (put(s, dest, o.cargo)) {
    if (s.bronze) dest.operated = true;
    if (dest.id === "communal_ration_point")
      t.served += o.cargo.reduce((n, l) => n + l.n, 0);
    p.skills[o.role] = (p.skills[o.role] ?? 0) + 1;
    p.trust = Math.min(100, p.trust + 1);
    delete p.order;
  }
}
export function tick(s: Camp) {
  const t = s.town;
  for (const lots of [
    ...Object.values(t.stock),
    ...t.archives.map((a) => a.lots),
  ])
    for (let k = lots.length - 1; k >= 0; k--)
      if (lots[k]!.until <= s.minute) lots.splice(k, 1);
  if (s.minute % 1440 === 0) daily(s);
  const o = t.offer;
  if (o?.path && s.minute % 3 === 0) {
    if (o.path.length) {
      if (!network(s).has(o.path[0]!)) {
        delete o.path;
        t.message = "Arrival route blocked";
        return;
      }
      o.at = o.path.shift()!;
    }
    if (!o.path.length) arrive(s, o);
  }
  const minute = s.minute % 1440;
  for (const p of [...t.people].sort(
    (a, b) => (b.order?.priority ?? 0) - (a.order?.priority ?? 0),
  )) {
    if (p.order?.cargo.some((l) => l.until <= s.minute)) {
      p.order.cargo = p.order.cargo.filter((l) => l.until > s.minute);
      if (!p.order.cargo.length) delete p.order;
    }
    if (
      p.order &&
      minute >= 420 &&
      minute < 1080 &&
      (minute < 720 || minute >= 780)
    )
      labor(s, p);
  }
}
export function manage(s: Camp, f: Frame, a: Action) {
  const t = s.town,
    id = a.id ?? "",
    b = stores(s).find((b) => b.i === a.i),
    p = t.people.find((p) => p.id === a.person);
  switch (a.type) {
    case "invite": {
      const o = t.offer;
      check(
        o && o.consent && !o.path && o.id === a.person && o.expires > day(s),
        "Offer unavailable",
      );
      const why = reason(s, o.names.length);
      check(!why, why);
      const home = housing(s, o.names.length)!;
      for (const i of [...network(s)].sort(
        (a, b) => distance(b, home.i) - distance(a, home.i),
      )) {
        const route = path(s, i, home.i);
        if (route && route.length >= 3) {
          o.path = route;
          o.at = i;
          o.home = home.i;
          return;
        }
      }
      throw Error("No accessible arrival route");
    }
    case "decline":
      check(
        t.offer?.id === a.person && t.offer && !t.offer.path,
        "No waiting household",
      );
      delete t.offer;
      t.again = day(s) + 3;
      t.eligible = 0;
      return;
    case "deposit":
    case "withdraw": {
      check(
        b && distance(b.i, f.at) <= 3 && Object.hasOwn(items, id),
        "Move closer to storage",
      );
      const stack = t.stock[b.i] ?? [];
      if (a.type === "deposit") {
        const n = Math.min(5, s.bag.find((l) => l.id === id)?.n ?? 0);
        check(
          n > 0 &&
            (!items[id]!.wear ||
              (b.id === "factory_yard" &&
                ((s.digital && !items[id]!.slot) ||
                  [
                    "refrigeration_unit",
                    "insulated_cabinet",
                    "engineering_test_bench",
                    "applied_lab_equipment",
                  ].includes(id)))),
          "Only unequipped supplies",
        );
        const cargo = take(s, { [id]: n }).map((l) => ({
          ...l,
          uid: ++s.serial,
        }));
        check(put(s, b, cargo), "Storage full");
      } else pack(s, extract(stack, id, 5, ++s.serial));
      time(s, 3);
      return;
    }
    case "target":
      check(["water", "wild_food"].includes(id), "Unknown target");
      t.targets[id] = ((t.targets[id] ?? 0) + 2) % 14;
      return;
    case "assign": {
      check(
        p &&
          !p.retired &&
          age(s, p) >= 18 &&
          age(s, p) < 65 &&
          !s.studies.some((t) => t.worker === p.id && t.remaining) &&
          !p.order &&
          !p.hungry,
        "Choose an available adult",
      );
      check(b, "Choose a working store");
      const role = a.role ?? "gather";
      check(["haul", "farm", "gather"].includes(role), "Unknown job");
      let source = -1;
      if (role === "haul") {
        check(
          b.id === "communal_ration_point" &&
            ["water", "wild_food", "crop_food"].includes(id),
          "Choose a ration destination",
        );
        source =
          stores(s).find(
            (v) =>
              v.id !== "communal_ration_point" &&
              total(t.stock[v.i] ?? [], id) > 0,
          )?.i ?? -1;
      } else if (role === "farm") {
        source =
          s.sites.find(
            (v) =>
              v.planted !== undefined &&
              v.hp > 4000 &&
              !t.people.some((q) => q.order?.source === v.i),
          )?.i ?? -1;
      } else {
        check(["wild_food", "water"].includes(id), "Unknown resource");
        const op = id === "water" ? "freshwater_access" : "forage";
        const pending = t.people.filter(
          (q) => q.order?.dest === b.i && q.order.item === id,
        ).length;
        check(
          total(t.stock[b.i] ?? [], id) + pending * definition(op).output[id]! <
            (t.targets[id] ?? 0),
          "Target already met or reserved",
        );
        source =
          access(s, p.at, id === "water" ? "spring" : "food").find(
            (i) =>
              s.work?.i !== i &&
              left(s, i, op) > 0 &&
              !t.people.some((q) => q.order?.source === i),
          ) ?? -1;
      }
      check(
        source >= 0 && !t.people.some((q) => q.order?.source === source),
        "No unreserved source",
      );
      let via = path(s, p.at, source);
      check(via, "No route to source");
      const back = path(s, via.at(-1) ?? p.at, b.i);
      check(back, "No delivery route");
      let fieldRoute: number[] | undefined;
      if (role === "farm") {
        const plot = s.sites.find((v) => v.i === source)!;
        const days =
          data.profiles[
            (plot.crop ?? "trial_crop") as keyof typeof data.profiles
          ].reference_days;
        const elapsed = Math.floor((s.minute - plot.planted!) / 1440);
        if (elapsed < days) {
          check(plot.tended === elapsed, "Already tended today");
          check(
            total(t.stock[b.i] ?? [], "water") > 0,
            "Store irrigation water first",
          );
          via = path(s, p.at, b.i);
          check(via, "No route to water");
          const walk = path(s, via.at(-1) ?? p.at, source);
          check(walk, "No route to field");
          fieldRoute = walk;
        } else if (
          ["tractor_farm_cycle", "mechanized_harvest_cycle"].includes(
            plot.crop ?? "",
          )
        )
          throw Error("Harvest motorized fields in person with fuel");
        else check(plot.tended === days, "Crop missed daily care");
      }
      const work =
        role === "gather"
          ? definition(id === "water" ? "freshwater_access" : "forage").minutes
          : role === "farm"
            ? 30
            : 10;
      p.order = {
        role,
        source,
        dest: b.i,
        priority: 1,
        via,
        fieldRoute,
        back,
        cargo: [],
        item: id,
        remaining: Math.max(1, work - Math.min(5, p.skills[role] ?? 0)),
      };
      return;
    }
    case "prioritize":
      check(p?.order, "No assignment");
      p.order.priority = p.order.priority === 1 ? 2 : 1;
      return;
    case "release":
      check(
        p?.order && !p.order.cargo.length && p.order.role !== "farm",
        "Cannot abandon cargo or farm duty",
      );
      delete p.order;
      return;
    case "visit":
      check(p && distance(p.at, f.at) <= 3, "Walk near the resident first");
      time(s, 30);
      p.trust = Math.min(100, p.trust + 4);
      return;
    case "succession": {
      const dead = s.health === 0;
      check((dead || p) && !s.work, "Choose an adult and close current work");
      if (p)
        check(
          !p.retired &&
            age(s, p) >= 18 &&
            !s.studies.some((t) => t.worker === p.id && t.remaining) &&
            !p.order &&
            p.trust >= 10 &&
            distance(f.at, p.at) <= 3,
          "Successor must be nearby, willing and idle",
        );
      else
        check(
          !t.people.some((q) => !q.retired && age(s, q) >= 18 && q.trust >= 10),
          "Choose a resident",
        );
      const name = t.leader || "Founder";
      if (!dead && p)
        t.people.push({
          name: "Retired founder",
          id: t.next++,
          at: f.at,
          home: p.home,
          family: p.family,
          born: t.yearBorn,
          skills: t.skills,
          trust: 50,
          hungry: false,
          worked: 0,
          retired: true,
        });
      if (dead) {
        const loose = s.bag.filter(
          (l) => !Object.values(s.gear).includes(l.uid),
        );
        let n = Math.floor(loose.reduce((n, l) => n + l.n, 0) / 4);
        const drops: Lot[] = [];
        for (const l of loose)
          if (n) {
            const qty = Math.min(n, l.n);
            drops.push({ ...l, uid: ++s.serial, n: qty });
            l.n -= qty;
            n -= qty;
          }
        if (drops.length)
          t.archives.push({
            name: "Dropped goods",
            dead,
            lots: drops,
            at: f.at,
          });
      }
      t.archives.push({ name, dead, lots: s.bag.filter((l) => l.n), at: f.at });
      t.skills = p?.skills ?? {};
      s.bag = [];
      s.gear = {};
      s.bar = Array(6).fill("");
      t.leader = p?.name ?? "New settler";
      t.yearBorn = p?.born ?? day(s) - 25 * 120;
      if (p) t.people.splice(t.people.indexOf(p), 1);
      s.health = 50000;
      s.drink = 25000;
      s.food = 25000;
      s.energy = 24000;
      return;
    }
    case "claim": {
      const estate = t.archives[a.slot ?? -1];
      check(
        estate && estate.dead && distance(f.at, estate.at) <= 1,
        "Return to the estate",
      );
      pack(s, extract(estate.lots, id, 5, ++s.serial));
      return;
    }
    default:
      throw Error("Unknown command");
  }
}
