import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { departureRoute, landingRoute } from "../../air/route";
import { addWet } from "../../render/weatherMaterials";
import { addGrime } from "../../render/grimeMaterials";
import { Geo, type RGBA, type V3 } from "../favela/geo";
import { Frame } from "./buildBairros";
import type { OesteCtx } from "./buildOeste";
import { AERO } from "./plano";
import type { P2 } from "./spline";

/**
 * Aeródromo Serra-Mar (v0.15.0), pista provisória no noroeste:
 *
 * - pista de asfalto de 920 × 30 m com a área de giro na cabeceira oeste;
 *   faixas laterais, eixo tracejado, "piano" nas cabeceiras, números 09 e 27
 *   e as marcas do ponto de visada;
 * - luzes de borda (brancas), verdes na cabeceira 27 e vermelhas no fim, que
 *   acendem à noite;
 * - pátio de concreto com as linhas amarelas de taxi (o mesmo traçado que os
 *   aviões da IA seguem) e a vaga do jatinho do jogador;
 * - hangar de arco aberto para o leste, uma torre provisória e a biruta;
 * - o acesso de carro desde a Rua das Acácias (com colisão: é chão).
 */
export function buildAero(ctx: OesteCtx): { lights: number; triangles: number } {
  const { kit, region, G, solid, mats, emissive } = ctx;
  const { scene, collision, textures } = kit;
  const d = "aero";
  const Y = AERO.floor;
  const R = AERO.runway;
  const hw = R.w / 2;
  const P = AERO.pad;
  const A = AERO.apron;
  const up: V3 = [0, 1, 0];

  // ------------------------------------------------------------ materiais
  const asfalto = textures.surface("asfalto", { tile: 6, env: 0.3, tint: new Color3(0.58, 0.58, 0.6), bump: 0.6 });
  // nomes próprios: os acumuladores são por bairro e nome do material
  asfalto.name = "aero-asfalto";
  addWet(asfalto, { puddles: 0.5, darken: 0.6 });
  addGrime(asfalto, "asfalto", { amount: 0.6 });
  const concreto = textures.surface("asfalto", { tile: 6, env: 0.3, tint: new Color3(0.92, 0.91, 0.88), bump: 0.4 });
  concreto.name = "aero-concreto";
  addWet(concreto, { puddles: 0.6, darken: 0.65 });
  addGrime(concreto, "piso", { amount: 0.6 });
  const tinta = kit.pbr("pintura-pista", Color3.White(), 0.7);
  tinta.zOffset = -2;
  const lente = (name: string, c: Color3) => {
    const m = kit.pbr(name, c.scale(0.6), 0.3);
    m.emissiveColor = c;
    m.emissiveIntensity = 0;
    emissive.push(m);
    return m;
  };
  const luzBranca = lente("luz-pista-branca", new Color3(1, 0.95, 0.82));
  const luzVerde = lente("luz-pista-verde", new Color3(0.2, 1, 0.4));
  const luzVermelha = lente("luz-pista-vermelha", new Color3(1, 0.15, 0.1));

  const floorQuad = (g: Geo, x0: number, x1: number, z0: number, z1: number, y: number, color: RGBA = [1, 1, 1, 1]) =>
    g.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], up, [x0, z0, x1, z0, x1, z1, x0, z1], color);

  // ------------------------------------------------------------ pista e pátio
  const pista = G(d, asfalto, false, false);
  floorQuad(pista, R.x0, R.x1, R.z - hw, R.z + hw, Y);
  // área de giro: a pista alarga na cabeceira oeste, com chanfro para dentro
  const phw = P.w / 2;
  for (const s of [-1, 1]) {
    floorQuad(pista, P.x0, P.x1, Math.min(R.z + s * hw, R.z + s * phw), Math.max(R.z + s * hw, R.z + s * phw), Y);
    const a: V3 = [P.x1, Y, R.z + s * phw];
    const b: V3 = [P.x1 + 16, Y, R.z + s * hw];
    const c: V3 = [P.x1, Y, R.z + s * hw];
    pista.tri(a, b, c, up, [a[0], a[2], b[0], b[2], c[0], c[2]]);
  }
  const patio = G(d, concreto, false, false);
  floorQuad(patio, A.x0, A.x1, A.z0, A.z1, Y - 0.005);

  // ------------------------------------------------------------ pintura
  const paint = G(d, tinta, true, false);
  const PY = Y + 0.02;
  const white: RGBA = [0.95, 0.95, 0.93, 1];
  const yellow: RGBA = [1, 0.74, 0.1, 1];
  const rect = (x0: number, x1: number, z0: number, z1: number, c: RGBA = white) => floorQuad(paint, Math.min(x0, x1), Math.max(x0, x1), Math.min(z0, z1), Math.max(z0, z1), PY, c);
  // faixas laterais (da área de giro até a cabeceira leste)
  for (const s of [-1, 1]) rect(P.x1, R.x1 - 2, R.z + s * (hw - 0.5), R.z + s * (hw - 1.4));
  // "piano" das duas cabeceiras: 4 barras de cada lado do eixo
  const piano = (x0: number, x1: number) => {
    for (const s of [-1, 1]) for (let k = 0; k < 4; k++) rect(x0, x1, R.z + s * (1.8 + 3.6 * k), R.z + s * (3.6 + 3.6 * k));
  };
  piano(R.x1 - 36, R.x1 - 6);
  piano(P.x1 + 4, P.x1 + 34);
  const number = (text: string, cx: number, cz: number, ux: number, uz: number) => paintDigits(paint, text, cx, cz, ux, uz, PY, { w: 6, h: 12, t: 1.3 }, white);
  // 27: lido por quem vem do leste rumo oeste; 09: por quem sai do oeste rumo leste
  number("27", R.x1 - 50, R.z, -1, 0);
  number("09", P.x1 + 48, R.z, 1, 0);
  // eixo tracejado e o ponto de visada (dois retângulos grandes a ~150 m de cada cabeceira)
  for (let x = P.x1 + 70; x + 30 < R.x1 - 70; x += 50) rect(x, x + 30, R.z - 0.45, R.z + 0.45);
  for (const cx of [R.x1 - 160, P.x1 + 160]) for (const s of [-1, 1]) rect(cx - 22, cx + 22, R.z + s * 4, R.z + s * 9);

  // linhas amarelas de taxi no pátio: o traçado das rotas da IA (só a parte no pátio)
  const tracks: Array<Array<{ x: number; z: number }>> = [];
  AERO.aiStands.forEach((s, i) => {
    for (const r of [departureRoute(s, i), landingRoute(s, i)]) {
      let cur: Array<{ x: number; z: number }> = [];
      for (const p of r.pts) {
        if (p.ground && p.z < R.z - hw + 0.5 && p.x > A.x0 && p.x < A.x1) cur.push(p);
        else if (cur.length) {
          tracks.push(cur);
          cur = [];
        }
      }
      if (cur.length) tracks.push(cur);
    }
  });
  // vaga do jogador: linha de entrada vinda da pista e a barra de parada
  const ps = AERO.playerStand;
  tracks.push([
    { x: ps.x, z: R.z - hw },
    { x: ps.x, z: ps.z - 6 },
  ]);
  for (const t of tracks) {
    for (let i = 0; i + 1 < t.length; i++) {
      const a = t[i]!;
      const b = t[i + 1]!;
      const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const nx = ((b.z - a.z) / l) * 0.16;
      const nz = (-(b.x - a.x) / l) * 0.16;
      paint.quad([a.x + nx, PY, a.z + nz], [b.x + nx, PY, b.z + nz], [b.x - nx, PY, b.z - nz], [a.x - nx, PY, a.z - nz], up, [0, 0, 1, 0, 1, 1, 0, 1], yellow);
    }
  }
  rect(ps.x - 3, ps.x + 3, ps.z + 6.2, ps.z + 6.8, yellow);
  for (const s of AERO.aiStands) rect(s.x - 6.8, s.x - 6.2, s.z - 3, s.z + 3, yellow);

  // ------------------------------------------------------------ luzes de borda
  const poste = G(d, mats.metal, true, false);
  const lens = { b: G(d, luzBranca, false, false), g: G(d, luzVerde, false, false), r: G(d, luzVermelha, false, false) };
  let lights = 0;
  const light = (x: number, z: number, g: Geo) => {
    poste.prism(x, Y, z, 0.06, 0.32, 6, [0.85, 0.85, 0.85, 1], false);
    g.prism(x, Y + 0.32, z, 0.2, 0.2, 8, [1, 1, 1, 1]);
    lights++;
  };
  for (let x = P.x1; x <= R.x1 - 1; x += 60) for (const s of [-1, 1]) light(x, R.z + s * (hw + 1.2), lens.b);
  for (let k = -3; k <= 3; k++) {
    light(R.x1 + 1.5, R.z + k * 4.6, lens.g);
    light(P.x0 - 1.5, R.z + k * 6.5, lens.r);
  }

  // ------------------------------------------------------------ hangar de arco
  const H = AERO.hangar;
  const chapa = G(d, mats.chapa);
  const hzc = (H.z0 + H.z1) / 2;
  const ra = (H.z1 - H.z0) / 2;
  const wallH = 5;
  const rise = 5.5;
  const cinza: RGBA = [0.78, 0.8, 0.82, 1];
  const N = 14;
  const arch = (i: number) => {
    const a = (Math.PI * i) / N;
    return { z: hzc - ra * Math.cos(a), y: Y + wallH + rise * Math.sin(a), nz: -Math.cos(a) / ra, ny: Math.sin(a) / rise };
  };
  let su = 0;
  for (let i = 0; i < N; i++) {
    const p = arch(i);
    const q = arch(i + 1);
    const len = Math.hypot(q.z - p.z, q.y - p.y);
    const nl = Math.hypot(p.nz + q.nz, p.ny + q.ny) || 1;
    const n: V3 = [0, (p.ny + q.ny) / nl, (p.nz + q.nz) / nl];
    const uv = [H.x0, su, H.x1, su, H.x1, su + len, H.x0, su + len];
    chapa.quad([H.x0, p.y, p.z], [H.x1, p.y, p.z], [H.x1, q.y, q.z], [H.x0, q.y, q.z], n, uv, cinza);
    chapa.quad([H.x0, p.y, p.z], [H.x1, p.y, p.z], [H.x1, q.y, q.z], [H.x0, q.y, q.z], [0, -n[1], -n[2]], uv, [0.5, 0.52, 0.54, 1]);
    su += len;
  }
  // paredes laterais (dos dois lados) e o fundo com o topo em arco
  for (const z of [H.z0, H.z1]) {
    const out = z < hzc ? -1 : 1;
    chapa.quad([H.x0, Y, z], [H.x1, Y, z], [H.x1, Y + wallH, z], [H.x0, Y + wallH, z], [0, 0, out], [H.x0, 0, H.x1, 0, H.x1, wallH, H.x0, wallH], cinza);
    chapa.quad([H.x0, Y, z], [H.x1, Y, z], [H.x1, Y + wallH, z], [H.x0, Y + wallH, z], [0, 0, -out], [H.x0, 0, H.x1, 0, H.x1, wallH, H.x0, wallH], [0.5, 0.52, 0.54, 1]);
    collision.addBox(new Vector3((H.x0 + H.x1) / 2, Y + wallH / 2, z), new Vector3(H.x1 - H.x0, wallH, 0.3));
  }
  for (const nx of [-1, 1]) {
    chapa.quad([H.x0, Y, H.z0], [H.x0, Y, H.z1], [H.x0, Y + wallH, H.z1], [H.x0, Y + wallH, H.z0], [nx, 0, 0], [H.z0, 0, H.z1, 0, H.z1, wallH, H.z0, wallH], nx < 0 ? cinza : [0.5, 0.52, 0.54, 1]);
    for (let i = 0; i < N; i++) {
      const p = arch(i);
      const q = arch(i + 1);
      chapa.tri([H.x0, Y + wallH, hzc], [H.x0, p.y, p.z], [H.x0, q.y, q.z], [nx, 0, 0], [hzc, wallH, p.z, p.y - Y, q.z, q.y - Y], nx < 0 ? cinza : [0.5, 0.52, 0.54, 1]);
    }
  }
  collision.addBox(new Vector3(H.x0, Y + (wallH + rise) / 2, hzc), new Vector3(0.3, wallH + rise, H.z1 - H.z0));
  // viga da frente e piso de concreto liso dentro
  const met = G(d, mats.metal);
  met.box(H.x1 - 0.2, Y + wallH - 0.5, hzc, 0.4, 0.5, H.z1 - H.z0, 0, [0.3, 0.32, 0.34, 1]);
  for (const z of [H.z0 + 0.25, H.z1 - 0.25]) met.box(H.x1 - 0.2, Y, z, 0.4, wallH, 0.4, 0, [0.3, 0.32, 0.34, 1]);
  // luminárias penduradas (acesas à noite)
  for (let x = H.x0 + 6; x < H.x1; x += 9) lens.b.box(x, Y + wallH + rise - 1.2, hzc, 1.6, 0.12, 0.5, 0);

  // ------------------------------------------------------------ torre provisória
  const T = { x: -350, z: 1049 };
  const casa = G(d, mats.casa);
  lbox3(casa, T.x, Y, T.z, 6.5, 3, 4.5, [0.92, 0.9, 0.84, 1]);
  lbox3(casa, T.x, Y + 3, T.z, 6.9, 0.25, 4.9, [0.55, 0.56, 0.58, 1]);
  const esc = G(d, mats.escuro);
  // cabine envidraçada em cima, com a laje e o parapeito
  for (const [ox, oz] of [[-1.8, -1.2], [1.8, -1.2], [-1.8, 1.2], [1.8, 1.2]] as const) met.box(T.x + ox, Y + 3.25, T.z + oz, 0.25, 2.4, 0.25, 0, [0.3, 0.3, 0.32, 1]);
  esc.box(T.x, Y + 4.1, T.z, 3.9, 1.5, 2.8, 0, [1, 1, 1, 1]);
  lbox3(casa, T.x, Y + 5.6, T.z, 4.6, 0.3, 3.5, [0.55, 0.56, 0.58, 1]);
  lbox3(casa, T.x, Y + 3.25, T.z, 4.2, 0.85, 3.1, [0.92, 0.9, 0.84, 1]);
  solid(new Frame(T.x, T.z, 0), Y, Y + 6, 6.5, 4.5);
  // porta e janela do térreo (vãos escuros)
  esc.box(T.x - 1.6, Y, T.z + 2.26, 1, 2.1, 0.05, 0, [1, 1, 1, 1]);
  esc.box(T.x + 1.4, Y + 1.1, T.z + 2.26, 2, 1.1, 0.05, 0, [1, 1, 1, 1]);
  // antena
  met.beam([T.x + 2, Y + 5.9, T.z - 1.4], [T.x + 2, Y + 11, T.z - 1.4], 0.08, [0.7, 0.7, 0.72, 1]);
  collision.addCylinder(new Vector3(T.x + 2, Y + 5.9, T.z - 1.4), 5, 0.1);

  // ------------------------------------------------------------ biruta
  windsock(ctx, d, -335, 1114, Y);

  // ------------------------------------------------------------ acesso de carro
  const acesso = new Geo();
  const line = catmull(AERO.drive, 3);
  const dhw = AERO.driveWidth / 2;
  const at = (x: number, z: number) => Math.max(region.height(x, z) + 0.04, Y);
  let du = 0;
  for (let i = 0; i + 1 < line.length; i++) {
    const [ax, az] = line[i]!;
    const [bx, bz] = line[i + 1]!;
    const dir = (k: number) => {
      const p = line[Math.max(0, k - 1)]!;
      const q = line[Math.min(line.length - 1, k + 1)]!;
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
      return [(q[1] - p[1]) / l, -(q[0] - p[0]) / l] as const;
    };
    const [anx, anz] = dir(i);
    const [bnx, bnz] = dir(i + 1);
    const pa = (s: number): V3 => [ax + anx * dhw * s, at(ax + anx * dhw * s, az + anz * dhw * s), az + anz * dhw * s];
    const pb = (s: number): V3 => [bx + bnx * dhw * s, at(bx + bnx * dhw * s, bz + bnz * dhw * s), bz + bnz * dhw * s];
    const len = Math.hypot(bx - ax, bz - az);
    acesso.quad(pa(-1), pb(-1), pb(1), pa(1), up, [du, -dhw, du + len, -dhw, du + len, dhw, du, dhw]);
    // saia dos lados até dentro do chão (sem fresta)
    for (const s of [-1, 1]) {
      const a = pa(s);
      const b = pb(s);
      acesso.quad([a[0], a[1] - 0.5, a[2]], [b[0], b[1] - 0.5, b[2]], b, a, [anx * s, 0, anz * s], [du, 0, du + len, 0, du + len, 0.5, du, 0.5]);
    }
    du += len;
    // faixas brancas nas bordas
    for (const s of [-1, 1]) {
      const a = pa(s * 0.9);
      const b = pb(s * 0.9);
      const a2 = pa(s * 0.8);
      const b2 = pb(s * 0.8);
      paint.quad([a[0], a[1] + 0.02, a[2]], [b[0], b[1] + 0.02, b[2]], [b2[0], b2[1] + 0.02, b2[2]], [a2[0], a2[1] + 0.02, a2[2]], up, [0, 0, 1, 0, 1, 1, 0, 1], white);
    }
  }
  const am = acesso.toMesh("aero-acesso", scene, false);
  if (am) {
    am.material = asfalto;
    kit.register(am, { far: kit.ranges.fogCut, receive: true });
    collision.addMesh(am);
  }

  // ------------------------------------------------------------ refletores do pátio (noite)
  for (const x of [A.x0 + 45, A.x1 - 40]) {
    const z = A.z0 - 1.5;
    met.box(x, Y - 0.04, z, 0.35, 12, 0.35, 0, [0.4, 0.4, 0.42, 1]);
    lens.b.box(x, Y + 11.6, z + 0.4, 1.4, 0.5, 0.3, 0);
    collision.addCylinder(new Vector3(x, Y, z), 12, 0.25);
    kit.cityLights.add({ position: new Vector3(x, Y + 11.5, z + 0.6), direction: new Vector3(0, -0.8, 0.6).normalize(), color: new Color3(1, 0.93, 0.8), intensity: 1400, range: 55, angle: 1.5, inner: 0.9 });
  }
  return { lights, triangles: acesso.indices.length / 3 };
}

/** Segmentos de cada algarismo (a em cima, b/c à direita, d embaixo, e/f à esquerda, g no meio). */
const SEG: Record<string, string> = { "0": "abcdef", "1": "bc", "2": "abged", "3": "abgcd", "4": "fgbc", "5": "afgcd", "6": "afgedc", "7": "abc", "8": "abcdefg", "9": "abcdfg" };

/**
 * Números pintados no chão em 7 segmentos (os da cabeceira da pista). `(ux,
 * uz)` é a frente de quem lê (o rumo do piloto); o texto fica centrado em
 * (cx, cz).
 */
export function paintDigits(g: Geo, text: string, cx: number, cz: number, ux: number, uz: number, y: number, o: { w: number; h: number; t: number }, color: RGBA): void {
  const up: V3 = [0, 1, 0];
  // direita do rumo (ux, uz): (uz, −ux)
  const rx = uz;
  const rz = -ux;
  const { w, h, t } = o;
  const gap = w * 0.42;
  const total = text.length * w + (text.length - 1) * gap;
  [...text].forEach((ch, i) => {
    const r0 = -total / 2 + i * (w + gap);
    const seg = (a0: number, a1: number, u0: number, u1: number) => {
      const p = (r: number, u: number): V3 => [cx + rx * (r0 + r) + ux * (u - h / 2), y, cz + rz * (r0 + r) + uz * (u - h / 2)];
      g.quad(p(a0, u0), p(a1, u0), p(a1, u1), p(a0, u1), up, [0, 0, 1, 0, 1, 1, 0, 1], color);
    };
    for (const sname of SEG[ch] ?? "") {
      if (sname === "a") seg(0, w, h - t, h);
      else if (sname === "b") seg(w - t, w, h / 2, h);
      else if (sname === "c") seg(w - t, w, 0, h / 2);
      else if (sname === "d") seg(0, w, 0, t);
      else if (sname === "e") seg(0, t, 0, h / 2);
      else if (sname === "f") seg(0, t, h / 2, h);
      else if (sname === "g") seg(0, w, h / 2 - t / 2, h / 2 + t / 2);
    }
  });
}

/** Biruta (mastro e a manga listrada que o vento balança) em (x, z), chão em y. */
export function windsock(ctx: OesteCtx, d: string, x: number, z: number, Y: number): void {
  const { kit, G, mats } = ctx;
  const { scene, collision } = kit;
  const B = { x, z };
  const pole = G(d, mats.metal, true);
  pole.prism(B.x, Y - 0.04, B.z, 0.07, 6.5, 8, [0.9, 0.9, 0.9, 1]);
  pole.prism(B.x, Y - 0.04, B.z, 0.9, 0.2, 10, [0.6, 0.6, 0.6, 1]);
  collision.addCylinder(new Vector3(B.x, Y, B.z), 6.5, 0.12);
  const sock = new Geo();
  const bands: RGBA[] = [
    [1, 0.38, 0.06, 1],
    [1, 1, 1, 1],
    [1, 0.38, 0.06, 1],
    [1, 1, 1, 1],
    [1, 0.38, 0.06, 1],
  ];
  const sl = 3.6;
  for (let k = 0; k < bands.length; k++) {
    const x0 = (k / bands.length) * sl;
    const x1 = ((k + 1) / bands.length) * sl;
    const r0 = 0.42 - 0.24 * (x0 / sl);
    const r1 = 0.42 - 0.24 * (x1 / sl);
    const sides = 10;
    for (let i = 0; i < sides; i++) {
      const a0 = (i / sides) * Math.PI * 2;
      const a1 = ((i + 1) / sides) * Math.PI * 2;
      const am = (a0 + a1) / 2;
      const n: V3 = [0.07, Math.cos(am), Math.sin(am)];
      const quad = (sgn: number) =>
        sock.quad(
          [x0, r0 * Math.cos(a0), r0 * Math.sin(a0)],
          [x1, r1 * Math.cos(a0), r1 * Math.sin(a0)],
          [x1, r1 * Math.cos(a1), r1 * Math.sin(a1)],
          [x0, r0 * Math.cos(a1), r0 * Math.sin(a1)],
          [n[0] * sgn, n[1] * sgn, n[2] * sgn],
          [0, 0, 1, 0, 1, 1, 0, 1],
          bands[k]!,
        );
      quad(1);
      quad(-1);
    }
  }
  const sockMesh = sock.toMesh(`biruta-${Math.round(x)}`, scene, true);
  if (!sockMesh) return;
  sockMesh.material = kit.pbr("biruta-tecido", Color3.White(), 0.85);
  sockMesh.position.set(B.x, Y + 6.2, B.z);
  kit.register(sockMesh, { far: kit.ranges.fogCut });
  // o vento balança a biruta (rumo e caída mudam devagar)
  const ph = x * 0.013;
  kit.updaters.push((_dt, t) => {
    // (as malhas fixas são congeladas no fim da montagem: esta se mexe)
    sockMesh.unfreezeWorldMatrix();
    sockMesh.rotation.y = 0.35 + 0.25 * Math.sin(t * 0.13 + ph) + 0.06 * Math.sin(t * 1.7 + ph);
    sockMesh.rotation.z = -0.25 - 0.12 * Math.sin(t * 0.21 + ph) - 0.05 * Math.sin(t * 2.3 + ph);
  });
}

/** Caixa em coordenadas do mundo (sem giro), base em y. */
function lbox3(g: Geo, x: number, y: number, z: number, w: number, h: number, d: number, color: RGBA): void {
  g.box(x, y, z, w, h, d, 0, color);
}

/** Curva de Catmull-Rom pelos pontos, com `step` m entre as amostras. */
function catmull(pts: readonly P2[], step: number): P2[] {
  const out: P2[] = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    const p0 = pts[Math.max(0, i - 1)]!;
    const p1 = pts[i]!;
    const p2 = pts[i + 1]!;
    const p3 = pts[Math.min(pts.length - 1, i + 2)]!;
    const n = Math.max(1, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const t2 = t * t;
      const t3 = t2 * t;
      const f = (a: number, b: number, c: number, e: number) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - e) * t2 + (-a + 3 * b - 3 * c + e) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push(pts[pts.length - 1]!);
  return out;
}
