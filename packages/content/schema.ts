import { z } from "zod";
const uint = z.int().nonnegative(),
  id = z.string().min(1),
  count = z.record(id, z.int().positive());
export const slots = z.enum([
  "head",
  "torso",
  "legs",
  "feet",
  "main_hand",
  "off_hand",
]);
const core = z.object({ id, age: id, unlock: id });
const work = z.object({
  id,
  station: id,
  base_min: z.int().positive(),
  setup_active_min: uint,
  process_min: uint,
  finish_active_min: uint,
});
export const item = z.object({
  definition: core.extend({
    name: id,
    unit_mass_g: uint,
    bulk_ml_per_unit_proposed: uint,
    stack_limit: uint,
    equipment_slot: slots.nullable(),
  }),
  visual: z.object({ item_id: id, asset_id: id.nullable(), icon_id: id }),
  final_price: z.object({ cost_reference_cents: uint }),
  period: z.object({ name: id }).optional(),
});
export const recipe = z.object({
  definition: core.extend({
    station: id,
    outputs: count,
    required_items: z.array(id),
    retained_inputs: z.array(id),
    options: z
      .array(
        z.object({
          option_index: uint,
          balanced_consumed: count,
          balanced_input_mass_g: uint,
          fuel_mass_g: uint,
          nominal_output_mass_g: uint,
          unrecoverable_or_explicitly_tracked_residual_mass_g: uint,
        }),
      )
      .min(1),
  }),
  production: work,
  workforce: z.object({ canonical_skill: id }),
});
export const job = z.object({
  definition: z.object({ id, age: id }),
  production: work,
});
export const facility = z.object({
  definition: core.extend({
    footprint: z.tuple([z.int().positive(), z.int().positive()]),
    cost_options: z.array(z.object({ materials: count })),
  }),
  visual: z.object({ asset_id: id }),
  production: z.object({
    construction_work_min: uint,
    proposed_process_lanes: uint,
  }),
});
// Convert decimal strings exactly. No rounding or implicit unit guessing.
export function units(value: string, unit: "h" | "L" | "kg" | "day" | "%") {
  const scale = { h: 60, L: 1000, kg: 1000, day: 1440, "%": 100 }[unit];
  if (!scale || !/^\d+(\.\d+)?$/.test(value)) throw Error("unit");
  const denominator = 10n ** BigInt(value.split(".")[1]?.length ?? 0);
  const numerator = BigInt(value.replace(".", "")) * BigInt(scale);
  if (numerator % denominator) throw Error("fractional unit");
  return uint
    .max(unit === "%" ? 10000 : Number.MAX_SAFE_INTEGER)
    .parse(Number(numerator / denominator));
}
export const profiles = z
  .array(
    z.object({
      name: id,
      daylight_hours_by_season: z.array(z.number().min(0).max(24)).length(4),
      nominal_growth_suitability_by_season: z
        .array(z.number().nonnegative())
        .length(4),
    }),
  )
  .length(8);
