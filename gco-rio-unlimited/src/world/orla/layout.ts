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
  blocks: Rect[];
  crossStreets: Rect[];
  buildings: BuildingSpec[];
  kiosks: KioskSpec[];
  streetLights: PointSpec[];
  palms: PalmSpec[];
  benches: PointSpec[];
  umbrellas: UmbrellaSpec[];
  lifeguardPosts: Array<PointSpec & { number: number }>;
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
export const SHOP_SIGN_COUNT = 16;
export const AWNING_COLORS = 6;

const KIOSK_NAMES = ["Quiosque Brisa", "Quiosque Coqueiral", "Quiosque Onda Verde", "Quiosque Pôr do Sol", "Quiosque Maré Alta"];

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
    waterEdge: -58,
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

export function createOrlaLayout(seed = 2026): OrlaLayout {
  const rng = createRng(seed);
  const strips = computeStrips();
  const bounds: Rect = { x0: -ORLA_HALF_LENGTH, x1: ORLA_HALF_LENGTH, z0: strips.waterEdge, z1: strips.backStreet[1] };

  // Quarteirões e ruas transversais alternados ao longo do X.
  const blocks: Rect[] = [];
  const crossStreets: Rect[] = [];
  let x = -ORLA_HALF_LENGTH;
  while (x < ORLA_HALF_LENGTH) {
    const x1 = Math.min(x + BLOCK_LENGTH, ORLA_HALF_LENGTH);
    if (x1 - x > 30) blocks.push({ x0: x, x1, z0: strips.blocks[0], z1: strips.blocks[1] });
    x = x1;
    if (x + STREET_WIDTH < ORLA_HALF_LENGTH) {
      crossStreets.push({ x0: x, x1: x + STREET_WIDTH, z0: strips.sidewalkCity[0], z1: strips.backStreet[1] });
      x += STREET_WIDTH;
    }
  }

  // Prédios colados (como na orla carioca): frente para o mar e fundos para a rua de trás.
  const buildings: BuildingSpec[] = [];
  let sign = 0;
  blocks.forEach((b, bi) => {
    for (const facing of [-1, 1] as const) {
      let cx = b.x0;
      let li = 0;
      while (b.x1 - cx > 9) {
        let w = rng.range(14, 26);
        if (b.x1 - cx - w < 12) w = b.x1 - cx; // último lote absorve a sobra
        const depth = facing === -1 ? rng.range(22, 30) : rng.range(16, 24);
        const z0 = facing === -1 ? b.z0 : b.z1 - depth;
        // a orla tem mais prédios art déco e modernistas; os fundos, mais variados
        const style = facing === -1
          ? rng.pick<BuildingStyle>(["deco", "deco", "modernist", "modern", "classic", "glass"])
          : rng.pick<BuildingStyle>(["classic", "modern", "modernist", "deco"]);
        const floors = facing === -1 ? rng.int(8, 13) : rng.int(4, 11);
        const pilotis = style === "modernist" ? rng.chance(0.7) : rng.chance(0.12);
        buildings.push({
          id: `b${bi}-${facing === -1 ? "f" : "t"}${li++}`,
          rect: { x0: cx, x1: cx + w, z0, z1: z0 + depth },
          floors,
          groundFloorHeight: pilotis ? 4.6 : 4.2,
          floorHeight: 3,
          style,
          colorIndex: rng.int(0, 7),
          facing,
          balconies: style === "glass" ? false : style === "modern" ? rng.chance(0.5) : rng.chance(0.85),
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
  const kiosks: KioskSpec[] = blocks.map((b, i) => ({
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

  // Postos de salvamento (guarda-vidas) a cada ~200 m.
  const lifeguardPosts = [-200, 0, 200].map((px, i) => ({ x: px + 18, z: -24, rotY: Math.PI, number: i + 1 }));

  // Árvores de calçada (amendoeiras): avenida e ruas transversais, evitando postes.
  const sidewalkTrees: TreeSpec[] = [];
  const nearLight = (tx: number, tz: number) => streetLights.some((l) => Math.hypot(l.x - tx, l.z - tz) < 4);
  for (let px = -ORLA_HALF_LENGTH + 8; px < ORLA_HALF_LENGTH - 4; px += 14) {
    const tz = strips.sidewalkCity[0] + 1.3;
    if (crossStreets.some((s) => px > s.x0 - 2 && px < s.x1 + 2) || nearLight(px, tz)) continue;
    sidewalkTrees.push({ x: px + rng.range(-1, 1), z: tz, rotY: rng.range(0, 6.28), scale: rng.range(0.8, 1.15) });
  }
  for (const st of crossStreets) {
    for (let tz = strips.blocks[0] + 6; tz < strips.blocks[1] - 4; tz += 13) {
      for (const tx of [st.x0 + 1.5, st.x1 - 1.5]) {
        sidewalkTrees.push({ x: tx, z: tz + rng.range(-1.5, 1.5), rotY: rng.range(0, 6.28), scale: rng.range(0.75, 1.05) });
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

  const bikeMarks: Rect[] = [];
  const bikeMid = (strips.bikeLane[0] + strips.bikeLane[1]) / 2;
  for (let lx = -L; lx < L; lx += 4) bikeMarks.push({ x0: lx, x1: lx + 1.8, z0: bikeMid - 0.05, z1: bikeMid + 0.05 });

  return {
    seed,
    bounds,
    strips,
    blocks,
    crossStreets,
    buildings,
    kiosks,
    streetLights,
    palms,
    benches,
    umbrellas,
    lifeguardPosts,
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

/** Altura da areia (função do relevo usada na geometria e na colocação de objetos). */
export function sandHeightAt(z: number): number {
  if (z >= 0) return 0.15;
  if (z >= -58) return -0.55 * Math.pow(-z / 58, 2.4);
  return -0.55 - (-58 - z) * 0.09;
}

/** Relevo dos morros ao fundo, em coordenadas do mundo (puro e determinístico). */
export function createHillHeight(seed: number, startZ: number) {
  const rng = createRng(seed + 2);
  const bumps = Array.from({ length: 16 }, () => ({ x: rng.range(-700, 700), z: rng.range(90, 560), h: rng.range(25, 95), r: rng.range(45, 140) }));
  const smooth = (e0: number, e1: number, v: number) => {
    const t = Math.min(1, Math.max(0, (v - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  };
  return (x: number, z: number): number => {
    const wz = z - startZ; // distância a partir do fim da rua de trás
    const base = smooth(18, 320, wz) * 55;
    let peaks = 0;
    for (const b of bumps) peaks += b.h * Math.exp(-(((x - b.x) ** 2) + ((wz - b.z) ** 2)) / (b.r * b.r));
    const ridges = 9 * Math.sin(x / 63 + wz / 41) + 5 * Math.sin(x / 23 - wz / 17) + 3 * Math.sin(x / 9.5 + wz / 13);
    return (base + peaks + ridges * smooth(30, 160, wz)) * smooth(10, 90, wz) - 0.3;
  };
}
