import test from "node:test";
import assert from "node:assert/strict";
import {
  basics,
  nearbyStations,
  stationRecipes,
  stationType,
} from "./basics.ts";
import { session } from "./session.ts";
import { jobs, empty, type Building } from "./survival.ts";
import { encode, decode } from "./checkpoint.ts";

test("starter objectives follow ordinary play, survive reloads and ignore cancelled tasks", async () => {
  let play = session(21, 0),
    f = play({ type: "new", revision: 0 });
  const start = f.at;
  const send = (type: string, id?: string, i?: number) => {
    f = play({ type, id, i, revision: f.revision });
    assert.equal(f.error, "");
  };
  send("begin", "forage", start - 130);
  send("cancel");
  assert.equal(basics(f.camp).completed, 0);
  const ids = [
    "forage",
    "freshwater_access",
    "loose_stone",
    "P-M1",
    "r_stone_blank",
    "camp_work_area",
  ];
  for (const [n, id] of ids.entries()) {
    assert.equal(basics(f.camp).next?.id, id);
    send("begin", id, start + [-130, -254, 257, 0, 0, 0][n]!);
    send("finish");
    const save = await decode(
      await encode({
        content: "valley-a12",
        version: 9,
        guide: -1,
        at: f.at,
        revision: f.revision,
        camp: f.camp,
        seen: f.cells.map((c) => c.i),
        start: 0,
        build: 1,
        dye: 0,
        founder: "Ada",
        saved: 42,
        detail: 1,
      }),
    );
    play = session(21, 0, save);
    f = play({ type: "new", revision: save.revision });
    assert.equal(basics(f.camp).completed, n + 1);
  }
  assert.equal(basics(f.camp).next, undefined);
});
test("each recipe option belongs only to its designated station and usable stations are nearby", () => {
  const recipes = jobs.filter((j) => j.kind === "recipes");
  const stations = new Set(recipes.map((j) => j.station));
  const collected = [...stations].flatMap((id) => {
    const list = stationRecipes(id);
    assert(list.every((j) => j.station === id));
    return list;
  });
  assert.equal(collected.length, recipes.length);
  assert.equal(new Set(collected).size, recipes.length);
  const site = (i: number, hp: number): Building => ({
    id: "craft_bench",
    option: 1,
    i,
    hp,
    tiles: [i],
    turned: false,
  });
  const s = empty(21);
  s.sites = [site(128, 10000), site(129, 4000), site(133, 10000)];
  assert.deepEqual(nearbyStations(s, 128), [s.sites[0]]);
  assert.equal(stationType({ ...site(130, 10000), id: "lean_to" }), undefined);
  assert.equal(
    stationType({ ...site(130, 10000), upgrade: "smokehouse" }),
    "smokehouse",
  );
});

test("upgraded dockyards retain their own recipes and add merchant ships", () => {
  const recipes = stationRecipes({
    id: "dockyard",
    upgrade: "shipyard_upgrade",
    i: 5,
    tiles: [5],
    option: 1,
    hp: 10000,
    turned: false,
  });
  assert.deepEqual(
    new Set(recipes.map((j) => j.station)),
    new Set(["shipyard_upgrade", "dockyard"]),
  );
});

test("map shortcuts require the next objective, a valid site and current revision", () => {
  const play = session(21, 0);
  const first = play({ type: "new", revision: 0 });
  const cmd = {
    type: "starter",
    id: "forage",
    i: first.at - 130,
    revision: first.revision,
  };
  for (const invalid of [
    { ...cmd, id: "loose_stone", i: first.at + 257 },
    { ...cmd, i: first.at - 254 },
  ]) {
    const rejected = play(invalid);
    assert.ok(rejected.error);
    assert.equal(rejected.revision, first.revision);
    assert.deepEqual(rejected.camp, first.camp);
  }
  const done = play(cmd);
  assert.equal(done.error, "");
  assert.equal(basics(done.camp).completed, 1);
  assert.equal(done.revision, first.revision + 1);
  const repeat = play(cmd);
  assert.ok(repeat.error);
  assert.deepEqual(repeat.camp, done.camp);
});

test("one stone per pickup, with partial and exhausted sites surviving saves", async () => {
  let play = session(21, 0),
    f = play({ type: "new", revision: 0 });
  const i = f.at + 257;
  const cmd = { type: "gatherUnit", id: "loose_stone", i };
  for (let k = 1; k <= 12; k++) {
    f = play({ ...cmd, revision: f.revision });
    assert.equal(f.error, "");
    assert.equal(
      f.camp.bag.reduce((n, l) => n + l.n, 0),
      k,
    );
    assert.equal(f.camp.minute, Math.ceil((k * 15) / 2));
    if (k === 1 || k === 12) {
      const save = await decode(
        await encode({
          content: "valley-a12",
          version: 9,
          guide: -1,
          at: f.at,
          revision: f.revision,
          camp: f.camp,
          seen: f.cells.map((c) => c.i),
          start: 0,
          build: 1,
          dye: 0,
          founder: "Ada",
          saved: 42,
          detail: 1,
        }),
      );
      play = session(21, 0, save);
      f = play({ type: "new", revision: f.revision });
    }
    assert.equal(!!f.cells.find((c) => c.i === i)?.depleted, k === 12);
  }
  const rejected = play({ ...cmd, revision: f.revision });
  assert.match(rejected.error, /depleted/);
  assert.deepEqual(rejected.camp, f.camp);
});
