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
  /** Cobertura de nuvens e chuva (0 a 1), vindas do clima. */
  private cloud = 0;
  private rain = 0;
  /** Clarão de relâmpago (decai sozinho). */
  private flash = 0;
  private baseHemi = 0.3;
  private probeDirty = false;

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
    // mapa grande: a serra do fundo e os bairros dos lados ficam a mais de 1 km
    this.camera.maxZ = Math.max(profile.viewDistance * 1.8, 1500);
    this.sky.fitFar(this.camera.maxZ);
    // Com a atmosfera física, a névoa vem da perspectiva aérea; a névoa da
    // cena fica ligada (densidade zero no tempo bom) para a chuva poder
    // fechar o horizonte sem recompilar todos os materiais.
    this.scene.fogMode = Scene.FOGMODE_EXP2;
    this.baseFog = this.sky.physical ? 0 : 1.15 / profile.viewDistance;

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
    this.probe.renderList!.push(this.sky.skybox, this.sky.overcast, this.sky.cityGlow, this.sky.clouds);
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

  removeShadowCaster(mesh: AbstractMesh): void {
    this.casters.delete(mesh);
    this.shadows?.removeShadowCaster(mesh, false);
  }

  private baseFog = 0;

  /**
   * Muda a hora. `refreshProbe` = renderizar de novo o reflexo do céu agora
   * (no relógio automático isso é feito de tempos em tempos, não a cada passo).
   */
  setHour(hour: number, refreshProbe = true): void {
    this.hour = ((hour % 24) + 24) % 24;
    this.state = sunForHour(this.hour);
    this.applyLight();
    if (refreshProbe) this.refreshProbe();
    else this.probeDirty = true;
  }

  /** Clima: nuvens escurecem e espalham a luz; chuva fecha o horizonte. */
  setWeather(cloud: number, rain: number): void {
    if (Math.abs(cloud - this.cloud) < 0.002 && Math.abs(rain - this.rain) < 0.002) return;
    this.cloud = cloud;
    this.rain = rain;
    this.sky.setCloudCover(cloud);
    this.applyLight();
    this.probeDirty = true;
  }

  /** Reflexo do céu desatualizado desde a última captura. */
  get needsProbeRefresh(): boolean {
    return this.probeDirty;
  }

  refreshProbe(): void {
    this.probeDirty = false;
    this.probe?.cubeTexture.resetRefreshCounter();
  }

  /** Relâmpago: clarão que some em ~0,4 s. */
  lightning(amount = 1): void {
    this.flash = Math.max(this.flash, amount);
  }

  private applyLight(): void {
    const s = this.state;
    const cloud = this.cloud;
    // luz direta do sol atravessa cada vez menos as nuvens
    const sunPass = 1 - 0.86 * smoothstep(0.1, 1, cloud);
    const dir = new Vector3(s.direction.x, s.direction.y, s.direction.z);
    const low = smoothstep(0, 25 * DEG, s.elevation);
    this.sun.direction.copyFrom(dir);
    this.sun.position.copyFrom(dir.scale(-300));
    const up = smoothstep(-2 * DEG, 6 * DEG, s.elevation);

    if (this.sky.physical) {
      // a atmosfera física colore a luz do sol (dourada ao entardecer) e o céu
      this.sun.diffuse = new Color3(1, 1, 1);
      this.sun.specular = new Color3(1, 1, 1);
      this.sun.intensity = 4.2 * up * sunPass;
      // De dia a atmosfera dá a luz do céu, mas não há luz rebatida (prédios e
      // chão iluminados clareiam a sombra): sem ela as ruas entre prédios ficam
      // escuras demais. A luz hemisférica faz esse rebatimento, morno de baixo e
      // neutro de cima. À noite vira um luar azulado.
      // céu encoberto: a luz vem de todo lado (mais luz difusa, cinza)
      // À noite: luar azulado de cima e, de baixo, a luz alaranjada que a
      // cidade rebate (ruas iluminadas, nuvens baixas); com céu fechado as
      // nuvens devolvem ainda mais luz da cidade.
      this.hemi.intensity = lerp(0.3, 0.34, s.dayFactor) + cloud * lerp(0.08, 0.26, s.dayFactor);
      const moonSky = Color3.Lerp(new Color3(0.4, 0.5, 0.8), new Color3(0.56, 0.5, 0.5), smoothstep(0.3, 1, cloud));
      this.hemi.diffuse = Color3.Lerp(moonSky, new Color3(0.78, 0.8, 0.84), s.dayFactor);
      this.hemi.groundColor = Color3.Lerp(new Color3(0.2, 0.15, 0.1), new Color3(0.62, 0.55, 0.46), s.dayFactor);
      this.scene.environmentIntensity = lerp(0.12, 0.75, s.dayFactor) * (1 - cloud * 0.25);
      const atm = this.sky.atmosphere;
      if (atm) {
        atm.diffuseSkyIrradianceDesaturationFactor = cloud * 0.85;
        atm.aerialPerspectiveSaturation = lerp(1.05, 0.45, cloud);
        atm.diffuseSkyIrradianceIntensity = lerp(1, 0.75, cloud);
      }
      // à noite a névoa ganha o tom da luz da cidade (bruma alaranjada ao longe)
      const grey = lerp(0.03, 0.6, s.dayFactor);
      const haze = (1 - smoothstep(0, 0.4, s.dayFactor)) * (1 + cloud * 0.6);
      this.scene.fogColor = new Color3(grey * 0.97 + 0.034 * haze, grey + 0.024 * haze, grey * 1.04 + 0.016 * haze);
    } else {
      this.sun.intensity = 3.2 * up * sunPass;
      this.sun.diffuse = new Color3(1, lerp(0.6, 0.95, low), lerp(0.36, 0.88, low));
      this.sun.specular = this.sun.diffuse;
      // à noite: luar azulado e luz alaranjada da cidade rebatida de baixo
      // (neste perfil não há luz por poste, então o ambiente compensa um pouco)
      this.hemi.intensity = lerp(0.24, 0.32, s.dayFactor) + cloud * lerp(0.06, 0.22, s.dayFactor);
      this.hemi.diffuse = new Color3(lerp(0.34, 0.62, s.dayFactor), lerp(0.42, 0.74, s.dayFactor), lerp(0.7, 0.95, s.dayFactor));
      this.hemi.groundColor = Color3.Lerp(new Color3(0.22, 0.16, 0.1), new Color3(0.32, 0.29, 0.24).scale(0.9), s.dayFactor);
      this.scene.environmentIntensity = lerp(0.08, 0.85, s.dayFactor);
      const fog = new Color3(lerp(0.05, 0.74, s.dayFactor), lerp(0.07, 0.83, s.dayFactor), lerp(0.12, 0.92, s.dayFactor));
      const clear = Color3.Lerp(fog, new Color3(0.95, 0.66, 0.48), (1 - low) * s.dayFactor * 0.6 * (1 - cloud));
      const grey = lerp(0.03, 0.62, s.dayFactor);
      this.scene.fogColor = Color3.Lerp(clear, new Color3(grey * 0.97, grey, grey * 1.04), smoothstep(0.2, 0.9, cloud));
      const haze = (1 - smoothstep(0, 0.4, s.dayFactor)) * (1 + cloud * 0.6);
      this.scene.fogColor.addInPlace(new Color3(0.03, 0.02, 0.008).scale(haze));
    }
    // chuva fecha o horizonte (cortina cinza a algumas centenas de metros)
    // À noite o ar da cidade tem bruma: as luzes de longe se apagam na névoa
    // alaranjada e o facho dos postes aparece (passe visual, v0.29.0).
    const nightHaze = (1 - smoothstep(0, 0.35, s.dayFactor)) * (this.sky.physical ? 0.0011 : 0.0004);
    this.scene.fogDensity = this.baseFog + nightHaze + this.rain * 0.0045 + smoothstep(0.5, 1, cloud) * 0.0006;
    // sombras somem com o céu encoberto
    if (this.shadows) this.shadows.darkness = smoothstep(0.2, 1, cloud) * 0.8;
    this.scene.clearColor = this.sky.physical
      ? new Color4(0, 0, 0, 1)
      : new Color4(this.scene.fogColor.r, this.scene.fogColor.g, this.scene.fogColor.b, 1);
    this.baseHemi = this.hemi.intensity;
    // clarão de raio em andamento continua valendo sobre a luz nova
    if (this.flash > 0) this.hemi.intensity = this.baseHemi + this.flash * this.flash * 2.2;
    this.sky.setSun(s);
  }

  update(dt: number): void {
    this.sky.update(dt, this.camera, this.state);
    if (this.flash > 0) {
      this.flash = Math.max(0, this.flash - dt * 2.6);
      // o clarão ilumina tudo por igual (luz do céu) e o próprio céu
      const f = this.flash * this.flash;
      this.hemi.intensity = this.baseHemi + f * 2.2;
      this.sky.setFlash(f);
    }
  }

  /** Luz ambiente atual (0 a 1+): usada para tingir a chuva. */
  get ambientLevel(): number {
    return this.hemi.intensity + this.sun.intensity * 0.1;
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
