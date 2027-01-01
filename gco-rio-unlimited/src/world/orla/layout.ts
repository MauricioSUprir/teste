import { createRng } from "../../core/math";

/**
 * Layout de dados da orla fictícia (Fase 01). Função pura e determinística:
 * mesma semente, mesma cidade. Não depende do motor gráfico, então pode ser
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

export type BuildingStyle = "deco" | "modern" | "classic";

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

export interface OrlaLayout {
  seed: number;
  bounds: Rect;
  /** Coordenadas Z das faixas paralelas à praia. */
  strips: {
    waterEdge: number;
    sandStart: number;
    calcadao: [number, number];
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
  /** Faixas de pedestres: retângulos das listras. */
  crosswalkStripes: Rect[];
  /** Tracejado e linhas de bordo das pistas. */
  laneMarks: Rect[];
  spawn: { x: number; z: number; yaw: number };
}

export const ORLA_HALF_LENGTH = 300;
const BLOCK_LENGTH = 112;
const STREET_WIDTH = 14;

const KIOSK_NAMES = ["Quiosque Brisa", "Quiosque Coqueiral", "Quiosque Onda Verde", "Quiosque Pôr do Sol", "Quiosque Maré Alta"];

export function createOrlaLayout(seed = 2026): OrlaLayout {
  const rng = createRng(seed);
  const strips: OrlaLayout["strips"] = {
    waterEdge: -58,
    sandStart: 0,
    calcadao: [0, 10],
    roadSea: [10, 17.5],
    median: [17.5, 21.5],
    roadCity: [21.5, 29],
    sidewalkCity: [29, 34],
    blocks: [34, 108],
    backStreet: [108, 122],
  };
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
  const styles: BuildingStyle[] = ["deco", "modern", "classic"];
  blocks.forEach((b, bi) => {
    for (const facing of [-1, 1] as const) {
      let cx = b.x0;
      let li = 0;
      while (b.x1 - cx > 9) {
        let w = rng.range(14, 26);
        if (b.x1 - cx - w < 12) w = b.x1 - cx; // último lote absorve a sobra
        const depth = facing === -1 ? rng.range(22, 30) : rng.range(16, 24);
        const z0 = facing === -1 ? b.z0 : b.z1 - depth;
        const style = rng.pick(styles);
        buildings.push({
          id: `b${bi}-${facing === -1 ? "f" : "t"}${li++}`,
          rect: { x0: cx, x1: cx + w, z0, z1: z0 + depth },
          floors: facing === -1 ? rng.int(8, 13) : rng.int(4, 11),
          groundFloorHeight: 4.2,
          floorHeight: 3,
          style,
          colorIndex: rng.int(0, 7),
          facing,
          balconies: style !== "modern" ? rng.chance(0.85) : rng.chance(0.5),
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

  // Postes: lado do calçadão e lado dos prédios.
  const streetLights: PointSpec[] = [];
  for (let px = -ORLA_HALF_LENGTH + 12; px < ORLA_HALF_LENGTH; px += 32) {
    streetLights.push({ x: px, z: strips.calcadao[1] - 0.8, rotY: 0 });
    streetLights.push({ x: px + 16, z: strips.sidewalkCity[0] + 0.8, rotY: Math.PI });
  }

  // Palmeiras: canteiro central e calçadão.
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
  for (const [z0, z1] of [strips.roadSea, strips.roadCity]) {
    const mid = (z0 + z1) / 2;
    for (let lx = -ORLA_HALF_LENGTH; lx < ORLA_HALF_LENGTH; lx += 10) {
      if (crossStreets.some((s) => lx + 4 > s.x0 - 3 && lx < s.x1 + 3)) continue;
      laneMarks.push({ x0: lx, x1: lx + 4, z0: mid - 0.07, z1: mid + 0.07 });
    }
  }
  laneMarks.push({ x0: -ORLA_HALF_LENGTH, x1: ORLA_HALF_LENGTH, z0: strips.median[0] - 0.35, z1: strips.median[0] - 0.22 });
  laneMarks.push({ x0: -ORLA_HALF_LENGTH, x1: ORLA_HALF_LENGTH, z0: strips.median[1] + 0.22, z1: strips.median[1] + 0.35 });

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
    crosswalkStripes,
    laneMarks,
    spawn: { x: -24, z: 5, yaw: Math.PI / 2 },
  };
}

export const rectsOverlap = (a: Rect, b: Rect, eps = 1e-6): boolean =>
  a.x0 < b.x1 - eps && b.x0 < a.x1 - eps && a.z0 < b.z1 - eps && b.z0 < a.z1 - eps;

export const pointInRect = (x: number, z: number, r: Rect): boolean => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;

/** Altura do topo do prédio. */
export const buildingHeight = (b: BuildingSpec): number => b.groundFloorHeight + b.floors * b.floorHeight;
