import { createRng } from "../../core/math";

/**
 * Miudezas da calçada (passe visual, v0.29.0): lixeira, sacos de lixo e
 * bueiro junto aos postes. A rua de verdade tem isso a cada poucos metros; sem
 * elas a calçada parece de maquete. Função pura: só posições.
 *
 * Só nos postes com calçada (na via expressa e nas estradas o poste fica no
 * acostamento, sem lixeira). O braço do poste aponta para a rua: o bueiro fica
 * no asfalto, na sarjeta em frente; a lixeira e os sacos, na calçada, um de
 * cada lado do poste.
 */

/** Um poste: pé, chão do asfalto e para onde o braço aponta (yaw, frente = (sin, cos)). */
export interface ClutterPole {
  x: number;
  y: number;
  z: number;
  ground: number;
  rotY: number;
}

export interface ClutterItem {
  x: number;
  y: number;
  z: number;
  /** Giro em volta do eixo vertical. */
  rotY: number;
  /** Tamanho (1 = padrão). */
  scale: number;
  /** Variação de cor (0 a 1). */
  tone: number;
}

export interface StreetClutter {
  bins: ClutterItem[];
  bags: ClutterItem[];
  drains: ClutterItem[];
}

/** Calçada: o pé do poste fica acima do asfalto (meio-fio). */
const CURB_MIN = 0.08;
/** Distância do poste até o bueiro (para a rua) e até a lixeira (ao lado). */
export const CLUTTER_OFFSETS = { drain: 1.0, bin: 0.75, bags: 1.0 } as const;

export function streetClutter(poles: readonly ClutterPole[], seed: number): StreetClutter {
  const rng = createRng(seed);
  const out: StreetClutter = { bins: [], bags: [], drains: [] };
  for (const p of poles) {
    // sorteios sempre na mesma quantidade por poste: um poste não muda o vizinho
    const r = [rng.next(), rng.next(), rng.next(), rng.next(), rng.next(), rng.next()];
    if (p.y - p.ground < CURB_MIN) continue;
    const fx = Math.sin(p.rotY);
    const fz = Math.cos(p.rotY);
    // ao longo da rua
    const lx = fz;
    const lz = -fx;
    if (r[0]! < 0.75) {
      const d = CLUTTER_OFFSETS.drain;
      out.drains.push({ x: p.x + fx * d, y: p.ground + 0.012, z: p.z + fz * d, rotY: p.rotY, scale: 1, tone: r[1]! });
    }
    const side = r[2]! < 0.5 ? 1 : -1;
    if (r[3]! < 0.55) {
      const d = CLUTTER_OFFSETS.bin;
      out.bins.push({ x: p.x + lx * d * side, y: p.y, z: p.z + lz * d * side, rotY: p.rotY, scale: 1, tone: r[1]! });
    }
    if (r[4]! < 0.3) {
      // monte de 2 a 4 sacos do outro lado do poste, um pouco para dentro da calçada
      const n = 2 + Math.floor(r[5]! * 3);
      const cx = p.x - lx * CLUTTER_OFFSETS.bags * side - fx * 0.35;
      const cz = p.z - lz * CLUTTER_OFFSETS.bags * side - fz * 0.35;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + r[5]! * 6;
        const k = i === 0 ? 0 : 0.32;
        const s = 0.75 + ((i * 0.37 + r[1]!) % 1) * 0.5;
        out.bags.push({ x: cx + Math.cos(a) * k, y: p.y, z: cz + Math.sin(a) * k, rotY: a, scale: s, tone: (r[5]! + i * 0.29) % 1 });
      }
    }
  }
  return out;
}
