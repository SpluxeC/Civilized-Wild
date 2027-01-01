import { definition, type Action } from "./survival.ts";
// A walk through the guaranteed resources at Alder bend, using ordinary player actions.
type Instruction = {
  action: Action & { next?: number };
  label: string;
  why: string;
};
export function lessons(at: number) {
  const result: Instruction[] = [];
  let why =
    "Tap a berry bush or spring to gather supplies. Each pickup takes time. Tap Stop when you have enough.";
  const push = (label: string, action: Instruction["action"]) =>
    result.push({ action, label, why });
  function job(id: string, i = at, n = 1) {
    const j = definition(id);
    for (let k = 1; k <= n; k++) {
      const name = j.name + (n > 1 ? " · " + k + "/" + n : "");
      push("Begin " + name, { type: "begin", id, i });
      push("Finish " + name, { type: "finish" });
    }
  }
  const food = at - 130,
    water = at - 254;
  function rest() {
    why =
      "Refill the pack before resting. Use food and water in Pack. Sleep restores energy and advances time.";
    job("freshwater_access", water, 2);
    job("forage", food);
    for (let i = 0; i < 2; i++) {
      push("Eat wild food", { type: "use", id: "wild_food" });
      push("Drink water", { type: "use", id: "water" });
    }
    push("Sleep 8 hours", { type: "sleep" });
  }
  job("forage", food, 3);
  job("freshwater_access", water, 2);
  why =
    "Explore a route between supplies. In free play, use WASD, arrow keys or the movement stick. Observe a food patch to support research.";
  push("Walk east", { type: "step", next: at + 1 });
  push("Return to camp", { type: "step", next: at });
  push("Observe the food patch", { type: "observe", i: food });
  why =
    "Build a work area and gather materials within three tiles. Each source has a finite supply.";
  job("camp_work_area");
  job("loose_stone", at + 257, 2);
  job("loose_plant_wood", at + 125, 4);
  job("local_fibers", at + 255, 5);
  job("local_covering", at - 384, 3);
  job("plant_observation", food);
  why =
    "Study consumes real samples. These projects unlock shaped wood, bindings and shelter.";
  for (const id of [
    "P-S1",
    "P-M1",
    "P-S2",
    "P-A1",
    "P-K1",
    "P-C1",
    "P-M2",
    "P-M4",
    "P-F1",
    "P-T1",
  ])
    job(id);
  rest();
  why =
    "In Craft, twist fibers into twine and bind wood. Make six sets for a shelter and its research.";
  for (let k = 0; k < 6; k++) {
    job("r_twine");
    job("r_lashings");
    job("r_shaped_pole");
  }
  why =
    "Build a lean-to two tiles west of camp. Sleep under cover to earn the shelter milestone.";
  job("P-C2");
  job("r_shelter_panel", at, 2);
  job("lean_to", at - 2);
  rest();
  why =
    "Finish the settlement studies, then build a fresh food and water reserve. Age checks 14 projects and three milestones.";
  for (const id of ["P-F3", "P-V1", "P-V2"]) job(id);
  job("forage", food, 2);
  job("freshwater_access", water, 2);
  why =
    "Shelter, supplies and a route are ready. Enter when you choose. Explore Study and People next.";
  push("Enter the Neolithic", { type: "advance" });
  return result;
}
