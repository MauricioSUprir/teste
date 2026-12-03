/**
 * Matemática do combate em funções puras (testáveis sem motor gráfico).
 * Pessoas são cápsulas verticais: pés em (x, y, z), altura h, raio r.
 */

export interface V3 {
  x: number;
  y: number;
  z: number;
}

export interface WeaponSpec {
  id: "punhos" | "pistola";
  name: string;
  damage: number;
  /** Multiplicador de dano na cabeça. */
  headMul: number;
  range: number;
  /** Tempo mínimo entre disparos/golpes (s). */
  cooldown: number;
  magazine: number;
  reloadTime: number;
  /** Abertura do erro de mira (rad) parado e mirando. */
  spread: number;
}

export const WEAPONS: Record<WeaponSpec["id"], WeaponSpec> = {
  punhos: { id: "punhos", name: "Punhos", damage: 14, headMul: 1.5, range: 1.5, cooldown: 0.5, magazine: 0, reloadTime: 0, spread: 0 },
  pistola: { id: "pistola", name: "Pistola", damage: 34, headMul: 3, range: 75, cooldown: 0.22, magazine: 12, reloadTime: 1.6, spread: 0.012 },
};

/**
 * Distância ao longo do raio até a cápsula, ou null se não acerta.
 * `dir` precisa estar normalizado.
 */
export function rayCapsule(origin: V3, dir: V3, feet: V3, height: number, radius: number, maxDist: number): number | null {
  // eixo da cápsula: a + s·ŷ, s ∈ [0, seg]
  const seg = Math.max(0, height - 2 * radius);
  const w0x = origin.x - feet.x;
  const w0y = origin.y - (feet.y + radius);
  const w0z = origin.z - feet.z;
  const dy = dir.y;
  const dw = dir.x * w0x + dir.y * w0y + dir.z * w0z;
  const denom = 1 - dy * dy;
  // pontos mais próximos entre o raio (t ≥ 0) e o eixo
  let s = denom > 1e-6 ? (w0y - dy * dw) / denom : w0y;
  s = Math.min(seg, Math.max(0, s));
  const t = Math.max(0, s * dy - dw);
  s = Math.min(seg, Math.max(0, w0y + t * dy));
  const px = w0x + dir.x * t;
  const py = w0y + dir.y * t - s;
  const pz = w0z + dir.z * t;
  const dist2 = px * px + py * py + pz * pz;
  if (dist2 > radius * radius) return null;
  const hit = Math.max(0, t - Math.sqrt(radius * radius - dist2));
  return hit <= maxDist ? hit : null;
}

/** Acertou a cabeça? (altura do ponto de impacto acima dos pés). */
export const isHeadshot = (hitY: number, feetY: number, height: number): boolean => hitY - feetY > height * 0.86;

/** Desvia a direção do tiro dentro de um cone (erro de mira). `u`, `v` em [0, 1). */
export function spreadDir(dir: V3, spread: number, u: number, v: number): V3 {
  // (sem espalhar o objeto: num Vector3 do Babylon x/y/z são acessores, não campos)
  if (spread <= 0) return { x: dir.x, y: dir.y, z: dir.z };
  // base ortonormal em volta da direção
  const up = Math.abs(dir.y) < 0.95 ? { x: 0, y: 1, z: 0 } : { x: 1, y: 0, z: 0 };
  const rx = up.y * dir.z - up.z * dir.y;
  const ry = up.z * dir.x - up.x * dir.z;
  const rz = up.x * dir.y - up.y * dir.x;
  const rl = Math.hypot(rx, ry, rz) || 1;
  const r = { x: rx / rl, y: ry / rl, z: rz / rl };
  const u2 = { x: dir.y * r.z - dir.z * r.y, y: dir.z * r.x - dir.x * r.z, z: dir.x * r.y - dir.y * r.x };
  const ang = spread * Math.sqrt(u);
  const phi = v * Math.PI * 2;
  const a = Math.tan(ang) * Math.cos(phi);
  const c = Math.tan(ang) * Math.sin(phi);
  const out = { x: dir.x + r.x * a + u2.x * c, y: dir.y + r.y * a + u2.y * c, z: dir.z + r.z * a + u2.z * c };
  const l = Math.hypot(out.x, out.y, out.z);
  return { x: out.x / l, y: out.y / l, z: out.z / l };
}

/** Dano de um disparo/golpe conforme a distância (pistola perde força longe). */
export function damageAt(w: WeaponSpec, dist: number, head: boolean): number {
  const falloff = w.id === "pistola" ? Math.max(0.55, 1 - Math.max(0, dist - 25) / 80) : 1;
  return Math.round(w.damage * falloff * (head ? w.headMul : 1));
}
