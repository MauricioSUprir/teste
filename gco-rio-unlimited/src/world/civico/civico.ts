/**
 * Prédios públicos (v0.11.0): hospitais, delegacias e o presídio. Dados puros,
 * testados em Node.
 *
 * - Quem cai ferido acorda no hospital mais perto de onde caiu.
 * - Quem é preso com alerta baixo vai para a delegacia mais perto e paga a
 *   fiança; com alerta alto (3 estrelas ou mais) vai para o presídio.
 *
 * Os lotes vêm dos bairros (bairros.ts, CIVIC_PLANS) e da cidade em grade
 * (variedade.ts, CITY_CIVIC). Cada um traz o ponto de saída: o pátio ou a
 * calçada em frente à porta, de costas para o prédio.
 */
import type { CivicExit, CivicKind, Lot } from "../regiao/bairros";

export type { CivicExit, CivicKind };

export interface CivicSite {
  id: string;
  kind: CivicKind;
  name: string;
  /** "cidade" ou o bairro novo. */
  district: Lot["district"];
  /** Centro da planta, para onde a fachada olha (yaw), frente e fundo (m). */
  x: number;
  z: number;
  yaw: number;
  w: number;
  d: number;
  /** Piso da entrada. */
  y: number;
  /** Chão do terreno no centro (o prédio desce até abaixo dele). */
  ground: number;
  floors: number;
  /** Pátio entre a calçada e a fachada (m). */
  yard: number;
  seed: number;
  exit: CivicExit;
}

/** Quanto custa sair: a conta do hospital, a fiança da delegacia, o advogado do presídio. */
export const CIVIC_COST: Readonly<Record<CivicKind, number>> = { hospital: 100, delegacia: 150, presidio: 400 };

/** A partir de quantas estrelas de alerta a prisão leva para o presídio. */
export const PRESIDIO_STARS = 3;

/** Os prédios públicos de uma lista de lotes (os outros lotes ficam de fora). */
export function civicSites(lots: readonly Lot[]): CivicSite[] {
  return lots
    .filter((l): l is Lot & { civic: NonNullable<Lot["civic"]> } => !!l.civic)
    .map((l) => ({
      id: `${l.kind}-${l.district}-${l.id}`,
      kind: l.kind as CivicKind,
      name: l.civic.name,
      district: l.district,
      x: l.x,
      z: l.z,
      yaw: l.yaw,
      w: l.w,
      d: l.d,
      y: l.y,
      ground: l.ground,
      floors: l.floors,
      yard: l.civic.yard,
      seed: l.seed,
      exit: l.civic.exit,
    }));
}

/** Para onde vai quem é preso com `stars` estrelas de alerta. */
export function arrestKind(stars: number): "delegacia" | "presidio" {
  return stars >= PRESIDIO_STARS ? "presidio" : "delegacia";
}

/**
 * O prédio do tipo pedido mais perto de (x, z), em linha reta. Sem nenhum do
 * tipo (presídio fora do mapa, por exemplo), cai na delegacia mais perto.
 */
export function nearestCivic(sites: readonly CivicSite[], kind: CivicKind, x: number, z: number): CivicSite | null {
  let best: CivicSite | null = null;
  let bd = Infinity;
  for (const s of sites) {
    if (s.kind !== kind) continue;
    const d = Math.hypot(s.exit.x - x, s.exit.z - z);
    if (d < bd) {
      bd = d;
      best = s;
    }
  }
  if (!best && kind === "presidio") return nearestCivic(sites, "delegacia", x, z);
  return best;
}

/**
 * Vaga do carro parado no pátio de um prédio público: de lado para a fachada,
 * à direita da porta (longe da saída e dos mastros). Sem pátio (na cidade, o
 * carro vai para a vaga da rua em frente): null. `inward`: de frente para o
 * meio do pátio (a ambulância, que o jogador tira dali), e não para a divisa
 * do lote, onde o vizinho pode ter um prédio colado a 3 m do para-choque.
 */
export function stationCarSpot(s: CivicSite, inward = false): { x: number; y: number; z: number; yaw: number } | null {
  if (s.yard < 4.5) return null;
  const lx = s.w / 2 - 3.4;
  const lz = s.d / 2 + s.yard / 2;
  return {
    x: s.x + Math.cos(s.yaw) * lx + Math.sin(s.yaw) * lz,
    y: s.y,
    z: s.z - Math.sin(s.yaw) * lx + Math.cos(s.yaw) * lz,
    yaw: s.yaw + (inward ? -Math.PI / 2 : Math.PI / 2),
  };
}
