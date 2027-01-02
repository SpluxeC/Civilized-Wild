import { terms } from "../../packages/simulation/diplomacy.ts";
import { valley } from "../../packages/simulation/valley.ts";
import { stage, capacity, adult } from "../../packages/simulation/families.ts";
import { structures } from "./buildings.ts";
import {
  plans,
  buildings,
  buildTime,
  costText,
  type Building,
} from "../../packages/simulation/construction.ts";
import {
  describe,
  rules,
  effects,
} from "../../packages/simulation/governance.ts";
import { jobs } from "../../packages/simulation/work.ts";
import { relation, trust } from "../../packages/simulation/social.ts";
import "./observer.css";
import { day, type Person } from "../../packages/simulation/tribe.ts";
import { Engine } from "@babylonjs/core/Engines/engine";
import { Scene } from "@babylonjs/core/scene";
import { Vector3, Matrix } from "@babylonjs/core/Maths/math.vector";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
import { Camera } from "@babylonjs/core/Cameras/camera";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import "@babylonjs/core/Culling/ray";
import { generate, x, z, size, tile } from "../../packages/simulation/world.ts";
import { landscape, resident, center, childModel } from "./landscape.ts";
import { Lookout, navigate, pitch } from "./lookout.ts";

export async function openValley(seed: number) {
  const { cells, origins } = generate(seed);
  const world = valley(cells, origins);
  let start = origins[0]!,
    origin = center(cells.get(start)!);
  let sim = world.towns[0],
    people = sim.people;
  let models: Awaited<ReturnType<typeof resident>>[];
  let refreshSources: (front?: number) => void;
  let selected: Person | undefined,
    follow = false;
  const slots = new Map<Person, number>();
  const positions = (p: Person) => models[slots.get(p)!]!.position;
  const main = document.querySelector("main")!;
  main.innerHTML = `<section id="observer">
 <canvas id="valley" aria-label="Valley map" tabindex="0"></canvas>
 <div id="lookoutTitle"><small>Prehistoric · R12</small><strong id="townName">Alder Bend</strong><div id="clock"></div></div>
 <div id="pace"><button id="pause" aria-label="Pause simulation"></button><button id="speed" aria-label="Change speed">1×</button></div>
 <div id="carried" title="Combined personal supplies"></div>
 <a id="leave" href="./" aria-label="Return to title" title="Return to title">×</a>
 <canvas id="overview" width="128" height="128" aria-label="Jump across the valley"></canvas>
 <nav aria-label="Camera"><button id="left" aria-label="Rotate left">↶</button>
 <button id="home" title="Return to Alder Bend">⌖ &nbsp; Home</button>
 <button id="right" aria-label="Rotate right">↷</button></nav>
 <button id="population" aria-expanded="false" aria-controls="roster">5 residents</button>
 <button id="moveNotice" hidden></button>
 <button id="currencyNotice" hidden></button>
 <dialog id="currency" aria-labelledby="currencyTitle">
 <small>Trade · Paused</small><h2 id="currencyTitle">Adopt shell beads?</h2>
 <p id="negotiators"></p>
 <p>Each camp gets 10 beads once. Traders can buy supplies without a matching swap. Scarce goods cost more. Barter stays available.</p>
 <p>Keep bartering to delay this decision for four days. If you keep watching, the camps will adopt beads when the timer ends.</p>
 <button id="issue">Adopt beads</button> <button id="barter">Keep bartering</button>
 <button id="observeTrade">Keep watching</button>
 </dialog>
 <button id="claimNotice" hidden></button>
 <dialog id="claim" aria-labelledby="claimTitle">
 <small>Settlement control · Paused</small><h2 id="claimTitle"></h2>
 <p id="claimDetails"></p><p id="claimTime"></p>
 <button id="allowClaim"></button> <button id="blockClaim"></button>
 <button id="watchClaim">Keep watching</button>
 </dialog>
 <button id="raidNotice" hidden></button>
 <dialog id="invasion" aria-labelledby="raidTitle">
 <small>Valley trail · Paused</small><h2 id="raidTitle"></h2>
 <p id="forces"></p><p>After repeated shortages, the raiders want control of the trail and a share of their rival’s stores. Both sides risk injury. If nobody intervenes, the party will gather when the timer ends.</p>
 <button id="march">Let them march</button> <button id="standDown">Call it off</button>
 <button id="watchRaid">Keep watching</button>
 </dialog>
 <button id="talkNotice" hidden></button>
 <dialog id="talks" aria-labelledby="talkTitle">
 <small>Diplomacy · Paused</small><h2 id="talkTitle"></h2>
 <div id="speakers"></div><p id="motive"></p><p id="terms"></p>
 <button id="agree">Let them decide</button> <button id="defer">Put on hold</button>
 <button id="dismissTalk">Keep watching</button>
 </dialog>
 <dialog id="migration" aria-labelledby="moveTitle">
 <small>Migration · Paused</small><h2 id="moveTitle"></h2>
 <p id="moveReason"></p><div id="travelers"></div><p id="moveEffect"></p>
 <button id="permit">Let them go</button> <button id="stay">Ask to stay</button>
 <button id="dismissMove">Keep watching</button>
 </dialog>
 <button id="project" hidden></button>
 <dialog id="plans" aria-labelledby="builder"><small>Construction · Paused</small><h2 id="builder"></h2>
 <div id="options"></div>
 <button id="defer">Ask later</button><button id="closePlans">Close</button>
 </dialog>
 <section id="siting" hidden><strong id="where"></strong><div id="siteHint"></div>
 <button id="cancelSite">Back</button><button id="confirmSite">Build here</button></section>
 <button id="decision" hidden></button>
 <dialog id="vote" aria-labelledby="proposal">
 <small id="subject"></small>
 <h2 id="proposal"></h2>
 <p id="tally"></p><p id="consequence"></p>
 <details><summary>Resident votes</summary><div id="ballots"></div></details>
 <div id="response"><button id="accept">Let it stand</button><button id="intervene"></button></div>
 <button id="later">Keep watching</button>
 </dialog>
 <aside id="roster" hidden><section id="settlements" hidden><label for="townPicker">Settlement</label><select id="townPicker"></select><details id="market"><summary id="marketTitle">Market</summary><div id="tradeStats"></div><p id="tradeLog"></p></details><details id="control" hidden><summary id="controlTitle"></summary><p id="controlDetails"></p><div id="controlLog"></div></details><details id="conflict" hidden><summary id="trailStatus"></summary><div id="warLog"></div></details><details id="diplomacy" hidden><summary id="standing"></summary><div id="opinions"></div><p id="agreement"></p><div id="diplomaticLog"></div></details><details><summary>Migration history</summary><div id="journeys"></div></details></section><section id="projects"><label><input id="autoBuild" type="checkbox"> Auto-build</label><div id="progress"></div></section><section id="leadership"><strong id="government"></strong><div id="law"></div><div id="outcome"></div></section><small>Focus camera</small></aside>
 <button id="info" disabled>Opening the valley…</button>
 </section>`;
  const el = (id: string) => document.getElementById(id)!;
  const canvas = el("valley") as HTMLCanvasElement,
    overview = el("overview") as HTMLCanvasElement;
  const engine = new Engine(canvas, true),
    scene = new Scene(engine);
  const cam = new ArcRotateCamera(
    "lookout",
    -Math.PI * 0.75,
    pitch,
    200,
    origin.clone(),
    scene,
  );
  cam.mode = Camera.ORTHOGRAPHIC_CAMERA;
  scene.skipPointerMovePicking = true;
  scene.clearColor = new Color4(0.055, 0.12, 0.11, 1);
  const light = new HemisphericLight("day", new Vector3(0.5, 1, -0.45), scene);
  light.intensity = 1.65;
  light.groundColor = new Color3(0.32, 0.28, 0.21);
  const view = new Lookout(origin.x, origin.z);
  const info = el("info"),
    roster = el("roster"),
    pop = el("population");
  let details = false;
  const card = info as HTMLButtonElement;
  card.onclick = () => {
    if (selected) {
      details = !details;
      display();
    }
  };
  let timer = 0;
  function message(text: string) {
    clearTimeout(timer);
    card.disabled = true;
    info.textContent = text;
    info.hidden = false;
    timer = window.setTimeout(() => (info.hidden = true), 4600);
  }
  function list(open: boolean) {
    selected = undefined;
    follow = false;
    roster.hidden = !open;
    pop.setAttribute("aria-expanded", String(open));
    info.hidden = true;
  }
  function reset() {
    list(false);
    view.move(origin.x, origin.z);
    view.angle = -Math.PI / 4;
    view.span = innerWidth < 680 ? 33 : 24;
  }
  function turn(dir: number) {
    list(false);
    view.angle += (dir * Math.PI) / 4;
  }
  const identity = Matrix.Identity();
  function inspect(px: number, py: number) {
    if (placing) {
      const point = scene.pick(px, py, (m) => m.name === "ground")?.pickedPoint;
      if (point)
        pickSite(tile(Math.floor(point.x / 3), Math.floor(point.z / 3)));
      return;
    }
    list(false);
    const viewport = cam.viewport.toGlobal(
      canvas.clientWidth,
      canvas.clientHeight,
    );
    const nearest = world.records
      .filter((p) => p.health && slots.has(p))
      .map((p) => {
        const pos = positions(p).clone();
        pos.y += 0.9;
        const q = Vector3.Project(
          pos,
          identity,
          scene.getTransformMatrix(),
          viewport,
        );
        return { p, d: !p.health ? Infinity : Math.hypot(q.x - px, q.y - py) };
      })
      .sort((a, b) => a.d - b.d)[0]!;
    if (
      nearest &&
      nearest.d < Math.max(18, (canvas.clientHeight / view.span) * 0.85)
    ) {
      select(nearest.p, false);
      return;
    }
    const point = scene.pick(px, py, (m) => m.name === "ground")?.pickedPoint;
    if (!point) return;
    const cell = cells.get(
      tile(Math.floor(point.x / 3), Math.floor(point.z / 3)),
    );
    if (!cell) return;
    const building = world.towns
      .map((t) => t.works.done.get(cell.i))
      .find(Boolean);
    if (building)
      return message(plans[building].name + " · " + plans[building].benefit);
    for (const t of world.towns)
      if (t.works.site?.at === cell.i)
        return message(
          t.name +
            " · " +
            plans[t.works.site.kind].name +
            " under construction",
        );
    const name = cell.water
      ? "River"
      : cell.feature
        ? {
            oak: "Oak",
            pine: "Pine",
            food: "Wild berries",
            fiber: "Fiber plants",
            stone: "Stone",
            cover: "Ground cover",
            wood: "Fallen wood",
            spring: "Spring",
            grass: "Grassland",
          }[cell.feature]
        : "Meadow";
    const node = sim.sources.get(cell.i);
    message(
      name +
        " · " +
        (node
          ? (node.stock
              ? node.stock + " left"
              : node.ready
                ? "Replenishing"
                : "Depleted") + " · "
          : "") +
        x(cell.i) +
        ", " +
        z(cell.i),
    );
  }
  const chart = document.createElement("canvas");
  chart.width = chart.height = size;
  const base = chart.getContext("2d")!,
    ctx = overview.getContext("2d")!;
  for (const c of cells.values()) {
    base.fillStyle = c.water
      ? "#63c3ce"
      : c.feature === "oak" || c.feature === "pine"
        ? "#314d32"
        : "#77905a";
    base.fillRect(x(c.i), size - 1 - z(c.i), 1, 1);
  }
  function drawOverview() {
    ctx.drawImage(chart, 0, 0);
    const { front, owner, plan } = world.war;
    if (front !== undefined) {
      ctx.strokeStyle =
        plan && plan.phase !== "Returning"
          ? "#ff765f"
          : owner === world.towns[0]
            ? "#ffcc67"
            : "#68eae1";
      ctx.lineWidth = 2;
      ctx.strokeRect(x(front) - 4, size - z(front) - 5, 9, 9);
    }
    world.towns.forEach((t, i) => {
      if (!t.people.some((p) => p.health)) return;
      ctx.fillStyle = i ? "#68eae1" : "#ffcc67";
      ctx.beginPath();
      ctx.arc(x(t.start) + 0.5, size - z(t.start) - 0.5, 4, 0, Math.PI * 2);
      ctx.fill();
      const rule = world.control.rule;
      if (rule?.subject === t) {
        ctx.strokeStyle = rule.ruler === world.towns[0] ? "#ffcc67" : "#68eae1";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x(t.start) + 0.5, size - z(t.start) - 0.5, 6, 0, Math.PI * 2);
        ctx.stroke();
      }
    });
    ctx.fillStyle = "#fff1bc";
    for (const p of world.records)
      if (p.health) ctx.fillRect(x(p.at) - 0.5, size - z(p.at) - 1.5, 2, 2);
    ctx.strokeStyle = "#fff7db";
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (const [a, b] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const) {
      const d = view.offset(
        (a * canvas.clientWidth) / 2,
        (b * canvas.clientHeight) / 2,
        canvas.clientHeight,
      );
      ctx.lineTo((view.x + d.x) / 3, size - (view.z + d.z) / 3);
    }
    ctx.closePath();
    ctx.stroke();
  }
  let works = sim.works;
  let views: Awaited<ReturnType<typeof structures>>[];
  let structuresView: Awaited<ReturnType<typeof structures>>;
  try {
    [refreshSources, views, models] = await Promise.all([
      landscape(scene, cells),
      Promise.all(world.towns.map((t) => structures(scene, cells, t.works))),
      childModel(scene).then((template) =>
        Promise.all(
          Array.from({ length: capacity * world.towns.length }, (_, i) =>
            resident(scene, cells.get(start)!, i, template),
          ),
        ),
      ),
    ]);
    structuresView = views[0]!;
    await scene.whenReadyAsync();
  } catch (e) {
    engine.dispose();
    throw e;
  }
  reset();
  el("left").onclick = () => turn(-1);
  el("right").onclick = () => turn(1);
  el("home").onclick = reset;
  pop.onclick = () => list(roster.hidden);
  let speed = 1,
    paused = false;
  const pause = el("pause");
  pause.onclick = () => {
    paused = !paused;
    pause.toggleAttribute("data-paused", paused);
    pause.setAttribute(
      "aria-label",
      paused ? "Resume simulation" : "Pause simulation",
    );
  };
  el("speed").onclick = () => {
    speed = speed === 1 ? 3 : speed === 3 ? 6 : speed === 6 ? 48 : 1;
    el("speed").textContent = speed + "×";
  };
  function select(person: Person, track: boolean) {
    list(false);
    clearTimeout(timer);
    selected = person;
    details = false;
    card.disabled = false;
    follow = track;
    if (track)
      view.span =
        world.war.plan?.raiders.includes(person) ||
        world.war.plan?.guards.includes(person)
          ? 19
          : 12;
    info.hidden = false;
    display();
  }
  const household = document.createElement("section");
  household.id = "families";
  household.innerHTML =
    '<strong>Families</strong><div id="ages"></div><div id="milestone"></div><details><summary>Family records</summary><div id="lineage"></div></details>';
  roster.insertBefore(household, el("leadership"));
  const rows = new Map<Person, HTMLButtonElement>();
  function addRow(person: Person) {
    const button = document.createElement("button");
    button.setAttribute("aria-label", person.name);
    button.onclick = () => select(person, true);
    roster.insertBefore(button, supplies);
    rows.set(person, button);
  }
  const supplies = document.createElement("section");
  supplies.id = "supplies";
  supplies.innerHTML =
    '<strong>Camp supplies</strong><div id="stock"></div><div id="delivery"></div>';
  roster.append(supplies);
  const journal = document.createElement("section");
  journal.id = "chronicle";
  roster.append(journal);
  let latest: (typeof sim.society.events)[number] | undefined;
  function activity(p: Person) {
    return p.action + (p.social.partner ? " with " + p.social.partner : "");
  }
  const decision = el("decision"),
    vote = el("vote") as HTMLDialogElement;
  let council = sim.council;
  decision.onclick = () => {
    const proposal = council.pending;
    if (!proposal) return;
    const { title, tally, detail } = describe(proposal);
    el("subject").textContent = proposal.kind + " · Paused";
    el("proposal").textContent = title;
    el("tally").textContent = tally;
    el("consequence").textContent = detail;
    el("ballots").textContent = proposal.votes
      .map(
        (v) =>
          v.voter +
          " · " +
          (proposal.kind === "Leadership"
            ? proposal.nominations.find((n) => n.voter === v.voter)!.choice +
              " / "
            : "") +
          v.choice,
      )
      .join("\n");
    vote.querySelector("details")!.open = false;
    const finish = (challenge: boolean) => {
      council.resolve(proposal, challenge);
      vote.close();
      display();
      if (roster.hidden && !selected) message(council.last);
    };
    el("intervene").textContent =
      proposal.kind === "Leadership" ? "Elect someone else" : "Block plan";
    el("intervene").onclick = () => finish(true);
    el("accept").onclick = () => finish(false);
    el("later").onclick = () => vote.close();
    vote.showModal();
  };
  const project = el("project"),
    menu = el("plans") as HTMLDialogElement,
    autoBuild = el("autoBuild") as HTMLInputElement;
  const confirmSite = el("confirmSite") as HTMLButtonElement;
  let placing: Building | undefined, plot: number | undefined;
  function statusText() {
    const site = works.site;
    if (site) {
      const b = site.builder;
      return (
        plans[site.kind].name +
        " · " +
        (!b
          ? "Waiting for a builder"
          : b.name +
            (b.action === "Building"
              ? " · " + Math.floor(100 * (1 - b.remaining / buildTime)) + "%"
              : " is on the way"))
      );
    }
    return works.done.size === buildings.length
      ? "Camp complete"
      : works.offer
        ? "Ready to build"
        : "Waiting for supplies or a builder";
  }
  function pickSite(at: number) {
    if (!placing) return;
    const reason = works.problem(at);
    plot = reason ? undefined : at;
    confirmSite.disabled = !!reason;
    el("where").textContent = plans[placing].name + " · " + costText(placing);
    el("siteHint").textContent =
      reason || "Tap a green square to move the preview.";
    structuresView.preview(placing, plot);
  }
  function endPlacement() {
    placing = undefined;
    plot = undefined;
    el("observer").classList.remove("placing");
    el("siting").hidden = true;
    structuresView.preview();
    display();
  }
  confirmSite.onclick = () => {
    if (!placing || plot === undefined) return;
    const error = works.approve(placing, plot);
    if (error) {
      el("siteHint").textContent = error;
      return;
    }
    endPlacement();
    message(
      paused
        ? "Site marked · Resume to start building"
        : "Site marked · A resident will start soon",
    );
  };
  el("cancelSite").onclick = () => {
    endPlacement();
    project.click();
  };
  autoBuild.checked = false;
  autoBuild.onchange = () => {
    works.auto = autoBuild.checked;
    display();
  };
  el("defer").onclick = () => {
    works.decline();
    menu.close();
    display();
  };
  el("closePlans").onclick = () => menu.close();
  project.onclick = () => {
    const offer = works.offer;
    if (!offer) return;
    list(false);
    el("builder").textContent =
      offer.person.name + " proposes a " + plans[offer.kind].name.toLowerCase();
    const options = el("options");
    options.replaceChildren();
    for (const kind of [
      offer.kind,
      ...buildings.filter((k) => k !== offer.kind && !works.built(k)),
    ]) {
      const button = document.createElement("button");
      button.dataset.kind = kind;
      button.disabled = !works.available(kind);
      const title = document.createElement("strong");
      title.textContent = plans[kind].name;
      const price = document.createElement("span");
      price.textContent =
        costText(kind) + (button.disabled ? " · Need supplies" : "");
      button.append(title, price, plans[kind].benefit);
      button.onclick = () => {
        menu.close();
        reset();
        placing = kind;
        el("observer").classList.add("placing");
        el("siting").hidden = false;
        const first = works.plots.find((i) => !works.problem(i));
        pickSite(first ?? -1);
        if (first === undefined)
          el("siteHint").textContent = "No clear sites. Try again later.";
      };
      options.append(button);
    }
    menu.showModal();
  };
  let completed = 0;
  const picker = el("townPicker") as HTMLSelectElement;
  const moveNotice = el("moveNotice"),
    migration = el("migration") as HTMLDialogElement;
  for (const [i, t] of world.towns.entries())
    picker.add(new Option(t.name, String(i)));
  function visit(index: number) {
    const town = world.towns[index]!;
    sim = town;
    people = sim.people;
    start = sim.start;
    origin = center(cells.get(start)!);
    council = sim.council;
    works = sim.works;
    structuresView = views[index]!;
    autoBuild.checked = works.auto;
    completed = works.done.size;
    picker.value = String(index);
    el("townName").textContent = sim.name;
    el("home").title = "Return to " + sim.name;
    journal.replaceChildren();
    reset();
    roster.scrollTop = 0;
    display();
  }
  picker.onchange = () => visit(Number(picker.value));
  moveNotice.onclick = () => {
    const m = world.move;
    if (!m) return;
    if (m.phase !== "Review") {
      select(m.group[0]!, true);
      return;
    }
    el("moveTitle").textContent =
      (m.founding ? "Found " : "Join ") + m.to.name + "?";
    el("moveReason").textContent =
      m.group[0]!.name + " wants to leave " + m.from.name + ". " + m.reason;
    el("travelers").textContent = m.group
      .map(
        (p, i) =>
          (i === 0 ? "Organizer" : adult(p) ? "Follower" : "Child") +
          " · " +
          p.name,
      )
      .join("\n");
    el("moveEffect").textContent = m.founding
      ? "The group will start a separate camp with its own supplies and leadership."
      : "The travelers will join the existing community.";
    const respond = (allow: boolean) => {
      world.resolve(m, allow);
      migration.close();
      display();
    };
    el("permit").onclick = () => respond(true);
    el("stay").onclick = () => respond(false);
    el("dismissMove").onclick = () => migration.close();
    migration.showModal();
  };
  const relations = world.relations,
    talks = el("talks") as HTMLDialogElement,
    talkNotice = el("talkNotice");
  talkNotice.onclick = () => {
    const plan = relations.pending;
    if (!plan) return;
    el("talkTitle").textContent = plan.kind + "?";
    el("speakers").textContent = plan.speakers
      .map((name, i) => name + " · " + world.towns[i]!.name)
      .join("\n");
    el("motive").textContent = plan.reason;
    el("terms").textContent =
      terms[plan.kind] + " You can delay talks for two days.";
    function respond(allow: boolean) {
      relations.resolve(plan!, allow);
      talks.close();
      display();
    }
    el("agree").onclick = () => respond(true);
    el("defer").onclick = () => respond(false);
    el("dismissTalk").onclick = () => talks.close();
    talks.showModal();
  };
  const { war } = world,
    raidNotice = el("raidNotice"),
    invasion = el("invasion") as HTMLDialogElement;
  raidNotice.onclick = () => {
    const c = war.plan;
    if (!c) return;
    if (c.phase !== "Review") {
      select(c.raiders[0]!, true);
      return;
    }
    el("raidTitle").textContent =
      c.from.name + " plans to invade " + c.target.name;
    el("forces").textContent =
      "Raiders · " +
      c.raiders.map((p) => p.name).join(", ") +
      "\nDefense · " +
      c.guards.map((p) => p.name).join(", ");
    const respond = (allow: boolean) => {
      war.resolve(c, allow);
      invasion.close();
      display();
    };
    el("march").onclick = () => respond(true);
    el("standDown").onclick = () => respond(false);
    el("watchRaid").onclick = () => invasion.close();
    invasion.showModal();
  };
  let lastWar = "";
  function showWar() {
    const { plan, owner, history } = war;
    raidNotice.hidden = !plan;
    if (plan)
      raidNotice.textContent =
        plan.phase === "Review"
          ? "Invasion · " + Math.ceil((plan.deadline - sim.minute) / 60) + "h ›"
          : plan.phase === "Battle"
            ? "Battle · " + (plan.round + 1) + "/3 ›"
            : "Follow · " + plan.phase + " ›";
    el("conflict").hidden = !history.length;
    el("trailStatus").textContent =
      "Valley trail · " +
      (plan && plan.phase !== "Returning"
        ? "Contested"
        : (owner?.name ?? "Open"));
    el("warLog").textContent = history.join("\n");
    if (history.length && history[0] !== lastWar) {
      lastWar = history[0]!;
      if (!selected && roster.hidden && plan?.phase !== "Review")
        message(lastWar);
    }
  }
  const { control } = world,
    claim = el("claim") as HTMLDialogElement,
    claimNotice = el("claimNotice");
  claimNotice.onclick = () => {
    const proposal = control.pending;
    if (!proposal) return;
    const { kind, ruler, subject } = proposal;
    const occupy = kind === "Occupation",
      free = kind === "Independence";
    el("claimTitle").textContent = free
      ? subject.name + " seeks independence"
      : ruler.name +
        " wants to " +
        (occupy ? "occupy " : "annex ") +
        subject.name;
    el("claimDetails").textContent = occupy
      ? "The victors have more adults. Occupation suspends local elections for two days before review. The camp keeps its homes and pays tribute from surplus food or water."
      : free
        ? "The local adults now match or outnumber the ruling camp. Independence restores local elections and ends tribute. Delaying gives the ruler three more days."
        : "The occupiers still outnumber the local adults. Annexation ends the independent government. Families and buildings stay in place. Blocking it restores independence.";
    el("claimTime").textContent =
      "The camps will proceed in " +
      Math.ceil((proposal.deadline - sim.minute) / 60) +
      " game hours unless you intervene.";
    el("allowClaim").textContent = free
      ? "Restore freedom"
      : occupy
        ? "Allow occupation"
        : "Allow annexation";
    el("blockClaim").textContent = free
      ? "Delay 3 days"
      : occupy
        ? "Withdraw"
        : "Free camp";
    const respond = (accept: boolean) => {
      control.resolve(proposal, accept);
      claim.close();
      display();
      drawOverview();
    };
    el("allowClaim").onclick = () => respond(true);
    el("blockClaim").onclick = () => respond(false);
    el("watchClaim").onclick = () => claim.close();
    claim.showModal();
  };
  const { market } = world,
    currency = el("currency") as HTMLDialogElement,
    currencyNotice = el("currencyNotice");
  currencyNotice.onclick = () => {
    const plan = market.pending;
    if (!plan) return;
    el("negotiators").textContent = plan.speakers
      .map((name, i) => name + " · " + world.towns[i]!.name)
      .join("\n");
    const respond = (allow: boolean) => {
      market.resolve(plan, allow);
      currency.close();
      display();
    };
    el("issue").onclick = () => respond(true);
    el("barter").onclick = () => respond(false);
    el("observeTrade").onclick = () => currency.close();
    currency.showModal();
  };
  function showMarket() {
    const { pending, beads, history } = market;
    currencyNotice.hidden = !pending;
    if (pending)
      currencyNotice.textContent =
        "Currency · " + Math.ceil((pending.deadline - sim.minute) / 60) + "h ›";
    el("marketTitle").textContent =
      "Market · " + (beads ? market.balance(sim) + " beads" : "Barter");
    if (!(el("market") as HTMLDetailsElement).open) return;
    el("tradeStats").textContent = market.report(sim);
    el("tradeLog").textContent = history.join("\n") || "No exchanges yet.";
  }
  el("market").ontoggle = showMarket;
  let lastControl = "";
  function showControl() {
    const { pending, rule, history } = control;
    claimNotice.hidden = !pending;
    if (pending)
      claimNotice.textContent =
        pending.kind +
        " · " +
        Math.ceil((pending.deadline - sim.minute) / 60) +
        "h ›";
    el("control").hidden = !history.length;
    el("controlTitle").textContent = rule
      ? rule.subject.name + " · " + rule.phase
      : "Settlement history";
    el("controlDetails").textContent = rule
      ? rule.ruler.name +
        " governs " +
        rule.subject.name +
        ". One surplus portion is due at noon if more than three are stored. " +
        (pending
          ? pending.kind + " under review."
          : "Next review on day " + (1 + Math.floor(rule.review / day)) + ".")
      : "";
    el("controlLog").textContent = history.join("\n");
    if (history[0] && lastControl !== history[0]) {
      lastControl = history[0];
      if (
        !selected &&
        roster.hidden &&
        !pending &&
        !lastControl.includes("paid 1")
      )
        message(lastControl);
    }
  }
  let lastResult = "";
  function showDiplomacy() {
    const { contact, state, pending, opinions, history, expires } = relations;
    talkNotice.hidden = !pending;
    if (pending)
      talkNotice.textContent =
        "Diplomacy · " +
        Math.ceil((pending.deadline - sim.minute) / 60) +
        "h ›";
    el("diplomacy").hidden = !contact || !!control.rule;
    if (!contact) return;
    el("standing").textContent = "Diplomacy · " + state;
    el("opinions").textContent = world.towns
      .map((t, i) => t.name + " trust · " + opinions[i])
      .join("\n");
    el("agreement").textContent =
      (state === "Neutral" ? "No agreement." : terms[state]) +
      (expires ? " Ends on day " + (1 + Math.floor(expires / 1440)) + "." : "");
    el("diplomaticLog").textContent = history.join("\n");
    if (history[0] !== lastResult) {
      lastResult = history[0]!;
      if (
        !selected &&
        roster.hidden &&
        /took effect|put on hold|expired|canceled/.test(lastResult)
      )
        message(lastResult);
    }
  }
  let lastMove = world.latest;
  function display() {
    views.forEach((v) => v.draw());
    const m = world.move;
    showDiplomacy();
    showWar();
    showControl();
    showMarket();
    moveNotice.hidden = !m;
    if (m)
      moveNotice.textContent =
        m.phase === "Review"
          ? "Migration · " + Math.ceil((m.deadline - sim.minute) / 60) + "h ›"
          : "Follow group ›";
    el("settlements").hidden = !world.history.length;
    el("journeys").textContent = world.history.join("\n");
    world.towns.forEach((t, i) => {
      const n = t.people.filter((p) => p.health).length;
      const option = picker.options[i]!;
      const label =
        t.name +
        " · " +
        n +
        (control.ruins.has(t)
          ? " · Abandoned"
          : control.rule?.subject === t
            ? " · " + control.rule.phase
            : "");
      if (option.text !== label) option.text = label;
      option.disabled = !n;
    });
    if (lastMove !== world.latest) {
      lastMove = world.latest;
      if (!m && roster.hidden && !selected) message(lastMove);
    }

    if (works.done.size > completed) {
      completed = works.done.size;
      if (!selected && roster.hidden)
        message(plans[[...works.done.values()].at(-1)!].name + " complete");
    }
    project.hidden = !works.offer || works.auto;
    if (works.offer)
      project.textContent = works.offer.person.name + " can build ›";
    el("progress").textContent = [
      statusText(),
      [...works.done.values()].map((k) => plans[k].name).join(" · "),
    ]
      .filter(Boolean)
      .join("\n");
    el("progress").dataset.completed = String(works.done.size);

    const living = people.filter((p) => p.health > 0);
    const hhmm = (n: number) => String(Math.floor(n)).padStart(2, "0");
    const t = sim.minute % day;
    el("clock").textContent =
      "Day " +
      (1 + Math.floor(sim.minute / day)) +
      " · " +
      hhmm(t / 60) +
      ":" +
      hhmm(t % 60);
    el("clock").dataset.minute = String(sim.minute);
    const food = living.reduce((sum, p) => sum + p.bag.food, 0),
      water = living.reduce((sum, p) => sum + p.bag.water, 0);
    el("carried").textContent = "Food " + food + "  ·  Water " + water;
    pop.textContent =
      living.length + (living.length === 1 ? " resident" : " residents");
    const children = living.filter((p) => !adult(p)).length,
      elders = living.filter((p) => stage(p) === "Elder").length;
    el("ages").textContent =
      children +
      " young · " +
      (living.length - children - elders) +
      " adults · " +
      elders +
      " elders";
    el("milestone").textContent = sim.family.latest;
    if (household.querySelector("details")!.open)
      el("lineage").textContent = world.records
        .map((p) => {
          const l = p.life;
          return [
            p.name +
              " · Gen " +
              l.generation +
              " · " +
              (p.health
                ? stage(p) + ", " + l.age
                : "Died at " + l.age + " (" + l.death + ")"),
            l.parents.length ? "Parents · " + l.parents.join(" & ") : "",
            l.partner ? "Partner · " + l.partner : "",
            l.children.length ? "Children · " + l.children.join(", ") : "",
          ]
            .filter(Boolean)
            .join("\n");
        })
        .join("\n\n");
    const { pending, office, policy } = council;
    decision.hidden = !pending;
    if (pending) {
      const left = pending.deadline - sim.minute;
      decision.textContent =
        (pending.kind === "Leadership" ? "Leadership vote" : "Camp plan") +
        " · " +
        Math.floor(left / 60) +
        ":" +
        hhmm(left % 60) +
        " ›";
    }
    el("government").textContent = office
      ? office.form + " · " + office.leader
      : "No leader yet";
    el("law").textContent = office
      ? (office.form === "Council" ? office.members.join(", ") + "\n" : "") +
        rules[office.form] +
        "\n" +
        policy +
        " · " +
        effects[policy]
      : "";
    el("outcome").textContent =
      living.filter(adult).length < 3
        ? "Three adults are needed for a vote."
        : pending
          ? "Decision under review"
          : council.last;
    if (control.rule?.subject === sim) {
      el("government").textContent =
        control.rule.phase + " by " + control.rule.ruler.name;
      el("law").textContent = "Camp priorities · " + policy;
      el("outcome").textContent = "Local elections suspended.";
    } else if (control.ruins.has(sim)) {
      el("government").textContent = "Abandoned";
      el("outcome").textContent = "New settlers can rebuild here.";
    }
    const bank = sim.camp.stock;
    el("stock").textContent =
      "Food " +
      bank.food +
      "  ·  Water " +
      bank.water +
      "  ·  Fiber " +
      bank.fiber +
      "\nWood " +
      bank.wood +
      "  ·  Stone " +
      bank.stone +
      "\nCord " +
      bank.cord +
      "  ·  Tools " +
      bank.tool;
    el("delivery").textContent = sim.camp.latest;
    for (const [p, row] of rows) if (!people.includes(p)) row.hidden = true;
    people.forEach((p) => {
      if (!rows.has(p)) addRow(p);
      const row = rows.get(p)!;
      row.hidden = !p.health;
      row.dataset.age = String(p.life.age);
      row.textContent =
        p.name +
        " · " +
        p.life.age +
        " · " +
        (p.life.age < 18 ? stage(p) + " · " : "") +
        (p.name === office?.leader ? "Leader · " : "") +
        (p.work.role && p.health ? jobs[p.work.role] + "\n" : "") +
        activity(p);
      row.dataset.role = p.work.role ?? "";
      row.dataset.at = String(p.at);
      row.disabled = !p.health;
    });
    if (!journal.childElementCount || latest !== sim.society.events[0]) {
      latest = sim.society.events[0];
      const title = document.createElement("strong");
      title.textContent = "Camp life";
      const customs = document.createElement("div");
      customs.textContent =
        sim.society.customs.join(" · ") || "Customs are still forming";
      journal.replaceChildren(title, customs);
      for (const e of sim.society.events) {
        const entry = document.createElement("p");
        const stamp = document.createElement("time");
        stamp.textContent =
          "Day " +
          (1 + Math.floor(e.minute / day)) +
          " · " +
          hhmm((e.minute % day) / 60) +
          ":" +
          hhmm(e.minute % 60);
        entry.append(stamp, e.text);
        journal.append(entry);
      }
    }
    if (selected) {
      const p = selected;
      info.textContent =
        p.name +
        " · Resident · " +
        activity(p) +
        "\n" +
        stage(p) +
        " · Age " +
        p.life.age +
        (p.health && p.work.role
          ? "\n" +
            jobs[p.work.role] +
            " · " +
            p.work.experience[p.work.role] +
            " completed" +
            (p.work.task && p.work.assignedBy
              ? "\nAssigned by " + p.work.assignedBy
              : "") +
            (p.work.cargo
              ? " · Carrying " + p.work.cargo + " " + p.work.role
              : "")
          : "") +
        (p.health
          ? "\nFood " +
            Math.ceil(p.food) +
            "   Water " +
            Math.ceil(p.water) +
            "   Rest " +
            Math.ceil(p.energy) +
            "   HP " +
            Math.ceil(p.health) +
            "\nCarrying " +
            p.bag.food +
            " food and " +
            p.bag.water +
            " water"
          : "");
      if (details) {
        const location =
          world.towns.find((t) => t.people.includes(p))?.name ?? "Traveling";
        const ties = world.records
          .filter((q) => q !== p && q.health)
          .sort((a, b) => trust(p, b) - trust(p, a))
          .map(
            (q) =>
              q.name +
              " · " +
              (q.health
                ? relation(trust(p, q)) + " (" + trust(p, q) + ")"
                : "Died"),
          );
        info.textContent = [
          p.name + " · " + p.social.trait,
          location,
          stage(p) + " · " + p.life.age + " · Generation " + p.life.generation,
          ...(p.life.parents.length
            ? ["Parents · " + p.life.parents.join(" & ")]
            : []),
          ...(p.life.guardian ? ["Caregiver · " + p.life.guardian] : []),
          ...(p.life.partner ? ["Partner · " + p.life.partner] : []),
          ...(p.life.children.length
            ? ["Children · " + p.life.children.join(", ")]
            : []),
          ...(p.life.mentor ? ["Learned from " + p.life.mentor] : []),
          ...ties,
          p.social.memory ||
            (p.life.parents.length ? "" : "No encounters yet."),
          "Back to needs",
        ]
          .filter(Boolean)
          .join("\n");
      } else
        info.textContent += "\n" + p.social.trait + " · View relationships ›";
    }
    const phase = Math.cos(((t - 720) * 2 * Math.PI) / day);
    light.intensity = 1.22 + 0.47 * phase;
    if (!world.records.some((p) => p.health)) {
      paused = true;
      message("The last resident has died.");
    }
  }
  household.querySelector("details")!.ontoggle = display;
  display();
  const release = () => {
    follow = false;
  };
  canvas.addEventListener("pointerdown", release);
  window.addEventListener("keydown", (e) => {
    if (/^(Key[WASD]|Arrow)/.test(e.code)) release();
  });
  overview.onclick = (e) => {
    if (!placing)
      for (const [i, t] of world.towns.entries()) {
        if (
          t.people.some((p) => p.health) &&
          Math.hypot(
            (e.offsetX / overview.clientWidth) * size - x(t.start) - 0.5,
            (e.offsetY / overview.clientHeight) * size -
              size +
              z(t.start) +
              0.5,
          ) < 7
        ) {
          visit(i);
          return;
        }
      }
    list(false);
    view.move(
      (e.offsetX / overview.clientWidth) * size * 3,
      (1 - e.offsetY / overview.clientHeight) * size * 3,
    );
  };
  const input = navigate(canvas, view, inspect, reset, () => list(false));
  const resize = () => {
    engine.resize();
    drawOverview();
  };
  window.addEventListener("resize", resize);
  window.addEventListener("pagehide", (e) => {
    if (!e.persisted) engine.dispose();
  });
  for (const event of ["gesturestart", "gesturechange", "gestureend"])
    canvas.addEventListener(event, (e) => e.preventDefault(), {
      passive: false,
    });
  message(
    navigator.maxTouchPoints
      ? "Drag to pan · Pinch to zoom · Tap to inspect"
      : "Drag to pan · Scroll to zoom · Q / E to rotate",
  );
  let elapsed = 0;
  const interval = 120;
  engine.runRenderLoop(() => {
    if (document.hidden) return;
    const delta = Math.min(250, engine.getDeltaTime());
    const frozen =
      paused ||
      currency.open ||
      claim.open ||
      invasion.open ||
      talks.open ||
      vote.open ||
      migration.open ||
      menu.open ||
      !!placing;
    if (
      !currency.open &&
      !claim.open &&
      !invasion.open &&
      !talks.open &&
      !vote.open &&
      !migration.open &&
      !menu.open
    )
      input(Math.min(0.1, delta / 1000));
    if (!frozen) elapsed += delta * speed;
    const advanced = elapsed >= interval;
    while (elapsed >= interval) {
      world.tick();
      elapsed -= interval;
    }
    for (const [person, slot] of slots)
      if (!person.health) slots.delete(person);
    const used = new Set(slots.values());
    for (const p of world.records) {
      if (!p.health) continue;
      if (!slots.has(p)) {
        const slot = models.findIndex((_, i) => !used.has(i));
        slots.set(p, slot);
        used.add(slot);
      }
      models[slots.get(p)!]!.update(
        p,
        cells,
        elapsed / interval,
        frozen ? 0 : Math.min(6, speed),
        world.war.plan?.phase === "Review"
          ? undefined
          : world.war.plan?.raiders.includes(p)
            ? "raid"
            : world.war.plan?.guards.includes(p)
              ? "guard"
              : undefined,
      );
    }
    models.forEach((m, i) => {
      if (!used.has(i)) m.hide();
    });
    if (advanced) {
      display();
      refreshSources(
        world.war.plan?.phase === "Battle" ? world.war.front : undefined,
      );
    }
    if (follow && selected?.health) {
      const pos = positions(selected);
      view.move(pos.x, pos.z);
    }
    const cell = cells.get(
      tile(Math.floor(view.x / 3), Math.floor(view.z / 3)),
    )!;
    // Interpolate the same two triangles as the terrain to avoid vertical
    // jumps at tile boundaries while dragging across a bank.
    const a = view.x / 3 - x(cell.i),
      b = view.z / 3 - z(cell.i),
      h = cell.heights;
    const height =
      a + b <= 1
        ? h[0]! * (1 - a - b) + h[1]! * a + h[2]! * b
        : h[3]! * (a + b - 1) + h[1]! * (1 - b) + h[2]! * (1 - a);
    const target = new Vector3(view.x, height / 100, view.z);
    cam.setTarget(target);
    cam.alpha = view.angle - Math.PI / 2;
    cam.beta = pitch;
    cam.radius = 200;
    cam.orthoTop = view.span / 2;
    cam.orthoBottom = -view.span / 2;
    cam.orthoRight = cam.orthoTop * engine.getAspectRatio(cam);
    cam.orthoLeft = -cam.orthoRight;
    scene.render();
    const state = [view.x, view.z, view.span, view.angle]
      .map((v) => v.toFixed(3))
      .join(",");
    if (advanced || state !== canvas.dataset.camera) {
      canvas.dataset.camera = state;
      drawOverview();
    }
  });
}
