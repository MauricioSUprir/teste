import "@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { CascadedShadowGenerator } from "@babylonjs/core/Lights/Shadows/cascadedShadowGenerator";
import { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import { ReflectionProbe } from "@babylonjs/core/Probes/reflectionProbe";
import { RenderTargetTexture } from "@babylonjs/core/Materials/Textures/renderTargetTexture";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import { Scene } from "@babylonjs/core/scene";
import type { Camera } from "@babylonjs/core/Cameras/camera";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { SkyMaterial } from "@babylonjs/materials/sky/skyMaterial";
import { lerp, smoothstep } from "../core/math";
import { type SunState, sunForHour } from "./sun";
import type { QualityProfile } from "./quality";

const DEG = Math.PI / 180;

/** Céu físico, sol, luz ambiente, neblina, sombras em cascata e reflexo do céu (IBL). */
export class Environment {
  readonly sun: DirectionalLight;
  readonly hemi: HemisphericLight;
  readonly skybox: Mesh;
  private readonly skyMat: SkyMaterial;
  private probe: ReflectionProbe | null = null;
  shadows: CascadedShadowGenerator | null = null;
  private readonly casters = new Set<AbstractMesh>();
  hour = 9;

  constructor(private readonly scene: Scene, private readonly camera: Camera, profile: QualityProfile) {
    this.sun = new DirectionalLight("sol", new Vector3(-0.3, -1, 0.4), scene);
    this.sun.position = new Vector3(0, 200, 0);
    this.hemi = new HemisphericLight("ceu", new Vector3(0, 1, 0), scene);

    this.skyMat = new SkyMaterial("mat-ceu", scene);
    this.skyMat.backFaceCulling = false;
    this.skyMat.useSunPosition = true;
    this.skyMat.turbidity = 6;
    this.skyMat.rayleigh = 1.6;
    this.skyMat.mieCoefficient = 0.004;
    this.skyMat.mieDirectionalG = 0.82;
    this.skyMat.luminance = 1;
    this.skybox = CreateBox("ceu", { size: 1000 }, scene);
    this.skybox.material = this.skyMat;
    this.skybox.infiniteDistance = true;
    this.skybox.isPickable = false;

    scene.fogMode = Scene.FOGMODE_EXP2;
    scene.clearColor = new Color4(0.6, 0.75, 0.9, 1);
    this.applyQuality(profile);
  }

  applyQuality(profile: QualityProfile): void {
    this.camera.maxZ = Math.max(profile.viewDistance * 1.3, 1000);
    this.scene.fogDensity = 1.15 / profile.viewDistance;

    // Sombras em cascata: recriadas quando muda o tamanho do mapa ou o número de cascatas.
    this.shadows?.dispose();
    const csm = new CascadedShadowGenerator(profile.shadowMapSize, this.sun, undefined, this.camera);
    csm.numCascades = profile.shadowCascades;
    csm.shadowMaxZ = profile.shadowDistance;
    csm.lambda = 0.88;
    csm.stabilizeCascades = true;
    csm.depthClamp = true;
    csm.bias = 0.0015;
    csm.normalBias = 0.025;
    csm.usePercentageCloserFiltering = true;
    csm.filteringQuality = profile.level === "low" ? ShadowGenerator.QUALITY_LOW : ShadowGenerator.QUALITY_MEDIUM;
    csm.darkness = 0.0;
    for (const m of this.casters) csm.addShadowCaster(m, false);
    this.shadows = csm;

    // Reflexo do céu para os materiais PBR (renderizado uma vez por mudança de horário).
    this.probe?.dispose();
    this.probe = new ReflectionProbe("reflexo-ceu", profile.envProbeSize, this.scene, true, false);
    this.probe.renderList!.push(this.skybox);
    this.probe.refreshRate = RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
    this.scene.environmentTexture = this.probe.cubeTexture;
    this.setHour(this.hour);
  }

  addShadowCaster(mesh: AbstractMesh): void {
    this.casters.add(mesh);
    this.shadows?.addShadowCaster(mesh, false);
  }

  setHour(hour: number): void {
    this.hour = ((hour % 24) + 24) % 24;
    const s = sunForHour(this.hour);
    const dir = new Vector3(s.direction.x, s.direction.y, s.direction.z);
    const low = smoothstep(0, 25 * DEG, s.elevation);
    this.sun.direction.copyFrom(dir);
    this.sun.position.copyFrom(dir.scale(-300));
    this.sun.intensity = 3.2 * smoothstep(-2 * DEG, 8 * DEG, s.elevation);
    this.sun.diffuse = new Color3(1, lerp(0.62, 0.95, low), lerp(0.38, 0.88, low));
    this.sun.specular = this.sun.diffuse;
    this.skyMat.sunPosition = dir.scale(-100);
    this.skyMat.luminance = lerp(0.25, 1, s.dayFactor);

    this.hemi.intensity = lerp(0.06, 0.32, s.dayFactor);
    this.hemi.diffuse = new Color3(lerp(0.25, 0.62, s.dayFactor), lerp(0.3, 0.74, s.dayFactor), lerp(0.5, 0.95, s.dayFactor));
    this.hemi.groundColor = new Color3(0.32, 0.29, 0.24).scale(s.dayFactor * 0.8 + 0.1);
    this.scene.environmentIntensity = lerp(0.08, 0.85, s.dayFactor);

    const fog = new Color3(lerp(0.05, 0.74, s.dayFactor), lerp(0.07, 0.83, s.dayFactor), lerp(0.12, 0.92, s.dayFactor));
    this.scene.fogColor = Color3.Lerp(fog, new Color3(0.95, 0.72, 0.55), (1 - low) * s.dayFactor * 0.5);
    this.scene.clearColor = new Color4(this.scene.fogColor.r, this.scene.fogColor.g, this.scene.fogColor.b, 1);
    this.probe?.cubeTexture.resetRefreshCounter();
  }

  get sunState(): SunState {
    return sunForHour(this.hour);
  }

  dispose(): void {
    this.shadows?.dispose();
    this.probe?.dispose();
    this.skybox.dispose();
  }
}
