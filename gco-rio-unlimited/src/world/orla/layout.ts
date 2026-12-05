import { PRAIA, SHORE_SHIFT } from "./praia";
import { coastRockAt } from "./coastRocks";
import { createRng } from "../../core/math";

/**
 * Layout de dados da orla fictícia. Função pura e determinística: mesma
 * semente, mesma cidade. Não depende do motor gráfico, então pode ser
 * testada em Node e reutilizada por qualquer renderizador.
 *
 * Eixos: X ao longo da praia; Z perpendicular (mar em Z negativo, cidade em
 * Z positivo); Y para cima. Unidades em metros.
 */

export interface Rect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

export type BuildingStyle = "deco" | "modern" | "classic" | "modernist" | "glass";
export const BUILDING_STYLES: readonly BuildingStyle[] = ["deco", "modern", "classic", "modernist", "glass"];

export interface BuildingSpec {
  id: string;
  /** Retângulo ocupado no chão. */
  rect: Rect;
  floors: number;
  groundFloorHeight: number;
  floorHeight: number;
  style: BuildingStyle;
  colorIndex: number;
  /** Lado da fachada principal: -1 = voltada para o mar (Z-), +1 = para os fundos (Z+). */
  facing: -1 | 1;
  balconies: boolean;
  /** Andares superiores recuados (cobertura escalonada). 0 = sem recuo. */
  setbackFloors: number;
  /** Térreo sobre pilotis (colunas e portaria recuada) em vez de lojas. */
  pilotis: boolean;
  /** Índice do letreiro da loja do térreo (-1 = sem loja). */
  shopSign: number;
  /** Cor do toldo da loja (índice na paleta de toldos). */
  awningColor: number;
  /** Jardim na frente: o prédio fica recuado tantos metros da calçada (v0.9.1). */
  frontYard?: number;
}

/** Caráter de cada fileira de quarteirões, da praia para o morro. */
export type RowKind = "orla" | "comercial" | "residencial" | "encosta";

/** Fileira de quarteirões e a rua paralela à praia logo atrás dela. */
export interface CityRow {
  index: number;
  kind: RowKind;
  /** Faixa Z dos quarteirões. */
  blocks: [number, number];
  /** Faixa Z da rua atrás dos quarteirões (calçadas de 3 m incluídas). */
  street: [number, number];
  /** Nome fictício da rua paralela. */
  streetName: string;
}

export interface BlockSpec extends Rect {
  row: number;
  kind: RowKind;
}

export interface PointSpec {
  x: number;
  z: number;
  rotY: number;
}

export interface KioskSpec extends PointSpec {
  id: string;
  name: string;
}

export interface PalmSpec extends PointSpec {
  scale: number;
  lean: number;
}

export interface UmbrellaSpec extends PointSpec {
  color: number;
  chairs: number;
  tilt: number;
}

export interface TreeSpec extends PointSpec {
  scale: number;
}

/**
 * Quadra de esporte na areia (v0.23.0): vôlei (rede no meio, de um lado ao
 * outro em z) ou pelada (um golzinho em cada ponta). O comprimento é em x
 * (ao longo da praia): `hw` é a meia largura em x e `hd` a meia profundidade em z.
 */
export interface CourtSpec {
  id: string;
  kind: "volei" | "futebol";
  name: string;
  x: number;
  z: number;
  hw: number;
  hd: number;
}

export interface OrlaLayout {
  seed: number;
  bounds: Rect;
  /** Coordenadas Z das faixas paralelas à praia, do mar para a cidade. */
  strips: {
    waterEdge: number;
    sandStart: number;
    calcadao: [number, number];
    bikeLane: [number, number];
    roadSea: [number, number];
    median: [number, number];
    roadCity: [number, number];
    sidewalkCity: [number, number];
    blocks: [number, number];
    backStreet: [number, number];
  };
  /** Fileiras do bairro em grade: a 0 é a da orla (rua de trás = backStreet). */
  rows: CityRow[];
  /** Fim da cidade (borda da última rua), onde começa o morro. */
  cityEnd: number;
  blocks: BlockSpec[];
  /** Ruas transversais: atravessam todas as fileiras, da avenida ao fim da cidade. */
  crossStreets: Rect[];
  crossStreetNames: string[];
  buildings: BuildingSpec[];
  kiosks: KioskSpec[];
  streetLights: PointSpec[];
  palms: PalmSpec[];
  benches: PointSpec[];
  umbrellas: UmbrellaSpec[];
  lifeguardPosts: Array<PointSpec & { number: number }>;
  /** Quadras de vôlei e de pelada na areia (v0.23.0). */
  courts: CourtSpec[];
  sidewalkTrees: TreeSpec[];
  /** Faixas de pedestres: retângulos das listras. */
  crosswalkStripes: Rect[];
  /** Tracejado e linhas de bordo das pistas. */
  laneMarks: Rect[];
  /** Marcas da ciclovia (linha central tracejada). */
  bikeMarks: Rect[];
  spawn: { x: number; z: number; yaw: number };
}

export const ORLA_HALF_LENGTH = 300;
const BLOCK_LENGTH = 112;
const STREET_WIDTH = 14;
/** Largura das calçadas das ruas internas (dentro dos 14 m da rua). */
export const STREET_SIDEWALK = 3;

/** Fileiras atrás da orla: profundidade dos quarteirões e caráter. */
const INLAND_ROWS: ReadonlyArray<{ kind: RowKind; depth: number }> = [
  { kind: "comercial", depth: 66 },
  { kind: "residencial", depth: 60 },
  { kind: "encosta", depth: 50 },
];
const PARALLEL_STREET_NAMES = ["Rua das Amendoeiras", "Rua Coral", "Rua Jacarandá", "Rua do Farol"];
const CROSS_STREET_NAMES = ["Rua Sabiá", "Rua Ipê Amarelo", "Rua Bem-te-vi", "Rua Maracujá", "Rua Gaivota", "Rua Pitanga"];
export const AVENUE_NAME = "Avenida Maré Alta";
/**
 * Ruas paralelas: vagas de estacionamento junto à calçada norte (centro da
 * vaga a 2,9 m do meio da rua) e as duas pistas deslocadas para o sul.
 */
export const PARKING_OFFSET = 2.9;
export const PARALLEL_AXIS_SHIFT = -0.5;
export const SHOP_SIGN_COUNT = 16;
export const AWNING_COLORS = 6;

const KIOSK_NAMES = ["Quiosque Brisa", "Quiosque Coqueiral", "Quiosque Onda Verde", "Quiosque Pôr do Sol", "Quiosque Maré Alta"];
/** Quiosques das pontas da praia maior (v0.23.0), fora da cidade, de oeste para leste. */
const END_KIOSKS: ReadonlyArray<readonly [string, number]> = [
  ["Quiosque Canto da Pedra", -460],
  ["Quiosque Restinga", -360],
  ["Quiosque Maresia", 360],
  ["Quiosque do Farol", 460],
];
/** Quadras na faixa seca nova (entre a areia antiga e o mar). */
export const BEACH_COURTS: readonly CourtSpec[] = [
  { id: "futebol-oeste", kind: "futebol", name: "Pelada do Canto", x: -430, z: -48, hw: 16, hd: 10 },
  { id: "volei-1", kind: "volei", name: "Vôlei do Posto 2", x: -120, z: -56, hw: 8, hd: 4 },
  { id: "volei-2", kind: "volei", name: "Vôlei do Posto 4", x: 150, z: -56, hw: 8, hd: 4 },
  { id: "futebol-leste", kind: "futebol", name: "Pelada do Farol", x: 430, z: -48, hw: 16, hd: 10 },
];
/** Distância livre em volta das quadras (sem guarda-sol nem posto). */
export const COURT_MARGIN = 4;

/** Larguras das faixas, do mar para a cidade (metros). */
const STRIP_WIDTHS = {
  calcadao: 10,
  bikeLane: 2.6,
  roadSea: 7.5,
  median: 4,
  roadCity: 7.5,
  sidewalkCity: 5,
  blocks: 74,
  backStreet: 14,
} as const;

function computeStrips(): OrlaLayout["strips"] {
  let z = 0;
  const next = (w: number): [number, number] => {
    const r: [number, number] = [z, z + w];
    z += w;
    return r;
  };
  return {
    waterEdge: PRAIA.edge,
    sandStart: 0,
    calcadao: next(STRIP_WIDTHS.calcadao),
    bikeLane: next(STRIP_WIDTHS.bikeLane),
    roadSea: next(STRIP_WIDTHS.roadSea),
    median: next(STRIP_WIDTHS.median),
    roadCity: next(STRIP_WIDTHS.roadCity),
    sidewalkCity: next(STRIP_WIDTHS.sidewalkCity),
    blocks: next(STRIP_WIDTHS.blocks),
    backStreet: next(STRIP_WIDTHS.backStreet),
  };
}

interface RowParams {
  lot: [number, number];
  minLot: number;
  depth: [number, number];
  floors: [number, number];
  styles: BuildingStyle[];
  pilotis: number;
  balconies: number;
}

/** Regras de lote e de prédio para cada caráter de fileira e lado do quarteirão. */
export function rowParams(kind: RowKind, facing: -1 | 1, blockDepth: number): RowParams {
  const half = (blockDepth - 6) / 2; // deixa ao menos 6 m de pátio no miolo
  const d = (a: number, b: number): [number, number] => [Math.min(a, half), Math.min(b, half)];
  switch (kind) {
    case "orla":
      return facing === -1
        ? { lot: [14, 26], minLot: 12, depth: d(22, 30), floors: [8, 13], styles: ["deco", "deco", "modernist", "modern", "classic", "glass"], pilotis: 0.12, balconies: 0.85 }
        : { lot: [14, 26], minLot: 12, depth: d(16, 24), floors: [4, 11], styles: ["classic", "modern", "modernist", "deco"], pilotis: 0.12, balconies: 0.85 };
    case "comercial":
      return { lot: [12, 22], minLot: 10, depth: d(18, 26), floors: [5, 10], styles: ["classic", "modern", "deco", "modernist", "glass", "classic"], pilotis: 0.08, balconies: 0.7 };
    case "residencial":
      return { lot: [13, 22], minLot: 11, depth: d(16, 24), floors: [4, 9], styles: ["modernist", "modern", "classic", "deco"], pilotis: 0.45, balconies: 0.9 };
    case "encosta":
      return { lot: [8, 13], minLot: 7, depth: d(12, 18), floors: [2, 4], styles: ["classic", "classic", "deco", "modern"], pilotis: 0, balconies: 0.6 };
  }
}

export function createOrlaLayout(seed = 2026): OrlaLayout {
  const rng = createRng(seed);
  const strips = computeStrips();

  // Fileiras: a da orla e as do bairro em grade, cada uma com a rua de trás.
  const rows: CityRow[] = [{ index: 0, kind: "orla", blocks: strips.blocks, street: strips.backStreet, streetName: PARALLEL_STREET_NAMES[0]! }];
  let rz = strips.backStreet[1];
  INLAND_ROWS.forEach((r, i) => {
    const blocksZ: [number, number] = [rz, rz + r.depth];
    const streetZ: [number, number] = [rz + r.depth, rz + r.depth + STREET_WIDTH];
    rows.push({ index: i + 1, kind: r.kind, blocks: blocksZ, street: streetZ, streetName: PARALLEL_STREET_NAMES[i + 1]! });
    rz = streetZ[1];
  });
  const cityEnd = rz;
  const bounds: Rect = { x0: -ORLA_HALF_LENGTH, x1: ORLA_HALF_LENGTH, z0: strips.waterEdge, z1: cityEnd };

  // Quarteirões e ruas transversais alternados ao longo do X (iguais em todas as fileiras).
  const spans: Array<[number, number]> = [];
  const crossStreets: Rect[] = [];
  let x = -ORLA_HALF_LENGTH;
  while (x < ORLA_HALF_LENGTH) {
    const x1 = Math.min(x + BLOCK_LENGTH, ORLA_HALF_LENGTH);
    if (x1 - x > 30) spans.push([x, x1]);
    x = x1;
    if (x + STREET_WIDTH < ORLA_HALF_LENGTH) {
      crossStreets.push({ x0: x, x1: x + STREET_WIDTH, z0: strips.sidewalkCity[0], z1: cityEnd });
      x += STREET_WIDTH;
    }
  }
  const blocks: BlockSpec[] = [];
  for (const row of rows) for (const [x0, x1] of spans) blocks.push({ x0, x1, z0: row.blocks[0], z1: row.blocks[1], row: row.index, kind: row.kind });
  const crossStreetNames = crossStreets.map((_, i) => CROSS_STREET_NAMES[i % CROSS_STREET_NAMES.length]!);

  // Prédios colados (como na orla carioca), com caráter diferente por fileira:
  // a orla tem os mais altos; o bairro fica mais baixo à medida que sobe para o morro.
  const buildings: BuildingSpec[] = [];
  let sign = 0;
  blocks.forEach((b, bi) => {
    for (const facing of [-1, 1] as const) {
      const p = rowParams(b.kind, facing, b.z1 - b.z0);
      let cx = b.x0;
      let li = 0;
      while (b.x1 - cx > p.minLot - 3) {
        let w = rng.range(p.lot[0], p.lot[1]);
        if (b.x1 - cx - w < p.minLot) w = b.x1 - cx; // último lote absorve a sobra
        const depth = rng.range(p.depth[0], p.depth[1]);
        const z0 = facing === -1 ? b.z0 : b.z1 - depth;
        const style = rng.pick<BuildingStyle>(p.styles);
        const floors = rng.int(p.floors[0], p.floors[1]);
        const pilotis = style === "modernist" ? rng.chance(Math.max(p.pilotis, 0.6)) : rng.chance(p.pilotis);
        buildings.push({
          id: `b${bi}-${facing === -1 ? "f" : "t"}${li++}`,
          rect: { x0: cx, x1: cx + w, z0, z1: z0 + depth },
          floors,
          groundFloorHeight: pilotis ? 4.6 : floors <= 3 ? 3.6 : 4.2,
          floorHeight: floors <= 3 ? 3.2 : 3,
          style,
          colorIndex: rng.int(0, 7),
          facing,
          balconies: style === "glass" ? false : style === "modern" ? rng.chance(0.5) : rng.chance(p.balconies),
          setbackFloors: floors >= 10 && rng.chance(0.4) ? rng.int(1, 2) : 0,
          pilotis,
          shopSign: pilotis ? -1 : sign++ % SHOP_SIGN_COUNT,
          awningColor: rng.int(0, AWNING_COLORS - 1),
        });
        cx += w;
      }
    }
  });

  // Quiosques na areia, junto ao calçadão, no meio de cada quarteirão.
  const kiosks: KioskSpec[] = blocks.filter((b) => b.row === 0).map((b, i) => ({
    id: `kiosk-${i}`,
    name: KIOSK_NAMES[i % KIOSK_NAMES.length]!,
    x: (b.x0 + b.x1) / 2 + rng.range(-12, 12),
    z: -6,
    rotY: 0,
  }));

  // Postes: lado do calçadão (junto à ciclovia) e lado dos prédios.
  const streetLights: PointSpec[] = [];
  for (let px = -ORLA_HALF_LENGTH + 12; px < ORLA_HALF_LENGTH; px += 32) {
    streetLights.push({ x: px, z: strips.calcadao[1] - 0.8, rotY: 0 });
    streetLights.push({ x: px + 16, z: strips.sidewalkCity[0] + 0.8, rotY: Math.PI });
  }
  // ruas internas: postes alternados nas duas calçadas, longe dos cruzamentos
  const inCross = (px: number, margin: number) => crossStreets.some((st) => px > st.x0 - margin && px < st.x1 + margin);
  for (const row of rows) {
    const [z0, z1] = row.street;
    for (let px = -ORLA_HALF_LENGTH + 10, k = 0; px < ORLA_HALF_LENGTH - 6; px += 19, k++) {
      if (inCross(px, 4)) continue;
      if (k % 2 === 0) streetLights.push({ x: px, z: z0 + 0.8, rotY: 0 });
      else streetLights.push({ x: px, z: z1 - 0.8, rotY: Math.PI });
    }
  }
  for (const st of crossStreets) {
    for (const row of rows.slice(1)) {
      const zm = (row.blocks[0] + row.blocks[1]) / 2;
      streetLights.push({ x: st.x0 + 0.8, z: zm - 12, rotY: Math.PI / 2 });
      streetLights.push({ x: st.x1 - 0.8, z: zm + 12, rotY: -Math.PI / 2 });
    }
  }

  // Palmeiras: canteiro central e beira do calçadão.
  const palms: PalmSpec[] = [];
  const medianZ = (strips.median[0] + strips.median[1]) / 2;
  for (let px = -ORLA_HALF_LENGTH + 6; px < ORLA_HALF_LENGTH; px += 12) {
    if (crossStreets.some((s) => px > s.x0 - 3 && px < s.x1 + 3)) continue; // abertura do canteiro
    palms.push({ x: px + rng.range(-1.5, 1.5), z: medianZ + rng.range(-0.5, 0.5), rotY: rng.range(0, Math.PI * 2), scale: rng.range(0.85, 1.15), lean: rng.range(0, 0.12) });
  }
  for (let px = -ORLA_HALF_LENGTH + 20; px < ORLA_HALF_LENGTH; px += 26) {
    palms.push({ x: px + rng.range(-3, 3), z: rng.range(-3.5, -1.5), rotY: rng.range(0, Math.PI * 2), scale: rng.range(0.9, 1.25), lean: rng.range(0.05, 0.22) });
  }

  const benches: PointSpec[] = [];
  for (let px = -ORLA_HALF_LENGTH + 30; px < ORLA_HALF_LENGTH; px += 40) {
    benches.push({ x: px + rng.range(-4, 4), z: 1.2, rotY: Math.PI });
  }

  // Guarda-sóis em grupos perto dos quiosques e espalhados pela areia.
  const umbrellas: UmbrellaSpec[] = [];
  const tooClose = (ux: number, uz: number) =>
    umbrellas.some((u) => Math.hypot(u.x - ux, u.z - uz) < 3.2) || kiosks.some((k) => Math.hypot(k.x - ux, k.z - uz) < 6);
  for (const k of kiosks) {
    for (let i = 0; i < 14; i++) {
      const ux = k.x + rng.range(-22, 22);
      const uz = rng.range(-30, -10);
      if (tooClose(ux, uz)) continue;
      umbrellas.push({ x: ux, z: uz, rotY: rng.range(0, Math.PI * 2), color: rng.int(0, 5), chairs: rng.int(0, 2), tilt: rng.range(0, 0.12) });
    }
  }
  for (let i = 0; i < 70; i++) {
    const ux = rng.range(-ORLA_HALF_LENGTH + 5, ORLA_HALF_LENGTH - 5);
    const uz = rng.range(-42, -12);
    if (tooClose(ux, uz)) continue;
    umbrellas.push({ x: ux, z: uz, rotY: rng.range(0, Math.PI * 2), color: rng.int(0, 5), chairs: rng.int(0, 2), tilt: rng.range(0, 0.12) });
  }

  // Postos de salvamento (guarda-vidas) a cada ~200 m. Na praia maior
  // (v0.23.0) ficam mais perto do mar e há mais dois nas pontas.
  const lifeguardPosts = [-380, -200, 0, 200, 380].map((px, i) => ({ x: px + 18, z: -54, rotY: Math.PI, number: i + 1 }));

  // Árvores de calçada (amendoeiras): avenida e ruas transversais, evitando postes.
  const sidewalkTrees: TreeSpec[] = [];
  const nearLight = (tx: number, tz: number) => streetLights.some((l) => Math.hypot(l.x - tx, l.z - tz) < 4);
  for (let px = -ORLA_HALF_LENGTH + 8; px < ORLA_HALF_LENGTH - 4; px += 14) {
    const tz = strips.sidewalkCity[0] + 1.3;
    if (crossStreets.some((s) => px > s.x0 - 2 && px < s.x1 + 2) || nearLight(px, tz)) continue;
    sidewalkTrees.push({ x: px + rng.range(-1, 1), z: tz, rotY: rng.range(0, 6.28), scale: rng.range(0.8, 1.15) });
  }
  for (const st of crossStreets) {
    for (const row of rows) {
      for (let tz = row.blocks[0] + 6; tz < row.blocks[1] - 4; tz += 13) {
        for (const tx of [st.x0 + 1.5, st.x1 - 1.5]) {
          const z = tz + rng.range(-1.5, 1.5);
          if (nearLight(tx, z)) continue;
          sidewalkTrees.push({ x: tx, z, rotY: rng.range(0, 6.28), scale: rng.range(0.75, 1.05) });
        }
      }
    }
  }
  // ruas residenciais e da encosta: árvores nas calçadas das ruas paralelas
  for (const row of rows) {
    if (row.kind === "orla" || row.kind === "comercial") continue;
    for (const [tz, side] of [[row.street[0] + 1.5, 0], [row.street[1] - 1.5, 1]] as const) {
      for (let px = -ORLA_HALF_LENGTH + 14 + side * 9; px < ORLA_HALF_LENGTH - 6; px += 18) {
        if (inCross(px, 3) || nearLight(px, tz)) continue;
        sidewalkTrees.push({ x: px + rng.range(-1, 1), z: tz, rotY: rng.range(0, 6.28), scale: rng.range(0.7, 1) });
      }
    }
  }

  // Faixas de pedestres atravessando a avenida na boca de cada rua transversal.
  const crosswalkStripes: Rect[] = [];
  for (const s of crossStreets) {
    const cx = (s.x0 + s.x1) / 2;
    for (const [z0, z1] of [strips.roadSea, strips.roadCity]) {
      for (let z = z0 + 0.5; z < z1 - 0.4; z += 1.1) {
        crosswalkStripes.push({ x0: cx - 2.5, x1: cx + 2.5, z0: z, z1: z + 0.55 });
      }
    }
  }

  // Faixa na boca de cada transversal, atravessando-a pela calçada da avenida.
  const avWalk = (strips.sidewalkCity[0] + strips.sidewalkCity[1]) / 2;
  for (const st of crossStreets) {
    for (let x = st.x0 + STREET_SIDEWALK + 0.4; x < st.x1 - STREET_SIDEWALK - 0.3; x += 1.1) crosswalkStripes.push({ x0: x, x1: x + 0.55, z0: avWalk - 1.4, z1: avWalk + 1.4 });
  }

  // Faixas nos cruzamentos do bairro: atravessando a rua paralela (na boca da
  // transversal) e atravessando a transversal (na boca da paralela).
  for (const row of rows) {
    const [sz0, sz1] = row.street;
    const rz0 = sz0 + STREET_SIDEWALK;
    const rz1 = sz1 - STREET_SIDEWALK;
    for (const st of crossStreets) {
      const rx0 = st.x0 + STREET_SIDEWALK;
      const rx1 = st.x1 - STREET_SIDEWALK;
      // listras ao longo de X, atravessando a paralela, alinhadas às calçadas da transversal
      for (const cx of [st.x0 + STREET_SIDEWALK / 2, st.x1 - STREET_SIDEWALK / 2]) {
        for (let z = rz0 + 0.4; z < rz1 - 0.3; z += 1.1) crosswalkStripes.push({ x0: cx - 1.4, x1: cx + 1.4, z0: z, z1: z + 0.55 });
      }
      // listras ao longo de Z, atravessando a transversal, alinhadas às calçadas da paralela
      for (const cz of [sz0 + STREET_SIDEWALK / 2, sz1 - STREET_SIDEWALK / 2]) {
        if (cz > cityEnd - STREET_SIDEWALK) continue; // a última rua não tem transversal além dela
        for (let x = rx0 + 0.4; x < rx1 - 0.3; x += 1.1) crosswalkStripes.push({ x0: x, x1: x + 0.55, z0: cz - 1.4, z1: cz + 1.4 });
      }
    }
  }

  // Sinalização horizontal: tracejado central de cada pista e linha contínua junto ao canteiro.
  const laneMarks: Rect[] = [];
  const L = ORLA_HALF_LENGTH;
  for (const [z0, z1] of [strips.roadSea, strips.roadCity]) {
    const mid = (z0 + z1) / 2;
    for (let lx = -L; lx < L; lx += 10) {
      if (crossStreets.some((s) => lx + 4 > s.x0 - 3 && lx < s.x1 + 3)) continue;
      laneMarks.push({ x0: lx, x1: lx + 4, z0: mid - 0.07, z1: mid + 0.07 });
    }
  }
  laneMarks.push({ x0: -L, x1: L, z0: strips.median[0] - 0.35, z1: strips.median[0] - 0.22 });
  laneMarks.push({ x0: -L, x1: L, z0: strips.median[1] + 0.22, z1: strips.median[1] + 0.35 });
  // separação entre ciclovia e pista
  laneMarks.push({ x0: -L, x1: L, z0: strips.bikeLane[1] - 0.12, z1: strips.bikeLane[1] });

  // ruas internas de mão dupla: tracejado central, interrompido nos cruzamentos.
  // Nas paralelas há vagas do lado norte, então o eixo das pistas desce um pouco.
  for (const row of rows) {
    const mid = (row.street[0] + row.street[1]) / 2 + PARALLEL_AXIS_SHIFT;
    for (let lx = -L; lx < L; lx += 8) {
      if (crossStreets.some((st) => lx + 3 > st.x0 - 6 && lx < st.x1 + 6)) continue;
      laneMarks.push({ x0: lx, x1: lx + 3, z0: mid - 0.06, z1: mid + 0.06 });
    }
  }
  for (const st of crossStreets) {
    const mid = (st.x0 + st.x1) / 2;
    for (const row of rows) {
      for (let lz = row.blocks[0] + 6; lz < row.blocks[1] - 6; lz += 8) laneMarks.push({ x0: mid - 0.06, x1: mid + 0.06, z0: lz, z1: lz + 3 });
    }
  }

  const bikeMarks: Rect[] = [];
  const bikeMid = (strips.bikeLane[0] + strips.bikeLane[1]) / 2;
  for (let lx = -L; lx < L; lx += 4) bikeMarks.push({ x0: lx, x1: lx + 1.8, z0: bikeMid - 0.05, z1: bikeMid + 0.05 });

  // Praia maior (v0.23.0): quiosques das pontas, guarda-sóis na faixa seca
  // nova e quadras. Sorteio próprio, depois de tudo: o resto da cidade (e os
  // nomes e números dos quiosques de antes) continua igual.
  const beachRng = createRng(seed + 2300);
  for (const [name, x] of END_KIOSKS) kiosks.push({ id: `kiosk-${kiosks.length}`, name, x: x + beachRng.range(-6, 6), z: -6, rotY: 0 });
  const courts = BEACH_COURTS.map((c) => ({ ...c }));
  const nearCourt = (ux: number, uz: number, m: number) => courts.some((c) => Math.abs(ux - c.x) < c.hw + m && Math.abs(uz - c.z) < c.hd + m);
  const freeSpot = (ux: number, uz: number) =>
    !tooClose(ux, uz) && !nearCourt(ux, uz, COURT_MARGIN) && !lifeguardPosts.some((p) => Math.hypot(p.x - ux, p.z - uz) < 5);
  const addUmbrella = (ux: number, uz: number) =>
    umbrellas.push({ x: ux, z: uz, rotY: beachRng.range(0, Math.PI * 2), color: beachRng.int(0, 5), chairs: beachRng.int(0, 2), tilt: beachRng.range(0, 0.12) });
  for (const k of kiosks.slice(-END_KIOSKS.length)) {
    for (let i = 0; i < 12; i++) {
      const ux = k.x + beachRng.range(-22, 22);
      const uz = beachRng.range(-30, -10);
      if (freeSpot(ux, uz)) addUmbrella(ux, uz);
    }
  }
  const endHalf = PRAIA.half - 25;
  for (let i = 0; i < 160; i++) {
    // metade na faixa nova da cidade, metade nas pontas (areia toda)
    const ends = i % 2 === 1;
    const side = beachRng.chance(0.5) ? 1 : -1;
    const ux = ends ? side * beachRng.range(ORLA_HALF_LENGTH + 5, endHalf) : beachRng.range(-ORLA_HALF_LENGTH + 5, ORLA_HALF_LENGTH - 5);
    const uz = ends ? beachRng.range(-70, -10) : beachRng.range(-70, -44);
    if (freeSpot(ux, uz)) addUmbrella(ux, uz);
  }

  return {
    seed,
    bounds,
    strips,
    rows,
    cityEnd,
    blocks,
    crossStreets,
    crossStreetNames,
    buildings,
    kiosks,
    streetLights,
    palms,
    benches,
    // nenhum guarda-sol dentro das pedras das pontas (v0.24.0: elas ganharam
    // colisão; quatro tinham ficado lá dentro desde a praia maior)
    umbrellas: umbrellas.filter((u) => !coastRockAt(u.x, u.z, 3)),
    lifeguardPosts,
    courts,
    sidewalkTrees,
    crosswalkStripes,
    laneMarks,
    bikeMarks,
    spawn: { x: -24, z: 5, yaw: Math.PI / 2 },
  };
}

export const rectsOverlap = (a: Rect, b: Rect, eps = 1e-6): boolean =>
  a.x0 < b.x1 - eps && b.x0 < a.x1 - eps && a.z0 < b.z1 - eps && b.z0 < a.z1 - eps;

export const pointInRect = (x: number, z: number, r: Rect): boolean => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;

/** Altura do topo do prédio. */
export const buildingHeight = (b: BuildingSpec): number => b.groundFloorHeight + b.floors * b.floorHeight;

/**
 * Inclinação das cadeiras de praia (rad, em volta do eixo x da cadeira): o
 * encosto (no +z dela) deita para trás e o assento sobe na frente. Negativo
 * tombava o encosto por cima do assento.
 */
export const CHAIR_PITCH = 0.35;

/**
 * Cadeiras de praia em volta de cada guarda-sol (as mesmas do cenário):
 * posição na areia, giro da cadeira e para onde fica virado quem senta.
 */

export function beachChairs(umbrellas: readonly UmbrellaSpec[]): Array<{ x: number; z: number; rotY: number; faceYaw: number }> {
  const out: Array<{ x: number; z: number; rotY: number; faceYaw: number }> = [];
  for (const u of umbrellas) {
    for (let i = 0; i < u.chairs; i++) {
      const a = u.rotY + i * 0.9 - 0.4;
      const rotY = a + Math.PI / 2;
      // o encosto fica no +z da cadeira: quem senta olha para o outro lado
      out.push({ x: u.x + Math.cos(a) * 0.9, z: u.z + Math.sin(a) * 0.9, rotY, faceYaw: rotY + Math.PI });
    }
  }
  return out;
}

/**
 * Perfil da areia: plana no alto, curva até a beira e rampa suave mar adentro.
 * Na praia maior (v0.23.0) a areia seca ganhou 30 m planos (de 0 a `flat`) e
 * daí em diante é a mesma curva de antes, deslocada: a beira, a linha d'água
 * e o fundo do mar têm a mesma forma, só 30 m mais longe.
 */
export const SAND_PROFILE = { top: 0.15, flat: SHORE_SHIFT, edge: PRAIA.edge, drop: 0.55, exp: 2.4, slope: 0.09 } as const;

export function sandHeightAt(z: number): number {
  const S = SAND_PROFILE;
  if (z >= 0) return S.top;
  if (z >= S.flat) return 0;
  if (z >= S.edge) return -S.drop * Math.pow((z - S.flat) / (S.edge - S.flat), S.exp);
  return -S.drop - (S.edge - z) * S.slope;
}

/** A mesma conta em GLSL (`float gcoSandH(float z)`), para o shader da água. */
export function sandHeightGlsl(): string {
  const S = SAND_PROFILE;
  const f = (n: number) => n.toFixed(4);
  return `float gcoSandH(float z){if(z>=0.0)return ${f(S.top)};if(z>=-${f(-S.flat)})return 0.0;if(z>=${f(S.edge)})return -${f(S.drop)}*pow((z+${f(-S.flat)})/${f(S.edge - S.flat)},${f(S.exp)});return -${f(S.drop)}-(${f(S.edge)}-z)*${f(S.slope)};}`;
}

/**
 * Relevo dos morros em volta da cidade (atrás do bairro e nas laterais), em
 * coordenadas do mundo (puro e determinístico). Dentro da cidade fica abaixo
 * do chão.
 */
export function createHillHeight(seed: number, startZ: number, halfWidth = ORLA_HALF_LENGTH) {
  const rng = createRng(seed + 2);
  const bumps = Array.from({ length: 16 }, () => ({ x: rng.range(-700, 700), z: startZ + rng.range(90, 560), h: rng.range(25, 95), r: rng.range(45, 140) }));
  // morros laterais, das pontas da praia até o fundo
  for (let i = 0; i < 10; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    bumps.push({ x: side * rng.range(halfWidth + 160, halfWidth + 560), z: rng.range(10, startZ + 60), h: rng.range(30, 85), r: rng.range(60, 140) });
  }
  const smooth = (e0: number, e1: number, v: number) => {
    const t = Math.min(1, Math.max(0, (v - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  };
  return (x: number, z: number): number => {
    // distância para fora da cidade (negativa dentro dela)
    const dz = z - startZ;
    const dx = Math.abs(x) - halfWidth;
    const d = Math.max(dz, dx);
    const base = smooth(18, 320, d) * 55;
    let peaks = 0;
    for (const b of bumps) peaks += b.h * Math.exp(-(((x - b.x) ** 2) + ((z - b.z) ** 2)) / (b.r * b.r));
    const ridges = 9 * Math.sin(x / 63 + z / 41) + 5 * Math.sin(x / 23 - z / 17) + 3 * Math.sin(x / 9.5 + z / 13);
    // atrás do bairro o morro sobe logo; nas laterais a encosta é mais longa,
    // para o fim das ruas não virar um paredão
    const ramp = Math.max(smooth(10, 90, dz), smooth(30, 260, dx));
    return (base + peaks + ridges * smooth(30, 160, d)) * ramp - 0.3;
  };
}
