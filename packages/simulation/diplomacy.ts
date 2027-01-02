import { adult } from "./families.ts";
import { trust } from "./social.ts";
import { day, type tribe } from "./tribe.ts";

type Town = ReturnType<typeof tribe> & { name: string };
type Proposal = {
  kind: keyof typeof terms;
  speakers: string[];
  reason: string;
  deadline: number;
};
export const terms = {
  "Mutual aid":
    "For five days, share one spare food and water portion each day when the other camp has none. Keep at least two of each.",
  Alliance:
    "Share up to two spare portions of each supply daily when neighbors run low. Keep at least two of each. Either camp can withdraw.",
  Rivalry: "End cooperation and suspend new moves between camps until a truce.",
  Truce: "Reopen migration and return to neutral relations.",
  Withdrawal:
    "End the agreement and stop sharing supplies. Migration stays open.",
};
export function diplomacy(towns: readonly [Town, Town]) {
  let state: "Neutral" | "Mutual aid" | "Alliance" | "Rivalry" = "Neutral",
    pending: Proposal | undefined;
  let established = 0,
    next = 0,
    expires = 0,
    contact = false;
  const opinions = [0, 0],
    history: string[] = [];
  const now = () => towns[0].minute;
  function record(text: string) {
    history.unshift("Day " + (1 + Math.floor(now() / day)) + " · " + text);
    if (history.length > 16) history.pop();
    for (const t of towns) t.society.record(now(), text);
  }
  function representative(t: Town) {
    const adults = t.people.filter(adult);
    return adults.find((p) => p.name === t.council.office?.leader) ?? adults[0];
  }
  function resolve(plan: Proposal, allow: boolean) {
    if (!pending || pending !== plan) return;
    pending = undefined;
    next = now() + 2 * day;
    if (
      !allow ||
      towns.some((t, i) => representative(t)?.name !== plan.speakers[i])
    ) {
      record(
        plan.kind +
          (allow
            ? " canceled after a change of speaker."
            : " put on hold at your request."),
      );
      return;
    }
    state =
      plan.kind === "Withdrawal" || plan.kind === "Truce"
        ? "Neutral"
        : plan.kind;
    expires = state === "Mutual aid" ? now() + 5 * day : 0;
    if (plan.kind === "Truce") opinions.fill(0);
    record(plan.speakers.join(" and ") + " · " + plan.kind + " took effect.");
  }
  function share() {
    const allied = state === "Alliance";
    for (const [i, t] of towns.entries()) {
      const other = towns[1 - i]!;
      for (const k of ["food", "water"] as const) {
        const amount = Math.min(
          t.camp.stock[k] - 2,
          (allied ? 2 : 1) - other.camp.stock[k],
        );
        if (amount > 0 && t.camp.spend(k, amount)) {
          other.camp.stock[k] += amount;
          other.camp.delivered[k] += amount;
          opinions[1 - i] = Math.min(100, opinions[1 - i]! + 5);
          record(
            t.name + " sent " + amount + " " + k + " to " + other.name + ".",
          );
        }
      }
    }
  }
  function tick(moving: boolean) {
    if (towns.some((t) => !t.people.some((p) => p.health > 0))) {
      if (contact) {
        contact = false;
        pending = undefined;
        state = "Neutral";
        expires = 0;
        opinions.fill(0);
        record("Contact lost. Agreements ended.");
      }
      return;
    }
    if (!contact) {
      contact = true;
      established = now();
      next = now() + 120;
      record("Alder Bend and Pine Reach made contact.");
    }
    if (pending && now() >= pending.deadline) resolve(pending, true);
    if (expires && now() >= expires) {
      if (pending?.kind === "Withdrawal" || pending?.kind === "Alliance")
        pending = undefined;
      expires = 0;
      state = "Neutral";
      record("The mutual aid treaty expired.");
    }
    if (now() - established >= day && now() % day === 720) {
      if (state === "Mutual aid" || state === "Alliance") share();
      towns.forEach((t, i) => {
        const other = towns[1 - i]!;
        const speaker = representative(t);
        const friendly =
          speaker &&
          other.people.some((p) => adult(p) && trust(speaker, p) >= 12);
        const strain = (["food", "water"] as const).reduce(
          (sum, k) =>
            sum +
            (t.camp.stock[k] === 0 ? (other.camp.stock[k] >= 3 ? 12 : 5) : 0),
          0,
        );
        const change =
          (friendly ? 9 : 4) - strain + (state === "Rivalry" ? 4 : 0);
        opinions[i] = Math.min(100, Math.max(-100, opinions[i]! + change));
      });
    }
    if (pending || moving || now() < next || now() % 60) return;
    const a = representative(towns[0]),
      b = representative(towns[1]);
    if (!a || !b) return;
    const low = Math.min(...opinions);
    let kind: Proposal["kind"];
    if (state === "Rivalry") {
      if (low < 0) return;
      kind = "Truce";
    } else if (low <= -15) kind = "Rivalry";
    else if (state !== "Neutral" && low <= -10) kind = "Withdrawal";
    else if (state === "Mutual aid" && low >= 15) kind = "Alliance";
    else if (state === "Neutral" && low >= -5) kind = "Mutual aid";
    else return;
    const reason =
      kind === "Rivalry" || kind === "Withdrawal"
        ? towns[opinions.indexOf(low)]!.name +
          " has lost trust after repeated shortages."
        : kind === "Truce"
          ? "Both camps are ready to reopen their borders."
          : kind === "Alliance"
            ? "Both communities trust each other enough for lasting cooperation."
            : "The camps could help each other through shortages.";
    pending = {
      kind,
      reason,
      speakers: [a.name, b.name],
      deadline: now() + 720,
    };
    record(a.name + " and " + b.name + " are discussing " + kind + ".");
  }
  return {
    tick,
    resolve,
    history,
    restore() {
      state = "Neutral";
      opinions.fill(0);
      pending = undefined;
      expires = 0;
      next = now() + day;
      record("Independent relations restored.");
    },
    get opinions() {
      return [...opinions];
    },
    get state() {
      return state;
    },
    get pending() {
      return pending;
    },
    get contact() {
      return contact;
    },
    get expires() {
      return expires;
    },
  };
}
