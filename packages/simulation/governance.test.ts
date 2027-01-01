import test from "node:test";
import assert from "node:assert/strict";
import { generate } from "./world.ts";
import { tribe, day } from "./tribe.ts";
import { targets } from "./work.ts";

function camp() {
  const { cells, origins } = generate(21);
  return tribe(cells, origins[0]!);
}
test("residents nominate others, decide autonomously and vote under their constitution", () => {
  const s = camp();
  const forms = new Set(),
    assigned = new Set();
  for (let n = 0; n < 10 * day; n++) {
    s.tick();
    const { office, pending } = s.council;
    if (pending?.kind === "Leadership") {
      assert.ok(pending.nominations.every((v) => v.choice !== v.voter));
      assert.equal(pending.votes.length, 5);
    }
    if (office) {
      forms.add(office.form);
      assert.equal(
        office.members.length,
        office.form === "Council" ? 3 : office.form === "Chief" ? 1 : 5,
      );
      if (pending?.kind === "Camp priorities")
        assert.deepEqual(
          new Set(pending.votes.map((v) => v.voter)),
          new Set(office.members),
        );
      for (const p of s.people)
        if (p.work.task && p.work.assignedBy) {
          assert.notEqual(p.name, p.work.assignedBy);
          assigned.add(p.work.assignedBy);
        }
    }
  }
  assert.deepEqual(forms, new Set(["Assembly", "Council", "Chief"]));
  assert.ok(assigned.size > 0);
});
test("a leadership challenge reruns the vote, a blocked motion keeps existing targets", () => {
  const { council } = camp();
  council.tick(540);
  const election = council.pending;
  assert.ok(election?.kind === "Leadership");
  council.resolve(election, true);
  const elected = council.office!.leader;
  assert.notEqual(elected, election.mandate.leader);
  council.resolve(election);
  assert.equal(council.office!.leader, elected);
  council.tick(660);
  const motion = () => council.pending;
  const m = motion();
  assert.ok(m?.kind === "Camp priorities");
  assert.equal(m.policy, "Reserves");
  council.resolve(m, true);
  assert.equal(council.policy, "Balanced");
});
test("dead leaders are replaced, pending ballots expire and a pair cannot form a government", () => {
  const { council, people } = camp();
  council.tick(540);
  const stale = council.pending!;
  people[0]!.health = 0;
  council.tick(541);
  council.resolve(stale);
  assert.equal(Boolean(council.office), false);
  council.tick(571);
  council.tick(931);
  const leader = people.find((p) => p.name === council.office!.leader)!;
  leader.health = 0;
  council.tick(932);
  assert.equal(Boolean(council.office), false);
  council.tick(962);
  council.tick(1322);
  assert.notEqual(council.office!.leader, leader.name);
  people.find((p) => p.health)!.health = 0;
  council.tick(1323);
  council.tick(2000);
  assert.equal(Boolean(council.office || council.pending), false);
});
test("a shortage vote changes real supply targets and a chief directs work by need", () => {
  const { camp: bank, council, people } = camp();
  for (const p of people) p.water = 10;
  council.tick(540);
  council.tick(900);
  assert.equal(council.office!.form, "Chief");
  council.tick(1020);
  council.tick(1380);
  assert.equal(council.policy, "Reserves");
  Object.assign(bank.stock, targets);
  const p = people[0]!;
  assert.deepEqual(bank.choices(p), []);
  assert.deepEqual(
    new Set(bank.choices(p, council.policy)),
    new Set(["food", "water"]),
  );
  assert.deepEqual(
    new Set(bank.choices(p, "Tools")),
    new Set(["cord", "tool"]),
  );
  bank.stock.wood = 0;
  bank.stock.food = 0;
  assert.equal(bank.choices(p)[0], "wood");
  assert.equal(bank.choices(p, "Balanced", council.office!.leader)[0], "food");
});
