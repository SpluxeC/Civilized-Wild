import { adult } from "./families.ts";
import { day, type tribe } from "./tribe.ts";
import type { diplomacy } from "./diplomacy.ts";

type Camp = ReturnType<typeof tribe> & { name: string };
type Rule = {
  ruler: Camp;
  subject: Camp;
  phase: "Occupied" | "Annexed";
  review: number;
};
type Decision = {
  kind: "Occupation" | "Annexation" | "Independence";
  ruler: Camp;
  subject: Camp;
  deadline: number;
};
const adults = (t: Camp) => t.people.filter(adult).length;
const inhabited = (t: Camp) => t.people.some((p) => p.health > 0);
export function conquest(
  towns: readonly [Camp, Camp],
  relations: ReturnType<typeof diplomacy>,
) {
  const history: string[] = [],
    settled = new Set(towns.filter(inhabited)),
    ruins = new Set<Camp>();
  const now = () => towns[0].minute;
  let rule: Rule | undefined, pending: Decision | undefined;
  function record(text: string) {
    history.unshift("Day " + (1 + Math.floor(now() / day)) + " · " + text);
    if (history.length > 16) history.pop();
    for (const t of towns) if (inhabited(t)) t.society.record(now(), text);
  }
  function propose(kind: Decision["kind"], ruler: Camp, subject: Camp) {
    pending = { kind, ruler, subject, deadline: now() + day / 2 };
    record(
      kind === "Independence"
        ? subject.name + " seeks independence."
        : ruler.name +
            " proposes " +
            kind.toLowerCase() +
            " of " +
            subject.name +
            ".",
    );
  }
  function victory(ruler: Camp, subject: Camp) {
    if (
      !rule &&
      !pending &&
      adults(ruler) >= 3 &&
      adults(ruler) > adults(subject) &&
      inhabited(subject)
    )
      propose("Occupation", ruler, subject);
  }
  function release() {
    if (!rule) return;
    const { subject } = rule;
    subject.council.setAuthority();
    pending = undefined;
    rule = undefined;
    relations.restore();
    if (inhabited(subject)) record(subject.name + " regained independence.");
  }
  function strong(subject: Camp, ruler: Camp) {
    return adults(subject) >= 3 && adults(subject) >= adults(ruler);
  }
  function resolve(plan: Decision, accept: boolean) {
    if (!pending || pending !== plan) return;
    pending = undefined;
    const { ruler, subject, kind } = plan;
    if (kind === "Occupation") {
      if (
        !accept ||
        adults(ruler) < 3 ||
        !inhabited(subject) ||
        adults(ruler) <= adults(subject)
      ) {
        record(
          ruler.name +
            " withdrew its claim. " +
            subject.name +
            " remains independent.",
        );
        return;
      }
      rule = { ruler, subject, phase: "Occupied", review: now() + 2 * day };
      subject.council.setAuthority(ruler.council);
      record(
        ruler.name +
          " occupied " +
          subject.name +
          ". Local elections are suspended.",
      );
    } else if (rule) {
      if (kind === "Independence") {
        if (accept) release();
        else {
          rule.review = now() + 3 * day;
          record(subject.name + " postponed its bid for independence.");
        }
      } else if (!accept || strong(subject, ruler)) release();
      else {
        rule.phase = "Annexed";
        rule.review = now() + 3 * day;
        record(
          subject.name +
            "’s independent government collapsed. " +
            ruler.name +
            " annexed the settlement.",
        );
      }
    }
  }
  function tick() {
    for (const t of towns) {
      if (inhabited(t)) {
        settled.add(t);
        if (ruins.delete(t)) record(t.name + " was resettled.");
      } else if (settled.delete(t)) {
        ruins.add(t);
        record(t.name + " collapsed. No residents remain.");
      }
    }
    if (rule && (!inhabited(rule.subject) || adults(rule.ruler) < 2)) release();
    if (pending) {
      if (!inhabited(pending.subject) || !inhabited(pending.ruler))
        pending = undefined;
      else if (now() >= pending.deadline) resolve(pending, true);
    }
    if (!rule) return;
    const { subject, ruler } = rule;
    if (now() % day === 720) {
      const bank = subject.camp.stock;
      const k = bank.water > bank.food ? "water" : "food";
      if (bank[k] > 3 && subject.camp.spend(k)) {
        ruler.camp.stock[k]++;
        ruler.camp.delivered[k]++;
        record(
          subject.name + " paid 1 " + k + " in tribute to " + ruler.name + ".",
        );
      }
    }
    if (!pending && now() >= rule.review) {
      if (strong(subject, ruler)) propose("Independence", ruler, subject);
      else if (rule.phase === "Occupied") propose("Annexation", ruler, subject);
      else rule.review = now() + day;
    }
  }
  return {
    tick,
    resolve,
    victory,
    history,
    ruins,
    get pending() {
      return pending;
    },
    get rule() {
      return rule;
    },
  };
}
