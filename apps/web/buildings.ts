import { ImportMeshAsync } from "@babylonjs/core/Loading/sceneLoader";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import type { Scene } from "@babylonjs/core/scene";
import type { Cell } from "../../packages/simulation/world.ts";
import {
  buildings,
  buildTime,
  type Building,
  type construction,
} from "../../packages/simulation/construction.ts";
import { center } from "./landscape.ts";

export async function structures(
  scene: Scene,
  cells: Map<number, Cell>,
  works: ReturnType<typeof construction>,
) {
  const models = await Promise.all(
    buildings.map(async (kind) => {
      const { meshes } = await ImportMeshAsync(
        "./camp/arch/" + kind + ".glb",
        scene,
      );
      const root = meshes[0]!;
      const { min, max } = root.getHierarchyBoundingVectors(true);
      const scale = 2.8 / Math.max(max.x - min.x, max.z - min.z);
      root.scaling.scaleInPlace(scale);
      const offset = min.add(max).scale(-scale / 2);
      offset.y = -min.y * scale;
      for (const m of meshes) {
        m.isPickable = false;
      }
      root.setEnabled(false);
      return { root, kind, offset };
    }),
  );
  function marker(name: string, color: string, width: number, height: number) {
    const m = MeshBuilder.CreateBox(
      name,
      { width, depth: width, height },
      scene,
    );
    const mat = new StandardMaterial(name, scene);
    mat.emissiveColor = Color3.FromHexString(color);
    mat.disableLighting = true;
    mat.alpha = 0.68;
    m.material = mat;
    m.isPickable = false;
    m.setEnabled(false);
    return m;
  }
  const base = marker("foundation", "#dba76a", 2.85, 0.18);
  const highlight = marker("chosen", "#ffd068", 2.96, 0.12);
  const dots = works.plots.map((at) => {
    const m = marker("plot", "#a5f7cd", 0.62, 0.09);
    m.position.copyFrom(center(cells.get(at)!));
    m.position.y += 0.1;
    return { m, at };
  });
  function preview(kind?: Building, at?: number) {
    for (const d of dots)
      d.m.setEnabled(!!kind && d.at !== at && !works.problem(d.at));
    highlight.setEnabled(at !== undefined);
    if (at !== undefined) {
      highlight.position.copyFrom(center(cells.get(at)!));
      highlight.position.y += 0.09;
    }
    draw(kind, at);
  }
  function draw(selected?: Building, at?: number) {
    const site = works.site;
    base.setEnabled(!!site);
    if (site) base.position.copyFrom(center(cells.get(site.at)!));
    for (const { root, kind, offset } of models) {
      const plot =
        selected === kind
          ? at
          : site?.kind === kind
            ? site.at
            : [...works.done].find(([, k]) => k === kind)?.[0];
      root.setEnabled(plot !== undefined);
      if (plot === undefined) continue;
      root.position.copyFrom(center(cells.get(plot)!)).addInPlace(offset);
      const progress =
        site?.kind === kind
          ? site.builder?.action === "Building"
            ? 1 - site.builder.remaining / buildTime
            : 0
          : 1;
      for (const m of root.getChildMeshes())
        m.visibility = selected === kind ? 0.78 : 0.28 + 0.72 * progress;
    }
  }
  return { preview, draw };
}
