import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { createRng } from "../../core/math";
import { Geo, type RGBA, type V3 } from "../favela/geo";
import { waterNormalTexture } from "../orla/textures";
import { Frame, lbox, slope } from "./buildBairros";
import type { OesteCtx } from "./buildOeste";
import { LAGOA, LAGOA_BORDA, LAGOA_EDGE, LAGOA_PISTA, lagoaAt, lagoaE } from "./plano";
import { TELHA_M } from "./texturas";

/**
 * Parque da Lagoa das Garças (v0.13.0): água calma com ondinhas, borda de
 * pedra baixa (dá para sair nadando), pista de caminhada em volta, bancos
 * virados para a água, árvores entre a pista e a avenida, píer de madeira com
 * pedalinhos e um quiosque. Carro não entra na água (barreira só de veículos).
 */
export function buildLagoa(ctx: OesteCtx, matPedra: PBRMaterial, matConcreto: PBRMaterial): { benches: number; trees: number } {
  const { kit, region, G, mats, treeSpots } = ctx;
  const { scene, collision } = kit;
  const net = region.net;
  const d = "lagoa";
  const { x: cx, z: cz, rx, rz, water } = LAGOA;
  const at = (e: number, a: number): [number, number] => [cx + Math.cos(a) * rx * e, cz + Math.sin(a) * rz * e];
  const N = kit.high ? 128 : 96;

  // ------------------------------------------------------------- água
  const agua = new Geo();
  // anéis em `e`; o último fica a LAGOA_EDGE m além da margem (embaixo da borda de pedra)
  const rings = [0, 0.55, 0.85, 1];
  const waterRing = (i: number, a: number): [number, number] => (i === rings.length - 1 ? lagoaAt(a, LAGOA_EDGE) : at(rings[i]!, a));
  const uv = (x: number, z: number) => [x / 10, z / 10];
  for (let k = 0; k < N; k++) {
    const a0 = (k / N) * Math.PI * 2;
    const a1 = ((k + 1) / N) * Math.PI * 2;
    for (let i = 0; i + 1 < rings.length; i++) {
      const [x00, z00] = waterRing(i, a0);
      const [x01, z01] = waterRing(i, a1);
      const [x10, z10] = waterRing(i + 1, a0);
      const [x11, z11] = waterRing(i + 1, a1);
      // mais escura no fundo, mais clara (verde) na beira
      const shade = (e: number): RGBA => [0.75 + 0.25 * e, 0.8 + 0.2 * e, 0.8 + 0.15 * e, 1];
      if (i === 0) agua.tri([cx, water, cz], [x10, water, z10], [x11, water, z11], [0, 1, 0], [...uv(cx, cz), ...uv(x10, z10), ...uv(x11, z11)], shade(rings[1]!));
      else agua.quad([x00, water, z00], [x01, water, z01], [x11, water, z11], [x10, water, z10], [0, 1, 0], [...uv(x00, z00), ...uv(x01, z01), ...uv(x11, z11), ...uv(x10, z10)], shade(rings[i + 1]!));
    }
  }
  const lagoaMat = new PBRMaterial("lagoa-agua", scene);
  lagoaMat.albedoColor = new Color3(0.09, 0.2, 0.17);
  lagoaMat.metallic = 0;
  lagoaMat.roughness = 0.06;
  lagoaMat.environmentIntensity = 0.9;
  const n1 = waterNormalTexture(scene, 2, 256);
  n1.level = 0.35;
  lagoaMat.bumpTexture = n1;
  const aguaMesh = agua.toMesh("lagoa-agua", scene, true);
  if (aguaMesh) {
    aguaMesh.material = lagoaMat;
    kit.register(aguaMesh, { far: kit.ranges.fogCut, receive: kit.profile.level !== "low" });
  }
  kit.updaters.push((_dt, t) => {
    n1.uOffset = t * 0.006;
    n1.vOffset = -t * 0.004;
  });

  // -------------------------------------- borda de pedra (baixa: dá para sair da água)
  // calçada de pedra da mesma largura em toda a volta: começa dentro da água e
  // vai até onde o barranco já chegou ao tampo. Da água até o tampo são ~35 cm
  // (o degrau que o boneco sobe andando); por fora ela encosta no gramado.
  const borda = new Geo();
  // a face de fora fica só no visual: na colisão ela vira um degrau que prende quem chega andando
  const bordaFora = new Geo();
  const top = water + LAGOA_BORDA.top;
  const W = LAGOA_BORDA.d1 - LAGOA_BORDA.d0;
  const stone: RGBA = [0.86, 0.84, 0.8, 1];
  let s = 0;
  for (let k = 0; k < N; k++) {
    const a0 = (k / N) * Math.PI * 2;
    const a1 = ((k + 1) / N) * Math.PI * 2;
    const [ix0, iz0] = lagoaAt(a0, LAGOA_BORDA.d0);
    const [ix1, iz1] = lagoaAt(a1, LAGOA_BORDA.d0);
    const [ox0, oz0] = lagoaAt(a0, LAGOA_BORDA.d1);
    const [ox1, oz1] = lagoaAt(a1, LAGOA_BORDA.d1);
    const L = Math.hypot(ix1 - ix0, iz1 - iz0);
    // por fora, nunca abaixo do gramado (senão a grama aparece por cima da pedra)
    const oy0 = Math.max(top, region.height(ox0, oz0) + 0.03);
    const oy1 = Math.max(top, region.height(ox1, oz1) + 0.03);
    borda.quad([ix0, top, iz0], [ix1, top, iz1], [ox1, oy1, oz1], [ox0, oy0, oz0], [0, 1, 0], [s, 0, s + L, 0, s + L, W, s, W], stone);
    // face de dentro (a água bate nela), descendo até o fundo da beira
    const nx = -(ix0 + ix1 - 2 * cx) / 2 / (rx * rx);
    const nz = -(iz0 + iz1 - 2 * cz) / 2 / (rz * rz);
    const nl = Math.hypot(nx, nz) || 1;
    // rampa de pedra entrando na água: começa 2 cm abaixo do fundo (sem quina) e sobe até o tampo
    const [rx0, rz0] = lagoaAt(a0, LAGOA_BORDA.ramp);
    const [rx1, rz1] = lagoaAt(a1, LAGOA_BORDA.ramp);
    const ry0 = region.height(rx0, rz0) - 0.02;
    const ry1 = region.height(rx1, rz1) - 0.02;
    const RW = LAGOA_BORDA.d0 - LAGOA_BORDA.ramp;
    borda.quad([rx0, ry0, rz0], [rx1, ry1, rz1], [ix1, top, iz1], [ix0, top, iz0], [0, 1, 0], [s, -RW, s + L, -RW, s + L, 0, s, 0], stone);
    // face de fora (entra no gramado: sem fresta entre a pedra e o chão)
    bordaFora.quad([ox0, oy0 - 0.6, oz0], [ox1, oy1 - 0.6, oz1], [ox1, oy1, oz1], [ox0, oy0, oz0], [-nx / nl, 0, -nz / nl], [s, oy0 - 0.6, s + L, oy1 - 0.6, s + L, oy1, s, oy0], stone);
    s += L;
    // carro não entra na lagoa (a pessoa entra): barreiras curtas em cima da borda
    const [bx0, bz0] = lagoaAt(a0, 1);
    const [bx1, bz1] = lagoaAt(a1, 1);
    collision.addVehicleBarrier(new Vector3((bx0 + bx1) / 2, water + 1.5, (bz0 + bz1) / 2), new Vector3(Math.max(1, Math.abs(bx1 - bx0) + 0.6), 3, Math.max(1, Math.abs(bz1 - bz0) + 0.6)));
  }
  const bm = borda.toMesh("lagoa-borda", scene, false);
  if (bm) {
    bm.material = matPedra;
    kit.register(bm, { far: kit.ranges.fogCut });
    collision.addMesh(bm);
  }
  const bf = bordaFora.toMesh("lagoa-borda-fora", scene, false);
  if (bf) {
    bf.material = matPedra;
    kit.register(bf, { far: kit.ranges.fogCut });
  }

  // ----------------------------------------------- pista de caminhada (vermelha)
  const pista = G(d, matConcreto, true, false);
  // o parque fica no plano do bairro (0,35 abaixo da calçada): a pista fica 4 cm acima do chão
  const py = (x: number, z: number) => region.height(x, z) + 0.04;
  const red: RGBA = [1.5, 0.82, 0.68, 1];
  s = 0;
  for (let k = 0; k < N; k++) {
    const a0 = (k / N) * Math.PI * 2;
    const a1 = ((k + 1) / N) * Math.PI * 2;
    const [ix0, iz0] = at(LAGOA_PISTA.e0, a0);
    const [ix1, iz1] = at(LAGOA_PISTA.e0, a1);
    const [ox0, oz0] = at(LAGOA_PISTA.e1, a0);
    const [ox1, oz1] = at(LAGOA_PISTA.e1, a1);
    pista.quad([ix0, py(ix0, iz0), iz0], [ix1, py(ix1, iz1), iz1], [ox1, py(ox1, oz1), oz1], [ox0, py(ox0, oz0), oz0], [0, 1, 0], [ix0, iz0, ix1, iz1, ox1, oz1, ox0, oz0], red);
  }
  const groundY = (x: number, z: number) => region.height(x, z);

  // ---------------------------------------------------- píer e pedalinhos
  const mad = G(d, mats.madeira);
  const wood: RGBA = [0.66, 0.5, 0.38, 1];
  const pz0 = cz - rz * 1.08;
  const pz1 = cz - rz * 0.62;
  const pw = 3.2;
  const deckY = water + 0.45;
  const pier = new Frame(cx, (pz0 + pz1) / 2, 0);
  const plen = pz1 - pz0;
  lbox(mad, pier, 0, deckY - 0.2, 0, pw, 0.2, plen, wood);
  for (let z = -plen / 2 + 1; z <= plen / 2; z += 3) {
    for (const sx of [-1, 1]) mad.beam(pier.p(sx * (pw / 2 - 0.15), water - 3, z), pier.p(sx * (pw / 2 - 0.15), deckY + (z > -plen / 2 + 3 ? 1 : -0.2), z), 0.2, wood);
  }
  // guarda-corpo dos lados
  for (const sx of [-1, 1]) mad.beam(pier.p(sx * (pw / 2 - 0.15), deckY + 0.95, -plen / 2 + 4), pier.p(sx * (pw / 2 - 0.15), deckY + 0.95, plen / 2 - 0.1), 0.08, wood);
  collision.addBox(new Vector3(cx, deckY - 0.1, (pz0 + pz1) / 2), new Vector3(pw, 0.2, plen));
  const boats = G(d, mats.cimalha);
  const brng = createRng(kit.layout.seed + 931);
  for (let i = 0; i < 4; i++) {
    const side = i % 2 ? 1 : -1;
    const bz = pz1 - 2 - Math.floor(i / 2) * 3.2;
    const bx = cx + side * (pw / 2 + 1.5);
    const F = new Frame(bx, bz, brng.range(-0.15, 0.15));
    const body: RGBA = i % 3 === 0 ? [0.98, 0.98, 0.96, 1] : i % 3 === 1 ? [0.98, 0.84, 0.2, 1] : [0.36, 0.62, 0.9, 1];
    lbox(boats, F, 0, water - 0.25, 0, 1.6, 0.7, 2.4, body);
    lbox(boats, F, 0, water + 0.45, -0.5, 1.4, 0.4, 0.9, [0.92, 0.92, 0.9, 1]);
    // pescoço e cabeça do cisne
    boats.beam(F.p(0, water + 0.4, 0.9), F.p(0, water + 1.5, 1.15), 0.22, body);
    lbox(boats, F, 0, water + 1.4, 1.2, 0.3, 0.32, 0.55, body);
    lbox(boats, F, 0, water + 1.48, 1.55, 0.12, 0.1, 0.22, [0.95, 0.5, 0.12, 1]);
  }

  // ------------------------------------------------------------ quiosque
  const qa = -Math.PI / 2 + 0.32;
  const [qx, qz] = at(1.36, qa);
  if (net.clearance(qx, qz) > 4) {
    const qy = groundY(qx, qz);
    const cim = G(d, mats.cimalha);
    cim.prism(qx, qy - 0.4, qz, 2.6, 0.55, 8, [0.62, 0.6, 0.56, 1]);
    cim.prism(qx, qy + 0.15, qz, 2.2, 1.05, 8, [0.18, 0.46, 0.4, 1]);
    G(d, mats.escuro, false).prism(qx, qy + 1.2, qz, 2.15, 1.0, 8, [1, 1, 1, 1], false);
    cim.prism(qx, qy + 2.2, qz, 2.2, 0.35, 8, [0.18, 0.46, 0.4, 1]);
    const roof = G(d, mats.telha);
    const peak: V3 = [qx, qy + 4.1, qz];
    for (let k = 0; k < 8; k++) {
      const a0 = (k / 8) * Math.PI * 2;
      const a1 = ((k + 1) / 8) * Math.PI * 2;
      slope(roof, [[qx + Math.cos(a1) * 3.2, qy + 2.45, qz + Math.sin(a1) * 3.2], [qx + Math.cos(a0) * 3.2, qy + 2.45, qz + Math.sin(a0) * 3.2], peak], TELHA_M);
    }
    collision.addCylinder(new Vector3(qx, qy - 0.4, qz), 2.8, 2.3);
    // mesinhas com guarda-sol em volta
    for (const da of [-0.06, 0.06]) {
      const [tx, tz] = at(1.36, qa + da * 0.9);
      const ty = groundY(tx, tz);
      cim.prism(tx, ty, tz, 0.5, 0.75, 8, [0.95, 0.95, 0.93, 1]);
      cim.beam([tx, ty + 0.75, tz], [tx, ty + 2.3, tz], 0.06, [0.4, 0.4, 0.4, 1]);
      cim.prism(tx, ty + 2.1, tz, 1.4, 0.35, 8, [0.9, 0.32, 0.22, 1], true, 0.1);
      collision.addCylinder(new Vector3(tx, ty, tz), 0.75, 0.5);
    }
    kit.cityLights.add({ position: new Vector3(qx, qy + 2.1, qz - 3), direction: new Vector3(0, -1, 0.2), color: new Color3(1, 0.84, 0.64), intensity: 300, range: 10, angle: 2.2, inner: 1.2 });
  }

  // ----------------------------------------------- bancos virados para a água
  const cim = G(d, mats.cimalha);
  let benches = 0;
  const stepB = 26;
  const per = Math.PI * 2 * Math.sqrt((rx * rx + rz * rz) / 2) * 1.2;
  const nB = Math.round(per / stepB);
  for (let k = 0; k < nB; k++) {
    const a = (k / nB) * Math.PI * 2 + 0.05;
    const [bx, bz] = at(1.185, a);
    if (Math.abs(bx - cx) < 6 && bz < cz) continue; // entrada do píer
    if (Math.hypot(bx - qx, bz - qz) < 9) continue;
    if (net.clearance(bx, bz) < 1.5) continue;
    // de frente para a água: normal da elipse para dentro
    const nx = -(bx - cx) / (rx * rx);
    const nz = -(bz - cz) / (rz * rz);
    const F = new Frame(bx, bz, Math.atan2(nx, nz));
    const by = groundY(bx, bz);
    lbox(mad, F, 0, by + 0.42, 0, 1.8, 0.08, 0.5, wood);
    lbox(mad, F, 0, by + 0.55, -0.27, 1.8, 0.45, 0.06, wood);
    for (const sx of [-0.7, 0.7]) lbox(cim, F, sx, by - 0.1, 0, 0.14, 0.52, 0.5, [0.55, 0.55, 0.55, 1]);
    collision.addBox(new Vector3(bx, by + 0.25, bz), new Vector3(1.3, 0.5, 1.3), Math.atan2(nx, nz));
    benches++;
  }

  // ------------------------------------------ árvores entre a pista e a avenida
  const tr = createRng(kit.layout.seed + 933);
  let trees = 0;
  const ring = net.roads.find((r) => r.plan.id === "lagoa");
  const R = ring ? { rx: rx + 30, rz: rz + 30 } : { rx: rx * 1.3, rz: rz * 1.6 };
  for (let k = 0; k < 64; k++) {
    const a = (k / 64) * Math.PI * 2 + tr.range(-0.02, 0.02);
    // no meio do caminho entre a beira da pista e a calçada da avenida
    const ex = (LAGOA_PISTA.e1 * rx + R.rx) / 2;
    const ez = (LAGOA_PISTA.e1 * rz + R.rz) / 2;
    const tx = cx + Math.cos(a) * ex;
    const tz = cz + Math.sin(a) * ez;
    if (lagoaE(tx, tz) < 1.2 || net.clearance(tx, tz) < 3) continue;
    if (Math.hypot(tx - qx, tz - qz) < 7) continue;
    if (Math.abs(tx - cx) < 5 && tz < cz) continue;
    treeSpots.push({ x: tx, y: groundY(tx, tz) - 0.1, z: tz, s: tr.range(0.9, 1.25), district: d });
    trees++;
  }
  return { benches, trees };
}
