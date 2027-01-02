import { adjacent, blocked, x, z, tile, type Cell } from "./world.ts";
import type { Person } from "./tribe.ts";
import type { economy } from "./work.ts";

export const plans = {
  campfire: {
    name: "Campfire",
    cost: { wood: 2, stone: 1 },
    benefit: "Meals restore 10 more food.",
  },
  lean_to: {
    name: "Lean-to",
    cost: { wood: 3, fiber: 2 },
    benefit: "Residents recover energy 50% faster while sleeping at home.",
  },
  covered_stockpile: {
    name: "Covered stockpile",
    cost: { wood: 2, fiber: 2, stone: 1 },
    benefit: "Camp aims to keep two extra food and water in reserve.",
  },
  craft_bench: {
    name: "Craft bench",
    cost: { wood: 2, stone: 2 },
    benefit: "Making cord and tools takes 10 fewer minutes.",
  },
} as const;
export type Building = keyof typeof plans;
export const buildings = Object.keys(plans) as Building[];
const materials = ["wood", "stone", "fiber"] as const;
export function costText(kind: Building) {
  return Object.entries(plans[kind].cost)
    .map(([good, n]) => n + " " + good)
    .join(" · ");
}
type Site = { kind: Building; at: number; builder?: Person };
export const buildTime = 50;
export function construction(
  cells: Map<number, Cell>,
  origin: number,
  people: Person[],
  camp: ReturnType<typeof economy>,
  record: (minute: number, text: string) => void,
) {
  const done = new Map<number, Building>();
  let site: Site | undefined,
    offer: { person: Person; kind: Building } | undefined,
    auto = false,
    now = 360,
    next = 600;
  const built = (kind: Building) => [...done.values()].includes(kind);
  const available = (kind: Building) =>
    !built(kind) &&
    materials.every((key) => camp.stock[key] >= cost(kind, key));
  function cost(kind: Building, key: (typeof materials)[number]) {
    const costs: Partial<Record<(typeof materials)[number], number>> =
      plans[kind].cost;
    return costs[key] ?? 0;
  }
  function walkable(i: number) {
    const c = cells.get(i);
    return c && !blocked(c) && c.feature !== "spring" && c.feature !== "food";
  }
  // Search from camp without crossing the proposed footprint.
  function routes(from: number, at: number) {
    const path = new Map<number, number[]>([[from, []]]);
    for (const [i, steps] of path) {
      if (steps.length >= 12) continue;
      for (const n of adjacent(i))
        if (n !== at && !path.has(n) && walkable(n)) path.set(n, [...steps, n]);
    }
    return path;
  }
  function problem(at: number) {
    const c = cells.get(at);
    if (
      !c ||
      Math.max(Math.abs(x(at) - x(origin)), Math.abs(z(at) - z(origin))) > 5
    )
      return "Choose a site within five tiles of camp.";
    if (c.transit || blocked(c) || (c.feature && c.feature !== "grass"))
      return "Choose open ground.";
    if (Math.max(...c.heights) - Math.min(...c.heights) > 50)
      return "This slope is too steep.";
    if (
      people.some(
        (p) =>
          (p.health && p.home === at) ||
          (p.health && (p.at === at || p.path.includes(at))),
      )
    )
      return "Keep homes and active paths clear.";
    const access = routes(origin, at);
    const around = adjacent(at).filter(walkable);
    if (!around.length || around.some((i) => !access.has(i)))
      return "Keep a path open to camp.";
    if (
      adjacent(at).some((i) => {
        const f = cells.get(i)?.feature;
        return (
          (f === "spring" ||
            f === "food" ||
            f === "wood" ||
            f === "stone" ||
            f === "fiber") &&
          !adjacent(i).some((j) => access.has(j))
        );
      })
    )
      return "Keep access to resources open.";
    return "";
  }
  const plots: number[] = [];
  for (let dx = -5; dx <= 5; dx++)
    for (let dz = -5; dz <= 5; dz++) {
      const i = tile(x(origin) + dx, z(origin) + dz);
      if (i >= 0) plots.push(i);
    }
  const distance = (at: number) =>
    Math.hypot(x(origin) - x(at), z(origin) - z(at));
  plots.sort((a, b) => distance(a) - distance(b));
  function approve(kind: Building, at: number) {
    if (!offer || site || !available(kind))
      return "This project is no longer available.";
    const reason = problem(at);
    if (reason) return reason;
    for (const key of materials) camp.spend(key, cost(kind, key));
    cells.get(at)!.occupied = true;
    site = { kind, at };
    offer = undefined;
    record(now, plans[kind].name + " site marked. Materials set aside.");
    return "";
  }
  function decline() {
    if (offer) {
      offer = undefined;
      next = now + 360;
    }
  }
  function tick(minute: number) {
    now = minute;
    if (site) {
      if (site.builder && !site.builder.health) site.builder = undefined;
      return;
    }
    if (
      offer &&
      (!people.includes(offer.person) ||
        !offer.person.health ||
        !available(offer.kind))
    )
      offer = undefined;
    if (
      !offer &&
      now >= next &&
      now % 10 === 0 &&
      now % 1440 >= 480 &&
      now % 1440 <= 1120
    ) {
      const person = people.find(
        (p) =>
          p.life.age >= 18 &&
          p.health &&
          p.action === "Resting" &&
          p.at === p.home &&
          p.energy >= 30 &&
          Math.min(p.food, p.water) > 58,
      );
      const preferred: Building = people.some((p) => p.energy < 45)
        ? "lean_to"
        : camp.stock.tool === 0
          ? "craft_bench"
          : "covered_stockpile";
      const kind = [preferred, ...buildings].find(available);
      if (person && kind) offer = { person, kind };
    }
    if (offer && auto && now % 10 === 0) {
      const at = plots.find((i) => !problem(i));
      if (at !== undefined) approve(offer.kind, at);
    }
  }
  function volunteer(p: Person) {
    if (!site || site.builder) return;
    const path = routes(p.at, site.at);
    const steps = adjacent(site.at)
      .filter(
        (i) =>
          !people.some(
            (q) => q !== p && q.health && (q.path.at(-1) ?? q.at) === i,
          ),
      )
      .map((i) => path.get(i))
      .filter((v): v is number[] => !!v)
      .sort((a, b) => a.length - b.length)[0];
    if (steps) {
      site.builder = p;
      record(
        now,
        p.name +
          " started building the " +
          plans[site.kind].name.toLowerCase() +
          ".",
      );
      return steps;
    }
  }
  function finish(p: Person) {
    if (
      !site ||
      site.builder !== p ||
      !p.health ||
      !adjacent(site.at).includes(p.at) ||
      p.action !== "Building" ||
      p.remaining > 0
    )
      return;
    done.set(site.at, site.kind);
    if (site.kind === "covered_stockpile") camp.upgrades.storage = true;
    if (site.kind === "craft_bench") camp.upgrades.bench = true;
    record(
      now,
      p.name + " completed the " + plans[site.kind].name.toLowerCase() + ".",
    );
    site = undefined;
    next = now + 120;
  }
  return {
    done,
    built,
    tick,
    problem,
    plots,
    available,
    approve,
    decline,
    volunteer,
    finish,
    get site() {
      return site;
    },
    get offer() {
      return offer;
    },
    get auto() {
      return auto;
    },
    set auto(value: boolean) {
      auto = value;
    },
  };
}
