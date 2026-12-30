import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { item, recipe, job, facility, profiles, slots } from "./schema.ts";
import { z } from "zod";
const raw = readFileSync(".generated/New_Game_Compiled_Content.json");
const p = JSON.parse(raw.toString());
const biomes = profiles.parse(p.overlays.survival.biomes);
assert.deepEqual(
  biomes.map((x) => x.name),
  [
    "Grasslands",
    "Temperate forest",
    "Mountains",
    "Swamplands",
    "Desert",
    "Snowlands",
    "Coastlands",
    "Dry badlands",
  ],
);
type Entry = {
  definition: { id: string; age: string; name?: string; extension_id?: string };
  period?: { name?: string; source?: string };
};
const early = (x: Entry) => x.definition.age === "Prehistoric";
const groups = [
  "items",
  "recipes",
  "operations",
  "technologies",
  "facilities",
  "professions",
  "profession_extensions",
];
const blocked = groups.flatMap((group) =>
  (p[group] as Entry[])
    .filter((x) => !early(x))
    .map(({ definition: d, period }) => ({
      group,
      id: d.extension_id ?? d.id,
      age: d.age,
      display: period?.name ?? period?.source ?? d.name ?? d.id,
      blocker:
        d.age === "Digital"
          ? "B08: verify evidence through 1999-12-31"
          : "Era integration and reference audit",
    })),
);
assert.equal(blocked.filter((x) => x.age === "Digital").length, 406);
const assets = z
  .array(
    z.object({ id: z.string(), priority: z.string().nullable().optional() }),
  )
  .parse(p.assets);
const known = new Set(assets.map((a) => a.id));
const priorities = Object.fromEntries(
  assets
    .filter((a) => !a.priority || a.priority === "A1/A2")
    .map((a) => [
      a.id,
      a.id.startsWith("arch.module.") || a.id.startsWith("arch.state.")
        ? "A1"
        : "A2",
    ]),
);
assert.equal(Object.keys(priorities).length, 82);
const gear: Record<string, string> = {
  rough_weather_wrap: "torso",
  fiber_sandals: "feet",
  rough_head_cover: "head",
};
const items = Object.fromEntries(
  item
    .array()
    .parse(p.items)
    .filter(early)
    .map(({ definition: d, visual: v, final_price: f }) => {
      assert.equal(d.id, v.item_id);
      assert(
        v.asset_id ? known.has(v.asset_id) : d.id === "observation_note",
        d.id,
      );
      return [
        d.id,
        {
          name: d.name,
          grams: d.unit_mass_g,
          ml: d.bulk_ml_per_unit_proposed,
          stack: d.stack_limit,
          slot: slots.nullable().parse(gear[d.id] ?? d.equipment_slot),
          referenceCents: f.cost_reference_cents,
          asset: v.asset_id,
          icon: v.icon_id,
          unlock: d.unlock,
        },
      ];
    }),
);
const facilities = facility.array().parse(p.facilities.filter(early));
const stations = new Set(facilities.map((x) => x.definition.id));
const aliases: Record<string, string[]> = {
  hand: ["hand"],
  field_site: ["field"],
  field_or_hand: ["field", "hand"],
};
const jobs = job
  .array()
  .parse([...p.recipes, ...p.operations, ...p.technologies].filter(early));
const tech = new Set<string>(
  (p.technologies as Entry[]).filter(early).map((x) => x.definition.id),
);
function refs(ids: string[]) {
  for (const i of ids) assert(Object.hasOwn(items, i), i);
}
for (const f of facilities) {
  assert(known.has(f.visual.asset_id));
  for (const o of f.definition.cost_options) refs(Object.keys(o.materials));
}
for (const j of jobs) {
  assert.equal(j.definition.id, j.production.id);
  assert(
    stations.has(j.production.station) ||
      Object.hasOwn(aliases, j.production.station),
    j.production.station,
  );
}
for (const group of groups)
  for (const { definition: d, materials } of p[group].filter(early)) {
    for (const id of [
      d.unlock,
      ...(d.prerequisites ?? []),
      ...(d.additional_technology_requirements ?? []),
    ])
      if (id && id !== "BASE") assert(tech.has(id), id);
    for (const b of d.required_buildings ?? []) assert(stations.has(b), b);
    if (group === "operations")
      refs([
        ...d.required_items,
        ...Object.keys(d.outputs),
        ...Object.keys(d.balanced_consumed_inputs),
      ]);
    for (const o of materials?.options ?? [])
      refs([
        ...Object.keys(o.consumable_samples),
        ...Object.keys(o.retained_tools_and_reference_items),
        ...Object.keys(o.virtual_references),
      ]);
  }
const recipes = recipe
  .array()
  .parse(p.recipes.filter(early))
  .map(({ definition: d, production: j, workforce: w }) => {
    assert.equal(j.station, d.station);
    refs([
      ...d.required_items,
      ...d.retained_inputs,
      ...Object.keys(d.outputs),
    ]);
    for (const o of d.options) {
      refs(Object.keys(o.balanced_consumed));
      assert.equal(
        o.balanced_input_mass_g,
        o.fuel_mass_g +
          o.nominal_output_mass_g +
          o.unrecoverable_or_explicitly_tracked_residual_mass_g,
      );
    }
    return {
      id: d.id,
      minutes: j.base_min,
      skill: w.canonical_skill,
      station: j.station,
      outputs: d.outputs,
      options: d.options,
    };
  });
const pouch = recipes.find((x) => x.id === "r_forager_pouch")!;
const fixture = {
  id: pouch.id,
  minutes: pouch.minutes,
  inputs: pouch.options[0]!.balanced_consumed,
  outputs: pouch.outputs,
  residual:
    pouch.options[0]!.unrecoverable_or_explicitly_tracked_residual_mass_g,
};
const allStations = new Set<string>(
  p.facilities.map((x: Entry) => x.definition.id),
);
for (const { production } of [
  ...p.recipes,
  ...p.operations,
  ...p.technologies,
]) {
  assert(
    allStations.has(production.station) ||
      Object.hasOwn(aliases, production.station),
    production.station,
  );
}
const professions = z
  .array(
    z.object({
      definition: z.object({
        id: z.string(),
        name: z.string(),
        canonical_skill: z.string(),
        unlock: z.string(),
      }),
    }),
  )
  .parse(p.professions.filter(early));
const quantities = z.record(z.string().min(1), z.int().positive());
const operations = z
  .array(
    z.object({
      definition: z.object({
        id: z.string(),
        outputs: quantities,
        balanced_consumed_inputs: quantities,
        required_buildings: z.array(z.string()),
        required_items: z.array(z.string()),
        unlock: z.string(),
      }),
    }),
  )
  .parse(p.operations.filter(early));
const technologies = z
  .array(
    z.object({
      definition: z.object({
        id: z.string(),
        name: z.string(),
        prerequisites: z.array(z.string()),
      }),
      materials: z.object({
        options: z.array(
          z.object({
            consumable_samples: quantities,
            retained_tools_and_reference_items: quantities,
            virtual_references: quantities,
          }),
        ),
      }),
    }),
  )
  .parse(p.technologies.filter(early));
const slice = {
  professions,
  operations,
  technologies,
  biomes,
  priorities,
  items,
  facilities,
  aliases,
  jobs,
  recipes,
};
const contentHash = createHash("sha256")
  .update(raw)
  .update(JSON.stringify(slice))
  .digest("hex");
for (const [file, data] of Object.entries({
  audit: { blocked, priorities, provenance: p.source_sha256 },
  slice,
  fixture: { contentHash, ...fixture },
}))
  writeFileSync(".generated/" + file + ".json", JSON.stringify(data, null, 2));
console.log(
  "Prehistoric",
  Object.keys(items).length,
  recipes.length,
  facilities.length,
  jobs.length,
  "jobs. Deferred:",
  blocked.length,
);
