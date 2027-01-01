export type GpuClass = "dedicated" | "integrated" | "mobile" | "software" | "unknown";

export interface DeviceInfo {
  userAgent: string;
  isMobile: boolean;
  isTouch: boolean;
  webgpuAvailable: boolean;
  deviceMemoryGB: number | null;
  cores: number | null;
  screen: { width: number; height: number; dpr: number };
  gpuRenderer: string;
  gpuClass: GpuClass;
}

/** Classifica a GPU pelo texto que o navegador informa (função pura, testável). */
export function classifyGpu(renderer: string): GpuClass {
  const r = renderer.toLowerCase();
  if (!r) return "unknown";
  if (/swiftshader|llvmpipe|software|basic render|microsoft basic/.test(r)) return "software";
  if (/adreno|mali|powervr|apple gpu|immortalis|xclipse|videocore/.test(r)) return "mobile";
  if (/apple m\d/.test(r)) return "dedicated"; // Apple Silicon: integrado, mas forte
  if (/nvidia|geforce|rtx|gtx|quadro|radeon rx|radeon pro|amd radeon\(tm\) rx|arc a\d|intel\(r\) arc/.test(r))
    return "dedicated";
  if (/intel|uhd|iris|hd graphics|radeon\(tm\) graphics|radeon graphics|vega \d/.test(r)) return "integrated";
  return "unknown";
}

function readGpuRenderer(): string {
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2") ?? canvas.getContext("webgl");
    if (!gl) return "";
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const value = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return String(value ?? "");
  } catch {
    return "";
  }
}

export function detectDevice(): DeviceInfo {
  const nav = navigator as Navigator & { deviceMemory?: number; userAgentData?: { mobile?: boolean } };
  const ua = nav.userAgent;
  const isTouch = "ontouchstart" in window || nav.maxTouchPoints > 0;
  const isMobile =
    nav.userAgentData?.mobile ?? (/Android|iPhone|iPad|iPod|Mobile/i.test(ua) || (isTouch && /Macintosh/.test(ua)));
  const gpuRenderer = readGpuRenderer();
  return {
    userAgent: ua,
    isMobile,
    isTouch,
    webgpuAvailable: "gpu" in navigator,
    deviceMemoryGB: typeof nav.deviceMemory === "number" ? nav.deviceMemory : null,
    cores: nav.hardwareConcurrency || null,
    screen: { width: screen.width, height: screen.height, dpr: window.devicePixelRatio || 1 },
    gpuRenderer,
    gpuClass: classifyGpu(gpuRenderer),
  };
}
