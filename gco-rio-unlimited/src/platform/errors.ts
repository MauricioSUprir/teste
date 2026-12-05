import { Logger } from "@babylonjs/core/Misc/logger";
import type { AbstractEngine } from "@babylonjs/core/Engines/abstractEngine";

/**
 * Registro dos erros do jogo depois de começar. Antes, um erro numa parte do
 * jogo (no celular de um jogador, por exemplo) só aparecia no console do
 * navegador, que o jogador não vê. Agora cada erro diferente fica guardado
 * (vai para o relatório de Meu aparelho) e a interface pode avisar na tela.
 */
export interface LoggedError {
  /** Onde aconteceu (ex.: "atualização do jogo", "motor gráfico"). */
  where: string;
  message: string;
  /** Quantas vezes o mesmo erro se repetiu. */
  count: number;
}

const MAX = 20;
const list: LoggedError[] = [];
const listeners = new Set<(e: LoggedError) => void>();
/** Erros que o próprio jogo já registrou e relançou (o aviso global não conta duas vezes). */
const rethrown = new WeakSet<object>();

export function describeError(err: unknown): string {
  if (err instanceof Error) {
    const at = err.stack?.split("\n").find((l) => /\.(js|ts)/.test(l) && !l.includes(err.message))?.trim();
    return `${err.name}: ${err.message}${at ? ` (${at.replace(/^at\s+/, "").slice(0, 160)})` : ""}`;
  }
  return String(err);
}

/**
 * Registra um erro. Repetições do mesmo erro só aumentam a contagem. Com
 * `rethrow`, o primeiro de cada tipo é relançado fora do laço do jogo: aparece
 * no console e nos testes automáticos, mas o jogo continua desenhando.
 */
export function logError(where: string, err: unknown, rethrow = false): void {
  const message = describeError(err).slice(0, 400);
  const same = list.find((e) => e.where === where && e.message === message);
  if (same) {
    same.count++;
    return;
  }
  const entry: LoggedError = { where, message, count: 1 };
  list.push(entry);
  if (list.length > MAX) list.shift();
  for (const l of listeners) {
    try {
      l(entry);
    } catch {
      /* quem escuta não derruba o registro */
    }
  }
  if (rethrow && err instanceof Error) {
    rethrown.add(err);
    setTimeout(() => {
      throw err;
    }, 0);
  } else {
    console.error(`[GCO] ${where}:`, err);
  }
}

export function errorLog(): readonly LoggedError[] {
  return list;
}

export function onError(cb: (e: LoggedError) => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/** Texto para o relatório (uma linha por erro). */
export function errorLines(): string[] {
  return list.map((e) => `${e.where}: ${e.message}${e.count > 1 ? ` (×${e.count})` : ""}`);
}

let installed = false;

/** Erros soltos da página e os erros do motor gráfico (ex.: efeito que não compila nesta placa de vídeo). */
export function installErrorLog(): void {
  if (installed) return;
  installed = true;
  window.addEventListener("error", (e) => {
    // arquivo que não carregou fica com a tela de partida (index.html)
    if (e.target && e.target !== window) return;
    if (e.error && typeof e.error === "object" && rethrown.has(e.error)) return;
    logError("página", e.error ?? e.message);
  });
  window.addEventListener("unhandledrejection", (e) => logError("tarefa", e.reason));
  const prev = Logger.OnNewCacheEntry;
  Logger.OnNewCacheEntry = (entry: string) => {
    prev?.(entry);
    if (!/color:\s*red/i.test(entry)) return;
    const text = entry
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<[^>]+>/g, "")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .trim()
      .replace(/^\[[^\]]*\]:\s*/, "");
    // o detalhe de um efeito que não compila (uniforms, código do shader...) vem
    // em várias linhas: fica uma linha só, registrada por watchEngineErrors
    if (EFFECT_DUMP.test(text) || text.split("\n").length > 3) return;
    logError("motor gráfico", text);
  };
}

const EFFECT_DUMP = /^(Unable to compile effect|Error compiling effect|Uniforms:|Attributes:|Defines:|Vertex code:|Fragment code:|Offending line|Error: )/;

/** Efeito (shader) que não compilou nesta placa de vídeo: uma linha com o nome e o erro. */
export function watchEngineErrors(engine: AbstractEngine): void {
  engine.onEffectErrorObservable.add(({ effect, errors }) => {
    const n = effect.name as unknown;
    const name =
      typeof n === "string"
        ? n
        : n && typeof n === "object"
          ? String((n as { fragment?: unknown; fragmentElement?: unknown }).fragment ?? (n as { fragmentElement?: unknown }).fragmentElement ?? JSON.stringify(n))
          : "?";
    const first = String(errors).split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 2).join(" / ");
    logError("motor gráfico", `efeito "${name}" não compilou: ${first.slice(0, 220)}`);
  });
}
