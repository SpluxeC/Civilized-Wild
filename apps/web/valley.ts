import { resourceBar, resourceName } from "./resources.ts";
import { bindGestures } from "./gestures.ts";
import { targetFor, trail } from "./trail.ts";
import { approach, showTile, terrainName } from "./tile.ts";
import { fork, persist, download, type Load } from "./vault.ts";
import type { Checkpoint } from "../../packages/simulation/checkpoint.ts";
import { lessons } from "../../packages/simulation/guide.ts";
import { controls, type Live } from "./camp.ts";
import {
  definition,
  sources,
  portions,
  portionKey,
  type Action,
  distance,
  footprint,
  left,
  suitable,
  mass,
  weather,
} from "../../packages/simulation/survival.ts";
import { Engine } from "@babylonjs/core/Engines/engine";
import { Scene } from "@babylonjs/core/scene";
import { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
import { PointLight } from "@babylonjs/core/Lights/pointLight";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { Vector3, Matrix } from "@babylonjs/core/Maths/math.vector";
import { Color4 } from "@babylonjs/core/Maths/math.color";
import { ImportMeshAsync } from "@babylonjs/core/Loading/sceneLoader";
import "@babylonjs/loaders/glTF/2.0";
import "@babylonjs/loaders/glTF/glTFFileLoader";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Camera } from "@babylonjs/core/Cameras/camera";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import "@babylonjs/core/Culling/ray";
import "@babylonjs/core/Animations/animatable";
import {
  type Cell,
  type Frame,
  tile,
  x,
  z,
  route,
  placement,
  blocked,
  supply,
  starts,
  chunk,
} from "../../packages/simulation/world.ts";
const el = (id: string) => document.getElementById(id) as HTMLButtonElement;
const option = (id: string) =>
  (document.getElementById(id) as HTMLSelectElement).selectedIndex;
const center = (c: Cell) =>
  new Vector3(
    x(c.i) * 3 + 1.5,
    (c.heights[1]! + c.heights[2]!) / 200,
    z(c.i) * 3 + 1.5,
  );
export async function launch(save?: Load, guided = false) {
  const canvas = document.querySelector<HTMLCanvasElement>("#land")!,
    map = document.querySelector<HTMLCanvasElement>("#map")!.getContext("2d")!;
  const touch =
    navigator.maxTouchPoints > 0 || matchMedia("(pointer:coarse)").matches;
  const panel = el("world");
  panel.classList.toggle("touch", touch);
  const start = option("origin"),
    seed = Number(el("seed").value),
    detail = option("detail") + 1;
  const engine = new Engine(canvas, false),
    scene = new Scene(engine);
  const worker = new Worker(
    new URL("../../packages/simulation/explore.worker.ts", import.meta.url),
    { type: "module" },
  );
  const abort = new AbortController(),
    signal = abort.signal;
  const dispose = () => {
    abort.abort();
    worker.terminate();
    engine.dispose();
  };
  try {
    scene.clearColor = new Color4(0.044, 0.092, 0.09, 1);
    const cam = new ArcRotateCamera(
      "valley",
      0,
      0.72,
      80,
      Vector3.Zero(),
      scene,
    );
    cam.mode = Camera.ORTHOGRAPHIC_CAMERA;
    engine.setHardwareScalingLevel(detail === 2 ? 1.55 : 1);
    scene.skipPointerMovePicking = true;
    const sun = new HemisphericLight(
      "morning",
      new Vector3(0.5, 1, -0.45),
      scene,
    );
    sun.intensity = 1.7;
    sun.groundColor = new Color3(0.32, 0.28, 0.21);
    function material(name: string, color: string) {
      const m = new StandardMaterial(name, scene);
      m.diffuseColor = Color3.FromHexString(color);
      m.specularColor = Color3.Black();
      m.backFaceCulling = false;
      return m;
    }
    const turf = material("meadow", "#ffffff");
    turf.diffuseTexture = new Texture("./world/meadow.png", scene);
    const water = material("river", "#297d86"),
      gold = material("halo", "#ffcf70");
    gold.emissiveColor = new Color3(0.8, 0.43, 0.1);
    const ring = MeshBuilder.CreateTorus(
      "here",
      { diameter: 1.8, thickness: 0.07 },
      scene,
    );
    ring.material = gold;
    ring.isPickable = false;
    const ghost = MeshBuilder.CreateBox("site", { size: 1 }, scene);
    const tint = material("footprint", "#ffffff");
    tint.alpha = 0.48;
    ghost.material = tint;
    ghost.isPickable = false;
    ghost.setEnabled(false);
    const avatar = new TransformNode("founder", scene);
    const [founder, ...props] = await Promise.all(
      [
        "founder",
        "deer",
        "sheep",
        "oak",
        "pine",
        "wood",
        "food",
        "cover",
        "grass",
        "stone",
        "fiber",
      ].map(async (name) => {
        const model = await ImportMeshAsync(
          ["deer", "sheep"].includes(name)
            ? "./camp/" + name + ".glb"
            : "./world/" + name + detail + ".glb",
          scene,
        );
        for (const mesh of model.meshes) mesh.isPickable = false;
        return { name, model };
      }),
    );
    const body = founder!.model;
    body.meshes[0]!.parent = avatar;
    const width = [1, 1.15, 0.88][option("build")]!;
    avatar.scaling.set(width, 1, width);
    const colors = body.meshes[1]!.getVerticesData("color");
    if (colors) {
      const dye = [
        [1, 1, 1],
        [0.32, 0.65, 1.9],
        [0.45, 1.1, 0.55],
      ][option("dye")]!;
      const pos = body.meshes[1]!.getVerticesData("position")!;
      const stride = colors.length / (pos.length / 3);
      const ranges =
        detail === 1
          ? [104, 635, 126, 306, 126, 309, 126, 24, 96, 24, 20, 24, 282]
          : [56, 351, 70, 150, 70, 189, 72, 12, 56, 12, 12, 12, 182];
      const cloth = ranges.flatMap((n, index) =>
        Array(n).fill(index % 2 === 0),
      );
      for (let i = 0; i < pos.length / 3; i++)
        if (cloth[i])
          for (let k = 0; k < 3; k++)
            colors[i * stride + k] = Math.min(
              1,
              colors[i * stride + k]! * dye[k]!,
            );
      body.meshes[1]!.setVerticesData("color", colors, false, stride);
    }
    const [idle, walk] = body.animationGroups;
    walk?.stop();
    idle?.start(true);
    const templates = new Map(
      props.map(({ name, model }) => {
        model.meshes[0]!.setEnabled(false);
        return [name, model.meshes[0]!] as const;
      }),
    );
    const objects = new Map<number, ReturnType<typeof templates.get>>();
    const spring = MeshBuilder.CreateCylinder(
      "spring",
      { diameter: 2.25, height: 0.15 },
      scene,
    );
    spring.material = water;
    spring.setEnabled(false);
    spring.isPickable = false;
    templates.set("spring", spring);
    const hitTiles = new WeakMap<object, number>();
    const terrain = new Map<string, { mesh: Mesh; signature: string }>();
    const shade = material("shade", "#102018");
    shade.alpha = 0.26;
    const disk = MeshBuilder.CreateCylinder(
      "shade",
      { diameter: 1, height: 0.018 },
      scene,
    );
    disk.material = shade;
    disk.setEnabled(false);
    disk.isPickable = false;
    const foot = disk.clone("foot");
    foot.setEnabled(true);
    let cells = new Map<number, Cell>(),
      state: Live,
      selected = -1,
      plan = false,
      vertical = false,
      free = false,
      quarter = 0,
      zoom = 1,
      targetZoom = 1;
    let path: number[] = [],
      busy = false,
      progress = 1,
      duration = 0.36,
      heading = 0,
      reopen = false,
      notice = "",
      pending = "";
    const startPoint = new Vector3(),
      endPoint = new Vector3();
    const actions = el("tileActions");
    actions.hidden = true;
    function hideActions() {
      actions.hidden = true;
      actions.replaceChildren();
      reopen = false;
      notice = "";
    }
    function dismiss() {
      hideActions();
      selected = -1;
      ghost.setEnabled(false);
      journal.update(state, -1, vertical);
      say(help);
    }
    function menu() {
      const c = cells.get(selected);
      if (!c?.visible || plan || journal.active()) {
        hideActions();
        return;
      }
      showTile(
        actions,
        state,
        c,
        cells,
        (steps) => {
          hideActions();
          free = false;
          el("mode").textContent = "Follow";
          path = steps;
          reopen = true;
          say("Walking · " + steps.length + " steps");
        },
        (a, message) => {
          if (busy || closing) return;
          if (beginHarvest(a)) return;
          busy = true;
          pending = message;
          worker.postMessage({ ...a, revision: state.revision });
        },
        (tab) => journal.show(tab),
        dismiss,
        notice,
      );
    }
    const focus = new Vector3(),
      keys = new Set<string>();
    let stick = [0, 0];
    const say = (text: string) => (el("readout").textContent = text);
    const help = "";
    const dashboard = el("dashboard"),
      marker = el("beacon"),
      reward = el("reward"),
      objective = el("objective");
    function toggleMenu(open: boolean) {
      dashboard.hidden = !open;
      el("menu").setAttribute("aria-expanded", String(open));
      el("menu").textContent = open ? "×" : "☰";
    }
    toggleMenu(false);
    marker.hidden = reward.hidden = el("endPlan").hidden = true;
    let target: Cell | undefined;
    const updateBar = resourceBar(el("resources")),
      halt = el("stopGather");
    halt.hidden = true;
    delete panel.dataset.activity;
    let trip:
      { id: string; i: number; start: number; gather: boolean } | undefined;
    let pickup = "";
    function beginHarvest(a: Action) {
      const c = cells.get(a.i ?? -1);
      if (a.type !== "begin" || !a.id || !c || !sources(c).includes(a.id))
        return false;
      el("camp").hidden = true;
      startJob(a.id, c.i, true, []);
      return true;
    }
    let executing = "",
      toastTimer = 0;
    const identity = Matrix.Identity();
    function toast(text: string) {
      clearTimeout(toastTimer);
      reward.textContent = text;
      reward.hidden = false;
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
        reward.animate(
          [
            { opacity: 0, translate: "0 9px" },
            { opacity: 1, translate: "0 0" },
          ],
          250,
        );
      toastTimer = window.setTimeout(() => (reward.hidden = true), 2000);
    }
    signal.addEventListener("abort", () => clearTimeout(toastTimer));
    function mark() {
      const id = objective.dataset.task;
      const c = target;
      if (
        !c ||
        !id ||
        objective.hidden ||
        plan ||
        free ||
        !actions.hidden ||
        !dashboard.hidden ||
        trip ||
        executing ||
        path.length ||
        progress < 1
      ) {
        marker.hidden = true;
        return;
      }
      const point = center(c);
      point.y += c.i === state.at ? 2.15 : 0.8;
      const p = Vector3.Project(
        point,
        identity,
        scene.getTransformMatrix(),
        cam.viewport.toGlobal(innerWidth, innerHeight),
      );
      const x = Math.max(76, Math.min(innerWidth - 76, p.x));
      const y = Math.max(184, Math.min(innerHeight - (touch ? 154 : 100), p.y));
      const dir =
        Math.hypot(x - p.x, y - p.y) > 22
          ? ["→", "↘", "↓", "↙", "←", "↖", "↑", "↗"][
              (Math.round((Math.atan2(p.y - y, p.x - x) * 4) / Math.PI) + 8) % 8
            ]
          : "";
      const label = trail[id]![0] + (dir ? " " + dir : "");
      if (marker.textContent !== label) marker.textContent = label;
      marker.hidden = false;
      const pad = marker.offsetWidth / 2 + 10;
      marker.style.left = Math.max(pad, Math.min(innerWidth - pad, p.x)) + "px";
      marker.style.top = y + "px";
      marker.dataset.task = id;
    }
    function startTask() {
      if (
        !target ||
        busy ||
        trip ||
        progress < 1 ||
        objective.hidden ||
        state.camp.work
      )
        return;
      const id = objective.dataset.task!,
        i = target.i;
      const gather = definition(id).kind === "operations";
      const steps = gather ? approach(cells, state.at, i) : [];
      if (!steps.length && distance(i, state.at) > 3) {
        toast("Move closer to the marked resource");
        return;
      }
      startJob(id, i, gather, steps);
    }
    function startJob(id: string, i: number, gather: boolean, steps: number[]) {
      dismiss();
      path = steps;
      trip = { id, i, start: 0, gather };
      halt.hidden = !gather;
      marker.hidden = true;
      reward.hidden = true;
      panel.dataset.activity = steps.length
        ? "Walking…"
        : gather
          ? "Gathering…"
          : trail[id]![1] + "…";
    }
    // Keyboard and assistive activation. Pointer taps go through the map
    // gesture handler so a pinch can start on the marker.
    marker.onclick = startTask;
    function cancelTrip() {
      trip = undefined;
      halt.hidden = true;
      if (!executing) delete panel.dataset.activity;
    }
    function advanceTask(now: number) {
      if (!trip || path.length || busy || progress < 1) return;
      if (!trip.start) {
        trip.start = now;
        panel.dataset.activity = trip.gather
          ? "Gathering…"
          : trail[trip.id]![1] + "…";
      }
      if (now - trip.start < (trip.gather ? 1150 : 520)) return;
      executing = trip.id;
      if (trip.gather) {
        const offset = state.camp.used[portionKey(trip.i, trip.id)] ?? 0;
        pickup = portions(definition(trip.id))[offset]!;
      }
      busy = true;
      worker.postMessage({
        type: trip.gather ? "gatherUnit" : "starter",
        id: trip.id,
        i: trip.i,
        revision: state.revision,
      });
      if (!trip.gather) trip = undefined;
    }
    halt.onclick = () => stop();
    el("menu").onclick = () => {
      if (dashboard.hidden) {
        stop();
        if (!actions.hidden) dismiss();
      }
      toggleMenu(dashboard.hidden);
    };
    el("endPlan").onclick = () => el("plan").click();
    let design = "lean_to";
    const planSteps = lessons(tile(61, 22));
    let cursor = save?.data.guide ?? (guided ? 0 : -1),
      inLesson = false,
      closing = false;
    const checkpoint = (): Checkpoint => ({
      version: 9,
      content: "valley-a12",
      saved: Date.now(),
      camp: state.camp,
      at: state.at,
      revision: state.revision,
      seen: state.cells.map((c) => c.i),
      start,
      founder: el("founder").value,
      detail: detail - 1,
      dye: option("dye"),
      build: option("build"),
      guide: cursor,
    });
    let status = save?.recovered
      ? "Recovered the previous checkpoint."
      : save?.sequence
        ? "Loaded checkpoint."
        : "No checkpoint yet.";
    let queue = Promise.resolve(true),
      last = save?.sequence ? save.data.revision : -1;
    let noticeTimer = 0;
    function report(text: string) {
      if (signal.aborted) return;
      status = text;
      const notice = el("saveNotice");
      notice.textContent = text;
      notice.hidden = false;
      clearTimeout(noticeTimer);
      noticeTimer = window.setTimeout(() => (notice.hidden = true), 4500);
      journal.refresh();
    }
    function write(manual = false) {
      const data = checkpoint();
      queue = queue.then(async () => {
        if (last === data.revision && !save?.recovered && !manual) return true;
        try {
          save ??= fork(data);
          await persist(save, data);
          last = data.revision;
          status = "Saved · " + new Date(data.saved).toLocaleTimeString();
          if (manual) report(status);
          return true;
        } catch (e) {
          report(
            e instanceof Error && e.message.startsWith("Another tab")
              ? "Another tab saved this world. Export a copy before leaving."
              : e instanceof DOMException && e.name === "QuotaExceededError"
                ? "Storage full. Export a copy before leaving."
                : "Save failed. Check storage and export a copy.",
          );
          return false;
        }
      });
      return queue;
    }
    const samples: number[][] = [];
    let stats = "Close the journal to measure rendering.";
    const journal = controls(
      (a) => {
        if (!busy && !closing) {
          if (beginHarvest(a)) return;
          busy = true;
          worker.postMessage({ ...a, revision: state.revision });
        }
      },
      () => {
        toggleMenu(false);
        cancelTrip();
        hideActions();
        keys.clear();
        path = [];
        stick = [0, 0];
      },
      (id) => {
        design = id;
        plan = false;
        el("plan").click();
      },
      signal,
      {
        showResource: () => {
          if (busy || progress < 1) return;
          stop();
          if (!target) {
            toast("Explore to find another source");
            return;
          }
          inspect(target.i);
          menu();
        },
        progress: () => {
          const step = planSteps[cursor];
          return step
            ? {
                step: cursor + 1,
                total: planSteps.length,
                label: step.label,
                why: step.why,
              }
            : undefined;
        },
        next: () => {
          if (busy || closing || !planSteps[cursor]) return;
          busy = inLesson = true;
          worker.postMessage({
            ...planSteps[cursor]!.action,
            revision: state.revision,
          });
        },
        leave: () => {
          if (
            !busy &&
            confirm(
              "Continue without the walkthrough? Your world will be kept.",
            )
          ) {
            cursor = -1;
            journal.refresh();
            void write(true);
          }
        },
        save: () => {
          if (!busy) void write(true);
        },
        exportCopy: () => {
          if (!busy)
            void download(checkpoint())
              .then(() => report("Export prepared."))
              .catch(() => report("Export failed."));
        },
        status: () => status,
        stats: () => stats,
      },
    );
    const deer = new Map<number, TransformNode>();
    const flock = new Map<string, TransformNode>();
    function wildlife() {
      const visible = new Set<string>();
      for (const pen of state.camp.sites) {
        if (!pen.herd || !cells.get(pen.i)?.visible) continue;
        for (const [k, a] of pen.herd.animals.entries()) {
          const key = pen.i + "-" + a.id;
          visible.add(key);
          let node = flock.get(key);
          if (!node) {
            const model = templates.get("sheep")!.clone(key, null)!;
            model.setEnabled(true);
            node = new TransformNode(key, scene);
            model.parent = node;
            hitTiles.set(node, pen.i);
            flock.set(key, node);
          }
          node.position.copyFrom(
            center(cells.get(pen.tiles[k % pen.tiles.length]!)!),
          );
          node.position.x += Math.floor(k / pen.tiles.length) % 2 ? 0.65 : -0.4;
          node.position.z += Math.floor(k / 8) * 0.65;
          node.scaling.setAll(a.age < 40 ? 0.48 : 0.82);
          node.rotation.y = a.id * 1.76;
        }
      }
      for (const [key, m] of flock)
        if (!visible.has(key)) {
          m.dispose();
          flock.delete(key);
        }

      for (const [i, m] of deer)
        if (!cells.get(i)?.visible || !left(state.camp, i, "hunt_game")) {
          m.dispose();
          deer.delete(i);
        }
      for (const c of cells.values()) {
        if (
          !c.visible ||
          !["oak", "pine"].includes(c.feature ?? "") ||
          deer.has(c.i) ||
          !left(state.camp, c.i, "hunt_game")
        )
          continue;
        const animal = templates.get("deer")!.clone("deer", null)!;
        animal.position.copyFrom(center(c));
        animal.position.x += 1.2;
        animal.position.z -= 1.1;
        animal.rotate(Vector3.Up(), c.i);
        animal.setEnabled(true);
        hitTiles.set(animal, c.i);
        deer.set(c.i, animal);
      }
    }
    const lamps = new Map<number, PointLight>();
    const buildings = new Map<number, TransformNode>();
    async function structures() {
      for (const [i, m] of buildings)
        if (!state.camp.sites.some((b) => b.i === i)) {
          m.dispose();
          buildings.delete(i);
        }
      for (const b of state.camp.sites) {
        const modelId = b.upgrade ?? b.id;
        if (buildings.get(b.i)?.name === modelId) continue;
        buildings.get(b.i)?.dispose();
        const root = new TransformNode(modelId, scene);
        hitTiles.set(root, b.i);
        buildings.set(b.i, root);
        const points = b.tiles.map((k) => center(cells.get(k)!));
        root.position.copyFrom(
          points.reduce((a, b) => a.add(b)).scale(1 / points.length),
        );
        root.rotation.y = b.turned ? Math.PI / 2 : 0;
        const folder = ["rest_mat", "sleeping_mat"].includes(b.id)
          ? "interior"
          : "arch";
        try {
          const model = await ImportMeshAsync(
            "./camp/" + folder + "/" + modelId + ".glb",
            scene,
          );
          if (root.isDisposed()) {
            model.meshes[0]!.dispose();
            continue;
          }
          model.meshes[0]!.parent = root;
          for (const mesh of model.meshes) mesh.isPickable = false;
        } catch {
          if (!signal.aborted) say("Model unavailable: " + b.id);
        }
      }
    }
    function rebuild() {
      for (const [i, m] of objects)
        if (
          !cells.get(i)?.visible ||
          cells.get(i)?.occupied ||
          cells.get(i)?.depleted
        ) {
          m?.dispose();
          objects.delete(i);
        }
      const groups = new Map<string, Cell[]>();
      map.fillStyle = "#0c1716";
      map.fillRect(0, 0, 128, 128);
      for (const c of cells.values()) {
        const a = x(c.i),
          b = z(c.i);
        const key = [
          Math.floor(a / chunk),
          Math.floor(b / chunk),
          c.water,
        ].join(":");
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key)!.push(c);
        map.fillStyle = c.visible
          ? c.water
            ? "#60bbcc"
            : "#a1b079"
          : c.water
            ? "#234652"
            : "#445042";
        map.fillRect(a, 127 - b, 1, 1);
        if (
          !c.visible ||
          c.occupied ||
          c.depleted ||
          !c.feature ||
          objects.has(c.i)
        )
          continue;
        if (detail === 2 && c.feature === "grass" && c.i % 2) continue;
        const m = templates.get(c.feature)!.clone("prop", null)!;
        m.setEnabled(true);
        m.position.copyFrom(center(c));
        const tree = c.feature === "pine" || c.feature === "oak";
        const scale = tree
          ? 0.53 + (c.i % 4) * 0.035
          : c.feature === "stone"
            ? 3
            : c.feature === "cover"
              ? 1.8
              : 1;
        m.scaling.scaleInPlace(scale);
        m.rotate(Vector3.Up(), c.i * 1.83);
        if (
          detail === 1 &&
          (tree || c.feature === "stone" || c.feature === "food")
        ) {
          const shadow = disk.clone("shadow");
          shadow.setEnabled(true);
          shadow.position.copyFrom(m.position);
          shadow.position.y += 0.06;
          shadow.scaling.setAll(tree ? 3.4 : 1.5);
          shadow.setParent(m);
        }
        if (c.feature === "spring") {
          for (let j = 0; j < (detail === 2 ? 7 : 14); j++) {
            const rock = templates.get("stone")!.clone("rim", m)!;
            rock.position.set(
              1.09 * Math.sin(j * (detail === 2 ? 0.898 : 0.449)),
              0.04,
              1.09 * Math.cos(j * (detail === 2 ? 0.898 : 0.449)),
            );
            rock.scaling.scaleInPlace(1.4 + 0.42 * Math.sin(j * 12));
            rock.setEnabled(true);
          }
        }
        hitTiles.set(m, c.i);
        objects.set(c.i, m);
      }
      map.fillStyle = "#ffd374";
      map.beginPath();
      map.arc(x(state.at), 127 - z(state.at), 2.4, 0, 7);
      map.fill();
      for (const [key, old] of terrain)
        if (!groups.has(key)) {
          old.mesh.dispose();
          terrain.delete(key);
        }
      for (const [key, list] of groups) {
        // Seeded elevations are immutable. Rebuild only chunks with changed fog or membership.
        const signature = list.map((c) => (c.visible ? c.i : ~c.i)).join(",");
        const old = terrain.get(key);
        if (old?.signature === signature) continue;
        old?.mesh.dispose();
        const mesh = new Mesh(key, scene),
          v = new VertexData();
        const positions: number[] = [],
          indices: number[] = [],
          uvs: number[] = [],
          colors: number[] = [];
        for (const c of list) {
          const base = positions.length / 3;
          for (let k = 0; k < 4; k++) {
            const a = x(c.i) + (k % 2),
              b = z(c.i) + (k >> 1),
              h = c.heights[k]! / 100;
            positions.push(a * 3, h, b * 3);
            uvs.push(a * 0.74, b * 0.74);
            const l =
              (c.visible ? 1 : 0.22) *
              (0.94 + 0.13 * Math.sin(a * 1.1 + b * 2.1));
            colors.push(
              l * (c.water ? 0.7 + h * 0.28 : 0.82),
              l * (c.water ? 0.88 + h * 0.24 : 1.04),
              l * (c.water ? 1 : 0.69),
              1,
            );
          }
          indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
        }
        const normals: number[] = [];
        VertexData.ComputeNormals(positions, indices, normals);
        v.positions = positions;
        v.indices = indices;
        v.normals = normals;
        v.uvs = uvs;
        v.colors = colors;
        v.applyToMesh(mesh);
        mesh.material = list[0]!.water ? water : turf;
        mesh.freezeWorldMatrix();
        terrain.set(key, { mesh, signature });
      }
    }
    function inspect(i: number) {
      const c = cells.get(i);
      selected = i;
      journal.update(state, i, vertical);
      ghost.setEnabled(false);
      if (!c?.visible) {
        say("Outside current sight");
        return;
      }
      const point = center(c);
      const j = definition(design);
      const result = suitable(state.camp, state, i, j, vertical)
        ? "Suitable ground"
        : "Occupied or uneven";
      const tiles = footprint(i, j, vertical);
      const w = j.size[vertical ? 1 : 0]!,
        h = j.size[vertical ? 0 : 1]!;
      ghost.scaling.set(
        plan ? w * 3 - 0.1 : 2.94,
        0.16,
        plan ? h * 3 - 0.1 : 2.94,
      );
      ghost.position.copyFrom(point);
      ghost.position.y += 0.1;
      if (plan) {
        ghost.position.x += (w - 1) * 1.5;
        ghost.position.z += (h - 1) * 1.5;
      }
      tint.diffuseColor = Color3.FromHexString(
        !plan
          ? "#ffd573"
          : result === "Suitable ground"
            ? "#75f7ac"
            : "#ed5b44",
      );
      ghost.setEnabled(true);
      const site = state.camp.sites.find((b) => b.tiles.includes(i));
      const name = site
        ? definition(site.upgrade ?? site.id).name
        : terrainName(c);
      say(
        (plan
          ? w +
            " × " +
            h +
            " " +
            (design === "lean_to" ? "shelter" : j.name) +
            " • " +
            result
          : name + " • " + point.y.toFixed(1) + " m") +
          "  ·  " +
          x(i) +
          ", " +
          z(i),
      );
    }
    const residents = new Map<number, TransformNode>();
    function showResidents(f: Live) {
      const t = f.camp.town;
      const group = t.people.map((p) => ({
        id: p.id,
        at: p.at,
        young: Math.floor(f.camp.minute / 1440) - p.born < 2160,
      }));
      if (t.offer?.path) group.push({ id: -1, at: t.offer.at, young: false });
      for (const [id, m] of residents)
        if (
          !group.some(
            (p) =>
              p.id === id &&
              cells.get(p.at)?.visible &&
              m.name === (p.young ? "child" : "adult"),
          )
        ) {
          m.dispose();
          residents.delete(id);
        }
      for (const p of group) {
        const c = cells.get(p.at);
        if (!c?.visible) continue;
        let node = residents.get(p.id);
        if (!node) {
          const root = new TransformNode(p.young ? "child" : "adult", scene);
          node = root;
          residents.set(p.id, node);
          void ImportMeshAsync(
            p.young ? "./camp/child.glb" : "./world/founder2.glb",
            scene,
          )
            .then((model) => {
              if (root.isDisposed()) {
                model.meshes[0]!.dispose();
                return;
              }
              model.meshes[0]!.parent = root;
              model.animationGroups[0]?.start(true);
              for (const m of model.meshes) m.isPickable = false;
            })
            .catch(() => {
              if (!signal.aborted) say("Resident model unavailable");
            });
        }
        hitTiles.set(node, p.at);
        node.position.copyFrom(center(c));
        node.position.x += p.id % 2 ? 0.7 : -0.7;
      }
    }
    function apply(f: Live) {
      busy = false;
      const moving = state && state.at !== f.at;
      const prior = state;
      state = f;
      if (prior && f.revision !== prior.revision) {
        if (inLesson) cursor++;
        else if (cursor >= 0) {
          cursor = -1;
          report("Free play started. Use Camp → Age to track your progress.");
        }
        if (
          prior.camp.digital !== f.camp.digital ||
          prior.camp.mechanized !== f.camp.mechanized ||
          prior.camp.industrial !== f.camp.industrial ||
          prior.camp.renaissance !== f.camp.renaissance ||
          prior.camp.medieval !== f.camp.medieval ||
          prior.camp.iron !== f.camp.iron ||
          prior.camp.bronze !== f.camp.bronze ||
          prior.camp.approved !== f.camp.approved ||
          prior.camp.town.people.length !== f.camp.town.people.length ||
          prior.camp.sites.length !== f.camp.sites.length ||
          prior.camp.town.archives.length !== f.camp.town.archives.length ||
          Math.floor(prior.camp.minute / 1440) !==
            Math.floor(f.camp.minute / 1440)
        )
          void write();
      }
      inLesson = false;
      journal.update(f, selected, vertical);
      const needs = Object.entries({
        water: f.camp.drink,
        food: f.camp.food,
        rest: f.camp.energy,
        health: f.camp.health,
      })
        .filter(([, value]) => value < 10000)
        .map(([name]) => name);
      el("campOpen").textContent = needs.length
        ? "Camp · Low " + needs[0]
        : "Camp";
      target = objective.hidden
        ? undefined
        : targetFor(f, objective.dataset.task!);
      updateBar(f.camp, f.error ? undefined : pickup);
      if (executing) {
        const exhausted = trip && left(f.camp, trip.i, trip.id) <= 0;
        toast(
          f.error ||
            (pickup
              ? "+1 " + resourceName(pickup) + (exhausted ? " · Depleted" : "")
              : trail[executing]![2]),
        );
        executing = pickup = "";
        if (exhausted) cancelTrip();
        if (trip) trip.start = 0;
        else delete panel.dataset.activity;
      }
      if (f.error && trip) {
        path = [];
        cancelTrip();
        toast(f.error);
      }

      sun.intensity = weather(f.camp) === "Rain" ? 1.15 : 1.7;
      cells = new Map(f.cells.map((c) => [c.i, c]));
      const lit = new Set(
        f.camp.sites
          .filter(
            (b) =>
              b.id === "street_light_network" &&
              b.hp > 4000 &&
              (b.lit ?? 0) > f.camp.minute &&
              cells.get(b.i)?.visible,
          )
          .map((b) => b.i),
      );
      for (const [i, lamp] of lamps)
        if (!lit.has(i)) {
          lamp.dispose();
          lamps.delete(i);
        }
      for (const i of lit)
        if (!lamps.has(i)) {
          const lamp = new PointLight(
            "Street light",
            center(cells.get(i)!).add(new Vector3(0, 3, 0)),
            scene,
          );
          lamp.diffuse = new Color3(1, 0.79, 0.5);
          lamp.range = 9;
          lamp.intensity = 12;
          lamps.set(i, lamp);
        }
      const p = center(cells.get(f.at)!);
      if (!prior) {
        avatar.position.copyFrom(p);
        if (!free) focus.copyFrom(p);
      } else if (moving) {
        startPoint.copyFrom(avatar.position);
        endPoint.copyFrom(p);
        progress = 0;
        duration =
          mass(f.camp) > 30000 || f.camp.exchange.cargo.length ? 0.48 : 0.36;
        const d = p.subtract(startPoint);
        heading = Math.atan2(d.x, d.z);
        if (!walk?.isPlaying) {
          idle?.stop();
          walk?.start(true);
        }
      }
      if (
        !prior ||
        moving ||
        f.cells.some((c) => c.depleted && objects.has(c.i)) ||
        prior.camp.sites.length !== state.camp.sites.length
      )
        rebuild();
      panel.dataset.props = String(objects.size);
      wildlife();
      showResidents(f);
      void structures();
      if (selected >= 0) inspect(selected);
      if (f.error) {
        path = [];
        if (reopen) {
          actions.hidden = false;
          reopen = false;
        }
      }
      notice = f.error || pending;
      pending = "";
      if (!actions.hidden) menu();
      if (f.error && !journal.active() && reward.hidden) say(f.error);
      el("era").textContent =
        (f.camp.digital
          ? "Digital"
          : f.camp.mechanized
            ? "Mechanized"
            : f.camp.industrial
              ? "Industrial"
              : f.camp.renaissance
                ? "Renaissance"
                : f.camp.medieval
                  ? "Medieval"
                  : f.camp.iron
                    ? "Iron"
                    : f.camp.bronze
                      ? "Bronze"
                      : f.camp.approved
                        ? "Neolithic"
                        : "Prehistoric") +
        " · " +
        seed;
      panel.dataset.at = String(f.at);
      el("where").textContent =
        (f.camp.town.leader || el("founder").value) +
        " · " +
        x(f.at) +
        ", " +
        z(f.at);
    }
    const first = await new Promise<Live>((resolve, reject) => {
      worker.onerror = reject;
      worker.onmessage = (e) => resolve(e.data);
      worker.postMessage({ type: "new", seed, start, restore: save?.data });
    });
    apply(first);
    worker.onmessage = (e) => apply(e.data);
    delete panel.dataset.profile;
    delete panel.dataset.metrics;
    el("setup").hidden = true;
    panel.hidden = false;
    document.documentElement.classList.add("playing");
    signal.addEventListener(
      "abort",
      () => document.documentElement.classList.remove("playing"),
      { once: true },
    );

    say(help);
    el("saveNotice").hidden = true;
    if (save?.recovered) report(status);
    if (!save?.sequence) void write();
    const timer = setInterval(() => {
      if (!document.hidden && !closing) void write();
    }, 60000);
    document.addEventListener(
      "visibilitychange",
      () => {
        if (document.hidden && !closing) void write();
      },
      { signal },
    );
    signal.addEventListener("abort", () => {
      clearInterval(timer);
      clearTimeout(noticeTimer);
    });
    const reset = () => {
      quarter = 0;
      zoom = targetZoom = 1;
      free = false;
      focus.copyFrom(center(cells.get(state.at)!));
      el("mode").textContent = "Follow";
    };
    const turn = (q: number) => {
      quarter = (quarter + q + 4) % 4;
    };
    const setZoom = (value: number) => {
      targetZoom = Math.min(2.4, Math.max(0.55, value));
    };
    el("turn").onclick = () => {
      turn(1);
      toggleMenu(false);
    };
    el("resetView").onclick = () => {
      reset();
      toggleMenu(false);
    };
    el("mode").onclick = () => {
      hideActions();
      toggleMenu(false);
      free = !free;
      path = [];
      el("mode").textContent = free ? "Free" : "Follow";
      say(free ? "Pan with movement controls" : "Following founder");
    };
    el("plan").onclick = () => {
      hideActions();
      toggleMenu(false);
      cancelTrip();
      plan = !plan;
      el("endPlan").hidden = !plan;
      path = [];
      el("rotate").hidden = !plan;
      el("plan").setAttribute("aria-pressed", String(plan));
      if (plan) inspect(selected < 0 ? state.at + 1 : selected);
      else {
        ghost.setEnabled(false);
        selected = -1;
        design = "lean_to";
        journal.update(state, -1, vertical);
        say(help);
      }
    };
    el("rotate").onclick = () => {
      vertical = !vertical;
      inspect(selected);
    };
    el("exit").onclick = async () => {
      hideActions();
      if (closing) return;
      closing = true;
      stop();
      while (busy) await new Promise((resolve) => setTimeout(resolve, 10));
      if (
        !(await write()) &&
        !confirm(status + " Exit without saving changes?")
      ) {
        closing = false;
        return;
      }
      toggleMenu(false);
      el("camp").hidden = true;
      dispose();
      panel.hidden = true;
      el("title").hidden = false;
      el("rotate").hidden = true;
      el("plan").setAttribute("aria-pressed", "false");
      el("mode").textContent = "Follow";
    };
    canvas.oncontextmenu = (e) => e.preventDefault();
    canvas.onwheel = (e) => {
      e.preventDefault();
      setZoom(targetZoom + Math.sign(e.deltaY) * 0.15);
    };
    function hitTile(
      node: import("@babylonjs/core/node").Node | null,
    ): number | undefined {
      while (node) {
        const i = hitTiles.get(node);
        if (i !== undefined) return i;
        node = node.parent;
      }
    }
    const selectTile = (e: PointerEvent) => {
      if (journal.active() || closing || e.button === 1) return;
      if (!dashboard.hidden) {
        toggleMenu(false);
        return;
      }
      const direct = !marker.hidden && !e.shiftKey && e.button === 0;
      if (direct) {
        const r = marker.getBoundingClientRect();
        if (
          e.clientX >= r.left &&
          e.clientX <= r.right &&
          e.clientY >= r.top &&
          e.clientY <= r.bottom + 14
        ) {
          startTask();
          return;
        }
      }
      cancelTrip();
      hideActions();
      path = [];
      // Resolve a hit on a canopy, resident or roof to its tile, even over a tile edge.
      const pick = scene.pick(e.clientX, e.clientY, (mesh) => {
        if (mesh instanceof Mesh && terrain.get(mesh.name)?.mesh === mesh)
          return true;
        if (plan || e.shiftKey || !mesh.isEnabled() || !mesh.isVisible)
          return false;
        return hitTile(mesh) !== undefined;
      });
      const p = pick?.pickedPoint,
        mesh = pick?.pickedMesh;
      if (!p || !mesh) {
        if (!plan) dismiss();
        return;
      }
      const i = hitTile(mesh) ?? tile(Math.floor(p.x / 3), Math.floor(p.z / 3));
      if (direct && i === target?.i && i !== state.at) {
        startTask();
        return;
      }
      inspect(i);
      if (plan || !cells.get(i)?.visible) return;
      if (e.shiftKey && !touch && !free && !blocked(cells.get(i)!))
        path = route(cells, state.at, i);
      else menu();
    };
    bindGestures(panel, canvas, signal, selectTile, (ratio) => {
      if (!closing && !journal.active()) setZoom(targetZoom * ratio);
    });
    const pad = el("stick");
    pad.onpointerdown = (e) => {
      if (!touch) return;
      pad.setPointerCapture(e.pointerId);
      moveStick(e);
    };
    function moveStick(e: PointerEvent) {
      if (!pad.hasPointerCapture(e.pointerId)) return;
      const r = pad.getBoundingClientRect(),
        a = e.clientX - r.left - r.width / 2,
        b = e.clientY - r.top - r.height / 2;
      const length = Math.max(38, Math.hypot(a, b));
      stick = [a / length, -b / length];
      pad.firstElementChild!.setAttribute(
        "style",
        "transform:translate(" +
          38 * stick[0]! +
          "px," +
          -38 * stick[1]! +
          "px)",
      );
    }
    pad.onpointermove = moveStick;
    const stop = () => {
      cancelTrip();
      keys.clear();
      stick = [0, 0];
      pad.firstElementChild!.removeAttribute("style");
      path = [];
    };
    pad.onlostpointercapture = stop;
    window.addEventListener("blur", stop, { signal });
    window.addEventListener(
      "keydown",
      (e) => {
        if (e.repeat || journal.active() || closing) return;
        if (e.code === "Escape" && trip) {
          stop();
          return;
        }
        if (e.code === "Escape" && !dashboard.hidden) {
          toggleMenu(false);
          return;
        }
        if (e.code === "Escape" && !actions.hidden) {
          dismiss();
          return;
        }
        if (e.code.startsWith("Arrow")) e.preventDefault();
        if (e.code === "KeyR") reset();
        if (e.code === "KeyQ" || e.code === "KeyE")
          turn(e.code === "KeyQ" ? -1 : 1);
        if (!touch) keys.add(e.code);
      },
      { signal },
    );
    window.addEventListener("keyup", (e) => keys.delete(e.code), { signal });
    window.addEventListener("resize", () => engine.resize(), { signal });
    engine.resize();
    const down = (k: string, d: string) =>
      Number(keys.has("Key" + k) || keys.has("Arrow" + d));
    let frames = 0,
      started = 0;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    engine.runRenderLoop(() => {
      if (
        closing ||
        journal.active() ||
        document.hidden ||
        (touch && innerWidth > innerHeight)
      ) {
        started = frames = 0;
        return;
      }
      const now = performance.now(),
        dt = Math.min(0.1, engine.getDeltaTime() / 1000);
      const angle = (quarter * Math.PI) / 2 - Math.PI / 4;
      const right = stick[0]! + down("D", "Right") - down("A", "Left"),
        up = stick[1]! + down("W", "Up") - down("S", "Down");
      const a = Math.cos(angle) * right - Math.sin(angle) * up,
        b = Math.sin(angle) * right + Math.cos(angle) * up;
      const moving = Math.hypot(a, b) > 0.25;
      if (moving) {
        cancelTrip();
        path = [];
        if (!actions.hidden || reopen) dismiss();
      }
      // Advance only an accepted step. Cap long frames so a stall cannot skip the stride.
      if (progress < 1) {
        progress = Math.min(1, progress + Math.min(dt, 0.06) / duration);
        Vector3.LerpToRef(startPoint, endPoint, progress, avatar.position);
        panel.dataset.stride = progress.toFixed(3);
        const delta = heading - avatar.rotation.y;
        avatar.rotation.y +=
          Math.atan2(Math.sin(delta), Math.cos(delta)) *
          (1 - Math.exp(-dt * 20));
      }
      advanceTask(now);
      if (reopen && !busy && progress === 1 && !path.length) {
        reopen = false;
        menu();
      }
      if (free) {
        focus.x = Math.max(0, Math.min(384, focus.x + a * dt * 20));
        focus.z = Math.max(0, Math.min(384, focus.z + b * dt * 20));
      } else if (!busy && progress === 1 && (moving || path.length)) {
        let next = path.shift();
        if (moving) {
          const dx = Math.sign(a),
            dz = Math.sign(b);
          const preferX =
            Math.abs(a) - Math.abs(b) > 0.01 ||
            (Math.abs(Math.abs(a) - Math.abs(b)) < 0.01 &&
              state.revision % 2 === 0);
          const steps = [
            tile(x(state.at) + dx, z(state.at)),
            tile(x(state.at), z(state.at) + dz),
          ];
          if (!preferX) steps.reverse();
          next = steps
            .filter(
              (i) =>
                i === steps[0] || Math.min(Math.abs(a), Math.abs(b)) > 0.18,
            )
            .find(
              (i) => i !== state.at && cells.has(i) && !blocked(cells.get(i)!),
            );
        }
        if (next !== undefined) {
          busy = true;
          worker.postMessage({ type: "step", revision: state.revision, next });
        }
      }
      if (progress === 1 && !busy && walk?.isPlaying) {
        walk.stop();
        idle?.start(true);
      }
      ring.position.copyFrom(avatar.position);
      ring.position.y += 0.08;
      foot.position.copyFrom(ring.position);
      if (!free)
        Vector3.LerpToRef(
          focus,
          avatar.position,
          reduce ? 1 : 1 - Math.exp(-dt * 13),
          focus,
        );
      cam.setTarget(focus.clone());
      cam.alpha = angle - Math.PI / 2;
      cam.beta = 0.88;
      cam.radius = 80;
      zoom += (targetZoom - zoom) * (reduce ? 1 : Math.min(1, dt * 10));
      const magnification = (1 / zoom).toFixed(2);
      if (panel.dataset.zoom !== magnification)
        panel.dataset.zoom = magnification;
      const h = zoom * (innerWidth < 720 ? 10 : 8.5);
      cam.orthoTop = h;
      cam.orthoBottom = -h;
      cam.orthoRight = h * engine.getAspectRatio(cam);
      cam.orthoLeft = -cam.orthoRight;
      engine._drawCalls.fetchNewFrame();
      scene.render();
      mark();
      if (!started) started = now;
      else frames++;
      if (now - started >= 1000) {
        const fps = Math.round((frames * 1000) / (now - started));
        const textures = new Set(
          scene.textures.map((t) => t.getInternalTexture()),
        );
        const bytes = [...textures].reduce(
          (n, t) =>
            n +
            (t ? t.width * t.height * 4 * (t.generateMipMaps ? 4 / 3 : 1) : 0),
          0,
        );
        // Conservative RGBA8 estimate including all five journal sprite pages.
        const mib = Math.ceil((bytes + 5 * 768 * 768 * 4) / 1048576);
        samples.push([
          fps,
          Math.round(scene.getActiveIndices() / 3),
          engine._drawCalls.current,
          mib,
        ]);
        if (samples.length > 30) samples.shift();
        const [rate, tris, draws, memory] = touch
          ? ([30, 300000, 180, 96] as const)
          : ([60, 1000000, 350, 256] as const);
        const peak = (i: number) => Math.max(...samples.map((s) => s[i]!));
        const median = samples.map((s) => s[0]!).sort((a, b) => a - b)[
          Math.floor((samples.length - 1) / 2)
        ]!;
        const report = {
          samples: samples.length,
          median,
          triangles: peak(1),
          draws: peak(2),
          mib: peak(3),
          rate,
          tris,
          drawLimit: draws,
          memory,
        };
        panel.dataset.metrics = JSON.stringify(report);
        stats =
          fps +
          " FPS · " +
          Math.round(scene.getActiveIndices() / 3) +
          " active triangles · " +
          engine._drawCalls.current +
          " draw calls · " +
          mib +
          " MiB estimated textures. Last " +
          samples.length +
          " samples · median " +
          median +
          "/" +
          rate +
          " FPS · peaks " +
          peak(1) +
          "/" +
          tris +
          " triangles, " +
          peak(2) +
          "/" +
          draws +
          " draws, " +
          peak(3) +
          "/" +
          memory +
          " MiB.";
        panel.dataset.profile = stats;
        frames = 0;
        started = now;
      }
      if (guided) {
        guided = false;
        journal.open();
      }
    });
  } catch (e) {
    dispose();
    throw e;
  }
}
