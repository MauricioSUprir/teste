import { GAME } from "../config/game";
import type { DeviceInfo } from "../platform/capabilities";

export interface ReportInput {
  device: DeviceInfo;
  renderer: string;
  quality: string;
  renderScale: number;
  canvas: { width: number; height: number };
  perf?: { avgFps: number; p95Ms: number; low1Fps: number; frames: number; label: string };
  load?: string;
  /** Linhas extras (efeitos, vigia da imagem, erros). */
  notes?: string[];
}

const fmt = (n: number, d = 1) => (Number.isFinite(n) ? n.toFixed(d) : "-");

/** Relatório em texto simples para o proprietário copiar e colar na conversa. */
export function buildReport(r: ReportInput): string {
  const d = r.device;
  const lines = [
    `${GAME.short}: ${GAME.title} v${GAME.version} — relatório do aparelho`,
    `Data: ${new Date().toLocaleString("pt-BR")}`,
    `Tipo: ${d.isMobile ? "celular/tablet" : "computador"}${d.isTouch ? " (tela de toque)" : ""}`,
    `Placa de vídeo: ${d.gpuRenderer || "não informada pelo navegador"} [${d.gpuClass}]`,
    `Renderizador em uso: ${r.renderer} | WebGPU disponível: ${d.webgpuAvailable ? "sim" : "não"}`,
    `Memória (aprox.): ${d.deviceMemoryGB ?? "?"} GB | Núcleos: ${d.cores ?? "?"}`,
    `Tela: ${d.screen.width}×${d.screen.height} @${fmt(d.screen.dpr, 2)}x | Resolução de render: ${r.canvas.width}×${r.canvas.height}`,
    `Perfil gráfico: ${r.quality} | Escala de render: ${Math.round(r.renderScale * 100)}%`,
  ];
  if (r.load) lines.push(`Carregamento: ${r.load}`);
  if (r.perf && r.perf.frames > 0) {
    lines.push(
      `Desempenho (${r.perf.label}): média ${fmt(r.perf.avgFps)} FPS | 1% piores ${fmt(r.perf.low1Fps)} FPS | p95 ${fmt(r.perf.p95Ms)} ms | ${r.perf.frames} quadros`,
    );
  }
  if (r.notes) lines.push(...r.notes);
  lines.push(`Navegador: ${d.userAgent}`);
  return lines.join("\n");
}
