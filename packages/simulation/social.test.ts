import test from "node:test";
import assert from "node:assert/strict";
import { generate, size } from "./world.ts";
import { tribe, day } from "./tribe.ts";
import { trust, relation } from "./social.ts";

function camp() {
  const { cells, origins } = generate(21);
  return tribe(cells, origins[0]!);
}

test("gifts move one real portion, require proximity and depend on trust", () => {
  const { people, society } = camp();
  const recipient = people[0]!,
    donor = people[3]!;
  donor.water = 80;
  donor.bag.water = 1;
  const ask = () => society.request(recipient, "water", 450);
  assert.equal(ask(), false);
  donor.social.bonds.set(recipient.name, 35);
  donor.at += size * 3;
  assert.equal(ask(), false);
  donor.at = donor.home;
  donor.action = "Sleeping";
  assert.equal(ask(), false);
  donor.action = "Resting";
  donor.health = 0;
  assert.equal(ask(), false);
  donor.health = 100;
  assert.equal(ask(), true);
  assert.equal(ask(), false);
  assert.equal(donor.bag.water, 0);
  assert.equal(recipient.bag.water, 1);
  assert.equal(trust(recipient, donor), 18);
  assert.equal(trust(donor, recipient), 41);
  assert.equal(society.events.length, 1);
});
test("a disagreement over supplies can heal after both residents cool down", () => {
  const { people, society } = camp();
  const a = people[1]!,
    b = people[3]!;
  for (const p of people) {
    p.food = p.water = 85;
    if (p !== a && p !== b) p.action = "Sleeping";
  }
  society.talk(400);
  assert.equal(a.action, "Arguing");
  assert.equal(a.social.facing, b.at);
  assert.equal(relation(trust(b, a)), "Wary");
  a.action = b.action = "Resting";
  society.talk(405);
  assert.equal(society.events.length, 1);
  society.talk(650);
  assert.equal(b.action, "Making peace");
  assert.ok(trust(a, b) > 0);
  assert.match(a.social.memory, /made peace/);
});
test("independent residents develop customs and different relationships in a bounded history", () => {
  const sim = camp();
  assert.deepEqual(sim.society.customs, []);
  for (let n = 0; n < day * 5; n++) sim.tick();
  assert.deepEqual(sim.society.customs, ["Storytelling", "Sharing"]);
  assert.equal(sim.society.events.length, 15);
  const scores = sim.people.flatMap((p) => Array.from(p.social.bonds.values()));
  assert.ok(scores.some((n) => n >= 55) && scores.some((n) => n < 24));
  assert.ok(scores.every((n) => n >= -100 && n <= 100));
});
