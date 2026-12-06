import type { Input } from "../platform/input/Input";
import type { Action } from "../platform/input/bindings";

const RADIUS = 56;

/** Controles de toque: analógico virtual (esquerda), arrastar para olhar (direita) e botões. */
export class TouchControls {
  readonly el: HTMLDivElement;
  private joyId: number | null = null;
  private lookId: number | null = null;
  private origin = { x: 0, y: 0 };
  private last = { x: 0, y: 0 };
  private readonly base: HTMLDivElement;
  private readonly knob: HTMLDivElement;
  readonly interactBtn: HTMLButtonElement;

  private driving = false;

  /** Dirigindo: os botões viram Sair / Freio de mão e somem os que não servem no carro. */
  setDriving(on: boolean): void {
    if (on === this.driving) return;
    this.driving = on;
    this.el.classList.toggle("driving", on);
    this.interactBtn.querySelector("span")!.textContent = on ? "Sair" : "Usar";
    const jump = this.el.querySelector<HTMLButtonElement>('[data-a="jump"] span');
    if (jump) jump.textContent = on ? "Freio" : "Pular";
    if (on) this.interactBtn.classList.add("ready");
  }

  private flying = false;

  /** Pilotando um avião: aparecem Subir e Descer (v0.33.1). */
  setFlying(on: boolean): void {
    if (on === this.flying) return;
    this.flying = on;
    this.el.classList.toggle("flying", on);
    if (!on) {
      this.input.setTouchHeld("climb", false);
      this.input.setTouchHeld("dive", false);
    }
  }

  constructor(parent: HTMLElement, private readonly input: Input, onPause: () => void) {
    this.el = document.createElement("div");
    this.el.id = "touch";
    // Botões redondos em posições fixas (cada um com a sua; nenhum depende do
    // outro para se posicionar, então apertar, esconder ou trocar o texto de um
    // não mexe nos demais).
    const b = (a: string, cls: string, label: string, icon: string, hold = "") =>
      `<button class="tbtn ${cls}" data-a="${a}"${hold ? ` data-hold="${hold}"` : ""} aria-label="${label}">${icon}<span>${label}</span></button>`;
    this.el.innerHTML = `
      <div class="joy-zone"></div>
      <div class="look-zone"></div>
      <div class="joy-base"><div class="joy-knob"></div></div>
      <button class="tbtn t-pause" aria-label="Pausar">${ICONS.pause}</button>
      <div class="tbtns">
        ${b("jump", "t-jump", "Pular", ICONS.jump + ICONS.brake)}
        ${b("fire", "t-fire", "Atirar", ICONS.fire, "2")}
        ${b("sprint", "t-sprint", "Correr", ICONS.sprint, "1")}
        ${b("interact", "t-use", "Usar", ICONS.use + ICONS.exit)}
        ${b("weapon", "t-weapon", "Arma", ICONS.weapon)}
        ${b("crouch", "t-crouch", "Agachar", ICONS.crouch)}
        ${b("camera", "t-camera", "Câmera", ICONS.camera)}
        ${b("climb", "t-climb", "Subir", ICONS.climb, "1")}
        ${b("dive", "t-dive", "Descer", ICONS.dive, "1")}
      </div>`;
    parent.appendChild(this.el);
    this.base = this.el.querySelector(".joy-base")!;
    this.knob = this.el.querySelector(".joy-knob")!;
    this.interactBtn = this.el.querySelector(".t-use")!;

    const joy = this.el.querySelector<HTMLDivElement>(".joy-zone")!;
    joy.addEventListener("pointerdown", (e) => {
      if (this.joyId !== null) return;
      this.joyId = e.pointerId;
      capture(joy, e.pointerId);
      this.origin = { x: e.clientX, y: e.clientY };
      this.base.style.transform = `translate(${e.clientX - RADIUS}px, ${e.clientY - RADIUS}px)`;
      this.base.classList.add("on");
      this.moveKnob(0, 0);
      e.preventDefault();
    });
    joy.addEventListener("pointermove", (e) => {
      if (e.pointerId !== this.joyId) return;
      let dx = e.clientX - this.origin.x;
      let dy = e.clientY - this.origin.y;
      const len = Math.hypot(dx, dy);
      if (len > RADIUS) {
        dx = (dx / len) * RADIUS;
        dy = (dy / len) * RADIUS;
      }
      this.moveKnob(dx, dy);
      this.input.setTouchMove({ x: dx / RADIUS, y: -dy / RADIUS });
    });
    const endJoy = (e: PointerEvent) => {
      if (e.pointerId !== this.joyId) return;
      this.joyId = null;
      this.base.classList.remove("on");
      this.input.setTouchMove({ x: 0, y: 0 });
    };
    joy.addEventListener("pointerup", endJoy);
    joy.addEventListener("pointercancel", endJoy);

    const look = this.el.querySelector<HTMLDivElement>(".look-zone")!;
    look.addEventListener("pointerdown", (e) => {
      if (this.lookId !== null) return;
      this.lookId = e.pointerId;
      capture(look, e.pointerId);
      this.last = { x: e.clientX, y: e.clientY };
      e.preventDefault();
    });
    look.addEventListener("pointermove", (e) => {
      if (e.pointerId !== this.lookId) return;
      this.input.addTouchLook(e.clientX - this.last.x, e.clientY - this.last.y);
      this.last = { x: e.clientX, y: e.clientY };
    });
    const endLook = (e: PointerEvent) => {
      if (e.pointerId === this.lookId) this.lookId = null;
    };
    look.addEventListener("pointerup", endLook);
    look.addEventListener("pointercancel", endLook);

    for (const btn of this.el.querySelectorAll<HTMLButtonElement>("[data-a]")) {
      const action = btn.dataset.a as Action;
      // data-hold: "1" = segurar; "2" = toque e segurar (atirar: toca = dispara, segura = mira)
      const hold = btn.dataset.hold === "1" || btn.dataset.hold === "2";
      const both = btn.dataset.hold === "2";
      let finger: number | null = null;
      btn.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        if (finger !== null) return;
        finger = e.pointerId;
        // o dedo fica preso ao botão: escorregar um pouco não solta o "segurar"
        capture(btn, e.pointerId);
        btn.classList.add("pressed");
        if (hold) this.input.setTouchHeld(action, true);
        if (!hold || both) this.input.pressAction(action);
      });
      const up = (e: PointerEvent) => {
        if (e.pointerId !== finger) return;
        finger = null;
        btn.classList.remove("pressed");
        if (hold) this.input.setTouchHeld(action, false);
      };
      btn.addEventListener("pointerup", up);
      btn.addEventListener("pointercancel", up);
      btn.addEventListener("lostpointercapture", up);
      btn.addEventListener("contextmenu", (e) => e.preventDefault());
    }
    this.el.querySelector(".t-pause")!.addEventListener("click", onPause);
  }

  setVisible(v: boolean): void {
    this.el.classList.toggle("hidden", !v);
  }

  setInteractAvailable(v: boolean): void {
    this.interactBtn.classList.toggle("ready", v);
  }

  private moveKnob(dx: number, dy: number): void {
    this.knob.style.transform = `translate(${dx}px, ${dy}px)`;
  }
}

/** Captura o dedo no elemento (alguns navegadores recusam; seguimos sem captura). */
function capture(el: HTMLElement, pointerId: number): void {
  try {
    el.setPointerCapture(pointerId);
  } catch {
    /* sem captura */
  }
}

/** Ícones dos botões (desenho próprio, traço na cor do texto). */
const svg = (body: string, cls = "") =>
  `<svg class="ic${cls ? " " + cls : ""}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const ICONS = {
  pause: svg('<path d="M9 5v14M15 5v14"/>'),
  jump: svg('<path d="M12 18V5M6.5 10.5 12 5l5.5 5.5M5 21h14"/>', "on-foot"),
  brake: svg('<circle cx="12" cy="12" r="8.5"/><path d="M10 16.5V7.5h3a2.5 2.5 0 0 1 0 5h-3"/>', "in-car"),
  fire: svg('<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>'),
  sprint: svg('<path d="M5 6l6 6-6 6M12 6l6 6-6 6"/>'),
  climb: svg('<path d="M3 17 10 11l3 3 8-8"/><path d="M15 6h6v6"/>'),
  dive: svg('<path d="M3 7l7 6 3-3 8 8"/><path d="M15 18h6v-6"/>'),
  use: svg('<path d="M8 13V6.5a1.5 1.5 0 0 1 3 0V12M11 11.5V5a1.5 1.5 0 0 1 3 0v6.5M14 11.5V7a1.5 1.5 0 0 1 3 0v6.5c0 4-2.5 7-6 7-2.4 0-3.8-1-5-3l-2.2-3.7a1.5 1.5 0 0 1 2.5-1.6L8 13"/>', "on-foot"),
  exit: svg('<path d="M14 4H6v16h8M10 12h11M17.5 8.5 21 12l-3.5 3.5"/>', "in-car"),
  weapon: svg('<path d="M3 8.5h15.5l1.5 1.5v2h-6.5l-1 2.2h-2.6L9 19H5.4l1.2-6.5H3z" fill="currentColor" stroke-width="1.2"/>'),
  crouch: svg('<path d="M12 4v10M7 9.5 12 14.5 17 9.5M5 20h14"/>'),
  camera: svg('<rect x="2.5" y="7" width="13" height="10" rx="2"/><path d="M15.5 10.5 21.5 7.5v9l-6-3"/>'),
};
