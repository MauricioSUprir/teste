import { Engine } from "@babylonjs/core/Engines/engine";
import type { AbstractEngine } from "@babylonjs/core/Engines/abstractEngine";
import type { RendererPref } from "../core/settings";
import { FIXED_STEP } from "../physics/Physics";

export interface EngineResult {
  engine: AbstractEngine;
  kind: "WebGPU" | "WebGL2" | "WebGL1";
}

/**
 * Cria o motor de renderização. Por enquanto o padrão ("auto") é WebGL2,
 * o único caminho testado no ambiente de desenvolvimento. WebGPU fica como
 * opção experimental até ser validado nos aparelhos do proprietário.
 */
export async function createEngine(canvas: HTMLCanvasElement, pref: RendererPref, testMode: boolean): Promise<EngineResult> {
  const common = {
    deterministicLockstep: true,
    lockstepMaxSteps: 4,
    timeStep: FIXED_STEP,
    adaptToDeviceRatio: false,
    powerPreference: "high-performance" as const,
    stencil: true,
    antialias: false,
  };
  if (pref === "webgpu") {
    try {
      const { WebGPUEngine } = await import("@babylonjs/core/Engines/webgpuEngine");
      if (await WebGPUEngine.IsSupportedAsync) {
        const engine = new WebGPUEngine(canvas, common);
        await engine.initAsync();
        return { engine, kind: "WebGPU" };
      }
    } catch (err) {
      console.warn("[GCO] WebGPU indisponível, usando WebGL2.", err);
    }
  }
  const engine = new Engine(canvas, false, { ...common, preserveDrawingBuffer: testMode }, false);
  return { engine, kind: engine.webGLVersion >= 2 ? "WebGL2" : "WebGL1" };
}
