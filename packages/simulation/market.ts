import { day, type tribe } from "./tribe.ts";
import { adult } from "./families.ts";
import { goods, targets, type Good } from "./work.ts";
import type { diplomacy } from "./diplomacy.ts";
type Camp = ReturnType<typeof tribe> & { name: string };
type Proposal = { deadline: number; speakers: string[] };
const essential = (k: Good) => k === "food" || k === "water";
function reserve(t: Camp, k: Good) {
  if (essential(k)) return t.council.policy === "Reserves" ? 4 : 3;
  return t.council.policy === "Tools" && (k === "cord" || k === "tool") ? 2 : 1;
}
function speaker(t: Camp) {
  const living = t.people.filter(adult);
  return living.find((p) => p.name === t.council.office?.leader) ?? living[0];
}
function send(from: Camp, to: Camp, k: Good) {
  if (!from.camp.spend(k)) throw Error("Missing trade stock");
  to.camp.stock[k]++;
  to.camp.delivered[k]++;
}
export function market(
  towns: readonly [Camp, Camp],
  relations: ReturnType<typeof diplomacy>,
  connected: () => boolean,
) {
  const [a, b] = towns,
    now = () => a.minute;
  const history: string[] = [],
    wallet = new Map(towns.map((t) => [t, 0]));
  let pending: Proposal | undefined,
    next = 0,
    beads = false,
    swaps = 0,
    sales = 0,
    routeBlocked = false,
    reason = "Waiting for a trade partner.";
  const price = (k: Good) =>
    (k === "tool" ? 4 : k === "cord" ? 2 : 1) +
    (a.camp.stock[k] + b.camp.stock[k] < targets[k] ? 1 : 0);
  function record(text: string) {
    history.unshift("Day " + (1 + Math.floor(now() / day)) + " · " + text);
    if (history.length > 14) history.pop();
    for (const t of towns) t.society.record(now(), text);
  }
  function balance(t: Camp) {
    return wallet.get(t)!;
  }
  function resolve(plan: Proposal, allow: boolean) {
    if (!pending || pending !== plan) return;
    pending = undefined;
    if (
      !allow ||
      relations.state !== "Alliance" ||
      towns.some((t, i) => speaker(t)?.name !== plan.speakers[i])
    ) {
      next = now() + day * 4;
      record("The camps kept barter. They can reconsider in four days.");
      return;
    }
    beads = true;
    for (const t of towns) wallet.set(t, 10);
    record("Both camps adopted shell beads and received 10 each.");
  }
  function offers(seller: Camp, buyer: Camp) {
    return goods
      .filter(
        (k) =>
          seller.camp.stock[k] > reserve(seller, k) &&
          buyer.camp.stock[k] < reserve(buyer, k) &&
          seller.camp.stock[k] > buyer.camp.stock[k] + 1,
      )
      .map((k) => ({
        seller,
        buyer,
        k,
        cost: price(k),
        priority:
          (essential(k) ? 2 : 1) * (reserve(buyer, k) - buyer.camp.stock[k]),
      }))
      .sort((x, y) => y.priority - x.priority);
  }
  function exchange() {
    const left = offers(a, b),
      right = offers(b, a);
    if (beads) {
      const deal = [...left, ...right]
        .filter((o) => balance(o.buyer) >= o.cost)
        .sort(
          (x, y) =>
            y.priority - x.priority || balance(y.buyer) - balance(x.buyer),
        )[0];
      if (deal) {
        const { seller, buyer, k, cost } = deal;
        send(seller, buyer, k);
        wallet.set(seller, balance(seller) + cost);
        wallet.set(buyer, balance(buyer) - cost);
        sales++;
        record(
          buyer.name +
            " bought 1 " +
            k +
            " from " +
            seller.name +
            " for " +
            cost +
            (cost === 1 ? " bead." : " beads."),
        );
        return;
      }
    }
    const pair = left
      .flatMap((x) =>
        right.filter((y) => y.cost === x.cost).map((y) => ({ x, y })),
      )
      .sort(
        (p, q) => q.x.priority + q.y.priority - p.x.priority - p.y.priority,
      )[0];
    if (pair) {
      send(a, b, pair.x.k);
      send(b, a, pair.y.k);
      swaps++;
      record(
        a.name +
          " traded 1 " +
          pair.x.k +
          " for 1 " +
          pair.y.k +
          " from " +
          b.name +
          ".",
      );
    }
  }
  function tick(blocked: string) {
    const allied = relations.state === "Alliance";
    const active = towns.every(speaker);
    reason = !active
      ? "Both camps need an adult trader."
      : blocked
        ? blocked
        : relations.pending
          ? "Trade paused during negotiations."
          : !allied && relations.state !== "Mutual aid"
            ? "Trade requires mutual aid or an alliance."
            : "";
    if (pending) {
      if (reason || !allied) {
        pending = undefined;
        next = now() + day;
        record("Currency talks paused.");
      } else if (now() >= pending.deadline) resolve(pending, true);
    }
    if (reason || now() % day !== 960) return;
    routeBlocked = !connected();
    if (routeBlocked) {
      return;
    }
    exchange();
    if (!beads && !pending && allied && swaps >= 2 && now() >= next) {
      pending = {
        deadline: now() + 720,
        speakers: towns.map((t) => speaker(t)!.name),
      };
      record(pending.speakers.join(" and ") + " propose shell beads.");
    }
  }
  function report(t: Camp) {
    const other = t === a ? b : a;
    const need = goods.filter((k) => t.camp.stock[k] < reserve(t, k));
    const spare = goods.filter((k) => t.camp.stock[k] > reserve(t, k));
    return [
      beads
        ? "Treasury · " + balance(t) + " beads"
        : "Barter · Equal value only",
      reason ||
        (routeBlocked
          ? "The trade route is blocked. Next check at 16:00."
          : "Market opens daily at 16:00"),
      "Needs · " + (need.join(", ") || "None"),
      "Surplus · " + (spare.join(", ") || "None"),
      (beads ? "Prices in beads" : "Barter values") +
        " · " +
        goods.map((k) => k + " " + price(k)).join(" · "),
      beads ? "" : "Two swaps and an alliance unlock currency talks.",
      beads ? other.name + " · " + balance(other) + " beads" : "",
      swaps +
        (swaps === 1 ? " swap · " : " swaps · ") +
        sales +
        (sales === 1 ? " purchase" : " purchases"),
    ]
      .filter(Boolean)
      .join("\n");
  }
  return {
    tick,
    resolve,
    history,
    balance,
    price,
    report,
    get pending() {
      return pending;
    },
    get beads() {
      return beads;
    },
    get swaps() {
      return swaps;
    },
    get sales() {
      return sales;
    },
  };
}
