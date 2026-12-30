import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { units, recipe, item } from "./schema.ts";
test("exact unit conversion and bounds", () => {
  assert.equal(units("1.25", "h"), 75);
  assert.equal(units("0.01", "kg"), 10);
  assert.equal(units("1.2", "L"), 1200);
  assert.throws(() => units("0.001", "h"));
  assert.throws(() => units("101", "%"));
});
test("reject bad nested counts, slots and work units", () => {
  const data = JSON.parse(
    readFileSync(".generated/New_Game_Compiled_Content.json", "utf8"),
  );
  const r = data.recipes[0];
  recipe.parse(r);
  r.definition.options[0].balanced_consumed.plant_fiber = -1;
  assert.throws(() => recipe.parse(r));
  r.definition.options[0].balanced_consumed.plant_fiber = 3;
  r.production.base_min = "30 min";
  assert.throws(() => recipe.parse(r));
  data.items[0].definition.equipment_slot = "backpack";
  assert.throws(() => item.parse(data.items[0]));
});
