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
    operated: z.boolean().optional(),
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
  .strictObject({ ...task, held: lots, remaining: n })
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
  bronze: z.boolean(),
  work: work.optional(),
});
const schema = z
  .strictObject({
    version: z.literal(2),
    content: z.literal("valley-a5"),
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
  if (parsed?.version === 1 && parsed.content === "valley-a4") {
    return schema.parse({
      ...parsed,
      version: 2,
      content: "valley-a5",
      camp: { ...parsed.camp, bronze: false },
    });
  }
  return schema.parse(parsed);
}
