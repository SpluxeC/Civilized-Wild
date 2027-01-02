import { adult } from "./families.ts";
import { day, stride, type Person, type tribe } from "./tribe.ts";
import { adjacent, blocked, type Cell } from "./world.ts";
import type { diplomacy } from "./diplomacy.ts";

type Camp = ReturnType<typeof tribe> & { name: string };
type Campaign = {
  from: Camp;
  target: Camp;
  raiders: Person[];
  guards: Person[];
  phase: "Review" | "Gathering" | "Marching" | "Battle" | "Returning";
  deadline: number;
  round: number;
};
type Route = (
  cells: Map<number, Cell>,
  from: number,
  to: number,
) => number[] | undefined;
export function warfare(
  towns: readonly [Camp, Camp],
  cells: Map<number, Cell>,
  relations: ReturnType<typeof diplomacy>,
  route: Route,
) {
  let plan: Campaign | undefined,
    next = 0,
    owner: Camp | undefined,
    front: number | undefined;
  const history: string[] = [],
    returns = new Map<Person, number[]>();
  const now = () => towns[0].minute;
  function record(text: string) {
    history.unshift("Day " + (1 + Math.floor(now() / day)) + " · " + text);
    if (history.length > 12) history.pop();
    for (const t of towns) t.society.record(now(), text);
  }
  function candidates(t: Camp) {
    return t.people
      .filter(
        (p) =>
          adult(p) &&
          p.life.age < 58 &&
          p.life.lifespan - p.life.age > 4 &&
          p.health >= 70 &&
          !p.leaving &&
          p !== t.works.site?.builder,
      )
      .sort((a, b) => b.health + b.energy - (a.health + a.energy));
  }
  function propose() {
    const i = relations.opinions[0]! <= relations.opinions[1]! ? 0 : 1;
    const from = towns[i]!,
      target = towns[1 - i]!;
    if (
      from.people.filter(adult).length < 3 ||
      Math.min(...relations.opinions) > -10
    )
      return;
    const raiders = candidates(from).slice(0, 2),
      guards = candidates(target).slice(
        0,
        target.people.filter(adult).length >= 3 ? 2 : 1,
      );
    if (raiders.length < 2 || !guards.length) return;
    plan = {
      from,
      target,
      raiders,
      guards,
      phase: "Review",
      deadline: now() + 720,
      round: 0,
    };
    record(
      from.name +
        " plans to invade " +
        target.name +
        " for control of the valley trail.",
    );
  }
  function finish(c: Campaign, reason: string) {
    for (const p of [...c.raiders, ...c.guards]) {
      p.leaving = false;
      if (returns.has(p)) {
        p.action = "Resting";
        p.remaining = 0;
        p.social.facing = undefined;
      }
    }
    if (returns.size)
      for (const cell of cells.values()) if (cell.transit) delete cell.transit;
    returns.clear();
    record(reason);
    plan = undefined;
    next = now() + 4 * day;
  }
  function resolve(c: Campaign, allow: boolean) {
    if (!plan || plan !== c || c.phase !== "Review") return;
    if (!allow)
      return finish(c, "The invasion was called off at your request.");
    c.phase = "Gathering";
    c.deadline = now() + day;
    for (const p of [...c.raiders, ...c.guards]) p.leaving = true;
  }
  function march(c: Campaign) {
    const all = [...c.raiders, ...c.guards];
    if (
      all.some(
        (p) =>
          p.at !== p.home ||
          p.path.length ||
          p.work.task ||
          p.source !== undefined ||
          p.action === "Eating" ||
          p.action === "Drinking" ||
          Math.min(p.food, p.water) < 48,
      )
    )
      return;
    const trail = route(cells, c.from.start, c.target.start);
    const gate = trail?.at(-9);
    const fail = () => finish(c, "No safe approach. Both sides stood down.");
    if (gate === undefined) return fail();
    const near = adjacent(gate).filter((n) => {
      const tile = cells.get(n);
      return (
        tile &&
        !blocked(tile) &&
        tile.feature !== "spring" &&
        tile.feature !== "food"
      );
    });
    if (near.length < all.length - 1) return fail();
    const goals = [gate, ...near];
    const paths = all.map((p, i) => route(cells, p.at, goals[i]!));
    if (paths.some((path) => !path || path.length > 150)) return fail();
    front = gate;
    all.forEach((p, i) => {
      const path = paths[i]!;
      returns.set(p, [p.at, ...path].reverse().slice(1));
      for (const n of [p.at, ...path]) cells.get(n)!.transit = true;
      p.path = path;
      p.progress = p.remaining = 0;
      p.social.partner = "";
      p.social.facing = undefined;
      p.action = c.raiders.includes(p) ? "Invading" : "Defending";
    });
    c.phase = "Marching";
    record(
      c.raiders.map((p) => p.name).join(" and ") +
        " marched toward " +
        c.target.name +
        ".",
    );
  }
  function advance(p: Person) {
    p.food = Math.max(0, p.food - 0.036);
    p.water = Math.max(0, p.water - 0.05);
    p.energy = Math.max(0, p.energy - (p.path.length ? 0.055 : 0.02));
    if (p.path.length && ++p.progress === stride) {
      p.at = p.path.shift()!;
      p.progress = 0;
    }
  }
  function battle(c: Campaign) {
    const power = (t: Camp, group: Person[]) =>
      group.reduce((sum, p) => sum + p.health + p.energy / 2, 0) +
      (owner === t ? 35 : 0) +
      Math.min(2, t.camp.stock.tool) * 12;
    const attack = power(c.from, c.raiders),
      defense = power(c.target, c.guards) + 45;
    const win = attack > defense;
    for (const p of [...c.raiders, ...c.guards]) {
      p.health = Math.max(
        15,
        p.health - (win === c.raiders.includes(p) ? 5 : 12),
      );
      p.energy = Math.max(0, p.energy - 5);
    }
    c.round++;
    if (c.round < 3) {
      c.deadline = now() + 30;
      return;
    }
    owner = win ? c.from : c.target;
    let result = win
      ? c.from.name + " broke through."
      : c.target.name + " repelled the invasion.";
    if (win)
      for (const k of ["food", "water"] as const) {
        if (c.target.camp.stock[k] > 2 && c.target.camp.spend(k)) {
          c.from.camp.stock[k]++;
          c.from.camp.delivered[k]++;
          result += " Seized 1 " + k + ".";
        }
      }
    record(result + " " + owner.name + " controls the trail.");
    c.phase = "Returning";
    for (const [p, path] of returns) {
      p.action = "Withdrawing";
      p.path = path;
      p.social.facing = undefined;
    }
  }
  function tick() {
    if (relations.state !== "Rivalry") {
      if (owner) {
        record("The truce reopened the valley trail.");
        owner = undefined;
        front = undefined;
      }
      if (plan) finish(plan, "Both camps stood down.");
      return;
    }
    const c = plan;
    if (!c) {
      if (now() >= next && now() % 60 === 0 && !relations.pending) propose();
      return;
    }
    const all = [...c.raiders, ...c.guards];
    if (c.phase === "Review" || c.phase === "Gathering") {
      if (
        c.from.people.filter(adult).length < 3 ||
        all.some(
          (p) =>
            !adult(p) ||
            p.health < 60 ||
            p.life.lifespan - p.life.age <= 2 ||
            p === c.from.works.site?.builder ||
            p === c.target.works.site?.builder,
        )
      )
        return finish(c, "The camps stood down after a change in readiness.");
      if (c.phase === "Review") {
        if (now() >= c.deadline) resolve(c, true);
        return;
      }
      if (now() >= c.deadline)
        return finish(c, "The parties could not prepare safely.");
      march(c);
      return;
    }
    all.forEach(advance);
    if (all.some((p) => p.path.length)) return;
    if (c.phase === "Returning") return finish(c, "Both groups returned home.");
    if (c.phase === "Marching") {
      c.phase = "Battle";
      c.deadline = now() + 30;
      for (const p of all) {
        p.action = "Fighting";
        p.social.facing = (c.raiders.includes(p) ? c.guards : c.raiders)[0]!.at;
      }
      record(c.target.name + " met the invaders at the trail.");
    } else {
      for (const p of all) p.remaining = c.deadline - now();
      if (now() >= c.deadline) battle(c);
    }
  }
  return {
    tick,
    resolve,
    history,
    get plan() {
      return plan;
    },
    get owner() {
      return owner;
    },
    get front() {
      return front;
    },
  };
}
