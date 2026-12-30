import { Engine } from "@babylonjs/core/Engines/engine";
import { Scene } from "@babylonjs/core/scene";
import { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Color4 } from "@babylonjs/core/Maths/math.color";
import { ImportMeshAsync } from "@babylonjs/core/Loading/sceneLoader";
import "@babylonjs/loaders/glTF/2.0";
import "@babylonjs/loaders/glTF/glTFFileLoader";
export async function view(canvas: HTMLCanvasElement) {
  const engine = new Engine(canvas, true),
    scene = new Scene(engine);
  scene.clearColor = new Color4(0, 0, 0, 0);
  const cam = new ArcRotateCamera(
    "orbit",
    -1.2,
    1.24,
    1,
    Vector3.Zero(),
    scene,
  );
  cam.minZ = 0.001;
  cam.panningSensibility = 0;
  cam.attachControl(canvas, true);
  new HemisphericLight("sun", new Vector3(0, 1, -0.5), scene).intensity = 1.8;
  await ImportMeshAsync("./pouch.glb", scene);
  const { min, max } = scene.getWorldExtends();
  cam.setTarget(min.add(max).scale(0.5));
  cam.radius = Vector3.Distance(min, max) * 1.55;
  cam.lowerRadiusLimit = cam.radius * 0.7;
  cam.upperRadiusLimit = cam.radius * 2;
  window.addEventListener("resize", () => engine.resize());
  engine.runRenderLoop(() => {
    if (canvas.clientWidth && !document.hidden) scene.render();
  });
}
