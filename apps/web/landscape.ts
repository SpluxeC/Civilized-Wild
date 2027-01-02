import { Vector3, Matrix, Quaternion } from "@babylonjs/core/Maths/math.vector";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder";
import "@babylonjs/core/Meshes/thinInstanceMesh";
import { ImportMeshAsync } from "@babylonjs/core/Loading/sceneLoader";
import "@babylonjs/loaders/glTF/2.0";
import "@babylonjs/core/Animations/animatable";
import { stride, type Person } from "../../packages/simulation/tribe.ts";
import type { Scene } from "@babylonjs/core/scene";
import { type Cell, x, z } from "../../packages/simulation/world.ts";

export const center = (c: Cell) =>
  new Vector3(
    x(c.i) * 3 + 1.5,
    (c.heights[1]! + c.heights[2]!) / 200,
    z(c.i) * 3 + 1.5,
  );
export async function landscape(scene: Scene, cells: Map<number, Cell>) {
  function material(name: string, hex: string) {
    const m = new StandardMaterial(name, scene);
    m.diffuseColor = Color3.FromHexString(hex);
    m.specularColor = Color3.Black();
    m.backFaceCulling = false;
    return m;
  }
  const grass = material("grass", "#ffffff"),
    water = material("water", "#266579");
  grass.diffuseTexture = new Texture("./world/meadow.png", scene);
  const chunks = new Map<string, Cell[]>();
  for (const c of cells.values()) {
    const key = [x(c.i) >> 4, z(c.i) >> 4, c.water].join("-");
    if (!chunks.has(key)) chunks.set(key, []);
    chunks.get(key)!.push(c);
  }
  const harvestable = new Map<Matrix, Cell>();
  const visibility: (() => void)[] = [];
  const trees: ((front?: number) => void)[] = [];
  let previousFront: number | undefined;
  const props = new Map<string, Map<string, Matrix[]>>();
  for (const [key, list] of chunks) {
    const mesh = new Mesh("ground", scene),
      v = new VertexData();
    const positions: number[] = [],
      indices: number[] = [],
      uvs: number[] = [],
      colors: number[] = [],
      normals: number[] = [];
    for (const c of list) {
      const base = positions.length / 3;
      for (let k = 0; k < 4; k++) {
        const a = x(c.i) + (k % 2),
          b = z(c.i) + (k >> 1),
          h = c.heights[k]! / 100;
        positions.push(a * 3, h, b * 3);
        uvs.push(a * 0.74, b * 0.74);
        const l = 0.94 + 0.1 * Math.sin(a * 1.1 + b * 2.1);
        colors.push(
          ...(c.water
            ? [0.7 + h * 0.28, 0.91 + h * 0.24, 1, 1]
            : [l * 0.83, l * 1.04, l * 0.72, 1]),
        );
      }
      indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
      const f = c.feature;
      if (!f) continue;
      const place = (name: string, p: Vector3, scale: number) => {
        if (!props.has(name)) props.set(name, new Map());
        const batches = props.get(name)!;
        if (!batches.has(key)) batches.set(key, []);
        batches
          .get(key)!
          .push(
            Matrix.Compose(
              Vector3.One().scale(scale),
              Quaternion.RotationAxis(Vector3.Up(), c.i * 1.83),
              p,
            ),
          );
        if (
          f === "oak" ||
          f === "pine" ||
          f === "food" ||
          f === "spring" ||
          f === "wood" ||
          f === "fiber" ||
          f === "stone"
        )
          harvestable.set(batches.get(key)!.at(-1)!, c);
      };
      const point = center(c);
      const tree = f === "oak" || f === "pine";
      place(
        f,
        point,
        tree
          ? 0.53 + (c.i % 4) * 0.035
          : f === "stone"
            ? 3
            : f === "cover"
              ? 1.8
              : 1,
      );
      if (tree || f === "stone" || f === "food")
        place(
          "shadow",
          point.add(new Vector3(0.18, 0.035, 0.12)),
          tree ? 2.9 : 1.4,
        );
      if (f === "spring")
        for (let j = 0; j < 9; j++)
          place(
            "stone",
            point.add(
              new Vector3(
                1.08 * Math.sin(j * 0.698),
                0.03,
                1.08 * Math.cos(j * 0.698),
              ),
            ),
            1.7,
          );
    }
    VertexData.ComputeNormals(positions, indices, normals);
    Object.assign(v, { positions, indices, uvs, colors, normals });
    v.applyToMesh(mesh);
    mesh.material = list[0]!.water ? water : grass;
    mesh.freezeWorldMatrix();
  }
  // Each group has its own bounding box so offscreen forest chunks can be culled.
  await Promise.all(
    [...props].map(async ([name, batches]) => {
      let source: Mesh;
      if (name === "spring" || name === "shadow") {
        source = MeshBuilder.CreateCylinder(
          name,
          {
            diameter: name === "spring" ? 2.25 : 1,
            height: name === "spring" ? 0.15 : 0.01,
            tessellation: 16,
          },
          scene,
        );
        source.material =
          name === "spring" ? water : material("shade", "#182b1b");
        if (name === "shadow") source.material.alpha = 0.34;
      } else {
        const result = await ImportMeshAsync(
          "./world/" + name + "2.glb",
          scene,
        );
        source = result.meshes[1] as Mesh;
        source.parent = null;
        source.rotationQuaternion = null;
        if (source.material) source.material.backFaceCulling = false;
      }
      source.isPickable = false;
      for (const matrices of batches.values()) {
        const group = source.clone(name, null, true);
        group.makeGeometryUnique();
        const buffer = new Float32Array(16 * matrices.length);
        matrices.forEach((m, i) => m.copyToArray(buffer, i * 16));
        const dynamic = matrices.some((m) => harvestable.has(m));
        group.thinInstanceSetBuffer("matrix", buffer, 16, !dynamic);
        if (dynamic)
          matrices.forEach((matrix, index) => {
            const cell = harvestable.get(matrix);
            if (!cell) return;
            let hidden = false;
            const tree = cell.feature === "oak" || cell.feature === "pine";
            const update = (front?: number) => {
              const hide = tree
                ? front !== undefined &&
                  Math.hypot(x(cell.i) - x(front), z(cell.i) - z(front)) <= 3
                : !!cell.depleted;
              if (hidden === hide) return;
              hidden = hide;
              group.thinInstanceSetMatrixAt(
                index,
                hidden ? Matrix.Translation(0, -1000, 0) : matrix,
                true,
              );
            };
            if (tree) trees.push(update);
            else visibility.push(update);
          });
        group.freezeWorldMatrix();
      }
      source.setEnabled(false);
    }),
  );
  return (front?: number) => {
    visibility.forEach((update) => update());
    if (previousFront !== front) {
      trees.forEach((update) => update(front));
      previousFront = front;
    }
  };
}
export async function childModel(scene: Scene) {
  const mesh = (await ImportMeshAsync("./camp/child.glb", scene)).meshes[0]!;
  mesh.setEnabled(false);
  return mesh;
}
export async function resident(
  scene: Scene,
  cell: Cell,
  index: number,
  template: Awaited<ReturnType<typeof childModel>>,
) {
  const child = template.clone("young" + index, null)!;
  child.setEnabled(false);
  const scale = child.scaling.clone();
  child.rotate(Vector3.Up(), index * 1.46);
  const body = await ImportMeshAsync("./world/founder2.glb", scene);
  const root = body.meshes[0]!;
  root.position.copyFrom(center(cell));
  root.rotate(Vector3.Up(), index * 1.46);
  const shade = MeshBuilder.CreateCylinder(
    "contact",
    { height: 0.012, diameter: 1.05, tessellation: 20 },
    scene,
  );
  const material = new StandardMaterial("contact", scene);
  material.diffuseColor = new Color3(0.07, 0.1, 0.04);
  material.alpha = 0.48;
  shade.material = material;
  shade.isPickable = false;
  shade.position.copyFrom(root.position);
  shade.position.y += 0.035;
  shade.scaling.z = 0.68;
  const mesh = body.meshes[1]!;
  const colors = mesh.getVerticesData("color")!;
  const dye = [
    [0.5, 1.4, 1.6],
    [1.4, 0.8, 0.5],
    [1.4, 1.6, 1],
    [0.5, 1, 2],
    [0.45, 1.2, 0.55],
  ][index % 5]!;
  const stride = colors.length / mesh.getTotalVertices();
  // Cloth ranges in the existing light-detail resident model.
  let vertex = 0;
  [56, 351, 70, 150, 70, 189, 72, 12, 56, 12, 12, 12, 182].forEach(
    (length, part) => {
      for (let j = 0; j < length; j++, vertex++)
        if (part % 2 === 0)
          for (let k = 0; k < 3; k++) {
            const idx = vertex * stride + k;
            colors[idx] = Math.min(1, colors[idx]! * dye[k]!);
          }
    },
  );
  mesh.setVerticesData("color", colors, false, stride);
  for (const group of body.animationGroups) group.stop();
  const [idle, walk] = body.animationGroups;
  let walking = false;
  idle!.start(true, 0.8 + 0.08 * (index % 5));
  return {
    position: root.position,
    hide() {
      root.setEnabled(false);
      shade.setEnabled(false);
      child.setEnabled(false);
      walk!.speedRatio = idle!.speedRatio = 0;
    },
    update(
      p: Person,
      cells: Map<number, Cell>,
      fraction: number,
      speed: number,
      side?: "raid" | "guard",
    ) {
      material.emissiveColor.set(
        side === "raid" ? 1 : side ? 0.1 : 0,
        side === "raid" ? 0.2 : side ? 0.9 : 0,
        side === "raid" ? 0.06 : side ? 0.9 : 0,
      );
      material.alpha = side ? 0.9 : 0.48;
      const young = p.life.age < 18;
      child.setEnabled(young);
      root.setEnabled(!young);
      if (young) {
        root.position.copyFrom(center(cells.get(p.at)!));
        child.position.copyFrom(root.position);
        scale.scaleToRef(0.52 + p.life.age * 0.045, child.scaling);
        shade.position.copyFrom(root.position);
        shade.position.y += 0.035;
        shade.setEnabled(true);
        shade.scaling.x = 0.6;
        idle!.speedRatio = walk!.speedRatio = 0;
        return;
      }
      shade.scaling.x = side ? 1.6 : 1;
      shade.setEnabled(p.health > 0);
      if (!p.health) return;
      const from = center(cells.get(p.at)!);
      const next = p.path[0];
      const moving = next !== undefined;
      if (moving !== walking) {
        (walking ? walk : idle)!.stop();
        (moving ? walk : idle)!.start(true);
        walking = moving;
      }
      walk!.speedRatio = speed;
      idle!.speedRatio = speed ? 0.8 + 0.08 * (index % 5) : 0;
      if (next !== undefined) {
        const end = center(cells.get(next)!);
        Vector3.LerpToRef(
          from,
          end,
          (p.progress + fraction) / stride,
          root.position,
        );
      } else root.position.copyFrom(from);
      const face = next ?? p.source ?? p.social.facing;
      if (face !== undefined) {
        const angle = Math.atan2(x(face) - x(p.at), z(face) - z(p.at));
        root.rotationQuaternion = Quaternion.RotationAxis(Vector3.Up(), angle);
        if (p.action === "Fighting") {
          const pulse = Math.max(
            0,
            Math.sin(
              ((p.remaining - fraction) * Math.PI) / 5 +
                (side === "raid" ? 0 : Math.PI),
            ),
          );
          root.position.x += 0.72 * pulse * Math.sin(angle);
          root.position.z += 0.72 * pulse * Math.cos(angle);
          root.rotationQuaternion.multiplyInPlace(
            Quaternion.RotationAxis(Vector3.Right(), 0.18 * pulse),
          );
        }
      }
      shade.position.copyFrom(root.position);
      shade.position.y += 0.035;
    },
  };
}
