import { type Building, type Camp, count, distance, jobs } from "./survival.ts";

const benches = new Set(
  jobs.filter((j) => j.kind === "recipes").map((j) => j.station),
);
export function stationType(b: Building) {
  if (b.upgrade && benches.has(b.upgrade)) return b.upgrade;
  return benches.has(b.id) ? b.id : undefined;
}
export function nearbyStations(s: Camp, at: number) {
  return s.sites.filter(
    (b) => b.hp > 4000 && distance(b.i, at) <= 3 && stationType(b),
  );
}
export function stationRecipes(station: string | Building) {
  // Upgrades add capabilities. The dockyard still handles its original vessels.
  const types =
    typeof station === "string" ? [station] : [station.id, station.upgrade];
  return jobs.filter((j) => j.kind === "recipes" && types.includes(j.station));
}

export function basics(s: Camp) {
  const seen = (key: string) => s.evidence.includes(key);
  const stone = count(s, "raw_stone");
  const shaped = seen("r_stone_blank") || count(s, "stone_blank") > 0;
  const studied = s.known.includes("P-M1");
  const steps = [
    {
      id: "forage",
      title: "Gather wild food",
      tab: "Gather",
      hint: "Tap a berry bush or choose Begin Forage below. Finish the task to put food in your pack.",
      done: seen("forage"),
    },
    {
      id: "freshwater_access",
      title: "Collect fresh water",
      tab: "Gather",
      hint: "Choose Freshwater access at a spring, then Finish. Use Pack to drink.",
      done: seen("freshwater_access"),
    },
    {
      id: "loose_stone",
      title: "Collect loose stone",
      tab: "Gather",
      hint: "Choose Loose stone at a rock outcrop. One batch gives you two stones.",
      done: seen("loose_stone") || stone > 0 || studied,
    },
    {
      id: "P-M1",
      title: "Study stone selection",
      tab: "Study",
      hint: "Begin Stone Selection and finish the study. It uses one loose stone and unlocks your first stone recipe.",
      done: studied,
    },
    {
      id: "r_stone_blank",
      title: "Make a stone blank",
      tab: "Craft",
      hint: "Choose Hand crafting and begin Stone blank. Finish to turn a loose stone into a crafting material.",
      done: shaped,
    },
    {
      id: "camp_work_area",
      title: "Set up a work area",
      tab: "Build",
      hint: "Tap clear, flat ground within three tiles and choose Build here. Begin Camp work area, then Finish.",
      done:
        seen("camp_work_area") ||
        s.sites.some((b) => b.id === "camp_work_area"),
    },
  ];
  const next = steps.find((t) => !t.done);
  const needsStone =
    !stone && (next?.id === "P-M1" || next?.id === "r_stone_blank") && !s.work;
  return {
    steps,
    completed: steps.filter((t) => t.done).length,
    next: s.approved
      ? undefined
      : needsStone
        ? { ...steps[2]!, title: "Gather another stone" }
        : next,
  };
}
