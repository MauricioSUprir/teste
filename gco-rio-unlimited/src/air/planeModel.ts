import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import type { Scene } from "@babylonjs/core/scene";
import { Geo, type RGBA, type V3, frontIsCW } from "../world/favela/geo";
import type { AircraftSpec, FlightState } from "./flight";

/**
 * Modelos 3D dos aviões, gerados por código (nada de arquivo de terceiros).
 *
 * Eixos do avião: +Z é o nariz, +X a asa direita, +Y para cima. A origem fica
 * no chão, embaixo das rodas do trem principal: é o ponto que o modelo de voo
 * (`flight.ts`) chama de posição, então no chão o nariz levanta girando em
 * volta das rodas de trás, como num avião de verdade.
 *
 * - Albatroz 7: jatinho executivo, asa baixa enflechada, dois motores na
 *   cauda, cauda em T, trem que recolhe.
 * - Bem-te-vi 4: monomotor de asa alta com escoras, hélice e trem fixo.
 * - Garça 10: bimotor turboélice executivo, asa baixa, cauda em T, duas
 *   hélices de quatro pás, trem que recolhe nas naceles.
 * - Fragata 190: avião de linha de corredor único, asa baixa enflechada com
 *   winglets, dois motores embaixo das asas, fileira de janelas e portas.
 */
export interface PlaneModel {
  root: TransformNode;
  /** Malhas que fazem sombra. */
  meshes: Mesh[];
  /** Atualiza hélice, luzes piscando e trem (a cada quadro). */
  update(dt: number, s: FlightState, time: number): void;
  setVisible(on: boolean): void;
  dispose(): void;
}

const WHITE: RGBA = [0.93, 0.94, 0.95, 1];
const BELLY: RGBA = [0.7, 0.72, 0.75, 1];
const WING: RGBA = [0.78, 0.8, 0.82, 1];
const DARK: RGBA = [0.08, 0.085, 0.09, 1];
const METAL: RGBA = [0.55, 0.56, 0.58, 1];
const TIRE: RGBA = [0.04, 0.04, 0.045, 1];

export interface Station {
  z: number;
  /** Meia altura da seção (m). */
  r: number;
  /** Altura do eixo da seção. */
  cy: number;
  /** Largura relativa à altura (1 = círculo). */
  sx?: number;
  /** Deslocamento lateral do eixo (naceles dos motores). */
  cx?: number;
}

/** Quadrilátero com uma normal por canto (superfícies curvas sem facetas). */
function quadN(g: Geo, p: readonly V3[], n: readonly V3[], uv: readonly number[], c: RGBA): void {
  const i = g.vertex(p[0]!, n[0]!, uv[0]!, uv[1]!, c);
  g.vertex(p[1]!, n[1]!, uv[2]!, uv[3]!, c);
  g.vertex(p[2]!, n[2]!, uv[4]!, uv[5]!, c);
  g.vertex(p[3]!, n[3]!, uv[6]!, uv[7]!, c);
  const avg: V3 = [n[0]![0] + n[2]![0], n[0]![1] + n[2]![1], n[0]![2] + n[2]![2]];
  if (frontIsCW(p[0]!, p[1]!, p[2]!, avg)) g.indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
  else g.indices.push(i, i + 2, i + 1, i, i + 3, i + 2);
}

const unit = (v: V3): V3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

/**
 * Corpo "torneado" ao longo de Z: um anel por estação (elipse), ligado ao
 * seguinte. `color(a, z)` pinta cada faixa (a = ângulo: 0 lado direito,
 * π/2 em cima). `only(a, z)`, se dado, escolhe as faixas que entram (vidros
 * por cima do corpo). `grow` afasta a casca do eixo (vidro rente à pintura).
 */
export function loft(g: Geo, st: readonly Station[], sides: number, color: (a: number, z: number) => RGBA, only?: (a: number, z: number) => boolean, grow = 0): void {
  const ring = (s: Station, a: number): { p: V3; n: V3 } => {
    const sx = s.sx ?? 1;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const r = s.r + grow;
    return { p: [(s.cx ?? 0) + ca * r * sx, s.cy + sa * r, s.z], n: unit([ca / sx, sa, 0]) };
  };
  for (let i = 0; i + 1 < st.length; i++) {
    const s0 = st[i]!;
    const s1 = st[i + 1]!;
    // inclinação da casca entre as estações: a normal acompanha (nariz e cauda afinando)
    const slope = (s0.r - s1.r) / Math.max(0.01, s0.z - s1.z);
    for (let k = 0; k < sides; k++) {
      const a0 = (k / sides) * Math.PI * 2;
      const a1 = ((k + 1) / sides) * Math.PI * 2;
      const am = (a0 + a1) / 2;
      const zm = (s0.z + s1.z) / 2;
      if (only && !only(am, zm)) continue;
      const q = [ring(s0, a0), ring(s0, a1), ring(s1, a1), ring(s1, a0)];
      const n = q.map((v) => unit([v.n[0], v.n[1], v.n[2] - slope]));
      quadN(
        g,
        q.map((v) => v.p),
        n,
        [a0, s0.z, a1, s0.z, a1, s1.z, a0, s1.z],
        color(am, zm),
      );
    }
  }
}

/** Tampa plana de uma ponta do corpo (boca do motor, saída do escape). */
export function cap(g: Geo, s: Station, sides: number, facing: 1 | -1, c: RGBA): void {
  const sx = s.sx ?? 1;
  const ctr: V3 = [s.cx ?? 0, s.cy, s.z];
  for (let k = 0; k < sides; k++) {
    const a0 = (k / sides) * Math.PI * 2;
    const a1 = ((k + 1) / sides) * Math.PI * 2;
    const p0: V3 = [(s.cx ?? 0) + Math.cos(a0) * s.r * sx, s.cy + Math.sin(a0) * s.r, s.z];
    const p1: V3 = [(s.cx ?? 0) + Math.cos(a1) * s.r * sx, s.cy + Math.sin(a1) * s.r, s.z];
    g.tri(ctr, p0, p1, [0, 0, facing], [0, 0, 1, 0, 1, 1], c);
  }
}

export interface Section {
  /** Ponto do bordo de ataque. */
  x: number;
  y: number;
  z: number;
  chord: number;
  /** Espessura (m). */
  t: number;
}

/**
 * Painel de asa (ou empenagem) entre duas seções: dorso, ventre, bordo de
 * ataque, bordo de fuga e a ponta. Para as superfícies verticais (deriva),
 * `vertical` troca X por Y.
 */
export function panel(g: Geo, a: Section, b: Section, c: RGBA, vertical = false): void {
  // pontos na ordem: ataque em cima, fuga em cima, fuga embaixo, ataque embaixo
  const pts = (s: Section): V3[] => {
    const h = s.t / 2;
    const lead = s.z;
    const trail = s.z - s.chord;
    if (vertical) {
      return [
        [s.x + h, s.y, lead],
        [s.x + h * 0.3, s.y, trail],
        [s.x - h * 0.3, s.y, trail],
        [s.x - h, s.y, lead],
      ];
    }
    return [
      [s.x, s.y + h, lead],
      [s.x, s.y + h * 0.3, trail],
      [s.x, s.y - h * 0.3, trail],
      [s.x, s.y - h, lead],
    ];
  };
  const A = pts(a);
  const B = pts(b);
  const faceN = (p0: V3, p1: V3, p2: V3, hint: V3): V3 => {
    const u: V3 = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
    const v: V3 = [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]];
    let n = unit([u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]);
    if (n[0] * hint[0] + n[1] * hint[1] + n[2] * hint[2] < 0) n = [-n[0], -n[1], -n[2]];
    return n;
  };
  const up: V3 = vertical ? [1, 0, 0] : [0, 1, 0];
  const down: V3 = [-up[0], -up[1], -up[2]];
  const faces: Array<[number, number, V3]> = [
    [0, 1, up], // dorso
    [3, 2, down], // ventre
    [3, 0, [0, 0, 1]], // bordo de ataque
    [1, 2, [0, 0, -1]], // bordo de fuga
  ];
  for (const [i, j, hint] of faces) {
    const q: V3[] = [A[i]!, A[j]!, B[j]!, B[i]!];
    const n = faceN(q[0]!, q[1]!, q[2]!, hint);
    g.quad(q[0]!, q[1]!, q[2]!, q[3]!, n, [0, 0, 1, 0, 1, 1, 0, 1], c);
  }
  // ponta (lado de fora da seção b)
  const out: V3 = vertical ? [0, Math.sign(b.y - a.y) || 1, 0] : [Math.sign(b.x - a.x) || 1, 0, 0];
  g.quad(B[0]!, B[1]!, B[2]!, B[3]!, out, [0, 0, 1, 0, 1, 1, 0, 1], c);
}

/** Espelha um painel de asa para o outro lado (x → −x). */
function wings(g: Geo, root: Section, tip: Section, c: RGBA): void {
  panel(g, root, tip, c);
  panel(g, { ...root, x: -root.x }, { ...tip, x: -tip.x }, c);
}

/** Roda (cilindro deitado em X) com aro mais claro. */
function wheel(g: Geo, x: number, y: number, z: number, r: number, w: number): void {
  const sides = 12;
  for (let k = 0; k < sides; k++) {
    const a0 = (k / sides) * Math.PI * 2;
    const a1 = ((k + 1) / sides) * Math.PI * 2;
    const p = (a: number, dx: number): V3 => [x + dx, y + Math.sin(a) * r, z + Math.cos(a) * r];
    const n = (a: number): V3 => [0, Math.sin(a), Math.cos(a)];
    quadN(g, [p(a0, -w / 2), p(a1, -w / 2), p(a1, w / 2), p(a0, w / 2)], [n(a0), n(a1), n(a1), n(a0)], [0, 0, 1, 0, 1, 1, 0, 1], TIRE);
    for (const side of [-1, 1]) {
      const c: V3 = [x + (side * w) / 2, y, z];
      g.tri(c, p(a0, (side * w) / 2), p(a1, (side * w) / 2), [side, 0, 0], [0, 0, 1, 0, 1, 1], k % 2 ? METAL : [0.4, 0.41, 0.43, 1]);
    }
  }
}

/** Materiais dos aviões (um conjunto por cena). */
export function materials(scene: Scene) {
  const get = (name: string, make: () => PBRMaterial) => (scene.getMaterialByName(name) as PBRMaterial | null) ?? make();
  const paint = get("aviao-pintura", () => {
    const m = new PBRMaterial("aviao-pintura", scene);
    m.albedoColor = Color3.White();
    m.metallic = 0.2;
    m.roughness = 0.32;
    m.clearCoat.isEnabled = true;
    m.clearCoat.intensity = 0.8;
    m.clearCoat.roughness = 0.06;
    return m;
  });
  const glass = get("aviao-vidro", () => {
    const m = new PBRMaterial("aviao-vidro", scene);
    m.albedoColor = new Color3(0.02, 0.025, 0.035);
    m.metallic = 0;
    m.roughness = 0.05;
    m.environmentIntensity = 1.4;
    return m;
  });
  const gear = get("aviao-trem", () => {
    const m = new PBRMaterial("aviao-trem", scene);
    m.albedoColor = Color3.White();
    m.metallic = 0.4;
    m.roughness = 0.6;
    return m;
  });
  const lamp = (name: string, c: Color3) =>
    get(name, () => {
      const m = new PBRMaterial(name, scene);
      m.albedoColor = Color3.Black();
      m.emissiveColor = c;
      m.emissiveIntensity = 3;
      m.disableLighting = true;
      return m;
    });
  return {
    paint,
    glass,
    gear,
    red: lamp("aviao-luz-vermelha", new Color3(1, 0.06, 0.04)),
    green: lamp("aviao-luz-verde", new Color3(0.1, 1, 0.3)),
    white: lamp("aviao-luz-branca", new Color3(1, 1, 0.95)),
  };
}

/** Pontinho de luz (caixa pequena). */
export function lampAt(scene: Scene, name: string, p: V3, size: number, mat: PBRMaterial, parent: TransformNode): Mesh {
  const g = new Geo();
  g.box(p[0], p[1] - size / 2, p[2], size, size, size, 0, [1, 1, 1, 1], { bottom: true });
  const m = g.toMesh(name, scene, false)!;
  m.material = mat;
  m.parent = parent;
  return m;
}

interface Parts {
  body: Geo;
  glass: Geo;
  gear: Geo;
  /** Hélice (monomotor e bimotor): desenhada na origem, girada em volta de Z; uma por posição. */
  prop: Geo | null;
  propAt: V3[];
  navLeft: V3;
  navRight: V3;
  tail: V3;
  beacon: V3;
}

/** Cores da pintura: faixa (e cauda) e filete. */
export interface Livery {
  stripe: RGBA;
  accent: RGBA;
}
/** Pintura do Albatroz do jogador (azul-petróleo e dourado). */
export const LIVERY_HOME: Livery = { stripe: [0.03, 0.22, 0.36, 1], accent: [0.85, 0.62, 0.18, 1] };

function albatrozParts(livery: Livery = LIVERY_HOME): Parts {
  const body = new Geo();
  const glass = new Geo();
  const gear = new Geo();
  const st: Station[] = [
    { z: 7.0, r: 0.04, cy: 2.0 },
    { z: 6.75, r: 0.36, cy: 2.04 },
    { z: 6.3, r: 0.6, cy: 2.1 },
    { z: 5.6, r: 0.8, cy: 2.17 },
    { z: 4.7, r: 0.95, cy: 2.23 },
    { z: 3.8, r: 1.0, cy: 2.25 },
    { z: -3.0, r: 1.0, cy: 2.25 },
    { z: -5.0, r: 0.86, cy: 2.36 },
    { z: -6.5, r: 0.64, cy: 2.46 },
    { z: -8.3, r: 0.33, cy: 2.56 },
    { z: -9.2, r: 0.1, cy: 2.62 },
  ].map((s) => ({ ...s, sx: 0.96 }));
  // faixa azul-petróleo nas laterais, barriga cinza, resto branco
  const stripe = livery.stripe;
  const gold = livery.accent;
  const paint = (a: number, z: number): RGBA => {
    const s = Math.sin(a);
    if (s < -0.62) return BELLY;
    if (s > -0.34 && s < -0.12 && z < 5.4) return stripe;
    if (s >= -0.12 && s < -0.04 && z < 5.0) return gold;
    return WHITE;
  };
  loft(body, st, 20, paint);
  // para-brisa: faixa de vidro na frente e em cima do nariz
  loft(
    glass,
    st,
    20,
    () => WHITE,
    (a, z) => z > 4.75 && z < 5.95 && Math.sin(a) > 0.28 && Math.abs(Math.cos(a)) < 0.93,
    0.012,
  );
  // janelas da cabine: uma fileira de cada lado
  for (let z = -2.4; z <= 3.2; z += 0.78) {
    for (const side of [-1, 1]) {
      // acompanha a curva da fuselagem (elipse 0,96 × 1,0 m, eixo a 2,25 m)
      const at = (a: number, dz: number): V3 => [side * Math.cos(a) * 0.975, 2.25 + Math.sin(a) * 1.015, z + dz];
      const nn = (a: number): V3 => unit([(side * Math.cos(a)) / 0.96, Math.sin(a), 0]);
      const a0 = Math.asin(0.12);
      const a1 = Math.asin(0.5);
      quadN(glass, [at(a0, -0.17), at(a0, 0.17), at(a1, 0.17), at(a1, -0.17)], [nn(a0), nn(a0), nn(a1), nn(a1)], [0, 0, 1, 0, 1, 1, 0, 1], WHITE);
    }
  }
  // asa baixa enflechada, com diedro e winglet
  const root: Section = { x: 0.85, y: 1.5, z: 1.9, chord: 3.4, t: 0.36 };
  const tip: Section = { x: 7.45, y: 2.05, z: -1.35, chord: 1.15, t: 0.14 };
  wings(body, root, tip, WING);
  for (const side of [-1, 1]) {
    panel(body, { x: side * 7.5, y: 2.05, z: -1.3, chord: 1.15, t: 0.12 }, { x: side * 7.7, y: 3.0, z: -2.0, chord: 0.6, t: 0.08 }, stripe, true);
  }
  // carenagem asa-fuselagem (barriga mais larga embaixo da asa)
  loft(
    body,
    [
      { z: 2.6, r: 0.25, cy: 1.55, sx: 3.2 },
      { z: 1.6, r: 0.4, cy: 1.6, sx: 2.6 },
      { z: -1.6, r: 0.4, cy: 1.6, sx: 2.6 },
      { z: -2.6, r: 0.25, cy: 1.65, sx: 3.2 },
    ],
    14,
    () => BELLY,
    (a) => Math.sin(a) < 0.2,
  );
  // dois motores na cauda, presos por pilones
  for (const side of [-1, 1]) {
    const cx = side * 1.7;
    const nac: Station[] = [
      { z: -3.5, r: 0.44, cy: 2.75, cx },
      { z: -3.8, r: 0.52, cy: 2.75, cx },
      { z: -5.6, r: 0.5, cy: 2.75, cx },
      { z: -6.9, r: 0.36, cy: 2.75, cx },
    ];
    loft(body, nac, 16, (a) => (Math.sin(a) < -0.3 ? BELLY : WHITE));
    cap(body, { ...nac[0]!, r: 0.4 }, 16, 1, DARK);
    cap(body, nac[3]!, 16, -1, DARK);
    // anel de entrada mais claro
    loft(body, [{ ...nac[0]!, r: 0.44, z: -3.48 }, { ...nac[0]!, r: 0.4, z: -3.62 }], 16, () => METAL);
    panel(body, { x: side * 0.7, y: 2.6, z: -4.2, chord: 1.6, t: 0.16 }, { x: side * 1.3, y: 2.72, z: -4.4, chord: 1.4, t: 0.12 }, WHITE);
  }
  // cauda em T: deriva enflechada e profundor em cima
  panel(body, { x: 0, y: 2.9, z: -6.1, chord: 2.9, t: 0.26 }, { x: 0, y: 4.55, z: -8.4, chord: 1.55, t: 0.12 }, stripe, true);
  wings(body, { x: 0.05, y: 4.55, z: -8.35, chord: 1.6, t: 0.14 }, { x: 3.0, y: 4.62, z: -9.15, chord: 0.8, t: 0.07 }, WHITE);
  // trem: bequilha no nariz e duas pernas principais com duas rodas cada
  gear.beam([0, 1.45, 5.3], [0, 0.32, 5.3], 0.12, METAL);
  wheel(gear, 0, 0.3, 5.3, 0.3, 0.18);
  for (const side of [-1, 1]) {
    const x = side * 1.55;
    gear.beam([x * 0.85, 1.5, 0.1], [x, 0.42, 0], 0.16, METAL);
    gear.beam([x - 0.2, 0.4, 0], [x + 0.2, 0.4, 0], 0.08, METAL);
    wheel(gear, x - 0.17, 0.4, 0, 0.4, 0.2);
    wheel(gear, x + 0.17, 0.4, 0, 0.4, 0.2);
  }
  return {
    body,
    glass,
    gear,
    prop: null,
    propAt: [],
    navLeft: [-7.55, 2.1, -1.95],
    navRight: [7.55, 2.1, -1.95],
    tail: [0, 2.62, -9.3],
    beacon: [0, 3.3, -1.2],
  };
}

function bemteviParts(): Parts {
  const body = new Geo();
  const glass = new Geo();
  const gear = new Geo();
  const st: Station[] = [
    { z: 3.5, r: 0.26, cy: 1.12, sx: 1 },
    { z: 3.3, r: 0.48, cy: 1.12, sx: 0.95 },
    { z: 2.5, r: 0.6, cy: 1.15, sx: 0.88 },
    { z: 1.6, r: 0.66, cy: 1.2, sx: 0.84 },
    { z: -0.5, r: 0.62, cy: 1.2, sx: 0.84 },
    { z: -2.3, r: 0.4, cy: 1.32, sx: 0.8 },
    { z: -4.2, r: 0.18, cy: 1.42, sx: 0.8 },
    { z: -4.7, r: 0.08, cy: 1.46, sx: 0.8 },
  ];
  const stripe: RGBA = [0.75, 0.14, 0.08, 1];
  const yellow: RGBA = [0.95, 0.78, 0.18, 1];
  const paint = (a: number, z: number): RGBA => {
    const s = Math.sin(a);
    if (z > 2.4 && s < 0.1) return yellow;
    if (s > -0.45 && s < -0.2) return stripe;
    if (s < -0.7) return BELLY;
    return WHITE;
  };
  loft(body, st, 18, paint);
  // para-brisa e janelas laterais da cabine
  loft(
    glass,
    st,
    18,
    () => WHITE,
    (a, z) => {
      const s = Math.sin(a);
      if (z > 1.6 && z < 2.5) return s > 0.25 && Math.abs(Math.cos(a)) < 0.95;
      if (z > -0.5 && z <= 1.6) return s > 0.05 && s < 0.78;
      return false;
    },
    0.01,
  );
  // capô do motor e cubo da hélice (pontudo)
  loft(
    body,
    [
      { z: 4.0, r: 0.02, cy: 1.12 },
      { z: 3.78, r: 0.16, cy: 1.12 },
      { z: 3.5, r: 0.24, cy: 1.12 },
    ],
    14,
    () => yellow,
  );
  // asa alta em cima da cabine, com escoras
  wings(body, { x: 0.45, y: 1.86, z: 1.55, chord: 1.55, t: 0.2 }, { x: 5.5, y: 1.98, z: 1.45, chord: 1.2, t: 0.12 }, WHITE);
  body.box(0, 1.76, 0.8, 0.95, 0.12, 1.5, 0, WHITE);
  for (const side of [-1, 1]) {
    body.beam([side * 0.5, 0.72, 0.65], [side * 2.9, 1.84, 0.8], 0.07, METAL);
    panel(body, { x: side * 5.2, y: 1.97, z: 1.45, chord: 1.2, t: 0.13 }, { x: side * 5.52, y: 1.98, z: 1.45, chord: 1.2, t: 0.12 }, stripe);
  }
  // empenagem
  panel(body, { x: 0, y: 1.5, z: -3.2, chord: 1.4, t: 0.12 }, { x: 0, y: 2.65, z: -4.15, chord: 0.75, t: 0.06 }, stripe, true);
  wings(body, { x: 0.05, y: 1.42, z: -3.6, chord: 1.05, t: 0.08 }, { x: 1.85, y: 1.44, z: -3.95, chord: 0.7, t: 0.05 }, WHITE);
  // trem fixo: bequilha e duas pernas de mola
  gear.beam([0, 0.62, 2.75], [0, 0.2, 2.75], 0.07, METAL);
  wheel(gear, 0, 0.2, 2.75, 0.2, 0.12);
  for (const side of [-1, 1]) {
    gear.beam([side * 0.35, 0.62, 0.05], [side * 1.0, 0.26, 0], 0.08, METAL);
    wheel(gear, side * 1.05, 0.26, 0, 0.26, 0.14);
  }
  // hélice de duas pás (girada em volta de Z)
  const prop = new Geo();
  prop.beam([-0.95, 0, 0], [-0.08, 0, 0], 0.11, DARK);
  prop.beam([0.08, 0, 0], [0.95, 0, 0], 0.11, DARK);
  prop.box(-0.97, -0.055, 0, 0.06, 0.11, 0.05, 0, yellow, { bottom: true });
  prop.box(0.97, -0.055, 0, 0.06, 0.11, 0.05, 0, yellow, { bottom: true });
  return {
    body,
    glass,
    gear,
    prop,
    propAt: [[0, 1.12, 3.82]],
    navLeft: [-5.55, 1.98, 0.9],
    navRight: [5.55, 1.98, 0.9],
    tail: [0, 1.46, -4.76],
    beacon: [0, 2.7, -4.2],
  };
}

/** Ponto da casca do corpo `st` no ângulo `a` e na estação `z` (interpolando entre as estações). */
function hullAt(st: readonly Station[], a: number, z: number, grow = 0): { p: V3; n: V3 } {
  let i = 0;
  while (i + 2 < st.length && st[i + 1]!.z > z) i++;
  const s0 = st[i]!;
  const s1 = st[i + 1]!;
  const t = Math.max(0, Math.min(1, (s0.z - z) / Math.max(1e-6, s0.z - s1.z)));
  const lerp = (u: number, v: number) => u + (v - u) * t;
  const r = lerp(s0.r, s1.r) + grow;
  const cy = lerp(s0.cy, s1.cy);
  const sx = lerp(s0.sx ?? 1, s1.sx ?? 1);
  const cx = lerp(s0.cx ?? 0, s1.cx ?? 0);
  const ca = Math.cos(a);
  const sa = Math.sin(a);
  return { p: [cx + ca * r * sx, cy + sa * r, z], n: unit([ca / sx, sa, 0]) };
}

/** Retalho na casca, de (a0, z0) a (a1, z1): janela, porta, contorno. */
export function hullPatch(g: Geo, st: readonly Station[], a0: number, a1: number, z0: number, z1: number, grow: number, c: RGBA): void {
  const q = [hullAt(st, a0, z0, grow), hullAt(st, a0, z1, grow), hullAt(st, a1, z1, grow), hullAt(st, a1, z0, grow)];
  quadN(
    g,
    q.map((v) => v.p),
    q.map((v) => v.n),
    [0, 0, 1, 0, 1, 1, 0, 1],
    c,
  );
}

/** Hélice de `blades` pás de raio `r`, com as pontas amarelas (desenhada na origem, gira em volta de Z). */
function propeller(blades: number, r: number, width: number, tip: RGBA): Geo {
  const g = new Geo();
  for (let k = 0; k < blades; k++) {
    const a = (k / blades) * Math.PI * 2 + Math.PI / 4;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    g.beam([ca * 0.1, sa * 0.1, 0], [ca * (r - 0.08), sa * (r - 0.08), 0], width, DARK);
    g.beam([ca * (r - 0.08), sa * (r - 0.08), 0], [ca * r, sa * r, 0], width, tip);
  }
  return g;
}

/** Pintura do Garça do jogador (bordô e dourado). */
export const LIVERY_GARCA: Livery = { stripe: [0.42, 0.06, 0.09, 1], accent: [0.85, 0.62, 0.18, 1] };

function garcaParts(livery: Livery = LIVERY_GARCA): Parts {
  const body = new Geo();
  const glass = new Geo();
  const gear = new Geo();
  const st: Station[] = [
    { z: 5.2, r: 0.05, cy: 1.42 },
    { z: 5.0, r: 0.3, cy: 1.45 },
    { z: 4.4, r: 0.55, cy: 1.5 },
    { z: 3.6, r: 0.72, cy: 1.56 },
    { z: 3.0, r: 0.78, cy: 1.59 },
    { z: 2.5, r: 0.8, cy: 1.6 },
    { z: -2.6, r: 0.8, cy: 1.6 },
    { z: -4.6, r: 0.6, cy: 1.76 },
    { z: -6.8, r: 0.32, cy: 1.96 },
    { z: -8.2, r: 0.08, cy: 2.06 },
  ].map((s) => ({ ...s, sx: 0.95 }));
  const stripe = livery.stripe;
  const gold = livery.accent;
  const paint = (a: number, z: number): RGBA => {
    const s = Math.sin(a);
    if (s < -0.68) return BELLY;
    if (s > -0.42 && s < -0.18 && z < 4.2) return stripe;
    if (s >= -0.18 && s < -0.1 && z < 3.8) return gold;
    return WHITE;
  };
  loft(body, st, 18, paint);
  // para-brisa (no nariz inclinado) e janelinhas laterais da cabine de comando
  loft(
    glass,
    st,
    18,
    () => WHITE,
    (a, z) => {
      const s = Math.sin(a);
      if (z > 3.0 && z < 3.6) return s > 0.22 && Math.abs(Math.cos(a)) < 0.92;
      if (z > 2.5 && z <= 3.0) return s > 0.12 && s < 0.6;
      return false;
    },
    0.01,
  );
  // janelas da cabine: seis de cada lado
  for (let k = 0; k < 6; k++) {
    const z = 1.7 - k * 0.66;
    for (const side of [-1, 1]) {
      const a0 = Math.asin(0.04);
      const a1 = Math.asin(0.42);
      const L = side > 0 ? [a0, a1] : [Math.PI - a1, Math.PI - a0];
      hullPatch(glass, st, L[0]!, L[1]!, z - 0.17, z + 0.17, 0.01, WHITE);
    }
  }
  // asa baixa reta, um pouco afilada, com diedro
  const root: Section = { x: 0.45, y: 0.98, z: 1.45, chord: 2.25, t: 0.3 };
  const tip: Section = { x: 8.3, y: 1.42, z: 0.75, chord: 1.05, t: 0.11 };
  wings(body, root, tip, WING);
  // carenagem asa-fuselagem
  loft(
    body,
    [
      { z: 1.9, r: 0.12, cy: 0.98, sx: 3.6 },
      { z: 1.3, r: 0.2, cy: 1.0, sx: 2.8 },
      { z: -0.7, r: 0.2, cy: 1.0, sx: 2.8 },
      { z: -1.5, r: 0.12, cy: 1.02, sx: 3.6 },
    ],
    12,
    () => BELLY,
    (a) => Math.sin(a) < 0.2,
  );
  // naceles dos motores (em cima da asa), cone da hélice e escapes
  const propAt: V3[] = [];
  for (const side of [-1, 1]) {
    const cx = side * 2.6;
    const nac: Station[] = [
      { z: 3.05, r: 0.2, cy: 1.42, cx, sx: 0.9 },
      { z: 2.85, r: 0.34, cy: 1.42, cx, sx: 0.9 },
      { z: 2.3, r: 0.42, cy: 1.42, cx, sx: 0.9 },
      { z: 0.5, r: 0.42, cy: 1.42, cx, sx: 0.9 },
      { z: -0.9, r: 0.3, cy: 1.38, cx, sx: 0.9 },
      { z: -2.0, r: 0.08, cy: 1.32, cx, sx: 0.9 },
    ];
    loft(body, nac, 14, (a, z) => (Math.sin(a) < -0.45 ? BELLY : z > 2.3 ? stripe : WHITE));
    loft(
      body,
      [
        { z: 3.55, r: 0.02, cy: 1.42, cx },
        { z: 3.32, r: 0.13, cy: 1.42, cx },
        { z: 3.05, r: 0.2, cy: 1.42, cx },
      ],
      12,
      () => WHITE,
    );
    // escape de cada lado da nacele, apontando para trás
    for (const ex of [-1, 1]) body.beam([cx + ex * 0.33, 1.56, 2.1], [cx + ex * 0.46, 1.52, 1.75], 0.13, DARK);
    propAt.push([cx, 1.42, 3.14]);
  }
  // cauda em T: deriva enflechada e profundor em cima
  panel(body, { x: 0, y: 1.95, z: -4.9, chord: 2.5, t: 0.22 }, { x: 0, y: 4.2, z: -7.3, chord: 1.35, t: 0.12 }, stripe, true);
  wings(body, { x: 0.06, y: 4.15, z: -7.15, chord: 1.4, t: 0.12 }, { x: 3.0, y: 4.2, z: -7.75, chord: 0.75, t: 0.07 }, WHITE);
  // trem: bequilha no nariz e as pernas principais embaixo das naceles
  gear.beam([0, 0.95, 4.0], [0, 0.22, 4.0], 0.07, METAL);
  wheel(gear, 0, 0.2, 4.0, 0.2, 0.12);
  for (const side of [-1, 1]) {
    const x = side * 2.6;
    gear.beam([x, 1.02, 0.15], [x, 0.32, 0], 0.1, METAL);
    gear.beam([x - 0.16, 0.3, 0], [x + 0.16, 0.3, 0], 0.06, METAL);
    wheel(gear, x - 0.13, 0.3, 0, 0.3, 0.13);
    wheel(gear, x + 0.13, 0.3, 0, 0.3, 0.13);
  }
  return {
    body,
    glass,
    gear,
    prop: propeller(4, 1.05, 0.12, [0.95, 0.78, 0.18, 1]),
    propAt,
    navLeft: [-8.36, 1.42, 0.25],
    navRight: [8.36, 1.42, 0.25],
    tail: [0, 2.08, -8.32],
    beacon: [0, 4.32, -7.35],
  };
}

/** Pintura do Fragata do jogador (azul-petróleo e dourado, como o jatinho). */
export const LIVERY_FRAGATA: Livery = { stripe: [0.03, 0.22, 0.36, 1], accent: [0.85, 0.62, 0.18, 1] };

function fragataParts(livery: Livery = LIVERY_FRAGATA): Parts {
  const body = new Geo();
  const glass = new Geo();
  const gear = new Geo();
  const st: Station[] = [
    { z: 16.4, r: 0.06, cy: 3.0 },
    { z: 16.15, r: 0.62, cy: 3.08 },
    { z: 15.5, r: 1.12, cy: 3.22 },
    { z: 14.5, r: 1.52, cy: 3.36 },
    { z: 13.3, r: 1.82, cy: 3.46 },
    { z: 12.0, r: 1.95, cy: 3.5 },
    { z: -6.0, r: 1.95, cy: 3.5 },
    { z: -9.5, r: 1.8, cy: 3.7 },
    { z: -13.0, r: 1.4, cy: 4.0 },
    { z: -16.4, r: 0.85, cy: 4.3 },
    { z: -18.4, r: 0.38, cy: 4.48 },
    { z: -19.0, r: 0.16, cy: 4.52 },
  ].map((s) => ({ ...s, sx: 0.97 }));
  const stripe = livery.stripe;
  const gold = livery.accent;
  // branco em cima, filete colorido embaixo das janelas, barriga cinza
  const paint = (a: number, z: number): RGBA => {
    const s = Math.sin(a);
    if (s < -0.56) return BELLY;
    if (s > -0.4 && s < -0.24 && z < 14.2 && z > -15) return stripe;
    if (s >= -0.24 && s < -0.17 && z < 13.6 && z > -14) return gold;
    return WHITE;
  };
  loft(body, st, 24, paint);
  // vidros da cabine de comando: para-brisa no nariz inclinado e janelas laterais
  loft(
    glass,
    st,
    24,
    () => WHITE,
    (a, z) => {
      const s = Math.sin(a);
      if (z > 14.5 && z < 15.5) return s > 0.34 && s < 0.97;
      if (z > 13.3 && z <= 14.5) return s > 0.22 && s < 0.58;
      return false;
    },
    0.012,
  );
  // fileira de janelas da cabine de passageiros (as duas portas de cada lado ficam livres)
  const doors = [
    [11.55, 12.45],
    [-7.45, -6.55],
  ] as const;
  const w0 = Math.asin(0.1);
  const w1 = Math.asin(0.27);
  for (let z = 10.6; z > -10.4; z -= 0.53) {
    if (doors.some(([d0, d1]) => z > d0 - 0.4 && z < d1 + 0.4)) continue;
    hullPatch(glass, st, w0, w1, z - 0.14, z + 0.14, 0.01, WHITE);
    hullPatch(glass, st, Math.PI - w1, Math.PI - w0, z - 0.14, z + 0.14, 0.01, WHITE);
  }
  // portas: contorno escuro (e a janelinha de cada porta)
  const seam: RGBA = [0.42, 0.43, 0.45, 1];
  const d0 = Math.asin(-0.44);
  const d1 = Math.asin(0.4);
  for (const [z0, z1] of doors) {
    for (const [a0, a1] of [
      [d0, d1],
      [Math.PI - d1, Math.PI - d0],
    ] as const) {
      const da = 0.035 / 1.95;
      hullPatch(body, st, a0, a1, z0, z0 + 0.04, 0.006, seam);
      hullPatch(body, st, a0, a1, z1 - 0.04, z1, 0.006, seam);
      hullPatch(body, st, a0, a0 + da, z0, z1, 0.006, seam);
      hullPatch(body, st, a1 - da, a1, z0, z1, 0.006, seam);
      const wm = (a0 + a1) / 2;
      hullPatch(glass, st, wm + 0.03, wm + 0.13, (z0 + z1) / 2 - 0.13, (z0 + z1) / 2 + 0.13, 0.01, WHITE);
    }
  }
  // asa baixa enflechada (25°), com diedro e winglet
  const root: Section = { x: 1.2, y: 2.0, z: 5.0, chord: 6.6, t: 0.75 };
  const tip: Section = { x: 16.9, y: 3.6, z: -2.4, chord: 1.55, t: 0.18 };
  wings(body, root, tip, WING);
  for (const side of [-1, 1]) {
    panel(body, { x: side * 16.9, y: 3.6, z: -2.4, chord: 1.55, t: 0.14 }, { x: side * 17.1, y: 5.8, z: -3.7, chord: 0.55, t: 0.07 }, stripe, true);
  }
  // carenagem asa-fuselagem
  loft(
    body,
    [
      { z: 6.6, r: 0.3, cy: 2.0, sx: 3.6 },
      { z: 5.0, r: 0.55, cy: 2.0, sx: 2.9 },
      { z: -2.0, r: 0.55, cy: 2.0, sx: 2.9 },
      { z: -4.2, r: 0.3, cy: 2.05, sx: 3.6 },
    ],
    16,
    () => BELLY,
    (a) => Math.sin(a) < 0.2,
  );
  // dois motores embaixo das asas, presos por pilones
  for (const side of [-1, 1]) {
    const cx = side * 5.8;
    const nac: Station[] = [
      { z: 6.6, r: 0.92, cy: 1.55, cx },
      { z: 6.3, r: 1.0, cy: 1.55, cx },
      { z: 4.6, r: 0.98, cy: 1.55, cx },
      { z: 3.4, r: 0.85, cy: 1.57, cx },
      { z: 2.6, r: 0.6, cy: 1.6, cx },
      { z: 1.6, r: 0.42, cy: 1.62, cx },
    ];
    loft(body, nac, 18, (a, z) => (z > 3.6 ? stripe : Math.sin(a) < -0.4 ? BELLY : WHITE));
    cap(body, { ...nac[0]!, r: 0.84 }, 18, 1, DARK);
    loft(body, [{ ...nac[0]!, r: 0.93, z: 6.62 }, { ...nac[0]!, r: 0.84, z: 6.48 }], 18, () => METAL);
    // cone do escape
    loft(
      body,
      [
        { z: 1.6, r: 0.36, cy: 1.62, cx },
        { z: 0.9, r: 0.08, cy: 1.63, cx },
      ],
      12,
      () => METAL,
    );
    cap(body, { z: 1.6, r: 0.42, cy: 1.62, cx }, 12, -1, DARK);
    panel(body, { x: cx, y: 2.3, z: 5.6, chord: 4.4, t: 0.32 }, { x: cx, y: 2.75, z: 3.2, chord: 3.6, t: 0.26 }, WHITE, true);
  }
  // empenagem convencional: deriva alta enflechada e estabilizador
  panel(body, { x: 0, y: 4.8, z: -11.6, chord: 6.4, t: 0.5 }, { x: 0, y: 11.6, z: -16.8, chord: 2.6, t: 0.2 }, stripe, true);
  wings(body, { x: 0.4, y: 4.55, z: -14.6, chord: 3.6, t: 0.32 }, { x: 6.3, y: 5.05, z: -18.0, chord: 1.4, t: 0.12 }, WHITE);
  cap(body, st[st.length - 1]!, 12, -1, DARK);
  // trem: bequilha dupla e duas pernas principais com duas rodas cada
  gear.beam([0, 1.75, 11.2], [0, 0.4, 11.2], 0.16, METAL);
  gear.beam([-0.26, 0.38, 11.2], [0.26, 0.38, 11.2], 0.08, METAL);
  wheel(gear, -0.22, 0.38, 11.2, 0.38, 0.2);
  wheel(gear, 0.22, 0.38, 11.2, 0.38, 0.2);
  for (const side of [-1, 1]) {
    const x = side * 3.8;
    gear.beam([x * 0.9, 2.0, 0.25], [x, 0.62, 0], 0.24, METAL);
    gear.beam([x - 0.5, 0.6, 0], [x + 0.5, 0.6, 0], 0.12, METAL);
    wheel(gear, x - 0.38, 0.6, 0, 0.6, 0.3);
    wheel(gear, x + 0.38, 0.6, 0, 0.6, 0.3);
  }
  return {
    body,
    glass,
    gear,
    prop: null,
    propAt: [],
    navLeft: [-17.0, 3.62, -2.95],
    navRight: [17.0, 3.62, -2.95],
    tail: [0, 4.52, -19.12],
    beacon: [0, 5.52, 1.0],
  };
}

let serial = 0;

/** Monta o avião do modelo `spec` (Albatroz 7, Bem-te-vi 4, Garça 10 ou Fragata 190). */
export function buildPlane(scene: Scene, spec: AircraftSpec, livery?: Livery): PlaneModel {
  const id = `${spec.id}-${serial++}`;
  const mats = materials(scene);
  const parts = spec.kind === "jato" ? albatrozParts(livery) : spec.kind === "turboelice" ? garcaParts(livery) : spec.kind === "linha" ? fragataParts(livery) : bemteviParts();
  const root = new TransformNode(`aviao-${id}`, scene);
  const meshes: Mesh[] = [];
  const add = (g: Geo, name: string, mat: PBRMaterial, colors: boolean): Mesh | null => {
    const m = g.toMesh(`aviao-${name}-${id}`, scene, colors);
    if (!m) return null;
    m.material = mat;
    m.parent = root;
    meshes.push(m);
    return m;
  };
  add(parts.body, "corpo", mats.paint, true);
  add(parts.glass, "vidro", mats.glass, false);
  const gearMesh = add(parts.gear, "trem", mats.gear, true);
  const props: Mesh[] = [];
  if (parts.prop) {
    parts.propAt.forEach((at, k) => {
      const m = add(parts.prop!, `helice-${k}`, mats.gear, true);
      if (!m) return;
      m.position.set(at[0], at[1], at[2]);
      // as duas hélices do bimotor não giram em fase
      m.rotation.z = k * 0.7;
      props.push(m);
    });
  }
  // luzes de navegação: vermelha na esquerda, verde na direita, branca na cauda;
  // farol anticolisão vermelho piscando em cima e estrobos brancos nas pontas
  lampAt(scene, `aviao-nav-e-${id}`, parts.navLeft, 0.14, mats.red, root);
  lampAt(scene, `aviao-nav-d-${id}`, parts.navRight, 0.14, mats.green, root);
  lampAt(scene, `aviao-nav-c-${id}`, parts.tail, 0.12, mats.white, root);
  const beacon = lampAt(scene, `aviao-farol-${id}`, parts.beacon, 0.18, mats.red, root);
  const strobes = [lampAt(scene, `aviao-estrobo-e-${id}`, [parts.navLeft[0] * 1.01, parts.navLeft[1], parts.navLeft[2] - 0.25], 0.12, mats.white, root), lampAt(scene, `aviao-estrobo-d-${id}`, [parts.navRight[0] * 1.01, parts.navRight[1], parts.navRight[2] - 0.25], 0.12, mats.white, root)];
  let visible = true;
  return {
    root,
    meshes,
    update(dt, s, time) {
      for (const prop of props) prop.rotation.z += dt * (4 + s.engine * 75);
      // trem: some quando recolhido pela metade (no monomotor, fixo, nunca)
      if (gearMesh) gearMesh.isVisible = visible && s.gear > 0.5;
      const on = visible && s.engine > 0.05;
      beacon.isVisible = on && time % 1.2 < 0.12;
      const strobe = on && !s.onGround && time % 1.6 > 0.8 && time % 1.6 < 0.86;
      for (const m of strobes) m.isVisible = strobe;
    },
    setVisible(on) {
      visible = on;
      root.setEnabled(on);
    },
    dispose() {
      root.dispose(false, false);
    },
  };
}
