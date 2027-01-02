import { trust, personality } from "./social.ts";
import { goods, worker, type economy } from "./work.ts";
import type { Person } from "./tribe.ts";
import type { construction } from "./construction.ts";

const year = 1440;
export const capacity = 12;
export function life(
  age: number,
  index: number,
  parents: string[] = [],
  generation = 1,
) {
  return {
    age,
    parents,
    generation,
    partner: "",
    children: [] as string[],
    nextBirth: 0,
    lifespan: 68 + ((index * 7) % 16),
    guardian: "",
    mentor: "",
    born: 360,
    death: "",
  };
}
export const stage = (p: Person) =>
  p.life.age < 3
    ? "Infant"
    : p.life.age < 13
      ? "Child"
      : p.life.age < 18
        ? "Teen"
        : p.life.age < 60
          ? "Adult"
          : "Elder";
export const adult = (p: Person) => p.health > 0 && p.life.age >= 18;
const names = [
  "Luma",
  "Kiro",
  "Nara",
  "Tavi",
  "Ena",
  "Runi",
  "Vale",
  "Yara",
  "Daro",
  "Ivi",
  "Neri",
  "Fenn",
  "Ina",
  "Jori",
  "Remi",
  "Eli",
];
export function families(
  people: Person[],
  camp: ReturnType<typeof economy>,
  works: ReturnType<typeof construction>,
  record: (n: number, t: string) => void,
  records: Person[] = people,
) {
  let inbound = 0;
  const lookup = (name: string) => records.find((p) => p.name === name);
  function ancestors(p: Person) {
    return [
      p.name,
      ...p.life.parents,
      ...p.life.parents.flatMap((n) => lookup(n)!.life.parents),
    ];
  }
  function related(a: Person, b: Person) {
    // Exclude close relatives and direct descendants at any depth.
    const kin = ancestors(a);
    function descendsFrom(child: Person, ancestor: Person): boolean {
      if (child.life.generation <= ancestor.life.generation) return false;
      return child.life.parents.some(
        (n) => n === ancestor.name || descendsFrom(lookup(n)!, ancestor),
      );
    }
    return (
      ancestors(b).some((n) => kin.includes(n)) ||
      descendsFrom(a, b) ||
      descendsFrom(b, a)
    );
  }
  let latest = "A lean-to and steady supplies make room for children.";
  function note(now: number, text: string) {
    latest = text;
    record(now, text);
  }
  function death(p: Person, now: number) {
    if (p.life.death) return;
    p.life.death = p.life.age >= p.life.lifespan ? "old age" : "hardship";
    p.health = 0;
    p.action = "Died";
    p.source = undefined;
    p.path = [];
    p.work.task = undefined;
    const partner = lookup(p.life.partner);
    if (partner) partner.life.partner = "";
    p.life.partner = "";
    note(
      now,
      p.name + " died at " + p.life.age + " from " + p.life.death + ".",
    );
  }
  function mentor(child: Person, now: number) {
    const guide = lookup(child.life.guardian);
    if (!guide || !adult(guide)) return;
    const skill = goods
      .slice()
      .sort((a, b) => guide.work.experience[b] - guide.work.experience[a])[0]!;
    if (!guide.work.experience[skill]) return;
    child.work.experience[skill]++;
    child.life.mentor = guide.name;
    note(
      now,
      child.name + " learned " + skill + " production from " + guide.name + ".",
    );
  }
  function care(p: Person, now: number) {
    let guardian = lookup(p.life.guardian);
    if (!guardian || !adult(guardian)) {
      guardian =
        p.life.parents.map(lookup).find((q) => q && adult(q)) ??
        people.find(adult);
      p.life.guardian = guardian?.name ?? "";
      if (guardian) note(now, guardian.name + " is caring for " + p.name + ".");
    }
    const sleeping = now % year < 360 || now % year >= 1200;
    p.energy = Math.max(0, Math.min(100, p.energy + (sleeping ? 0.2 : -0.07)));
    p.action = sleeping
      ? "Sleeping"
      : p.life.age < 3
        ? "Resting at home"
        : "Learning";
    for (const kind of ["food", "water"] as const) {
      p[kind] = Math.max(0, p[kind] - (kind === "food" ? 0.032 : 0.045));
      if (p[kind] > 52) continue;
      if (!camp.spend(kind)) {
        const donor = people.find(
          (q) => adult(q) && q.at === q.home && q.bag[kind] && q[kind] > 55,
        );
        if (!donor) continue;
        donor.bag[kind]--;
      }
      p[kind] += 45;
    }
    p.health = Math.min(
      100,
      Math.max(0, p.health + (!p.water || !p.food ? -0.16 : 0.04)),
    );
    if (!p.health) death(p, now);
  }
  function pair(now: number) {
    const singles = people.filter(
      (p) => adult(p) && !p.leaving && !p.life.partner && p.at === p.home,
    );
    for (const a of singles) {
      if (a.life.partner) continue;
      const score = (b: Person) => Math.min(trust(a, b), trust(b, a));
      const b = singles
        .filter((q) => !q.life.partner && !related(a, q) && score(q) >= 12)
        .sort((u, v) => score(v) - score(u))[0];
      if (!b) continue;
      a.life.partner = b.name;
      b.life.partner = a.name;
      a.life.nextBirth = b.life.nextBirth = now + year;
      note(now, a.name + " and " + b.name + " formed a household.");
    }
  }
  function birth(now: number) {
    if (
      !works.built("lean_to") ||
      camp.stock.food < 2 ||
      camp.stock.water < 2 ||
      people.filter((p) => p.health).length + inbound >= capacity
    )
      return;
    const ready = (p: Person) =>
      adult(p) &&
      !p.leaving &&
      p.life.age <= 49 &&
      now >= p.life.nextBirth &&
      p.life.children.length < 3 &&
      p.health >= 80 &&
      Math.min(p.food, p.water) > 40;
    for (const a of people) {
      const b = lookup(a.life.partner);
      if (!b || !ready(a) || !ready(b) || a.at !== a.home || b.at !== b.home)
        continue;
      const home = works.plots.find((i) => !works.problem(i));
      if (home === undefined) return;
      const i = records.length - 5;
      const name =
        names[i % names.length]! +
        (i < names.length ? "" : " " + (1 + Math.floor(i / names.length)));
      const child: Person = {
        name,
        home,
        at: home,
        food: 95,
        water: 95,
        energy: 100,
        health: 100,
        path: [],
        progress: 0,
        remaining: 0,
        action: "Resting at home",
        bag: { food: 0, water: 0 },
        social: personality((i + 2) % 5),
        work: worker(),
        life: life(
          0,
          records.length,
          [a.name, b.name],
          Math.max(a.life.generation, b.life.generation) + 1,
        ),
      };
      child.life.born = now;
      child.life.guardian = a.name;
      for (const parent of [a, b]) {
        parent.life.children.push(name);
        parent.life.nextBirth = now + 4 * year;
        parent.social.bonds.set(name, 60);
        child.social.bonds.set(parent.name, 60);
      }
      camp.spend("food");
      camp.spend("water");
      people.push(child);
      if (records !== people) records.push(child);
      note(now, name + " was born to " + a.name + " and " + b.name + ".");
      return;
    }
  }
  function tick(now: number) {
    for (const p of people) {
      if (!p.health) {
        death(p, now);
        continue;
      }
      if ((now - p.life.born) % year !== 0) continue;
      const age = ++p.life.age;
      if (age >= p.life.lifespan) death(p, now);
      else if (age === 18) {
        p.life.guardian = "";
        p.action = "Resting";
        note(now, p.name + " came of age and can work and vote.");
      } else if (age === 60) note(now, p.name + " became an elder.");
      else if ([6, 12, 16].includes(age)) mentor(p, now);
    }
    if (now % 60 !== 0) return;
    if (now % year === 720) {
      // Shared time at home lets neighbors meet beyond the original five home tiles.
      const group = people.filter((p) => adult(p) && p.at === p.home);
      for (const a of group)
        for (const b of group)
          if (a !== b && (a.life.generation > 1 || b.life.generation > 1))
            a.social.bonds.set(b.name, Math.min(100, trust(a, b) + 9));
    }
    pair(now);
    birth(now);
  }
  return {
    tick,
    care,
    related,
    reserve(count: number) {
      inbound = count;
    },
    get latest() {
      return latest;
    },
  };
}
