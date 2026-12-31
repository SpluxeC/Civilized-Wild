import { civic } from "./iron.ts";
import { exchange, routes } from "./bronze.ts";
import { z } from "zod";
import { definition, items, type Camp } from "./survival.ts";
const int = z.int(),
  n = int.nonnegative(),
  tile = n.max(16383),
  tiles = z.array(tile).max(16384);
const label = z
  .string()
  .max(256)
  .regex(/^[^<>&]*$/);
const id = z
  .string()
  .regex(/^[a-zA-Z0-9_:-]{1,64}$/)
  .refine((k) => !(k in Object.prototype));
const item = id.refine((k) => Object.hasOwn(items, k));
const lot = z.strictObject({
  id: item,
  n: n.positive(),
  until: n,
  q: n,
  hp: n,
  uid: n,
  road: tile.optional(),
});
const lots = z.array(lot);
const counts = z.record(id, n);
const order = z.strictObject({
  role: z.enum(["haul", "farm", "gather"]),
  source: tile,
  dest: tile,
  item: z.union([item, z.literal("")]),
  priority: n,
  via: tiles,
  back: tiles,
  fieldRoute: tiles.optional(),
  irrigation: lot.optional(),
  cargo: lots,
  remaining: n,
});
const person = z.strictObject({
  id: n,
  name: label,
  born: int,
  family: n,
  home: tile,
  at: tile,
  skills: counts,
  worked: n,
  trust: n,
  hungry: z.boolean(),
  order: order.optional(),
  retired: z.boolean().optional(),
});
const offer = z.strictObject({
  id: n,
  names: z.array(label).min(1).max(2),
  expires: n,
  consent: z.boolean(),
  path: tiles.optional(),
  home: tile.optional(),
  at: int.min(-1).max(16383),
});
const address = z
  .string()
  .regex(/^\d{1,5}$/)
  .refine((k) => Number(k) < 16384);
const town = z.strictObject({
  people: z.array(person),
  next: n,
  eligible: n,
  again: n,
  offer: offer.optional(),
  stock: z.record(address, lots),
  targets: counts,
  leader: label,
  skills: counts,
  yearBorn: int,
  archives: z.array(
    z.strictObject({ name: label, at: tile, lots, dead: z.boolean() }),
  ),
  served: n,
  message: label,
  roads: tiles,
  resources: z.record(address, z.enum(["food", "spring"])),
  arrivals: n,
});
const task = { id, option: n, i: tile, turned: z.boolean() };
const site = z
  .strictObject({
    ...task,
    tiles: tiles.min(1),
    hp: n,
    upgrade: z
      .enum([
        "shipyard_upgrade",
        "aqueduct_upgrade",
        "ventilated_dwelling_upgrade",
        "efficient_dwelling_upgrade",
        "efficient_utility_upgrade",
      ])
      .optional(),
    studied: z.boolean().optional(),
    operated: z.boolean().optional(),
    ready: n.optional(),
    matures: n.optional(),
    vessel: n.optional(),
    waste: n.max(40).optional(),
    charge: n.max(24).optional(),
    untilPower: n.optional(),
    chilled: n.optional(),
    lit: n.optional(),
    staff: n.optional(),
    servedUntil: n.optional(),
    partner: tile.optional(),
    sessions: n.optional(),
    harvested: z.boolean().optional(),
    herd: z
      .strictObject({
        fedUntil: n,
        next: n,
        animals: z
          .array(
            z.strictObject({
              id: n,
              age: n,
              health: n.max(100),
              female: z.boolean(),
              daysFed: n,
              fiber: z.boolean(),
              pregnancy: n.max(20),
              mother: n,
              father: n,
              mate: n,
            }),
          )
          .max(85),
      })
      .optional(),
    crop: z
      .enum([
        "trial_crop",
        "field_harvest",
        "grain_harvest",
        "nursery_growth",
        "transplanted_field_harvest",
        "improved_field_harvest",
        "orchard_sapling_growth",
        "orchard_harvest",
        "iron_field_harvest",
        "graded_seed_harvest",
        "improved_implement_harvest",
        "horticulture_nursery_growth",
        "specialty_garden_harvest",
        "woodland_nursery_growth",
        "community_garden_harvest",
        "selected_seed_field_cycle",
        "mechanical_farm_cycle",
        "protected_crop_cycle",
        "certified_seed_crop_cycle",
        "powered_farm_cycle",
        "tractor_farm_cycle",
        "mechanized_harvest_cycle",
        "modern_protected_crop_cycle",
        "controlled_growing_crop_cycle",
        "urban_garden_harvest",
        "rooftop_crop_harvest",
      ])
      .optional(),
    planted: n.optional(),
    tended: n.optional(),
  })
  .refine(
    (b) =>
      definition(b.id, b.option)?.kind === "facilities" &&
      b.tiles.includes(b.i),
  );
const work = z
  .strictObject({
    ...task,
    held: lots,
    freight: lots.optional(),
    yard: tile.optional(),
    staged: lots.optional(),
    remaining: n,
  })
  .refine((w) => !!definition(w.id, w.option));
const camp: z.ZodType<Camp> = z.strictObject({
  town,
  seed: n.min(1).max(4294967295),
  minute: n,
  serial: n,
  bag: lots.max(24),
  gear: counts,
  sites: z.array(site),
  bar: z.array(z.union([item, z.literal("")])).length(6),
  known: z.array(id.refine((k) => definition(k)?.kind === "technologies")),
  evidence: z.array(id),
  used: counts,
  food: n,
  drink: n,
  energy: n,
  health: n,
  approved: z.boolean(),
  industrial: z.boolean(),
  mechanized: z.boolean(),
  digital: z.boolean(),
  pollution: n,
  fleet: z.array(
    z.strictObject({
      id: z.enum([
        "steam_locomotive",
        "rail_freight_wagon",
        "passenger_rail_carriage",
        "commercial_freight_vehicle",
        "refrigerated_freight_vehicle",
        "electric_car",
        "electric_bus",
        "electric_train",
        "civilian_passenger_aircraft",
        "civilian_cargo_aircraft",
        "civilian_car",
        "civilian_truck",
        "civilian_bus",
        "civilian_ambulance",
        "civilian_propeller_aircraft",
        "tractor",
        "agricultural_harvester",
      ]),
      uid: n,
      hp: n.max(10000),
      charged: z.boolean().optional(),
      at: tile,
    }),
  ),
  studies: z.array(
    z
      .strictObject({
        id,
        option: n,
        site: tile,
        worker: n,
        remaining: n,
        held: lots,
        tools: lots,
        walk: tiles,
      })
      .refine((t) => {
        const j = definition(t.id, t.option);
        return (
          j?.kind === "technologies" &&
          ["Renaissance", "Industrial", "Mechanized", "Digital"].includes(
            j.era,
          ) &&
          t.remaining <= j.minutes
        );
      }),
  ),
  renaissance: z.boolean(),
  medieval: z.boolean(),
  civic: z.strictObject({
    rates: z.strictObject({
      income: n.max(35),
      sales: n.max(20),
      profit: n.max(35),
      property: n.max(3),
    }),
    chartered: z.boolean(),
    receipts: n,
    expenses: n,
    arrears: n,
    fraction: n.max(99),
    collected: n,
    budget: n,
    gross: n,
    income: n,
    sales: n,
    salesRemainder: n.max(99),
    purses: counts,
    withholding: counts,
    visits: counts,
    day: n,
  }),
  iron: z.boolean(),
  exchange: z
    .strictObject({
      issued: n,
      allowance: n,
      lastDay: int.min(-1),
      trades: n,
      deliveries: n,
      vendor: lots,
      cart: lot
        .refine((l) => ["handcart", "heavy_wagon"].includes(l.id) && l.n === 1)
        .nullable(),
      cargo: lots.max(24),
      shipment: z
        .strictObject({
          id: id.refine((k) => Object.hasOwn(routes, k)),
          stop: tile,
          due: n,
          serial: n,
        })
        .nullable(),
    })
    .refine((e) => e.cart || !e.cargo.length),
  bronze: z.boolean(),
  work: work.optional(),
});
const schema = z
  .strictObject({
    version: z.literal(9),
    content: z.literal("valley-a12"),
    at: tile,
    seen: tiles,
    revision: n,
    camp,
    start: n.max(2),
    founder: z.string().max(20),
    build: n.max(2),
    dye: n.max(2),
    detail: n.max(1),
    guide: int.min(-1),
    saved: n,
  })
  .refine(
    (v) => v.seen.includes(v.at) && new Set(v.seen).size === v.seen.length,
  );
export type Checkpoint = z.infer<typeof schema>;
export const limit = 8 * 1024 * 1024;
async function digest(body: string) {
  const hash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(body),
  );
  return Array.from(new Uint8Array(hash), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}
export async function encode(data: Checkpoint) {
  const body = JSON.stringify(schema.parse(data));
  const raw = JSON.stringify({ body, checksum: await digest(body) });
  if (new Blob([raw]).size > limit) throw Error("Save too large");
  return raw;
}
export async function decode(raw: string) {
  if (typeof raw !== "string" || raw.length > limit)
    throw Error("Invalid save size");
  const { body, checksum } = JSON.parse(raw);
  if (typeof body !== "string" || (await digest(body)) !== checksum)
    throw Error("Damaged save");
  const parsed = JSON.parse(body);
  if (parsed?.version === 8 && parsed.content === "valley-a11")
    return schema.parse({ ...parsed, version: 9, content: "valley-a12" });
  if (parsed?.version >= 1 && parsed.version <= 7) parsed.camp.digital = false;
  if (parsed?.version === 7 && parsed.content === "valley-a10")
    return schema.parse({ ...parsed, version: 9, content: "valley-a12" });
  if (parsed?.version >= 1 && parsed.version <= 6)
    Object.assign(parsed.camp, { mechanized: false, pollution: 0, fleet: [] });
  if (parsed?.version === 6 && parsed.content === "valley-a9")
    return schema.parse({ ...parsed, version: 9, content: "valley-a12" });
  if (parsed?.version === 5 && parsed.content === "valley-a8")
    return schema.parse({
      ...parsed,
      version: 9,
      content: "valley-a12",
      camp: { ...parsed.camp, industrial: false, studies: [] },
    });
  const old = parsed?.version === 1 && parsed.content === "valley-a4";
  const a6 = parsed?.version === 3 && parsed.content === "valley-a6";
  if (parsed?.version === 4 && parsed.content === "valley-a7")
    return schema.parse({
      ...parsed,
      version: 9,
      content: "valley-a12",
      camp: {
        ...parsed.camp,
        industrial: false,
        studies: [],
        renaissance: false,
      },
    });
  if (a6 || old || (parsed?.version === 2 && parsed.content === "valley-a5")) {
    return schema.parse({
      ...parsed,
      version: 9,
      content: "valley-a12",
      camp: {
        ...parsed.camp,
        bronze: old ? false : parsed.camp.bronze,
        industrial: false,
        studies: [],
        renaissance: false,
        medieval: false,
        civic: civic(),
        iron: a6 ? parsed.camp.iron : false,
        exchange: a6 ? parsed.camp.exchange : exchange(),
      },
    });
  }
  return schema.parse(parsed);
}
