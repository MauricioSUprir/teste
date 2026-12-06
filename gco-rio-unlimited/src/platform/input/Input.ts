import {
  type Action,
  type Vec2,
  KEY_ACTIONS,
  MOVE_KEYS,
  MOUSE_ACTIONS,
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
  private readonly mouseHeld = new Set<Action>();
  /** Testes: aceita cliques sem o mouse capturado. */
  allowUnlockedMouse = false;
  private padMove: Vec2 = { x: 0, y: 0 };
  private padTriggers = 0;
  private touchMove: Vec2 = { x: 0, y: 0 };
  private lookX = 0;
  private lookY = 0;
  private padPrev: boolean[] = [];
  /** Menus (balcão das lojas, banco): números digitados, setas do controle. */
  private menuDigits: number[] = [];
  private menuNav = 0;
  private padStickY = 0;
  private readonly disposers: Array<() => void> = [];
  lastDevice: "keyboard" | "gamepad" | "touch" = "keyboard";

  /** Solta todas as teclas seguradas (o jogador abriu o chat: não sai andando sozinho). */
  releaseKeys(): void {
    this.keys.clear();
    this.mouseHeld.clear();
    this.pressed.clear();
  }

  constructor(private readonly canvas: HTMLCanvasElement) {
    const onKeyDown = (e: KeyboardEvent) => {
      // digitando (chat do online, nome): as teclas são do texto, não do jogo
      if (isTyping(e.target)) return;
      if (!this.enabled && e.code !== "Escape" && e.code !== "KeyP" && e.code !== "KeyM") return;
      const action = KEY_ACTIONS[e.code];
      if (action || MOVE_KEYS[e.code]) e.preventDefault();
      this.lastDevice = "keyboard";
      if (e.repeat) return;
      this.keys.add(e.code);
      if (action) this.pressed.add(action);
      const digit = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
      if (digit) this.menuDigits.push(Number(digit[1]));
    };
    const onKeyUp = (e: KeyboardEvent) => this.keys.delete(e.code);
    const onBlur = () => {
      this.keys.clear();
      this.mouseHeld.clear();
    };
    const onMouseMove = (e: MouseEvent) => {
      if (!this.enabled || document.pointerLockElement !== this.canvas) return;
      this.addLook(e.movementX * MOUSE_RAD_PER_PX, e.movementY * MOUSE_RAD_PER_PX);
    };
    // botões do mouse (só com o mouse capturado ou nos testes). Usa eventos de
    // ponteiro: o Babylon cancela o pointerdown no canvas e, com isso, o
    // navegador deixa de gerar o mousedown correspondente.
    // Lê o estado de todos os botões (e.buttons) em qualquer evento do mouse:
    // com um botão já segurado (ex.: mirando com o direito), apertar outro não
    // gera um novo pointerdown, só um pointermove (botões combinados).
    let prevButtons = 0;
    const onPointer = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const buttons = e.buttons;
      if (buttons === prevButtons) return;
      const usable = this.enabled && (document.pointerLockElement === this.canvas || this.allowUnlockedMouse);
      for (const [bit, action] of [[1, MOUSE_ACTIONS[0]], [2, MOUSE_ACTIONS[2]]] as const) {
        if (!action) continue;
        const down = (buttons & bit) !== 0;
        const was = (prevButtons & bit) !== 0;
        if (down && !was && usable) {
          this.mouseHeld.add(action);
          this.pressed.add(action);
          this.lastDevice = "keyboard";
        }
        if (!down) this.mouseHeld.delete(action);
      }
      prevButtons = buttons;
    };
    const onPointerDown = onPointer;
    const onPointerUp = onPointer;
    window.addEventListener("pointermove", onPointer, true);
    this.disposers.push(() => window.removeEventListener("pointermove", onPointer, true));
    const onContext = (e: Event) => e.preventDefault();
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("pointerup", onPointerUp, true);
    canvas.addEventListener("contextmenu", onContext);
    this.disposers.push(
      () => window.removeEventListener("pointerdown", onPointerDown, true),
      () => window.removeEventListener("pointerup", onPointerUp, true),
      () => canvas.removeEventListener("contextmenu", onContext),
    );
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
    // direcional (e analógico esquerdo) para cima/baixo: escolher num menu
    if (buttons[12] && !this.padPrev[12]) this.menuNav -= 1;
    if (buttons[13] && !this.padPrev[13]) this.menuNav += 1;
    const sy = move.y > 0.65 ? 1 : move.y < -0.65 ? -1 : 0;
    if (sy !== this.padStickY && sy !== 0) this.menuNav -= sy;
    this.padStickY = sy;
    buttons.forEach((down, i) => {
      const action = PAD_ACTIONS[i];
      if (!action) return;
      if (down) this.padHeld.add(action);
      if (down && !this.padPrev[i] && (this.enabled || action === "pause" || action === "map")) this.pressed.add(action);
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

  /**
   * Comandos do avião. Teclado: W/S manete, A/D inclina as asas, ↑/↓ nariz
   * (↑ sobe), ←/→ leme. Controle: analógico esquerdo asas e nariz (para cima
   * sobe), gatilhos manete. Toque: o direcional inclina as asas; para cima
   * acelera no chão e levanta o nariz (no chão, quando o avião tem velocidade:
   * decola sozinho); botões Subir (mais motor e nariz para cima) e Descer
   * (menos motor e nariz para baixo). Subindo pelo toque, vale a ajuda do
   * celular (`assist`): o avião sobe sem estolar.
   */
  getFlight(onGround: boolean): { throttle: number; pitch: number; roll: number; yaw: number; assist: boolean } {
    if (!this.enabled) return { throttle: 0, pitch: 0, roll: 0, yaw: 0, assist: false };
    const k = (code: string) => (this.keys.has(code) ? 1 : 0);
    const clamp = (v: number) => Math.max(-1, Math.min(1, v));
    const touchY = this.touchMove.y;
    const up = this.touchHeld.has("climb") ? 1 : 0;
    const down = this.touchHeld.has("dive") ? 1 : 0;
    const touchPitch = touchY + up - down;
    return {
      throttle: clamp(k("KeyW") - k("KeyS") + this.padTriggers + (onGround ? touchY : 0) + up - down),
      pitch: clamp(k("ArrowUp") - k("ArrowDown") + this.padMove.y + touchPitch),
      roll: clamp(k("KeyD") - k("KeyA") + this.padMove.x + this.touchMove.x),
      yaw: clamp(k("ArrowRight") - k("ArrowLeft")),
      assist: touchPitch > 0.05,
    };
  }

  isHeld(action: Action): boolean {
    if (!this.enabled) return false;
    if (this.touchHeld.has(action) || this.padHeld.has(action) || this.mouseHeld.has(action)) return true;
    for (const code of this.keys) if (KEY_ACTIONS[code] === action) return true;
    return false;
  }

  /** Retorna true uma única vez por toque na tecla/botão. */
  consumePressed(action: Action): boolean {
    const had = this.pressed.has(action);
    this.pressed.delete(action);
    return had;
  }

  /** Comandos de menu desde a última leitura (números 1–9 e passos para cima/baixo); zera. */
  takeMenu(): { digits: number[]; nav: number } {
    const out = { digits: this.menuDigits, nav: this.menuNav };
    this.menuDigits = [];
    this.menuNav = 0;
    return out;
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

/** O foco está num campo de texto (as teclas vão para ele). */
function isTyping(t: EventTarget | null): boolean {
  if (!t || typeof (t as HTMLElement).tagName !== "string") return false;
  const el = t as HTMLElement;
  return el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable;
}
