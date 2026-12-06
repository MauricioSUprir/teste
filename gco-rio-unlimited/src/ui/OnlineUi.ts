/**
 * Online (v0.28.0): a tela de salas (nome, criar, entrar pelo código, quem
 * está na sala), o selo no canto com o código, o chat (T abre, Enter manda,
 * Esc fecha; no celular, o botão Chat) e o nome de cada jogador em cima da
 * cabeça. Na v0.30.0: placar, tiro entre jogadores (o dono liga e desliga)
 * e a vida de cada um embaixo do nome. Nomes e mensagens vêm de outras pessoas: entram sempre como texto
 * (textContent), nunca como HTML.
 */
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Game } from "../core/Game";
import { starsLabel } from "../net/heat";
import type { ChatLine } from "../net/Online";
import { CHAT_MAX, NAME_MAX, normalizeCode } from "../net/protocol";
import { storage } from "../platform/storage";

const STATUS_TEXT: Record<string, string> = {
  desligado: "",
  acordando: "Acordando o servidor… no plano gratuito ele dorme quando ninguém joga e pode levar até 1 minuto para ligar.",
  conectando: "Conectando…",
  pronto: "Conectado.",
};

/** Mensagens do chat somem da tela depois disto (ms); com o chat aberto, ficam. */
const CHAT_SHOW = 14_000;
/** Nomes mais longe que isto (m) não aparecem. */
const TAG_FAR = 320;

export class OnlineUi {
  private readonly screen: HTMLElement;
  private readonly hud: HTMLElement;
  private readonly chatList: HTMLOListElement;
  private readonly typing: HTMLFormElement;
  private readonly typingInput: HTMLInputElement;
  private readonly chatBtn: HTMLButtonElement;
  private readonly tags: HTMLElement;
  private readonly tagEls = new Map<number, HTMLElement>();
  private returnTo: "title" | "pause" = "title";
  private readonly $ = <T extends HTMLElement = HTMLElement>(sel: string) => this.screen.querySelector<T>(sel)!;

  constructor(
    root: HTMLElement,
    private readonly game: Game,
    private readonly nav: { back: (to: "title" | "pause") => void; play: (from: "title" | "pause") => void },
    private readonly touch: boolean,
  ) {
    this.screen = document.createElement("div");
    this.screen.id = "online";
    this.screen.className = "screen dim hidden";
    this.screen.setAttribute("role", "dialog");
    this.screen.innerHTML = `
      <div class="card online-card">
        <h2>Online</h2>
        <p class="note">Jogue com amigos na mesma cidade, até 8 por sala. Cada um continua com o próprio jogo salvo: dinheiro, missões, carros e polícia são de cada um.</p>
        <div class="online-fora">
          <label class="online-campo"><span>Seu nome</span><input class="online-nome" maxlength="${NAME_MAX}" autocomplete="nickname" spellcheck="false" enterkeyhint="done"></label>
          <button class="btn primary" data-oact="criar">Criar sala</button>
          <div class="online-entrar"><input class="online-codigo" maxlength="7" placeholder="CÓDIGO" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="go" aria-label="Código da sala"><button class="btn" data-oact="entrar">Entrar</button></div>
        </div>
        <div class="online-dentro hidden">
          <p class="online-sala">Sala <b></b> <button class="btn small" data-oact="copiar">Copiar código</button></p>
          <p class="note">Mande o código para os amigos: eles abrem o jogo, tocam em Online e digitam o código.</p>
          <ul class="online-lista"></ul>
          <p class="online-pvp"><span></span> <button class="btn small hidden" data-oact="pvp"></button></p>
        </div>
        <p class="online-status" role="status"></p>
        <nav class="menu">
          <button class="btn primary hidden" data-oact="jogar">Jogar</button>
          <button class="btn hidden" data-oact="sair">Sair da sala</button>
          <button class="btn" data-oact="voltar">Voltar</button>
        </nav>
      </div>`;
    root.appendChild(this.screen);

    const hudRoot = root.querySelector<HTMLElement>("#hud")!;
    this.hud = document.createElement("div");
    this.hud.className = "online-hud hidden";
    this.hud.innerHTML = `<b>Online</b> <span class="cod"></span> <span class="qtd"></span>`;
    this.chatList = document.createElement("ol");
    this.chatList.className = "online-chat";
    this.typing = document.createElement("form");
    this.typing.className = "online-digitar hidden";
    this.typing.innerHTML = `<input maxlength="${CHAT_MAX}" autocomplete="off" spellcheck="false" enterkeyhint="send" placeholder="${touch ? "Mensagem" : "Mensagem (Enter manda, Esc fecha)"}" aria-label="Mensagem do chat">`;
    this.typingInput = this.typing.querySelector("input")!;
    this.chatBtn = document.createElement("button");
    this.chatBtn.className = "online-chat-btn hidden";
    this.chatBtn.type = "button";
    this.chatBtn.textContent = "Chat";
    this.tags = document.createElement("div");
    this.tags.className = "online-tags";
    this.tags.setAttribute("aria-hidden", "true");
    hudRoot.append(this.tags, this.hud, this.chatList, this.typing, this.chatBtn);

    const nome = this.$<HTMLInputElement>(".online-nome");
    nome.value = storage.load<string>("online-nome") ?? "";
    this.screen.addEventListener("click", (e) => {
      const act = (e.target as HTMLElement).closest<HTMLElement>("[data-oact]")?.dataset.oact;
      if (act) this.onAction(act);
    });
    this.$(".online-codigo").addEventListener("keydown", (e) => {
      if ((e as KeyboardEvent).key === "Enter") this.onAction("entrar");
    });
    nome.addEventListener("keydown", (e) => {
      if ((e as KeyboardEvent).key === "Enter") nome.blur();
    });
    this.typing.addEventListener("submit", (e) => {
      e.preventDefault();
      const text = this.typingInput.value;
      if (text.trim()) this.game.online?.say(text);
      this.closeChat();
    });
    this.typingInput.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        this.closeChat();
      }
    });
    this.typingInput.addEventListener("blur", () => this.closeChat());
    this.chatBtn.addEventListener("click", () => this.openChat());
    window.addEventListener("keydown", (e) => {
      if (e.code !== "KeyT" || e.repeat || this.typingOpen) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return;
      if (this.game.state !== "playing" || !this.game.online?.inRoom) return;
      e.preventDefault();
      this.openChat();
    });

    game.bus.on("online:changed", () => this.refresh());
    // aberta pelo título antes de os gráficos ficarem prontos: o "Jogar" acende quando ficam
    game.bus.on("game:ready", () => this.refresh());
    game.bus.on("online:chat", (line) => this.addChat(line));
    game.scene.onAfterRenderObservable.add(() => this.updateTags());
    window.setInterval(() => this.fadeChat(), 1000);
  }

  /** Abre a tela de salas (do título ou da pausa). */
  open(from: "title" | "pause"): void {
    this.returnTo = from;
    this.game.openOnline();
    this.screen.classList.remove("hidden");
    this.refresh();
  }

  close(): void {
    this.screen.classList.add("hidden");
  }

  get typingOpen(): boolean {
    return !this.typing.classList.contains("hidden");
  }

  private onAction(act: string): void {
    const o = this.game.openOnline();
    const nome = this.$<HTMLInputElement>(".online-nome");
    switch (act) {
      case "criar":
      case "entrar": {
        const name = nome.value.trim();
        storage.save("online-nome", name);
        let code: string | null = null;
        if (act === "entrar") {
          code = normalizeCode(this.$<HTMLInputElement>(".online-codigo").value);
          if (!code) {
            this.setStatus("O código tem 5 letras e números (ex.: K7M2P).", true);
            return;
          }
        }
        o.start(name, code);
        this.refresh();
        return;
      }
      case "copiar": {
        const code = o.code;
        if (!code) return;
        const btn = this.$<HTMLButtonElement>("[data-oact=copiar]");
        navigator.clipboard?.writeText(code).then(
          () => (btn.textContent = "Copiado!"),
          () => (btn.textContent = code),
        );
        return;
      }
      case "pvp":
        o.setPvp(!o.pvp);
        return;
      case "sair":
        o.leave();
        this.refresh();
        return;
      case "jogar":
        this.close();
        this.nav.play(this.returnTo);
        return;
      case "voltar":
        this.close();
        this.nav.back(this.returnTo);
        return;
    }
  }

  private setStatus(text: string, error = false): void {
    const el = this.$(".online-status");
    el.textContent = text;
    el.classList.toggle("erro", error);
  }

  /** Atualiza a tela, o selo do canto e o botão do chat. */
  private refresh(): void {
    const o = this.game.online;
    const status = o?.status ?? "desligado";
    const inRoom = status === "na-sala";
    const busy = status === "acordando" || status === "conectando";
    this.$(".online-fora").classList.toggle("hidden", inRoom);
    this.$(".online-dentro").classList.toggle("hidden", !inRoom);
    for (const b of this.screen.querySelectorAll<HTMLButtonElement>(".online-fora .btn")) b.disabled = busy;
    this.$("[data-oact=jogar]").classList.toggle("hidden", !inRoom);
    this.$("[data-oact=sair]").classList.toggle("hidden", !inRoom);
    this.$<HTMLButtonElement>("[data-oact=jogar]").disabled = !this.game.ready;
    this.$("[data-oact=jogar]").textContent = this.returnTo === "pause" ? "Continuar" : "Jogar";
    if (inRoom && o) {
      this.$(".online-sala b").textContent = o.code ?? "";
      this.$("[data-oact=copiar]").textContent = "Copiar código";
      const list = this.$(".online-lista");
      list.replaceChildren(
        ...o.roster().map((p) => {
          const li = document.createElement("li");
          const dot = document.createElement("i");
          dot.style.background = p.color;
          const name = document.createElement("span");
          name.textContent = p.name;
          const tag = document.createElement("small");
          const score = p.abates || p.quedas ? `${p.abates} ${p.abates === 1 ? "abate" : "abates"}, ${p.quedas} ${p.quedas === 1 ? "queda" : "quedas"}` : "";
          const heat = p.wanted > 0 ? `${starsLabel(p.wanted)} polícia atrás` : "";
          const ride = p.ride ? `de carona com ${p.ride}` : "";
          tag.textContent = [p.me ? "você" : "", p.host ? "comanda a sala (a hora e o clima vêm daqui)" : "", score, heat, ride].filter(Boolean).join(" · ");
          li.append(dot, name, tag);
          return li;
        }),
      );
      // tiro entre jogadores: o dono liga e desliga; os outros só veem
      this.$(".online-pvp span").textContent = o.pvp ? "Tiro entre jogadores: ligado." : "Tiro entre jogadores: desligado.";
      const pvpBtn = this.$("[data-oact=pvp]");
      pvpBtn.classList.toggle("hidden", !o.isHost);
      pvpBtn.textContent = o.pvp ? "Desligar" : "Ligar";
      this.setStatus(`${o.full} jogadores. Vocês se veem na cidade e no mapa.`);
    } else if (o?.lastError && !busy) {
      this.setStatus(o.lastError, true);
    } else {
      this.setStatus(STATUS_TEXT[status] ?? "");
    }
    // selo no canto do jogo
    this.hud.classList.toggle("hidden", !inRoom);
    if (inRoom && o) {
      this.hud.querySelector(".cod")!.textContent = o.code ?? "";
      this.hud.querySelector(".qtd")!.textContent = o.full;
    }
    this.chatBtn.classList.toggle("hidden", !inRoom || !this.touch);
    if (!inRoom) {
      this.closeChat();
      for (const el of this.tagEls.values()) el.remove();
      this.tagEls.clear();
    }
  }

  private openChat(): void {
    if (!this.game.online?.inRoom) return;
    this.game.input.releaseKeys();
    this.typing.classList.remove("hidden");
    this.chatList.classList.add("aberto");
    this.typingInput.value = "";
    this.typingInput.focus();
  }

  private closeChat(): void {
    if (!this.typingOpen) return;
    this.typing.classList.add("hidden");
    this.chatList.classList.remove("aberto");
    this.typingInput.blur();
  }

  private addChat(line: ChatLine): void {
    const li = document.createElement("li");
    li.dataset.at = String(performance.now());
    const who = document.createElement("b");
    who.style.color = line.color;
    who.textContent = `${line.name}: `;
    const text = document.createElement("span");
    text.textContent = line.text;
    li.append(who, text);
    if (line.mine) li.classList.add("meu");
    this.chatList.append(li);
    while (this.chatList.children.length > 8) this.chatList.firstElementChild?.remove();
  }

  private fadeChat(): void {
    const now = performance.now();
    for (const li of this.chatList.children) (li as HTMLElement).classList.toggle("velho", now - Number((li as HTMLElement).dataset.at) > CHAT_SHOW);
  }

  /** Nome de cada jogador em cima da cabeça (ou do veículo), na cor da vaga. */
  private updateTags(): void {
    const o = this.game.online;
    if (!o?.inRoom) return;
    const show = this.game.state === "playing" || this.game.state === "paused";
    const cam = this.game.scene.activeCamera ?? this.game.rig.camera;
    const canvas = this.game.engine.getRenderingCanvas();
    const W = canvas?.clientWidth ?? window.innerWidth;
    const H = canvas?.clientHeight ?? window.innerHeight;
    const viewM = cam.getViewMatrix();
    const m = cam.getProjectionMatrix().m;
    const seen = new Set<number>();
    for (const p of o.remotes.players.values()) {
      const id = p.info.id;
      seen.add(id);
      let el = this.tagEls.get(id);
      if (!el) {
        el = document.createElement("div");
        el.className = "online-tag";
        const nm = document.createElement("span");
        // estrelas da polícia (polícia online): entre o nome e a vida
        const stars = document.createElement("em");
        stars.className = "estrelas hidden";
        // vida do amigo (com o tiro entre jogadores ligado): cai quando o tiro acerta
        const bar = document.createElement("i");
        bar.className = "vida";
        bar.append(document.createElement("b"));
        el.append(nm, stars, bar);
        this.tags.append(el);
        this.tagEls.set(id, el);
      }
      const nm = el.firstElementChild as HTMLElement;
      if (nm.textContent !== p.info.name) nm.textContent = p.info.name;
      el.style.color = p.color;
      const stars = nm.nextElementSibling as HTMLElement;
      const label = starsLabel(o.heat.stars(id));
      if (stars.textContent !== label) stars.textContent = label;
      stars.classList.toggle("hidden", !label);
      const bar = el.lastElementChild as HTMLElement;
      bar.classList.toggle("hidden", !o.pvp || !!p.shown?.v);
      const hp = `${Math.max(0, Math.min(100, p.health))}%`;
      const fill = bar.firstElementChild as HTMLElement;
      if (fill.style.width !== hp) fill.style.width = hp;
      const at = p.tagPosition();
      const view = at && show ? Vector3.TransformCoordinates(at, viewM) : null;
      const d = at ? Vector3.Distance(at, cam.position) : Infinity;
      if (!view || view.z < 0.5 || d > TAG_FAR) {
        el.classList.add("hidden");
        continue;
      }
      const x = (((view.x * m[0]!) / view.z + 1) / 2) * W;
      const y = ((1 - (view.y * m[5]!) / view.z) / 2) * H;
      el.classList.remove("hidden");
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
      el.style.opacity = d > 150 ? String(Math.max(0.35, 1 - (d - 150) / 200)) : "1";
    }
    for (const [id, el] of this.tagEls) {
      if (seen.has(id)) continue;
      el.remove();
      this.tagEls.delete(id);
    }
  }
}
