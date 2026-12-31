import { explore, type Frame } from "./world.ts";
import { empty, act, mass, time, type Action } from "./survival.ts";
export function session(
  seed: number,
  start: number,
  restore?: import("./checkpoint.ts").Checkpoint,
) {
  const world = explore(seed, start, restore);
  let s = restore?.camp ?? empty(seed),
    frame = world.frame(),
    revision = restore?.revision ?? 0;
  function snapshot(error = "") {
    const packet: Frame = {
      ...frame,
      revision,
      cells: frame.cells.map((c) =>
        c.visible &&
        s.sites.some(
          (b) =>
            b.tiles.includes(c.i) &&
            ![
              "marked_footpath",
              "prepared_path",
              "graded_road",
              "camp_work_area",
              "camp_site",
              "simple_gate",
            ].includes(b.id),
        )
          ? { ...c, occupied: true }
          : c,
      ),
    };
    return { ...packet, camp: s, error };
  }
  return (data: Action & { revision: number; next?: number }) => {
    if (data.type === "new") return snapshot();
    if (data.revision !== revision) return snapshot("Stale action");
    try {
      if (data.type === "step") {
        if (
          s.sites.some(
            (b) =>
              b.tiles.includes(data.next!) &&
              ![
                "marked_footpath",
                "prepared_path",
                "graded_road",
                "camp_work_area",
                "camp_site",
                "simple_gate",
              ].includes(b.id),
          )
        )
          return snapshot("Occupied");
        const next = world.step(data.next!, frame.revision);
        if (frame.at === next.at) return snapshot("Blocked");
        frame = next;
        time(s, mass(s) > 30000 ? 2 : 1);
        if (
          s.evidence.includes("forage") &&
          s.evidence.includes("freshwater_access") &&
          !s.evidence.includes("route")
        )
          s.evidence.push("route");
      } else s = act(s, frame, data);
      revision++;
      return snapshot();
    } catch (e) {
      return snapshot(String(e).replace(/^Error: /, ""));
    }
  };
}
