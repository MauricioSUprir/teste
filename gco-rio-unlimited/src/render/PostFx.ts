import "@babylonjs/core/PostProcesses/RenderPipeline/postProcessRenderPipelineManagerSceneComponent";
import "@babylonjs/core/Rendering/geometryBufferRendererSceneComponent";
import "@babylonjs/core/Rendering/prePassRendererSceneComponent";
import { DefaultRenderingPipeline } from "@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/defaultRenderingPipeline";
import { SSAO2RenderingPipeline } from "@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/ssao2RenderingPipeline";
import { ImageProcessingConfiguration } from "@babylonjs/core/Materials/imageProcessingConfiguration";
import type { Camera } from "@babylonjs/core/Cameras/camera";
import type { Scene } from "@babylonjs/core/scene";
import type { QualityProfile } from "./quality";

/** Pós-processamento cinematográfico ajustado por perfil gráfico. */
export class PostFx {
  private pipeline: DefaultRenderingPipeline | null = null;
  private ssao: SSAO2RenderingPipeline | null = null;

  constructor(private readonly scene: Scene, private readonly camera: Camera) {}

  apply(profile: QualityProfile): void {
    this.dispose();
    const p = new DefaultRenderingPipeline("pos", true, this.scene, [this.camera]);
    p.samples = 1;
    p.fxaaEnabled = profile.fxaa;
    p.bloomEnabled = profile.bloom;
    p.bloomThreshold = 0.92;
    p.bloomWeight = 0.22;
    p.bloomKernel = 48;
    p.bloomScale = 0.5;
    p.sharpenEnabled = profile.sharpen;
    if (profile.sharpen) p.sharpen.edgeAmount = 0.18;
    p.imageProcessingEnabled = true;
    const ip = p.imageProcessing;
    ip.toneMappingEnabled = true;
    ip.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
    ip.exposure = 1.05;
    ip.contrast = 1.12;
    ip.vignetteEnabled = true;
    ip.vignetteWeight = 1.2;
    ip.vignetteColor.set(0.06, 0.08, 0.07, 0);
    this.pipeline = p;

    if (profile.ssao) {
      const ssao = new SSAO2RenderingPipeline("ao", this.scene, { ssaoRatio: 0.5, blurRatio: 0.5 }, [this.camera], true);
      ssao.radius = 1.6;
      ssao.totalStrength = 0.85;
      ssao.samples = profile.level === "high" ? 12 : 16;
      ssao.maxZ = 220;
      ssao.expensiveBlur = profile.level !== "high";
      this.ssao = ssao;
    }
  }

  dispose(): void {
    this.ssao?.dispose();
    this.ssao = null;
    this.pipeline?.dispose();
    this.pipeline = null;
  }
}
