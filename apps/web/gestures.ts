// Delay tile picking until a touch ends. A pinch stays a pinch until both
// fingers lift, even if one is released over a selectable object.
export function bindGestures(
  world: HTMLElement,
  canvas: HTMLCanvasElement,
  signal: AbortSignal,
  pick: (event: PointerEvent) => void,
  scale: (ratio: number) => void,
) {
  const fingers = new Map<number, PointerEvent>();
  let tap: PointerEvent | undefined;
  let span = 0;
  function separation() {
    if (fingers.size !== 2) return 0;
    const [a, b] = fingers.values();
    return Math.hypot(a!.clientX - b!.clientX, a!.clientY - b!.clientY);
  }
  function moved(e: PointerEvent) {
    return (
      tap && Math.hypot(e.clientX - tap.clientX, e.clientY - tap.clientY) > 12
    );
  }
  canvas.addEventListener(
    "pointerdown",
    (e) => {
      if (e.pointerType !== "touch") {
        pick(e);
        return;
      }
      canvas.setPointerCapture(e.pointerId);
      fingers.set(e.pointerId, e);
      tap = fingers.size === 1 && e.isPrimary ? e : undefined;
      span = separation();
    },
    { signal },
  );
  canvas.addEventListener(
    "pointermove",
    (e) => {
      if (!fingers.has(e.pointerId)) return;
      if (moved(e)) tap = undefined;
      fingers.set(e.pointerId, e);
      const next = separation();
      if (span >= 12 && next >= 12) scale(span / next);
      span = next;
    },
    { signal },
  );
  function end(e: PointerEvent) {
    if (!fingers.delete(e.pointerId)) return;
    const select =
      e.type === "pointerup" && tap?.pointerId === e.pointerId && !moved(e);
    tap = undefined;
    span = separation();
    if (select) pick(e);
  }
  canvas.addEventListener("pointerup", end, { signal });
  canvas.addEventListener("pointercancel", end, { signal });
  canvas.addEventListener("lostpointercapture", end, { signal });
  function clear() {
    fingers.clear();
    tap = undefined;
    span = 0;
  }
  window.addEventListener("blur", clear, { signal });
  document.addEventListener("visibilitychange", clear, { signal });
  // Keep Safari's page gestures off the game while retaining one-finger
  // scrolling inside the journal and other independently scrolling panels.
  const prevent = (e: Event) => {
    if (e.cancelable) e.preventDefault();
  };
  const options = { passive: false, signal };
  world.addEventListener(
    "touchmove",
    (e) => {
      if (
        e.touches.length === 1 &&
        e.target instanceof Element &&
        e.target.closest("#camp,#tileActions,#tools,#dashboard,#resources")
      )
        return;
      prevent(e);
    },
    options,
  );
  for (const name of ["gesturestart", "gesturechange", "gestureend"])
    world.addEventListener(name, prevent, options);
}
