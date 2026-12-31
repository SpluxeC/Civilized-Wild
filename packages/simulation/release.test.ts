import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import art from "../../content/art.json" with { type: "json" };
import { jobs } from "./survival.ts";

test("all eight gates have the reviewed prerequisite closures, era order and milestones", () => {
  const data = JSON.parse(readFileSync(".generated/survival.json", "utf8"));
  const studies = new Map(
    jobs.filter((j) => j.kind === "technologies").map((j) => [j.id, j]),
  );
  assert.equal(studies.size, 360);
  const ages = "PNBIMRDWO";
  const counts = [14, 31, 47, 70, 104, 124, 147, 173];
  for (const [i, key] of [
    "gate",
    "bronze",
    "iron",
    "medieval",
    "renaissance",
    "industrial",
    "mechanized",
    "digital",
  ].entries()) {
    const g = data[key];
    assert.equal(g.from_age_prefix, ages[i]);
    assert.equal(g.to_age_prefix, ages[i + 1]);
    assert.equal(g.milestones_required, 3);
    assert.equal(g.milestones.length, 5);
    const required = new Set<string>(g.direct_technology_ids);
    assert.equal(required.size, 8);
    for (const id of required) {
      const j = studies.get(id);
      assert(j, id);
      const era = ages.indexOf(id.charAt(0));
      assert(era >= 0 && era <= i, id);
      for (const prior of j.requires) required.add(prior);
    }
    assert.equal(required.size, counts[i]);
    assert.equal(required.size, g.required_prerequisite_closure_count);
  }
});

test("every shipped GLB has bounded buffers, usable primitives and resolvable texture files", () => {
  const models = Object.keys(art.runtime).filter((f) => f.endsWith(".glb"));
  assert.equal(models.length, 391);
  for (const file of models) {
    const path = join("apps/web/public", file),
      bytes = readFileSync(path);
    assert.equal(bytes.toString("ascii", 0, 4), "glTF", file);
    assert.equal(bytes.readUInt32LE(4), 2, file);
    assert.equal(bytes.readUInt32LE(8), bytes.length, file);
    const end = 20 + bytes.readUInt32LE(12);
    assert.equal(bytes.toString("ascii", 16, 20), "JSON", file);
    const doc = JSON.parse(bytes.toString("utf8", 20, end));
    assert.equal(doc.buffers.length, 1, file);
    assert(!doc.buffers[0].uri);
    assert.equal(end + 8 + bytes.readUInt32LE(end), bytes.length, file);
    assert(doc.buffers[0].byteLength <= bytes.readUInt32LE(end), file);
    for (const view of doc.bufferViews) {
      assert.equal(view.buffer, 0, file);
      assert(
        (view.byteOffset ?? 0) + view.byteLength <= doc.buffers[0].byteLength,
        file,
      );
    }
    assert(doc.meshes.length, file);
    for (const mesh of doc.meshes) {
      assert(mesh.primitives.length, file);
      for (const p of mesh.primitives) {
        assert(doc.accessors[p.attributes.POSITION].count > 0, file);
        if (p.indices !== undefined)
          assert(doc.accessors[p.indices].count > 0, file);
      }
    }
    for (const image of doc.images ?? []) {
      if (image.uri) assert(existsSync(join(dirname(path), image.uri)), file);
      else assert(doc.bufferViews[image.bufferView], file);
    }
  }
});
