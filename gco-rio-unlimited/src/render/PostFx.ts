import "@babylonjs/core/PostProcesses/RenderPipeline/postProcessRenderPipelineManagerSceneComponent";
import "@babylonjs/core/Rendering/geometryBufferRendererSceneComponent";
import "@babylonjs/core/Rendering/prePassRendererSceneComponent";
import "@babylonjs/core/Rendering/depthRendererSceneComponent";
import "@babylonjs/core/Culling/ray";
import { DefaultRenderingPipeline } from "@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/defaultRenderingPipeline";
import { SSAO2RenderingPipeline } from "@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/ssao2RenderingPipeline";
import { VolumetricLightScatteringPostProcess } from "@babylonjs/core/PostProcesses/volumetricLightScatteringPostProcess";
import { ImageProcessingConfiguration } from "@babylonjs/core/Materials/imageProcessingConfiguration";
import { ColorCurves } from "@babylonjs/core/Materials/colorCurves";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import type { Camera } from "@babylonjs/core/Cameras/camera";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Scene } from "@babylonjs/core/scene";
import { smoothstep } from "../core/math";
import type { QualityProfile } from "./quality";
import type { SunState } from "./sun";

const DEG = Math.PI / 180;

/**
 * Pós-processamento cinematográfico: tone mapping ACES, gradação de cor
 * tropical, bloom, antisserrilhado (MSAA no PC), oclusão de ambiente e raios
 * de sol no fim de tarde.
 */
export class PostFx {
  private pipeline: DefaultRenderingPipeline | null = null;
  private ssao: SSAO2RenderingPipeline | null = null;
  private godRays: VolumetricLightScatteringPostProcess | null = null;

  constructor(private readonly scene: Scene, private readonly camera: Camera) {}

  apply(profile: QualityProfile, sunDisc: Mesh | null, excluded: Mesh[] = []): void {
    this.dispose();
    const high = profile.level === "high" || profile.level === "ultra" || profile.level === "cinematic";
    const p = new DefaultRenderingPipeline("pos", true, this.scene, [this.camera]);
    p.samples = high ? 4 : 1;
    p.fxaaEnabled = !high || profile.level !== "high";
    p.bloomEnabled = profile.bloom;
    p.bloomThreshold = 0.85;
    p.bloomWeight = 0.28;
    p.bloomKernel = 64;
    p.bloomScale = 0.5;
    p.sharpenEnabled = profile.sharpen;
    if (profile.sharpen) p.sharpen.edgeAmount = 0.15;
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
    curves.globalSaturation = 14;
    curves.highlightsHue = 35;
    curves.highlightsDensity = 18;
    curves.highlightsSaturation = 10;
    curves.shadowsHue = 205;
    curves.shadowsDensity = 14;
    ip.colorCurvesEnabled = true;
    ip.colorCurves = curves;
    if (profile.level === "cinematic") {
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

    if (profile.ssao) {
      const ssao = new SSAO2RenderingPipeline("ao", this.scene, { ssaoRatio: 0.5, blurRatio: 0.5 }, [this.camera], true);
      ssao.radius = 1.4;
      ssao.totalStrength = 1.0;
      ssao.samples = profile.level === "high" ? 12 : 16;
      ssao.maxZ = 250;
      ssao.expensiveBlur = profile.level !== "high";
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
  }

  /** Raios de sol mais fortes com o sol baixo; somem à noite. */
  setSun(s: SunState): void {
    if (!this.godRays) return;
    const lowSun = smoothstep(40 * DEG, 4 * DEG, s.elevation) * smoothstep(-4 * DEG, 2 * DEG, s.elevation);
    this.godRays.exposure = 0.06 + lowSun * 0.28;
  }

  dispose(): void {
    this.godRays?.dispose(this.camera);
    this.godRays = null;
    this.ssao?.dispose();
    this.ssao = null;
    this.pipeline?.dispose();
    this.pipeline = null;
  }
}
