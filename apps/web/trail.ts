import {
  definition,
  distance,
  left,
  sources,
  suitable,
} from "../../packages/simulation/survival.ts";
import type { Live } from "./camp.ts";
import type { Cell } from "../../packages/simulation/world.ts";

export const trail: Record<string, [string, string, string]> = {
  forage: ["Pick berries", "Foraging", "＋2 wild food"],
  freshwater_access: ["Fill water", "Collecting water", "＋1 water"],
  loose_stone: ["Gather stone", "Gathering", "＋2 loose stone"],
  "P-M1": ["Study stone", "Studying", "Stone shaping unlocked"],
  r_stone_blank: ["Shape stone", "Shaping", "＋1 stone blank"],
  camp_work_area: ["Build camp", "Building", "First camp complete!"],
};
export function targetFor(frame: Live, id: string): Cell | undefined {
  const { at, camp: s } = frame;
  if (s.work || !trail[id]) return;
  const job = definition(id);
  const sites = frame.cells.filter((c) => c.visible && !c.occupied);
  const near = (a: Cell, b: Cell) => distance(a.i, at) - distance(b.i, at);
  if (job.kind === "operations")
    return sites
      .filter(
        (c) =>
          sources(c).includes(id) &&
          left(s, c.i, id) > 0 &&
          !s.town.people.some((p) => p.order?.source === c.i),
      )
      .sort(near)[0];
  if (job.kind === "facilities")
    return sites
      .filter(
        (c) =>
          c.i !== at &&
          distance(c.i, at) <= 3 &&
          suitable(s, frame, c.i, job, false),
      )
      .sort(near)[0];
  return frame.cells.find((c) => c.i === at);
}
