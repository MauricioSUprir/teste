import type { QualityLevel } from "./quality";
import type { PostFxMode } from "../core/settings";

/**
 * Vigia da imagem: confere se a cena 3D está aparecendo de verdade.
 *
 * Num iPhone a interface do jogo funcionava (relógio, minimapa, botões), mas
 * a cena ficava vazia: a placa de vídeo do aparelho não desenhava algum dos
 * efeitos, e o jogo não percebia. Agora, nos primeiros segundos depois de
 * começar (e depois de cada mudança nos gráficos), o jogo lê alguns pixels da
 * imagem pronta. Se ela continuar vazia, tenta um plano B por vez (sem efeitos
 * de imagem, qualidade Baixa...). Se nada der certo, avisa e mostra o relatório.
 */

/** Uma configuração gráfica a tentar. */
export interface RenderSetup {
  quality: QualityLevel;
  postFx: PostFxMode;
}

const FX_RANK: Record<PostFxMode, number> = { completo: 2, simples: 1, desligado: 0 };
const FX_NAME: Record<PostFxMode, string> = { completo: "completos", simples: "simples", desligado: "desligados" };

/** Descrição simples, para o aviso e o relatório. */
export function describeSetup(s: RenderSetup): string {
  const names: Record<QualityLevel, string> = { low: "Baixo", medium: "Médio", high: "Alto", ultra: "Ultra", cinematic: "Cinematográfico" };
  return `qualidade ${names[s.quality]}, efeitos de imagem ${FX_NAME[s.postFx]}`;
}

/**
 * Plano B, do que tira menos para o que tira mais:
 * 1. a mesma qualidade com efeitos de imagem simples (sem brilho e nitidez);
 * 2. a mesma qualidade sem efeitos de imagem;
 * 3. qualidade Baixa com efeitos simples;
 * 4. qualidade Baixa sem efeitos.
 * Passos que não mudam nada, ou que ligariam mais efeitos do que antes, são pulados.
 */
export function fallbackPlan(from: RenderSetup): RenderSetup[] {
  const steps: RenderSetup[] = [
    { quality: from.quality, postFx: "simples" },
    { quality: from.quality, postFx: "desligado" },
    { quality: "low", postFx: "simples" },
    { quality: "low", postFx: "desligado" },
  ];
  const out: RenderSetup[] = [];
  for (const s of steps) {
    const same = (a: RenderSetup) => a.quality === s.quality && a.postFx === s.postFx;
    if (same(from) || out.some(same)) continue;
    if (FX_RANK[s.postFx] > FX_RANK[from.postFx]) continue;
    out.push(s);
  }
  return out;
}

/**
 * Uma linha de pixels (RGBA) está vazia? Vazia = transparente (nada foi
 * desenhado no quadro) ou preto absoluto em todos os pixels. Uma cena de
 * verdade sempre tem algum pixel com cor, até de noite (céu, luzes, vinheta).
 */
export function pixelsLookBlank(px: Uint8Array): boolean {
  let transparent = true;
  let black = true;
  for (let i = 0; i + 3 < px.length; i += 4) {
    if (px[i + 3] !== 0) transparent = false;
    if (px[i] !== 0 || px[i + 1] !== 0 || px[i + 2] !== 0) black = false;
    if (!transparent && !black) return false;
  }
  return px.length >= 4;
}

type GL = WebGLRenderingContext | WebGL2RenderingContext;

/**
 * Lê a linha do meio e a coluna do meio da imagem que acabou de ser desenhada
 * (chamar logo depois de desenhar, antes de o navegador mostrar o quadro).
 * Se a leitura falhar, responde "não vazia" (na dúvida, não mexe em nada).
 */
export function frameLooksBlank(gl: GL, boundFramebuffer: WebGLFramebuffer | null): boolean {
  const w = gl.drawingBufferWidth;
  const h = gl.drawingBufferHeight;
  if (w < 4 || h < 4) return false;
  const gl2 = typeof WebGL2RenderingContext !== "undefined" && gl instanceof WebGL2RenderingContext ? gl : null;
  // um buffer de leitura ligado faria a leitura ir para ele (e falhar aqui)
  if (gl2 && gl2.getParameter(gl2.PIXEL_PACK_BUFFER_BINDING)) return false;
  if (boundFramebuffer) gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  // começa com um valor que não é "vazio": se a leitura falhar, nada muda
  const row = new Uint8Array(w * 4).fill(7);
  const col = new Uint8Array(h * 4).fill(7);
  try {
    gl.readPixels(0, Math.floor(h / 2), w, 1, gl.RGBA, gl.UNSIGNED_BYTE, row);
    gl.readPixels(Math.floor(w / 2), 0, 1, h, gl.RGBA, gl.UNSIGNED_BYTE, col);
  } finally {
    if (boundFramebuffer) gl.bindFramebuffer(gl.FRAMEBUFFER, boundFramebuffer);
  }
  return pixelsLookBlank(row) && pixelsLookBlank(col);
}

export interface WatchdogHooks {
  /** Aplica uma configuração do plano B. */
  apply(setup: RenderSetup, attempt: number): void;
  /** A imagem apareceu depois do plano B (`setup` é o que funcionou). */
  recovered(setup: RenderSetup): void;
  /** Nada funcionou. */
  gaveUp(tried: RenderSetup[]): void;
}

/** Segundos de espera depois de uma mudança (efeitos ainda compilando podem deixar alguns quadros vazios). */
export const WATCH_GRACE_S = 4;
/** Intervalo entre leituras. */
export const WATCH_SAMPLE_S = 0.5;
/** Leituras vazias seguidas para agir (3 s). */
export const WATCH_BLANK_TO_ACT = 6;
/** Leituras com imagem seguidas para dar o plano B como certo. */
export const WATCH_OK_TO_CONFIRM = 4;
/** Leituras com imagem seguidas para parar de vigiar antes do tempo. */
export const WATCH_OK_TO_STOP = 8;
/** Por quanto tempo vigia depois de começar ou mudar algo (depois para de ler pixels). */
export const WATCH_FOR_S = 25;

export class RenderWatchdog {
  private since = 0;
  private nextSample = 0;
  private blank = 0;
  private ok = 0;
  private plan: RenderSetup[] = [];
  private attempt = 0;
  private current: RenderSetup | null = null;
  private pendingConfirm = false;
  private finished = false;
  /** Leituras feitas (para os testes e o relatório). */
  samples = 0;
  blankSamples = 0;
  /** O que já foi tentado, em ordem. */
  readonly tried: RenderSetup[] = [];

  constructor(private readonly hooks: WatchdogHooks) {}

  /** Começa (ou recomeça) a vigiar a partir desta configuração. */
  start(setup: RenderSetup): void {
    this.current = setup;
    this.plan = fallbackPlan(setup);
    this.attempt = 0;
    this.pendingConfirm = false;
    this.finished = false;
    this.restartTimer();
  }

  /** A configuração mudou por fora (o jogador mexeu nas Configurações): vigia de novo a partir dela. */
  changed(setup: RenderSetup): void {
    if (this.current && setup.quality === this.current.quality && setup.postFx === this.current.postFx) return;
    this.start(setup);
  }

  /** Confere de novo (ex.: ao começar a jogar), sem perder o plano B já em andamento. */
  recheck(): void {
    if (!this.current || this.finished) return;
    this.restartTimer();
  }

  get watching(): boolean {
    return !this.finished && this.since < WATCH_FOR_S;
  }

  get gaveUp(): boolean {
    return this.finished;
  }

  /**
   * Chamar a cada quadro desenhado. `isBlank` só é chamado quando é hora de
   * ler (a leitura de pixels custa um pouco, então é rara e só no começo).
   */
  frame(dt: number, isBlank: () => boolean): void {
    if (!this.current || this.finished) return;
    this.since += dt;
    if (this.since < WATCH_GRACE_S) return;
    if (this.since > WATCH_FOR_S && this.blank === 0 && !this.pendingConfirm) return;
    this.nextSample -= dt;
    if (this.nextSample > 0) return;
    this.nextSample = WATCH_SAMPLE_S;
    this.samples++;
    if (isBlank()) {
      this.blankSamples++;
      this.blank++;
      this.ok = 0;
    } else {
      this.ok++;
      this.blank = 0;
    }
    if (this.pendingConfirm && this.ok >= WATCH_OK_TO_CONFIRM) {
      this.pendingConfirm = false;
      this.hooks.recovered(this.current);
    }
    // imagem firme: para de ler pixels (cada leitura espera a placa de vídeo terminar o quadro)
    if (!this.pendingConfirm && this.ok >= WATCH_OK_TO_STOP) this.since = WATCH_FOR_S + 1;
    if (this.blank < WATCH_BLANK_TO_ACT) return;
    const next = this.plan[this.attempt];
    if (!next) {
      this.finished = true;
      this.hooks.gaveUp([...this.tried]);
      return;
    }
    this.attempt++;
    this.current = next;
    this.tried.push(next);
    this.pendingConfirm = true;
    this.restartTimer();
    this.hooks.apply(next, this.attempt);
  }

  private restartTimer(): void {
    this.since = 0;
    this.nextSample = 0;
    this.blank = 0;
    this.ok = 0;
  }
}
