import {
  type Camp,
  type Project,
  type Action,
  definition,
  jobs,
  gate,
  mass,
  items,
  count,
  evidence,
  projects,
  distance,
  weather,
  sources,
  left,
  suitable,
} from "../../packages/simulation/survival.ts";
import { type Frame, x, z } from "../../packages/simulation/world.ts";
export type Live = Frame & { camp: Camp; error: string };
const title = (s: string) =>
  s.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase());
const list = (d: Record<string, number>) =>
  Object.entries(d)
    .map(([k, v]) => v + " " + items[k]!.name)
    .join(", ");
export function controls(
  send: (a: Action) => void,
  stop: () => void,
  preview: (id: string) => void,
  signal: AbortSignal,
) {
  const root = document.getElementById("camp")!,
    hud = document.getElementById("vitals")!;
  let frame: Live,
    target = -1,
    turned = false,
    page = "Gather",
    pin = 0;
  const open = () => {
    stop();
    root.hidden = false;
    render();
  };
  root.hidden = true;
  document.getElementById("campOpen")!.onclick = hud.onclick = open;
  function update(f: Live, i: number, r: boolean) {
    frame = f;
    target = i;
    turned = r;
    const s = f.camp;
    const clock = (n: number) => String(n).padStart(2, "0");
    hud.innerText =
      "Day " +
      (1 + Math.floor(s.minute / 1440)) +
      " · " +
      clock(Math.floor(s.minute / 60) % 24) +
      ":" +
      clock(s.minute % 60) +
      " · " +
      weather(s) +
      "\nFood " +
      Math.ceil(s.food / 500) +
      "   Water " +
      Math.ceil(s.drink / 500) +
      "   Rest " +
      Math.ceil(s.energy / 480) +
      "   HP " +
      Math.ceil(s.health / 500);
    if (!root.hidden) render();
  }
  function render() {
    const s = frame.camp,
      at = frame.at,
      i = target < 0 ? at : target,
      scroll = root.scrollTop;
    const callbacks: (() => void)[] = [];
    const btn = (label: string, fn: () => void, active = false) =>
      '<button class="' +
      (active ? "primary" : "") +
      '" data-c="' +
      (callbacks.push(fn) - 1) +
      '">' +
      label +
      "</button>";
    const action = (label: string, a: Action, primary = false) =>
      btn(label, () => send(a), primary);
    const row = (name: string, body: string, buttons = "") =>
      "<article><b>" +
      name +
      "</b><p>" +
      body +
      "</p>" +
      buttons +
      "</article>";
    let html =
      '<button id="closeCamp">Close</button><small>' +
      hud.innerText.split("\n")[0] +
      "</small><h2>Field journal</h2>" +
      hud.innerText.split("\n")[1] +
      "<nav>";
    for (const tab of ["Gather", "Pack", "Craft", "Build", "Study", "Age"])
      html += btn(
        tab,
        () => {
          page = tab;
          root.scrollTop = 0;
          render();
        },
        page === tab,
      );
    html +=
      '</nav><div id="feedback" role="status">' +
      (frame.error ? "Action blocked" : "") +
      "</div>";
    if (s.work) {
      const w = s.work;
      html += row(
        title(definition(w.id, w.option).name),
        w.remaining + " min left · Inputs reserved",
        action("Work 15 min", { type: "work" }) +
          action("Finish", { type: "finish" }, true) +
          action("Cancel", { type: "cancel" }),
      );
    }
    const project = (j: Project, site = i, extra = "") => {
      const missing = j.requires.filter((t) => !s.known.includes(t));
      const cost = list(j.cost);
      const notes = [
        j.kind === "technologies" ? j.id : "",
        j.id === "P-K1"
          ? "Observe a resource first"
          : j.id === "P-A3"
            ? "Track wildlife first"
            : "",
        cost && "Uses " + cost,
        j.tools.length ? "Equip " + j.tools.join(", ") : "",
        j.station !== "hand" ? title(j.station) : "",
        j.minutes + " min",
        extra,
        missing.length ? "Requires " + missing.join(", ") : "",
      ]
        .filter(Boolean)
        .join(" · ");
      const name =
        title(j.name) + (j.option > 1 ? " · Option " + j.option : "");
      let buttons =
        j.kind === "facilities"
          ? btn("Place preview", () => {
              root.hidden = true;
              preview(j.id);
            })
          : "";
      if (!missing.length && !s.work)
        buttons += action(
          "Begin " + name,
          { type: "begin", id: j.id, option: j.option, i: site, turned },
          true,
        );
      return row(name, notes, buttons);
    };
    if (page === "Gather") {
      html +=
        action("Sleep 8 h", { type: "sleep" }) +
        action("Wait 1 h", { type: "wait" }) +
        action("Observe", {
          type: "observe",
          i:
            frame.cells.find((c) => c.i === i && c.feature)?.i ??
            frame.cells.find((c) => c.feature && distance(c.i, at) <= 3)?.i ??
            i,
        });
      html +=
        "<p>Within three tiles. Begin a task, then choose Finish. Time advances through work, travel and rest. Eat and drink in Pack. Observe a nearby tree for tracks.</p>";
      const options = frame.cells
        .filter((c) => c.visible && distance(c.i, at) <= 3)
        .sort((a, b) => Number(b.i === i) - Number(a.i === i));
      const shown = new Set<string>();
      for (const c of options) {
        for (const id of sources(c)) {
          if (!left(s, c.i, id) || shown.has(id)) continue;
          shown.add(id);
          const tracks =
            id === "hunt_game"
              ? action("Track wildlife", { type: "observe", i: c.i })
              : "";
          const job = definition(id);
          html +=
            project(
              job,
              c.i,
              list(job.output) +
                " • " +
                x(c.i) +
                ", " +
                z(c.i) +
                " · " +
                left(s, c.i, id) +
                (id === "hunt_game" ? " deer" : " batches"),
            ) + tracks;
        }
      }
    } else if (page === "Pack") {
      html +=
        "<p>" +
        s.bag.length +
        " / 24 slots · " +
        (mass(s) / 1000).toFixed(2) +
        " / 50 kg" +
        (mass(s) > 30000 ? " · Over 30 kg, slower travel" : "") +
        '</p><div class="quick">' +
        s.bar
          .map((k, n) =>
            action(n + 1 + " " + (k ? items[k]!.name : "—"), {
              type: "use",
              id: k,
            }),
          )
          .join("") +
        "</div>";
      html +=
        '<p>Hotbar slot <select id="bind">' +
        s.bar
          .map(
            (_, n) =>
              "<option " +
              (pin === n ? "selected" : "") +
              ">" +
              (n + 1) +
              "</option>",
          )
          .join("") +
        "</select></p>";
      if (!s.bag.length) html += "Gather supplies to fill your pack.";
      for (const id of new Set(s.bag.map((l) => l.id))) {
        const item = items[id]!,
          use = item.food
            ? "Eat"
            : id === "water"
              ? "Drink"
              : item.slot ||
                  ["back_basket", "forager_pouch", "carrying_pouch"].includes(
                    id,
                  )
                ? "Equip / remove"
                : "";
        const detail = s.bag
          .filter((l) => l.id === id)
          .map(
            (l) =>
              l.n +
              " × Q" +
              l.q +
              (Object.values(s.gear).includes(l.uid) ? " equipped" : "") +
              (item.wear ? " · " + Math.ceil(l.hp / 100) + "%" : "") +
              (item.life
                ? " · " + Math.ceil((l.until - s.minute) / 60) + "h left"
                : ""),
          )
          .join("<br>");
        html += row(
          item.name + " × " + count(s, id),
          detail,
          (use ? action(use, { type: "use", id }, true) : "") +
            action("Pin", { type: "pin", id, slot: pin }) +
            action("Drop one", { type: "drop", id }),
        );
      }
    } else if (page === "Age") {
      html += row(
        "Neolithic entry",
        projects(s).length +
          " required projects left • " +
          projects(s).join(", ") +
          "<br>" +
          gate.milestones
            .map((m, k) => (evidence(s)[k] ? "✓ " : "○ ") + m)
            .join("<br>"),
        s.approved
          ? "Approved • Neolithic content begins in A3"
          : action("Approve advancement", { type: "advance" }),
      );
    } else {
      const kind =
        page === "Build"
          ? "facilities"
          : page === "Craft"
            ? "recipes"
            : "technologies";
      if (page === "Build") {
        html +=
          "<p>Site " +
          x(i) +
          ", " +
          z(i) +
          ". Preview, tap the ground and reopen Camp to build.</p>";
        for (const b of s.sites.filter((b) => distance(at, b.i) <= 3)) {
          html += row(
            title(b.id),
            Math.ceil(b.hp / 100) + "% • " + x(b.i) + ", " + z(b.i),
            action("Repair", { type: "repair", i: b.i }) +
              action("Salvage", { type: "salvage", i: b.i }),
          );
          if (b.id === "experimental_garden")
            html +=
              b.planted === undefined
                ? project(definition("trial_crop"), b.i)
                : row(
                    "Trial crop",
                    (b.tended ?? 0) +
                      " / 2 days tended. Tend daily with water or rain.",
                    action("Tend", { type: "tend", i: b.i }) +
                      action("Harvest", { type: "harvest", i: b.i }),
                  );
          if (b.id === "wild_plant_stewardship")
            html += project(definition("stewarded_forage"), b.i);
        }
      }
      if (page === "Study")
        html +=
          "<p>" +
          s.known.length +
          " / 40 studied · " +
          s.known.join(", ") +
          "</p>";
      const available = (j: Project) =>
        Number(j.requires.every((t) => s.known.includes(t)));
      for (const j of jobs
        .filter((j) => j.kind === kind && !s.known.includes(j.id))
        .sort((a, b) => available(b) - available(a)))
        html += project(
          j,
          i,
          page === "Build"
            ? suitable(s, frame, i, j, turned)
              ? "Clear"
              : "Blocked"
            : list(j.output),
        );
    }
    root.innerHTML = html;
    root.scrollTop = frame.error || s.work ? 0 : scroll;
    document.getElementById("feedback")!.textContent = frame.error;
    document.getElementById("closeCamp")!.onclick = () => (root.hidden = true);
    const selector = document.querySelector<HTMLSelectElement>("#bind");
    if (selector)
      selector.onchange = () => {
        pin = selector.selectedIndex;
        render();
      };
    root
      .querySelectorAll<HTMLButtonElement>("[data-c]")
      .forEach((b) => (b.onclick = () => callbacks[Number(b.dataset.c)]!()));
  }
  window.addEventListener(
    "keydown",
    (e) => {
      if (e.repeat || !frame) return;
      if (e.code === "Escape") {
        root.hidden = true;
        return;
      }
      if (e.code === "KeyI") {
        page = "Pack";
        open();
      }
      if (/^Digit[1-6]$/.test(e.code) && root.hidden) {
        const id = frame.camp.bar[Number(e.key) - 1];
        if (id) send({ type: "use", id });
      }
    },
    { signal },
  );
  return { update, active: () => !root.hidden };
}
