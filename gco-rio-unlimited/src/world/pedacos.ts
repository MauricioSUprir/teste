import type { QualityLevel } from "../render/quality";

/**
 * Pedaços do mapa (v0.9.1). O mapa é montado inteiro na abertura, mas é
 * desenhado por pedaços: árvores, palmeiras e as malhas dos bairros, das
 * comunidades e do relevo ficam em grupos por região, e cada grupo é
 * desenhado completo perto da câmera, simplificado mais longe e escondido
 * onde a névoa já o apagou. Assim o celular não desenha um bairro inteiro
 * a 1 km de distância que nem aparece na tela.
 *
 * As funções daqui são puras (sem Babylon), para os testes de unidade.
 */

/** Retângulo no plano do chão (x, z). */
export interface Box2 {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

/** Distância no chão de um ponto até o retângulo (0 dentro dele). */
export function boxDistance(b: Box2, x: number, z: number): number {
  const dx = Math.max(b.x0 - x, 0, x - b.x1);
  const dz = Math.max(b.z0 - z, 0, z - b.z1);
  return Math.hypot(dx, dz);
}

/** Nível de um pedaço: 0 = completo, 1 = simplificado, 2 = escondido. */
export type ChunkLevel = 0 | 1 | 2;

/**
 * Nível pela distância, com folga para não piscar na fronteira: para mudar
 * de nível, a distância tem de passar do limite mais a folga (para longe)
 * ou ficar abaixo do limite menos a folga (para perto).
 */
export function chunkLevel(d: number, near: number, far: number, prev: ChunkLevel): ChunkLevel {
  const band = (limit: number) => Math.max(8, limit * 0.06);
  const want: ChunkLevel = d < near ? 0 : d < far ? 1 : 2;
  if (want === prev) return prev;
  // fronteira entre o nível anterior e o desejado
  if (want > prev) {
    const limit = prev === 0 ? near : far;
    return d > limit + band(limit) ? want : prev;
  }
  const limit = prev === 2 ? far : near;
  return d < limit - band(limit) ? want : prev;
}

/** Distâncias de detalhe por perfil (metros, no chão). */
export interface DetailRanges {
  /**
   * Além daqui a névoa já apagou tudo (só no perfil Baixo, que usa névoa
   * de cena; nos outros o céu físico não tem névoa no tempo bom).
   */
  fogCut: number;
  /** Copa completa das árvores até aqui; depois, a copa simplificada. */
  treeNear: number;
  /** Troncos das árvores até aqui (de longe a copa esconde o tronco). */
  trunkFar: number;
  /** Miudezas (cocos das palmeiras) até aqui. */
  smallFar: number;
}

/**
 * Com névoa EXP2 de densidade 1,15/alcance, a 2,3 × alcance sobra 0,1% da
 * cor do objeto: ele já tem a cor da névoa, que é a cor do fundo do céu.
 */
export const FOG_CUT_FACTOR = 2.3;

export function detailRanges(level: QualityLevel, viewDistance: number): DetailRanges {
  const fogCut = level === "low" ? viewDistance * FOG_CUT_FACTOR : Infinity;
  const t = {
    low: { treeNear: 130, trunkFar: 260, smallFar: 180 },
    medium: { treeNear: 220, trunkFar: 420, smallFar: 300 },
    high: { treeNear: 340, trunkFar: 650, smallFar: 480 },
    ultra: { treeNear: 480, trunkFar: 900, smallFar: 650 },
    cinematic: { treeNear: 480, trunkFar: 900, smallFar: 650 },
  }[level];
  return { fogCut, treeNear: t.treeNear, trunkFar: Math.min(t.trunkFar, fogCut), smallFar: Math.min(t.smallFar, fogCut) };
}

/** Um grupo de instâncias na mesma célula da grade. */
export interface CellGroup {
  /** Índices das instâncias (na ordem original). */
  items: number[];
  /** Retângulo das posições das instâncias. */
  box: Box2;
}

/**
 * Agrupa pontos por célula quadrada da grade (lado `cell`). A ordem dos
 * grupos e dos itens segue a ordem original dos pontos (determinística).
 */
export function cellGroups(xs: ArrayLike<number>, zs: ArrayLike<number>, cell: number): CellGroup[] {
  const map = new Map<string, CellGroup>();
  for (let i = 0; i < xs.length; i++) {
    const x = xs[i]!;
    const z = zs[i]!;
    const key = `${Math.floor(x / cell)}:${Math.floor(z / cell)}`;
    let g = map.get(key);
    if (!g) map.set(key, (g = { items: [], box: { x0: x, x1: x, z0: z, z1: z } }));
    g.items.push(i);
    g.box.x0 = Math.min(g.box.x0, x);
    g.box.x1 = Math.max(g.box.x1, x);
    g.box.z0 = Math.min(g.box.z0, z);
    g.box.z1 = Math.max(g.box.z1, z);
  }
  return [...map.values()];
}

/** Algo que pode ser ligado e desligado (uma malha do Babylon, nos testes um objeto simples). */
export interface Toggle {
  setEnabled(on: boolean): void;
}

interface Entry {
  box: Box2;
  /** Desenhado só no nível 0 (copa completa). */
  full: Toggle[];
  /** Desenhado só no nível 1 (copa simplificada). */
  simple: Toggle[];
  /** Desenhado nos níveis 0 e 1. */
  both: Toggle[];
  near: number;
  far: number;
  level: ChunkLevel;
}

/**
 * Liga e desliga os pedaços pela distância da câmera. Sem Babylon: recebe
 * objetos com `setEnabled`, para poder ser testado.
 */
export class ChunkCuller {
  private readonly entries: Entry[] = [];
  private started = false;

  /**
   * Registra um pedaço. `full` aparece perto (até `near`), `simple` entre
   * `near` e `far`, `both` até `far`. Sem `near`, só há esconder ou não.
   */
  add(box: Box2, parts: { full?: Toggle[]; simple?: Toggle[]; both?: Toggle[] }, far: number, near = far): void {
    if (!Number.isFinite(far) && near >= far) return;
    this.entries.push({ box, full: parts.full ?? [], simple: parts.simple ?? [], both: parts.both ?? [], near: Math.min(near, far), far, level: 0 });
  }

  get count(): number {
    return this.entries.length;
  }

  /** Atualiza pela posição da câmera no chão. Devolve quantos pedaços mudaram. */
  update(x: number, z: number): number {
    let changed = 0;
    for (const e of this.entries) {
      const lvl = this.started ? chunkLevel(boxDistance(e.box, x, z), e.near, e.far, e.level) : wantLevel(boxDistance(e.box, x, z), e.near, e.far);
      if (this.started && lvl === e.level) continue;
      e.level = lvl;
      for (const t of e.full) t.setEnabled(lvl === 0);
      for (const t of e.simple) t.setEnabled(lvl === 1);
      for (const t of e.both) t.setEnabled(lvl < 2);
      changed++;
    }
    this.started = true;
    return changed;
  }

  /** Quantos pedaços estão completos, simplificados e escondidos agora. */
  stats(): { chunks: number; full: number; simple: number; hidden: number } {
    const s = { chunks: this.entries.length, full: 0, simple: 0, hidden: 0 };
    for (const e of this.entries) {
      if (e.level === 0) s.full++;
      else if (e.level === 1) s.simple++;
      else s.hidden++;
    }
    return s;
  }
}

function wantLevel(d: number, near: number, far: number): ChunkLevel {
  return d < near ? 0 : d < far ? 1 : 2;
}
