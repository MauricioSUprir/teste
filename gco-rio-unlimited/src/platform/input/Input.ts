import {
  type Action,
  type Vec2,
  KEY_ACTIONS,
  MOVE_KEYS,
  PAD_ACTIONS,
  applyDeadzone,
  combineMove,
  keyboardMove,
} from "./bindings";

const MOUSE_RAD_PER_PX = 0.0022;
const PAD_LOOK_RAD_PER_S = 2.8;
const TOUCH_RAD_PER_PX = 0.0055;

/**
 * Entrada unificada: teclado + mouse, controle (Gamepad API) e toque.
 * Os sistemas do jogo só enxergam ações e vetores, nunca teclas.
 */
export class Input {
  sensitivity = 1;
  invertY = false;
  enabled = false;

  private readonly keys = new Set<string>();
  private readonly pressed = new Set<Action>();
  private readonly touchHeld = new Set<Action>();
  private readonly padHeld = new Set<Action>();
  private padMove: Vec2 = { x: 0, y: 0 };
  private padTriggers = 0;
  private touchMove: Vec2 = { x: 0, y: 0 };
  private lookX = 0;
  private lookY = 0;
  private padPrev: boolean[] = [];
  private readonly disposers: Array<() => void> = [];
  lastDevice: "keyboard" | "gamepad" | "touch" = "keyboard";

  constructor(private readonly canvas: HTMLCanvasElement) {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!this.enabled && e.code !== "Escape" && e.code !== "KeyP") return;
      const action = KEY_ACTIONS[e.code];
      if (action || MOVE_KEYS[e.code]) e.preventDefault();
      this.lastDevice = "keyboard";
      if (e.repeat) return;
      this.keys.add(e.code);
      if (action) this.pressed.add(action);
    };
    const onKeyUp = (e: KeyboardEvent) => this.keys.delete(e.code);
    const onBlur = () => this.keys.clear();
    const onMouseMove = (e: MouseEvent) => {
      if (!this.enabled || document.pointerLockElement !== this.canvas) return;
      this.addLook(e.movementX * MOUSE_RAD_PER_PX, e.movementY * MOUSE_RAD_PER_PX);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    document.addEventListener("mousemove", onMouseMove);
    this.disposers.push(
      () => window.removeEventListener("keydown", onKeyDown),
      () => window.removeEventListener("keyup", onKeyUp),
      () => window.removeEventListener("blur", onBlur),
      () => document.removeEventListener("mousemove", onMouseMove),
    );
  }

  /** Lê o controle. Chamado uma vez por quadro. */
  poll(dt: number): void {
    const pads = navigator.getGamepads?.() ?? [];
    const pad = [...pads].find((p): p is Gamepad => !!p && p.connected);
    this.padHeld.clear();
    if (!pad) {
      this.padMove = { x: 0, y: 0 };
      this.padTriggers = 0;
      return;
    }
    const move = applyDeadzone({ x: pad.axes[0] ?? 0, y: -(pad.axes[1] ?? 0) }, 0.18);
    const look = applyDeadzone({ x: pad.axes[2] ?? 0, y: pad.axes[3] ?? 0 }, 0.15);
    this.padMove = move;
    const buttons = pad.buttons.map((b) => b.pressed);
    // gatilhos analógicos (RT acelera, LT freia/ré) para o carro
    this.padTriggers = (pad.buttons[7]?.value ?? 0) - (pad.buttons[6]?.value ?? 0);
    if (move.x || move.y || look.x || look.y || buttons.some(Boolean)) this.lastDevice = "gamepad";
    if (this.enabled) {
      // curva quadrática: precisão em movimentos pequenos
      const k = PAD_LOOK_RAD_PER_S * dt;
      this.addLook(look.x * Math.abs(look.x) * k, look.y * Math.abs(look.y) * k);
    }
    buttons.forEach((down, i) => {
      const action = PAD_ACTIONS[i];
      if (!action) return;
      if (down) this.padHeld.add(action);
      if (down && !this.padPrev[i] && (this.enabled || action === "pause")) this.pressed.add(action);
    });
    this.padPrev = buttons;
  }

  // ---- usado pelos controles de toque ----
  setTouchMove(v: Vec2): void {
    this.touchMove = v;
    this.lastDevice = "touch";
  }
  addTouchLook(dxPx: number, dyPx: number): void {
    this.addLook(dxPx * TOUCH_RAD_PER_PX, dyPx * TOUCH_RAD_PER_PX);
    this.lastDevice = "touch";
  }
  setTouchHeld(action: Action, held: boolean): void {
    if (held) this.touchHeld.add(action);
    else this.touchHeld.delete(action);
  }
  pressAction(action: Action): void {
    this.pressed.add(action);
  }

  // ---- consultas dos sistemas ----
  getMove(): Vec2 {
    if (!this.enabled) return { x: 0, y: 0 };
    return combineMove(keyboardMove(this.keys), this.padMove, this.touchMove);
  }

  /**
   * Comandos do carro, sem normalizar a diagonal (acelerar e virar juntos
   * valem 100% cada). Controle: gatilho direito acelera, esquerdo freia, e o
   * analógico também serve.
   */
  getDrive(): { throttle: number; steer: number } {
    if (!this.enabled) return { throttle: 0, steer: 0 };
    let throttle = 0;
    let steer = 0;
    for (const code of this.keys) {
      const m = MOVE_KEYS[code];
      if (!m) continue;
      if (m.y) throttle = m.y;
      if (m.x) steer = m.x;
    }
    // W e S juntos: S (freio) vence
    if (this.keys.has("KeyS") || this.keys.has("ArrowDown")) throttle = -1;
    const clamp = (v: number) => Math.max(-1, Math.min(1, v));
    throttle = clamp(throttle + this.padMove.y + this.padTriggers + this.touchMove.y);
    steer = clamp(steer + this.padMove.x + this.touchMove.x);
    return { throttle, steer };
  }

  isHeld(action: Action): boolean {
    if (!this.enabled) return false;
    if (this.touchHeld.has(action) || this.padHeld.has(action)) return true;
    for (const code of this.keys) if (KEY_ACTIONS[code] === action) return true;
    return false;
  }

  /** Retorna true uma única vez por toque na tecla/botão. */
  consumePressed(action: Action): boolean {
    const had = this.pressed.has(action);
    this.pressed.delete(action);
    return had;
  }

  /** Retorna o giro de câmera acumulado (radianos) e zera o acumulador. */
  takeLook(): Vec2 {
    const out = { x: this.lookX * this.sensitivity, y: this.lookY * this.sensitivity * (this.invertY ? -1 : 1) };
    this.lookX = 0;
    this.lookY = 0;
    return out;
  }

  clearTransient(): void {
    this.pressed.clear();
    this.keys.clear();
    this.touchHeld.clear();
    this.touchMove = { x: 0, y: 0 };
    this.lookX = 0;
    this.lookY = 0;
  }

  private addLook(dx: number, dy: number): void {
    this.lookX += dx;
    this.lookY += dy;
  }

  dispose(): void {
    for (const d of this.disposers) d();
  }
}
