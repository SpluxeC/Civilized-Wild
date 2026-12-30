import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import registry from "../../content/world-assets.json" with { type: "json" };
import inventory from "../../content/a1-inventory.json" with { type: "json" };
test("A1 provenance, scale, level ordering, animation binding and required meshes", () => {
  assert.equal(Object.keys(inventory).length, 222);
  for (const [id, entry] of Object.entries(inventory))
    assert.equal(
      entry.pack,
      registry.priority[id as keyof typeof registry.priority],
    );
  for (const [name, levels] of Object.entries(registry.models)) {
    assert.equal(levels.length, 2);
    assert(levels[0]!.triangles >= levels[1]!.triangles);
    for (const [index, entry] of levels.entries()) {
      const data = readFileSync(
        "apps/web/public/world/" + name + (index + 1) + ".glb",
      );
      assert.equal(
        createHash("sha256").update(data).digest("hex"),
        entry.sha256,
      );
      assert.equal(data.readUInt32LE(8), data.length);
      const model = JSON.parse(
        data.subarray(20, 20 + data.readUInt32LE(12)).toString(),
      );
      assert.equal(model.buffers.length, 1);
      assert(!model.buffers[0].uri);
      const height = entry.meters[1]![1]! - entry.meters[0]![1]!;
      assert(height > 0 && height < 20);
      if (name === "founder") {
        assert(height > 1.7 && height < 1.9);
        const bones = model.skins[0].joints;
        assert.equal(bones.length, 22);
        assert.deepEqual(
          model.animations.map((m: { name: string }) => m.name),
          ["motion.locomotion.idle", "motion.locomotion.walk"],
        );
        for (const anim of model.animations)
          for (const c of anim.channels) {
            assert(bones.includes(c.target.node));
            const s = anim.samplers[c.sampler];
            assert.equal(
              model.accessors[s.input].count,
              model.accessors[s.output].count,
            );
          }
      }
    }
  }
});
