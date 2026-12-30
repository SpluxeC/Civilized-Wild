import "./style.css";
import type { State } from "../../packages/simulation/kernel.ts";
const ui = (id: string) => document.getElementById(id) as HTMLButtonElement;
const worker = new Worker(
  new URL("../../packages/simulation/worker.ts", import.meta.url),
  { type: "module" },
);
const key = "civilized-wild.a0.bench";
let state: State,
  started = false;
const notice = (text: string) => (ui("notice").textContent = text);
function storage() {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function draw() {
  const e = state.entities,
    j = state.jobs[0],
    r = state.reservations[0];
  ui("time").textContent = state.tick + " min";
  ui("stock").innerHTML = [
    ["Plant fiber", e.plant_fiber],
    ["Shelter material", e.shelter_material],
    ["Finished pouches", e.forager_pouch],
  ]
    .map(
      ([name, count]) =>
        "<div>" + name + "<strong>" + count + "</strong></div>",
    )
    .join("");
  document.querySelector("progress")!.value = j ? 30 - j.remaining : 0;
  ui("cancel").hidden = !j && !r;
  ui("action").textContent = j
    ? "Work 15 minutes"
    : r
      ? "Begin crafting"
      : e.plant_fiber
        ? "Reserve materials"
        : "Supplies used";
  ui("action").disabled = !j && !r && !e.plant_fiber;
  ui("load").disabled = !storage();
}
worker.onmessage = ({ data }) => {
  state = data.state;
  draw();
  if (data.error) return notice(data.error);
  if (data.save) {
    try {
      localStorage.setItem(key, JSON.stringify(data.save));
      draw();
      notice("Checkpoint saved on this device.");
    } catch {
      notice("Device storage unavailable.");
    }
  } else if (data.receipt)
    notice(
      state.jobs.length
        ? state.jobs[0]!.remaining + " minutes of work left."
        : state.reservations.length
          ? "Materials set aside."
          : "Available supplies updated.",
    );
  else notice("Sample supplies • Time advances only when you choose.");
  ui("enter").disabled = false;
};
ui("enter").disabled = true;
worker.onerror = () => {
  ui("enter").textContent = "Worker unavailable • Reload to retry";
};
worker.postMessage({ type: "read" });
ui("enter").onclick = async () => {
  ui("title").hidden = true;
  ui("bench").hidden = false;
  if (!started) {
    started = true;
    try {
      await (
        await import("./model.ts")
      ).view(document.querySelector<HTMLCanvasElement>("#viewer canvas")!);
      ui("hint").textContent = "Drag to rotate";
    } catch {
      ui("hint").textContent = "3D preview unavailable";
    }
  }
  window.dispatchEvent(new Event("resize"));
};
ui("back").onclick = () => {
  ui("title").hidden = false;
  ui("bench").hidden = true;
};
function send(type: string, extra = {}) {
  worker.postMessage({
    worldId: state.worldId,
    revision: state.revision,
    id: crypto.randomUUID(),
    type,
    ...extra,
  });
}
ui("action").onclick = () =>
  state.jobs.length
    ? send("advance", { minutes: 15 })
    : state.reservations.length
      ? send("start", { target: state.reservations[0]!.id })
      : send("reserve");
ui("cancel").onclick = () =>
  send("cancel", { target: (state.jobs[0] ?? state.reservations[0])!.id });
ui("save").onclick = () => worker.postMessage({ type: "save" });
ui("load").onclick = () => {
  try {
    worker.postMessage({ type: "load", save: JSON.parse(storage() ?? "null") });
  } catch {
    notice("Checkpoint unreadable.");
  }
};
ui("reset").onclick = () => worker.postMessage({ type: "reset" });
import markup from "./world.html?raw";
document.querySelector("main")!.insertAdjacentHTML("beforeend", markup);
ui("setup").hidden = true;
ui("new").onclick = () => {
  ui("title").hidden = true;
  ui("setup").hidden = false;
};
ui("return").onclick = () => {
  ui("title").hidden = false;
  ui("setup").hidden = true;
};
ui("create").onsubmit = async (e) => {
  e.preventDefault();
  ui("play").disabled = ui("return").disabled = true;
  ui("message").textContent = "Preparing terrain and founder…";
  try {
    const { launch } = await import("./valley.ts");
    await launch();
    ui("message").textContent = "";
  } catch (error) {
    console.error(error);
    ui("message").textContent =
      "World unavailable. Check WebGL and reload to try again.";
    ui("world").hidden = true;
    ui("setup").hidden = false;
  } finally {
    ui("play").disabled = ui("return").disabled = false;
  }
};
