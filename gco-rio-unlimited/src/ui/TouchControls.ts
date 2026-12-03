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

  /** Dirigindo: os botões viram Sair / Freio de mão e somem os que não servem no carro. */
  setDriving(on: boolean): void {
    this.el.classList.toggle("driving", on);
    this.interactBtn.textContent = on ? "Sair" : "Usar";
    const jump = this.el.querySelector<HTMLButtonElement>('[data-a="jump"]');
    if (jump) jump.textContent = on ? "Freio de mão" : "Pular";
    if (on) this.interactBtn.classList.add("ready");
  }

  constructor(parent: HTMLElement, private readonly input: Input, onPause: () => void) {
    this.el = document.createElement("div");
    this.el.id = "touch";
    this.el.innerHTML = `
      <div class="joy-zone"></div>
      <div class="look-zone"></div>
      <div class="joy-base"><div class="joy-knob"></div></div>
      <button class="tbtn t-pause" aria-label="Pausar">II</button>
      <div class="tbtns">
        <button class="tbtn t-use" data-a="interact">Usar</button>
        <button class="tbtn" data-a="camera">Câmera</button>
        <button class="tbtn" data-a="crouch">Agachar</button>
        <button class="tbtn" data-a="sprint" data-hold="1">Correr</button>
        <button class="tbtn t-big" data-a="jump">Pular</button>
        <button class="tbtn t-fire" data-a="fire" data-hold="2">Atirar</button>
        <button class="tbtn" data-a="weapon">Arma</button>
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
      btn.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        btn.classList.add("down");
        if (hold) this.input.setTouchHeld(action, true);
        if (!hold || both) this.input.pressAction(action);
      });
      const up = () => {
        btn.classList.remove("down");
        if (hold) this.input.setTouchHeld(action, false);
      };
      btn.addEventListener("pointerup", up);
      btn.addEventListener("pointercancel", up);
      btn.addEventListener("pointerleave", up);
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
