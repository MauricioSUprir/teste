import type { FavelaLayout, FavelaPath, FavelaPathKind } from "./layout";

/**
 * Pontos de facção nas comunidades (v0.21.0): cada ponto é um trecho de rua
 * com uma mureta de blocos pichada, pneus e tambores (a barricada), uma mesa
 * de plástico com o caixa do ponto (uma mochila) e o lugar de cada membro.
 * Tudo fica numa beira do caminho: o resto da largura continua livre para
 * passar a pé, de moto ou de carro.
 *
 * Dados puros e determinísticos (mesmo mapa, mesmos pontos): a montagem fica
 * em buildPoints e o comportamento em city/Factions.
 */

export interface FactionPointSpec {
  /** Identificador estável (salvamento e testes). */
  id: string;
  /** Nome que aparece na tela ("Ponto do Cruzeiro"). */
  name: string;
  /** Comunidade: 0 = Morro do Sabiá (oeste), 1 = Comunidade da Pedra Alta (leste). */
  side: number;
  /** Caminho em que o ponto fica (índice em `fav.sides[side].paths`). */
  path: number;
  /** Centro do ponto no eixo do caminho e altura do piso ali. */
  x: number;
  z: number;
  y: number;
  /** Direção do caminho (unitária) e para que lado fica a beira ocupada (1 ou −1). */
  tx: number;
  tz: number;
  edge: 1 | -1;
  /** Mureta de blocos encostada na beira (centro, comprimento, espessura, giro). */
  wall: { x: number; z: number; len: number; thick: number; yaw: number };
  /** Mesa de plástico (centro) e as duas cadeiras. */
  table: { x: number; z: number };
  chairs: Array<{ x: number; z: number; yaw: number }>;
  /** Pilhas de pneus e tambores da barricada. */
  tires: Array<{ x: number; z: number; n: number }>;
  barrels: Array<{ x: number; z: number }>;
  /** Onde fica cada membro: dois "soldados" armados e o olheiro mais para baixo. */
  posts: Array<{ x: number; z: number; yaw: number; armed: boolean; lookout: boolean }>;
  /** Para onde a pichação olha (para o meio do caminho). */
  faceYaw: number;
}

/** Onde procurar cada ponto: tipo de caminho, qual deles (na ordem) e a fração do comprimento. */
interface Want {
  kind: FavelaPathKind;
  nth: number;
  t: number;
  /** Nome do ponto (sem o "Ponto"). */
  name: string;
}

/**
 * Três pontos em cada comunidade: um na entrada (quem sobe da cidade passa
 * por ele) e um em cada rua de cima. Longe dos lugares da história (a entrada
 * do meio do Sabiá, onde começa a entrega da mochila, e a laje do Bigode).
 */
const WANTS: readonly (readonly Want[])[] = [
  [
    { kind: "entrada", nth: 2, t: 0.6, name: "da Caixa d'Água" },
    { kind: "rua", nth: 1, t: 0.22, name: "do Mirante" },
    { kind: "rua", nth: 2, t: 0.78, name: "da Mangueira" },
  ],
  [
    { kind: "entrada", nth: 1, t: 0.6, name: "da Pedra" },
    { kind: "rua", nth: 1, t: 0.78, name: "das Laranjeiras" },
    { kind: "rua", nth: 2, t: 0.25, name: "do Cruzeiro" },
  ],
  // comunidades novas (v0.22.0): Guindaste (Jararacas) e Sino (Carcarás)
  [
    { kind: "entrada", nth: 1, t: 0.55, name: "do Guindaste" },
    { kind: "rua", nth: 0, t: 0.8, name: "da Âncora" },
    { kind: "rua", nth: 2, t: 0.3, name: "da Corda" },
  ],
  [
    { kind: "entrada", nth: 1, t: 0.55, name: "do Sino" },
    { kind: "rua", nth: 1, t: 0.25, name: "da Romaria" },
    { kind: "rua", nth: 2, t: 0.75, name: "das Velas" },
  ],
];

/** Medidas do ponto. */
export const POINT = {
  wallLen: 2.6,
  wallThick: 0.24,
  wallHeight: 1.05,
  /** Da beira do caminho até a face de dentro da mureta. */
  wallInset: 0.18,
  /** Quanto do caminho o ponto ocupa, a partir da beira (mureta, mesa e cadeiras). */
  depth: 2.0,
  /** Distância mínima entre dois pontos. */
  minGap: 45,
} as const;

/** Percorre a polilinha de um caminho pelo comprimento: ponto, direção e altura. */
export function walkPath(p: FavelaPath) {
  const cum = [0];
  for (let i = 1; i < p.pts.length; i++) cum.push(cum[i - 1]! + Math.hypot(p.pts[i]![0] - p.pts[i - 1]![0], p.pts[i]![1] - p.pts[i - 1]![1]));
  const length = cum[cum.length - 1]!;
  const raw = (s: number): { x: number; z: number; h: number } => {
    const c = Math.max(0, Math.min(length, s));
    let i = 0;
    while (i + 2 < cum.length && cum[i + 1]! < c) i++;
    const f = Math.max(0, Math.min(1, (c - cum[i]!) / (cum[i + 1]! - cum[i]! || 1)));
    const [ax, az] = p.pts[i]!;
    const [bx, bz] = p.pts[i + 1]!;
    return { x: ax + (bx - ax) * f, z: az + (bz - az) * f, h: p.heights[i]! + (p.heights[i + 1]! - p.heights[i]!) * f };
  };
  const at = (s: number) => {
    const q = raw(s);
    // direção média num trecho de 4 m (suave nas curvas)
    const a = raw(s - 2);
    const b = raw(s + 2);
    const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    return { ...q, tx: (b.x - a.x) / l, tz: (b.z - a.z) / l };
  };
  return { length, at };
}

/**
 * Monta o ponto num lugar do caminho (sem conferir se cabe). Eixos locais:
 * `t` ao longo do caminho, `n` para a beira ocupada.
 */
function layoutPoint(id: string, name: string, side: number, path: number, p: FavelaPath, s: number, edge: 1 | -1, surface: (x: number, z: number) => number, downhill: number): FactionPointSpec {
  const w = walkPath(p);
  const c = w.at(s);
  // normal para a beira escolhida (à direita da direção do caminho quando edge = 1)
  const nx = c.tz * edge;
  const nz = -c.tx * edge;
  const hw = p.width / 2;
  const P = (along: number, out: number) => ({ x: c.x + c.tx * along + nx * out, z: c.z + c.tz * along + nz * out });
  const wallOut = hw - POINT.wallInset - POINT.wallThick / 2;
  const wc = P(0, wallOut);
  const wallYaw = Math.atan2(c.tx, c.tz);
  // a mesa fica na frente da mureta, as cadeiras dos dois lados dela
  const tb = P(0.2, wallOut - 1.0);
  const faceYaw = Math.atan2(-nx, -nz);
  const chairs = [
    { ...P(-0.75, wallOut - 1.0), yaw: Math.atan2(c.tx, c.tz) },
    { ...P(1.15, wallOut - 1.0), yaw: Math.atan2(-c.tx, -c.tz) },
  ];
  // barricada: pneus e tambores nas pontas da mureta, encostados na beira
  const tires = [
    { ...P(-POINT.wallLen / 2 - 0.55, hw - 0.6), n: 3 },
    { ...P(POINT.wallLen / 2 + 0.55, hw - 0.6), n: 2 },
  ];
  const barrels = [P(-POINT.wallLen / 2 - 1.45, hw - 0.55), P(POINT.wallLen / 2 + 1.35, hw - 0.5)];
  // membros: dois perto da mesa olhando o caminho; o olheiro uns metros para baixo
  const look = (x: number, z: number, tx: number, tz: number) => Math.atan2(tx - x, tz - z);
  const s1 = P(-1.2, wallOut - 2.2);
  const s2 = P(1.9, wallOut - 2.0);
  const lo = P(downhill * 7.5, hw - 1.4);
  const mid = P(0, 0);
  const down = P(downhill * 20, 0);
  // o primeiro olha para o outro lado do caminho (vê quem chega pelos dois
  // lados); o segundo e o olheiro olham para baixo, de onde vem quem sobe
  const posts = [
    { ...s1, yaw: look(s1.x, s1.z, mid.x - nx * 2, mid.z - nz * 2), armed: true, lookout: false },
    { ...s2, yaw: look(s2.x, s2.z, down.x, down.z), armed: true, lookout: false },
    { ...lo, yaw: look(lo.x, lo.z, down.x, down.z), armed: true, lookout: true },
  ];
  return {
    id,
    name: `Ponto ${name}`,
    side,
    path,
    x: c.x,
    z: c.z,
    y: surface(c.x, c.z),
    tx: c.tx,
    tz: c.tz,
    edge,
    wall: { x: wc.x, z: wc.z, len: POINT.wallLen, thick: POINT.wallThick, yaw: wallYaw },
    table: tb,
    chairs,
    tires,
    barrels,
    posts,
    faceYaw,
  };
}

/** Pontos da área ocupada pelo ponto (mureta, mesa, cadeiras, barricada), para conferir se cabe. */
export function pointFootprint(q: FactionPointSpec): Array<{ x: number; z: number }> {
  const out: Array<{ x: number; z: number }> = [];
  const tn = { x: q.tz * q.edge, z: -q.tx * q.edge };
  for (let a = -POINT.wallLen / 2 - 1.9; a <= POINT.wallLen / 2 + 1.8 + 1e-6; a += 0.45) {
    for (const o of [0.12, 0.6, 1.2, 1.7]) {
      // da face de dentro da mureta para o meio do caminho (só onde há coisa: mesa e cadeiras no meio)
      if (o > 0.7 && Math.abs(a) > 1.9) continue;
      out.push({ x: q.wall.x + q.tx * a - tn.x * (o - POINT.wallThick / 2 - POINT.wallInset), z: q.wall.z + q.tz * a - tn.z * (o - POINT.wallThick / 2 - POINT.wallInset) });
    }
  }
  return out;
}

/**
 * O ponto cabe ali: tudo dentro do próprio caminho (sem tampar a boca de um
 * beco ou de outro caminho que chega), sem casa (nem balanço baixo) em cima
 * e com os membros no piso.
 */
export function pointFits(fav: FavelaLayout, q: FactionPointSpec): boolean {
  for (const f of pointFootprint(q)) {
    const at = fav.pathAt(f.x, f.z, 0.05);
    if (!at || at.side !== q.side || at.path !== q.path) return false;
    if (fav.houseAt(f.x, f.z, 0.05)) return false;
  }
  for (const m of q.posts) {
    const at = fav.pathAt(m.x, m.z, 0);
    if (!at || at.side !== q.side) return false;
  }
  return true;
}

/**
 * Cria os pontos das comunidades. Começa no lugar desejado de cada um e,
 * se ali não cabe (boca de beco, outro caminho chegando), anda pelo caminho
 * de 1,5 em 1,5 m (para os dois lados, nas duas beiras) até caber.
 */
export function createFactionPoints(fav: FavelaLayout): FactionPointSpec[] {
  const out: FactionPointSpec[] = [];
  fav.sides.forEach((side, si) => {
    WANTS[si]?.forEach((want, wi) => {
      const list = side.paths.map((p, i) => ({ p, i })).filter((e) => e.p.kind === want.kind);
      const host = list[Math.min(want.nth, list.length - 1)];
      if (!host) return;
      const w = walkPath(host.p);
      const base = want.t * w.length;
      const margin = 9;
      let found: FactionPointSpec | null = null;
      for (let k = 0; k < 40 && !found; k++) {
        const off = (k % 2 === 0 ? 1 : -1) * Math.ceil(k / 2) * 1.5;
        const s = base + off;
        if (s < margin || s > w.length - margin) continue;
        // "para baixo": o lado em que o piso desce ali (de onde vem quem sobe)
        const downhill = w.at(s + 8).h < w.at(s - 8).h ? 1 : -1;
        for (const edge of [1, -1] as const) {
          const q = layoutPoint(`ponto-${si}-${wi}`, want.name, si, host.i, host.p, s, edge, fav.surface, downhill);
          if (out.some((o) => Math.hypot(o.x - q.x, o.z - q.z) < POINT.minGap)) continue;
          if (pointFits(fav, q)) {
            found = q;
            break;
          }
        }
      }
      if (found) out.push(found);
    });
  });
  return out;
}
