import { market as createMarket } from "./market.ts";
import { conquest } from "./conquest.ts";
import { warfare } from "./warfare.ts";
import { diplomacy } from "./diplomacy.ts";
import { tribe, day, stride, type Person, type SharedValley } from "./tribe.ts";
import { adult, capacity } from "./families.ts";
import { trust } from "./social.ts";
import { adjacent, blocked, type Cell } from "./world.ts";

type Town = ReturnType<typeof tribe> & { name: string };
type Move = {
  from: Town;
  to: Town;
  group: Person[];
  reason: string;
  founding: boolean;
  deadline: number;
  phase: "Review" | "Packing" | "Traveling";
};
const residents = (t: Town) => t.people.filter((p) => p.health > 0);
export function canFound(group: Person[]) {
  const adults = new Set(group.filter(adult));
  return adults.size >= 2;
}
function household(t: Town, p: Person) {
  const adults = [
    p,
    ...t.people.filter((q) => q.name === p.life.partner && adult(q)),
  ];
  return [
    ...adults,
    ...residents(t).filter(
      (q) => !adult(q) && adults.some((a) => a.name === q.life.guardian),
    ),
  ];
}
function route(cells: Map<number, Cell>, from: number, to: number) {
  const previous = new Map([[from, -1]]);
  for (const i of previous.keys()) {
    if (i === to) {
      const path: number[] = [];
      for (let n = i; n !== from; n = previous.get(n)!) path.unshift(n);
      return path;
    }
    for (const n of adjacent(i)) {
      const c = cells.get(n);
      if (
        c &&
        !previous.has(n) &&
        !blocked(c) &&
        c.feature !== "spring" &&
        c.feature !== "food"
      )
        previous.set(n, i);
    }
  }
}
export function valley(cells: Map<number, Cell>, origins: number[]) {
  const shared: SharedValley = {
    records: [],
    sources: new Map(),
    exhausted: new Set(),
  };
  const towns = [
    Object.assign(tribe(cells, origins[0]!, shared), { name: "Alder Bend" }),
    Object.assign(tribe(cells, origins[2]!, shared, true), {
      name: "Pine Reach",
    }),
  ] as const;
  towns[1].works.auto = true;
  const relations = diplomacy(towns);
  const market = createMarket(
    towns,
    relations,
    () => !!route(cells, towns[0].start, towns[1].start),
  );
  const control = conquest(towns, relations);
  const war = warfare(towns, cells, relations, route);
  let move: Move | undefined,
    next = day * 2 + 910,
    latest = "No departures yet.";
  const history: string[] = [];
  const settled = new Map<Person, number>();
  const now = () => towns[0].minute;
  function log(text: string) {
    latest = text;
    history.unshift("Day " + (1 + Math.floor(now() / day)) + " · " + text);
    if (history.length > 12) history.pop();
    for (const t of towns)
      if (residents(t).length) t.society.record(now(), text);
  }
  function propose(from: Town, to: Town): Move | undefined {
    const locals = residents(from),
      adults = locals.filter(adult),
      other = residents(to),
      founding = !other.length;
    if (adults.length < (founding ? 4 : 3)) return;
    const crowded = locals.length >= 8,
      scarce = from.camp.stock.food < 2 || from.camp.stock.water < 2;
    const reason = crowded
      ? "The camp is crowded."
      : scarce
        ? "Camp reserves are low."
        : "They want a home of their own.";
    const incumbent = adults.find(
      (q) => q.name === from.council.office?.leader,
    );
    const candidates = adults
      .filter(
        (p) =>
          (settled.get(p) ?? 0) <= now() &&
          p.life.age < 58 &&
          p.health >= 70 &&
          p.name !== from.council.office?.leader,
      )
      .sort((a, b) =>
        incumbent ? trust(a, incumbent) - trust(b, incumbent) : 0,
      );
    for (const leader of candidates) {
      const group = household(from, leader);
      let motive = reason;
      if (founding) {
        const follower = adults
          .filter(
            (q) =>
              !group.includes(q) &&
              trust(q, leader) >= 12 &&
              q.life.age < 58 &&
              q.name !== from.council.office?.leader,
          )
          .sort((a, b) => trust(b, leader) - trust(a, leader))[0];
        if (follower && group.filter(adult).length < 3) {
          const family = household(from, follower);
          if (
            adults.length -
              group.filter(adult).length -
              family.filter(adult).length >=
            2
          )
            group.push(...family);
        }
        if (
          !canFound(group) ||
          !group.some((q) => q !== leader && adult(q) && trust(q, leader) >= 12)
        )
          continue;
      } else {
        const friend = other.find((q) => adult(q) && trust(leader, q) >= 12);
        const peer = (q: Person) =>
          adult(q) &&
          !q.life.partner &&
          Math.abs(q.life.age - leader.life.age) < 10 &&
          !from.family.related(leader, q);
        if (!leader.life.partner && !adults.some(peer) && other.some(peer))
          motive = "They hope to meet peers outside their family.";
        else if (
          friend &&
          locals.length > other.length + 1 &&
          (scarce || crowded)
        )
          motive = reason + " Friends live in " + to.name + ".";
        else continue;
      }
      if (
        adults.length - group.filter(adult).length < (founding ? 2 : 3) ||
        group.length + other.length > capacity ||
        group.some((q) => q.life.age >= q.life.lifespan - 1)
      )
        continue;
      return {
        from,
        to,
        group,
        reason: motive,
        founding,
        phase: "Review",
        deadline: now() + 480,
      };
    }
  }
  function cancel(text: string) {
    if (!move) return;
    for (const p of move.group) p.leaving = false;
    log(text);
    move = undefined;
    next = now() + day * 3;
  }
  function resolve(plan: Move, allow: boolean) {
    if (plan !== move || move.phase !== "Review") return;
    if (!allow)
      return cancel("The group agreed to stay at " + move.from.name + ".");
    move.phase = "Packing";
    move.deadline = now() + day;
    for (const p of move.group) p.leaving = true;
  }
  function depart(m: Move) {
    const { group, from, to } = m;
    if (
      group.some(
        (p) =>
          p.at !== p.home ||
          p.path.length ||
          p.work.task ||
          from.works.site?.builder === p ||
          p.source !== undefined ||
          p.action === "Eating" ||
          p.action === "Drinking" ||
          Math.min(p.water, p.food) < 44,
      )
    )
      return;
    const homes: number[] = [];
    for (const i of to.works.plots) {
      if (!to.works.problem(i)) homes.push(i);
      if (homes.length === group.length) break;
    }
    if (homes.length < group.length)
      return cancel("No safe home sites. The group stayed.");
    const paths = group.map((p, i) => route(cells, p.at, homes[i]!));
    if (paths.some((path) => !path || path.length > 160))
      return cancel("No safe route. The group stayed.");
    to.family.reserve(group.length);
    group.forEach((p, i) => {
      from.people.splice(from.people.indexOf(p), 1);
      p.path = paths[i]!;
      p.progress = 0;
      p.action = "Migrating";
      p.remaining = 0;
      p.social.partner = "";
      p.social.facing = undefined;
      p.work.assignedBy = undefined;
      for (const n of [p.at, ...p.path]) cells.get(n)!.transit = true;
    });
    m.phase = "Traveling";
    log(
      group.length === 1
        ? group[0]!.name + " left " + from.name + "."
        : group[0]!.name +
            " led a group of " +
            group.length +
            " out of " +
            from.name +
            ".",
    );
  }
  function travel(m: Move) {
    for (const p of m.group) {
      if ((now() - p.life.born) % day === 0 && ++p.life.age === 18)
        p.life.guardian = "";
      p.food = Math.max(0, p.food - 0.032);
      p.water = Math.max(0, p.water - 0.045);
      p.energy = Math.max(0, p.energy - 0.04);
      if (p.path.length && ++p.progress >= stride) {
        p.at = p.path.shift()!;
        p.progress = 0;
      }
    }
    if (m.group.some((p) => p.path.length)) return;
    for (const c of cells.values()) if (c.transit) delete c.transit;
    m.to.family.reserve(0);
    for (const p of m.group) {
      p.home = p.at;
      settled.set(p, now() + 12 * day);
      p.leaving = false;
      p.action = "Resting";
      m.to.people.push(p);
    }
    log(
      m.group.map((p) => p.name).join(", ") +
        (m.founding ? " founded " : " joined ") +
        m.to.name +
        ".",
    );
    move = undefined;
    next = now() + day * 4;
  }
  function tick() {
    for (const t of towns) t.tick();
    control.tick();
    if (control.rule || control.pending) {
      market.tick("Trade paused under foreign control.");
      return;
    }
    relations.tick(!!move || !!war.plan || !!market.pending);
    market.tick(
      move
        ? "Trade paused during migration."
        : war.plan
          ? "Trade paused during conflict."
          : "",
    );
    const returning = war.plan;
    war.tick();
    if (
      returning?.phase === "Returning" &&
      !war.plan &&
      war.owner === returning.from
    ) {
      control.victory(returning.from, returning.target);
    }
    if (move?.phase === "Traveling") {
      travel(move);
      return;
    }
    if (move) {
      const { group, from, to, founding } = move;
      if (
        group.some(
          (p) =>
            !p.health ||
            !from.people.includes(p) ||
            p.life.age >= p.life.lifespan - 1,
        ) ||
        from.people.filter(adult).length - group.filter(adult).length <
          (founding ? 2 : 3) ||
        group
          .filter(adult)
          .some((p) => household(from, p).some((q) => !group.includes(q))) ||
        residents(to).length + group.length > capacity ||
        (!founding && !residents(to).length) ||
        (founding && !canFound(group))
      )
        return cancel("The group reconsidered after changes at camp.");
      if (now() >= move.deadline) {
        if (move.phase === "Review") resolve(move, true);
        else return cancel("The group could not prepare in time.");
      }
      if (move?.phase === "Packing") depart(move);
    } else if (
      now() >= next &&
      !relations.pending &&
      !market.pending &&
      relations.state !== "Rivalry" &&
      now() % 120 === 0 &&
      now() % day >= 480 &&
      now() % day <= 1080
    ) {
      move = propose(towns[0], towns[1]) ?? propose(towns[1], towns[0]);
      if (move)
        log(
          move.group[0]!.name +
            " wants to " +
            (move.founding ? "found " : "join ") +
            move.to.name +
            ".",
        );
    }
  }
  return {
    towns,
    relations,
    market,
    war,
    control,
    records: shared.records,
    history,
    tick,
    resolve,
    get move() {
      return move;
    },
    get latest() {
      return latest;
    },
  };
}
