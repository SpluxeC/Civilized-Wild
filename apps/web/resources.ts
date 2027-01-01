import { badge } from "./field.ts";
import { count, items, type Camp } from "../../packages/simulation/survival.ts";

const labels: Record<string, string> = {
  wild_food: "Wild food",
  water: "Water",
  raw_stone: "Stone",
  branch: "Branch",
  plant_fiber: "Fiber",
  log: "Log",
  stone_blank: "Stone blank",
};
export const resourceName = (id: string) =>
  labels[id] ?? items[id]!.name.split(" / ")[0]!;

export function resourceBar(root: HTMLElement) {
  let last = "";
  return (s: Camp, pickup?: string) => {
    const ids = [
      ...new Set([
        "wild_food",
        "water",
        "raw_stone",
        "branch",
        ...s.bag.map((l) => l.id),
      ]),
    ];
    const html = ids
      .map(
        (id) =>
          `<span data-item="${id}" title="${items[id]!.name}">${badge("Items", id)}${resourceName(id)} <b>${count(s, id)}</b></span>`,
      )
      .join("");
    if (last === html) return;
    root.innerHTML = last = html;
    if (pickup) {
      const chip = root.querySelector<HTMLElement>(
        '[data-item="' + pickup + '"]',
      );
      if (chip) {
        chip.scrollIntoView({ block: "nearest", inline: "nearest" });
        chip.classList.add("picked");
      }
    }
  };
}
