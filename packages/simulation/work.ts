import type { Policy } from "./governance.ts";
import { specialties } from "../content/specialties.ts";
import type { Person } from "./tribe.ts";

const roles = specialties.Prehistoric;
export const jobs = {
  food: roles.gathering_area[0],
  water: roles.communal_ration_point[0],
  wood: roles.gathering_area[2],
  stone: roles.gathering_area[1],
  fiber: roles.gathering_area[3],
  cord: roles.camp_work_area[0],
  tool: roles.camp_work_area[1],
};
export type Good = keyof typeof jobs;
export type Raw = Exclude<Good, "tool" | "cord">;
export const goods = Object.keys(jobs) as Good[];
export const targets = {
  food: 6,
  water: 8,
  wood: 4,
  stone: 4,
  fiber: 4,
  cord: 2,
  tool: 2,
};
function empty() {
  return { food: 0, water: 0, wood: 0, stone: 0, fiber: 0, cord: 0, tool: 0 };
}
export function worker() {
  return {
    assignedBy: undefined as string | undefined,
    role: undefined as Good | undefined,
    task: undefined as Good | undefined,
    cargo: 0,
    aided: false,
    next: 0,
    experience: empty(),
  };
}
const preferences: Record<string, Good> = {
  Outgoing: "wood",
  Generous: "water",
  Reserved: "fiber",
  Cautious: "stone",
  Peacemaker: "food",
};
export function economy(people: Person[]) {
  const upgrades = { storage: false, bench: false };
  const stock = empty(),
    delivered = empty(),
    used = empty();
  let durability = 0,
    latest = "Work starts at 08:00";
  function spend(kind: Good, n = 1) {
    if (stock[kind] < n) return false;
    stock[kind] -= n;
    used[kind] += n;
    return true;
  }
  function choices(
    p: Person,
    policy: Policy = "Balanced",
    supervisor?: string,
  ) {
    const scores = new Map<Good, number>();
    for (const kind of goods) {
      const reserved = people.filter(
        (q) => q.health && q.work.task === kind,
      ).length;
      const target =
        targets[kind] +
        (upgrades.storage && (kind === "food" || kind === "water") ? 2 : 0) +
        (policy === "Reserves" && (kind === "food" || kind === "water")
          ? 2
          : policy === "Tools" && (kind === "cord" || kind === "tool")
            ? 1
            : 0);
      const gap =
        target -
        stock[kind] -
        reserved * (kind === "cord" || kind === "tool" ? 1 : 2);
      if (gap <= 0) continue;
      if (kind === "cord" && stock.fiber < 2) continue;
      if (kind === "tool" && (!stock.cord || !stock.stone || !stock.wood))
        continue;
      const urgency = kind === "food" || kind === "water" ? 1.3 : 1;
      scores.set(
        kind,
        (urgency * gap) / target +
          (supervisor ? 0 : preferences[p.social.trait] === kind ? 0.4 : 0) +
          Math.min(0.22, p.work.experience[kind] * 0.04),
      );
    }
    return [...scores.keys()].sort((a, b) => scores.get(b)! - scores.get(a)!);
  }
  function start(p: Person, kind: Good, supervisor?: string) {
    p.work.assignedBy = supervisor;
    const craft = kind === "tool" || kind === "cord";
    if (kind === "tool") {
      spend("wood");
      spend("stone");
      spend("cord");
    }
    if (kind === "cord") spend("fiber", 2);
    p.work.role = p.work.task = kind;
    if (!craft && !durability && spend("tool")) durability = 6;
    p.work.aided = !craft && durability > 0;
    if (p.work.aided) durability--;
  }
  function duration(p: Person, kind: Good) {
    const craft = kind === "tool" || kind === "cord";
    const aided = p.work.aided;
    return (
      (craft ? (upgrades.bench ? 28 : 38) : aided ? 16 : 26) -
      Math.min(8, p.work.experience[kind])
    );
  }
  function deliver(p: Person, minute: number) {
    const w = p.work,
      kind = w.task!;
    latest = p.name + " brought +" + w.cargo + " " + kind;
    stock[kind] += w.cargo;
    delivered[kind] += w.cargo;
    w.experience[kind]++;
    w.next = minute + 90;
    w.task = undefined;
    w.cargo = 0;
  }
  return {
    upgrades,
    stock,
    delivered,
    used,
    choices,
    start,
    duration,
    spend,
    deliver,
    get latest() {
      return latest;
    },
    get durability() {
      return durability;
    },
  };
}
