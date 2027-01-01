import { itemUse, buildingUse } from "./purpose.ts";
import records from "../../.generated/field.json";
const slots = new Map(records.map((r) => [r.group + "/" + r.id, r.slot]));
export function badge(group: string, id: string) {
  const slot = slots.get(group + "/" + id);
  if (slot === undefined) return "";
  return (
    '<span aria-hidden="true" class="badge" style="background-image:url(./icons/page' +
    Math.floor(slot / 256) +
    ".webp);background-position:-" +
    (slot % 16) * 40 +
    "px -" +
    (Math.floor(slot / 16) % 16) * 40 +
    'px"></span>'
  );
}

export const fieldPanel = `<section id="field">
<label>Search all eras <input type="search" placeholder="Name, era or study" /></label>
<select aria-label="Collection"><option>All</option><option>Items</option><option>Buildings</option><option>Workforce</option></select>
<p role="status"></p><div></div><button>Show more</button></section>`;

export function bindField(root: HTMLElement) {
  const field = root.querySelector<HTMLElement>("#field");
  if (!field) return;
  const search = field.querySelector("input")!,
    group = field.querySelector("select")!,
    more = field.querySelector("button")!,
    list = field.querySelector("div")!;
  let limit = 32;
  function render() {
    const q = search.value.toLowerCase().trim();
    const rows = records.filter(
      (r) =>
        (group.value === "All" || r.group === group.value) &&
        [r.name, r.id, r.era, r.unlock].some((s) =>
          s.toLowerCase().includes(q),
        ),
    );
    list.replaceChildren();
    for (const r of rows.slice(0, limit)) {
      const card = document.createElement("article");
      card.innerHTML = badge(r.group, r.id);
      const name = document.createElement("b"),
        info = document.createElement("p");
      name.textContent = r.name;
      info.textContent = [
        r.era,
        r.group,
        r.unlock === "BASE" ? "Available from start" : r.unlock,
      ].join(" · ");
      card.append(name);
      if (r.group !== "Workforce") {
        const purpose = document.createElement("p");
        purpose.textContent =
          r.group === "Items" ? itemUse(r.id) : buildingUse(r.id);
        card.append(purpose);
      }
      card.append(info);
      list.append(card);
    }
    more.hidden = rows.length <= limit;
    field!.querySelector("p")!.textContent =
      Math.min(limit, rows.length) + " of " + rows.length + " entries";
  }
  search.oninput = group.onchange = () => {
    limit = 32;
    render();
  };
  more.onclick = () => {
    limit += 32;
    render();
  };
  render();
}
