import type { Person, Resource } from "./tribe.ts";
import { x, z } from "./world.ts";

// A lower trust threshold means more willingness to part with a spare portion.
const profiles = [
  { trait: "Outgoing", delay: 85, trust: 12 },
  { trait: "Generous", delay: 135, trust: -25 },
  { trait: "Reserved", delay: 310, trust: 22 },
  { trait: "Cautious", delay: 210, trust: 30 },
  { trait: "Peacemaker", delay: 125, trust: 5 },
];
export function personality(index: number) {
  return {
    ...profiles[index]!,
    bonds: new Map<string, number>(),
    nextTalk: 0,
    nextGift: 0,
    facing: undefined as number | undefined,
    partner: "",
    memory: "",
  };
}
function nearby(a: Person, b: Person) {
  return (
    a !== b &&
    b.health > 0 &&
    !b.path.length &&
    b.action === "Resting" &&
    Math.max(Math.abs(x(a.at) - x(b.at)), Math.abs(z(a.at) - z(b.at))) === 1
  );
}
export function trust(a: Person, b: Person) {
  return a.social.bonds.get(b.name) ?? 0;
}
export function relation(score: number) {
  return score < 0
    ? "Wary"
    : score >= 55
      ? "Close friend"
      : score >= 24
        ? "Friend"
        : score > 0
          ? "Familiar"
          : "New";
}
export function community(people: Person[]) {
  const stories = new Set<string>(),
    givers = new Set<string>();
  const events: { minute: number; text: string }[] = [];
  function record(minute: number, text: string) {
    events.unshift({ minute, text });
    if (events.length > 15) events.pop();
  }
  function bond(a: Person, b: Person, delta: number) {
    const before = trust(a, b),
      after = Math.max(-100, Math.min(100, before + delta));
    a.social.bonds.set(b.name, after);
  }
  function remember(a: Person, b: Person, minute: number, text: string) {
    a.social.memory = b.social.memory = text;
    record(minute, text);
  }
  function request(p: Person, kind: Resource, minute: number) {
    if (!p.health || p.path.length || p.bag[kind] || p[kind] > 55) return false;
    const donor = people
      .filter(
        (q) =>
          nearby(p, q) &&
          q.bag[kind] > 0 &&
          q[kind] > 65 &&
          minute >= q.social.nextGift &&
          (p[kind] < 20 ||
            trust(q, p) + (givers.size >= 3 ? 12 : 0) >= q.social.trust),
      )
      .sort((a, b) => trust(b, p) - trust(a, p))[0];
    if (!donor) return false;
    donor.bag[kind]--;
    p.bag[kind]++;
    donor.social.nextGift = minute + 180;
    bond(p, donor, 18);
    bond(donor, p, 6);
    remember(
      donor,
      p,
      minute,
      donor.name + " shared " + kind + " with " + p.name + ".",
    );
    if (!givers.has(donor.name) && givers.size === 2)
      record(minute, "Sharing spare portions became a camp custom.");
    givers.add(donor.name);
    return true;
  }
  function talk(minute: number) {
    const time = minute % 1440;
    // Small daily drift keeps old friendships from remaining permanent.
    if (time === 0)
      for (const a of people)
        for (const [name, score] of a.social.bonds) {
          if (score > 0) a.social.bonds.set(name, Math.max(0, score - 4));
        }
    if (time < 360 || time >= 1230) return;
    const ready = (p: Person) =>
      p.health > 0 &&
      p.action === "Resting" &&
      !p.path.length &&
      p.social.nextTalk <= minute &&
      Math.min(p.water, p.food) > 59 &&
      p.energy > 20;
    for (const a of people) {
      if (!ready(a)) continue;
      const options = people.filter((b) => ready(b) && nearby(a, b));
      // Friends seek each other out. A peacemaker approaches strained ties first.
      const preference = (b: Person) =>
        a.social.trait === "Peacemaker" ? -trust(a, b) : trust(a, b);
      const b = options.sort((u, v) => preference(v) - preference(u))[0];
      if (!b) continue;
      const pair = [a, b];
      const friction =
        pair.some((p) => p.social.trait === "Cautious") &&
        pair.some((p) => p.social.trait === "Generous") &&
        pair.some((p) => !p.bag.food || !p.bag.water) &&
        trust(a, b) >= 0 &&
        trust(b, a) >= 0;
      const reconcile = !friction && (trust(a, b) < 0 || trust(b, a) < 0);
      for (const p of pair) {
        const other = p === a ? b : a;
        p.action = friction
          ? "Arguing"
          : reconcile
            ? "Making peace"
            : "Talking";
        p.remaining = 24;
        p.social.facing = other.at;
        p.social.partner = other.name;
        p.social.nextTalk = minute + p.social.delay;
        bond(
          p,
          other,
          friction
            ? -16
            : reconcile
              ? 20
              : Math.max(
                  1,
                  Math.round(
                    (stories.size >= 3 ? 9 : 7) * (1 - trust(p, other) / 55),
                  ),
                ),
        );
      }
      const names = a.name + " and " + b.name;
      remember(
        a,
        b,
        minute,
        friction
          ? names + " argued over keeping supplies."
          : reconcile
            ? names + " made peace."
            : a.name + " told " + b.name + " a story.",
      );
      if (!friction && !reconcile) {
        if (!stories.has(a.name) && stories.size === 2)
          record(minute, "Storytelling became a camp custom.");
        stories.add(a.name);
      }
    }
  }
  return {
    record,
    request,
    talk,
    events,
    get customs() {
      return [
        stories.size >= 3 ? "Storytelling" : "",
        givers.size >= 3 ? "Sharing" : "",
      ].filter(Boolean);
    },
  };
}
