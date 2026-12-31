import data from "../../.generated/survival.json" with { type: "json" };
import {
  type Camp,
  type Building,
  type Lot,
  definition,
  take,
  time,
  items,
} from "./survival.ts";
import { age, path } from "./town.ts";

export const medievalGate = data.medieval,
  services = data.services;
export function civic() {
  return {
    rates: { income: 10, sales: 5, profit: 15, property: 1 },
    chartered: false,
    receipts: 0,
    expenses: 0,
    arrears: 0,
    fraction: 0,
    collected: 0,
    budget: 0,
    gross: 0,
    income: 0,
    sales: 0,
    salesRemainder: 0,
    purses: {} as Record<number, number>,
    withholding: {} as Record<number, number>,
    visits: {} as Record<number, number>,
    day: 0,
  };
}
function check(ok: unknown, msg: string): asserts ok {
  if (!ok) throw Error(msg);
}
export function medievalProjects(s: Camp) {
  const needed = new Set<string>();
  function visit(id: string) {
    if (!needed.has(id)) {
      needed.add(id);
      definition(id).requires.forEach(visit);
    }
  }
  medievalGate.direct_technology_ids.forEach(visit);
  return [...needed].filter((id) => !s.known.includes(id));
}
export function medievalEvidence(s: Camp) {
  const active = (...ids: string[]) =>
    s.sites.some((b) => ids.includes(b.id) && b.hp > 4000 && b.operated);
  return [
    active("iron_furnace") && s.evidence.includes("ironTool"),
    active("clinic", "public_washhouse"),
    active("paved_road", "bridge"),
    active(
      "register_office",
      "municipal_hall",
      "treasury_office",
      "trade_office",
      "community_reserve_office",
    ) || s.evidence.includes("registered"),
    (s.used.processed ?? 0) >= 2 && active("smokehouse", "communal_kitchen"),
  ];
}
export function production(s: Camp, id: string, b: Building | undefined) {
  if (
    [
      "r_iron_axe",
      "r_iron_pick",
      "r_iron_knife",
      "r_iron_hoe",
      "r_iron_sickle",
    ].includes(id) &&
    !s.evidence.includes("ironTool")
  )
    s.evidence.push("ironTool");
  if (["r_smoked_food", "r_dry_ration"].includes(id))
    s.used.processed = (s.used.processed ?? 0) + 1;
  if (b && ["r_iron_ingot", "r_smoked_food", "r_dry_ration"].includes(id))
    b.operated = true;
}
// Whole tokens settle only after the accumulated fraction reaches one coin.
export function salesTax(s: Camp, price: number, buy: boolean) {
  if (!s.iron || !s.known.includes("I-V2")) return;
  const c = s.civic;
  if (c.chartered) {
    if (buy) c.expenses += price;
    else c.receipts += price;
  }
  const due = c.salesRemainder + price * c.rates.sales,
    n = Math.floor(due / 100);
  if (n) take(s, { currency_token: n });
  c.salesRemainder = due % 100;
  c.sales += n;
  c.budget += n;
}
import { draw, route } from "./industrial.ts";
import { servicePower } from "./mechanized.ts";
export const supplies: Record<string, Record<string, number>> = {
  community_clinic: { clinic_supply_pack: 1, water: 1 },
  recreation_hall: { prepared_meal_batch: 1 },
  civic_hall: { written_tablet: 1 },
  drainage_works: { water: 1 },
  administration_hall: { policy_register: 1 },
  guild_hall: { training_reference: 1 },
  relief_distribution_point: { meal_service_crate: 1, prepared_meal_batch: 1 },
  arbitration_room: { civic_mediation_register: 1 },
  learning_hall: { training_reference: 1 },
  health_office: { public_health_record: 1 },
  water_treatment_basin: { filter_medium: 1, water: 1 },
  emergency_depot: { emergency_supply_kit: 1 },
  passenger_dispatch_office: { passenger_schedule: 1 },
  accounting_office: { commercial_ledger: 1 },
  community_service_office: { contribution_record: 1 },
  municipal_office: { municipal_policy_plan: 1 },
  academy: { research_journal: 1 },
  public_washhouse: { water: 1, hygiene_supply: 1 },
  clinic: { water: 1, treatment_kit: 1 },
  municipal_hall: { written_tablet: 1 },
  register_office: { household_register: 1 },
  treasury_office: { budget_ledger: 1 },
  trade_office: { business_charter: 1 },
  modern_hospital: { modern_clinical_supply: 1 },
  outpatient_clinic: { modern_clinical_supply: 1 },
  modern_water_reuse_plant: { advanced_water_filter: 1, water: 2 },
  emergency_operations_center: { modern_emergency_supply: 1 },
  district_service_center: { digital_service_record: 1 },
  digital_administration_office: { digital_service_record: 1 },
  university: { modern_research_reference: 1 },
  vocational_campus: { advanced_training_kit: 1 },
  urban_planning_office: { public_planning_register: 1 },
  regional_administration_center: { regional_service_record: 1 },
  community_planning_center: { community_consultation_register: 1 },
  municipal_treatment_works: { water: 2, municipal_filter_media: 1 },
  ambulance_station: { packaged_medical_supply: 1, refined_transport_fuel: 1 },
  recreation_grounds: { worker_amenity_supply: 1 },
  applied_engineering_laboratory: { technical_study_material: 1 },
  municipal_service_office: { public_service_plan: 1 },
  bank: { bank_account_ledger: 1 },
  technical_college: { technical_study_material: 1 },
  pumping_station: { water: 2 },
  sanitation_works: { sanitation_service_record: 1 },
  hospital: { hospital_medical_kit: 1 },
  fire_service_station: { water: 2 },
  labor_office: { employment_ledger: 1 },
  utility_office: { utility_plan: 1 },
  safety_service_station: { inspection_register: 1 },
  worker_recreation_center: { worker_amenity_supply: 1 },
  industrial_research_institute: { research_journal: 1 },
  community_reserve_office: { mutual_aid_register: 1 },
  school: { learning_text: 1 },
};
export const wage = (r: (typeof services)[number]) =>
  Math.ceil(
    (r.worker_minutes_per_unit * r.nominal_wage_cents_per_worker_hour) / 6000,
  );
export const visitKey = (b: Building, role: string) =>
  b.id === "modern_hospital" && role === "inpatient_bed"
    ? 32768 + b.i
    : b.id === "civic_hall" && role === "administration"
      ? 16384 + b.i
      : b.i;
export function serve(
  s: Camp,
  b: Building | undefined,
  person?: number,
  role?: string,
) {
  const r = services.find(
    (r) => r.facility_id === b?.id && (!role || role === r.category),
  );
  check(
    s.iron &&
      !s.work &&
      b &&
      b.hp > 4000 &&
      r &&
      (r.age !== "Digital" || s.digital) &&
      (r.age !== "Mechanized" || s.mechanized) &&
      (r.age !== "Industrial" || s.industrial) &&
      (r.age !== "Renaissance" || s.renaissance) &&
      (r.age !== "Medieval" || s.medieval) &&
      s.known.includes(r.unlock) &&
      s.known.includes("B-V1"),
    "Select a working service near you with currency unlocked",
  );
  const p = s.town.people.find((p) => p.id === person),
    c = s.civic;
  check(
    p &&
      !p.retired &&
      !p.hungry &&
      !s.studies.some((t) => t.worker === p.id && t.remaining) &&
      !p.order &&
      age(s, p) >= 18 &&
      age(s, p) < 65,
    "Choose a fed, free adult",
  );
  const walk = path(s, p.at, b.i);
  check(walk, "Facility unreachable");
  const connected =
    s.mechanized &&
    s.sites.some(
      (x) =>
        x.id === "telephone_exchange" &&
        (x.servedUntil ?? 0) > s.minute &&
        route(s, x, b, "telephone_line") < Infinity,
    );
  const minutes =
    walk.length + Math.ceil(r.worker_minutes_per_unit * (connected ? 0.9 : 1));
  check(
    p.worked + minutes <= 600 && (s.minute % 1440) + minutes < 1440,
    "Insufficient shift time today",
  );
  const key = visitKey(b, r.category);
  const used = c.visits[key] ?? 0;
  check(used < r.nominal_units_per_day, "Daily service capacity exhausted");
  const pay = wage(r);
  check(c.budget >= pay, "Fund the full wage first");
  c.budget -= pay;
  take(s, supplies[b.id]!);
  if (b.id === "pumping_station") draw(s, b, 3);
  time(s, minutes);
  if (r.age === "Digital") {
    draw(s, b, 3, true, true);
    if (r.category === "education")
      p.skills.research = (p.skills.research ?? 0) + 1;
    if (r.category === "inpatient_bed")
      s.health = Math.min(50000, s.health + 8000);
  }
  if (s.digital && r.category === "water")
    b.waste = Math.min(40, (b.waste ?? 0) + 2);
  if (r.age === "Mechanized") servicePower(s, b);
  if (r.age === "Digital" || r.age === "Industrial" || r.age === "Mechanized") {
    b.staff = p.id;
    b.servedUntil = s.minute + 1440;
    if (b.id === "sanitation_works")
      s.pollution = Math.max(
        0,
        s.pollution -
          (s.sites.some(
            (x) =>
              x.id === "pumping_station" &&
              route(s, b, x, "sewer_network") < Infinity,
          )
            ? 16
            : 8),
      );
    if (
      [
        "industrial_research_institute",
        "technical_college",
        "applied_engineering_laboratory",
      ].includes(b.id)
    )
      p.skills.research = (p.skills.research ?? 0) + 1;
  }
  check(b.hp > 4000, "Repair this facility");
  p.worked += minutes;
  p.at = walk.at(-1) ?? p.at;
  p.skills[b.id] = (p.skills[b.id] ?? 0) + 1;
  payWorker(s, p.id, pay);
  c.visits[key] = used + 1;
  if (r.category === "education" && b.id === "academy") {
    b.studied = true;
    p.skills.research = (p.skills.research ?? 0) + 1;
  }
  if (r.category === "water" || r.category === "emergency_response")
    s.health = Math.min(50000, s.health + 2000);
  if (r.category === "dispatch") p.skills.haul = (p.skills.haul ?? 0) + 1;
  if (r.category === "administration") b.sessions = (b.sessions ?? 0) + 1;
  if (r.category === "recreation" || r.category === "public_service")
    p.trust = Math.min(100, p.trust + 1);
  if (r.category === "training" || b.id === "learning_hall")
    p.skills.haul = (p.skills.haul ?? 0) + 1;
  if (r.category === "wastewater") s.health = Math.min(50000, s.health + 1000);
  b.operated = true;
  if (r.category === "healthcare" || b.id === "public_washhouse")
    s.health = Math.min(
      50000,
      s.health + (r.category === "healthcare" ? 12000 : 3000),
    );
  if (b.id === "school") p.skills.gather = (p.skills.gather ?? 0) + 1;
  if (r.category === "administration") p.trust = Math.min(100, p.trust + 1);
}
// Keep the two reservations separate so cancellation can return each lot to its source.
export function reserve(
  s: Camp,
  cost: Record<string, number>,
  construction: boolean,
) {
  const freight: Lot[] = [],
    remaining = { ...cost };
  if (construction && s.iron && s.exchange.cart) {
    for (const l of s.exchange.cargo) {
      const n = Math.min(l.n, remaining[l.id] ?? 0);
      if (!n) continue;
      freight.push({ ...l, n });
      l.n -= n;
      remaining[l.id]! -= n;
      if (!remaining[l.id]) delete remaining[l.id];
    }
    s.exchange.cargo = s.exchange.cargo.filter((l) => l.n);
  }
  return { held: take(s, remaining), freight };
}
export function returnFreight(s: Camp, freight: Lot[]) {
  for (const l of freight)
    if (l.until > s.minute) {
      const original = s.exchange.cargo.find((o) => o.uid === l.uid);
      if (original) original.n += l.n;
      else s.exchange.cargo.push(l);
    }
}
export function travel(s: Camp, at: number) {
  const road = s.sites.find(
    (b) =>
      [
        "engineered_road",
        "paved_road",
        "bridge",
        "stone_arch_bridge",
        "road_junction",
      ].includes(b.id) &&
      b.hp > 4000 &&
      b.tiles.includes(at),
  );
  if (
    road &&
    s.exchange.cargo.some(
      (l) => l.until > s.minute && l.n * items[l.id]!.grams > 0,
    )
  )
    road.operated = true;
  if (road?.id === "engineered_road")
    for (const l of s.exchange.cargo) l.road = at;
  return !!road;
}

// Chartered market stalls use cash accounting. Unpaid assessments never fund wages.
export const ceilings = { income: 35, sales: 20, profit: 35, property: 3 };
export function administration(
  s: Camp,
  b: Building | undefined,
  type: string,
  id: string,
) {
  const c = s.civic;
  check(s.iron && !s.work && b && b.hp > 4000, "Stand near a working office");
  if (type === "charter") {
    check(
      s.known.includes("I-V3") && b.id === "trade_office" && !c.chartered,
      "Register one business at a trade office",
    );
    take(s, { business_charter: 1 });
    c.chartered = true;
    return;
  }
  check(
    s.known.includes("I-V2") && b.id === "treasury_office",
    "Research I-V2 and visit a treasury office",
  );
  if (type === "settle") {
    const n = Math.min(
      c.arrears,
      s.bag.reduce((v, l) => v + (l.id === "currency_token" ? l.n : 0), 0),
    );
    check(n > 0, "No outstanding tax or no coins in pack");
    take(s, { currency_token: n });
    c.arrears -= n;
    c.budget += n;
    c.collected += n;
    return;
  }
  check(Object.hasOwn(ceilings, id), "Unknown tax");
  const k = id as keyof typeof ceilings;
  const next = c.rates[k] + (k === "property" ? 1 : 5);
  c.rates[k] = next > ceilings[k] ? 0 : next;
}
export function closeSeason(s: Camp) {
  const c = s.civic;
  if (!c.chartered || !s.known.includes("I-V2")) return;
  const property =
    s.sites.filter(
      (b) =>
        b.hp > 4000 &&
        ["market", "covered_market_stall", "trading_post"].includes(b.id),
    ).length * 100;
  const due =
    c.fraction +
    Math.max(0, c.receipts - c.expenses) * c.rates.profit +
    property * c.rates.property;
  c.arrears += Math.floor(due / 100);
  c.fraction = due % 100;
  c.receipts = 0;
  c.expenses = 0;
}

export function payWorker(s: Camp, worker: number, pay: number) {
  const c = s.civic;
  const due =
      (c.withholding[worker] ?? 0) +
      (s.known.includes("I-V2") ? pay * c.rates.income : 0),
    tax = Math.floor(due / 100);
  c.withholding[worker] = due % 100;
  c.income += tax;
  c.budget += tax;
  c.gross += pay;
  c.purses[worker] = (c.purses[worker] ?? 0) + pay - tax;
}
