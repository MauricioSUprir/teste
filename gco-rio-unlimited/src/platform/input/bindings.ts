/** Ações abstratas do jogo. Teclado, controle e toque mapeiam para elas. */
export type Action = "jump" | "sprint" | "crouch" | "walk" | "camera" | "interact" | "pause" | "fire" | "aim" | "reload" | "weapon" | "map" | "climb" | "dive";

export interface Vec2 {
  x: number;
  y: number;
}

/** Teclas por `KeyboardEvent.code` (independe do layout, funciona em ABNT2). */
export const KEY_ACTIONS: Readonly<Record<string, Action>> = {
  Space: "jump",
  ShiftLeft: "sprint",
  ShiftRight: "sprint",
  KeyC: "crouch",
  ControlLeft: "crouch",
  KeyZ: "walk",
  KeyV: "camera",
  KeyE: "interact",
  KeyF: "interact",
  Enter: "interact",
  NumpadEnter: "interact",
  KeyP: "pause",
  Escape: "pause",
  KeyR: "reload",
  KeyQ: "weapon",
  KeyK: "fire",
  KeyM: "map",
};

/** Botões do mouse: esquerdo atira/soca, direito mira. */
export const MOUSE_ACTIONS: Readonly<Record<number, Action>> = { 0: "fire", 2: "aim" };

export const MOVE_KEYS: Readonly<Record<string, Vec2>> = {
  KeyW: { x: 0, y: 1 },
  ArrowUp: { x: 0, y: 1 },
  KeyS: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: -1 },
  KeyA: { x: -1, y: 0 },
  ArrowLeft: { x: -1, y: 0 },
  KeyD: { x: 1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
};

/** Botões do mapeamento "standard" da Gamepad API. */
export const PAD_ACTIONS: Readonly<Record<number, Action>> = {
  0: "jump", // A / Cruz
  1: "crouch", // B / Círculo
  2: "interact", // X / Quadrado
  3: "camera", // Y / Triângulo
  5: "sprint", // RB / R1
  10: "sprint", // L3
  11: "reload", // R3
  4: "weapon", // LB / L1
  6: "aim", // LT / L2 (a pé)
  7: "fire", // RT / R2 (a pé)
  9: "pause", // Start / Options
  8: "map", // Back / Select / Share
};

/** Zona morta radial com reescala, para o analógico não "derivar". */
export function applyDeadzone(v: Vec2, deadzone: number): Vec2 {
  const len = Math.hypot(v.x, v.y);
  if (len <= deadzone) return { x: 0, y: 0 };
  const scaled = Math.min(1, (len - deadzone) / (1 - deadzone));
  return { x: (v.x / len) * scaled, y: (v.y / len) * scaled };
}

/** Soma as fontes de movimento e limita o vetor ao círculo unitário. */
export function combineMove(...sources: Vec2[]): Vec2 {
  let x = 0;
  let y = 0;
  for (const s of sources) {
    x += s.x;
    y += s.y;
  }
  const len = Math.hypot(x, y);
  if (len > 1) {
    x /= len;
    y /= len;
  }
  return { x, y };
}

/** Movimento digital a partir das teclas pressionadas. */
export function keyboardMove(pressedCodes: Iterable<string>): Vec2 {
  let x = 0;
  let y = 0;
  const seen = new Set<string>();
  for (const code of pressedCodes) {
    const m = MOVE_KEYS[code];
    if (!m) continue;
    const key = `${m.x},${m.y}`;
    if (seen.has(key)) continue; // W e seta para cima juntos não dobram a velocidade
    seen.add(key);
    x += m.x;
    y += m.y;
  }
  return combineMove({ x, y });
}
