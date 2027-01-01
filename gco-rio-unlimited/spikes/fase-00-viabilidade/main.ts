import { Engine, Scene, Vector3, Color3, Color4, ArcRotateCamera, HemisphericLight, DirectionalLight,
  CascadedShadowGenerator, MeshBuilder, PBRMaterial, HavokPlugin, PhysicsAggregate, PhysicsShapeType,
  SceneLoader, Mesh, DefaultRenderingPipeline, PhysicsCharacterController } from "@babylonjs/core";
import "@babylonjs/loaders/glTF";
import HavokPhysics from "@babylonjs/havok";
const out: any = (window as any).__result = { stage: "start" };
(async () => {
  try {
    const canvas = document.getElementById("c") as HTMLCanvasElement;
    const engine = new Engine(canvas, true, { preserveDrawingBuffer: true });
    out.engine = engine.description;
    const scene = new Scene(engine);
    scene.clearColor = new Color4(0.55, 0.72, 0.9, 1);
    const cam = new ArcRotateCamera("cam", -2.2, 1.15, 160, new Vector3(0, 10, 0), scene);
    new HemisphericLight("sky", new Vector3(0, 1, 0), scene).intensity = 0.5;
    const sun = new DirectionalLight("sun", new Vector3(-0.6, -1, -0.4), scene); sun.intensity = 2.5;
    const csm = new CascadedShadowGenerator(2048, sun); csm.numCascades = 3; csm.lambda = 0.8;
    const havok = await HavokPhysics({ locateFile: () => "./HavokPhysics.wasm" });
    scene.enablePhysics(new Vector3(0, -9.81, 0), new HavokPlugin(true, havok));
    const ground = MeshBuilder.CreateGround("ground", { width: 600, height: 600 }, scene);
    const gm = new PBRMaterial("asphalt", scene); gm.albedoColor = new Color3(0.18, 0.18, 0.19); gm.metallic = 0; gm.roughness = 0.9; ground.material = gm;
    ground.receiveShadows = true;
    new PhysicsAggregate(ground, PhysicsShapeType.BOX, { mass: 0 }, scene);
    const res = await SceneLoader.ImportMeshAsync("", "./", "building.glb", scene);
    const parts = res.meshes.filter(m => (m as Mesh).getTotalVertices?.() > 0) as Mesh[];
    const src = Mesh.MergeMeshes(parts, true, true, undefined, false, true)!; // 1 malha multi-material
    src.receiveShadows = true; csm.addShadowCaster(src);
    let count = 0;
    for (let x = -6; x <= 6; x++) for (let z = -6; z <= 6; z++) {
      if (x === 0 && z === 0) continue;
      const inst = src.createInstance("b" + count++);
      inst.position.set(x * 40, 0, z * 34); inst.rotation = new Vector3(0, ((x * 7 + z * 3) % 4) * Math.PI / 2, 0);
      const h = (((x * 13 + z * 5) % 7) + 7) % 7; inst.scaling.y = 0.7 + h / 6 * 1.1; csm.addShadowCaster(inst);
    }
    out.buildings = count;
    const boxes: PhysicsAggregate[] = [];
    for (let i = 0; i < 20; i++) {
      const b = MeshBuilder.CreateBox("box" + i, { size: 2 }, scene); b.position.set((i % 5) * 3 - 6, 20 + i * 2, -25);
      csm.addShadowCaster(b); boxes.push(new PhysicsAggregate(b, PhysicsShapeType.BOX, { mass: 1 }, scene));
    }
    const cc = new PhysicsCharacterController(new Vector3(0, 2, -40), { capsuleHeight: 1.8, capsuleRadius: 0.35 }, scene);
    out.characterController = !!cc;
    const pipe = new DefaultRenderingPipeline("post", true, scene, [cam]);
    pipe.bloomEnabled = true; pipe.fxaaEnabled = true; pipe.imageProcessing.toneMappingEnabled = true;
    await scene.whenReadyAsync();
    let frames = 0; const t0 = performance.now();
    await new Promise<void>(r => engine.runRenderLoop(() => { scene.render(); if (++frames === 120) r(); }));
    out.avgFrameMs = +((performance.now() - t0) / frames).toFixed(1);
    out.boxY = +boxes[19].body.transformNode.position.y.toFixed(2);
    out.drawCalls = (engine as any)._drawCalls?.current ?? "n/a";
    out.activeMeshes = scene.getActiveMeshes().length;
    out.stage = "done";
  } catch (e: any) { out.stage = "error"; out.error = String(e?.stack || e); }
})();
