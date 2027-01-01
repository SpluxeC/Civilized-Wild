import {
  basics,
  nearbyStations,
  stationType,
  stationRecipes,
} from "../../packages/simulation/basics.ts";
import { badge, fieldPanel, bindField } from "./field.ts";
import {
  controls as services12,
  online,
  digitalFleet,
  onGrid,
} from "../../packages/simulation/digital.ts";
import {
  utilityDescriptions,
  digitalGate,
  digitalProjects,
  digitalEvidence,
  electric,
  mounted,
  motors,
} from "../../packages/simulation/mechanized.ts";
import {
  mechanizedGate,
  mechanizedProjects,
  mechanizedEvidence,
  boilers,
  staged,
  powered,
  route,
} from "../../packages/simulation/industrial.ts";
import { wholesale } from "../../packages/simulation/bronze.ts";
import {
  industrialGate,
  industrialProjects,
  industrialEvidence,
  labs,
  costOfStudy,
  parents,
} from "../../packages/simulation/renaissance.ts";
import {
  renaissanceGate,
  renaissanceProjects,
  renaissanceEvidence,
  windy,
} from "../../packages/simulation/medieval.ts";
import {
  medievalGate,
  medievalProjects,
  medievalEvidence,
  services,
  visitKey,
  supplies,
  wage,
} from "../../packages/simulation/iron.ts";
import {
  ironGate,
  ironProjects,
  ironEvidence,
  prices,
  contracts,
  available,
  routes,
} from "../../packages/simulation/bronze.ts";
import {
  bronzeProjects,
  bronzeEvidence,
  bronzeGate,
  pasture,
  plots,
  mature,
} from "../../packages/simulation/neolithic.ts";
import { age, day, reason, stores } from "../../packages/simulation/town.ts";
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
const digitalNames = new Map(
  jobs.filter((j) => j.era === "Digital").map((j) => [j.id, j.name]),
);
const title = (s: string) =>
  digitalNames.get(s) ??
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
  book: {
    progress: () =>
      { step: number; total: number; label: string; why: string } | undefined;
    next: () => void;
    leave: () => void;
    save: () => void;
    exportCopy: () => void;
    status: () => string;
    stats: () => string;
  },
) {
  const root = document.getElementById("camp")!,
    hud = document.getElementById("vitals")!;
  const tracker = document.getElementById("objective") as HTMLButtonElement;
  let expanded = false,
    station = -1,
    muted = false;
  function pickStation() {
    const b = nearbyStations(frame.camp, frame.at).find((b) =>
      b.tiles.includes(target),
    );
    station = b?.i ?? -1;
  }
  function track() {
    const s = frame.camp,
      { next, steps, completed } = basics(s);
    tracker.hidden = !!book.progress() || muted || !next;
    if (!next) return;
    tracker.dataset.task = next.id;
    tracker.textContent =
      completed +
      1 +
      " / " +
      steps.length +
      "  ·  " +
      (s.work
        ? "Finish " + title(definition(s.work.id, s.work.option).name)
        : next.title) +
      "  ›";
    tracker.onclick = () => {
      page = s.work ? "Gather" : next.tab;
      if (page === "Build") target = -1;
      station = -1;
      expanded = false;
      root.scrollTop = 0;
      open();
    };
  }
  let frame: Live,
    target = -1,
    turned = false,
    page = book.progress() ? "Guide" : "Gather",
    pin = 0;
  const open = () => {
    stop();
    root.hidden = false;
    render();
    document.getElementById("closeCamp")?.focus();
  };
  root.hidden = true;
  document.getElementById("campOpen")!.onclick = hud.onclick = () => {
    if (page === "Craft") pickStation();
    open();
  };
  function update(f: Live, i: number, r: boolean) {
    frame = f;
    track();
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
    const { next, completed, steps } = basics(s);
    const goal = !book.progress() && !muted ? next : undefined;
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
      "</small><h2>" +
      page +
      "</h2><div class='statusLine'>" +
      hud.innerText.split("\n")[1] +
      '</div><div class="campTabs">' +
      btn(expanded ? "Less" : "All", () => {
        expanded = !expanded;
        render();
      }) +
      '<nav aria-label="Camp sections" class="' +
      (expanded ? "expanded" : "") +
      '">';
    for (const tab of [
      "Gather",
      "Pack",
      "Craft",
      "Build",
      "Study",
      ...(s.digital ? ["Digital"] : []),
      ...(s.mechanized ? ["Motor"] : []),
      ...(s.industrial ? ["Industry"] : []),
      ...(s.renaissance ? ["Research"] : []),
      "People",
      "Stores",
      ...(s.approved ? ["Village"] : []),
      ...(s.bronze ? ["Trade"] : []),
      ...(s.iron ? ["Town"] : []),
      "Age",
      "Index",
      "Guide",
      "Save",
    ])
      html += btn(
        tab,
        () => {
          if (tab === "Craft") pickStation();
          page = tab;
          expanded = false;
          root.scrollTop = 0;
          render();
        },
        page === tab,
      );
    html +=
      '</nav></div><div id="feedback" role="status">' +
      (frame.error ? "Action blocked" : "") +
      "</div>";
    if (
      goal &&
      !s.work &&
      page !== "Guide" &&
      page !== "Save" &&
      page !== "Index" &&
      (page !== "Craft" || station === -1)
    ) {
      const here = goal.tab === page && (page !== "Craft" || station === -1);
      html +=
        '<section class="nextGoal"><strong>' +
        (completed + 1) +
        " / " +
        steps.length +
        " · " +
        goal.title +
        "</strong>" +
        (here
          ? "<p>" + goal.hint + "</p>"
          : btn("Go to " + goal.tab, () => {
              page = goal.tab;
              if (page === "Build") target = -1;
              station = -1;
              root.scrollTop = 0;
              render();
            })) +
        "</section>";
    }
    if (s.work && page !== "Guide" && page !== "Save") {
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
        j.id === "P-K1"
          ? "Observe a resource first"
          : j.id === "P-A3"
            ? "Track wildlife first"
            : "",
        parents[j.id] ? "Select existing " + parents[j.id]!.join(" or ") : "",
        j.observation ? "Observe a resource first" : "",
        cost && "Uses " + cost,
        j.tools
          .map(
            (t) => (staged(t) || mounted(t) ? "On site " : "Equip ") + title(t),
          )
          .join(", "),
        j.era === "Digital" && onGrid(j.station)
          ? "Electricity " + Math.ceil(j.minutes / 120) + " plus losses"
          : j.era === "Mechanized" && electric.includes(j.station)
            ? "Electricity " + Math.ceil(j.minutes / 45) + " plus losses"
            : powered.includes(j.station)
              ? "Power " +
                Math.ceil(j.minutes / 30) +
                " plus transmission losses"
              : "",
        !["hand", "field_or_hand", "field_site"].includes(j.station) &&
        page !== "Craft"
          ? title(j.station)
          : "",
        j.minutes + " min",
        extra,
        missing.length
          ? "Study " + missing.map((t) => title(definition(t).name)).join(", ")
          : "",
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
      if (parents[j.id] && !missing.length && !s.work)
        for (const b of s.sites.filter(
          (b) =>
            parents[j.id]!.includes(b.id) &&
            !b.upgrade &&
            distance(b.i, at) <= 3,
        ))
          buttons += action(
            "Upgrade " + title(b.id) + " · " + x(b.i) + ", " + z(b.i),
            { type: "begin", id: j.id, i: b.i, option: j.option },
          );
      return row(
        (j.kind === "facilities"
          ? badge("Buildings", j.id)
          : badge("Items", Object.keys(j.output)[0] ?? "")) + name,
        notes,
        buttons,
      );
    };
    if (page === "Index") html += fieldPanel;
    else if (page === "Guide") {
      const g = book.progress();
      if (!g && !s.approved) {
        html +=
          '<section class="nextGoal"><strong>First camp · ' +
          completed +
          " / " +
          steps.length +
          "</strong><ol>" +
          steps
            .map((t) => "<li>" + (t.done ? "✓ " : "") + t.title + "</li>")
            .join("") +
          "</ol>" +
          (next
            ? btn(muted ? "Show objectives" : "Hide objectives", () => {
                muted = !muted;
                track();
                render();
              })
            : "First camp complete. Open Age to plan your next steps.") +
          "</section>";
      }
      if (g)
        html += row(
          "Lesson " + g.step + " of " + g.total,
          g.why + "<br><small>Other actions switch to free play</small>",
          btn(g.label, book.next, true) + btn("Leave guide", book.leave),
        );
      else
        html += row(
          s.digital
            ? "Welcome to the Digital Era"
            : s.mechanized
              ? "Welcome to the Mechanized Age"
              : s.industrial
                ? "Welcome to the Industrial Age"
                : s.renaissance
                  ? "Welcome to the Renaissance"
                  : s.medieval
                    ? "Welcome to the Medieval Age"
                    : s.iron
                      ? "Welcome to the Iron Age"
                      : s.bronze
                        ? "Welcome to the Bronze Age"
                        : s.approved
                          ? "Welcome to the Neolithic"
                          : "Life in the valley",
          s.digital
            ? "Open Digital to collect renewable power, connect a lab and run fixed robotic workcells. Study at the applied engineering laboratory. Age lists optional projects for the final sandbox."
            : s.mechanized
              ? "Start with D-K4 imports or local feedstocks. Use Industry to fire a power station, connect it through a grid substation and staff services in Town. Motor handles road and air transport. Stage heavy building components in a factory yard within eight tiles."
              : s.industrial
                ? "Smelt steel with iron and fuel. Build a steam workshop, fire it in Industry and craft standardized parts. Use Town for public services. Age tracks Mechanized entry."
                : s.renaissance
                  ? "Research with residents at an academy or workshop. Use Trade at an exchange office with a standard contract. Start Industrial entry under Age."
                  : s.medieval
                    ? "Refine iron and fuel into steel. Use an iron workshop to make specialist tools and the guild workbench. Town offers training and public services. Age tracks Renaissance progress."
                    : s.iron
                      ? "Gather iron and limestone at outcrops or glass feedstock at the river. Load heavy building materials into a cart in Trade. Construction draws from cargo first. Use Town to fund services."
                      : s.bronze
                        ? "Gather ores at stone outcrops or import them at the exchange. Craft at furnaces, study B-V1 for coins and B-V2 for caravans. Open Trade to manage orders and cargo."
                        : s.approved
                          ? "Study at a craft bench, build farms and workshops and open Village to operate nearby facilities. Age shows bronze requirements."
                          : "Gather food and water. Tap Stop, then use supplies in Pack. Build a work area. Study the projects under Age, then sleep under shelter. Choose Guided start on the title screen for a separate walkthrough.",
        );
      html += row(
        "Controls",
        "Move with the stick, arrow keys or WASD. Tap or click a tile for actions. Shift-click to walk directly. Pinch the map or use the mouse wheel to zoom. Q and E turn the view. Center or R resets the view. C opens camp, I opens Pack and Escape closes the journal. Use Tab and Enter to choose an action.",
      );
    } else if (page === "Save") {
      html += row(
        "World checkpoint",
        book.status(),
        btn("Save now", book.save, true) + btn("Export copy", book.exportCopy),
      );
      html += row(
        "Local storage",
        "Autosaves every minute while playing and on major changes. Keep an exported backup. Import from Saved worlds to start a separate copy.",
      );
      html += row("Rendering", book.stats());
    } else if (page === "Gather") {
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

      const options = frame.cells
        .filter((c) => c.visible && distance(c.i, at) <= 3)
        .sort((a, b) => Number(b.i === i) - Number(a.i === i));
      const shown = new Set<string>();
      let later = "",
        first = "",
        rest = "";
      for (const c of options) {
        for (const id of sources(c)) {
          if (!left(s, c.i, id) || shown.has(id)) continue;
          shown.add(id);
          const tracks =
            id === "hunt_game"
              ? action("Track wildlife", { type: "observe", i: c.i })
              : "";
          const job = definition(id);
          if (job.era === "Digital" && !s.digital) continue;
          if (job.era === "Mechanized" && !s.mechanized) continue;
          if (job.era === "Industrial" && !s.industrial) continue;
          if (job.era === "Renaissance" && !s.renaissance) continue;
          if (job.era === "Medieval" && !s.medieval) continue;
          if (job.era === "Iron" && !s.iron) continue;
          if (job.era === "Bronze" && !s.bronze) continue;
          if (job.era === "Neolithic" && !s.approved) continue;
          const card =
            project(
              job,
              c.i,
              "Gather until stopped · " + list(job.output) + " per batch",
            ) + tracks;
          if (id === goal?.id) first = card;
          else if (job.requires.some((t) => !s.known.includes(t)))
            later += card;
          else rest += card;
        }
      }
      html +=
        first +
        rest +
        (later
          ? "<details><summary>Requires research</summary>" +
            later +
            "</details>"
          : "");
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
          badge("Items", id) + item.name + " × " + count(s, id),
          detail,
          (use ? action(use, { type: "use", id }, true) : "") +
            action("Pin", { type: "pin", id, slot: pin }) +
            action("Drop one", { type: "drop", id }),
        );
      }
    } else if (page === "People" || page === "Stores") {
      const t = s.town,
        o = t.offer,
        depots = stores(s);
      const coords = (v: number) => x(v) + ", " + z(v);
      const summary = (lots: typeof s.bag) =>
        lots.map((l) => items[l.id]!.name + " × " + l.n).join(", ") || "Empty";
      const tick =
        action("Wait 1 h", { type: "wait" }) +
        action("Sleep 8 h", { type: "sleep" });
      if (page === "People") {
        const why = reason(s, o?.names.length ?? (t.arrivals ? 2 : 1));
        html += row(
          "Settlement · " + (t.people.length + 1),
          "Leader age " +
            Math.floor((day(s) - t.yearBorn) / 120) +
            " · " +
            t.people.length +
            " other residents<br>" +
            t.message,
          tick,
        );
        if (o)
          html += row(
            o.names.join(" and "),
            o.path
              ? "On the trail · " + o.path.length + " steps left"
              : (why || "Ready to admit. The household will travel together.") +
                  " Offer closes on day " +
                  (o.expires + 1),
            o.path
              ? ""
              : action("Welcome", { type: "invite", person: o.id }, true) +
                  action("Decline", { type: "decline", person: o.id }),
          );
        else
          html += row(
            "Next visitors",
            why ||
              "Qualified days " +
                t.eligible +
                " / 2 · New offers at least three days apart.",
          );
        html +=
          "<p>Work hours 07–12 and 13–18. Reserve one job per adult. Use Stores to set targets. Meet nearby to build trust.</p>";
        for (const p of t.people) {
          const job = p.order,
            years = age(s, p);
          let actions = action("Visit", { type: "visit", person: p.id });
          if (job)
            actions +=
              action(job.priority === 1 ? "Prioritize" : "Normal priority", {
                type: "prioritize",
                person: p.id,
              }) + action("Release", { type: "release", person: p.id });
          else if (years >= 18 && !p.retired) {
            if (years < 65)
              for (const b of depots) {
                const assign = (label: string, id: string, role: string) =>
                  action(label, {
                    type: "assign",
                    id,
                    role,
                    i: b.i,
                    person: p.id,
                  });
                actions +=
                  "<p>Deliver to " +
                  title(b.id) +
                  " · " +
                  coords(b.i) +
                  "</p>" +
                  assign("Forage", "wild_food", "gather") +
                  assign("Draw water", "water", "gather") +
                  assign("Farm", "", "farm");
                if (b.id === "communal_ration_point")
                  actions +=
                    assign("Haul water", "water", "haul") +
                    assign("Haul food", "wild_food", "haul") +
                    assign("Haul crops", "crop_food", "haul");
              }
            actions += btn(
              s.health ? "Retire to " + p.name : "Continue as " + p.name,
              () => {
                if (
                  confirm(
                    "Pass leadership to " +
                      p.name +
                      "? Personal goods stay with their owner or estate.",
                  )
                )
                  send({ type: "succession", person: p.id });
              },
            );
          }
          html += row(
            p.name + " · " + years,
            "Household " +
              p.family +
              " · Home " +
              coords(p.home) +
              " · At " +
              coords(p.at) +
              "<br>Trust " +
              p.trust +
              (p.hungry ? " • Needs food and water" : "") +
              "<br>" +
              (job
                ? title(job.role) +
                  " · Priority " +
                  job.priority +
                  " · " +
                  job.via.length +
                  " steps · Cargo " +
                  summary(job.cargo)
                : years < 18
                  ? "Dependent"
                  : p.retired || years >= 65
                    ? "Retired"
                    : "Available") +
              "<br>" +
              Object.entries(p.skills)
                .map(([k, n]) => title(k) + " " + n)
                .join(" · "),
            actions,
          );
        }
        if (!s.health)
          html += action("Request a new settler", { type: "succession" });
        t.archives.forEach((a, slot) => {
          html += row(
            a.dead ? "Estate at " + coords(a.at) : "Retained by retired leader",
            summary(a.lots),
            a.dead
              ? a.lots
                  .map((l) =>
                    action("Recover " + items[l.id]!.name, {
                      type: "claim",
                      slot,
                      id: l.id,
                    }),
                  )
                  .join("")
              : "",
          );
        });
      } else {
        html += row(
          "Stock targets",
          "Per store · each tap adds two, then wraps to zero. Ration deliveries today " +
            t.served,
          Object.entries(t.targets)
            .map(([id, n]) =>
              action(title(id) + " · " + n, { type: "target", id }),
            )
            .join(""),
        );
        if (!depots.length)
          html +=
            "<p>Research P-V1 and build a communal ration point, or study P-C3 for a covered stockpile. Transfer supplies within three tiles.</p>";
        for (const b of depots) {
          const stock = t.stock[b.i] ?? [];
          const transfer = (lots: typeof stock, op: string) =>
            Array.from(new Set(lots.map((l) => l.id)))
              .filter(
                (k) =>
                  !items[k]!.wear ||
                  (s.digital && b.id === "factory_yard" && !items[k]!.slot) ||
                  (b.id === "factory_yard" &&
                    [
                      "refrigeration_unit",
                      "insulated_cabinet",
                      "engineering_test_bench",
                      "applied_lab_equipment",
                    ].includes(k)),
              )
              .map((id) =>
                action(title(op) + " " + items[id]!.name, {
                  type: op,
                  id,
                  i: b.i,
                }),
              )
              .join("");
          html += row(
            title(b.id) + " · " + coords(b.i),
            summary(stock) + "<br>Move up to five units per trip.",
            distance(at, b.i) <= 3
              ? transfer(stock, "withdraw") + transfer(s.bag, "deposit")
              : "Walk closer to transfer supplies",
          );
        }
      }
    } else if (page === "Village") {
      html += row(
        "Fields and workshops",
        "Use Build to place facilities. Stand within three tiles to operate them. Plant in a field or nursery, water each growing day and harvest after three days (four for orchard fruit). A field channel within two tiles halves manual tending time. Use Craft for workshop recipes.",
        action("Wait 1 h", { type: "wait" }) +
          action("Sleep 8 h", { type: "sleep" }),
      );
      for (const b of s.sites.filter((v) => distance(at, v.i) <= 3)) {
        const operations = jobs.filter(
          (j) =>
            (j.era !== "Digital" || s.digital) &&
            (j.era !== "Mechanized" || s.mechanized) &&
            (j.era !== "Industrial" || s.industrial) &&
            (j.era !== "Renaissance" || s.renaissance) &&
            (j.era !== "Medieval" || s.medieval) &&
            (j.era !== "Iron" || s.iron) &&
            (j.era !== "Bronze" || s.bronze) &&
            j.kind === "operations" &&
            j.buildings.includes(b.id),
        );
        if (b.id === "urban_reservoir")
          html += row(
            "Urban reservoir",
            "Supply four water through an aqueduct within five tiles for one day.",
            action("Stock reservoir", { type: "reservoir", i: b.i }),
          );
        if (b.id === "managed_woodland" && b.matures === undefined)
          html += row(
            "Plant woodland",
            "Collect seeds at a tree outside winter, raise them in a nursery and plant two stocks with one water.",
            action("Plant stand", { type: "plantTrees", i: b.i }),
          );
        if (b.matures !== undefined)
          html += row(
            "Managed trees",
            Math.max(0, Math.ceil((b.matures - s.minute) / 1440)) +
              " days to maturity",
          );
        if (b.id === "dockyard")
          html += row(
            "Dockyard",
            b.vessel
              ? "Berthed vessel #" + b.vessel
              : "Empty berth. Load boards into a cart and craft a vessel beside water.",
          );
        if (["watermill", "windmill"].includes(b.id))
          html += row(
            title(b.id),
            "Craft flour with four grain. Watermills require nearby water. Wind is " +
              (windy(s) ? "available" : "calm") +
              ". Recovery " +
              Math.max(0, (b.ready ?? 0) - s.minute) +
              " min.",
          );
        if (!operations.length) continue;
        html += row(
          title(b.id) + " · " + x(b.i) + ", " + z(b.i),
          Math.ceil(b.hp / 100) + "% condition",
        );
        if (b.id === "animal_pen") {
          const herd = b.herd,
            animals = herd?.animals ?? [];
          html += row(
            "Grazers · " + animals.length + " / " + (4 + pasture(s, b)),
            "Catch up to four adults near trees with game. Each costs one feed and one water. Build nearby pasture for offspring. Protect four mature breeders. Feed daily to grow fiber and support pregnancies.<br>" +
              (herd && herd.fedUntil > s.minute
                ? "Provisioned for " +
                  Math.ceil((herd.fedUntil - s.minute) / 60) +
                  " h"
                : "Needs daily care") +
              "<br>" +
              animals
                .map(
                  (a) =>
                    "#" +
                    a.id +
                    " " +
                    (a.female ? "Female" : "Male") +
                    " · " +
                    a.age +
                    " days · Health " +
                    a.health +
                    (mature(a) ? " · Mature" : "") +
                    (a.pregnancy
                      ? " · Birth in " + a.pregnancy + " cared days"
                      : "") +
                    (a.fiber ? " · Fiber ready" : ""),
                )
                .join("<br>"),
            action("Capture grazer", { type: "capture", i: b.i }) +
              action("Feed and water", { type: "feed", i: b.i }),
          );
        }
        if (b.id === "exchange_point")
          html +=
            "<p>Barter consumes dried food and a sack. Keep a barter record. Each supplier has 12 lots for this world.</p>";
        if (b.id === "net_drying_rack")
          html +=
            "<p>Use a net near a stocked fishing tile within three tiles of the rack.</p>";
        if (b.planted !== undefined)
          html += row(
            title(b.crop!),
            b.tended +
              " days tended · " +
              Math.floor((s.minute - b.planted) / 1440) +
              " days since planting",
            action("Tend", { type: "tend", i: b.i }) +
              action("Harvest", { type: "harvest", i: b.i }),
          );
        else
          for (const job of operations)
            html += project(
              job,
              b.i,
              list(job.output) +
                (job.id.startsWith("import_")
                  ? " · " +
                    (12 - (s.used["trade:" + job.id] ?? 0)) +
                    " offers left"
                  : ""),
            );
      }
    } else if (page === "Research") {
      html += row(
        "Concurrent research · " +
          s.studies.filter((t) => t.remaining).length +
          " active",
        "Budget " +
          s.civic.budget +
          " coins. Each researcher needs a free slot, food and a route. Wages are reserved at one coin per hour rounded up. Each adult works up to 600 minutes per day. After work starts, cancellation uses the samples and pays for completed hours. Collect retained tools here.",
        action("Rest 8 h", { type: "sleep" }) +
          action("Wait 1 h", { type: "wait" }),
      );
      for (const t of s.studies)
        html += row(
          t.id + " · " + title(definition(t.id).name),
          "Site " +
            x(t.site) +
            ", " +
            z(t.site) +
            " · " +
            (t.remaining
              ? t.held.some((l) => l.until <= s.minute)
                ? "Samples spoiled. Cancel project."
                : t.remaining + " minutes left"
              : "Complete"),
          action(t.remaining ? "Cancel " + t.id : "Collect tools " + t.id, {
            type: "recall",
            id: t.id,
          }),
        );
      const nearby = s.sites.filter(
        (b) => labs[b.id] && b.hp > 4000 && distance(at, b.i) <= 3,
      );
      if (!nearby.length)
        html += row(
          "Move closer",
          "Within three tiles of a guild workshop, engineering workshop, academy, optical observation laboratory or industrial research institute.",
        );
      for (const b of nearby) {
        const open =
          labs[b.id]! -
          s.studies.filter((t) => t.site === b.i && t.remaining).length;
        html += row(
          title(b.id) + " · " + open + " free slots",
          "Location " + x(b.i) + ", " + z(b.i),
        );
        if (open)
          for (const j of jobs.filter(
            (j) =>
              ((s.digital &&
                j.era === "Digital" &&
                [
                  "university",
                  "computing_laboratory",
                  "applied_engineering_laboratory",
                ].includes(b.id) &&
                !j.cost.agricultural_harvester &&
                !j.tools.some(mounted)) ||
                (s.mechanized &&
                  j.era === "Mechanized" &&
                  [
                    "industrial_research_institute",
                    "applied_engineering_laboratory",
                  ].includes(b.id) &&
                  !j.tools.some(mounted)) ||
                j.era === "Renaissance" ||
                (s.industrial &&
                  j.era === "Industrial" &&
                  !j.tools.some(staged))) &&
              j.kind === "technologies" &&
              j.requires.every((k) => s.known.includes(k)) &&
              !s.known.includes(j.id) &&
              s.work?.id !== j.id &&
              !s.studies.some((t) => t.id === j.id),
          )) {
            html += row(
              j.id + " · " + j.name + " · " + costOfStudy(j.minutes) + " coins",
              list(j.cost) +
                (j.tools.length
                  ? " · Retain " + j.tools.map(title).join(", ")
                  : ""),
              s.town.people
                .filter(
                  (p) =>
                    !p.retired &&
                    !p.order &&
                    !p.hungry &&
                    age(s, p) >= 18 &&
                    age(s, p) < 65 &&
                    !s.studies.some((t) => t.worker === p.id && t.remaining),
                )
                .map((p) =>
                  action(
                    "Assign " +
                      p.name +
                      " · " +
                      j.id +
                      (j.option > 1 ? " · Option " + j.option : ""),
                    {
                      type: "delegate",
                      id: j.id,
                      option: j.option,
                      i: b.i,
                      person: p.id,
                    },
                  ),
                )
                .join(""),
            );
          }
      }
    } else if (page === "Trade") {
      const e = s.exchange,
        o = e.shipment;
      const vendor = (id: string) =>
        e.vendor.reduce((n, l) => n + (l.id === id ? l.n : 0), 0);
      html += row(
        "Market · " + count(s, "currency_token") + " coins",
        "Study B-V1 and stand near a market. The visiting merchant has " +
          vendor("currency_token") +
          " coins. Each offer exchanges one item. Mint at a treasury using Craft and withdraw coins in Stores. Issued " +
          e.issued +
          " · remaining issue rights " +
          e.allowance +
          " · completed trades " +
          e.trades,
      );
      if (s.known.includes("B-V1"))
        for (const [id, bid] of Object.entries(
          s.industrial
            ? { ...wholesale, ...contracts, ...prices }
            : s.renaissance
              ? { ...contracts, ...prices }
              : prices,
        ))
          html += row(
            items[id]!.name,
            (Object.hasOwn(wholesale, id)
              ? "Wholesale market · Uses commercial order record · "
              : Object.hasOwn(contracts, id)
                ? "Exchange office · Retain standard contract · "
                : "") +
              "Merchant " +
              vendor(id) +
              " · Pack " +
              count(s, id),
            action("Buy " + title(id) + " · " + (bid + 1), {
              type: "buy",
              id,
            }) +
              action("Sell " + title(id) + " · " + bid, { type: "sell", id }),
          );
      html += row(
        "Caravan · " + e.deliveries + " received",
        "Study B-V2. Dispatch from Village with two caravan loads and a barter record. Collect at the same stop after three days.<br>" +
          Object.keys(routes)
            .filter(
              (id) =>
                (s.iron || definition(id).era !== "Iron") &&
                (s.digital || definition(id).era !== "Digital") &&
                (s.mechanized || definition(id).era !== "Mechanized") &&
                (s.industrial || definition(id).era !== "Industrial") &&
                (s.renaissance || definition(id).era !== "Renaissance"),
            )
            .map(
              (id) => title(id) + " · " + available(s, id) + " left this week",
            )
            .join("<br>"),
        action("Sleep 8 h", { type: "sleep" }),
      );
      if (o)
        html += row(
          "Order #" + o.serial + " · " + title(o.id),
          "Stop " +
            x(o.stop) +
            ", " +
            z(o.stop) +
            " · " +
            Math.max(0, Math.ceil((o.due - s.minute) / 60)) +
            " hours left",
          action("Collect delivery", { type: "collect", i: o.stop }),
        );
      html += row(
        (e.cart?.id === "heavy_wagon" ? "Wagon · " : "Handcart · ") +
          (
            e.cargo.reduce((g, l) => g + items[l.id]!.grams * l.n, 0) / 1000
          ).toFixed(1) +
          (e.cart?.id === "heavy_wagon" ? " / 160 kg" : " / 80 kg"),
        "Hitch a crafted handcart to carry supplies. Empty it before detaching.",
        action(e.cart ? "Detach cart" : "Hitch cart", { type: "hitch" }) +
          (s.iron && !e.cart
            ? action("Hitch wagon", { type: "hitch", id: "heavy_wagon" })
            : ""),
      );
      if (e.cart) {
        for (const id of new Set(
          s.bag.filter((l) => !items[l.id]!.wear).map((l) => l.id),
        ))
          html += action("Load " + items[id]!.name, { type: "load", id });
        for (const l of e.cargo)
          html += action("Unload " + items[l.id]!.name + " × " + l.n, {
            type: "unload",
            id: l.id,
          });
      }
    } else if (page === "Town") {
      const c = s.civic;
      html += row(
        "Public budget · " + c.budget + " coins",
        "Fund services at a treasury. I-V2 collects " +
          c.rates.sales +
          "% on market sales and " +
          c.rates.income +
          "% on wages. Fractions carry forward until a full coin is due. Gross wages " +
          c.gross +
          " · Income tax " +
          c.income +
          " · Sales tax " +
          c.sales,
      );
      html += row(
        "Public services",
        "Stand within three tiles. Choose a free, fed adult with a route and enough shift time. Bring the listed supplies. Each action serves one visit. B-V1 enables payment. Capacity resets at midnight.",
        action("Sleep 8 h", { type: "sleep" }),
      );
      for (const b of s.sites.filter((b) => distance(at, b.i) <= 3)) {
        if (b.id === "trade_office" && !c.chartered)
          html += row(
            "Business charter",
            "Register your market business using one charter. I-V3 required.",
            action("Register business", { type: "charter", i: b.i }),
          );
        if (b.id === "treasury_office")
          html += row(
            "Tax policy · " + c.arrears + " due",
            "I-V2 enables tax collection. Tap a rate to raise it or wrap to zero. Chartered firms owe seasonal tax on positive net market receipts and on each working market, covered stall or trading post valued at 100 coins. Every 30 days, unpaid tax becomes due. Collected " +
              c.collected +
              " coins.",
            Object.entries(c.rates)
              .map(([id, n]) =>
                action(title(id) + " " + n + "%", { type: "rate", id, i: b.i }),
              )
              .join("") +
              action("Pay outstanding tax", { type: "settle", i: b.i }),
          );
        if (["treasury", "treasury_office"].includes(b.id))
          html += row(
            title(b.id),
            "Pack · " + count(s, "currency_token") + " coins",
            action("Fund 5 coins", { type: "fund", i: b.i }),
          );
        if (b.id === "register_office" && !s.evidence.includes("registered"))
          html += row(
            "Household records",
            "File one household register yourself in 60 minutes.",
            action("File register", { type: "register", i: b.i }),
          );
        for (const r of services.filter((r) => r.facility_id === b.id)) {
          html += row(
            title(b.id) +
              " · " +
              (c.visits[visitKey(b, r.category)] ?? 0) +
              " / " +
              r.nominal_units_per_day +
              " visits",
            title(r.category) +
              " · " +
              list(supplies[b.id]!) +
              " · " +
              wage(r) +
              " coins · " +
              r.worker_minutes_per_unit +
              " min plus travel",
            s.town.people
              .map((p) =>
                action(
                  "Assign " + p.name + " · " + (c.purses[p.id] ?? 0) + " coins",
                  { type: "service", role: r.category, person: p.id, i: b.i },
                ),
              )
              .join(""),
          );
        }
      }
    } else if (page === "Digital") {
      html += row(
        "Digital Era · 1995–1999",
        "The sandbox continues. All Digital studies are optional. Use Study at an applied engineering laboratory or delegate in Research. Industry and Digital share power lines and distribution hubs.",
      );
      html += row(
        "Power and communications",
        "Collect wind or daylight solar power once per six hours. Connect a network exchange to a computer lab using adjoining footprints or data segments. Both need electricity. Computer lab research pauses offline. Carry a feature phone near a live tower to check the 2G bulletin. A linked administration office can transfer coins from the pack to the town budget using an account record.",
      );
      html += row(
        "Production and water",
        "Stage heavy inputs at a factory yard within eight tiles. For robotic production deposit six standardized parts and two advanced structural materials at the automated factory and bring a calibration instrument. Five staffed water visits at the reuse plant provide ten wastewater units. Connect sanitation works via sewer for recovery. Reclaimed water can irrigate crops.",
      );
      for (const b of s.sites.filter((x) => x.hp > 4000)) {
        const name = title(b.id) + " · " + x(b.i) + ", " + z(b.i);
        if (b.id === "modern_water_reuse_plant")
          html += row(name, (b.waste ?? 0) + " wastewater collected");
        if (!Object.hasOwn(services12, b.id)) continue;
        let info =
          (b.charge !== undefined
            ? ((b.untilPower ?? 0) > s.minute ? b.charge : 0) +
              " units remaining · "
            : "") +
          (distance(b.i, at) <= 3 ? "In reach" : "Move within three tiles");
        if (
          b.id === "communications_tower" &&
          distance(b.i, at) <= 12 &&
          online(s, b) &&
          count(s, "connected_device")
        )
          info +=
            " · 2G bulletin · " +
            s.sites.filter((x) => x.hp <= 4000).length +
            " facilities down · " +
            s.studies.filter((t) => t.remaining).length +
            " studies active";
        if (online(s, b))
          info += " · Online for " + (b.servedUntil! - s.minute) + " min";
        if ((b.servedUntil ?? 0) > s.minute) {
          if (b.id === "environmental_monitoring_center")
            info +=
              " · In six hours " + weather({ ...s, minute: s.minute + 360 });
          if (b.id === "utility_monitoring_station" && online(s, b))
            info +=
              " · Stored and generated " +
              s.sites.reduce(
                (v, x) =>
                  v +
                  (x.hp > 4000 && (x.untilPower ?? 0) > s.minute
                    ? (x.charge ?? 0)
                    : 0),
                0,
              );
          if (b.id === "modern_fulfillment_warehouse" && online(s, b))
            info +=
              " · " +
              (s.town.stock[b.i] ?? [])
                .map((l) => l.n + " " + items[l.id]!.name)
                .join(", ");
        }
        html += row(
          name,
          info,
          distance(b.i, at) <= 3
            ? action(services12[b.id]!, { type: "operateDigital", i: b.i })
            : "",
        );
      }
    } else if (page === "Motor") {
      html += row(
        "Road and air transport",
        "Deposit freight in Stores at a garage or hangar. Connect garages by motor roads. Count on 50 kg for cars, 240 kg for trucks and 100 kg for planes. Flights require clear weather and an airfield within eight tiles of each hangar. Buses take one adult with a transfer ticket. Fund wages in Town.",
      );
      html += row(
        "Equipment",
        "Harvest motorized fields in person with refined transport fuel and a machine parked within eight tiles. Repairs take two standardized parts and a rubber seal. Use Craft to service cars, trucks and buses. Use Town to dispatch an ambulance from a garage linked to its station.",
      );
      for (const v of s.fleet.filter((v) => motors.includes(v.id))) {
        const b = s.sites.find((x) => x.i === v.at);
        if (!b) continue;
        const near = distance(at, b.i) <= 3;
        html += row(
          title(v.id) + " · " + Math.floor(v.hp / 100) + "%",
          title(b.id) + " · " + x(b.i) + ", " + z(b.i),
          near && v.hp < 10000
            ? action("Maintain", { type: "maintain", i: b.i, option: v.uid })
            : "",
        );
        if (v.id.startsWith("electric_"))
          html += row(
            title(v.id),
            v.charged
              ? "Charged for one journey"
              : "Needs a charging depot within six tiles or a powered rail depot",
            near && !v.charged
              ? action("Charge", {
                  type: "chargeVehicle",
                  i: b.i,
                  option: v.uid,
                })
              : "",
          );
        if (
          near &&
          [
            ...digitalFleet,
            "civilian_car",
            "civilian_truck",
            "civilian_bus",
            "civilian_propeller_aircraft",
          ].includes(v.id)
        )
          for (const dest of s.sites.filter(
            (d) => d.id === b.id && d !== b && d.hp > 4000,
          )) {
            const air =
                b.id === "hangar" ||
                b.id === "civilian_aircraft_service_hangar",
              length = air
                ? distance(b.i, dest.i)
                : route(
                    s,
                    b,
                    dest,
                    v.id === "electric_train" ? "railway_track" : "motor_road",
                  );
            html += row(
              title(dest.id) + " → " + x(dest.i) + ", " + z(dest.i),
              Number.isFinite(length)
                ? length +
                    " tiles · " +
                    (v.id.startsWith("electric_")
                      ? "one charge"
                      : (air ? (b.id === "hangar" ? 3 : 5) : 1) +
                        Math.floor(length / 16) +
                        " refined fuel")
                : "Disconnected",
              Number.isFinite(length)
                ? s.town.people
                    .map((p) =>
                      action((air ? "Fly with " : "Drive with ") + p.name, {
                        type: "drive",
                        person: p.id,
                        i: b.i,
                        option: v.uid,
                        slot: dest.i,
                      }),
                    )
                    .join("")
                : "",
            );
          }
      }
      html += row(
        "Electrical network",
        "Fire a power station in Industry. Connect a grid substation and consumer using adjoining sites or power lines. Manufacturing draws on completion. Use factory yards within eight tiles to stage heavy construction materials.",
      );
      for (const b of s.sites.filter(
        (x) =>
          x.hp > 4000 &&
          distance(x.i, at) <= 3 &&
          Object.hasOwn(utilityDescriptions, x.id),
      ))
        html += row(
          title(b.id),
          utilityDescriptions[b.id]! +
            (b.id === "farm_pumping_station"
              ? ""
              : " · " +
                Math.max(0, (b.servedUntil ?? 0) - s.minute) +
                " min remaining") +
            (b.id === "weather_station" && (b.servedUntil ?? 0) > s.minute
              ? " · In six hours " + weather({ ...s, minute: s.minute + 360 })
              : ""),
          action("Run · 4 electricity", { type: "runUtility", i: b.i }),
        );
    } else if (page === "Industry") {
      html += row(
        "Air pollution · " + s.pollution,
        "One point clears per hour. At 24 or more, health drops hourly. Run sanitation in Town to clear pollution faster. Connect sanitation to a pump by sewer for double treatment.",
      );
      html += row(
        "Power and utilities",
        "Stand within three tiles. Fire a workshop, factory or steam station for 24 units, or a power station for 20. Each firing replaces remaining power for one day. Use adjacent buildings or up to eight utility corridor tiles for steam. Electricity needs a distribution station between the plant and load, linked by power lines. Each four link tiles or part thereof cost one extra unit. Jobs draw on completion.",
      );
      html += row(
        "Rail dispatch",
        "Connect a shed and two matching stations with continuous track. Build a locomotive and a matching car together. Freight uses all station stock up to 160 kg plus one manifest. Passenger service carries another free adult. Fund the driver in Town. The train finishes at the receiving station.",
        s.fleet
          .filter((v) => !mounted(v.id))
          .map(
            (v) =>
              title(v.id) +
              " · " +
              Math.floor(v.hp / 100) +
              "% at " +
              x(v.at) +
              ", " +
              z(v.at) +
              "<br>",
          )
          .join(""),
      );
      for (const b of s.sites.filter(
        (b) => distance(b.i, at) <= 3 && b.hp > 4000,
      )) {
        const name = title(b.id) + " · " + x(b.i) + ", " + z(b.i);
        const fuels = (type: string, slot?: number, person?: number) =>
          ["fuel_bundle", "coal"]
            .map((id) =>
              action(
                (type === "fire" ? "Fire" : "Send") +
                  " · " +
                  (id === "coal" ? "1 coal" : "2 fuel bundles") +
                  " + 2 water",
                { type, id, i: b.i, slot, person },
              ),
            )
            .join("");
        for (const v of s.fleet.filter(
          (v) => !mounted(v.id) && v.at === b.i && v.hp < 10000,
        ))
          html += row(
            title(v.id) + " · " + name,
            "One standardized machine part · 60 min",
            action("Repair vehicle", { type: "overhaul", i: b.i, slot: v.uid }),
          );
        if (boilers.includes(b.id))
          html += row(
            name,
            ((b.untilPower ?? 0) > s.minute ? b.charge : 0) +
              " units remaining",
            fuels("fire"),
          );
        if (
          [
            "industrial_cold_store",
            "pumped_irrigation_station",
            "street_light_network",
          ].includes(b.id)
        )
          html += row(
            name,
            b.id === "industrial_cold_store"
              ? "Slow spoilage for six hours · " +
                  Math.max(0, (b.chilled ?? 0) - s.minute) +
                  " min left"
              : b.id === "street_light_network"
                ? "Light for twelve hours · " +
                  Math.max(0, (b.lit ?? 0) - s.minute) +
                  " min left"
                : "Tend a connected field with one water via water mains",
            action("Run · 4 power", { type: "utility", i: b.i }),
          );
        if (
          ["rail_freight_station", "passenger_railway_station"].includes(b.id)
        )
          for (const d of s.sites.filter((v) => v !== b && v.id === b.id)) {
            const length = route(s, b, d, "railway_track");
            html += row(
              name + " → " + x(d.i) + ", " + z(d.i),
              Number.isFinite(length)
                ? length + " track tiles"
                : "Disconnected",
              Number.isFinite(length)
                ? s.town.people
                    .map(
                      (p) =>
                        "<p>Driver · " +
                        p.name +
                        "</p>" +
                        fuels("train", d.i, p.id),
                    )
                    .join("")
                : "",
            );
          }
      }
    } else if (page === "Age" && s.digital) {
      html += row(
        "Digital Era · Final sandbox",
        "Digital entry complete. " +
          s.known.length +
          " / 360 studies completed. Continue building and researching at your own pace. There is no next age or required victory.",
      );
      const goals = [
        ["Renewables", "wind_generation_station", "solar_generation_station"],
        ["Telecommunications", "computing_laboratory", "communications_tower"],
        [
          "Circular industry",
          "modern_recycling_center",
          "component_recovery_testing_center",
        ],
        ["Automated production", "automated_factory"],
        ["Health", "modern_hospital", "outpatient_clinic"],
        ["Higher education", "university", "vocational_campus"],
      ];
      html += row(
        "Optional projects",
        goals
          .map(
            ([label, ...ids]) =>
              (s.sites.some(
                (b) => ids.includes(b.id) && b.hp > 4000 && b.operated,
              )
                ? "✓ "
                : "○ ") + label,
          )
          .join("<br>"),
      );
    } else if (page === "Age") {
      const next = s.mechanized
          ? digitalGate
          : s.industrial
            ? mechanizedGate
            : s.renaissance
              ? industrialGate
              : s.medieval
                ? renaissanceGate
                : s.iron
                  ? medievalGate
                  : s.bronze
                    ? ironGate
                    : s.approved
                      ? bronzeGate
                      : gate,
        missing = s.mechanized
          ? digitalProjects(s)
          : s.industrial
            ? mechanizedProjects(s)
            : s.renaissance
              ? industrialProjects(s)
              : s.medieval
                ? renaissanceProjects(s)
                : s.iron
                  ? medievalProjects(s)
                  : s.bronze
                    ? ironProjects(s)
                    : s.approved
                      ? bronzeProjects(s)
                      : projects(s),
        met = s.mechanized
          ? digitalEvidence(s)
          : s.industrial
            ? mechanizedEvidence(s)
            : s.renaissance
              ? industrialEvidence(s)
              : s.medieval
                ? renaissanceEvidence(s)
                : s.iron
                  ? medievalEvidence(s)
                  : s.bronze
                    ? ironEvidence(s)
                    : s.approved
                      ? bronzeEvidence(s)
                      : evidence(s);
      html += row(
        s.bronze
          ? s.iron
            ? s.medieval
              ? s.renaissance
                ? s.industrial
                  ? s.mechanized
                    ? s.digital
                      ? "Digital Era"
                      : "Digital entry"
                    : "Mechanized entry"
                  : "Industrial entry"
                : "Renaissance entry"
              : "Medieval entry"
            : "Iron entry"
          : s.approved
            ? "Bronze entry"
            : "Neolithic entry",
        missing.length +
          " required projects left • " +
          missing.join(", ") +
          "<br>" +
          met.filter(Boolean).length +
          " of 5 milestones · need 3<br>" +
          next.milestones
            .map((m, k) => (met[k] ? "✓ " : "○ ") + m)
            .join("<br>"),
        s.bronze
          ? s.iron
            ? s.medieval
              ? s.renaissance
                ? s.industrial
                  ? s.mechanized
                    ? s.digital
                      ? "Digital entry complete."
                      : "Mechanized entry complete." +
                        action("Enter the Digital Era", { type: "digital" })
                    : "Industrial entry complete." +
                      action("Enter the Mechanized Age", { type: "mechanized" })
                  : "Renaissance entry complete." +
                    action("Enter the Industrial Age", { type: "industrial" })
                : "Medieval entry complete." +
                  action("Enter the Renaissance", { type: "renaissance" })
              : "Iron entry complete." +
                action("Enter the Medieval Age", { type: "medieval" })
            : "Bronze entry complete." +
              action("Enter the Iron Age", { type: "iron" })
          : s.approved
            ? action("Enter the Bronze Age", { type: "bronze" })
            : action("Enter the Neolithic", { type: "advance" }),
      );
      if (s.mechanized)
        html += row(
          "Digital evidence",
          "Harvest a motorized field or package food. Supply a load through a grid substation and keep four units in reserve after losses. Deliver road freight between garages. Staff municipal treatment or ambulance service, and run an institute, applied lab or college session in Town. Service visits count for a day.",
        );
      else if (s.industrial)
        html += row(
          "Mechanized evidence",
          "Operate steelworks and a powered workshop or hall. Staff a powered pump and train at a technical institute in Town within the last day. Other options include a completed freight route and wholesale trade, or industrial housing or safety response with one preserved food and water per person in a cellar, emergency depot, warehouse or cold store.",
        );
      else if (s.renaissance)
        html += row(
          "Industrial evidence",
          "Make laboratory equipment or a sample cabinet and complete institutional research. Produce precision steel, machine parts and a mechanical assembly. Cross an engineered road with cargo and unload it at a freight depot. Operate a health office and water treatment basin. Trade at the exchange and store two days of lasting food and four water per person in one protected store.",
        );
      if (s.medieval && !s.renaissance)
        html += row(
          "Renaissance evidence",
          "Smelt steel and make specialist tools or guild equipment within ten connected tiles. Staff a community clinic linked to a used well or stocked reservoir. Run a learning or guild hall. Connect a firebreak or watchtower to one food store, cellar, warehouse, granary or communal store with a day of lasting food and two water per person. Complete two administration visits at one civic or administration hall.",
        );
      if (s.iron && !s.medieval)
        html += row(
          "Medieval evidence",
          "Smelt iron and make an iron hand tool. Provide clinic or washhouse care. Cross a paved road or bridge carrying cart cargo. File a household register or operate an administrative service. Smoke food or make dry rations twice. Keep facilities repaired.",
        );
      if (s.bronze && !s.iron)
        html += row(
          "Iron evidence",
          "Smelt bronze in a furnace. Store two days of food per person with over two days left in a food store, granary, communal store, preservation store or warehouse. Collect a caravan delivery. Have a resident deliver to storage. House everyone in permanent homes including a place for the founder. Keep buildings repaired.",
        );
      if (s.approved && !s.bronze)
        html += row(
          "Evidence",
          "Harvest a field, sleep near a permanent house, keep two days of food or four seeds per person in one protected store, craft in a workshop or draw well water. Keep the facilities in repair. N-V1 uses dried food and counting tokens. Imports are optional.",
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
        for (const b of s.sites
          .filter((b) => distance(at, b.i) <= 3)
          .sort(
            (a, b) => Number(b.tiles.includes(i)) - Number(a.tiles.includes(i)),
          )) {
          html += row(
            title(b.id),
            Math.ceil(b.hp / 100) + "% • " + x(b.i) + ", " + z(b.i),
            action("Repair", { type: "repair", i: b.i }) +
              action("Salvage", { type: "salvage", i: b.i }),
          );
          if (
            b.id === "experimental_garden" ||
            b.id === "farmland" ||
            b.id === "nursery_plot"
          ) {
            if (b.planted === undefined) {
              for (const job of jobs.filter(
                (j) => plots.includes(j.id) && j.buildings.includes(b.id),
              ))
                html += project(job, b.i, list(job.output));
            } else
              html += row(
                title(b.crop ?? "trial_crop"),
                b.tended +
                  " / " +
                  (b.id === "experimental_garden" ? 2 : 3) +
                  " days tended. Tend daily with water or rain.",
                action("Tend", { type: "tend", i: b.i }) +
                  action("Harvest", { type: "harvest", i: b.i }),
              );
          }
          if (b.id === "wild_plant_stewardship")
            html += project(definition("stewarded_forage"), b.i);
        }
      }
      if (page === "Study")
        html +=
          "<p>" +
          s.known.length +
          (s.digital
            ? " / 360 studied"
            : s.mechanized
              ? " / 320 studied"
              : s.industrial
                ? " / 280 studied"
                : s.renaissance
                  ? " / 240 studied"
                  : s.medieval
                    ? " / 200 studied"
                    : s.iron
                      ? " / 160 studied"
                      : s.bronze
                        ? " / 120 studied"
                        : s.approved
                          ? " / 80 studied"
                          : " / 40 studied") +
          (s.known.length
            ? "<details><summary>Completed studies</summary>" +
              s.known.map((id) => title(definition(id).name)).join(", ") +
              "</details>"
            : "") +
          "</p>";
      const available = (j: Project) =>
        Number(j.requires.every((t) => s.known.includes(t)));
      let catalog = jobs,
        site = i;
      if (page === "Craft") {
        const nearby = nearbyStations(s, at);
        const selected = nearby.find((b) => b.i === station);
        if (!selected) station = -1;
        site = selected?.i ?? at;
        catalog = stationRecipes(selected ?? "hand");
        html +=
          '<label class="station">Work at<select id="station"><option value="-1">Hand crafting</option>' +
          nearby
            .map(
              (b) =>
                '<option value="' +
                b.i +
                '" data-type="' +
                stationType(b) +
                '" ' +
                (station === b.i ? "selected" : "") +
                ">" +
                title(definition(stationType(b)!).name) +
                " · " +
                x(b.i) +
                ", " +
                z(b.i) +
                "</option>",
            )
            .join("") +
          "</select></label>";
        if (!nearby.length && !goal)
          html +=
            "<p>Move within three tiles of a working station to use it.</p>";
      }
      let locked = "",
        shown = 0;
      for (const j of catalog
        .filter(
          (j) =>
            j.kind === kind &&
            (j.era === "Prehistoric" || s.approved) &&
            (j.era !== "Digital" || s.digital) &&
            (j.era !== "Mechanized" || s.mechanized) &&
            (j.era !== "Industrial" || s.industrial) &&
            (j.era !== "Renaissance" || s.renaissance) &&
            (j.era !== "Medieval" || s.medieval) &&
            (j.era !== "Iron" || s.iron) &&
            (j.era !== "Bronze" || s.bronze) &&
            !s.known.includes(j.id),
        )
        .sort(
          (a, b) =>
            Number(b.id === goal?.id) - Number(a.id === goal?.id) ||
            available(b) - available(a),
        )) {
        const card = project(
          j,
          site,
          page === "Build"
            ? suitable(s, frame, i, j, turned)
              ? "Clear"
              : "Blocked"
            : list(j.output),
        );
        if (available(j)) {
          html += card;
          shown++;
        } else locked += card;
      }
      if (!shown && page === "Craft")
        html +=
          "<p>No recipes unlocked here yet. Check Study for the skills you need.</p>";
      if (locked)
        html +=
          "<details><summary>Requires research</summary>" +
          locked +
          "</details>";
    }
    const focused = root.contains(document.activeElement)
      ? (document.activeElement as HTMLElement).dataset.c
      : undefined;
    root.innerHTML = html;
    bindField(root);
    const nav = root.querySelector("nav")!;
    const active = nav.querySelector<HTMLElement>(".primary");
    if (
      active &&
      !expanded &&
      active.offsetLeft + active.offsetWidth > nav.clientWidth
    )
      nav.scrollLeft = active.offsetLeft - 1;
    const choice = root.querySelector<HTMLSelectElement>("#station");
    if (choice)
      choice.onchange = () => {
        station = Number(choice.value);
        root.scrollTop = 0;
        render();
      };
    if (focused !== undefined)
      root
        .querySelector<HTMLElement>('[data-c="' + focused + '"]')
        ?.focus({ preventScroll: true });
    root.scrollTop = frame.error || s.work ? 0 : scroll;
    document.getElementById("feedback")!.textContent = frame.error;
    document.getElementById("closeCamp")!.onclick = () => {
      root.hidden = true;
      document.getElementById("campOpen")!.focus();
    };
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
      if (e.key === "Tab" && !root.hidden) {
        const focusable = root.querySelectorAll<HTMLElement>(
          "button:enabled,select,input,summary",
        );
        const first = focusable[0],
          last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
      if (e.code === "Escape") {
        root.hidden = true;
        document.getElementById("campOpen")!.focus();
        return;
      }
      if (e.target instanceof HTMLInputElement) return;
      if (e.code === "KeyC") open();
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
  return {
    open,
    show: (tab: string) => {
      if (tab === "Craft") pickStation();
      page = tab;
      root.scrollTop = 0;
      open();
    },
    refresh: () => {
      if (!root.hidden) render();
    },
    update,
    active: () => !root.hidden,
  };
}
