export const size = 128,
  chunk = 32,
  sight = 9;
export const starts = ["Alder bend", "Willow ford", "Pine reach"];
export type Feature =
  | "oak"
  | "pine"
  | "stone"
  | "food"
  | "fiber"
  | "wood"
  | "cover"
  | "spring"
  | "grass";
export const supply = {
  oak: 0,
  pine: 0,
  stone: 12,
  food: 42,
  fiber: 24,
  wood: 16,
  cover: 16,
  spring: 42000,
  grass: 0,
};
export type Cell = {
  i: number;
  heights: number[];
  water: boolean;
  visible: boolean;
  feature?: Feature;
  occupied?: boolean;
  transit?: boolean;
  depleted?: boolean;
};
export type Frame = { at: number; revision: number; cells: Cell[] };
export const x = (i: number) => i % size,
  z = (i: number) => Math.floor(i / size);
export function tile(a: number, b: number) {
  return Number.isInteger(a) &&
    Number.isInteger(b) &&
    a >= 0 &&
    a < size &&
    b >= 0 &&
    b < size
    ? b * size + a
    : -1;
}
export function adjacent(i: number) {
  return [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ]
    .map(([a, b]) => tile(x(i) + a!, z(i) + b!))
    .filter((k) => k >= 0);
}
export function blocked(c: Cell) {
  return (
    !!c.occupied ||
    c.water ||
    (!c.depleted &&
      ["oak", "pine", "stone", "spring"].includes(c.feature ?? ""))
  );
}
export function placement(
  cells: Map<number, Cell>,
  at: number,
  vertical: boolean,
) {
  const pair = [
    at,
    tile(x(at) + (vertical ? 0 : 1), z(at) + (vertical ? 1 : 0)),
  ];
  const h: number[] = [];
  for (const i of pair) {
    const c = cells.get(i);
    if (!c?.visible) return "Outside sight";
    if (blocked(c) || (c.feature && c.feature !== "grass")) return "Occupied";
    h.push(...c.heights);
  }
  return Math.max(...h) - Math.min(...h) > 50 ? "Too steep" : "Suitable ground";
}
export function route(map: Map<number, Cell>, from: number, to: number) {
  const queue = [from],
    prev = new Map([[from, -1]]);
  for (const i of queue) {
    if (i === to) {
      const path: number[] = [];
      for (let k = i; k !== from; k = prev.get(k)!) path.unshift(k);
      return path;
    }
    for (const n of adjacent(i)) {
      const c = map.get(n);
      if (!prev.has(n) && c?.visible && !blocked(c)) {
        prev.set(n, i);
        queue.push(n);
      }
    }
  }
  return [];
}
export function generate(seed: number) {
  if (!Number.isInteger(seed) || seed < 1 || seed > 4294967295)
    throw Error("Invalid seed");
  let rng = seed;
  function rand() {
    rng ^= rng << 13;
    rng ^= rng >>> 17;
    rng ^= rng << 5;
    return (rng >>> 0) / 4294967296;
  }
  const phase = rand() * 6.28 + rand() * 4;
  const river = (b: number) => {
    for (const anchor of [22, 63, 105]) {
      const d = b - anchor;
      if (Math.abs(d) < 12) b = anchor + (d * Math.max(0, Math.abs(d) - 4)) / 8;
    }
    return (
      62 + 13 * Math.sin(b * 0.068 + phase) + 4 * Math.cos(b * 0.18 + phase)
    );
  };
  const origins = [22, 63, 105].map((b, k) =>
    tile(Math.round(river(b)) + (k === 1 ? 7 : -7), b),
  );
  const height = (a: number, b: number) => {
    const bank = Math.abs(a - river(b));
    const h =
      115 +
      72 * Math.sin(a * 0.14 + phase) * Math.cos(b * 0.12) +
      27 * Math.sin(b * 0.28 + a * 0.16 + phase);
    return Math.round(Math.min((bank - 2.1) * 51, h));
  };
  const cells = new Map<number, Cell>();
  for (let row = 0; row < size; row += chunk)
    for (let col = 0; col < size; col += chunk)
      for (let b = row; b < row + chunk; b++)
        for (let a = col; a < col + chunk; a++) {
          const i = tile(a, b),
            heights = [
              height(a, b),
              height(a + 1, b),
              height(a, b + 1),
              height(a + 1, b + 1),
            ];
          const water = Math.min(...heights) < 0;
          const roll = rand();
          const feature = water
            ? undefined
            : roll < 0.045
              ? "pine"
              : roll < 0.09
                ? "oak"
                : roll < 0.116
                  ? "stone"
                  : roll < 0.135
                    ? "fiber"
                    : roll < 0.15
                      ? "food"
                      : roll < 0.17
                        ? "wood"
                        : roll < 0.2
                          ? "cover"
                          : roll < 0.55
                            ? "grass"
                            : undefined;
          cells.set(i, { i, heights, water, feature, visible: true });
        }
  for (const [k, i] of origins.entries()) {
    const sign = k === 1 ? -1 : 1;
    for (let dz = -3; dz <= 3; dz++)
      for (let dx = -3; dx <= 3; dx++)
        cells.get(tile(x(i) + dx, z(i) + dz))!.feature = undefined;
    const resources: [number, number, Feature][] = [
      [2, -2, "spring"],
      [-2, -1, "food"],
      [-1, 2, "fiber"],
      [-3, 1, "wood"],
      [1, 2, "stone"],
      [0, -3, "cover"],
      [-3, -3, "oak"],
    ];
    for (const [dx, dz, f] of resources) {
      const c = cells.get(tile(x(i) + sign * dx, z(i) + dz))!;
      if (c.water) throw Error("Flooded source");
      c.feature = f;
    }
  }
  return { cells, origins };
}
export function explore(
  seed: number,
  start: number,
  restore?: {
    at: number;
    seen: number[];
    camp?: { sites: { id: string; tiles: number[] }[] };
  },
  cleared: (cell: Cell) => boolean = () => false,
) {
  const world = generate(seed);
  const walkable = (i: number) => {
    const c = world.cells.get(i)!;
    return !blocked(c) || cleared(c);
  };
  let at = restore?.at ?? world.origins[start]!,
    revision = 0;
  if (!Number.isInteger(at)) throw Error("Invalid start");
  const seen = new Map<number, Cell>();
  if (restore) {
    if (
      !walkable(at) &&
      !(
        world.cells.get(at)?.water &&
        restore.camp?.sites.some(
          (b) =>
            ["bridge", "stone_arch_bridge"].includes(b.id) &&
            b.tiles.includes(at),
        )
      )
    )
      throw Error("Invalid location");
    for (const i of restore.seen) seen.set(i, world.cells.get(i)!);
  }
  function frame(): Frame {
    for (const [i, c] of seen)
      if (c.visible)
        seen.set(i, { i, heights: c.heights, water: c.water, visible: false });
    for (let a = -sight; a <= sight; a++)
      for (let b = -sight; b <= sight; b++) {
        if (a * a + b * b > sight * sight) continue;
        const i = tile(x(at) + a, z(at) + b);
        if (i !== -1) seen.set(i, world.cells.get(i)!);
      }
    return { at, revision, cells: [...seen.values()] };
  }
  return {
    frame,
    step(next: number, expected: number, bridge = false) {
      if (
        expected === revision &&
        adjacent(at).includes(next) &&
        (walkable(next) || (bridge && world.cells.get(next)?.water))
      ) {
        at = next;
        revision++;
      }
      return frame();
    },
  };
}
