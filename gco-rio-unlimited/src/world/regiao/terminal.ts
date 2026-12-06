import { AEROPORTO } from "./aeroporto";

/**
 * Terminal de passageiros do Aeroporto Internacional Baía Serena (v0.15.0):
 * medidas e móveis do saguão em dados puros (a montagem em 3D, a colisão, as
 * pessoas e os testes leem daqui).
 *
 * Um saguão só, de 400 × 70 m e pé-direito de 12 m, sob uma cobertura que
 * avança 24 m sobre o meio-fio. Do norte (lado terra) para o sul (lado ar):
 *
 *     z 466  fachada de vidro com 4 entradas (embarque a oeste, desembarque a leste)
 *            check-in: 4 ilhas de balcões           esteiras de bagagem
 *     z 431  inspeção de segurança (4 raios-x)     saída do desembarque
 *            café, banca, colunas
 *            salas de embarque: cadeiras e balcão de cada portão
 *     z 396  fachada de vidro do pátio (pontes de embarque por fora)
 *
 * Coordenadas do mundo; alturas a partir do piso do terminal.
 */

const T = AEROPORTO.terminal;

/** Piso do terminal e do meio-fio: na altura da calçada da avenida (meio-fio de 15 cm). */
export const TERMINAL_FLOOR = AEROPORTO.area.y - 0.35 + 0.15;
/** Teto do saguão (forro) e a cobertura (laje de cima). */
export const TERMINAL_CEILING = 12;
export const TERMINAL_ROOF = { y0: 15.6, y1: 17, land: 24, air: 6, side: 5 } as const;
/** Linha da inspeção de segurança (divisória de 3,2 m). */
export const SECURITY_Z = 430;
/** Até onde vai o piso do meio-fio (encosta na calçada da avenida). */
export const CURB_Z = 498.1;

export interface TBox {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  /** Alturas a partir do piso. */
  h0: number;
  h1: number;
  kind: string;
}

export interface TSpot {
  x: number;
  z: number;
  yaw: number;
  /** Altura do assento (sentado) ou null (de pé). */
  seat: number | null;
  role: "atendente" | "passageiro";
}

export interface TSign {
  x: number;
  z: number;
  /** Altura do centro. */
  y: number;
  w: number;
  h: number;
  /** Para onde a placa olha: +1 = norte (+z), −1 = sul. */
  facing: 1 | -1;
  text: string;
  style: "embarque" | "desembarque" | "cia" | "portao" | "loja" | "seguranca" | "saida";
}

export const TERMINAL_LAYOUT = {
  /** Entradas na fachada do lado terra (centro x e largura do vão). */
  entrances: [
    { x: -2545, w: 7, label: "EMBARQUE" },
    { x: -2485, w: 7, label: "EMBARQUE" },
    { x: -2335, w: 7, label: "DESEMBARQUE" },
    { x: -2265, w: 7, label: "DESEMBARQUE" },
  ],
  /** Ilhas de check-in (centro x), de z 437 a 455, com o nome da companhia. */
  islands: [
    { x: -2575, airline: "SERENA AIR" },
    { x: -2515, airline: "ATLÂNTICA" },
    { x: -2455, airline: "ROTA SUL" },
    { x: -2395, airline: "VOAMAR" },
  ],
  islandZ: [437, 455] as const,
  /** Largura da ilha: balcão (0,6 m) dos dois lados, corredor das atendentes e a esteira no meio. */
  islandW: 4,
  /** Raios-x da inspeção (centro x de cada fila). */
  lanes: [-2436, -2428, -2420, -2412],
  /** Vão da saída do desembarque na divisória. */
  arrivalsExit: { x0: -2265, x1: -2245 },
  /** Esteiras de bagagem (centro). */
  carousels: [
    { x: -2300, z: 444 },
    { x: -2230, z: 444 },
  ],
  /** Colunas redondas do saguão. */
  columns: { xs: [-2540, -2470, -2400, -2330, -2260], zs: [413, 446], r: 0.6 },
  /** Fileiras de cadeiras de cada portão (z de cada fileira). */
  seatRows: [406, 409, 412, 415],
  /** Café e banca de jornal no lado ar. */
  cafe: { x0: -2532, x1: -2508, z0: 419, z1: 426, name: "CAFÉ BRISA" },
  banca: { x0: -2356, x1: -2344, z0: 420, z1: 425, name: "BANCA MARÉ" },
} as const;

/** Balcões, divisórias, esteiras e tudo o que bloqueia o caminho dentro do saguão. */
export function terminalSolids(): TBox[] {
  const L = TERMINAL_LAYOUT;
  const out: TBox[] = [];
  const box = (x0: number, x1: number, z0: number, z1: number, h0: number, h1: number, kind: string) => out.push({ x0, x1, z0, z1, h0, h1, kind });
  // ilhas de check-in: balcões dos dois lados, a esteira no meio e o corredor das atendentes entre eles
  const hw = L.islandW / 2;
  for (const i of L.islands) {
    box(i.x - hw, i.x - hw + 0.6, L.islandZ[0], L.islandZ[1], 0, 1.1, "balcao-checkin");
    box(i.x + hw - 0.6, i.x + hw, L.islandZ[0], L.islandZ[1], 0, 1.1, "balcao-checkin");
    box(i.x - 0.5, i.x + 0.5, L.islandZ[0], L.islandZ[1], 0, 0.75, "esteira-checkin");
  }
  // divisória da segurança: de ponta a ponta, menos as filas dos raios-x e a saída do desembarque
  const gaps: Array<[number, number]> = [];
  for (const lx of L.lanes) gaps.push([lx - 0.6, lx + 1.2]);
  gaps.push([L.arrivalsExit.x0, L.arrivalsExit.x1]);
  gaps.sort((a, b) => a[0] - b[0]);
  let x: number = T.x0;
  for (const [g0, g1] of gaps) {
    if (g0 > x) box(x, g0, SECURITY_Z - 0.1, SECURITY_Z + 0.1, 0, 3.2, "divisoria");
    x = g1;
  }
  if (x < T.x1) box(x, T.x1, SECURITY_Z - 0.1, SECURITY_Z + 0.1, 0, 3.2, "divisoria");
  for (const lx of L.lanes) {
    // raio-x: a esteira atravessa a divisória
    box(lx - 2.4, lx - 1.2, SECURITY_Z - 4, SECURITY_Z + 4, 0, 1.3, "raiox");
    // pórtico detector: dois pés finos (passagem entre eles)
    box(lx - 0.6, lx - 0.45, SECURITY_Z - 0.4, SECURITY_Z + 0.4, 0, 2.3, "portico");
    box(lx + 1.05, lx + 1.2, SECURITY_Z - 0.4, SECURITY_Z + 0.4, 0, 2.3, "portico");
  }
  for (const c of L.carousels) box(c.x - 2.6, c.x + 2.6, c.z - 7, c.z + 7, 0, 0.75, "esteira");
  for (const cx of L.columns.xs) for (const cz of L.columns.zs) box(cx - L.columns.r, cx + L.columns.r, cz - L.columns.r, cz + L.columns.r, 0, TERMINAL_CEILING, "coluna");
  // salas de embarque: balcão do portão e as fileiras de cadeiras
  for (const g of AEROPORTO.gates) {
    box(g - 1.6, g + 1.6, 400.6, 402.2, 0, 1.1, "balcao-portao");
    for (const rz of L.seatRows) {
      box(g - 7, g - 1, rz - 0.35, rz + 0.35, 0, 0.85, "cadeiras");
      box(g + 1, g + 7, rz - 0.35, rz + 0.35, 0, 0.85, "cadeiras");
    }
  }
  const C = L.cafe;
  box(C.x0, C.x1, C.z0, C.z0 + 1, 0, 1.1, "cafe-balcao");
  box(C.x0, C.x1, C.z1 - 0.6, C.z1, 0, 2.6, "cafe-fundo");
  const B = L.banca;
  box(B.x0, B.x1, B.z0, B.z1, 0, 2.4, "banca");
  return out;
}

/** Lugares das pessoas: atendentes no check-in, no café e nos portões; passageiros de pé e sentados. */
export function terminalSpots(): TSpot[] {
  const L = TERMINAL_LAYOUT;
  const out: TSpot[] = [];
  const hw = L.islandW / 2;
  for (const i of L.islands) {
    for (const s of [-1, 1]) {
      for (const z of [440, 446, 452]) {
        // atendente atrás do balcão, passageiro na frente (olhando um para o outro)
        out.push({ x: i.x + s * 0.95, z, yaw: s < 0 ? -Math.PI / 2 : Math.PI / 2, seat: null, role: "atendente" });
        out.push({ x: i.x + s * (hw + 0.6), z, yaw: s < 0 ? Math.PI / 2 : -Math.PI / 2, seat: null, role: "passageiro" });
      }
    }
  }
  // fila na inspeção
  for (const lx of L.lanes) for (let k = 0; k < 2; k++) out.push({ x: lx + 0.3, z: SECURITY_Z + 2 + k * 1.1, yaw: Math.PI, seat: null, role: "passageiro" });
  // café
  out.push({ x: (L.cafe.x0 + L.cafe.x1) / 2, z: L.cafe.z0 + 1.6, yaw: Math.PI, seat: null, role: "atendente" });
  out.push({ x: (L.cafe.x0 + L.cafe.x1) / 2 + 2, z: L.cafe.z0 - 0.6, yaw: 0, seat: null, role: "passageiro" });
  // portões: atendente no balcão e gente sentada esperando (virada para o pátio)
  AEROPORTO.gates.forEach((g, gi) => {
    out.push({ x: g, z: 399.6, yaw: 0, seat: null, role: "atendente" });
    L.seatRows.forEach((rz, ri) => {
      for (const side of [-1, 1]) {
        for (let k = 0; k < 10; k++) {
          if ((k * 7 + ri * 3 + gi * 5 + (side > 0 ? 2 : 0)) % 4 !== 0) continue;
          out.push({ x: g + side * (1.3 + k * 0.6), z: rz - 0.08, yaw: Math.PI, seat: 0.45, role: "passageiro" });
        }
      }
    });
  });
  // esperando a mala na esteira
  for (const c of L.carousels) for (const dz of [-4, 0, 4]) out.push({ x: c.x + 3.4, z: c.z + dz, yaw: -Math.PI / 2, seat: null, role: "passageiro" });
  return out;
}

/** Placas do saguão (a fachada tem as dela no 3D). */
export function terminalSigns(): TSign[] {
  const L = TERMINAL_LAYOUT;
  const out: TSign[] = [];
  for (const e of L.entrances) out.push({ x: e.x, z: T.z1 + 0.25, y: 5.2, w: 9, h: 1.3, facing: 1, text: e.label, style: e.label === "EMBARQUE" ? "embarque" : "desembarque" });
  for (const i of L.islands) for (const f of [1, -1] as const) out.push({ x: i.x, z: (L.islandZ[0] + L.islandZ[1]) / 2 + f * 9.05, y: 3.6, w: 4, h: 0.9, facing: f, text: i.airline, style: "cia" });
  AEROPORTO.gates.forEach((g, k) => out.push({ x: g, z: 400.3, y: 3.6, w: 4, h: 1, facing: 1, text: `PORTÃO ${k + 1}`, style: "portao" }));
  out.push({ x: -2424, z: SECURITY_Z + 0.15, y: 3.9, w: 12, h: 1, facing: 1, text: "INSPEÇÃO DE SEGURANÇA", style: "seguranca" });
  out.push({ x: (L.arrivalsExit.x0 + L.arrivalsExit.x1) / 2, z: SECURITY_Z - 0.15, y: 3.9, w: 8, h: 1, facing: -1, text: "SAÍDA", style: "saida" });
  out.push({ x: (L.cafe.x0 + L.cafe.x1) / 2, z: L.cafe.z1 - 0.62, y: 3.2, w: 10, h: 1.1, facing: 1, text: L.cafe.name, style: "loja" });
  out.push({ x: (L.banca.x0 + L.banca.x1) / 2, z: L.banca.z0 - 0.02, y: 2.9, w: 8, h: 0.9, facing: -1, text: L.banca.name, style: "loja" });
  return out;
}

/** Voos do painel (destinos fictícios). */
export const FLIGHTS = {
  partidas: [
    ["14:05", "SA 1204", "PORTO SERENO", "1", "EMBARQUE"],
    ["14:20", "AT 3310", "VALE DOURADO", "2", "CONFIRMADO"],
    ["14:35", "RS 0871", "NOVA AURORA", "3", "CONFIRMADO"],
    ["14:50", "VM 2207", "PEDRA AZUL", "4", "ATRASADO"],
    ["15:10", "SA 1418", "BAÍA CLARA", "5", "CONFIRMADO"],
    ["15:25", "AT 3522", "MONTE ALTO", "6", "CONFIRMADO"],
    ["15:40", "RS 0903", "ILHA VERDE", "2", "CONFIRMADO"],
    ["16:00", "VM 2415", "CAMPO LARGO", "1", "CONFIRMADO"],
  ],
  chegadas: [
    ["13:40", "SA 1203", "PORTO SERENO", "1", "ATERRISSOU"],
    ["13:55", "AT 3309", "VALE DOURADO", "2", "ATERRISSOU"],
    ["14:15", "RS 0870", "NOVA AURORA", "2", "ESTIMADO 14:22"],
    ["14:30", "VM 2206", "PEDRA AZUL", "1", "NO HORÁRIO"],
    ["14:45", "SA 1417", "BAÍA CLARA", "2", "NO HORÁRIO"],
    ["15:05", "AT 3521", "MONTE ALTO", "1", "NO HORÁRIO"],
    ["15:20", "RS 0902", "ILHA VERDE", "2", "NO HORÁRIO"],
    ["15:50", "VM 2414", "CAMPO LARGO", "1", "NO HORÁRIO"],
  ],
} as const;

/**
 * Caminho livre no saguão? Grade de `cell` m: anda de uma célula para a
 * vizinha se a célula não encostar (com folga `r`, o raio de quem anda) em
 * nada do que bloqueia. Devolve as células alcançadas a partir de (x, z).
 */
export function terminalReach(x: number, z: number, cell = 0.5, r = 0.35): (x: number, z: number) => boolean {
  const solids = terminalSolids();
  const nx = Math.ceil((T.x1 - T.x0) / cell);
  const nz = Math.ceil((T.z1 - T.z0) / cell);
  const free = new Uint8Array(nx * nz);
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < nz; j++) {
      const cx = T.x0 + (i + 0.5) * cell;
      const cz = T.z0 + (j + 0.5) * cell;
      const wall = cx < T.x0 + r || cx > T.x1 - r || cz < T.z0 + r || cz > T.z1 - r;
      free[i * nz + j] = wall || solids.some((b) => cx > b.x0 - r && cx < b.x1 + r && cz > b.z0 - r && cz < b.z1 + r) ? 0 : 1;
    }
  }
  const seen = new Uint8Array(nx * nz);
  const i0 = Math.floor((x - T.x0) / cell);
  const j0 = Math.floor((z - T.z0) / cell);
  const stack: number[] = [];
  if (free[i0 * nz + j0]) {
    seen[i0 * nz + j0] = 1;
    stack.push(i0 * nz + j0);
  }
  while (stack.length) {
    const k = stack.pop()!;
    const i = Math.floor(k / nz);
    const j = k % nz;
    for (const [di, dj] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const a = i + di;
      const b = j + dj;
      if (a < 0 || b < 0 || a >= nx || b >= nz) continue;
      const q = a * nz + b;
      if (free[q] && !seen[q]) {
        seen[q] = 1;
        stack.push(q);
      }
    }
  }
  return (px, pz) => {
    const a = Math.floor((px - T.x0) / cell);
    const b = Math.floor((pz - T.z0) / cell);
    return a >= 0 && b >= 0 && a < nx && b < nz && seen[a * nz + b] === 1;
  };
}

/** Quantas pessoas o saguão mostra em cada nível de qualidade. */
export const TERMINAL_CROWD: Record<string, number> = { low: 18, medium: 30, high: 48, ultra: 64, cinematic: 64 };

/**
 * A ordem em que as pessoas aparecem (o nível de qualidade corta a lista):
 * primeiro o check-in do meio de cada ilha, depois a fila da inspeção, o café,
 * os atendentes dos portões, as esteiras, quem espera sentado e, por último,
 * o resto do check-in. Assim até o celular mais fraco vê um saguão com vida.
 */
export function terminalCrowdOrder(spots: TSpot[] = terminalSpots()): TSpot[] {
  const L = TERMINAL_LAYOUT;
  const isIsland = (s: TSpot) => L.islands.some((i) => Math.abs(s.x - i.x) < L.islandW / 2 + 1) && s.z >= 438 && s.z <= 454;
  const groups: TSpot[][] = [[], [], [], [], [], [], []];
  for (const s of spots) {
    if (isIsland(s)) groups[s.z === 446 ? 0 : 6]!.push(s);
    else if (Math.abs(s.z - SECURITY_Z) < 4) groups[1]!.push(s);
    else if (s.x >= L.cafe.x0 - 3 && s.x <= L.cafe.x1 + 3 && s.z >= L.cafe.z0 - 2 && s.z <= L.cafe.z1) groups[2]!.push(s);
    else if (s.role === "atendente") groups[3]!.push(s);
    else if (s.seat === null) groups[4]!.push(s);
    else groups[5]!.push(s);
  }
  return groups.flat();
}
