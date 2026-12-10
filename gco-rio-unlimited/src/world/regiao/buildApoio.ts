import type { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { addWet } from "../../render/weatherMaterials";
import { addGrime } from "../../render/grimeMaterials";
import type { RGBA, V3 } from "../favela/geo";
import { canvasTexture } from "../orla/textures";
import { AEROPORTO } from "./aeroporto";
import type { OesteCtx } from "./buildOeste";
import { TERMINAL_FLOOR } from "./terminal";

const UP: V3 = [0, 1, 0];

/**
 * O resto do aeroporto (v0.15.0): torre de controle, hangares de manutenção,
 * quartel dos bombeiros, estacionamento e as pontes de embarque dos seis
 * portões. Geometria nos acumuladores do bairro "aeroporto", colisão em
 * caixas e cilindros, luzes que acendem à noite.
 */
export function buildApoio(ctx: OesteCtx): { lights: number; stalls: number } {
  const { kit, G, mats, emissive } = ctx;
  const { scene, collision, textures } = kit;
  const d = "aeroporto";
  const ground = AEROPORTO.area.y - 0.35;
  const Y = AEROPORTO.floor;
  // reaproveita os materiais que o terminal e o pátio já criaram (mesma chave no acumulador)
  const reuse = (name: string, make: () => PBRMaterial): PBRMaterial => (scene.getMaterialByName(name) as PBRMaterial | null) ?? make();
  const fach = reuse("terminal-fachada", () => kit.pbr("terminal-fachada", Color3.White(), 0.55));
  const ext = G(d, fach, true, true);
  const met = G(d, mats.metal, true, true);
  const chapa = G(d, mats.chapa, true, true);
  const white: RGBA = [0.93, 0.93, 0.92, 1];
  const grey: RGBA = [0.62, 0.64, 0.66, 1];
  const darkGlass: RGBA = [0.14, 0.2, 0.26, 1];
  let lights = 0;
  const lente = (name: string, c: Color3): PBRMaterial => {
    const m = kit.pbr(name, c.scale(0.5), 0.2);
    m.emissiveColor = c;
    m.emissiveIntensity = 0;
    emissive.push(m);
    return m;
  };
  const luz = G(d, lente("aeroporto-apoio-luz", new Color3(1, 0.93, 0.78)), false, false);
  const vermelha = G(d, lente("aeroporto-obstaculo", new Color3(1, 0.1, 0.05)), false, false);
  const cabine = G(d, lente("torre-cabine", new Color3(0.32, 0.4, 0.3)), true, false);

  // ------------------------------------------------------------ torre de controle
  const TW = AEROPORTO.tower;
  const tb = { x0: TW.x - 14, x1: TW.x + 14, z0: TW.z - 12, z1: TW.z + 12, h: 7 };
  ext.box(TW.x, ground - 0.3, TW.z, tb.x1 - tb.x0, tb.h + 0.3, tb.z1 - tb.z0, 0, white);
  // faixa de janelas do prédio da base
  ext.box(TW.x, ground + 2.6, TW.z, tb.x1 - tb.x0 + 0.08, 2.2, tb.z1 - tb.z0 + 0.08, 0, darkGlass);
  ext.box(TW.x, ground + tb.h, TW.z, tb.x1 - tb.x0 + 0.6, 0.4, tb.z1 - tb.z0 + 0.6, 0, grey);
  collision.addBox(new Vector3(TW.x, ground + tb.h / 2, TW.z), new Vector3(tb.x1 - tb.x0, tb.h, tb.z1 - tb.z0));
  const shaftTop = ground + TW.h - 7;
  ext.prism(TW.x, ground + tb.h, TW.z, 3.4, shaftTop - ground - tb.h, 20, [0.86, 0.86, 0.84, 1], false);
  // rasgo de janelas da escada (lado sul e lado norte)
  for (const s of [-1, 1]) ext.box(TW.x, ground + tb.h + 1, TW.z + s * 3.25, 0.9, shaftTop - ground - tb.h - 3, 0.3, 0, darkGlass);
  collision.addCylinder(new Vector3(TW.x, ground + tb.h, TW.z), shaftTop - ground - tb.h, 3.4);
  // varanda, cabine de vidro (alarga em cima) e a cobertura
  ext.prism(TW.x, shaftTop, TW.z, 6.2, 0.5, 16, grey);
  cabine.prism(TW.x, shaftTop + 0.5, TW.z, 6.3, 4.8, 8, [1, 1, 1, 1], false, 7);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2; // nos cantos do prisma de 8 lados
    met.beam([TW.x + Math.cos(a) * 6.3, shaftTop + 0.5, TW.z + Math.sin(a) * 6.3], [TW.x + Math.cos(a) * 7, shaftTop + 5.3, TW.z + Math.sin(a) * 7], 0.16, grey);
  }
  ext.prism(TW.x, shaftTop + 5.3, TW.z, 7.6, 0.9, 16, white);
  ext.prism(TW.x, shaftTop + 6.2, TW.z, 2.4, 1.2, 12, grey);
  met.beam([TW.x, shaftTop + 7.4, TW.z], [TW.x, shaftTop + 14, TW.z], 0.18, grey);
  met.beam([TW.x - 1.2, shaftTop + 7.4, TW.z + 0.8], [TW.x - 1.2, shaftTop + 11, TW.z + 0.8], 0.1, grey);
  vermelha.prism(TW.x, shaftTop + 14, TW.z, 0.3, 0.4, 8, [1, 1, 1, 1]);
  collision.addCylinder(new Vector3(TW.x, shaftTop, TW.z), 7.4, 7.4);
  kit.cityLights.add({ position: new Vector3(TW.x, shaftTop + 3, TW.z), direction: new Vector3(0, -1, 0), color: new Color3(0.8, 1, 0.8), intensity: 300, range: 14, angle: 2.8, inner: 2 });
  lights++;

  // ------------------------------------------------------------ hangares
  const hangarColors: RGBA[] = [
    [0.8, 0.84, 0.88, 1],
    [0.74, 0.8, 0.86, 1],
  ];
  AEROPORTO.hangars.forEach((H, hi) => {
    const wallH = 14;
    const rise = 9;
    const span = H.x1 - H.x0;
    const cxh = (H.x0 + H.x1) / 2;
    const col = hangarColors[hi % hangarColors.length]!;
    // paredes de chapa: fundo (norte) e laterais; a frente (sul) abre para o pátio
    chapa.quad([H.x0, Y, H.z1], [H.x1, Y, H.z1], [H.x1, Y + wallH, H.z1], [H.x0, Y + wallH, H.z1], [0, 0, 1], [H.x0, 0, H.x1, 0, H.x1, wallH, H.x0, wallH], col);
    chapa.quad([H.x0, Y, H.z1 - 0.3], [H.x1, Y, H.z1 - 0.3], [H.x1, Y + wallH, H.z1 - 0.3], [H.x0, Y + wallH, H.z1 - 0.3], [0, 0, -1], [H.x0, 0, H.x1, 0, H.x1, wallH, H.x0, wallH], [0.6, 0.62, 0.64, 1]);
    for (const [x, s] of [
      [H.x0, -1],
      [H.x1, 1],
    ] as const) {
      chapa.quad([x, Y, H.z0], [x, Y, H.z1], [x, Y + wallH, H.z1], [x, Y + wallH, H.z0], [s, 0, 0], [H.z0, 0, H.z1, 0, H.z1, wallH, H.z0, wallH], col);
      chapa.quad([x - s * 0.3, Y, H.z0], [x - s * 0.3, Y, H.z1], [x - s * 0.3, Y + wallH, H.z1], [x - s * 0.3, Y + wallH, H.z0], [-s, 0, 0], [H.z0, 0, H.z1, 0, H.z1, wallH, H.z0, wallH], [0.6, 0.62, 0.64, 1]);
      collision.addBox(new Vector3(x - s * 0.15, Y + wallH / 2, (H.z0 + H.z1) / 2), new Vector3(0.3, wallH, H.z1 - H.z0));
    }
    collision.addBox(new Vector3(cxh, Y + wallH / 2, H.z1 - 0.15), new Vector3(span, wallH, 0.3));
    // cobertura em arco (abóbada ao longo de x), por fora e por dentro
    const N = 18;
    const arc = (t: number): [number, number] => [H.x0 + span * t, Y + wallH + rise * Math.sin(Math.PI * t)];
    const seg = Math.hypot(span / N, rise * Math.sin(Math.PI / N));
    for (let i = 0; i < N; i++) {
      const [xa, ya] = arc(i / N);
      const [xb, yb] = arc((i + 1) / N);
      const nx = -(yb - ya);
      const ny = xb - xa;
      const l = Math.hypot(nx, ny);
      const n: V3 = [nx / l, ny / l, 0];
      // nervuras da chapa ao longo do arco (u ao longo de z, v ao longo do arco)
      const s0 = i * seg;
      const s1 = (i + 1) * seg;
      const uv = [H.z0 - 2, s0, H.z0 - 2, s1, H.z1, s1, H.z1, s0];
      chapa.quad([xa, ya, H.z0 - 2], [xb, yb, H.z0 - 2], [xb, yb, H.z1], [xa, ya, H.z1], n, uv, [0.7, 0.72, 0.74, 1]);
      chapa.quad([xa, ya - 0.3, H.z0 - 2], [xb, yb - 0.3, H.z0 - 2], [xb, yb - 0.3, H.z1], [xa, ya - 0.3, H.z1], [-n[0], -n[1], 0], uv, [0.55, 0.57, 0.6, 1]);
      // tímpanos: fecham o arco em cima da porta (sul) e da parede do fundo (norte)
      for (const [z, s] of [
        [H.z0 - 2, -1],
        [H.z1, 1],
      ] as const) {
        ext.tri([xa, Y + wallH, z], [xb, Y + wallH, z], [xb, yb, z], [0, 0, s], [0, 0, 1, 0, 1, 1], col);
        ext.tri([xa, Y + wallH, z], [xb, yb, z], [xa, ya, z], [0, 0, s], [0, 0, 1, 1, 0, 1], col);
        ext.tri([xa, Y + wallH, z - s * 0.2], [xb, Y + wallH, z - s * 0.2], [xb, yb, z - s * 0.2], [0, 0, -s], [0, 0, 1, 0, 1, 1], [0.6, 0.62, 0.64, 1]);
        ext.tri([xa, Y + wallH, z - s * 0.2], [xb, yb, z - s * 0.2], [xa, ya, z - s * 0.2], [0, 0, -s], [0, 0, 1, 1, 0, 1], [0.6, 0.62, 0.64, 1]);
      }
    }
    // viga da porta e as folhas de correr recolhidas nos cantos (a boca fica aberta)
    met.box(cxh, Y + wallH - 1.2, H.z0 - 1, span + 0.6, 1.2, 2, 0, [0.85, 0.36, 0.12, 1]);
    for (const s of [-1, 1]) {
      for (let k = 0; k < 3; k++) {
        const px = s < 0 ? H.x0 + 4.5 + k * 0.1 : H.x1 - 4.5 - k * 0.1;
        const pz = H.z0 - 0.4 - k * 0.5;
        chapa.box(px, Y, pz, 9, wallH - 1.3, 0.35, 0, [0.88, 0.9, 0.92, 1]);
        collision.addBox(new Vector3(px, Y + (wallH - 1.3) / 2, pz), new Vector3(9, wallH - 1.3, 0.35));
      }
    }
    // número do hangar no tímpano (luminoso de noite)
    luz.box(cxh, Y + wallH + 2, H.z0 - 2.25, 6, 3.2, 0.1, 0);
    for (const x of [H.x0 + span * 0.25, cxh, H.x0 + span * 0.75]) {
      kit.cityLights.add({ position: new Vector3(x, Y + wallH + 4, (H.z0 + H.z1) / 2), direction: new Vector3(0, -1, 0), color: new Color3(1, 0.95, 0.85), intensity: 1600, range: 40, angle: 2.2, inner: 1.4, always: true });
      lights++;
    }
  });

  // ------------------------------------------------------------ quartel dos bombeiros
  const FB = AEROPORTO.fire;
  const fy = Y;
  const bays = { x0: FB.x0, x1: FB.x1 - 22, h: 9 };
  const red: RGBA = [0.78, 0.12, 0.1, 1];
  // pátio de concreto até a pista de táxi
  const T = AEROPORTO.taxiway;
  const conc = reuse("aeroporto-concreto", () => {
    const m = textures.surface("asfalto", { tile: 7.5, env: 0.3, tint: new Color3(1.78, 1.77, 1.74), bump: 0.35 });
    m.name = "aeroporto-concreto";
    addWet(m, { puddles: 0.55, darken: 0.65 });
    addGrime(m, "piso", { amount: 0.5 });
    return m;
  });
  const piso = G(d, conc, false, false);
  piso.quad([FB.x0, Y, T.z + T.w / 2], [FB.x1, Y, T.z + T.w / 2], [FB.x1, Y, FB.z0], [FB.x0, Y, FB.z0], UP, [FB.x0, T.z, FB.x1, T.z, FB.x1, FB.z0, FB.x0, FB.z0]);
  ext.box((bays.x0 + bays.x1) / 2, ground - 0.3, (FB.z0 + FB.z1) / 2, bays.x1 - bays.x0, bays.h + 0.3, FB.z1 - FB.z0, 0, white);
  ext.box((bays.x0 + bays.x1) / 2, fy + bays.h - 1.6, FB.z0 - 0.05, bays.x1 - bays.x0, 1.6, 0.2, 0, red);
  const nb = 4;
  for (let k = 0; k < nb; k++) {
    const bx = bays.x0 + ((k + 0.5) * (bays.x1 - bays.x0)) / nb;
    // portões vermelhos de enrolar (o segundo aberto, com o caminhão aparecendo)
    if (k === 1) {
      // vão aberto (escuro) e a frente do caminhão saindo dele
      ext.box(bx, fy, FB.z0 - 0.06, 10, 6, 0.1, 0, [0.07, 0.07, 0.08, 1]);
      ext.box(bx, fy + 0.7, FB.z0 - 1.6, 2.6, 2.7, 3.2, 0, red);
      ext.box(bx, fy + 2.1, FB.z0 - 3.22, 2.3, 1, 0.06, 0, darkGlass);
      ext.box(bx, fy + 3.4, FB.z0 - 1.2, 2.2, 0.25, 0.6, 0, [0.9, 0.9, 0.92, 1]);
      ext.box(bx, fy + 0.55, FB.z0 - 3.25, 2.7, 0.3, 0.15, 0, [0.75, 0.76, 0.78, 1]);
      for (const s of [-1, 1]) ext.box(bx + s * 1.15, fy, FB.z0 - 2.3, 0.45, 1, 1, 0, [0.08, 0.08, 0.08, 1]);
      collision.addBox(new Vector3(bx, fy + 1.7, FB.z0 - 1.6), new Vector3(2.7, 3.4, 3.2));
    } else ext.box(bx, fy, FB.z0 - 0.08, 10, 6, 0.12, 0, red);
  }
  // escritório de dois andares e a torre de secar mangueira
  ext.box(FB.x1 - 11, ground - 0.3, (FB.z0 + FB.z1) / 2, 22, 8.3, FB.z1 - FB.z0, 0, [0.95, 0.94, 0.9, 1]);
  for (const h of [1.2, 4.6]) ext.box(FB.x1 - 11, fy + h, FB.z0 - 0.04, 20, 1.6, 0.1, 0, darkGlass);
  ext.box(FB.x1 - 3, ground - 0.3, FB.z1 - 3, 5, 18.3, 5, 0, red);
  collision.addBox(new Vector3((FB.x0 + FB.x1) / 2, fy + 4.5, (FB.z0 + FB.z1) / 2), new Vector3(FB.x1 - FB.x0, 9, FB.z1 - FB.z0));
  collision.addBox(new Vector3(FB.x1 - 3, fy + 9, FB.z1 - 3), new Vector3(5, 18, 5));
  // placa BOMBEIROS (letreiro iluminado de noite)
  const { tex: tb2, ctx: c2 } = canvasTexture(scene, "bombeiros-placa", 512, 64);
  tb2.wrapU = Texture.CLAMP_ADDRESSMODE;
  tb2.wrapV = Texture.CLAMP_ADDRESSMODE;
  c2.fillStyle = "#F7F6F2";
  c2.fillRect(0, 0, 512, 64);
  c2.fillStyle = "#C8262B";
  c2.font = "900 46px Arial, sans-serif";
  c2.textAlign = "center";
  c2.textBaseline = "middle";
  c2.fillText("BOMBEIROS", 256, 34);
  tb2.update(false);
  const placa = kit.pbr("bombeiros-placa", Color3.White(), 0.4, tb2);
  placa.emissiveTexture = tb2;
  placa.emissiveColor = Color3.White();
  emissive.push(placa);
  const pg = G(d, placa, false, false);
  const px0 = FB.x1 - 20;
  const px1 = FB.x1 - 2;
  // quem lê está ao sul olhando para +z: a esquerda dele fica em −x (u = 0 em px0)
  pg.quad([px0, fy + 6.2, FB.z0 - 0.08], [px1, fy + 6.2, FB.z0 - 0.08], [px1, fy + 7.6, FB.z0 - 0.08], [px0, fy + 7.6, FB.z0 - 0.08], [0, 0, -1], [0, 1, 1, 1, 1, 0, 0, 0]);
  vermelha.prism(FB.x1 - 3, fy + 18, FB.z1 - 3, 0.25, 0.3, 8, [1, 1, 1, 1]);

  // ------------------------------------------------------------ estacionamento
  const P = AEROPORTO.parking;
  const pz0 = 512;
  const py = 3.15 + 0.02;
  const asf = textures.surface("asfalto", { tile: 6, env: 0.3, tint: new Color3(0.62, 0.62, 0.64), bump: 0.6 });
  asf.name = "aeroporto-estacionamento";
  addWet(asf, { puddles: 0.5, darken: 0.6 });
  addGrime(asf, "asfalto", { amount: 0.6 });
  const est = G(d, asf, false, false);
  est.quad([P.x0, py, pz0], [P.x1, py, pz0], [P.x1, py, P.z1], [P.x0, py, P.z1], UP, [P.x0, pz0, P.x1, pz0, P.x1, P.z1, P.x0, P.z1]);
  const skirt: Array<[V3, V3, V3]> = [
    [
      [P.x0, 0, pz0],
      [P.x1, 0, pz0],
      [0, 0, -1],
    ],
    [
      [P.x0, 0, P.z1],
      [P.x1, 0, P.z1],
      [0, 0, 1],
    ],
    [
      [P.x0, 0, pz0],
      [P.x0, 0, P.z1],
      [-1, 0, 0],
    ],
    [
      [P.x1, 0, pz0],
      [P.x1, 0, P.z1],
      [1, 0, 0],
    ],
  ];
  for (const [a, b, n] of skirt) est.quad([a[0], ground - 0.6, a[2]], [b[0], ground - 0.6, b[2]], [b[0], py, b[2]], [a[0], py, a[2]], n, [0, 0, 1, 0, 1, 1, 0, 1]);
  collision.addBox(new Vector3((P.x0 + P.x1) / 2, py - 0.5, (pz0 + P.z1) / 2), new Vector3(P.x1 - P.x0, 1, P.z1 - pz0));
  // vagas: fileiras de 5 m, corredores de 7 m, vagas de 2,6 m
  const tinta = kit.pbr("estacionamento-tinta", Color3.White(), 0.7);
  tinta.zOffset = -2;
  const paint = G(d, tinta, true, false);
  const lineC: RGBA = [0.92, 0.92, 0.9, 1];
  let stalls = 0;
  const rows: Array<[number, number]> = [];
  for (let z = pz0 + 4; z + 5 <= P.z1 - 2; z += 17) {
    rows.push([z, z + 5]);
    if (z + 10 <= P.z1 - 2) rows.push([z + 5, z + 10]);
  }
  for (const [z0, z1] of rows) {
    for (let x = P.x0 + 6; x <= P.x1 - 6; x += 2.6) {
      paint.quad([x - 0.06, py + 0.01, z0], [x + 0.06, py + 0.01, z0], [x + 0.06, py + 0.01, z1], [x - 0.06, py + 0.01, z1], UP, [0, 0, 1, 0, 1, 1, 0, 1], lineC);
      stalls++;
    }
  }
  // postes do estacionamento no canteiro entre as fileiras de costas
  const posts: Array<[number, number]> = [];
  for (let i = 1; i + 1 < rows.length; i += 2) {
    const z = rows[i]![0];
    for (let x = P.x0 + 20; x < P.x1 - 10; x += 44) posts.push([x, z]);
  }
  posts.forEach(([x, z], i) => {
    met.prism(x, py, z, 0.14, 10, 8, [0.45, 0.47, 0.5, 1], false);
    met.box(x, py + 9.9, z, 1.8, 0.2, 0.5, 0, [0.4, 0.42, 0.45, 1]);
    luz.box(x, py + 9.82, z, 1.4, 0.08, 0.35, 0);
    collision.addCylinder(new Vector3(x, py, z), 10, 0.16);
    if (i % 3 === 0) {
      kit.cityLights.add({ position: new Vector3(x, py + 9.6, z), direction: new Vector3(0, -1, 0), color: new Color3(1, 0.9, 0.72), intensity: 1100, range: 34, angle: 2.2, inner: 1.3 });
      lights++;
    }
  });

  // ------------------------------------------------------------ pontes de embarque
  const F = TERMINAL_FLOOR;
  const bridgeC: RGBA = [0.84, 0.85, 0.86, 1];
  const nose = AEROPORTO.gateNoseZ;
  for (const g of AEROPORTO.gates) {
    // rotunda encostada na fachada; o túnel desce até a porta dianteira esquerda do avião
    const rx = g - 9;
    const rz = AEROPORTO.terminal.z0 - 3;
    ext.prism(rx, Y, rz, 0.5, F + 4 - Y, 10, grey);
    ext.prism(rx, F + 4, rz, 2.4, 3, 14, bridgeC);
    ext.prism(rx, F + 7, rz, 2.6, 0.3, 14, grey);
    collision.addCylinder(new Vector3(rx, Y, rz), F + 7.3 - Y, 2.4);
    const end: V3 = [g - 4.1, Y + 3.4, nose - 5.5];
    const start: V3 = [rx, F + 4, rz - 2.2];
    const dx = end[0] - start[0];
    const dz = end[2] - start[2];
    const len = Math.hypot(dx, dz);
    const ux = dx / len;
    const uz = dz / len;
    const tube = (a: V3, b: V3, w: number, h: number) => {
      // seção retangular w × h (piso em a/b), lados com faixa de janelas
      const nx = -uz;
      const nz = ux;
      const c = (p: V3, s: number, y: number, out = 0): V3 => [p[0] + nx * s * (w / 2 + out), p[1] + y, p[2] + nz * s * (w / 2 + out)];
      for (const s of [-1, 1]) {
        ext.quad(c(a, s, 0), c(b, s, 0), c(b, s, h), c(a, s, h), [nx * s, 0, nz * s], [0, 0, 1, 0, 1, 1, 0, 1], bridgeC);
        ext.quad(c(a, s, 1.1, 0.03), c(b, s, 1.1, 0.03), c(b, s, 2.1, 0.03), c(a, s, 2.1, 0.03), [nx * s, 0, nz * s], [0, 0, 1, 0, 1, 1, 0, 1], darkGlass);
      }
      ext.quad(c(a, -1, h), c(b, -1, h), c(b, 1, h), c(a, 1, h), UP, [0, 0, 1, 0, 1, 1, 0, 1], [0.7, 0.71, 0.72, 1]);
      ext.quad(c(a, -1, 0), c(b, -1, 0), c(b, 1, 0), c(a, 1, 0), [0, -1, 0], [0, 0, 1, 0, 1, 1, 0, 1], grey);
    };
    // dois trechos telescópicos (o de fora um pouco mais largo)
    const mid: V3 = [start[0] + dx * 0.55, start[1] + (end[1] - start[1]) * 0.55, start[2] + dz * 0.55];
    tube([start[0] + ux * 0.05, start[1] - 0.05, start[2] + uz * 0.05], [mid[0] + ux * 0.4, mid[1] - 0.05, mid[2] + uz * 0.4], 2.6, 2.7);
    tube(mid, [end[0] - ux * 1.2, end[1], end[2] - uz * 1.2], 2.9, 2.9);
    // cabine na ponta, virada para o lado do avião (+x), com a sanfona escura
    ext.box(end[0], end[1] - 0.1, end[2], 3.4, 3.1, 3.4, 0, bridgeC);
    ext.box(end[0] + 1.95, end[1] + 0.1, end[2], 0.5, 2.6, 2.6, 0, [0.12, 0.12, 0.13, 1]);
    const leg: V3 = [start[0] + dx * 0.72, Y, start[2] + dz * 0.72];
    const legTop = start[1] + (end[1] - start[1]) * 0.72;
    for (const s of [-1, 1]) {
      const lx = leg[0] - uz * s * 1.1;
      const lz = leg[2] + ux * s * 1.1;
      met.box(lx, Y + 0.5, lz, 0.35, legTop - Y - 0.5, 0.35, 0, grey);
      collision.addBox(new Vector3(lx, (Y + legTop) / 2, lz), new Vector3(0.5, legTop - Y, 0.5));
    }
    met.box(leg[0], Y, leg[2], 3.2, 0.9, 1.4, Math.atan2(ux, uz), [0.25, 0.26, 0.28, 1]);
    luz.box(rx, F + 6.6, rz - 2.5, 1.6, 0.5, 0.1, 0);
  }
  return { lights, stalls };
}
