import { buildingUse } from "./purpose.ts";
import { stores } from "../../packages/simulation/town.ts";
import { stationType } from "../../packages/simulation/basics.ts";
import {
  act,
  type Action,
  definition,
  distance,
  left,
  portions,
  portionKey,
  sources,
} from "../../packages/simulation/survival.ts";
import {
  blocked,
  route,
  type Cell,
  x,
  z,
} from "../../packages/simulation/world.ts";
import { controls as digital } from "../../packages/simulation/digital.ts";
import type { Live } from "./camp.ts";
import { badge } from "./field.ts";

const names: Record<string, string> = {
  food: "Wild food",
  fiber: "Fiber plants",
  cover: "Ground cover",
  stone: "Rock outcrop",
  wood: "Fallen wood",
  spring: "Freshwater spring",
  pine: "Pine tree",
  oak: "Oak tree",
  grass: "Grassland",
};
const title = (s: string) =>
  s.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase());
export const terrainName = (c: Cell) =>
  c.depleted
    ? "Cleared ground"
    : c.water
      ? "River"
      : (names[c.feature ?? ""] ?? "Meadow");

export function approach(cells: Map<number, Cell>, from: number, to: number) {
  const target = cells.get(to);
  if (!target?.visible || from === to) return [];
  if (!blocked(target)) return route(cells, from, to);
  // Prefer a reachable neighbor, then the nearest tile in working range.
  for (let radius = 1; radius <= 3; radius++) {
    if (distance(from, to) <= radius) return [];
    const choices = [];
    for (const c of cells.values()) {
      if (c.visible && !blocked(c) && distance(c.i, to) === radius) {
        const path = route(cells, from, c.i);
        if (path.length) choices.push(path);
      }
    }
    if (choices.length) return choices.sort((a, b) => a.length - b.length)[0]!;
  }
  return [];
}

export function showTile(
  root: HTMLElement,
  frame: Live,
  c: Cell,
  cells: Map<number, Cell>,
  go: (path: number[]) => void,
  send: (a: Action, message: string) => void,
  open: (tab: string) => void,
  close: () => void,
  notice: string,
) {
  root.replaceChildren();
  if (!c.visible) {
    root.hidden = true;
    return;
  }
  const s = frame.camp,
    i = c.i,
    site = s.sites.find((b) => b.tiles.includes(i)),
    range = distance(i, frame.at),
    near = range <= 3;
  const label = site
    ? title(definition(site.upgrade ?? site.id).name)
    : terrainName(c);
  const add = (tag: string, text: string) => {
    const e = document.createElement(tag);
    e.textContent = text;
    root.append(e);
    return e;
  };
  const button = (
    label: string,
    action: () => void,
    hint = "",
    disabled = false,
  ) => {
    const b = document.createElement("button");
    b.textContent = label;
    b.onclick = action;
    b.disabled = disabled;
    if (hint) {
      const small = document.createElement("span");
      small.textContent = hint;
      b.append(small);
    }
    root.append(b);
    return b;
  };
  const dismiss = button("×", close);
  dismiss.setAttribute("aria-label", "Close tile");
  dismiss.className = "dismiss";
  const heading = add("h2", label);
  if (site)
    heading.insertAdjacentHTML(
      "afterbegin",
      badge("Buildings", site.upgrade ?? site.id),
    );
  add(
    "p",
    [
      x(i) + ", " + z(i),
      range === 0
        ? "Standing here"
        : range + " tile" + (range === 1 ? "" : "s") + " away",
      site ? Math.ceil(site.hp / 100) + "% condition" : "",
      near ? "" : "Work within 3 tiles",
    ]
      .filter(Boolean)
      .join(" · "),
  );
  if (site) add("p", buildingUse(site.upgrade ?? site.id));
  if (notice) add("output", notice);
  const steps = approach(cells, frame.at, i);
  if (steps.length)
    button(
      blocked(c) ? "Walk closer" : "Walk here",
      () => go(steps),
      steps.length + (steps.length === 1 ? " step" : " steps"),
    ).className = "primary";
  else if (!near || (!blocked(c) && range)) add("p", "No visible path");
  function action(
    label: string,
    a: Action,
    hint: string,
    message: string,
    icon = "",
  ) {
    let why = "";
    if (near)
      try {
        act(s, frame, a);
      } catch (e) {
        why = String(e)
          .replace(/^Error: /, "")
          .replaceAll("_", " ");
      }
    const b = button(
      label,
      () => send(a, message),
      why || hint,
      !!why || !near,
    );
    if (icon) b.insertAdjacentHTML("afterbegin", badge("Items", icon));
  }
  if (s.work) {
    const job = definition(s.work.id, s.work.option);
    button(
      "Finish " + title(job.name),
      () => send({ type: "finish" }, title(job.name) + " complete"),
      s.work.remaining + " min",
    ).className = "primary";
    button("Manage work", () => open("Study"));
  } else if (site) {
    if (site.hp < 10000)
      action("Repair", { type: "repair", i }, "30 min", "Repair complete");
    if (site.planted !== undefined) {
      action("Tend crop", { type: "tend", i: site.i }, "", "Crop tended");
      action("Harvest", { type: "harvest", i: site.i }, "", "Harvest complete");
    }
    if (s.digital && digital[site.id])
      action(
        digital[site.id]!,
        { type: "operateDigital", i: site.i },
        "",
        "Operation complete",
      );
    if (site.id === "lean_to")
      action("Sleep", { type: "sleep" }, "8 hours", "Rested");
    button("Manage building", () => open("Build"));
    if (stores(s).includes(site)) button("Stores", () => open("Stores"));
    if (stationType(site))
      button(
        "Craft",
        () => open("Craft"),
        site.hp <= 4000
          ? "Repair this station first"
          : distance(site.i, frame.at) > 3
            ? "Move closer"
            : "",
        site.hp <= 4000 || distance(site.i, frame.at) > 3,
      );
  } else {
    if (c.water || c.feature)
      action(
        c.feature === "oak" || c.feature === "pine"
          ? "Track wildlife"
          : "Observe",
        { type: "observe", i },
        "5 min",
        "Observation recorded",
      );
    const era = {
      Prehistoric: true,
      Neolithic: s.approved,
      Bronze: s.bronze,
      Iron: s.iron,
      Medieval: s.medieval,
      Renaissance: s.renaissance,
      Industrial: s.industrial,
      Mechanized: s.mechanized,
      Digital: s.digital,
    };
    for (const id of sources(c)) {
      const j = definition(id);
      if (!era[j.era as keyof typeof era]) continue;
      const remaining = left(s, i, id),
        product = Object.keys(j.output)[0];
      if (remaining <= 0) {
        add("p", title(j.name) + " · Depleted");
        continue;
      }
      const hint =
        remaining * portions(j).length -
        (s.used[portionKey(i, id)] ?? 0) +
        " left · Gather until stopped";
      action(
        title(j.name),
        { type: "begin", id, i, option: j.option },
        hint,
        "Work started",
        product,
      );
    }
    if (!blocked(c) && (!c.feature || c.feature === "grass"))
      button("Build here", () => open("Build"), "Choose a blueprint", !near);
  }
  if (s.town.people.some((p) => p.at === i))
    button("People", () => open("People"));
  if (i === frame.at) button("Open pack", () => open("Pack"));
  root.hidden = false;
}
