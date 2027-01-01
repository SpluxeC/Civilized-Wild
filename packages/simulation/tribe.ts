import { community, personality } from "./social.ts";
import { adjacent, blocked, size, supply, type Cell } from "./world.ts";

export const stride = 5;
export const day = 1440;
export type Resource = "food" | "water";
type Activity =
  | "Resting"
  | "Sleeping"
  | "Going home"
  | "Seeking food"
  | "Seeking water"
  | "Picking berries"
  | "Filling water"
  | "Eating"
  | "Drinking"
  | "Searching"
  | "Talking"
  | "Arguing"
  | "Making peace"
  | "Died";
export interface Person {
  social: ReturnType<typeof personality>;
  name: string;
  home: number;
  at: number;
  path: number[];
  progress: number;
  food: number;
  water: number;
  energy: number;
  health: number;
  bag: Record<Resource, number>;
  action: Activity;
  remaining: number;
  source?: number;
}
export type Source = { kind: Resource; stock: number; ready: number };
const limit = (v: number) => Math.max(0, Math.min(100, v));
export function tribe(cells: Map<number, Cell>, start: number) {
  const people: Person[] = ["Aren", "Mira", "Tala", "Oren", "Sela"].map(
    (name, k) => {
      const home = start + [0, 1, -1, size, -size][k]!;
      return {
        name,
        social: personality(k),
        home,
        at: home,
        path: [],
        progress: 0,
        food: [53, 76, 37, 65, 46][k]!,
        water: [32, 44, 69, 51, 62][k]!,
        energy: 88 - k * 4,
        health: 100,
        bag: { food: 0, water: 0 },
        action: "Resting",
        remaining: k * 3,
      };
    },
  );
  const society = community(people);
  const sources = new Map<number, Source>();
  for (const c of cells.values()) {
    if (c.feature === "food" || c.feature === "spring") {
      const food = c.feature === "food";
      sources.set(c.i, {
        kind: food ? "food" : "water",
        stock: food ? supply.food : supply.spring / 1000,
        ready: 0,
      });
    }
  }
  const exhausted = new Set<number>();
  let minute = 360;
  function begin(
    p: Person,
    action: Activity,
    duration: number,
    path: number[] = [],
    source?: number,
  ) {
    p.social.facing = undefined;
    p.social.partner = "";
    p.action = action;
    p.remaining = duration;
    p.path = path;
    p.progress = 0;
    p.source = source;
  }
  // Search walkable ground, with a separate standing spot for each gatherer.
  function find(p: Person, kind?: Resource) {
    const queue = [p.at],
      distance = new Map([[p.at, 0]]),
      previous = new Map([[p.at, -1]]);
    const claimed = new Set(
      people
        .filter((q) => q !== p && q.health > 0)
        .map((q) => q.path.at(-1) ?? q.at),
    );
    if (!kind && claimed.has(p.home)) return;
    const reserved = new Map<number, number>();
    for (const q of people)
      if (q.source !== undefined)
        reserved.set(q.source, (reserved.get(q.source) ?? 0) + 1);
    for (const i of queue) {
      const neighbors = adjacent(i);
      const source = kind
        ? neighbors.find((n) => {
            const node = sources.get(n);
            return node?.kind === kind && node.stock > (reserved.get(n) ?? 0);
          })
        : undefined;
      if ((kind ? source !== undefined : i === p.home) && !claimed.has(i)) {
        const path: number[] = [];
        for (let k = i; k !== p.at; k = previous.get(k)!) path.unshift(k);
        return { path, source };
      }
      if (kind && distance.get(i)! >= 24) continue;
      for (const n of neighbors) {
        const c = cells.get(n);
        if (
          !previous.has(n) &&
          c &&
          !blocked(c) &&
          c.feature !== "food" &&
          c.feature !== "spring"
        ) {
          previous.set(n, i);
          distance.set(n, distance.get(i)! + 1);
          queue.push(n);
        }
      }
    }
  }
  function decide(p: Person) {
    const night = minute % day >= 1260 || minute % day < 330;
    const priority: Resource[] =
      p.water <= p.food ? ["water", "food"] : ["food", "water"];
    let missing = false;
    for (const kind of priority) {
      if (p[kind] > 55) continue;
      if (p.bag[kind] || society.request(p, kind, minute))
        return begin(p, kind === "food" ? "Eating" : "Drinking", 8);
      const trip = find(p, kind);
      if (trip)
        return begin(
          p,
          kind === "food" ? "Seeking food" : "Seeking water",
          0,
          trip.path,
          trip.source,
        );
      missing = true;
    }
    if (p.energy < 14 || (night && p.energy < 96))
      return begin(p, "Sleeping", 50);
    if (missing) return begin(p, "Searching", 25);
    if (p.at !== p.home) {
      const trip = find(p);
      if (trip) return begin(p, "Going home", 0, trip.path);
    }
    return begin(p, "Resting", 15);
  }
  function update(p: Person) {
    if (!p.health) return;
    const sleeping = p.action === "Sleeping";
    p.food = limit(p.food - (sleeping ? 0.045 : 0.079));
    p.water = limit(p.water - (sleeping ? 0.065 : 0.115));
    p.energy = limit(
      p.energy + (sleeping ? 0.24 : p.path.length ? -0.109 : -0.075),
    );
    p.health = limit(
      p.health - (!p.water ? 0.38 : !p.food ? 0.2 : !p.energy ? 0.06 : -0.055),
    );
    if (!p.health) return begin(p, "Died", 0);
    if (p.path.length) {
      if (++p.progress < stride) return;
      p.at = p.path.shift()!;
      p.progress = 0;
      if (p.path.length) return;
    }
    if (p.remaining > 0 && --p.remaining > 0) return;
    if (p.action === "Eating" || p.action === "Drinking") {
      const kind = p.action === "Eating" ? "food" : "water";
      p.bag[kind]--;
      p[kind] = limit(p[kind] + 45);
    }
    if (p.source !== undefined) {
      const site = p.source,
        node = sources.get(site)!;
      if (node.stock > 0 && adjacent(p.at).includes(site)) {
        const work = node.kind === "food" ? "Picking berries" : "Filling water";
        if (p.action !== work) return begin(p, work, 12, [], site);
        node.stock--;
        p.bag[node.kind]++;
        if (
          node.stock > 0 &&
          p.bag[node.kind] === 1 &&
          p[node.kind] > 20 &&
          node.stock > people.length
        )
          return begin(p, work, 12, [], site);
        if (node.stock === 0) {
          exhausted.add(site);
          node.ready = minute + (node.kind === "food" ? day * 3 : 180);
          cells.get(site)!.depleted = true;
        }
      }
      p.source = undefined;
    }
    decide(p);
  }
  function tick() {
    minute++;
    for (const i of exhausted) {
      const node = sources.get(i)!;
      if (minute < node.ready) continue;
      node.stock = node.kind === "food" ? supply.food : supply.spring / 1000;
      node.ready = 0;
      exhausted.delete(i);
      cells.get(i)!.depleted = false;
    }
    for (const p of people) update(p);
    if (minute % 5 === 0) society.talk(minute);
  }
  return {
    people,
    sources,
    society,
    tick,
    get minute() {
      return minute;
    },
  };
}
