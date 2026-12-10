import { assetUrl } from "../core/assets";

/** Segundos com o vídeo parado até pular a abertura. */
const STALL_SKIP_S = 8;

/**
 * Abertura em vídeo. O jogo carrega em segundo plano enquanto o jogador vê o
 * "toque para entrar" e o vídeo, então a espera quase some.
 *
 * Navegadores só tocam vídeo com som depois de um toque/clique; por isso a
 * abertura começa com um botão. Se o vídeo não puder tocar (formato, rede,
 * bloqueio), a abertura é pulada sem travar o jogo.
 */
export class Intro {
  private readonly el: HTMLDivElement;
  private readonly video: HTMLVideoElement;
  private readonly gate: HTMLButtonElement;
  private readonly skip: HTMLButtonElement;
  private readonly status: HTMLParagraphElement;
  private finish: (() => void) | null = null;
  private triedBlob = false;
  private readonly src: string;

  constructor(parent: HTMLElement, small: boolean, isTouch: boolean) {
    this.el = document.createElement("div");
    this.el.id = "intro";
    this.el.innerHTML = `
      <video playsinline preload="auto"></video>
      <button class="gate" type="button"><span class="play" aria-hidden="true"></span><span>${isTouch ? "Toque para entrar" : "Clique para entrar"}</span></button>
      <p class="intro-status">Carregando…</p>
      <button class="btn small skip hidden" type="button">Pular ›</button>`;
    parent.appendChild(this.el);
    this.video = this.el.querySelector("video")!;
    this.gate = this.el.querySelector(".gate")!;
    this.skip = this.el.querySelector(".skip")!;
    this.status = this.el.querySelector(".intro-status")!;

    // MP4 (H.264) toca em quase todos; WebM é o reserva para navegadores sem H.264
    const mp4 = this.video.canPlayType('video/mp4; codecs="avc1.4D401E, mp4a.40.2"');
    const ext = mp4 ? "mp4" : "webm";
    this.src = assetUrl(`intro/abertura-${small ? "480" : "720"}.${ext}`);
    this.video.src = this.src;
    this.video.addEventListener("error", () => void this.onVideoError());
    this.video.addEventListener("ended", () => this.close());
    this.skip.addEventListener("click", () => this.close());
  }

  /** Atualiza a linha de progresso do carregamento do jogo (embaixo do botão). */
  setProgress(fraction: number, text: string): void {
    this.status.textContent = `${text}… ${Math.round(fraction * 100)}%`;
  }

  /** Mostra o botão de entrada e toca a abertura. Resolve quando termina ou é pulada. */
  run(): Promise<void> {
    return new Promise((resolve) => {
      this.finish = resolve;
      this.gate.addEventListener("click", () => void this.play(), { once: true });
      window.addEventListener("keydown", this.onKey);
    });
  }

  private onKey = (e: KeyboardEvent): void => {
    if (this.el.classList.contains("playing") && (e.code === "Escape" || e.code === "Enter" || e.code === "Space")) this.close();
  };

  private async play(): Promise<void> {
    this.el.classList.add("playing");
    this.gate.classList.add("hidden");
    setTimeout(() => this.skip.classList.remove("hidden"), 600);
    this.watchStall();
    this.video.muted = false;
    try {
      await this.video.play();
    } catch {
      try {
        this.video.muted = true; // sem som é melhor que nada
        await this.video.play();
      } catch {
        this.close();
      }
    }
  }

  /**
   * Vídeo parado (internet lenta, com o jogo baixando ao mesmo tempo): sem
   * isso a tela fica preta com só o "Pular" no canto. Se o vídeo não anda por
   * STALL_SKIP_S segundos, a abertura é pulada e volta a tela de carregamento,
   * que mostra o progresso.
   */
  private watchStall(): void {
    let last = -1;
    // conta pelo relógio, não por batidas: com o jogo carregando junto, o
    // aparelho lento atrasa cada batida e "8 batidas" viravam 40 s ou mais
    let movedAt = performance.now();
    const id = window.setInterval(() => {
      if (!this.finish) return window.clearInterval(id);
      const t = this.video.currentTime;
      const now = performance.now();
      if (t > last + 0.05) {
        last = t;
        movedAt = now;
        return;
      }
      if (now - movedAt >= STALL_SKIP_S * 1000) {
        window.clearInterval(id);
        this.close();
      }
    }, 500);
  }

  /** Alguns ambientes recusam vídeo por endereço direto; tenta de novo pelo conteúdo baixado. */
  private async onVideoError(): Promise<void> {
    if (this.triedBlob) {
      if (this.el.classList.contains("playing")) this.close();
      return;
    }
    this.triedBlob = true;
    try {
      const blob = await (await fetch(this.src)).blob();
      this.video.src = URL.createObjectURL(blob);
      if (this.el.classList.contains("playing")) await this.video.play();
    } catch {
      if (this.el.classList.contains("playing")) this.close();
    }
  }

  private close(): void {
    if (!this.finish) return;
    const done = this.finish;
    this.finish = null;
    window.removeEventListener("keydown", this.onKey);
    this.el.classList.add("closing");
    this.video.pause();
    setTimeout(() => {
      this.el.remove();
      done();
    }, 450);
  }
}
