import { z } from "zod";
import fixture from "../../.generated/fixture.json" with { type: "json" };
const nat = z.int().nonnegative(),
  word = z.int().min(1).max(0xffffffff),
  id = z.string().regex(/^[a-zA-Z0-9-]{1,80}$/);
const stock = z.strictObject({
  plant_fiber: nat,
  shelter_material: nat,
  forager_pouch: nat,
});
const material = z.strictObject({
  plant_fiber: z.literal(fixture.inputs.plant_fiber),
  shelter_material: z.literal(fixture.inputs.shelter_material),
});
const job = z.strictObject({
  id,
  recipe: z.literal(fixture.id),
  remaining: z.int().min(1).max(fixture.minutes),
  wip: material,
});
const schema = z.strictObject({
  schemaVersion: z.literal(1),
  contentHash: z.literal(fixture.contentHash),
  worldId: id,
  seed: word,
  rng: word,
  tick: nat,
  revision: nat,
  entities: stock,
  residualGrams: nat,
  reservations: z.array(z.strictObject({ id, inputs: material })),
  jobs: z.array(job),
});
export type State = z.infer<typeof schema>;
const base = { id, worldId: id, revision: nat };
export const command = z.discriminatedUnion("type", [
  z.strictObject({ ...base, type: z.literal("reserve") }),
  z.strictObject({ ...base, type: z.enum(["start", "cancel"]), target: id }),
  z.strictObject({
    ...base,
    type: z.literal("advance"),
    minutes: z.int().min(1).max(120),
  }),
]);
export type Command = z.infer<typeof command>;
function requireTrue(condition: unknown): asserts condition {
  if (!condition) throw Error("Invalid transaction or checkpoint");
}
export function initial(worldId: string, seed: number): State {
  return schema.parse({
    schemaVersion: 1,
    contentHash: fixture.contentHash,
    worldId,
    seed,
    rng: seed,
    tick: 0,
    revision: 0,
    entities: { plant_fiber: 0, shelter_material: 0, forager_pouch: 0 },
    residualGrams: 0,
    jobs: [],
    reservations: [],
  });
}
// Test workbench only. New games start with an empty inventory.
export function demo() {
  const s = initial("workbench", 42);
  s.entities.plant_fiber = 6;
  s.entities.shelter_material = 2;
  return s;
}
export function grams(s: State) {
  const e = s.entities;
  return (
    e.plant_fiber * 150 +
    e.shelter_material * 350 +
    e.forager_pouch * 300 +
    s.residualGrams +
    (s.jobs.length + s.reservations.length) * 800
  );
}
function validate(raw: unknown) {
  const s = schema.parse(raw);
  const ids = [...s.jobs, ...s.reservations].map((x) => x.id);
  requireTrue(
    new Set(ids).size === ids.length &&
      Number.isSafeInteger(grams(s)) &&
      s.residualGrams === s.entities.forager_pouch * fixture.residual,
  );
  return s;
}
function random(x: number) {
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  return x >>> 0;
}
export function apply(current: State, raw: unknown) {
  const c = command.parse(raw);
  if (current.worldId !== c.worldId || current.revision !== c.revision)
    throw Error("Stale or foreign command");
  const s = structuredClone(current),
    e = s.entities;
  if (c.type === "reserve") {
    requireTrue(
      e.plant_fiber >= fixture.inputs.plant_fiber &&
        e.shelter_material >= fixture.inputs.shelter_material,
    );
    e.plant_fiber -= fixture.inputs.plant_fiber;
    e.shelter_material -= fixture.inputs.shelter_material;
    s.reservations.push({ id: c.id, inputs: { ...fixture.inputs } });
  } else if (c.type === "advance") {
    for (let i = 0; i < c.minutes; i++) {
      s.tick++;
      s.rng = random(s.rng);
      for (const j of s.jobs)
        if (--j.remaining === 0) {
          e.forager_pouch += fixture.outputs.forager_pouch;
          s.residualGrams += fixture.residual;
        }
      s.jobs = s.jobs.filter((j) => j.remaining > 0);
    }
  } else {
    const r = s.reservations.find((x) => x.id === c.target);
    s.reservations = s.reservations.filter((x) => x.id !== c.target);
    if (c.type === "start") {
      requireTrue(r);
      s.jobs.push({
        id: r.id,
        recipe: fixture.id,
        wip: r.inputs,
        remaining: fixture.minutes,
      });
    } else {
      const inputs = r?.inputs ?? s.jobs.find((x) => x.id === c.target)?.wip;
      requireTrue(inputs);
      s.jobs = s.jobs.filter((x) => x.id !== c.target);
      e.plant_fiber += inputs.plant_fiber;
      e.shelter_material += inputs.shelter_material;
    }
  }
  s.revision++;
  requireTrue(grams(current) === grams(s));
  return {
    state: validate(s),
    receipt: { id: c.id, revision: s.revision, tick: s.tick },
  };
}
async function checksum(data: unknown) {
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  return Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
    (v) => v.toString(16).padStart(2, "0"),
  ).join("");
}
export async function checkpoint(state: State) {
  const payload = validate(state);
  return { ...payload, checksum: await checksum(payload) };
}
export async function restore(raw: unknown) {
  const { checksum: expected, ...data } = z
    .looseObject({ checksum: z.string() })
    .parse(structuredClone(raw));
  requireTrue((await checksum(data)) === expected);
  if (data.schemaVersion === 0) {
    data.schemaVersion = 1;
    data.residualGrams =
      stock.parse(data.entities).forager_pouch * fixture.residual;
  }
  return validate(data);
}
