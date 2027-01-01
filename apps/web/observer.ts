import "./observer.css";
import { Engine } from "@babylonjs/core/Engines/engine";
import { Scene } from "@babylonjs/core/scene";
import { Vector3, Matrix } from "@babylonjs/core/Maths/math.vector";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
import { Camera } from "@babylonjs/core/Cameras/camera";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import "@babylonjs/core/Culling/ray";
import { generate, x, z, size, tile } from "../../packages/simulation/world.ts";
import { landscape, resident, center } from "./landscape.ts";
import { Lookout, navigate, pitch } from "./lookout.ts";

export async function openValley(seed: number) {
  const { cells, origins } = generate(seed);
  const start = origins[0]!,
    origin = center(cells.get(start)!);
  const people = ["Aren", "Mira", "Tala", "Oren", "Sela"].map((name, i) => ({
    name,
    cell: cells.get(start + [0, 1, -1, size, -size][i]!)!,
  }));
  const main = document.querySelector("main")!;
  main.innerHTML = `<section id="observer">
 <canvas id="valley" aria-label="Valley map" tabindex="0"></canvas>
 <div id="lookoutTitle"><small>Prehistoric · R1</small><strong>Alder Bend</strong></div>
 <a id="leave" href="./" aria-label="Return to title" title="Return to title">×</a>
 <canvas id="overview" width="128" height="128" aria-label="Jump across the valley"></canvas>
 <nav aria-label="Camera"><button id="left" aria-label="Rotate left">↶</button>
 <button id="home" title="Return to Alder Bend">⌖ &nbsp; Home</button>
 <button id="right" aria-label="Rotate right">↷</button></nav>
 <button id="population" aria-expanded="false" aria-controls="roster">5 residents</button>
 <aside id="roster" hidden><small>Focus camera</small></aside>
 <output id="info">Opening the valley…</output>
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
  let timer = 0;
  function message(text: string) {
    clearTimeout(timer);
    info.textContent = text;
    info.hidden = false;
    timer = window.setTimeout(() => (info.hidden = true), 4600);
  }
  function list(open: boolean) {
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
    list(false);
    const viewport = cam.viewport.toGlobal(
      canvas.clientWidth,
      canvas.clientHeight,
    );
    const nearest = people
      .map((p) => {
        const pos = center(p.cell);
        pos.y += 0.9;
        const q = Vector3.Project(
          pos,
          identity,
          scene.getTransformMatrix(),
          viewport,
        );
        return { name: p.name, d: Math.hypot(q.x - px, q.y - py) };
      })
      .sort((a, b) => a.d - b.d)[0]!;
    if (nearest.d < Math.max(18, (canvas.clientHeight / view.span) * 0.85)) {
      message(nearest.name + " · Resident · At rest");
      return;
    }
    const point = scene.pick(px, py, (m) => m.name === "ground")?.pickedPoint;
    if (!point) return;
    const cell = cells.get(
      tile(Math.floor(point.x / 3), Math.floor(point.z / 3)),
    );
    if (!cell) return;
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
    message(name + " · " + x(cell.i) + ", " + z(cell.i));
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
    ctx.fillStyle = "#ffcc67";
    ctx.beginPath();
    ctx.arc(origin.x / 3, size - origin.z / 3, 4, 0, Math.PI * 2);
    ctx.fill();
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
  try {
    await Promise.all([
      landscape(scene, cells),
      ...people.map((p, i) => resident(scene, p.cell, i)),
    ]);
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
  for (const person of people) {
    const button = document.createElement("button");
    button.textContent = person.name;
    button.onclick = () => {
      list(false);
      const pos = center(person.cell);
      view.move(pos.x, pos.z);
      view.span = 12;
      message(person.name + " · Resident · At rest");
    };
    roster.append(button);
  }
  overview.onclick = (e) => {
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
  engine.runRenderLoop(() => {
    if (document.hidden) return;
    input(Math.min(0.1, engine.getDeltaTime() / 1000));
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
    if (state !== canvas.dataset.camera) {
      canvas.dataset.camera = state;
      drawOverview();
    }
  });
}
