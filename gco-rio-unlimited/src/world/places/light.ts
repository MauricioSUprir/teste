import { FLOOR_Y, type PlaceSpec, footprint } from "./places";

/**
 * Luz dos interiores "assada" nos vértices (função pura).
 *
 * Cada luminária do teto deixa uma mancha de luz no piso e nas paredes; os
 * cantos, a base das paredes e o chão debaixo dos móveis ficam um pouco mais
 * escuros (sombra de contato) e perto da vitrine entra claridade da rua. O
 * resultado multiplica a cor de cada vértice, e o material dos interiores não
 * usa luz em tempo real: o mesmo visual em todos os perfis, sem custo.
 *
 * Coordenadas locais da sala: (u, y, v), com y absoluto (o piso fica em
 * FLOOR_Y e o teto em room.h).
 */
export type Baker = (u: number, y: number, v: number, nx: number, ny: number, nz: number) => [number, number, number];

/** Brilho de cada luminária (ajustado para o piso ficar perto de 0,85 entre elas). */
export const LAMP_POWER = 2.4;
/** Luz que sobra em qualquer canto (rebatida pelas paredes). */
const AMBIENT = 0.3;
/** Claridade que entra pela vitrine (cai com a distância até ela). */
const WINDOW_FILL = 0.22;
/** Teto: nunca mais claro do que isso (as luminárias apontam para baixo). */
const MAX = 1.22;

export function lampHeight(p: PlaceSpec): number {
  return p.room.h - (p.lamp.style === "pendente" ? 0.9 : 0.06);
}

export function createBaker(p: PlaceSpec): Baker {
  const r = p.room;
  const ly = lampHeight(p);
  const lamps = p.lamp.spots.map((s) => [s.u, ly, s.v] as const);
  const tint = p.lamp.color;
  const ceiling = r.h;
  // peças que tocam o chão escurecem o piso em volta (sombra de contato)
  const solids = p.modules.filter((m) => m.y < 0.5 && m.h > 0.3).map((m) => ({ f: footprint(m), k: m.solid ? 0.55 : 0.3 }));

  return (u, y, v, nx, ny, nz) => {
    // ---- luminárias ----
    let direct = 0;
    for (const L of lamps) {
      const dx = u - L[0];
      const dy = y - L[1];
      const dz = v - L[2];
      const d2 = dx * dx + dy * dy + dz * dz;
      const d = Math.sqrt(d2) || 1e-3;
      // emite sobretudo para baixo, com um pouco para os lados
      const down = Math.max(0, -dy / d);
      const emit = 0.22 + 0.78 * down;
      // a superfície recebe se estiver virada para a luminária
      const ndl = Math.max(0, -(nx * dx + ny * dy + nz * dz) / d);
      direct += (LAMP_POWER * emit * ndl) / (d2 + 0.6);
    }

    // ---- claridade da vitrine e luz rebatida ----
    const fromGlass = Math.max(0, v - r.v0);
    let fill = WINDOW_FILL * Math.exp(-fromGlass / 1.8);
    let amb = AMBIENT;
    if (ny < -0.7) amb += 0.3; // teto recebe a luz rebatida do piso e das paredes
    if (ny > 0.7) fill *= 0.7;

    // ---- sombra de contato ----
    let ao = 1;
    const du0 = Math.max(0, u - r.u0);
    const du1 = Math.max(0, r.u1 - u);
    const dv1 = Math.max(0, r.v1 - v);
    const hy = Math.max(0, y - FLOOR_Y);
    const hc = Math.max(0, ceiling - y);
    const near = (dist: number, k: number, fall: number) => 1 - k * Math.exp(-dist / fall);
    if (ny > 0.7 && hy < 0.05) {
      // piso: cantos com as paredes e debaixo dos móveis
      ao *= near(du0, 0.32, 0.38) * near(du1, 0.32, 0.38) * near(dv1, 0.32, 0.38) * near(fromGlass, 0.12, 0.3);
      for (const s of solids) {
        const ex = Math.max(s.f.u0 - u, 0, u - s.f.u1);
        const ez = Math.max(s.f.v0 - v, 0, v - s.f.v1);
        ao *= near(Math.hypot(ex, ez), s.k, 0.22);
      }
    } else if (ny < -0.7 && hc < 0.05) {
      // teto: escurece perto das paredes
      ao *= near(Math.min(du0, du1, dv1), 0.28, 0.45);
    } else {
      if (ny < -0.7) ao *= 0.5; // face de baixo de um móvel
      // pé das paredes e dos móveis, encontro com o teto
      ao *= near(hy, 0.3, 0.32) * near(hc, 0.2, 0.3);
      // cantos entre paredes
      if (Math.abs(nx) > 0.7) ao *= near(Math.min(dv1, fromGlass + 0.4), 0.22, 0.35);
      else if (Math.abs(nz) > 0.7) ao *= near(Math.min(du0, du1), 0.22, 0.35);
    }

    const k = ao;
    const r0 = Math.min(MAX, (amb + fill) * k + direct * k * tint[0]);
    const g0 = Math.min(MAX, (amb + fill) * k + direct * k * tint[1]);
    const b0 = Math.min(MAX, (amb + fill * 1.05) * k + direct * k * tint[2]);
    return [r0, g0, b0];
  };
}
