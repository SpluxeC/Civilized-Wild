import { test } from "node:test";
import assert from "node:assert/strict";
import {
  generate,
  explore,
  adjacent,
  blocked,
  placement,
  chunk,
  size,
  x,
  z,
  supply,
  route,
} from "./world.ts";
test("30 fixed worlds, 90 starts, shared chunk edges and reachable supplies", () => {
  for (let seed = 1; seed <= 30; seed++) {
    const { cells, origins } = generate(seed);
    assert.equal(cells.size, 128 * 128);
    assert.equal(new Set(origins).size, 3);
    for (const [i, c] of cells) {
      const h = c.heights;
      if (x(i) % chunk === 0 && x(i) > 0) {
        const left = cells.get(i - 1)!.heights;
        assert.equal(left[1], h[0]);
        assert.equal(left[3], h[2]);
      }
      if (z(i) % chunk === 0 && z(i) > 0) {
        const top = cells.get(i - size)!.heights;
        assert.equal(top[2], h[0]);
        assert.equal(top[3], h[1]);
      }
    }
    for (const i of origins) {
      assert(!blocked(cells.get(i)!));
      for (const f of [
        "spring",
        "food",
        "fiber",
        "wood",
        "stone",
        "cover",
      ] as const) {
        const resource = [...cells.values()].find(
          (c) =>
            c.feature === f &&
            Math.abs(x(c.i) - x(i)) <= 3 &&
            Math.abs(z(c.i) - z(i)) <= 3,
        )!;
        assert(resource && !resource.water && supply[f] > 0);
        assert(adjacent(resource.i).some((n) => route(cells, i, n).length > 0));
      }
    }
  }
});
test("zero disclosure outside sight, stale input, collision, memory and placement", () => {
  const a = explore(21, 1),
    b = explore(21, 1);
  const f = a.frame();
  assert.deepEqual(f, b.frame());
  assert.equal(f.cells.length, 253);
  const map = new Map(f.cells.map((c) => [c.i, c]));
  assert.equal(placement(map, 0, false), "Outside sight");
  assert.equal(placement(map, f.at, false), "Suitable ground");
  assert.equal(a.step(f.at + 1, 1).at, f.at);
  const rock = f.cells.find(
    (c) => c.feature === "stone" && Math.abs(c.i - f.at) < 270,
  )!;
  assert.equal(placement(map, rock.i, false), "Occupied");
  let state = f;
  const dest = adjacent(rock.i).find((n) => route(map, f.at, n).length)!;
  for (const n of route(map, f.at, dest)) state = a.step(n, state.revision);
  assert.equal(a.step(rock.i, state.revision).at, dest);
  assert(state.cells.some((c) => !c.visible));
  assert(state.cells.every((c) => c.visible || !("feature" in c)));
});
