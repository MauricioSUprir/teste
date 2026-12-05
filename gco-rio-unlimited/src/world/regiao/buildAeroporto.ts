import { Color3 } from "@babylonjs/core/Maths/math.color";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { addWet } from "../../render/weatherMaterials";
import { addGrime } from "../../render/grimeMaterials";
import type { Geo, RGBA, V3 } from "../favela/geo";
import { FRAGATA } from "../../air/flight";
import { AEROPORTO } from "./aeroporto";
import { paintDigits, windsock } from "./buildAero";
import type { OesteCtx } from "./buildOeste";
import { alambradoTexture } from "./texturas";
import type { P2 } from "./spline";

const UP: V3 = [0, 1, 0];
const WHITE: RGBA = [0.95, 0.95, 0.93, 1];
const YELLOW: RGBA = [1, 0.74, 0.1, 1];

/**
 * Aeroporto Internacional Baía Serena, lado ar (v0.15.0):
 *
 * - pista 09/27 de 1800 × 45 m com acostamento, área de escape com divisas
 *   amarelas nas duas pontas, pintura completa (faixas laterais, "piano" das
 *   cabeceiras, números, eixo tracejado, ponto de visada e zona de toque);
 * - pista de táxi paralela, cinco ligações com as faixas de espera e a pista
 *   de táxi do pátio, com as linhas de entrada de cada portão;
 * - luzes: borda da pista (brancas), cabeceira (verdes), fim (vermelhas),
 *   borda da pista de táxi (azuis), luzes de aproximação da 09 e o PAPI;
 * - cerca de alambrado em volta do lado ar, com o portão de serviço aberto;
 * - birutas e as torres de iluminação do pátio.
 *
 * O terminal, a torre, os hangares e o lado terra ficam em buildTerminal.ts.
 */
export function buildAeroporto(ctx: OesteCtx): { lights: number } {
  const { kit, region, G, mats, emissive } = ctx;
  const { collision, textures } = kit;
  const d = "aeroporto";
  const Y = AEROPORTO.floor;
  const PY = Y + 0.02;
  const R = AEROPORTO.runway;
  const T = AEROPORTO.taxiway;
  const A = AEROPORTO.apron;
  const hw = R.w / 2;
  const thw = T.w / 2;

  // ------------------------------------------------------------ materiais
  const asfalto = textures.surface("asfalto", { tile: 8, env: 0.3, tint: new Color3(0.5, 0.5, 0.52), bump: 0.6 });
  asfalto.name = "aeroporto-asfalto";
  addWet(asfalto, { puddles: 0.45, darken: 0.6 });
  addGrime(asfalto, "asfalto", { amount: 0.5 });
  const acost = textures.surface("asfalto", { tile: 8, env: 0.3, tint: new Color3(0.66, 0.65, 0.62), bump: 0.5 });
  acost.name = "aeroporto-acostamento";
  addWet(acost, { puddles: 0.5, darken: 0.65 });
  addGrime(acost, "asfalto", { amount: 0.5 });
  // concreto do pátio: a textura de asfalto (cinza neutro) clareada, com as juntas das placas pintadas
  const concreto = textures.surface("asfalto", { tile: 7.5, env: 0.3, tint: new Color3(1.78, 1.77, 1.74), bump: 0.35 });
  concreto.name = "aeroporto-concreto";
  addWet(concreto, { puddles: 0.55, darken: 0.65 });
  addGrime(concreto, "piso", { amount: 0.5 });
  const tinta = kit.pbr("pintura-aeroporto", Color3.White(), 0.7);
  tinta.zOffset = -2;
  const lente = (name: string, c: Color3): PBRMaterial => {
    const m = kit.pbr(name, c.scale(0.6), 0.3);
    m.emissiveColor = c;
    m.emissiveIntensity = 0;
    emissive.push(m);
    return m;
  };
  const lens = {
    b: G(d, lente("aero-luz-branca", new Color3(1, 0.95, 0.82)), false, false),
    g: G(d, lente("aero-luz-verde", new Color3(0.2, 1, 0.4)), false, false),
    r: G(d, lente("aero-luz-vermelha", new Color3(1, 0.15, 0.1)), false, false),
    a: G(d, lente("aero-luz-azul", new Color3(0.25, 0.45, 1)), false, false),
  };
  const tela = kit.pbr("alambrado", Color3.White(), 0.5, alambradoTexture(kit.scene));
  tela.useAlphaFromAlbedoTexture = true;
  // misturado (não recortado): de perto o arame fino, de longe um véu cinza leve
  tela.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
  tela.backFaceCulling = false;
  tela.twoSidedLighting = true;
  tela.metallic = 0.2;
  // o reflexo não pode tapar os furos da tela (o padrão do PBR desenha o brilho por cima do alfa)
  tela.useRadianceOverAlpha = false;
  tela.useSpecularOverAlpha = false;

  const floorQuad = (g: Geo, x0: number, x1: number, z0: number, z1: number, y: number, color: RGBA = [1, 1, 1, 1]) =>
    g.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], UP, [x0, z0, x1, z0, x1, z1, x0, z1], color);

  // ------------------------------------------------------------ pavimentos
  const pista = G(d, asfalto, false, false);
  const ombro = G(d, acost, false, false);
  const patio = G(d, concreto, false, false);
  floorQuad(pista, R.x0, R.x1, R.z - hw, R.z + hw, Y);
  for (const s of [-1, 1]) floorQuad(ombro, R.x0 - 60, R.x1 + 60, Math.min(R.z + s * hw, R.z + s * (hw + R.shoulder)), Math.max(R.z + s * hw, R.z + s * (hw + R.shoulder)), Y - 0.005);
  // áreas de escape nas pontas (asfalto claro com divisas amarelas)
  floorQuad(ombro, R.x0 - 60, R.x0, R.z - hw, R.z + hw, Y - 0.005);
  floorQuad(ombro, R.x1, R.x1 + 60, R.z - hw, R.z + hw, Y - 0.005);
  // pista de táxi e ligações
  floorQuad(pista, T.x0 - thw, T.x1 + thw, T.z - thw, T.z + thw, Y);
  for (const x of AEROPORTO.links) floorQuad(pista, x - thw, x + thw, R.z + hw + R.shoulder, T.z - thw, Y);
  // pátio (encosta na borda norte da pista de táxi, sem sobrepor)
  floorQuad(patio, A.x0, A.x1, T.z + thw, A.z1, Y);
  // juntas das placas de concreto (7,5 m), riscos escuros finos
  const matJunta = kit.pbr("aeroporto-juntas", Color3.White(), 1);
  matJunta.zOffset = -1;
  matJunta.environmentIntensity = 0.15;
  const junta = G(d, matJunta, true, false);
  const JY = Y + 0.008;
  const jc: RGBA = [0.22, 0.22, 0.21, 1];
  for (let x = A.x0 + 7.5; x < A.x1 - 1; x += 7.5) junta.quad([x - 0.06, JY, T.z + thw], [x + 0.06, JY, T.z + thw], [x + 0.06, JY, A.z1], [x - 0.06, JY, A.z1], UP, [0, 0, 1, 0, 1, 1, 0, 1], jc);
  for (let z = T.z + thw + 7.5; z < A.z1 - 1; z += 7.5) junta.quad([A.x0, JY, z - 0.06], [A.x1, JY, z - 0.06], [A.x1, JY, z + 0.06], [A.x0, JY, z + 0.06], UP, [0, 0, 1, 0, 1, 1, 0, 1], jc);

  // ------------------------------------------------------------ pintura
  const paint = G(d, tinta, true, false);
  const rect = (x0: number, x1: number, z0: number, z1: number, c: RGBA = WHITE) => floorQuad(paint, Math.min(x0, x1), Math.max(x0, x1), Math.min(z0, z1), Math.max(z0, z1), PY, c);
  const line = (pts: readonly P2[], w: number, c: RGBA, dash = 0, gap = 0) => {
    for (let i = 0; i + 1 < pts.length; i++) {
      const [ax, az] = pts[i]!;
      const [bx, bz] = pts[i + 1]!;
      const L = Math.hypot(bx - ax, bz - az) || 1;
      const ux = (bx - ax) / L;
      const uz = (bz - az) / L;
      const nx = -uz * (w / 2);
      const nz = ux * (w / 2);
      const pieces: Array<[number, number]> = dash > 0 ? [] : [[0, L]];
      if (dash > 0) for (let s = 0; s < L; s += dash + gap) pieces.push([s, Math.min(L, s + dash)]);
      for (const [s0, s1] of pieces) {
        const a: V3 = [ax + ux * s0, PY, az + uz * s0];
        const b: V3 = [ax + ux * s1, PY, az + uz * s1];
        paint.quad([a[0] + nx, PY, a[2] + nz], [b[0] + nx, PY, b[2] + nz], [b[0] - nx, PY, b[2] - nz], [a[0] - nx, PY, a[2] - nz], UP, [0, 0, 1, 0, 1, 1, 0, 1], c);
      }
    }
  };
  // faixas laterais da pista
  for (const s of [-1, 1]) rect(R.x0, R.x1, R.z + s * (hw - 0.3), R.z + s * (hw - 1.2));
  // "piano": 12 barras de 30 × 1,8 m em cada cabeceira
  for (const [x0, x1] of [
    [R.x0 + 6, R.x0 + 36],
    [R.x1 - 36, R.x1 - 6],
  ] as const) {
    for (const s of [-1, 1]) for (let k = 0; k < 6; k++) rect(x0, x1, R.z + s * (1.8 + 3.6 * k), R.z + s * (3.6 + 3.6 * k));
    // faixa transversal da cabeceira
    const xt = x0 < R.x0 + 50 ? R.x0 + 1 : R.x1 - 4;
    rect(xt, xt + 3, R.z - hw + 1.2, R.z + hw - 1.2);
  }
  // números (18 m de altura): 09 lido por quem vem do oeste, 27 por quem vem do leste
  const digits = { w: 7, h: 18, t: 1.8 };
  paintDigits(paint, "09", R.x0 + 60, R.z, 1, 0, PY, digits, WHITE);
  paintDigits(paint, "27", R.x1 - 60, R.z, -1, 0, PY, digits, WHITE);
  // eixo tracejado (30 m pintados, 20 m de intervalo)
  line(
    [
      [R.x0 + 85, R.z],
      [R.x1 - 85, R.z],
    ],
    0.9,
    WHITE,
    30,
    20,
  );
  // ponto de visada (a 300 m) e zona de toque (150, 450, 600 e 750 m), nas duas cabeceiras
  for (const dir of [1, -1]) {
    const th = dir > 0 ? R.x0 : R.x1;
    const at = (m: number) => th + dir * m;
    for (const s of [-1, 1]) rect(at(300), at(345), R.z + s * 9, R.z + s * 17);
    const tdz: ReadonlyArray<readonly [number, number]> = [
      [150, 3],
      [450, 2],
      [600, 2],
      [750, 1],
    ];
    for (const [m, n] of tdz) for (const s of [-1, 1]) for (let k = 0; k < n; k++) rect(at(m), at(m + 22.5), R.z + s * (9 + 3 * k), R.z + s * (10.8 + 3 * k));
    // divisas amarelas na área de escape
    for (let k = 0; k < 3; k++) {
      const x0 = th - dir * (12 + k * 16);
      line(
        [
          [x0, R.z - hw + 3],
          [x0 - dir * 10, R.z],
          [x0, R.z + hw - 3],
        ],
        1.6,
        YELLOW,
      );
    }
  }
  // pista de táxi: eixo amarelo; ligações até o eixo da pista; faixas de espera
  line(
    [
      [T.x0, T.z],
      [T.x1, T.z],
    ],
    0.3,
    YELLOW,
  );
  for (const x of AEROPORTO.links) {
    line(
      [
        [x, R.z],
        [x, T.z],
      ],
      0.3,
      YELLOW,
    );
    // espera: duas contínuas do lado da pista de táxi, duas tracejadas do lado da pista
    const zh = R.z + 60;
    for (const [dz, dash] of [
      [0, 1],
      [0.9, 1],
      [1.8, 0],
      [2.7, 0],
    ] as const)
      line(
        [
          [x - thw + 0.5, zh + dz],
          [x + thw - 0.5, zh + dz],
        ],
        0.3,
        YELLOW,
        dash ? 1.2 : 0,
        dash ? 0.9 : 0,
      );
  }
  // pátio: pista de táxi do pátio, as entradas e as linhas de cada portão
  const L = AEROPORTO.taxilane;
  line(
    [
      [L.x0, L.z],
      [L.x1, L.z],
    ],
    0.3,
    YELLOW,
  );
  for (const x of L.entries)
    line(
      [
        [x, T.z],
        [x, L.z],
      ],
      0.3,
      YELLOW,
    );
  for (const x of AEROPORTO.gates) {
    line(
      [
        [x, L.z],
        [x, AEROPORTO.gateNoseZ - 2],
      ],
      0.3,
      YELLOW,
    );
    rect(x - 3, x + 3, AEROPORTO.gateNoseZ - 0.3, AEROPORTO.gateNoseZ + 0.3, YELLOW);
    // área de segurança de cada vaga (vermelha) e a faixa de equipamentos
    const red: RGBA = [0.86, 0.16, 0.12, 1];
    line(
      [
        [x - 22, AEROPORTO.gateNoseZ + 14],
        [x - 22, AEROPORTO.gateNoseZ - 44],
        [x + 22, AEROPORTO.gateNoseZ - 44],
        [x + 22, AEROPORTO.gateNoseZ + 14],
      ],
      0.25,
      red,
    );
  }
  // vaga do jatinho do jogador: entrada vinda da pista de táxi do pátio e a barra de parada
  const ps = AEROPORTO.playerStand;
  line(
    [
      [L.x1, L.z],
      [ps.x, L.z],
      [ps.x, ps.z - 8],
    ],
    0.3,
    YELLOW,
  );
  rect(ps.x - 3, ps.x + 3, ps.z - 8.3, ps.z - 7.7, YELLOW);
  paintDigits(paint, "1", ps.x + 9, ps.z - 4, 0, -1, PY, { w: 1.6, h: 3, t: 0.4 }, YELLOW);
  // vaga do avião de linha: linha de entrada desde a faixa do pátio e a barra de parada do nariz
  const ls = AEROPORTO.linerStand;
  const lnose = ls.z - (FRAGATA.length - FRAGATA.tail);
  line(
    [
      [ls.x, L.z],
      [ls.x, lnose],
    ],
    0.3,
    YELLOW,
  );
  rect(ls.x - 4, ls.x + 4, lnose - 0.3, lnose + 0.3, YELLOW);
  paintDigits(paint, "2", ls.x + 12, lnose + 4, 0, -1, PY, { w: 1.6, h: 3, t: 0.4 }, YELLOW);

  // ------------------------------------------------------------ luzes
  const poste = G(d, mats.metal, true, false);
  let lights = 0;
  // de noite cada luz vira também um ponto de tamanho fixo na tela (visível de longe)
  const glow: number[] = [];
  const glowColor: number[] = [];
  const GLOW = { b: [1, 0.9, 0.7], g: [0.3, 1, 0.45], r: [1, 0.2, 0.12], a: [0.35, 0.5, 1] } as const;
  const dot = (x: number, y: number, z: number, k: keyof typeof GLOW) => {
    glow.push(x, y, z);
    glowColor.push(...GLOW[k], 1);
  };
  const flush = (x: number, z: number, g: Geo, h = 0.32) => {
    poste.prism(x, Y, z, 0.06, h, 6, [0.85, 0.85, 0.85, 1], false);
    g.prism(x, Y + h, z, 0.2, 0.2, 8, [1, 1, 1, 1]);
    dot(x, Y + h + 0.15, z, g === lens.g ? "g" : g === lens.r ? "r" : g === lens.a ? "a" : "b");
    lights++;
  };
  // borda da pista: a cada 60 m; cabeceira 09 verde, fim (cabeceira 27) vermelho
  for (let x = R.x0; x <= R.x1 + 1e-6; x += 60) for (const s of [-1, 1]) flush(x, R.z + s * (hw + 1), lens.b);
  for (let k = -7; k <= 7; k++) {
    flush(R.x0 - 1.5, R.z + k * 3, lens.g, 0.2);
    flush(R.x1 + 1.5, R.z + k * 3, lens.r, 0.2);
  }
  // borda da pista de táxi (azuis), menos nas ligações e na frente do pátio
  for (let x = T.x0; x <= T.x1 + 1e-6; x += 30) {
    for (const s of [-1, 1]) {
      const z = T.z + s * (thw + 1);
      if (s < 0 && AEROPORTO.links.some((lx) => Math.abs(lx - x) < thw + 2)) continue;
      if (s > 0 && x > A.x0 - 2 && x < A.x1 + 2) continue;
      flush(x, z, lens.a, 0.3);
    }
  }
  // aproximação da 09: barras de luz a cada 30 m até 300 m, com a barra larga a 150 m
  for (let m = 30; m <= 300; m += 30) {
    const x = R.x0 - m;
    const g = region.height(x, R.z);
    const top = Math.max(Y + 0.3, g + 0.6 + m * 0.012);
    if (top - g > 0.5) poste.beam([x, g - 0.3, R.z], [x, top, R.z], 0.12, [0.85, 0.36, 0.12, 1]);
    const half = m === 150 ? 15 : 2.4;
    poste.beam([x, top, R.z - half], [x, top, R.z + half], 0.08, [0.6, 0.6, 0.62, 1]);
    for (let z = -half; z <= half + 1e-6; z += m === 150 ? 2.5 : 1.2) {
      lens.b.prism(x, top, R.z + z, 0.18, 0.18, 6, [1, 1, 1, 1]);
      dot(x, top + 0.2, R.z + z, "b");
      lights++;
    }
  }
  // PAPI da 09 (à esquerda de quem pousa, a 300 m): duas brancas e duas vermelhas = na rampa
  for (let k = 0; k < 4; k++) {
    const x = R.x0 + 300;
    const z = R.z + hw + 15 + k * 9;
    poste.box(x, Y, z, 1.2, 0.7, 2, 0, [0.85, 0.85, 0.85, 1]);
    (k < 2 ? lens.r : lens.b).box(x - 0.62, Y + 0.25, z, 0.05, 0.3, 1.4, 0);
    dot(x - 0.7, Y + 0.4, z, k < 2 ? "r" : "b");
    lights++;
  }

  // ------------------------------------------------------------ cerca
  const fence = G(d, tela, false, false);
  const met = G(d, mats.metal, true, false);
  const fenceH = 2.4;
  const grey: RGBA = [0.62, 0.64, 0.66, 1];
  for (const run of AEROPORTO.fence) {
    for (let i = 0; i + 1 < run.length; i++) {
      const [ax, az] = run[i]!;
      const [bx, bz] = run[i + 1]!;
      const Lseg = Math.hypot(bx - ax, bz - az);
      const n = Math.max(1, Math.round(Lseg / 3));
      const ux = (bx - ax) / Lseg;
      const uz = (bz - az) / Lseg;
      const nrm: V3 = [-uz, 0, ux];
      let lo = Infinity;
      for (let k = 0; k <= n; k++) {
        const x = ax + (bx - ax) * (k / n);
        const z = az + (bz - az) * (k / n);
        const g = Math.min(Y, region.height(x, z));
        lo = Math.min(lo, g);
        met.beam([x, g - 0.3, z], [x, Y + fenceH + 0.1, z], 0.09, grey);
        // braço inclinado com o arame farpado (para fora)
        met.beam([x, Y + fenceH + 0.1, z], [x + nrm[0] * -0.45, Y + fenceH + 0.55, z + nrm[2] * -0.45], 0.05, grey);
        if (k === n) break;
        const x2 = ax + (bx - ax) * ((k + 1) / n);
        const z2 = az + (bz - az) * ((k + 1) / n);
        const g2 = Math.min(Y, region.height(x2, z2));
        const s0 = (Lseg * k) / n;
        const s1 = (Lseg * (k + 1)) / n;
        fence.quad([x, g - 0.05, z], [x2, g2 - 0.05, z2], [x2, Y + fenceH, z2], [x, Y + fenceH, z], nrm, [s0, 0, s1, 0, s1, Y + fenceH - g2, s0, Y + fenceH - g], [1, 1, 1, 1]);
      }
      // arame farpado: três fios no braço
      for (let w = 1; w <= 3; w++) {
        const off = 0.15 * w;
        met.beam([ax - nrm[0] * off, Y + fenceH + 0.1 + off, az - nrm[2] * off], [bx - nrm[0] * off, Y + fenceH + 0.1 + off, bz - nrm[2] * off], 0.015, grey);
      }
      collision.addBox(new Vector3((ax + bx) / 2, (lo + Y + fenceH) / 2, (az + bz) / 2), new Vector3(Lseg, Y + fenceH - lo, 0.2), -Math.atan2(uz, ux));
    }
  }
  // portão de serviço: guarita, cancelas abertas e o piso que liga a rua ao pátio
  const G0 = AEROPORTO.serviceGate;
  floorQuad(pista, G0.x - G0.w / 2, G0.x + G0.w / 2, A.z1, AEROPORTO.serviceRoad[AEROPORTO.serviceRoad.length - 1]![1] + 2, Y);
  collision.addBox(new Vector3(G0.x, Y - 0.4, (A.z1 + 416) / 2), new Vector3(G0.w, 0.8, 416 - A.z1));
  const casa = G(d, kit.pbr("aeroporto-reboco", Color3.White(), 0.85));
  const gx = G0.x + G0.w / 2 + 3;
  casa.box(gx, Y, G0.z + 6, 3.2, 2.8, 3.2, 0, [0.94, 0.93, 0.9, 1]);
  casa.box(gx, Y + 2.8, G0.z + 6, 3.8, 0.25, 3.8, 0, [0.4, 0.42, 0.45, 1]);
  G(d, mats.escuro).box(gx - 1.62, Y + 1.0, G0.z + 6, 0.05, 1.2, 2.2, 0, [1, 1, 1, 1]);
  collision.addBox(new Vector3(gx, Y + 1.4, G0.z + 6), new Vector3(3.2, 2.8, 3.2));
  for (const s of [-1, 1]) {
    const px = G0.x + (s * G0.w) / 2;
    met.box(px, Y, G0.z + 1, 0.5, 1.1, 0.5, 0, [0.9, 0.9, 0.9, 1]);
    collision.addBox(new Vector3(px, Y + 0.55, G0.z + 1), new Vector3(0.5, 1.1, 0.5));
    // cancela levantada (listras vermelhas e brancas)
    for (let k = 0; k < 6; k++) {
      const a = 1.25;
      const r0 = 0.2 + k * 1.6;
      const r1 = r0 + 1.6;
      const p0: V3 = [px - s * Math.cos(a) * r0, Y + 1.0 + Math.sin(a) * r0, G0.z + 1];
      const p1: V3 = [px - s * Math.cos(a) * r1, Y + 1.0 + Math.sin(a) * r1, G0.z + 1];
      met.beam(p0, p1, 0.1, k % 2 ? [0.95, 0.95, 0.95, 1] : [0.85, 0.12, 0.1, 1]);
    }
  }

  // ------------------------------------------------------------ birutas e torres de luz
  windsock(ctx, d, R.x0 + 150, R.z + hw + 40, Y);
  windsock(ctx, d, R.x1 - 150, R.z + hw + 40, Y);
  const masts = [A.x0 + 12, -2540, -2400, -2260, A.x1 - 12];
  for (const x of masts) {
    const z = A.z1 - 8;
    met.prism(x, Y - 0.2, z, 0.45, 25, 8, [0.5, 0.52, 0.54, 1], true, 0.25);
    met.box(x, Y + 24.6, z - 0.2, 4.2, 0.3, 1.2, 0, [0.35, 0.36, 0.38, 1]);
    for (let k = -1; k <= 1; k++) lens.b.box(x + k * 1.3, Y + 24.2, z - 0.7, 1, 0.45, 0.25, 0);
    collision.addCylinder(new Vector3(x, Y, z), 25, 0.45);
    kit.cityLights.add({ position: new Vector3(x, Y + 24, z - 1), direction: new Vector3(0, -0.75, -0.66).normalize(), color: new Color3(1, 0.93, 0.8), intensity: 4200, range: 110, angle: 1.55, inner: 0.95 });
  }
  const pts = new Mesh("aeroporto-luzes-de-noite", kit.scene);
  const vd = new VertexData();
  vd.positions = glow;
  vd.colors = glowColor;
  vd.indices = Array.from({ length: glow.length / 3 }, (_, i) => i);
  vd.applyToMesh(pts);
  const matPts = new StandardMaterial("aeroporto-luzes-pontos", kit.scene);
  matPts.disableLighting = true;
  matPts.emissiveColor = Color3.White();
  matPts.pointsCloud = true;
  matPts.pointSize = 3;
  pts.material = matPts;
  pts.isPickable = false;
  pts.setEnabled(false);
  kit.lightingHooks.push((day) => pts.setEnabled(day < 0.45));
  return { lights };
}
