import { exchangeSite } from "./renaissance.ts";
import { salesTax } from "./iron.ts";
import data from "../../.generated/survival.json" with { type: "json" };
import {
  add,
  take,
  definition,
  distance,
  items,
  time,
  type Camp,
  type Building,
  type Lot,
} from "./survival.ts";
import { age, day, put } from "./town.ts";

export const ironGate = data.iron;
export const routes = data.routes as Record<
  string,
  { lead_days: number; vendor_batches_per_7_days: number }
>;
export const wholesale: Record<string, number> = {
  industrial_steel: 9,
  standardized_machine_part: 12,
};
export const contracts: Record<string, number> = {
  machine_part: 8,
  precision_steel_stock: 10,
  printed_book: 6,
};
export const prices: Record<string, number> = {
  copper_ore: 1,
  tin_ore: 1,
  fired_brick: 2,
  copper_ingot: 5,
  bronze_ingot: 9,
  bronze_jewelry: 16,
};
export function exchange() {
  return {
    issued: 0,
    allowance: 0,
    lastDay: -1,
    trades: 0,
    deliveries: 0,
    vendor: [] as Lot[],
    shipment: null as null | {
      id: string;
      stop: number;
      due: number;
      serial: number;
    },
    cart: null as Lot | null,
    cargo: [] as Lot[],
  };
}
function check(ok: unknown, msg: string): asserts ok {
  if (!ok) throw Error(msg);
}
export function marketOpen(s: Camp) {
  const e = s.exchange;
  if (e.lastDay === day(s)) return;
  const adults = 1 + s.town.people.filter((p) => age(s, p) >= 18).length;
  if (e.lastDay < 0) {
    e.allowance = 50 * adults;
    // One visiting merchant brings an opening purse and finite lots.
    for (const [id, n] of Object.entries({
      currency_token: 36,
      copper_ore: 6,
      tin_ore: 6,
      fired_brick: 4,
    }))
      e.vendor.push({
        id,
        n,
        uid: ++s.serial,
        hp: 10000,
        q: 3,
        until: Number.MAX_SAFE_INTEGER,
      });
  } else e.allowance += (day(s) - e.lastDay) * adults;
  e.lastDay = day(s);
}
export function mint(s: Camp, at: number) {
  const e = s.exchange;
  const b = s.sites.find(
    (b) => b.id === "treasury" && b.hp > 4000 && distance(b.i, at) <= 3,
  );
  check(
    b && e.allowance >= 12,
    "Need a working treasury and 12 available issue rights",
  );
  check(
    put(s, b, [
      {
        id: "currency_token",
        n: 12,
        q: 3,
        hp: 10000,
        until: Number.MAX_SAFE_INTEGER,
        uid: ++s.serial,
      },
    ]),
    "Treasury full",
  );
  e.allowance -= 12;
  e.issued += 12;
}
export function trade(s: Camp, at: number, id: string, buy: boolean) {
  check(
    !s.work &&
      s.bronze &&
      s.known.includes("B-V1") &&
      (Object.hasOwn(wholesale, id) ||
        Object.hasOwn(prices, id) ||
        Object.hasOwn(contracts, id)),
    "Study B-V1 and finish work first",
  );
  if (Object.hasOwn(wholesale, id)) {
    const market = s.sites.find(
      (b) =>
        b.id === "wholesale_market" && b.hp > 4000 && distance(b.i, at) <= 3,
    );
    check(
      s.industrial && market && s.known.includes("D-V2"),
      "Need wholesale market and D-V2",
    );
    take(s, { commercial_order_record: 1 });
    market.operated = true;
  } else if (Object.hasOwn(contracts, id)) exchangeSite(s, at).operated = true;
  else
    check(
      s.sites.some(
        (b) => b.id === "market" && b.hp > 4000 && distance(b.i, at) <= 3,
      ),
      "Stand near a working market",
    );
  const e = s.exchange,
    price = (prices[id] ?? wholesale[id] ?? contracts[id]!) + Number(buy);
  const give = buy ? "currency_token" : id,
    receive = buy ? id : "currency_token";
  const outgoing = take(s, { [give]: buy ? price : 1 });
  let need = buy ? 1 : price;
  for (const lot of e.vendor) {
    if (!need || lot.id !== receive) continue;
    const n = Math.min(need, lot.n);
    add(s, { [receive]: n }, lot.q);
    lot.n -= n;
    need -= n;
  }
  check(!need, buy ? "Merchant sold out" : "Merchant cannot pay");
  e.vendor = e.vendor.filter((l) => l.n);
  for (const l of outgoing) {
    const existing = e.vendor.find(
      (v) => v.id === give && v.q === l.q && v.n + l.n <= items[give]!.stack,
    );
    if (existing) existing.n += l.n;
    else e.vendor.push({ ...l, uid: ++s.serial });
  }
  salesTax(s, price, buy);
  e.trades++;
  time(s, 10);
}
export function cart(s: Camp, type: string, id: string, at: number) {
  const e = s.exchange;
  check(s.bronze && !s.work, "Finish work first");
  if (type === "hitch") {
    if (e.cart) {
      check(!e.cargo.length, "Unload first");
      add(s, { [e.cart.id]: 1 }, e.cart.q);
      s.bag.at(-1)!.hp = e.cart.hp;
      e.cart = null;
    } else {
      const vehicle =
        id === "heavy_wagon" && s.iron ? "heavy_wagon" : "handcart";
      e.cart = take(s, { [vehicle]: 1 })[0]!;
      check(e.cart.hp > 4000, "Cart damaged");
    }
  } else {
    check(e.cart && Object.hasOwn(items, id), "Hitch a cart first");
    if (type === "load") {
      check(
        !items[id]!.wear && e.cargo.length < 24,
        "Load up to 24 lots of supplies",
      );
      const n = Math.min(5, s.bag.find((l) => l.id === id)?.n ?? 0);
      check(n, "No stock");
      // take() removes spoiled lots and can replace the cargo array.
      const loaded = take(s, { [id]: n });
      e.cargo.push(...loaded.map((l) => ({ ...l, uid: ++s.serial })));
      check(
        e.cargo.length <= 24 &&
          e.cargo.reduce((g, l) => g + l.n * items[l.id]!.grams, 0) <=
            (e.cart.id === "heavy_wagon" ? 160000 : 80000),
        "Cart full",
      );
    } else {
      const l = e.cargo.find((l) => l.id === id);
      check(l, "No cargo");
      if (
        l.road !== undefined &&
        s.sites.some(
          (b) =>
            b.id === "freight_depot" &&
            b.hp > 4000 &&
            distance(b.i, at) <= 3 &&
            distance(l.road!, b.i) > 0,
        ) &&
        !s.evidence.includes("freight")
      )
        s.evidence.push("freight");
      add(s, { [id]: l.n }, l.q, l.until);
      e.cargo.splice(e.cargo.indexOf(l), 1);
    }
  }
  time(s, 3);
}
export function available(s: Camp, id: string) {
  return (
    routes[id]!.vendor_batches_per_7_days -
    (s.used[id + ":" + Math.floor(day(s) / 7)] ?? 0)
  );
}
export function dispatch(s: Camp, id: string, b: Building, commit: boolean) {
  const e = s.exchange;
  check(
    !e.shipment && available(s, id) > 0 && b.hp > 4000,
    "Route busy, damaged or out of stock this week",
  );
  if (!commit) return;
  const key = id + ":" + Math.floor(day(s) / 7);
  s.used[key] = (s.used[key] ?? 0) + 1;
  e.shipment = {
    id,
    stop: b.i,
    due: s.minute + 1440 * routes[id]!.lead_days,
    serial: ++s.serial,
  };
}
export function collect(s: Camp, b?: Building) {
  const e = s.exchange,
    o = e.shipment;
  check(
    !s.work &&
      o &&
      b?.i === o.stop &&
      b.id === definition(o.id).station &&
      b.hp > 4000 &&
      s.minute >= o.due,
    "Wait for delivery at the original working stop",
  );
  add(s, definition(o.id).output);
  e.deliveries++;
  e.shipment = null;
}
export function ironProjects(s: Camp) {
  const needed = new Set<string>();
  function visit(id: string) {
    if (needed.has(id)) return;
    needed.add(id);
    definition(id).requires.forEach(visit);
  }
  ironGate.direct_technology_ids.forEach(visit);
  return [...needed].filter((id) => !s.known.includes(id));
}
export function ironEvidence(s: Camp) {
  const live = s.sites.filter((b) => b.hp > 4000);
  const homes = live.filter((b) =>
    ["permanent_house", "multiroom_home"].includes(b.id),
  );
  return [
    live.some((b) => b.id === "bronze_furnace" && b.operated),
    live
      .filter((b) =>
        [
          "food_store",
          "granary",
          "communal_store",
          "preservation_store",
          "warehouse",
        ].includes(b.id),
      )
      .flatMap((b) => s.town.stock[b.i] ?? [])
      .reduce(
        (v, l) => v + (l.until > s.minute + 2880 ? l.n * items[l.id]!.food : 0),
        0,
      ) >=
      100000 * (s.town.people.length + 1),
    s.exchange.deliveries > 0,
    live.some(
      (b) =>
        b.operated &&
        Object.hasOwn(data.stores, b.id) &&
        s.town.people.some(
          (p) => p.skills.haul || p.skills.gather || p.skills.farm,
        ),
    ),
    homes.reduce((v, b) => v + (b.id === "multiroom_home" ? 6 : 4), 0) >=
      s.town.people.length + 1 &&
      s.town.people.every((p) => homes.some((b) => b.i === p.home)),
  ];
}
