import "@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { CascadedShadowGenerator } from "@babylonjs/core/Lights/Shadows/cascadedShadowGenerator";
import { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import { ReflectionProbe } from "@babylonjs/core/Probes/reflectionProbe";
import { RenderTargetTexture } from "@babylonjs/core/Materials/Textures/renderTargetTexture";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import { Scene } from "@babylonjs/core/scene";
import type { Camera } from "@babylonjs/core/Cameras/camera";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { lerp, smoothstep } from "../core/math";
import { type SunState, sunForHour } from "./sun";
import type { QualityProfile } from "./quality";
import { Sky } from "./Sky";

const DEG = Math.PI / 180;

/** Sol, céu (físico ou analítico), luz ambiente, neblina, sombras e reflexo do céu. */
export class Environment {
  readonly sun: DirectionalLight;
  readonly hemi: HemisphericLight;
  sky!: Sky;
  private probe: ReflectionProbe | null = null;
  shadows: CascadedShadowGenerator | null = null;
  private readonly casters = new Set<AbstractMesh>();
  hour = 9;
  private state: SunState = sunForHour(9);

  constructor(private readonly scene: Scene, private readonly camera: Camera, profile: QualityProfile) {
    this.sun = new DirectionalLight("sol", new Vector3(-0.3, -1, 0.4), scene);
    this.sun.position = new Vector3(0, 200, 0);
    this.hemi = new HemisphericLight("ceu", new Vector3(0, 1, 0), scene);
    scene.clearColor = new Color4(0.6, 0.75, 0.9, 1);
    this.applyQuality(profile);
  }

  get physicalSky(): boolean {
    return this.sky.physical;
  }

  applyQuality(profile: QualityProfile): void {
    const wantPhysical = profile.level !== "low";
    if (!this.sky || this.sky.physical !== wantPhysical) {
      this.sky?.dispose();
      // nuvens são suaves: 512 px bastam e geram 4× mais rápido que 1024
      this.sky = new Sky(this.scene, this.sun, wantPhysical, 512);
    }
    this.camera.maxZ = Math.max(profile.viewDistance * 1.3, 1100);
    // com a atmosfera física, a névoa vem da perspectiva aérea
    this.scene.fogMode = this.sky.physical ? Scene.FOGMODE_NONE : Scene.FOGMODE_EXP2;
    this.scene.fogDensity = 1.15 / profile.viewDistance;

    this.shadows?.dispose();
    const csm = new CascadedShadowGenerator(profile.shadowMapSize, this.sun, undefined, this.camera);
    csm.numCascades = profile.shadowCascades;
    csm.shadowMaxZ = profile.shadowDistance;
    csm.lambda = 0.86;
    csm.cascadeBlendPercentage = 0.08;
    csm.stabilizeCascades = true;
    csm.depthClamp = true;
    csm.bias = 0.0012;
    csm.normalBias = 0.022;
    if (profile.level === "low" || profile.level === "medium") {
      csm.usePercentageCloserFiltering = true;
      csm.filteringQuality = profile.level === "low" ? ShadowGenerator.QUALITY_LOW : ShadowGenerator.QUALITY_MEDIUM;
    } else {
      // sombras de contato: nítidas junto ao objeto e suaves à distância (como o sol real)
      csm.useContactHardeningShadow = true;
      csm.contactHardeningLightSizeUVRatio = 0.025;
      csm.filteringQuality = profile.level === "high" ? ShadowGenerator.QUALITY_MEDIUM : ShadowGenerator.QUALITY_HIGH;
    }
    for (const m of this.casters) csm.addShadowCaster(m, false);
    this.shadows = csm;

    // reflexo do céu para os materiais PBR (renderizado de novo a cada mudança de horário)
    this.probe?.dispose();
    this.probe = new ReflectionProbe("reflexo-ceu", profile.envProbeSize, this.scene, true, profile.level !== "low");
    this.probe.renderList!.push(this.sky.skybox, this.sky.clouds);
    this.probe.refreshRate = RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
    this.probe.cubeTexture.onBeforeRenderObservable.add(() => this.sky.enableForProbe(true));
    this.probe.cubeTexture.onAfterRenderObservable.add(() => this.sky.enableForProbe(false));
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
    this.state = s;
    const dir = new Vector3(s.direction.x, s.direction.y, s.direction.z);
    const low = smoothstep(0, 25 * DEG, s.elevation);
    this.sun.direction.copyFrom(dir);
    this.sun.position.copyFrom(dir.scale(-300));
    const up = smoothstep(-2 * DEG, 6 * DEG, s.elevation);

    if (this.sky.physical) {
      // a atmosfera física colore a luz do sol (dourada ao entardecer) e o céu
      this.sun.diffuse = new Color3(1, 1, 1);
      this.sun.specular = new Color3(1, 1, 1);
      this.sun.intensity = 4.2 * up;
      // De dia a atmosfera dá a luz do céu, mas não há luz rebatida (prédios e
      // chão iluminados clareiam a sombra): sem ela as ruas entre prédios ficam
      // escuras demais. A luz hemisférica faz esse rebatimento, morno de baixo e
      // neutro de cima. À noite vira um luar azulado.
      this.hemi.intensity = lerp(0.22, 0.34, s.dayFactor);
      this.hemi.diffuse = Color3.Lerp(new Color3(0.42, 0.52, 0.78), new Color3(0.78, 0.8, 0.84), s.dayFactor);
      this.hemi.groundColor = Color3.Lerp(new Color3(0.08, 0.08, 0.1), new Color3(0.62, 0.55, 0.46), s.dayFactor);
      this.scene.environmentIntensity = lerp(0.06, 0.75, s.dayFactor);
    } else {
      this.sun.intensity = 3.2 * up;
      this.sun.diffuse = new Color3(1, lerp(0.6, 0.95, low), lerp(0.36, 0.88, low));
      this.sun.specular = this.sun.diffuse;
      this.hemi.intensity = lerp(0.06, 0.32, s.dayFactor);
      this.hemi.diffuse = new Color3(lerp(0.25, 0.62, s.dayFactor), lerp(0.3, 0.74, s.dayFactor), lerp(0.5, 0.95, s.dayFactor));
      this.hemi.groundColor = new Color3(0.32, 0.29, 0.24).scale(s.dayFactor * 0.8 + 0.1);
      this.scene.environmentIntensity = lerp(0.08, 0.85, s.dayFactor);
      const fog = new Color3(lerp(0.05, 0.74, s.dayFactor), lerp(0.07, 0.83, s.dayFactor), lerp(0.12, 0.92, s.dayFactor));
      this.scene.fogColor = Color3.Lerp(fog, new Color3(0.95, 0.66, 0.48), (1 - low) * s.dayFactor * 0.6);
    }
    this.scene.clearColor = this.sky.physical
      ? new Color4(0, 0, 0, 1)
      : new Color4(this.scene.fogColor.r, this.scene.fogColor.g, this.scene.fogColor.b, 1);
    this.sky.setSun(s);
    this.probe?.cubeTexture.resetRefreshCounter();
  }

  update(dt: number): void {
    this.sky.update(dt, this.camera, this.state);
  }

  get sunState(): SunState {
    return this.state;
  }

  dispose(): void {
    this.shadows?.dispose();
    this.probe?.dispose();
    this.sky.dispose();
  }
}
