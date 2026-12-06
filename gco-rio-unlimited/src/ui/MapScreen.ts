/**
 * Mapa grande (v0.10.1): a cidade inteira, com ruas, bairros, comunidades,
 * estabelecimentos, contatos, o alvo da missão e a rota do guia. O jogador
 * marca um destino com um clique ou toque (outro clique no mesmo ponto tira).
 *
 * Abre com M, com o botão Select do controle ou tocando no minimapa; o jogo
 * fica parado por baixo. Arrastar move, roda do mouse ou pinça aproxima. No
 * controle: analógico esquerdo move, gatilhos aproximam, A marca no centro,
 * X tira o destino, B volta ao jogo.
 */
import type { Game } from "../core/Game";
import { sirenColor, starsLabel } from "../net/heat";
import { GUIDE_COLOR, type MapGeometry, PLACE_ICON, PLACE_NAME, mapGeometry } from "./mapData";
import { FONT_DISPLAY, FONT_TEXT } from "./fonts";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Aproximação máxima (pixels por metro). */
const MAX_SCALE = 6;

export class MapScreen {
  readonly el: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private geo: MapGeometry | null = null;
  /** Centro da vista (mundo) e escala (pixels de tela por metro). */
  private cx = 0;
  private cz = 300;
  private scale = 0.4;
  private fitScale = 0.4;
  private open = false;
  private raf = 0;
  private dirty = true;
  private lastDraw = 0;
  private readonly pointers = new Map<number, { x: number; y: number }>();
  private press: { x: number; y: number; t: number; moved: number } | null = null;
  private pinch = 0;
  private padPrev: boolean[] = [];
  private cursorOn = false;
  private shownOnce = false;

  constructor(
    root: HTMLElement,
    private readonly game: Game,
  ) {
    const kinds = Object.keys(PLACE_ICON)
      .map((k) => `<li><i class="ic" style="--c:${PLACE_ICON[k]![1]}">${esc(PLACE_ICON[k]![0])}</i>${esc(PLACE_NAME[k] ?? k)}</li>`)
      .join("");
    root.insertAdjacentHTML(
      "beforeend",
      `<div id="mapa" class="hidden" role="dialog" aria-label="Mapa">
        <canvas></canvas>
        <div class="mapa-topo"><h2>Mapa</h2><p class="mapa-destino"></p></div>
        <details class="mapa-legenda">
          <summary>Legenda</summary>
          <ul>
            <li><i class="ic voce"></i>Você</li>
            <li><i class="ic losango"></i>Contato com missão</li>
            <li><i class="ic alvo"></i>Alvo da missão</li>
            <li><i class="ic pino"></i>Destino marcado</li>
            <li><i class="ic viatura"></i>Polícia</li>
            ${kinds}
          </ul>
        </details>
        <div class="mapa-botoes">
          <button class="btn" data-mapa="mais" aria-label="Aproximar">+</button>
          <button class="btn" data-mapa="menos" aria-label="Afastar">−</button>
          <button class="btn" data-mapa="eu">Onde estou</button>
          <button class="btn" data-mapa="tirar">Tirar destino</button>
          <button class="btn primary" data-mapa="voltar">Voltar ao jogo</button>
        </div>
        <p class="mapa-dica"></p>
        <i class="mapa-mira hidden"></i>
      </div>`,
    );
    this.el = root.querySelector<HTMLElement>("#mapa")!;
    this.canvas = this.el.querySelector("canvas")!;
    this.el.addEventListener("click", (e) => {
      const act = (e.target as HTMLElement).closest<HTMLElement>("[data-mapa]")?.dataset.mapa;
      if (act) this.action(act);
    });
    const c = this.canvas;
    c.addEventListener("pointerdown", (e) => this.down(e));
    c.addEventListener("pointermove", (e) => this.move(e));
    c.addEventListener("pointerup", (e) => this.up(e));
    c.addEventListener("pointercancel", (e) => this.up(e, true));
    c.addEventListener("wheel", (e) => {
      e.preventDefault();
      this.zoomAt(e.offsetX, e.offsetY, Math.exp(-e.deltaY * 0.0015));
    }, { passive: false });
    window.addEventListener("keydown", (e) => {
      if (!this.open) return;
      const pan = 120 / this.scale;
      const k: Record<string, () => void> = {
        Equal: () => this.zoomAt(this.w / 2, this.h / 2, 1.4),
        NumpadAdd: () => this.zoomAt(this.w / 2, this.h / 2, 1.4),
        Minus: () => this.zoomAt(this.w / 2, this.h / 2, 1 / 1.4),
        NumpadSubtract: () => this.zoomAt(this.w / 2, this.h / 2, 1 / 1.4),
        ArrowLeft: () => this.panBy(-pan, 0),
        ArrowRight: () => this.panBy(pan, 0),
        ArrowUp: () => this.panBy(0, pan),
        ArrowDown: () => this.panBy(0, -pan),
        KeyW: () => this.panBy(0, pan),
        KeyS: () => this.panBy(0, -pan),
        KeyA: () => this.panBy(-pan, 0),
        KeyD: () => this.panBy(pan, 0),
        Enter: () => this.markAt(this.cx, this.cz),
        Backspace: () => this.game.setWaypoint(null),
        Delete: () => this.game.setWaypoint(null),
      };
      const f = k[e.code];
      if (f) {
        e.preventDefault();
        f();
        this.dirty = true;
      }
    });
    window.addEventListener("resize", () => (this.dirty = true));
  }

  get isOpen(): boolean {
    return this.open;
  }

  private get w(): number {
    return this.canvas.clientWidth || 1;
  }

  private get h(): number {
    return this.canvas.clientHeight || 1;
  }

  show(): void {
    if (this.open) return;
    this.open = true;
    this.el.classList.remove("hidden");
    this.geo ??= mapGeometry(this.game);
    // legenda aberta de saída só em tela grande (no notebook e no celular ela cobriria o mapa)
    if (!this.shownOnce) (this.el.querySelector(".mapa-legenda") as HTMLDetailsElement).open = window.innerWidth >= 1200;
    this.shownOnce = true;
    const g = this.geo.limits;
    // começa mostrando a cidade toda, centrada no jogador
    this.fitScale = Math.min(this.w / (g.x1 - g.x0), this.h / (g.z1 - g.z0));
    this.scale = Math.max(this.fitScale, Math.min(MAX_SCALE, this.fitScale * 1.8));
    const me = this.me();
    this.cx = me.x;
    this.cz = me.z;
    this.clampView();
    this.cursorOn = this.game.input.lastDevice === "gamepad";
    this.dirty = true;
    this.updateText();
    const loop = (t: number) => {
      if (!this.open) return;
      this.pad();
      // a polícia pisca: redesenha de vez em quando mesmo parado
      if (this.dirty || t - this.lastDraw > 250) this.draw(t);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  hide(): void {
    this.open = false;
    cancelAnimationFrame(this.raf);
    this.el.classList.add("hidden");
    this.pointers.clear();
    this.press = null;
  }

  // ------------------------------------------------------------ vista

  private me(): { x: number; z: number } {
    const p = this.game.vehicles.driven?.position ?? this.game.player.feet;
    return { x: p.x, z: p.z };
  }

  private sx(x: number): number {
    return this.w / 2 + (x - this.cx) * this.scale;
  }

  private sz(z: number): number {
    return this.h / 2 - (z - this.cz) * this.scale;
  }

  /** Ponto da tela para o mundo. */
  toWorld(px: number, py: number): { x: number; z: number } {
    return { x: this.cx + (px - this.w / 2) / this.scale, z: this.cz - (py - this.h / 2) / this.scale };
  }

  /** Ponto do mundo para a tela (testes). */
  toScreen(x: number, z: number): { x: number; y: number } {
    const r = this.canvas.getBoundingClientRect();
    return { x: r.left + this.sx(x), y: r.top + this.sz(z) };
  }

  /** Não deixa a vista sair da cidade: afastado de tudo, o mapa fica centrado. */
  private clampView(): void {
    const g = this.geo!.limits;
    this.scale = Math.max(this.fitScale, Math.min(MAX_SCALE, this.scale));
    const hw = this.w / 2 / this.scale;
    const hh = this.h / 2 / this.scale;
    const fit = (c: number, a: number, b: number, half: number) => (2 * half >= b - a ? (a + b) / 2 : Math.max(a + half, Math.min(b - half, c)));
    this.cx = fit(this.cx, g.x0, g.x1, hw);
    this.cz = fit(this.cz, g.z0, g.z1, hh);
  }

  private panBy(dx: number, dz: number): void {
    this.cx += dx;
    this.cz += dz;
    this.clampView();
    this.dirty = true;
  }

  private zoomAt(px: number, py: number, k: number): void {
    const before = this.toWorld(px, py);
    this.scale *= k;
    this.clampView();
    // o ponto debaixo do dedo/mouse fica no lugar
    const after = this.toWorld(px, py);
    this.cx += before.x - after.x;
    this.cz += before.z - after.z;
    this.clampView();
    this.dirty = true;
  }

  // ------------------------------------------------------------ destino

  private markAt(x: number, z: number): void {
    const wp = this.game.waypoint;
    // perto do destino que já existe: tira (como no clique em cima do alfinete)
    if (wp && Math.hypot(wp.x - x, wp.z - z) * this.scale < 16) this.game.setWaypoint(null);
    else this.game.setWaypoint({ x, z });
    this.dirty = true;
    this.updateText();
  }

  private action(act: string): void {
    if (act === "mais") this.zoomAt(this.w / 2, this.h / 2, 1.5);
    if (act === "menos") this.zoomAt(this.w / 2, this.h / 2, 1 / 1.5);
    if (act === "eu") {
      const me = this.me();
      this.cx = me.x;
      this.cz = me.z;
      this.clampView();
    }
    if (act === "tirar") this.game.setWaypoint(null);
    if (act === "voltar") this.game.resume();
    this.dirty = true;
    this.updateText();
  }

  private updateText(): void {
    const v = this.game.guideView;
    const p = this.el.querySelector<HTMLElement>(".mapa-destino")!;
    const fmt = (m: number) => (m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1).replace(".", ",")} km`);
    p.textContent = v ? `${v.dest.kind === "destino" ? "Destino marcado" : v.dest.kind === "alvo" ? `Missão: ${v.dest.label}` : `Próxima missão: ${v.dest.label}`} · ${fmt(v.remaining)} pelo caminho` : "Sem destino. Marque um ponto no mapa.";
    this.el.querySelector<HTMLElement>(".mapa-tirar, [data-mapa=tirar]")!.toggleAttribute("disabled", !this.game.waypoint);
    const touch = this.game.input.lastDevice === "touch";
    const pad = this.game.input.lastDevice === "gamepad";
    this.el.querySelector<HTMLElement>(".mapa-dica")!.textContent = pad
      ? "Analógico: mover · Gatilhos: aproximar · A: marcar destino · X: tirar · B: voltar"
      : touch
        ? "Toque: marcar destino · Arraste: mover · Pinça: aproximar"
        : "Clique: marcar destino (de novo no alfinete: tirar) · Arraste: mover · Roda: aproximar · M ou Esc: voltar";
    this.el.querySelector(".mapa-mira")!.classList.toggle("hidden", !this.cursorOn);
  }

  // ------------------------------------------------------------ toque e mouse

  private down(e: PointerEvent): void {
    this.canvas.setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.offsetX, y: e.offsetY });
    if (this.pointers.size === 1) this.press = { x: e.offsetX, y: e.offsetY, t: performance.now(), moved: 0 };
    else {
      this.press = null;
      const [a, b] = [...this.pointers.values()];
      this.pinch = Math.hypot(a!.x - b!.x, a!.y - b!.y);
    }
  }

  private move(e: PointerEvent): void {
    const prev = this.pointers.get(e.pointerId);
    if (!prev) return;
    const cur = { x: e.offsetX, y: e.offsetY };
    if (this.pointers.size === 1) {
      this.cx -= (cur.x - prev.x) / this.scale;
      this.cz += (cur.y - prev.y) / this.scale;
      this.clampView();
      if (this.press) this.press.moved += Math.hypot(cur.x - prev.x, cur.y - prev.y);
    }
    this.pointers.set(e.pointerId, cur);
    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      const d = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      if (this.pinch > 0) this.zoomAt((a!.x + b!.x) / 2, (a!.y + b!.y) / 2, d / this.pinch);
      this.pinch = d;
    }
    this.dirty = true;
  }

  private up(e: PointerEvent, cancel = false): void {
    this.pointers.delete(e.pointerId);
    const p = this.press;
    this.press = null;
    if (cancel || !p || this.pointers.size) return;
    // clique/toque curto e parado: marca o destino
    if (p.moved < 8 && performance.now() - p.t < 600) {
      const w = this.toWorld(e.offsetX, e.offsetY);
      this.markAt(w.x, w.z);
    }
  }

  // ------------------------------------------------------------ controle

  private pad(): void {
    const pad = navigator.getGamepads?.().find((p) => p && p.connected);
    if (!pad) return;
    const ax = pad.axes[0] ?? 0;
    const ay = pad.axes[1] ?? 0;
    const zoom = (pad.buttons[7]?.value ?? 0) - (pad.buttons[6]?.value ?? 0);
    const b = pad.buttons.map((x) => x.pressed);
    const edge = (i: number) => b[i] && !this.padPrev[i];
    if (Math.hypot(ax, ay) > 0.2 || Math.abs(zoom) > 0.1 || b.some(Boolean)) {
      if (!this.cursorOn) {
        this.cursorOn = true;
        this.updateText();
      }
    }
    if (Math.hypot(ax, ay) > 0.2) this.panBy((ax * 9) / this.scale, (-ay * 9) / this.scale);
    if (Math.abs(zoom) > 0.1) this.zoomAt(this.w / 2, this.h / 2, Math.exp(zoom * 0.04));
    if (edge(0)) this.markAt(this.cx, this.cz);
    if (edge(2)) {
      this.game.setWaypoint(null);
      this.updateText();
    }
    if (edge(1)) this.game.resume();
    this.padPrev = b;
  }

  // ------------------------------------------------------------ desenho

  private draw(t: number): void {
    this.lastDraw = t;
    this.dirty = false;
    const c = this.canvas;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.round(c.clientWidth * dpr);
    const H = Math.round(c.clientHeight * dpr);
    if (c.width !== W || c.height !== H) {
      c.width = W;
      c.height = H;
    }
    const g = c.getContext("2d")!;
    const geo = this.geo!;
    const game = this.game;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const k = this.scale;
    const sx = (x: number) => this.sx(x);
    const sz = (z: number) => this.sz(z);
    // terra
    g.fillStyle = "#1a221d";
    g.fillRect(0, 0, this.w, this.h);
    for (const a of geo.areas) {
      g.fillStyle = a.tint;
      g.fillRect(sx(a.x0), sz(a.z1), (a.x1 - a.x0) * k, (a.z1 - a.z0) * k);
    }
    // areia e mar
    const b = geo.beach;
    g.fillStyle = "rgba(232,213,174,0.28)";
    g.fillRect(sx(b.x0), sz(b.z0), (b.x1 - b.x0) * k, (b.z0 - b.z1) * k);
    g.fillStyle = "#0f5a63";
    g.beginPath();
    geo.sea.forEach(([x, z], i) => (i ? g.lineTo(sx(x), sz(z)) : g.moveTo(sx(x), sz(z))));
    g.closePath();
    g.fill();
    for (const lake of geo.lakes) {
      g.beginPath();
      lake.forEach(([x, z], i) => (i ? g.lineTo(sx(x), sz(z)) : g.moveTo(sx(x), sz(z))));
      g.closePath();
      g.fill();
    }
    // pedras (Pedra do Farol)
    g.fillStyle = "#4b4a40";
    for (const r of geo.rocks) {
      g.beginPath();
      g.arc(sx(r.x), sz(r.z), r.r * k, 0, Math.PI * 2);
      g.fill();
    }
    // ruas
    g.lineCap = "round";
    g.lineJoin = "round";
    const view = { x0: this.cx - this.w / 2 / k - 20, x1: this.cx + this.w / 2 / k + 20, z0: this.cz - this.h / 2 / k - 20, z1: this.cz + this.h / 2 / k + 20 };
    for (const [w, color] of [
      [9, "#f2d58a"],
      [6, "#d9c9a3"],
      [5, "#bfb397"],
    ] as const) {
      g.strokeStyle = color;
      g.lineWidth = Math.max(w === 9 ? 2.4 : 1.4, w * k);
      g.beginPath();
      for (const r of geo.roads) {
        if (r.w !== w) continue;
        const [x0, z0, x1, z1] = r.box;
        if (x1 < view.x0 || x0 > view.x1 || z1 < view.z0 || z0 > view.z1) continue;
        r.pts.forEach(([x, z], i) => (i ? g.lineTo(sx(x), sz(z)) : g.moveTo(sx(x), sz(z))));
      }
      g.stroke();
    }
    g.strokeStyle = "rgba(242,139,48,0.55)";
    for (const p of geo.paths) {
      g.lineWidth = Math.max(0.8, p.w * k);
      g.beginPath();
      p.pts.forEach(([x, z], i) => (i ? g.lineTo(sx(x), sz(z)) : g.moveTo(sx(x), sz(z))));
      g.stroke();
    }
    // rota do guia
    const v = game.guideView;
    if (v && v.pts.length > 1) {
      const color = GUIDE_COLOR[v.dest.kind];
      for (const [lw, st] of [
        [7, "rgba(16,21,18,0.9)"],
        [4, color],
      ] as const) {
        g.strokeStyle = st;
        g.lineWidth = lw;
        g.beginPath();
        v.pts.forEach((p, i) => (i ? g.lineTo(sx(p.x), sz(p.z)) : g.moveTo(sx(p.x), sz(p.z))));
        g.stroke();
      }
    }
    // nomes
    g.textAlign = "center";
    g.textBaseline = "middle";
    for (const l of geo.labels) {
      if (l.kind === "via" && k < 0.9) continue;
      // bairros e comunidades na letra de placa; ruas e lugares na de leitura
      if (l.kind === "bairro") g.font = `900 17px ${FONT_DISPLAY}`;
      else if (l.kind === "comunidade") g.font = `800 15px ${FONT_DISPLAY}`;
      else g.font = `${l.kind === "via" ? 600 : 700} ${l.kind === "via" ? 12 : 13}px ${FONT_TEXT}`;
      const text = l.kind === "bairro" ? l.text.toUpperCase() : l.text;
      g.lineWidth = 3;
      g.strokeStyle = "rgba(16,21,18,0.85)";
      g.strokeText(text, sx(l.x), sz(l.z));
      g.fillStyle = l.kind === "comunidade" ? "#f2a65a" : l.kind === "via" ? "#d9c9a3" : "#f4ead2";
      g.fillText(text, sx(l.x), sz(l.z));
    }
    // estabelecimentos
    const data = game.city.minimap();
    const r = k > 1.2 ? 9 : 7;
    g.font = `800 ${r + 3}px ${FONT_TEXT}`;
    // o esconderijo da história (o sítio) entra com o ícone dos esconderijos
    const hideout = game.story?.minimap().hideout ?? null;
    for (const p of hideout ? [...data.places, { ...hideout, kind: "esconderijo" }] : data.places) {
      const [letter, color] = PLACE_ICON[p.kind] ?? ["?", "#e8d5ae"];
      const x = sx(p.x);
      const y = sz(p.z);
      g.fillStyle = "rgba(16,21,18,0.9)";
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = color;
      g.lineWidth = 1.6;
      g.stroke();
      g.fillStyle = color;
      g.fillText(letter, x, y + 0.5);
    }
    // polícia piscando
    const blink = Math.floor(t / 250) % 2 === 0;
    g.fillStyle = blink ? "#e5533d" : "#2f6bff";
    for (const p of data.police) {
      g.beginPath();
      g.arc(sx(p.x), sz(p.z), 4, 0, Math.PI * 2);
      g.fill();
    }
    // helicóptero da polícia (v0.26.0)
    if (data.heli) {
      const hx = sx(data.heli.x);
      const hz = sz(data.heli.z);
      g.strokeStyle = "rgba(16,21,18,0.95)";
      g.lineWidth = 4;
      g.beginPath();
      g.arc(hx, hz, 8, 0, Math.PI * 2);
      g.stroke();
      g.strokeStyle = blink ? "#e5533d" : "#2f6bff";
      g.lineWidth = 2.4;
      g.stroke();
      const a = (t / 90) % Math.PI;
      g.strokeStyle = "#f4f1e8";
      g.lineWidth = 1.8;
      g.beginPath();
      for (const k of [a, a + Math.PI / 2]) {
        g.moveTo(hx - Math.cos(k) * 6, hz - Math.sin(k) * 6);
        g.lineTo(hx + Math.cos(k) * 6, hz + Math.sin(k) * 6);
      }
      g.stroke();
    }
    // história: contatos (losango) e alvo
    const story = game.story?.minimap() ?? null;
    for (const p of story?.contacts ?? []) diamond(g, sx(p.x), sz(p.z), 9);
    if (story?.target) {
      g.fillStyle = "#ffd12e";
      g.strokeStyle = "rgba(16,21,18,0.95)";
      g.lineWidth = 2.5;
      g.beginPath();
      g.arc(sx(story.target.x), sz(story.target.z), 8, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    }
    // online: os outros jogadores da sala, na cor de cada um, com o nome
    const friends = game.online?.markers() ?? [];
    if (friends.length) {
      g.font = `800 12px ${FONT_TEXT}`;
      const siren = performance.now() / 1000;
      for (const p of friends) {
        const x = sx(p.x);
        const y = sz(p.z);
        // polícia online: anel de sirene e as estrelas ao lado do nome
        const ring = sirenColor(p.wanted, siren);
        if (ring) {
          g.strokeStyle = ring;
          g.lineWidth = 3.5;
          g.beginPath();
          g.arc(x, y, 12, 0, Math.PI * 2);
          g.stroke();
        }
        g.fillStyle = p.color;
        g.strokeStyle = "rgba(16,21,18,0.95)";
        g.lineWidth = 2.5;
        g.beginPath();
        g.arc(x, y, 7, 0, Math.PI * 2);
        g.fill();
        g.stroke();
        const label = p.wanted > 0 ? `${p.name} ${starsLabel(p.wanted)}` : p.name;
        g.lineWidth = 3;
        g.strokeText(label, x, y - 15);
        g.fillText(label, x, y - 15);
      }
    }
    // destino marcado: alfinete
    const wp = game.waypoint;
    if (wp) pin(g, sx(wp.x), sz(wp.z));
    // jogador: seta para onde a câmera olha
    const me = this.me();
    const yaw = game.rig.yaw;
    g.save();
    g.translate(sx(me.x), sz(me.z));
    g.rotate(yaw);
    g.fillStyle = "#39b879";
    g.strokeStyle = "#fff";
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(0, -11);
    g.lineTo(8, 8);
    g.lineTo(0, 4);
    g.lineTo(-8, 8);
    g.closePath();
    g.fill();
    g.stroke();
    g.restore();
  }
}

/** Losango amarelo (contato com missão). */
export function diamond(g: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  g.fillStyle = "#ffd12e";
  g.strokeStyle = "rgba(16,21,18,0.95)";
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(x, y - s);
  g.lineTo(x + s * 0.78, y);
  g.lineTo(x, y + s);
  g.lineTo(x - s * 0.78, y);
  g.closePath();
  g.fill();
  g.stroke();
}

/** Alfinete do destino marcado (ponta embaixo, no ponto). */
export function pin(g: CanvasRenderingContext2D, x: number, y: number, s = 1): void {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.fillStyle = GUIDE_COLOR.destino;
  g.strokeStyle = "rgba(16,21,18,0.95)";
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(0, 0);
  g.bezierCurveTo(-3, -6, -9, -10, -9, -17);
  g.arc(0, -17, 9, Math.PI, 0);
  g.bezierCurveTo(9, -10, 3, -6, 0, 0);
  g.closePath();
  g.fill();
  g.stroke();
  g.fillStyle = "#fff";
  g.beginPath();
  g.arc(0, -17, 3.5, 0, Math.PI * 2);
  g.fill();
  g.restore();
}
