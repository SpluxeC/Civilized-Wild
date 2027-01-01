import test from "node:test";
import assert from "node:assert/strict";
import { Lookout, edge } from "./lookout.ts";
test("observer stays on the map and limits camera zoom", () => {
  const v = new Lookout(100, 100);
  v.move(-1, 9999);
  assert.deepEqual([v.x, v.z], [1.5, edge - 1.5]);
  v.zoom(0.01, 0, 0, 844);
  assert.equal(v.span, 10);
  v.zoom(100, 0, 0, 844);
  assert.equal(v.span, 88);
});
test("pinching holds the same ground point under the gesture after camera rotation", () => {
  const v = new Lookout(160, 160);
  v.angle = 1.7;
  const point = () => {
    const d = v.offset(55, -124, 844);
    return [v.x + d.x, v.z + d.z];
  };
  const before = point();
  v.zoom(0.4, 55, -124, 844);
  point().forEach((n, i) => assert.ok(Math.abs(n - before[i]!) < 1e-6));
});
