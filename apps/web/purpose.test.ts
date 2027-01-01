import test from "node:test";
import assert from "node:assert/strict";
import records from "../../.generated/field.json" with { type: "json" };
import { itemUse, buildingUse, studyUse } from "./purpose.ts";
test("the field index has a purpose for each building and item", () => {
  for (const entry of records) {
    if (entry.group === "Workforce") continue;
    const text =
      entry.group === "Items" ? itemUse(entry.id) : buildingUse(entry.id);
    assert.ok(text && !/undefined|NaN|[<>]/.test(text), entry.id + " " + text);
  }
  assert.match(itemUse("raw_stone"), /Stone Selection/);
  assert.match(studyUse("P-M1"), /stone blank/);
  assert.match(buildingUse("covered_stockpile"), /120 kg in 12 slots/);
  assert.match(buildingUse("campfire"), /Cook/);
});
