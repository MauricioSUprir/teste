import { GAME } from "../config/game";
import type { Game } from "../core/Game";
import { sanitizeSettings, type Settings } from "../core/settings";
import { storage } from "../platform/storage";
import { reloadFresh } from "../platform/reload";
import { onError } from "../platform/errors";
import { TouchControls } from "./TouchControls";
import type { GameEvents } from "../core/events";
import { Intro } from "./Intro";
import { assetUrl } from "../core/assets";
import { formatClock } from "../world/sky-time";
import { formatTimer } from "../story/missions";
import { controlsHtml, startHint, type HelpDevice } from "./controlsHelp";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { GUIDE_COLOR, type MapGeometry, PLACE_ICON, mapGeometry } from "./mapData";
import { MapScreen, pin } from "./MapScreen";
import { sirenColor } from "../net/heat";
import { formatDistance } from "../world/guide";
import { FONT_TEXT } from "./fonts";
import { OnlineUi } from "./OnlineUi";

const WEATHER_NAMES: Record<string, string> = { limpo: "Céu limpo", nublado: "Nublado", chuva: "Chuva", tempestade: "Tempestade" };

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const LOGO = `<img class="logo-img" src="${assetUrl("marca/gco-logo.webp")}" alt="${GAME.short}: ${GAME.title}" draggable="false">`;

/** Interface em HTML sobre o canvas: carregamento, título, HUD, pausa e painéis. */

export class Ui {
  private game: Game | null = null;
  private touch: TouchControls | null = null;
  private toastTimer = 0;
  /** Há um aviso de interação na tela / uma fala que dá para passar. */
  private promptOn = false;
  private talkSkip = false;
  private errorShown = false;
  private hintTimer = 0;
  private fpsTimer = 0;
  private settingsReturn: "title" | "pause" = "title";
  private intro: Intro | null = null;
  private onlineUi: OnlineUi | null = null;
  private readonly $ = <T extends HTMLElement = HTMLElement>(sel: string) => this.root.querySelector<T>(sel)!;

  constructor(private readonly root: HTMLElement) {
    root.innerHTML = `
      <div id="loading" class="screen">
        ${LOGO}
        <div class="bar"><div class="bar-fill"></div></div>
        <p class="load-text">Iniciando…</p>
      </div>
      <div id="title" class="screen hidden">
        ${LOGO}
        <nav class="menu">
          <button class="btn primary" data-act="play">Jogar</button>
          <button class="btn hidden" data-act="new-game">Novo jogo</button>
          <button class="btn" data-act="online">Online</button>
          <button class="btn" data-act="settings">Configurações</button>
          <button class="btn" data-act="bench">Testar desempenho</button>
          <button class="btn" data-act="device">Meu aparelho</button>
        </nav>
        <p class="aviso hidden" role="status"></p>
        <p class="foot">${GAME.franchise} · v${GAME.version} · ${GAME.milestone}<br>Protótipo: gráficos, corpo do personagem e sons provisórios.</p>
      </div>
      <div id="hud" class="hidden">
        <div class="cinema" aria-hidden="true"><i></i><i></i></div>
        <div class="fps hidden"></div>
        <div class="toast hidden"></div>
        <div class="crosshair hidden"></div>
        <div class="prompt hidden"><kbd>E</kbd><span></span></div>
        <div class="painel hidden" role="dialog"><h3></h3><p class="saldo"></p><ol></ol><p class="dica"></p></div>
        <div class="status">
          <div class="clock"><b>09:00</b><span>Céu limpo</span></div>
          <div class="vitals hidden">
            <div class="money">R$ 0</div>
            <div class="bars"><i class="hp"><b></b></i><i class="ap"><b></b></i></div>
            <div class="gun"><span class="gun-name">Pistola</span> <span class="gun-ammo"></span></div>
            <div class="wanted" aria-label="Alerta da polícia">${'<i></i>'.repeat(5)}</div>
          </div>
        </div>
        <div class="mira hidden"><i></i><i></i><i></i><i></i></div>
        <div class="ferido"></div>
        <div class="down hidden"><h2></h2><p></p></div>
        <canvas class="minimap hidden" width="180" height="180" title="Abrir o mapa (M)"></canvas>
        <div class="guia-marca hidden" aria-hidden="true"><i class="seta"></i><i class="ic"></i><small></small><b></b></div>
        <div class="speedo hidden"><div class="spd"><b>0</b><span>km/h</span></div><div class="meta"><em class="gear">1</em><small class="car-name"></small></div><div class="rpm"><i></i></div><div class="carro-estado"><span class="gas" title="Gasolina"><em>Gasolina</em><i><b></b></i></span><span class="lataria" title="Lataria"><em>Lataria</em><i><b></b></i></span></div></div>
        <div class="hint hidden"></div>
        <div class="objetivo hidden"><small></small><span></span><b class="timer hidden"></b></div>
        <div class="legenda hidden"><b></b><span></span><kbd class="hidden">E</kbd></div>
        <div class="narracao hidden" role="status"><p><span class="dito"></span><span class="falta"></span></p></div>
        <div class="dialogo hidden" role="dialog">
          <ol class="escolhas hidden"></ol>
          <div class="conversa"><b class="quem"></b><p><span class="dito"></span><span class="falta"></span></p><kbd>E</kbd></div>
        </div>
        <div class="faixa hidden"><small></small><h2></h2><p></p></div>
        <div class="pular hidden"><span></span><button data-act="skip-prologue">Pular abertura</button></div>
        <div class="rotate-tip">Deite o celular para jogar melhor ↻</div>
      </div>
      <div id="novo" class="screen dim hidden" role="dialog">
        <div class="card">
          <h2>Começar do zero?</h2>
          <p>Isto apaga o jogo salvo neste aparelho:</p>
          <ul></ul>
          <p>As configurações continuam como estão.</p>
          <nav class="menu">
            <button class="btn" data-act="close-new">Voltar</button>
            <button class="btn primary" data-act="confirm-new">Apagar e começar</button>
          </nav>
        </div>
      </div>
      <div id="pause" class="screen dim hidden">
        <div class="card">
          <h2>Pausa</h2>
          <nav class="menu">
            <button class="btn primary" data-act="resume">Continuar</button>
            <button class="btn hidden" data-act="abort-mission">Desistir da missão</button>
            <button class="btn hidden" data-act="skip-prologue">Pular abertura</button>
            <button class="btn" data-act="online">Online</button>
            <button class="btn" data-act="settings">Configurações</button>
            <button class="btn" data-act="controls">Controles</button>
            <button class="btn" data-act="device">Meu aparelho</button>
          </nav>
        </div>
      </div>
      <div id="settings" class="screen dim hidden"><div class="card wide"><h2>Configurações</h2><div class="form"></div>
        <button class="btn primary" data-act="close-settings">Voltar</button></div></div>
      <div id="controls" class="screen dim hidden"><div class="card wide"><h2>Controles</h2>
        <div class="controls-grid"></div>
        <button class="btn primary" data-act="close-controls">Voltar</button></div></div>
      <div id="device" class="screen dim hidden"><div class="card wide"><h2>Meu aparelho</h2>
        <p class="note">Copie este relatório e cole na conversa com o Claude. Assim ele sabe como o jogo roda no seu aparelho.</p>
        <pre class="report"></pre>
        <div class="row"><button class="btn primary" data-act="copy">Copiar relatório</button><button class="btn" data-act="close-device">Fechar</button></div></div></div>
      <div id="bench" class="hidden"><p>Teste de desempenho em andamento… <b>0%</b></p><p class="note">Não mexa em nada por 25 segundos.</p></div>
      <div id="fatal" class="screen hidden"><div class="card"><h2>Não foi possível iniciar</h2><pre class="report"></pre>
        <button class="btn primary" data-act="retry">Tentar de novo</button></div></div>
      <div id="gpu-lost" class="screen dim hidden"><div class="card"><h2>O jogo parou de desenhar</h2>
        <p class="note">O aparelho desligou a placa de vídeo do jogo, em geral por falta de memória. Feche outros apps e abas, ou recarregue na qualidade Baixa, que usa menos memória. Se a imagem voltar sozinha, este aviso some.</p>
        <button class="btn primary" data-act="reload-low">Recarregar no Baixo</button></div></div>
      <div id="render-fail" class="screen dim hidden"><div class="card wide"><h2>A imagem 3D não aparece neste aparelho</h2>
        <p class="note">O jogo tentou gráficos mais simples e nenhum apareceu. Tire um print desta tela ou copie o relatório e mande na conversa com o Claude.</p>
        <pre class="report"></pre>
        <div class="row"><button class="btn primary" data-act="copy-fail">Copiar relatório</button><button class="btn" data-act="retry">Recarregar</button><button class="btn" data-act="close-fail">Fechar</button></div></div></div>
    `;
    root.addEventListener("click", (e) => {
      const act = (e.target as HTMLElement).closest<HTMLElement>("[data-act]")?.dataset.act;
      if (act) this.onAction(act);
      const opt = (e.target as HTMLElement).closest<HTMLElement>("[data-opt]")?.dataset.opt;
      if (opt !== undefined) this.game?.city.commerce.choose(Number(opt));
      const esc = (e.target as HTMLElement).closest<HTMLElement>("[data-escolha]")?.dataset.escolha;
      if (esc !== undefined) this.game?.story.choose(Number(esc));
    });
  }

  setLoading(fraction: number, text: string): void {
    this.$(".bar-fill").style.width = `${Math.round(fraction * 100)}%`;
    this.$(".load-text").textContent = text;
    this.intro?.setProgress(fraction, text);
  }

  /** Abertura em vídeo enquanto o jogo carrega por trás. */
  async runIntro(small: boolean, isTouch: boolean): Promise<void> {
    this.$("#loading").classList.add("hidden");
    this.intro = new Intro(this.root, small, isTouch);
    await this.intro.run();
    this.intro = null;
    // se o jogo ainda não terminou de carregar, volta a tela de carregamento
    if (!this.game) this.$("#loading").classList.remove("hidden");
  }

  /** Aviso de placa de vídeo desligada pelo aparelho (contexto WebGL perdido). */
  showGpuLost(on: boolean): void {
    this.$("#gpu-lost").classList.toggle("hidden", !on);
  }

  showFatal(err: unknown): void {
    this.show("fatal");
    const raw = String(err instanceof Error ? err.message : err);
    // erros comuns em palavras simples (o texto original fica embaixo, para diagnóstico)
    const plain = /webgl not supported|webgl2? (is )?not (supported|available)/i.test(raw)
      ? "Este navegador ou aparelho não liberou o WebGL, que o jogo usa para desenhar em 3D. Atualize o navegador (Chrome ou Safari) e tente de novo.\n\n"
      : /failed to fetch|networkerror|load failed|404/i.test(raw)
        ? "Um arquivo do jogo não chegou. Confira a internet e tente de novo.\n\n"
        : "";
    this.$("#fatal .report").textContent = `${plain}${raw}\n\n${navigator.userAgent}`;
  }

  attach(game: Game): void {
    this.game = game;
    if (game.device.isTouch || game.testMode && new URLSearchParams(location.search).get("touch") === "1") {
      this.touch = new TouchControls(this.root, game.input, () => game.pause());
      this.touch.setVisible(false);
      // no celular os avisos já começam com "Usar" (uma tecla apertada troca para "E")
      game.input.lastDevice = "touch";
      this.root.classList.add("touch-ui");
    }
    if (game.crashNotice) {
      const aviso = this.$("#title .aviso");
      aviso.textContent = game.crashNotice;
      aviso.classList.remove("hidden");
    }
    this.onlineUi = new OnlineUi(
      this.root,
      game,
      {
        back: (to) => {
          this.hideAll();
          this.show(to);
        },
        play: (from) => {
          if (this.touch) void enterFullscreenLandscape();
          if (from === "pause") game.resume();
          else game.play();
        },
      },
      !!this.touch,
    );
    game.bus.on("game:state", ({ state }) => this.onState(state));
    game.bus.on("game:ready", () => this.setPlayReady(true));
    this.setPlayReady(game.ready);
    game.bus.on("interaction:focus", ({ prompt }) => this.setPrompt(prompt));
    game.bus.on("ui:toast", ({ message }) => this.toast(message));
    game.bus.on("render:failed", ({ report }) => {
      this.$("#render-fail .report").textContent = report;
      this.$("#render-fail").classList.remove("hidden");
    });
    // o primeiro erro aparece na tela (um print já diz o que aconteceu); todos vão para o relatório
    onError((e) => {
      if (this.errorShown) return;
      this.errorShown = true;
      this.toast(`Aviso técnico (${e.where}): ${e.message.slice(0, 160)}`, 9000);
    });
    game.bus.on("ui:panel", (e) => this.setPanel(e));
    game.bus.on("vehicle:state", (v) => this.setVehicle(v));
    game.bus.on("player:status", (st) => this.setStatus(st));
    game.bus.on("wanted:changed", ({ level, seen }) => this.setWanted(level, seen));
    game.bus.on("time:changed", ({ hour, weather }) => this.setClock(hour, weather));
    game.bus.on("player:down", ({ reason, cost, place, kind }) => this.showDown(reason, cost, place, kind));
    game.bus.on("story:objective", (o) => this.setObjective(o));
    game.bus.on("story:line", (l) => this.setLine(l));
    game.bus.on("story:talk", (t) => this.setTalk(t));
    game.bus.on("story:reveal", (n) => this.setReveal(n));
    game.bus.on("story:cinema", (on) => this.root.classList.toggle("em-cena", on));
    game.bus.on("story:banner", (b) => this.showBanner(b));
    // relógio e clima aparecem desde o início; dinheiro, vida e arma quando os personagens chegam
    const showVitals = () => {
      this.$(".status .vitals").classList.remove("hidden");
      this.$(".minimap").classList.remove("hidden");
    };
    game.bus.on("characters:ready", showVitals);
    // com a abertura em vídeo os personagens podem terminar de carregar antes
    // desta ligação: aí o aviso já passou e é preciso mostrar agora
    if (game.characters) showVitals();
    window.setInterval(() => this.drawMinimap(game), 100);
    // guia: mapa grande e marcador do destino na tela (acompanha a câmera a cada quadro)
    this.mapScreen = new MapScreen(this.root, game);
    // testes: converter mundo ↔ tela do mapa grande
    if (game.testMode) (window as unknown as { __gcoMap: MapScreen }).__gcoMap = this.mapScreen;
    game.bus.on("ui:map", ({ open }) => (open ? this.mapScreen?.show() : this.mapScreen?.hide()));
    this.$(".minimap").addEventListener("click", () => game.openMap());
    game.scene.onAfterRenderObservable.add(() => this.updateGuideMark(game));
    game.bus.on("camera:mode", ({ mode }) => this.$(".crosshair").classList.toggle("hidden", mode !== "first"));
    game.bus.on("settings:changed", ({ settings }) => this.$(".fps").classList.toggle("hidden", !settings.showFps));
    this.$(".fps").classList.toggle("hidden", !game.settings.showFps);
    this.$(".crosshair").classList.toggle("hidden", game.settings.cameraMode !== "first");
    game.scene.getEngine().getRenderingCanvas()?.addEventListener("click", () => game.requestPointer());
    this.fpsTimer = window.setInterval(() => {
      if (!this.game) return;
      this.$(".fps").textContent = `${this.game.engine.getFps().toFixed(0)} FPS · ${this.game.rendererKind} · ${this.game.profile.label}`;
      if (this.game.state === "benchmark") this.$("#bench b").textContent = `${Math.round(this.game.benchmarkProgress * 100)}%`;
    }, 500);
    this.onState(game.state);
  }

  /** Enquanto os gráficos terminam de preparar, os botões que entram no jogo esperam. */
  private setPlayReady(ready: boolean): void {
    this.playReady = ready;
    for (const act of ["play", "new-game", "bench"]) {
      const b = this.$<HTMLButtonElement>(`#title [data-act="${act}"]`);
      b.disabled = !ready;
    }
    this.refreshTitle();
  }

  private playReady = false;

  /** Com jogo salvo: "Continuar" e "Novo jogo"; sem: só "Jogar" (que começa pela abertura). */
  private refreshTitle(): void {
    const save = this.game?.saveSummary();
    const has = !!save?.any;
    this.$("#title [data-act=\"play\"]").textContent = !this.playReady ? "Preparando gráficos…" : has ? "Continuar" : "Jogar";
    this.$("#title [data-act=\"new-game\"]").classList.toggle("hidden", !has);
  }

  /** Confirmação do novo jogo: diz exatamente o que será apagado. */
  private openNewGame(): void {
    const s = this.game!.saveSummary();
    const brl = (v: number) => `R$ ${Math.round(v).toLocaleString("pt-BR")}`;
    const items = [
      `Missões concluídas: ${s.missions} de ${s.totalMissions}${s.prologue ? " (e a abertura da história já vista)" : ""}`,
      ...(s.choices ? [`O que você escolheu nas conversas (${s.choices} ${s.choices === 1 ? "escolha" : "escolhas"})`] : []),
      `Dinheiro: ${brl(s.money)} (volta para ${brl(s.startMoney)})`,
      ...(s.bank ? [`Saldo no banco: ${brl(s.bank)}`] : []),
      ...(s.cars ? [`${s.cars === 1 ? "O carro guardado" : `Os ${s.cars} carros guardados`} na garagem`] : []),
      ...(s.outfit ? ["A roupa comprada na loja"] : []),
    ];
    const ul = this.$("#novo ul");
    ul.innerHTML = items.map(() => "<li></li>").join("");
    ul.querySelectorAll("li").forEach((li, i) => (li.textContent = items[i]!));
    this.hideAll();
    this.show("novo");
  }

  private onState(state: string): void {
    const game = this.game!;
    this.hideAll();
    if (state === "title") {
      this.refreshTitle();
      this.show("title");
    }
    // mapa grande aberto: o jogo está em pausa por baixo, mas a tela é a do mapa
    if (state === "paused" && game.mapOpen) return;
    if (state === "paused") {
      this.$("#pause [data-act=\"skip-prologue\"]").classList.toggle("hidden", !game.story?.inPrologue);
      this.show("pause");
      // desistir só aparece com uma missão em andamento
      const m = game.story?.active ?? null;
      const b = this.$("[data-act=\"abort-mission\"]");
      b.classList.toggle("hidden", !m);
      b.textContent = m ? `Desistir da missão (${m.title})` : "Desistir da missão";
    }
    if (state === "playing") {
      this.$("#hud").classList.remove("hidden");
      this.touch?.setVisible(true);
      if (!this.hintTimer) this.showHint(game);
    }
    if (state === "benchmark") this.$("#bench").classList.remove("hidden");
  }

  private onAction(act: string): void {
    // estes funcionam mesmo se o jogo não chegou a carregar
    if (act === "retry") return reloadFresh();
    if (act === "reload-low") {
      // a próxima vez abre no Baixo (o jogador pode trocar de novo nas configurações)
      storage.save("settings", { ...sanitizeSettings(storage.load("settings")), quality: "low" });
      return reloadFresh();
    }
    const game = this.game;
    if (!game) return;
    switch (act) {
      case "play":
        // no celular: tela cheia e deitado (some a barra do navegador, sobra espaço)
        if (this.touch) void enterFullscreenLandscape();
        game.play();
        break;
      case "resume":
        if (this.touch) void enterFullscreenLandscape();
        game.resume();
        break;
      case "new-game":
        this.openNewGame();
        break;
      case "online":
        this.hideAll();
        this.onlineUi?.open(game.state === "paused" ? "pause" : "title");
        break;
      case "close-new":
        this.hideAll();
        this.show("title");
        break;
      case "confirm-new":
        if (this.touch) void enterFullscreenLandscape();
        game.newGame();
        break;
      case "skip-prologue":
        game.story.skipPrologue();
        if (game.state === "paused") {
          if (this.touch) void enterFullscreenLandscape();
          game.resume();
        }
        break;
      case "abort-mission":
        game.story.abort();
        if (this.touch) void enterFullscreenLandscape();
        game.resume();
        break;
      case "settings":
        this.settingsReturn = game.state === "paused" ? "pause" : "title";
        this.renderSettings();
        this.hideAll();
        this.show("settings");
        break;
      case "close-settings":
        this.hideAll();
        this.show(this.settingsReturn);
        break;
      case "controls":
        this.hideAll();
        this.$("#controls .controls-grid").innerHTML = controlsHtml(this.helpDevice(game));
        this.show("controls");
        break;
      case "close-controls":
        this.hideAll();
        this.show("pause");
        break;
      case "device":
        this.openDevice(game.deviceReport());
        break;
      case "close-device":
        this.hideAll();
        this.show(game.state === "paused" ? "pause" : "title");
        break;
      case "copy":
        void this.copyReport("#device", "copy");
        break;
      case "copy-fail":
        void this.copyReport("#render-fail", "copy-fail");
        break;
      case "close-fail":
        this.$("#render-fail").classList.add("hidden");
        break;
      case "bench":
        this.startBenchmark();
        break;
    }
  }

  startBenchmark(): void {
    this.game?.runBenchmark((report) => this.openDevice(report));
  }

  private openDevice(report: string): void {
    this.hideAll();
    this.show("device");
    this.$("#device .report").textContent = report;
  }

  private async copyReport(screen: string, act: string): Promise<void> {
    const text = this.$(`${screen} .report`).textContent ?? "";
    const btn = this.$<HTMLButtonElement>(`[data-act="${act}"]`);
    try {
      await navigator.clipboard.writeText(text);
      btn.textContent = "Copiado!";
    } catch {
      const range = document.createRange();
      range.selectNodeContents(this.$(`${screen} .report`));
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
      btn.textContent = "Texto selecionado: copie com Ctrl+C ou segure o dedo";
    }
    setTimeout(() => (btn.textContent = "Copiar relatório"), 2500);
  }

  private renderSettings(): void {
    const g = this.game!;
    const s = g.settings;
    const q: Array<[Settings["quality"], string]> = [
      ["auto", "Automático"], ["low", "Baixo"], ["medium", "Médio"], ["high", "Alto"], ["ultra", "Ultra"], ["cinematic", "Cinematográfico"],
    ];
    const r: Array<[Settings["renderer"], string]> = [["auto", "Automático (WebGL2)"], ["webgl2", "WebGL2"], ["webgpu", "WebGPU (experimental)"]];
    const opt = <T extends string>(list: Array<[T, string]>, cur: T) =>
      list.map(([v, l]) => `<option value="${v}"${v === cur ? " selected" : ""}>${esc(l)}</option>`).join("");
    const form = this.$("#settings .form");
    form.innerHTML = `
      <label>Qualidade gráfica <select data-k="quality">${opt(q, s.quality)}</select></label>
      ${g.device.isMobile ? `<p class="note">No celular, Ultra e Cinematográfico usam as sombras e o reflexo do Alto: com mais que isso o celular fica sem memória e fecha a página. Se a página fechar sozinha, ela volta numa qualidade mais leve.</p>` : ""}
      <label>Efeitos de imagem <select data-k="postFx">${opt([["completo", "Completos (brilho, nitidez, cor)"], ["simples", "Simples (só cor)"], ["desligado", "Desligados"]] as Array<[Settings["postFx"], string]>, s.postFx)}</select></label>
      <label>Escala de resolução <span class="val">${Math.round(s.renderScale * 100)}%</span>
        <input type="range" min="50" max="100" step="5" value="${s.renderScale * 100}" data-k="renderScale"></label>
      <label class="check"><input type="checkbox" data-k="dynamicResolution"${s.dynamicResolution ? " checked" : ""}> Resolução dinâmica (mantém o jogo fluido)</label>
      <label>Renderizador <select data-k="renderer">${opt(r, s.renderer)}</select></label>
      <p class="note renderer-note hidden">Para trocar o renderizador o jogo precisa recarregar. <button class="btn small" data-act-reload>Recarregar agora</button></p>
      <label>Câmera <select data-k="cameraMode">${opt([["third", "Terceira pessoa"], ["first", "Primeira pessoa"]] as Array<["third" | "first", string]>, s.cameraMode)}</select></label>
      <label>Sensibilidade do olhar <span class="val">${s.mouseSensitivity.toFixed(1)}</span>
        <input type="range" min="0.2" max="3" step="0.1" value="${s.mouseSensitivity}" data-k="mouseSensitivity"></label>
      <label class="check"><input type="checkbox" data-k="invertY"${s.invertY ? " checked" : ""}> Inverter eixo vertical</label>
      <label class="check"><input type="checkbox" data-k="vibration"${s.vibration ? " checked" : ""}> Vibração (celular e controle) ao bater e ao ser atingido</label>
      <label>Volume <span class="val">${Math.round(s.volume * 100)}%</span>
        <input type="range" min="0" max="100" step="5" value="${s.volume * 100}" data-k="volume"></label>
      <label class="check"><input type="checkbox" data-k="showFps"${s.showFps ? " checked" : ""}> Mostrar FPS</label>
      <label class="check"><input type="checkbox" data-k="showIntro"${s.showIntro ? " checked" : ""}> Mostrar a abertura em vídeo ao iniciar</label>
      <label>Duração do dia <select data-k="dayMinutes">${opt([["24", "24 minutos"], ["48", "48 minutos"], ["96", "96 minutos"], ["0", "Hora parada"]] as Array<[string, string]>, String(s.dayMinutes))}</select></label>
      <label>Clima <select data-k="weather">${opt([["auto", "Muda sozinho"], ["limpo", "Céu limpo"], ["nublado", "Nublado"], ["chuva", "Chuva"], ["tempestade", "Tempestade"]] as Array<[string, string]>, s.weather)}</select></label>
      <label>Hora do dia <span class="val">${fmtHour(g.env.hour)}</span>
        <input type="range" min="0" max="23.75" step="0.25" value="${g.env.hour}" data-k="hour"></label>`;
    form.oninput = form.onchange = (e) => {
      const el = e.target as HTMLInputElement | HTMLSelectElement;
      const k = el.dataset.k;
      if (!k) return;
      const val = el.closest("label")?.querySelector(".val");
      if (k === "hour") {
        g.setHour(Number(el.value));
        if (val) val.textContent = fmtHour(Number(el.value));
        return;
      }
      if (e.type === "input" && el instanceof HTMLInputElement && el.type === "range") {
        if (val) val.textContent = k === "mouseSensitivity" ? Number(el.value).toFixed(1) : `${el.value}%`;
        if (k !== "volume" && k !== "mouseSensitivity") return; // escala aplica ao soltar
      }
      let v: unknown = el instanceof HTMLInputElement && el.type === "checkbox" ? el.checked : el.value;
      if (k === "renderScale" || k === "volume") v = Number(el.value) / 100;
      if (k === "mouseSensitivity") v = Number(el.value);
      if (k === "dayMinutes") v = Number(el.value);
      if (k === "cameraMode") {
        g.setCameraMode(v as "third" | "first");
        return;
      }
      g.updateSettings({ [k]: v } as Partial<Settings>);
      if (k === "renderer") form.querySelector(".renderer-note")?.classList.remove("hidden");
    };
    form.querySelector("[data-act-reload]")?.addEventListener("click", () => location.reload());
  }


  private lastHealth = 100;
  /** Ruas, becos, litoral e nomes (montado uma vez; minimapa e mapa grande). */
  private geo: MapGeometry | null = null;
  /** Escala do minimapa (px por metro): abre quando o carro corre. */
  private mapScale = 1.25;
  /** Mapa grande (M, Select ou toque no minimapa). */
  private mapScreen: MapScreen | null = null;

  /** Vida, colete, dinheiro, arma e munição. */
  private setStatus(st: GameEvents["player:status"]): void {
    const el = this.$(".status");
    el.querySelector(".money")!.textContent = `R$ ${st.money.toLocaleString("pt-BR")}`;
    (el.querySelector(".hp b") as HTMLElement).style.width = `${Math.max(0, st.health)}%`;
    (el.querySelector(".ap b") as HTMLElement).style.width = `${Math.max(0, st.armor)}%`;
    (el.querySelector(".ap") as HTMLElement).style.display = st.armor > 0 ? "" : "none";
    el.querySelector(".gun-name")!.textContent = st.weapon;
    el.querySelector(".gun-ammo")!.textContent = st.weapon === "Pistola" ? `${st.ammo} / ${st.reserve}` : "";
    this.$(".mira").classList.toggle("hidden", !st.aiming);
    if (st.health < this.lastHealth) {
      const f = this.$(".ferido");
      f.classList.remove("on");
      void f.offsetWidth;
      f.classList.add("on");
    }
    this.lastHealth = st.health;
  }

  /** Relógio do jogo e clima, no topo do painel. */
  private setClock(hour: number, weather?: string): void {
    const el = this.$(".status .clock");
    el.querySelector("b")!.textContent = formatClock(hour);
    if (weather) el.querySelector("span")!.textContent = WEATHER_NAMES[weather] ?? weather;
  }

  /** Alerta da polícia: luzes acesas pelo nível; piscam quando a polícia está vendo. */
  private setWanted(level: number, seen: boolean): void {
    const w = this.$(".wanted");
    w.querySelectorAll("i").forEach((i, k) => i.classList.toggle("on", k < level));
    w.classList.toggle("seen", seen && level > 0);
    w.classList.toggle("active", level > 0);
  }

  private showDown(reason: "hospital" | "preso", cost: number, place?: string, kind?: string): void {
    const d = this.$(".down");
    d.querySelector("h2")!.textContent = reason === "hospital" ? "HOSPITALIZADO" : "PRESO";
    const where = place ? `${place} · ` : "";
    d.querySelector("p")!.textContent =
      kind === "presidio"
        ? `${where}Advogado: R$ ${cost} · toda a munição apreendida`
        : reason === "hospital"
          ? `${where}Conta do hospital: R$ ${cost}`
          : `${where}Fiança: R$ ${cost} · munição de reserva apreendida`;
    d.classList.remove("hidden");
    d.classList.toggle("preso", reason === "preso");
    window.setTimeout(() => d.classList.add("hidden"), 3300);
  }

  /**
   * Marcador do destino na tela: ícone, nome e quanto falta pelo caminho.
   * Fora da vista (ou atrás da câmera), fica preso na borda com uma seta
   * apontando para onde virar.
   */
  private updateGuideMark(game: Game): void {
    const el = this.$(".guia-marca");
    const v = game.guideView;
    if (!v || game.state !== "playing" || game.story.inScene || v.remaining < 8) {
      el.classList.add("hidden");
      return;
    }
    const cam = game.scene.activeCamera ?? game.rig.camera;
    const canvas = game.engine.getRenderingCanvas();
    const W = canvas?.clientWidth ?? window.innerWidth;
    const H = canvas?.clientHeight ?? window.innerHeight;
    // posição no espaço da câmera (z > 0: à frente)
    const view = Vector3.TransformCoordinates(new Vector3(v.dest.x, v.dest.y + 2.4, v.dest.z), cam.getViewMatrix());
    const proj = cam.getProjectionMatrix();
    const m = proj.m;
    const front = view.z > 0.5;
    const nx = front ? (view.x * m[0]!) / view.z : 0;
    const ny = front ? (view.y * m[5]!) / view.z : 0;
    let x = ((nx + 1) / 2) * W;
    let y = ((1 - ny) / 2) * H;
    // margem: o nome (até 120 px de largura) não sai da tela
    const mx = 66;
    const my = 56;
    const inside = front && x > mx && x < W - mx && y > my && y < H - my;
    let angle = 0;
    if (!inside) {
      // direção a partir do centro; atrás da câmera, vai para a borda de baixo
      let dx = front ? x - W / 2 : view.x;
      let dy = front ? y - H / 2 : Math.abs(view.z) + Math.abs(view.x) * 0.2;
      if (Math.hypot(dx, dy) < 1e-3) dy = 1;
      const k = Math.min((W / 2 - mx) / Math.max(1e-3, Math.abs(dx)), (H / 2 - my) / Math.max(1e-3, Math.abs(dy)));
      dx *= k;
      dy *= k;
      x = W / 2 + dx;
      y = H / 2 + dy;
      angle = Math.atan2(dy, dx);
    }
    el.classList.remove("hidden");
    el.classList.toggle("borda", !inside);
    el.dataset.kind = v.dest.kind;
    el.style.setProperty("--cor", GUIDE_COLOR[v.dest.kind]);
    el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    (el.querySelector(".seta") as HTMLElement).style.transform = `rotate(${angle.toFixed(3)}rad) translateX(20px)`;
    const dist = formatDistance(v.remaining);
    const b = el.querySelector("b")!;
    if (b.textContent !== dist) b.textContent = dist;
    const small = el.querySelector("small")!;
    if (small.textContent !== v.dest.label) small.textContent = v.dest.label;
  }

  /** Minimapa: ruas em volta, gira com a câmera; viaturas piscando e trânsito. */
  private drawMinimap(game: Game): void {
    const c = this.$(".minimap") as HTMLCanvasElement;
    if (c.classList.contains("hidden") || game.state !== "playing" || !game.graph) return;
    const g = c.getContext("2d")!;
    const W = c.width;
    const R = W / 2;
    const geo = (this.geo ??= mapGeometry(game));
    const car = game.vehicles.driven;
    // correndo, o mapa abre (vê a curva e o cruzamento antes de chegar)
    const fast = car ? Math.min(1, Math.max(0, (Math.abs(car.speed) - 8) / 22)) : 0;
    this.mapScale += (1.25 - 0.7 * fast - this.mapScale) * 0.04;
    const scale = this.mapScale;
    const me = car ? car.position : game.player.feet;
    const yaw = game.rig.yaw;
    g.clearRect(0, 0, W, W);
    g.save();
    g.beginPath();
    g.arc(R, R, R - 2, 0, Math.PI * 2);
    g.clip();
    g.fillStyle = "rgba(16,21,18,0.78)";
    g.fillRect(0, 0, W, W);
    // mar
    g.translate(R, R);
    g.rotate(-yaw);
    const tx = (x: number) => (x - me.x) * scale;
    const tz = (z: number) => -(z - me.z) * scale;
    // areia da praia e mar (contorno do litoral)
    g.fillStyle = "rgba(232,213,174,0.18)";
    g.fillRect(tx(geo.beach.x0), tz(geo.beach.z0), (geo.beach.x1 - geo.beach.x0) * scale, (geo.beach.z0 - geo.beach.z1) * scale);
    g.fillStyle = "rgba(0,184,200,0.35)";
    g.beginPath();
    geo.sea.forEach(([x, z], i) => (i ? g.lineTo(tx(x), tz(z)) : g.moveTo(tx(x), tz(z))));
    g.closePath();
    g.fill();
    for (const lake of geo.lakes) {
      g.beginPath();
      lake.forEach(([x, z], i) => (i ? g.lineTo(tx(x), tz(z)) : g.moveTo(tx(x), tz(z))));
      g.closePath();
      g.fill();
    }
    g.strokeStyle = "rgba(232,213,174,0.85)";
    g.lineCap = "round";
    g.lineJoin = "round";
    const view = R / scale + 20;
    for (const w of [9, 6, 5]) {
      g.lineWidth = w;
      g.beginPath();
      for (const r of geo.roads) {
        if (r.w !== w) continue;
        const [x0, z0, x1, z1] = r.box;
        if (x1 < me.x - view || x0 > me.x + view || z1 < me.z - view || z0 > me.z + view) continue;
        r.pts.forEach(([x, z], i) => (i ? g.lineTo(tx(x), tz(z)) : g.moveTo(tx(x), tz(z))));
      }
      g.stroke();
    }
    // comunidades: ruas, ladeiras e becos (traço mais fino)
    for (const p of geo.paths) {
      g.lineWidth = p.w;
      g.beginPath();
      p.pts.forEach(([x, z], i) => (i ? g.lineTo(tx(x), tz(z)) : g.moveTo(tx(x), tz(z))));
      g.stroke();
    }
    // guia: rota pelas ruas até o destino (contorno escuro e a cor do destino)
    const route = game.guideView;
    if (route && route.pts.length > 1) {
      for (const [lw, st] of [
        [6, "rgba(16,21,18,0.85)"],
        [3.5, GUIDE_COLOR[route.dest.kind]],
      ] as const) {
        g.lineWidth = lw;
        g.strokeStyle = st;
        g.beginPath();
        route.pts.forEach((p, i) => (i ? g.lineTo(tx(p.x), tz(p.z)) : g.moveTo(tx(p.x), tz(p.z))));
        g.stroke();
      }
    }
    const data = game.city.minimap();
    const story = game.story?.minimap() ?? null;
    // estabelecimentos: bolinha com a letra do tipo (desenhada sem girar, depois); o esconderijo da história também
    const marks: Array<[number, number, string, string]> = [];
    const cy = Math.cos(-yaw);
    const sy = Math.sin(-yaw);
    for (const p of story?.hideout ? [...data.places, { ...story.hideout, kind: "esconderijo" }] : data.places) {
      const x = tx(p.x);
      const z = tz(p.z);
      const mx = R + x * cy - z * sy;
      const mz = R + x * sy + z * cy;
      if (Math.hypot(mx - R, mz - R) > R - 9) continue;
      const [letter, color] = PLACE_ICON[p.kind] ?? ["?", "#e8d5ae"];
      marks.push([mx, mz, letter, color]);
    }
    g.fillStyle = "rgba(255,255,255,0.65)";
    for (const p of data.cars) g.fillRect(tx(p.x) - 2, tz(p.z) - 2, 4, 4);
    // história: turma a expulsar (vermelho)
    g.fillStyle = "#ff4b3a";
    for (const p of story?.enemies ?? []) {
      g.beginPath();
      g.arc(tx(p.x), tz(p.z), 4.5, 0, Math.PI * 2);
      g.fill();
    }
    // crime na rua (v0.25.0): o ladrão fugindo e a briga, em laranja
    g.fillStyle = "#ff9f1a";
    g.strokeStyle = "rgba(16,21,18,0.9)";
    g.lineWidth = 1.5;
    for (const p of data.street) {
      g.beginPath();
      g.arc(tx(p.x), tz(p.z), 5, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    }
    const blink = Math.floor(performance.now() / 250) % 2 === 0;
    g.fillStyle = blink ? "#e5533d" : "#2f6bff";
    for (const p of data.police) {
      g.beginPath();
      g.arc(tx(p.x), tz(p.z), 4, 0, Math.PI * 2);
      g.fill();
    }
    // helicóptero da polícia (v0.26.0): círculo piscando com as pás girando
    if (data.heli) {
      const hx = tx(data.heli.x);
      const hz = tz(data.heli.z);
      g.strokeStyle = "rgba(16,21,18,0.9)";
      g.lineWidth = 3.5;
      g.beginPath();
      g.arc(hx, hz, 6.5, 0, Math.PI * 2);
      g.stroke();
      g.strokeStyle = blink ? "#e5533d" : "#2f6bff";
      g.lineWidth = 2;
      g.stroke();
      const a = (performance.now() / 90) % Math.PI;
      g.strokeStyle = "#f4f1e8";
      g.lineWidth = 1.6;
      g.beginPath();
      for (const k of [a, a + Math.PI / 2]) {
        g.moveTo(hx - Math.cos(k) * 5, hz - Math.sin(k) * 5);
        g.lineTo(hx + Math.cos(k) * 5, hz + Math.sin(k) * 5);
      }
      g.stroke();
    }
    g.restore();
    g.font = `700 10px ${FONT_TEXT}`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    // história: contato com missão (losango) e alvo do objetivo; longe, ficam presos na borda
    const toMap = (p: { x: number; z: number }): [number, number, boolean] => {
      const x = tx(p.x);
      const z = tz(p.z);
      let mx = x * cy - z * sy;
      let mz = x * sy + z * cy;
      const d = Math.hypot(mx, mz);
      const edge = R - 9;
      const out = d > edge;
      if (out) {
        mx = (mx / d) * edge;
        mz = (mz / d) * edge;
      }
      return [R + mx, R + mz, out];
    };
    // online: os outros jogadores da sala, na cor de cada um (longe, presos na borda)
    // polícia online: quem tem estrelas ganha um anel piscando de sirene
    const siren = performance.now() / 1000;
    for (const p of game.online?.markers() ?? []) {
      const [mx, mz, out] = toMap(p);
      const ring = sirenColor(p.wanted, siren);
      if (ring) {
        g.strokeStyle = ring;
        g.lineWidth = 3;
        g.beginPath();
        g.arc(mx, mz, (out ? 4 : 5.5) + 4, 0, Math.PI * 2);
        g.stroke();
      }
      g.fillStyle = p.color;
      g.strokeStyle = "rgba(16,21,18,0.95)";
      g.lineWidth = 2;
      g.beginPath();
      g.arc(mx, mz, out ? 4 : 5.5, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    }
    for (const c of story?.contacts ?? []) {
      const [mx, mz] = toMap(c);
      g.fillStyle = "#ffd12e";
      g.strokeStyle = "rgba(16,21,18,0.9)";
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(mx, mz - 7);
      g.lineTo(mx + 5.5, mz);
      g.lineTo(mx, mz + 7);
      g.lineTo(mx - 5.5, mz);
      g.closePath();
      g.fill();
      g.stroke();
    }
    if (story?.target) {
      const [mx, mz, out] = toMap(story.target);
      g.fillStyle = "#ffd12e";
      g.strokeStyle = "rgba(16,21,18,0.9)";
      g.lineWidth = 2;
      g.beginPath();
      if (out) {
        // seta apontando para fora (para onde ir)
        const a = Math.atan2(mz - R, mx - R);
        g.moveTo(mx + Math.cos(a) * 7, mz + Math.sin(a) * 7);
        g.lineTo(mx + Math.cos(a + 2.4) * 6, mz + Math.sin(a + 2.4) * 6);
        g.lineTo(mx + Math.cos(a - 2.4) * 6, mz + Math.sin(a - 2.4) * 6);
        g.closePath();
      } else {
        g.arc(mx, mz, 6, 0, Math.PI * 2);
      }
      g.fill();
      g.stroke();
    }
    if (game.waypoint) {
      const [mx, mz] = toMap(game.waypoint);
      pin(g, mx, mz + 6, 0.62);
    }
    for (const [mx, mz, letter, color] of marks) {
      g.fillStyle = "rgba(16,21,18,0.85)";
      g.beginPath();
      g.arc(mx, mz, 7, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = color;
      g.lineWidth = 1.5;
      g.stroke();
      g.fillStyle = color;
      g.fillText(letter, mx, mz + 0.5);
    }
    // jogador: seta no centro (para onde a câmera olha)
    g.fillStyle = "#39b879";
    g.beginPath();
    g.moveTo(R, R - 8);
    g.lineTo(R + 6, R + 6);
    g.lineTo(R, R + 3);
    g.lineTo(R - 6, R + 6);
    g.closePath();
    g.fill();
    g.strokeStyle = "rgba(255,255,255,0.5)";
    g.lineWidth = 2;
    g.beginPath();
    g.arc(R, R, R - 2, 0, Math.PI * 2);
    g.stroke();
  }

  /** Painel do carro: velocidade, marcha e conta-giros. */
  private setVehicle(v: GameEvents["vehicle:state"]): void {
    const el = this.$(".speedo");
    el.classList.toggle("hidden", !v.driving);
    this.touch?.setDriving(v.driving);
    this.touch?.setFlying(v.driving && v.gearText !== undefined && v.boat !== true);
    if (!v.driving) return;
    el.querySelector("b")!.textContent = String(Math.round(v.kmh));
    // avião: sem gasolina e lataria no painel (a marcha vira SOLO, TREM ou VOO);
    // barco (v0.24.0): sem gasolina, a lataria vira o casco (a marcha: MAR, RÉ ou RASO)
    const boat = v.boat === true;
    el.classList.toggle("aviao", v.gearText !== undefined && !boat);
    el.classList.toggle("barco", boat);
    const latName = el.querySelector(".lataria em") as HTMLElement;
    latName.textContent = boat ? "Casco" : "Lataria";
    el.querySelector(".gear")!.textContent = v.gearText ?? (v.gear < 0 ? "R" : String(v.gear));
    el.querySelector(".car-name")!.textContent = v.name;
    (el.querySelector(".rpm i") as HTMLElement).style.width = `${Math.min(100, (v.rpm / 6500) * 100).toFixed(0)}%`;
    const gas = el.querySelector(".gas") as HTMLElement;
    (gas.querySelector("b") as HTMLElement).style.width = `${Math.round(v.fuel * 100)}%`;
    gas.classList.toggle("baixo", v.fuel < 0.15);
    const lat = el.querySelector(".lataria") as HTMLElement;
    (lat.querySelector("b") as HTMLElement).style.width = `${Math.round(v.health)}%`;
    lat.dataset.nivel = v.health >= 70 ? "ok" : v.health >= 35 ? "amassado" : "ruim";
  }

  private setPrompt(prompt: string | null): void {
    const el = this.$(".prompt");
    el.classList.toggle("hidden", !prompt);
    const dev = this.game?.input.lastDevice;
    this.$(".prompt kbd").textContent = dev === "gamepad" ? "X" : dev === "touch" ? "Usar" : "E";
    this.$(".prompt span").textContent = prompt ?? "";
    this.promptOn = !!prompt;
    this.touch?.setInteractAvailable(this.promptOn || this.talkSkip);
  }

  /** Painel do balcão (loja, banco): opções numeradas; a escolhida fica destacada. */
  private setPanel(e: GameEvents["ui:panel"]): void {
    const el = this.$(".painel");
    el.classList.toggle("hidden", !e.open);
    // o painel cobre o canto do minimapa: some enquanto ele está aberto
    this.$(".minimap").classList.toggle("sob-painel", e.open);
    if (!e.open) return;
    el.querySelector("h3")!.textContent = e.title;
    el.querySelector(".saldo")!.textContent = e.subtitle;
    const dev = this.game?.input.lastDevice;
    const list = el.querySelector("ol")!;
    // recria só se as opções mudaram (o saldo atualiza sozinho várias vezes por segundo)
    const key = JSON.stringify(e.options) + e.selected;
    if (list.dataset.key !== key) {
      list.dataset.key = key;
      list.replaceChildren(
        ...e.options.map((o, i) => {
          const li = document.createElement("li");
          li.dataset.opt = String(i);
          li.className = `${i === e.selected ? "sel" : ""} ${o.dim ? "dim" : ""}`.trim();
          const k = document.createElement("kbd");
          k.textContent = String(i + 1);
          const l = document.createElement("span");
          l.textContent = o.label;
          li.append(k, l);
          if (o.detail) {
            const d = document.createElement("small");
            d.textContent = o.detail;
            li.append(d);
          }
          return li;
        }),
      );
    }
    el.querySelector(".dica")!.textContent =
      dev === "gamepad" ? "Direcional escolhe · X confirma" : dev === "touch" ? "Toque numa opção · Sair fecha" : `Teclas 1 a ${e.options.length} escolhem · E fecha`;
  }

  /** Objetivo da missão no alto da tela (com o relógio, se o passo tem tempo). */
  private setObjective(o: GameEvents["story:objective"]): void {
    const el = this.$(".objetivo");
    el.classList.toggle("hidden", !o);
    if (!o) return;
    el.querySelector("small")!.textContent = o.title;
    const span = el.querySelector("span")!;
    span.textContent = o.text;
    span.classList.toggle("hidden", !o.text);
    const t = el.querySelector<HTMLElement>(".timer")!;
    t.classList.toggle("hidden", o.timer === null);
    if (o.timer !== null) {
      t.textContent = formatTimer(o.timer);
      t.classList.toggle("pouco", o.timer <= 20);
    }
  }

  /** Legenda de quem está falando. */
  private setLine(l: GameEvents["story:line"]): void {
    const el = this.$(".legenda");
    el.classList.toggle("hidden", !l);
    this.talkSkip = !!l?.skip;
    // o botão Usar acende enquanto dá para passar a fala
    this.touch?.setInteractAvailable(this.talkSkip || this.promptOn);
    if (!l) return;
    el.querySelector("b")!.textContent = l.who;
    el.querySelector("span")!.textContent = l.text;
    el.classList.toggle("voce", l.who === "Você");
    const k = el.querySelector("kbd")!;
    k.classList.toggle("hidden", !l.skip);
    const dev = this.game?.input.lastDevice;
    k.textContent = dev === "gamepad" ? "X" : dev === "touch" ? "Usar" : "E";
    // recomeça a animação de entrada a cada fala
    el.classList.remove("nova");
    void el.offsetWidth;
    el.classList.add("nova");
  }

  /** Texto da fala ou narração que está aparecendo aos poucos. */
  private talkText = "";
  private talkEl: HTMLElement | null = null;

  /** Conversa da história: fala, narração ou escolha de resposta. */
  private setTalk(t: GameEvents["story:talk"]): void {
    const box = this.$(".dialogo");
    const narr = this.$(".narracao");
    const list = this.$(".escolhas");
    const talk = this.$(".conversa");
    this.talkSkip = !!t;
    this.touch?.setInteractAvailable(this.talkSkip || this.promptOn);
    const dev = this.game?.input.lastDevice;
    const key = dev === "gamepad" ? "X" : dev === "touch" ? "Usar" : "E";
    const pular = this.$(".pular");
    const abertura = t?.kind === "narracao" && t.abertura;
    pular.classList.toggle("hidden", !abertura);
    if (abertura) {
      const span = pular.querySelector("span")!;
      if (dev === "touch") span.textContent = "Toque em Usar para continuar";
      else span.innerHTML = dev === "gamepad" ? "<kbd>X</kbd> continuar · <kbd>A</kbd> pular abertura" : "<kbd>E</kbd> continuar · <kbd>Espaço</kbd> pular abertura";
      pular.querySelector("button")!.classList.toggle("hidden", dev !== "touch");
    }
    if (!t) {
      box.classList.add("hidden");
      narr.classList.add("hidden");
      list.classList.add("hidden");
      this.talkEl = null;
      return;
    }
    if (t.kind === "escolha") {
      // a última fala fica na tela, inteira, em cima das opções
      box.classList.remove("hidden");
      narr.classList.add("hidden");
      if (this.talkEl === narr) talk.classList.add("hidden");
      list.classList.remove("hidden");
      const kb = dev !== "touch" && dev !== "gamepad";
      list.innerHTML = t.options
        .map((_, i) => `<li><button class="${i === t.selected ? "sel" : ""}" data-escolha="${i}">${kb ? `<kbd>${i + 1}</kbd>` : ""}<span></span></button></li>`)
        .join("");
      list.querySelectorAll("span").forEach((sp, i) => (sp.textContent = t.options[i]!));
      talk.querySelector("kbd")!.classList.add("hidden");
      if (this.talkEl) this.setReveal(this.talkText.length);
      return;
    }
    list.classList.add("hidden");
    this.talkText = t.text;
    if (t.kind === "narracao") {
      box.classList.add("hidden");
      narr.classList.remove("hidden");
      narr.classList.toggle("abertura", t.abertura);
      this.talkEl = narr;
    } else {
      narr.classList.add("hidden");
      box.classList.remove("hidden");
      talk.classList.remove("hidden");
      talk.classList.toggle("voce", t.voce);
      talk.querySelector(".quem")!.textContent = t.who;
      const k = talk.querySelector("kbd")!;
      k.classList.remove("hidden");
      k.textContent = key;
      this.talkEl = talk;
    }
    this.setReveal(0);
    this.talkEl.classList.remove("nova");
    void this.talkEl.offsetWidth;
    this.talkEl.classList.add("nova");
  }

  /** Mostra as primeiras `n` letras; o resto ocupa o lugar, invisível (a caixa não cresce enquanto aparece). */
  private setReveal(n: number): void {
    const el = this.talkEl;
    if (!el) return;
    el.querySelector(".dito")!.textContent = this.talkText.slice(0, n);
    el.querySelector(".falta")!.textContent = this.talkText.slice(n);
  }

  /** Faixa grande: missão começou, terminou, falhou ou capítulo concluído. */
  private showBanner(b: GameEvents["story:banner"]): void {
    const el = this.$(".faixa");
    // a história conta o tempo da faixa no relógio do jogo e manda null para sumir
    if (!b) {
      el.classList.add("hidden");
      return;
    }
    el.className = `faixa ${b.kind}`;
    el.querySelector("small")!.textContent = b.kind === "inicio" ? "Missão" : b.kind === "capitulo" ? "História" : "";
    el.querySelector("h2")!.textContent = b.kind === "inicio" ? b.title : b.title.toUpperCase();
    el.querySelector("p")!.textContent = b.detail;
  }

  private toast(message: string, ms = 3800): void {
    const el = this.$(".toast");
    el.textContent = message;
    el.classList.remove("hidden");
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => el.classList.add("hidden"), Math.max(ms, message.length * 45));
  }

  /** Aparelho em uso, para a tela de Controles e a dica começarem por ele. */
  private helpDevice(game: Game): HelpDevice {
    if (this.touch || game.device.isTouch) return "celular";
    return game.input.lastDevice === "gamepad" ? "controle" : "teclado";
  }

  private showHint(game: Game): void {
    const el = this.$(".hint");
    el.textContent = startHint(this.helpDevice(game));
    el.classList.remove("hidden");
    this.hintTimer = window.setTimeout(() => el.classList.add("hidden"), 14000);
  }

  private hideAll(): void {
    for (const id of ["loading", "title", "novo", "pause", "settings", "controls", "device", "bench", "hud"]) this.$(`#${id}`).classList.add("hidden");
    this.onlineUi?.close();
    this.touch?.setVisible(false);
  }

  private show(id: string): void {
    this.$(`#${id}`).classList.remove("hidden");
  }

  dispose(): void {
    clearInterval(this.fpsTimer);
  }
}

const fmtHour = (h: number) => `${String(Math.floor(h)).padStart(2, "0")}:${String(Math.round((h % 1) * 60)).padStart(2, "0")}`;

/**
 * Tela cheia e orientação deitada no celular. Só funciona dentro de um toque
 * do jogador; onde o navegador não deixa (iPhone, por exemplo), não faz nada.
 */
async function enterFullscreenLandscape(): Promise<void> {
  try {
    const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> };
    if (!document.fullscreenElement) {
      if (el.requestFullscreen) await el.requestFullscreen({ navigationUI: "hide" });
      else if (el.webkitRequestFullscreen) await el.webkitRequestFullscreen();
    }
    const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
    await o?.lock?.("landscape");
  } catch {
    // sem tela cheia ou sem travar a orientação: segue normal
  }
}

