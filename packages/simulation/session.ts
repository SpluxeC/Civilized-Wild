import { basics } from "./basics.ts";
import { travel } from "./iron.ts";
import { explore, type Frame } from "./world.ts";
import { empty, act, mass, depleted, time, type Action } from "./survival.ts";
export function session(
  seed: number,
  start: number,
  restore?: import("./checkpoint.ts").Checkpoint,
) {
  let s = restore?.camp ?? empty(seed);
  const world = explore(seed, start, restore, (c) => depleted(s, c));
  let frame = world.frame(),
    revision = restore?.revision ?? 0;
  const bridge = (i: number) =>
    s.sites.some(
      (b) =>
        ["bridge", "stone_arch_bridge", "motor_road_bridge"].includes(b.id) &&
        b.hp > 4000 &&
        b.tiles.includes(i),
    );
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
              "paved_road",
              "engineered_road",
              "modern_freight_road",
              "data_network_segment",
              "modern_utility_corridor",
              "motor_road",
              "motor_road_bridge",
              "signalized_intersection",
              "telephone_line",
              "heating_distribution_segment",
              "railway_track",
              "power_line",
              "industrial_water_main",
              "sewer_network",
              "utility_corridor",
              "civic_square",
              "bridge",
              "stone_arch_bridge",
              "road_junction",
              "protective_gate",
              "public_square",
              "camp_work_area",
              "camp_site",
              "simple_gate",
            ].includes(b.id),
        )
          ? { ...c, occupied: true }
          : c.visible && c.water && bridge(c.i)
            ? { ...c, water: false }
            : c.visible && depleted(s, c)
              ? { ...c, depleted: true }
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
                "paved_road",
                "engineered_road",
                "modern_freight_road",
                "data_network_segment",
                "modern_utility_corridor",
                "motor_road",
                "motor_road_bridge",
                "signalized_intersection",
                "telephone_line",
                "heating_distribution_segment",
                "railway_track",
                "power_line",
                "industrial_water_main",
                "sewer_network",
                "utility_corridor",
                "civic_square",
                "bridge",
                "stone_arch_bridge",
                "road_junction",
                "protective_gate",
                "public_square",
                "camp_work_area",
                "camp_site",
                "simple_gate",
              ].includes(b.id),
          )
        )
          return snapshot("Occupied");
        const next = world.step(data.next!, frame.revision, bridge(data.next!));
        if (frame.at === next.at) return snapshot("Blocked");
        frame = next;
        const fast = travel(s, frame.at);
        time(s, !fast && (mass(s) > 30000 || s.exchange.cargo.length) ? 2 : 1);
        if (
          s.evidence.includes("forage") &&
          s.evidence.includes("freshwater_access") &&
          !s.evidence.includes("route")
        )
          s.evidence.push("route");
      } else if (data.type === "starter") {
        const task = basics(s).next;
        if (!task || task.id !== data.id || s.work)
          return snapshot("Objective changed");
        // The shortcut spends the same inputs and time as two manual commands.
        // Commit only after both checks pass.
        const begun = act(s, frame, { type: "begin", id: task.id, i: data.i });
        s = act(begun, frame, { type: "finish" });
      } else s = act(s, frame, data);
      revision++;
      return snapshot();
    } catch (e) {
      return snapshot(String(e).replace(/^Error: /, ""));
    }
  };
}
