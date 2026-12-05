import type { Rng } from "../core/math";
import type { UmbrellaSpec } from "../world/orla/layout";
import { PRAIA, SHORE_SHIFT } from "../world/orla/praia";
import { coastRockAt } from "../world/orla/coastRocks";

/**
 * O que cada banhista está fazendo. Cada atividade tem lugar certo na praia:
 * deitado na toalha ou sentado na cadeira perto dos guarda-sóis, conversando
 * em roda, mexendo na areia perto da água, caminhando na areia molhada, em pé
 * dentro d'água ou nadando depois da arrebentação.
 */
export type BeachActivity = "deitado" | "cadeira" | "conversa" | "ajoelhado" | "caminhada" | "agua" | "nadando";

/** Peso de cada atividade no sorteio (praia de dia cheio). */
export const BEACH_WEIGHTS: ReadonlyArray<readonly [BeachActivity, number]> = [
  ["deitado", 20],
  ["cadeira", 14],
  ["conversa", 15],
  ["ajoelhado", 6],
  ["caminhada", 15],
  ["agua", 15],
  ["nadando", 15],
];

const S = SHORE_SHIFT;

/** Faixas de z de cada lugar (praia: 0 no calçadão, −82 na linha d'água desde a v0.23.0). */
export const BEACH_ZONES = {
  /** Areia seca, onde ficam toalhas e rodas de conversa (a faixa seca ficou 30 m maior). */
  dry: [-40 + S, -12],
  /** Perto da água (ajoelhado mexendo na areia). */
  wetEdge: [-46.5 + S, -43.5 + S],
  /** Areia molhada, por onde se caminha. */
  walk: [-49.5 + S, -46 + S],
  /** Em pé dentro d'água (pela canela/joelho). */
  water: [-60.5 + S, -55 + S],
  /** Nadando, depois da arrebentação. */
  swim: [-100 + S, -70 + S],
} as const;

export interface BeachSpot {
  activity: BeachActivity;
  x: number;
  z: number;
  yaw: number;
  /** Índice da cadeira ocupada (atividade "cadeira"). */
  chair?: number;
  /** Segunda pessoa da roda (conversa, água): ao lado, virada para a primeira. */
  partner?: { x: number; z: number; yaw: number };
  /** Caminhada: vai e volta entre estes dois x. */
  walk?: readonly [number, number];
}

export function pickActivity(rng: Rng): BeachActivity {
  const total = BEACH_WEIGHTS.reduce((s, [, w]) => s + w, 0);
  let r = rng.next() * total;
  for (const [a, w] of BEACH_WEIGHTS) {
    r -= w;
    if (r <= 0) return a;
  }
  return "conversa";
}

/**
 * Sorteio que equilibra a praia: favorece o que está faltando em relação aos
 * pesos (com poucas pessoas, o sorteio puro podia pôr quase todo mundo
 * fazendo a mesma coisa). `counts` é quantos já fazem cada atividade.
 */
export function pickActivityBalanced(rng: Rng, counts: Readonly<Partial<Record<BeachActivity, number>>>): BeachActivity {
  const totalW = BEACH_WEIGHTS.reduce((s, [, w]) => s + w, 0);
  let n = 1;
  for (const [a] of BEACH_WEIGHTS) n += counts[a] ?? 0;
  // o que mais falta para a proporção certa com mais uma pessoa; empate, sorteio.
  // Assim a praia vazia começa pela canga (o mais comum) e as primeiras
  // pessoas fazem coisas diferentes (no sorteio por peso, às vezes ninguém
  // deitava na canga com 6 pessoas na areia)
  let best = -Infinity;
  let ties: BeachActivity[] = [];
  for (const [a, w] of BEACH_WEIGHTS) {
    const s = (w / totalW) * n - (counts[a] ?? 0);
    if (s > best + 1e-9) {
      best = s;
      ties = [a];
    } else if (s > best - 1e-9) ties.push(a);
  }
  return ties.length ? rng.pick(ties) : "conversa";
}

const SEA_YAW = Math.PI; // virado para o mar (−z)

/**
 * Escolhe onde nasce um banhista, a uma distância do jogador entre `minD` e
 * `maxD` (longe o bastante para não aparecer na cara dele). Devolve null se
 * não achar lugar nesta tentativa.
 */
export function pickBeachSpot(
  rng: Rng,
  umbrellas: readonly UmbrellaSpec[],
  chairs: ReadonlyArray<{ x: number; z: number; faceYaw: number }>,
  chairTaken: ReadonlySet<number>,
  player: { x: number; z: number },
  minD: number,
  maxD: number,
  activity: BeachActivity = pickActivity(rng),
): BeachSpot | null {
  // de ponta a ponta da areia (longe das pedras das pontas)
  const L = PRAIA.half - 20;
  const ok = (x: number, z: number) => {
    const d = Math.hypot(x - player.x, z - player.z);
    // nem dentro das pedras das pontas (v0.24.0: elas têm colisão)
    return Math.abs(x) < L && d >= minD && d <= maxD && !coastRockAt(x, z, 1.5);
  };
  const alongX = () => Math.max(-L, Math.min(L, player.x + rng.range(-maxD, maxD)));
  const inZone = (zone: readonly [number, number]) => rng.range(zone[0], zone[1]);
  const facing = (x: number, z: number, yaw: number, gap: number) => {
    const px = x + Math.sin(yaw) * gap;
    const pz = z + Math.cos(yaw) * gap;
    return { x: px, z: pz, yaw: yaw + Math.PI };
  };
  for (let tries = 0; tries < 8; tries++) {
    switch (activity) {
      case "cadeira": {
        const i = rng.int(0, chairs.length - 1);
        const c = chairs[i];
        if (!c || chairTaken.has(i) || !ok(c.x, c.z)) continue;
        return { activity, x: c.x, z: c.z, yaw: c.faceYaw, chair: i };
      }
      case "deitado":
      case "conversa": {
        // perto de um guarda-sol (sombra) ou solto na areia
        let x: number;
        let z: number;
        if (umbrellas.length && rng.chance(0.65)) {
          const u = rng.pick(umbrellas);
          const a = rng.range(0, Math.PI * 2);
          const r = rng.range(1.5, 2.8);
          x = u.x + Math.cos(a) * r;
          z = u.z + Math.sin(a) * r;
        } else {
          x = alongX();
          z = inZone(BEACH_ZONES.dry);
        }
        if (!ok(x, z)) continue;
        if (activity === "deitado") return { activity, x, z, yaw: rng.range(0, Math.PI * 2) };
        const yaw = rng.range(0, Math.PI * 2);
        return { activity, x, z, yaw, partner: facing(x, z, yaw, rng.range(1, 1.4)) };
      }
      case "ajoelhado": {
        const x = alongX();
        const z = inZone(BEACH_ZONES.wetEdge);
        if (!ok(x, z)) continue;
        return { activity, x, z, yaw: SEA_YAW + rng.range(-0.8, 0.8) };
      }
      case "caminhada": {
        const x = alongX();
        const z = inZone(BEACH_ZONES.walk);
        if (!ok(x, z)) continue;
        const span = rng.range(15, 40);
        const x0 = Math.max(-L, x - span);
        const x1 = Math.min(L, x + span);
        return { activity, x, z, yaw: rng.chance(0.5) ? Math.PI / 2 : -Math.PI / 2, walk: [x0, x1] };
      }
      case "agua": {
        const x = alongX();
        const z = inZone(BEACH_ZONES.water);
        if (!ok(x, z)) continue;
        const yaw = SEA_YAW + rng.range(-1.2, 1.2);
        return rng.chance(0.6) ? { activity, x, z, yaw, partner: facing(x, z, yaw, rng.range(1, 1.5)) } : { activity, x, z, yaw };
      }
      case "nadando": {
        const x = alongX();
        const z = inZone(BEACH_ZONES.swim);
        if (!ok(x, z)) continue;
        return { activity, x, z, yaw: rng.range(0, Math.PI * 2) };
      }
    }
  }
  return null;
}
