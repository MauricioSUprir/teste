import "@babylonjs/core/PostProcesses/RenderPipeline/postProcessRenderPipelineManagerSceneComponent";
import "@babylonjs/core/Rendering/geometryBufferRendererSceneComponent";
import "@babylonjs/core/Rendering/prePassRendererSceneComponent";
import "@babylonjs/core/Rendering/depthRendererSceneComponent";
import "@babylonjs/core/Culling/ray";
import { DefaultRenderingPipeline } from "@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/defaultRenderingPipeline";
import { SSAO2RenderingPipeline } from "@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/ssao2RenderingPipeline";
import { SSRRenderingPipeline } from "@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/ssrRenderingPipeline";
import { Constants } from "@babylonjs/core/Engines/constants";
import { VolumetricLightScatteringPostProcess } from "@babylonjs/core/PostProcesses/volumetricLightScatteringPostProcess";
import { ImageProcessingConfiguration } from "@babylonjs/core/Materials/imageProcessingConfiguration";
import { ColorCurves } from "@babylonjs/core/Materials/colorCurves";
import { BASE_GRADE, type Grade } from "./grading";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { PostProcess } from "@babylonjs/core/PostProcesses/postProcess";
import { Effect } from "@babylonjs/core/Materials/effect";
import type { Camera } from "@babylonjs/core/Cameras/camera";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { lerp, smoothstep } from "../core/math";
import type { QualityProfile } from "./quality";
import type { SunState } from "./sun";
import { patchSsrFloorOnly } from "./ssrPatch";

const DEG = Math.PI / 180;
/** Exposição dentro das lojas (a luz de dentro é a mesma de dia e de noite). */
const INDOOR_EXPOSURE = 1.55;

/**
 * Pós-processamento cinematográfico: tone mapping ACES, gradação de cor
 * tropical, bloom, antisserrilhado (MSAA no PC), oclusão de ambiente e raios
 * de sol no fim de tarde.
 */
export class PostFx {
  private pipeline: DefaultRenderingPipeline | null = null;
  private outdoorExposure = 1;
  private indoor = 0;
  private cloud = 0;
  private grade: Grade = { ...BASE_GRADE };
  private ssao: SSAO2RenderingPipeline | null = null;
  private godRays: VolumetricLightScatteringPostProcess | null = null;
  /** Reflexos em tela: só ligados com o chão molhado (poças refletem prédios e luzes). */
  private ssr: SSRRenderingPipeline | null = null;
  /**
   * Só nos testes: simula um efeito que a placa de vídeo do aparelho não
   * consegue compilar (o último passo não desenha e a imagem fica vazia).
   * "completo": só com os efeitos completos; "sempre": com qualquer efeito.
   */
  testBreak: "completo" | "sempre" | null = null;
  private broken: PostProcess | null = null;

  constructor(private readonly scene: Scene, private readonly camera: Camera) {}

  /**
   * `simple`: só cor (tone mapping, gradação, vinheta) e antisserrilhado, sem
   * brilho, nitidez, oclusão, reflexos nem raios de sol. É o primeiro passo do
   * plano B quando a imagem não aparece no aparelho.
   */
  apply(profile: QualityProfile, sunDisc: Mesh | null, excluded: Mesh[] = [], simple = false): void {
    this.dispose();
    if (simple) profile = { ...profile, bloom: false, sharpen: false, ssao: false };
    const high = !simple && (profile.level === "high" || profile.level === "ultra" || profile.level === "cinematic");
    // reflexos em tela: shader GLSL ajustado (só o chão reflete); no WebGPU experimental ficam desligados
    if (high && !this.scene.getEngine().isWebGPU && patchSsrFloorOnly()) {
      // criado antes do resto: os reflexos entram antes do tone mapping
      const r = new SSRRenderingPipeline("reflexos", this.scene, [this.camera], true, Constants.TEXTURETYPE_UNSIGNED_BYTE);
      const top = profile.level !== "high";
      // "high": reflexo calculado em meia resolução (4x mais barato) e desfocado
      r.ssrDownsample = top ? 0 : 1;
      r.blurDownsample = 1;
      r.step = 1;
      r.maxSteps = top ? 200 : 120;
      r.maxDistance = 300;
      r.thickness = 0.6;
      r.selfCollisionNumSkip = 2;
      r.strength = 1;
      r.reflectionSpecularFalloffExponent = 1.2;
      // dielétricos têm F0 = 0,04 no buffer de geometria: o limite fica abaixo disso
      // (quem separa chão de parede é o ajuste em ssrPatch.ts)
      r.reflectivityThreshold = 0.03;
      r.roughnessFactor = 0.12;
      // desfoque pela rugosidade (asfalto molhado reflete borrado, poça reflete nítido)
      r.blurDispersionStrength = 0.025;
      r.enableSmoothReflections = true;
      r.useFresnel = true;
      r.attenuateScreenBorders = true;
      r.attenuateIntersectionDistance = true;
      r.attenuateBackfaceReflection = true;
      r.clipToFrustum = true;
      r.isEnabled = false;
      this.ssr = r;
    }
    const p = new DefaultRenderingPipeline("pos", true, this.scene, [this.camera]);
    p.samples = high ? 4 : 1;
    p.fxaaEnabled = !high || profile.level !== "high";
    p.bloomEnabled = profile.bloom;
    p.bloomThreshold = 0.85;
    p.bloomWeight = 0.28;
    p.bloomKernel = 64;
    p.bloomScale = 0.5;
    p.sharpenEnabled = profile.sharpen;
    if (profile.sharpen) p.sharpen.edgeAmount = profile.sharpenAmount ?? 0.15;
    p.imageProcessingEnabled = true;
    const ip = p.imageProcessing;
    ip.toneMappingEnabled = true;
    ip.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
    ip.exposure = 1.0;
    ip.contrast = 1.08;
    ip.vignetteEnabled = true;
    ip.vignetteWeight = 1.4;
    ip.vignetteColor.set(0.05, 0.06, 0.06, 0);
    // gradação de cor: um pouco mais de saturação, luzes quentes e sombras levemente frias
    const curves = new ColorCurves();
    curves.highlightsSaturation = 10;
    ip.colorCurvesEnabled = true;
    ip.colorCurves = curves;
    if (profile.level === "cinematic" && !simple) {
      p.depthOfFieldEnabled = true;
      p.depthOfField.focusDistance = 6000;
      p.depthOfField.fStop = 2.8;
      p.depthOfField.focalLength = 50;
      p.chromaticAberrationEnabled = true;
      p.chromaticAberration.aberrationAmount = 12;
      p.grainEnabled = true;
      p.grain.intensity = 6;
    }
    this.pipeline = p;
    this.applyCurves();

    if (profile.ssao) {
      const ssao = new SSAO2RenderingPipeline("ao", this.scene, { ssaoRatio: 0.5, blurRatio: 0.5 }, [this.camera], true);
      ssao.radius = 1.4;
      ssao.totalStrength = 1.0;
      ssao.samples = profile.level === "high" ? 12 : 16;
      ssao.maxZ = 250;
      ssao.expensiveBlur = profile.level !== "high";
      // vidro, alambrado, nuvens e chuva fora do G-buffer: senão o AO trata a
      // vidraça como parede (de dentro do terminal ela ficava preta) e escurece
      // o alambrado visto de longe
      const gb = this.scene.geometryBufferRenderer;
      if (gb) gb.renderTransparentMeshes = false;
      this.ssao = ssao;
    }

    if (high && sunDisc) {
      const g = new VolumetricLightScatteringPostProcess("raios-de-sol", 0.5, this.camera, sunDisc, 70, Texture.BILINEAR_SAMPLINGMODE, this.scene.getEngine(), false, this.scene);
      g.exposure = 0.22;
      g.decay = 0.965;
      g.weight = 0.5;
      g.density = 0.92;
      g.excludedMeshes = excluded;
      this.godRays = g;
    }
    if (this.testBreak === "sempre" || (this.testBreak === "completo" && !simple)) {
      Effect.ShadersStore["gcoQuebradoFragmentShader"] = "isto não compila";
      this.broken = new PostProcess("quebrado (teste)", "gcoQuebrado", null, null, 1, this.camera);
    }
  }

  /**
   * Dentro de uma loja (0 a 1, já suavizado): o olho se adapta à luz de
   * dentro, que é constante (de dia o interior não parece uma caverna e de
   * noite não estoura).
   */
  setIndoor(f: number): void {
    if (Math.abs(f - this.indoor) < 0.002) return;
    this.indoor = f;
    const ip = this.pipeline?.imageProcessing;
    if (ip) ip.exposure = lerp(this.outdoorExposure, INDOOR_EXPOSURE, f);
  }

  /** Raios de sol mais fortes com o sol baixo; somem à noite. */
  setSun(s: SunState, cloud = 0): void {
    // o olho se adapta ao escuro: à noite a exposição sobe (sem estourar as luzes,
    // que o ACES comprime)
    const ip = this.pipeline?.imageProcessing;
    this.outdoorExposure = lerp(1.32, 1, smoothstep(0, 0.45, s.dayFactor));
    if (ip) ip.exposure = lerp(this.outdoorExposure, INDOOR_EXPOSURE, this.indoor);
    this.cloud = cloud;
    this.applyCurves();
    if (!this.godRays) return;
    const lowSun = smoothstep(40 * DEG, 4 * DEG, s.elevation) * smoothstep(-4 * DEG, 2 * DEG, s.elevation);
    this.godRays.exposure = (0.06 + lowSun * 0.28) * (1 - smoothstep(0.2, 0.8, cloud));
  }

  /** Cor do bairro onde a câmera está (passe visual, v0.29.0). */
  setGrade(g: Grade): void {
    this.grade = g;
    this.applyCurves();
  }

  /**
   * Gradação de cor: um pouco mais de saturação, luzes quentes e sombras
   * levemente frias, puxadas pela cor do bairro. Céu encoberto: cores mais
   * frias e menos saturadas.
   */
  private applyCurves(): void {
    const curves = this.pipeline?.imageProcessing.colorCurves;
    if (!curves) return;
    const g = this.grade;
    const cloud = this.cloud;
    curves.globalSaturation = 14 + g.saturation - 26 * smoothstep(0.3, 1, cloud);
    curves.shadowsHue = g.shadowsHue;
    curves.shadowsDensity = g.shadowsDensity;
    curves.highlightsHue = g.highlightsHue;
    curves.highlightsDensity = g.highlightsDensity * (1 - cloud);
  }

  /** Chão molhado (0 a 1): liga os reflexos em tela a partir de um pouco de água. */
  setWet(wet: number): void {
    if (!this.ssr) return;
    const on = wet > 0.12;
    if (this.ssr.isEnabled !== on) this.ssr.isEnabled = on;
    if (on) this.ssr.strength = Math.min(1.2, wet * 1.4);
  }

  get reflectionsOn(): boolean {
    return this.ssr?.isEnabled ?? false;
  }

  dispose(): void {
    this.broken?.dispose(this.camera);
    this.broken = null;
    this.ssr?.dispose();
    this.ssr = null;
    this.godRays?.dispose(this.camera);
    this.godRays = null;
    this.ssao?.dispose();
    this.ssao = null;
    this.pipeline?.dispose();
    this.pipeline = null;
  }
}
