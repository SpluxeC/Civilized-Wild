import { size } from "../../packages/simulation/world.ts";

export const pitch = 0.83,
  edge = size * 3;
const clamp = (n: number, min: number, max: number) =>
  Math.max(min, Math.min(max, n));
// Offsets are in CSS pixels. The orthographic ground plane is foreshortened
// along the viewing direction, independent of device pixel ratio.
export class Lookout {
  angle = -Math.PI / 4;
  span = 30;
  x: number;
  z: number;
  constructor(x: number, z: number) {
    this.x = x;
    this.z = z;
  }
  move(x: number, z: number) {
    this.x = clamp(x, 1.5, edge - 1.5);
    this.z = clamp(z, 1.5, edge - 1.5);
  }
  offset(dx: number, dy: number, height: number) {
    const right = (dx * this.span) / height,
      up = (-dy * this.span) / height / Math.cos(pitch);
    const c = Math.cos(this.angle),
      s = Math.sin(this.angle);
    return { x: right * c - up * s, z: right * s + up * c };
  }
  pan(dx: number, dy: number, height: number) {
    const d = this.offset(dx, dy, height);
    this.move(this.x + d.x, this.z + d.z);
  }
  zoom(factor: number, dx: number, dy: number, height: number) {
    const anchor = this.offset(dx, dy, height);
    this.span = clamp(this.span * factor, 10, 88);
    const next = this.offset(dx, dy, height);
    this.move(this.x + anchor.x - next.x, this.z + anchor.z - next.z);
  }
}
export function navigate(
  canvas: HTMLCanvasElement,
  view: Lookout,
  inspect: (x: number, y: number) => void,
  home: () => void,
  dismiss: () => void,
) {
  const points = new Map<number, PointerEvent>(),
    keys = new Set<string>();
  let tap: PointerEvent | undefined;
  const zoom = (factor: number, x: number, y: number) =>
    view.zoom(
      factor,
      x - canvas.clientWidth / 2,
      y - canvas.clientHeight / 2,
      canvas.clientHeight,
    );
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    points.set(e.pointerId, e);
    tap = points.size === 1 && e.button === 0 ? e : undefined;
  };
  canvas.onpointermove = (e) => {
    const prev = points.get(e.pointerId);
    if (!prev) return;
    if (tap && Math.hypot(e.clientX - tap.clientX, e.clientY - tap.clientY) < 6)
      return;
    tap = undefined;
    const other = [...points.values()].find((v) => v.pointerId !== e.pointerId);
    points.set(e.pointerId, e);
    if (points.size > 2) return;
    if (other) {
      const d = (p: PointerEvent) =>
        Math.hypot(p.clientX - other.clientX, p.clientY - other.clientY);
      if (d(e) > 12 && d(prev) > 12)
        zoom(
          d(prev) / d(e),
          (other.clientX + prev.clientX) / 2,
          (other.clientY + prev.clientY) / 2,
        );
    }
    if (e.buttons & 6) view.angle += (e.clientX - prev.clientX) * 0.009;
    else
      view.pan(
        (prev.clientX - e.clientX) / points.size,
        (prev.clientY - e.clientY) / points.size,
        canvas.clientHeight,
      );
  };
  canvas.onlostpointercapture =
    canvas.onpointercancel =
    canvas.onpointerup =
      (e) => {
        if (!points.delete(e.pointerId)) return;
        if (
          tap &&
          e.type === "pointerup" &&
          Math.hypot(e.clientX - tap.clientX, e.clientY - tap.clientY) < 6
        )
          inspect(e.clientX, e.clientY);
        tap = undefined;
      };
  canvas.oncontextmenu = (e) => e.preventDefault();
  canvas.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      zoom(
        Math.exp(clamp(e.deltaY * (e.deltaMode ? 16 : 1), -300, 300) * 0.0015),
        e.clientX,
        e.clientY,
      );
    },
    { passive: false },
  );
  window.addEventListener("keydown", (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.code === "Escape") dismiss();
    if (e.code === "Home" || e.code === "KeyR") home();
    if (e.code.startsWith("Arrow")) e.preventDefault();
    keys.add(e.code);
  });
  window.addEventListener("keyup", (e) => keys.delete(e.code));
  const clear = () => {
    keys.clear();
    points.clear();
    tap = undefined;
  };
  window.addEventListener("blur", clear);
  document.addEventListener("visibilitychange", clear);
  return (dt: number) => {
    const held = (...codes: string[]) => Number(codes.some((k) => keys.has(k)));
    view.angle += dt * 1.8 * (held("KeyE") - held("KeyQ"));
    const x = held("KeyD", "ArrowRight") - held("KeyA", "ArrowLeft"),
      y = held("KeyS", "ArrowDown") - held("KeyW", "ArrowUp");
    const step = (0.7 * dt) / Math.max(1, Math.hypot(x, y));
    if (x || y) view.pan(x * step, y * step, 1);
  };
}
