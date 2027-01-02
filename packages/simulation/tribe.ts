import { families, life } from "./families.ts";
import { construction, buildTime } from "./construction.ts";
import { governance } from "./governance.ts";
import { economy, worker, type Raw } from "./work.ts";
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
  | "Died"
  | "Going to work"
  | "Gathering"
  | "Returning to camp"
  | "Twisting cord"
  | "Knapping a tool"
  | "Going to site"
  | "Building"
  | "Migrating"
  | "Packing"
  | "Invading"
  | "Defending"
  | "Fighting"
  | "Withdrawing"
  | "Learning"
  | "Resting at home";
export interface Person {
  leaving?: boolean;
  life: ReturnType<typeof life>;
  work: ReturnType<typeof worker>;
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
export type Source = { kind: Raw; stock: number; ready: number };
const limit = (v: number) => Math.max(0, Math.min(100, v));
export type SharedValley = {
  records: Person[];
  sources: Map<number, Source>;
  exhausted: Set<number>;
};
export function tribe(
  cells: Map<number, Cell>,
  start: number,
  shared?: SharedValley,
  empty = false,
) {
  const people: Person[] = empty
    ? []
    : ["Aren", "Mira", "Tala", "Oren", "Sela"].map((name, k) => {
        const home = start + [0, 1, -1, size, -size][k]!;
        return {
          name,
          life: life([23, 22, 26, 30, 24][k]!, k),
          work: worker(),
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
      });
  const camp = economy(people);
  const society = community(people);
  const works = construction(cells, start, people, camp, society.record);
  const records = shared?.records ?? people;
  if (shared) records.push(...people);
  const family = families(people, camp, works, society.record, records);
  const council = governance(people, camp.stock, society.record);
  const sources = shared?.sources ?? new Map<number, Source>();
  if (!sources.size)
    for (const c of cells.values()) {
      const f = c.feature;
      if (
        f === "food" ||
        f === "spring" ||
        f === "wood" ||
        f === "stone" ||
        f === "fiber"
      ) {
        sources.set(c.i, {
          kind: f === "spring" ? "water" : f,
          stock: f === "spring" ? supply.spring / 1000 : supply[f],
          ready: 0,
        });
      }
    }
  const exhausted = shared?.exhausted ?? new Set<number>();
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
  function find(p: Person, kind?: Raw) {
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
  function chooseWork(p: Person) {
    const w = p.work;
    if (
      p.at !== p.home ||
      minute < w.next ||
      minute % day < 480 ||
      minute % day > 1120 ||
      p.energy < 30 ||
      Math.min(p.water, p.food) < 62
    )
      return false;
    const office = council.office;
    const supervisor =
      office?.form === "Chief" && office.leader !== p.name
        ? office.leader
        : undefined;
    for (const kind of camp.choices(p, council.policy, supervisor)) {
      if (kind === "cord" || kind === "tool") {
        camp.start(p, kind, supervisor);
        begin(
          p,
          kind === "cord" ? "Twisting cord" : "Knapping a tool",
          camp.duration(p, kind),
        );
      } else {
        const trip = find(p, kind);
        if (!trip || trip.path.length > 12) continue;
        camp.start(p, kind, supervisor);
        begin(p, "Going to work", 0, trip.path, trip.source);
      }
      return true;
    }
    w.next = minute + 60;
    return false;
  }
  function decide(p: Person) {
    if (p.work.cargo) {
      if (p.at === p.home) camp.deliver(p, minute);
      else {
        const trip = find(p);
        return begin(p, "Returning to camp", trip ? 0 : 5, trip?.path);
      }
    }
    const night = minute % day >= 1260 || minute % day < 330;
    const priority: Resource[] =
      p.water <= p.food ? ["water", "food"] : ["food", "water"];
    let missing = false;
    for (const kind of priority) {
      if (p[kind] > 55) continue;
      if (
        !p.bag[kind] &&
        !society.request(p, kind, minute) &&
        p.at === p.home &&
        camp.spend(kind)
      )
        p.bag[kind]++;
      if (p.bag[kind])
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
    if (p.leaving && p.at === p.home) return begin(p, "Packing", 10);
    if (
      works.site &&
      p.at === p.home &&
      p.energy >= 25 &&
      minute % day >= 420 &&
      minute % day < 1190
    ) {
      const steps = works.volunteer(p);
      if (steps) return begin(p, "Going to site", 0, steps);
    }
    if (chooseWork(p)) return;
    return begin(p, "Resting", 15);
  }
  function update(p: Person) {
    if (
      p.action === "Invading" ||
      p.action === "Defending" ||
      p.action === "Fighting" ||
      p.action === "Withdrawing"
    )
      return;
    if (!p.health) return;
    if (p.life.age < 18) return family.care(p, minute);
    const sleeping = p.action === "Sleeping";
    p.food = limit(p.food - (sleeping ? 0.045 : 0.079));
    p.water = limit(p.water - (sleeping ? 0.065 : 0.115));
    p.energy = limit(
      p.energy +
        (sleeping
          ? p.at === p.home && works.built("lean_to")
            ? 0.36
            : 0.24
          : p.path.length
            ? -0.109
            : -0.075),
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
    if (p.action === "Going to site") {
      begin(p, "Building", buildTime);
      p.social.facing = works.site?.at;
      return;
    }
    if (p.action === "Building") works.finish(p);
    if (p.action === "Eating" || p.action === "Drinking") {
      const kind = p.action === "Eating" ? "food" : "water";
      p.bag[kind]--;
      p[kind] = limit(
        p[kind] + 45 + (kind === "food" && works.built("campfire") ? 10 : 0),
      );
    }
    if (p.action === "Twisting cord" || p.action === "Knapping a tool")
      p.work.cargo = 1;
    if (p.source !== undefined) {
      const site = p.source,
        node = sources.get(site)!;
      if (node.stock > 0 && adjacent(p.at).includes(site)) {
        if (p.work.task) {
          if (p.action !== "Gathering")
            return begin(p, "Gathering", camp.duration(p, node.kind), [], site);
          const reserved = people.filter(
            (q) => q !== p && q.source === site,
          ).length;
          p.work.cargo = Math.min(2, node.stock - reserved);
          node.stock -= p.work.cargo;
        } else if (node.kind === "food" || node.kind === "water") {
          const work =
            node.kind === "food" ? "Picking berries" : "Filling water";
          if (p.action !== work) return begin(p, work, 12, [], site);
          node.stock--;
          p.bag[node.kind]++;
          if (
            node.stock > 0 &&
            p.bag[node.kind] === 1 &&
            p[node.kind] > 20 &&
            node.stock > people.filter((q) => q.health).length
          )
            return begin(p, work, 12, [], site);
        }
        if (node.stock === 0) {
          cells.get(site)!.depleted = true;
          if (node.kind !== "wood" && node.kind !== "stone") {
            exhausted.add(site);
            node.ready = minute + (node.kind === "water" ? 180 : day * 3);
          }
        }
      }
      if (!p.work.cargo) p.work.task = undefined;
      p.source = undefined;
    }
    decide(p);
  }
  function tick() {
    minute++;
    for (const i of exhausted) {
      const node = sources.get(i)!;
      if (minute < node.ready) continue;
      node.stock =
        node.kind === "fiber"
          ? supply.fiber
          : node.kind === "food"
            ? supply.food
            : supply.spring / 1000;
      node.ready = 0;
      exhausted.delete(i);
      cells.get(i)!.depleted = false;
    }
    family.tick(minute);
    works.tick(minute);
    for (const p of people) update(p);
    if (minute % 5 === 0) society.talk(minute);
    council.tick(minute);
  }
  return {
    start,
    people,
    sources,
    society,
    camp,
    council,
    works,
    family,
    tick,
    get minute() {
      return minute;
    },
  };
}
