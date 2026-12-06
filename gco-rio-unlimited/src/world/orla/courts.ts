import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreatePlane } from "@babylonjs/core/Meshes/Builders/planeBuilder";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Material } from "@babylonjs/core/Materials/material";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import type { Scene } from "@babylonjs/core/scene";
import { GOAL_H, GOAL_HALF, NET_TOP } from "../../npc/sports";
import { type CourtSpec, sandHeightAt } from "./layout";
import { type OrlaKit, placed, template } from "./kit";
import { canvasTexture } from "./textures";

/** Some além disto da câmera (quadras pequenas, longe não aparecem). */
const COURT_FAR = 320;
/** Rede de vôlei: da borda de baixo ao topo (m) e quanto os postes ficam para fora da quadra. */
const NET_DROP = 0.9;
const POLE_OUT = 0.8;
/** Fundo do golzinho (m atrás da linha). */
const GOAL_DEPTH = 1;

/** Malha da rede: quadradinhos de fio com o resto transparente. */
function netTexture(scene: Scene) {
  const S = 32;
  const { tex, ctx } = canvasTexture(scene, "rede-malha", S, S, false, true);
  ctx.clearRect(0, 0, S, S);
  ctx.fillStyle = "rgba(28,28,30,1)";
  ctx.fillRect(0, 0, S, 3);
  ctx.fillRect(0, 0, 3, S);
  tex.update(false);
  return tex;
}

/**
 * Fita no chão ao longo de uma linha reta, colada na areia: dividida em
 * pedaços de ~1 m (a areia faz curva perto do mar; uma fita reta afundaria).
 */
function sandLine(scene: Scene, name: string, x0: number, z0: number, x1: number, z1: number, width: number): Mesh {
  const len = Math.hypot(x1 - x0, z1 - z0);
  const n = Math.max(1, Math.ceil(len));
  const nx = (-(z1 - z0) / len) * (width / 2);
  const nz = ((x1 - x0) / len) * (width / 2);
  const positions: number[] = [];
  const indices: number[] = [];
  const normals: number[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = x0 + (x1 - x0) * t;
    const z = z0 + (z1 - z0) * t;
    for (const s of [-1, 1]) {
      const px = x + nx * s;
      const pz = z + nz * s;
      positions.push(px, sandHeightAt(pz) + 0.014, pz);
      normals.push(0, 1, 0);
    }
    if (i < n) {
      const a = i * 2;
      indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const m = new Mesh(name, scene);
  const vd = new VertexData();
  vd.positions = positions;
  vd.indices = indices;
  vd.normals = normals;
  vd.applyToMesh(m);
  return m;
}

/** Contorno retangular da quadra (e linhas extras), num molde só. */
function courtLines(scene: Scene, c: CourtSpec, width: number, extra: Array<[number, number, number, number]>): Mesh[] {
  const x0 = c.x - c.hw;
  const x1 = c.x + c.hw;
  const z0 = c.z - c.hd;
  const z1 = c.z + c.hd;
  const segs: Array<[number, number, number, number]> = [
    [x0, z0, x1, z0],
    [x0, z1, x1, z1],
    [x0, z0, x0, z1],
    [x1, z0, x1, z1],
    ...extra,
  ];
  return segs.map(([a, b, cc, d], i) => sandLine(scene, `${c.id}-linha${i}`, a, b, cc, d, width));
}

/**
 * Quadras da areia (v0.23.0): vôlei (postes, rede com faixa branca, antenas
 * e fita azul no chão) e pelada (dois golzinhos com rede e linhas de cal).
 * Os postes e as traves têm colisão; a rede do gol também.
 */
export function buildCourts(kit: OrlaKit): void {
  const { scene, layout, collision } = kit;
  if (!layout.courts.length) return;
  const white = kit.pbr("quadra-branco", new Color3(0.94, 0.94, 0.92), 0.45);
  const tape = kit.pbr("quadra-fita", Color3.FromHexString("#1F6FD1"), 0.6);
  const chalk = kit.pbr("quadra-cal", new Color3(0.95, 0.95, 0.93), 0.85);
  const red = kit.pbr("quadra-antena", Color3.FromHexString("#D93A3A"), 0.5);
  const netMat = new StandardMaterial("rede", scene);
  netMat.diffuseTexture = netTexture(scene);
  netMat.diffuseTexture.hasAlpha = true;
  netMat.useAlphaFromDiffuseTexture = true;
  netMat.transparencyMode = Material.MATERIAL_ALPHATEST;
  netMat.alphaCutOff = 0.4;
  netMat.backFaceCulling = false;
  netMat.specularColor = Color3.Black();

  /** Rede de malha 10 cm: plano com a textura repetida pelo tamanho. */
  const net = (name: string, w: number, h: number, x: number, y: number, z: number, rotY: number, rotX = 0): Mesh => {
    const p = CreatePlane(name, { width: w, height: h, sideOrientation: Mesh.DOUBLESIDE }, scene);
    const uv = p.getVerticesData("uv")!;
    for (let i = 0; i < uv.length; i += 2) {
      uv[i] = uv[i]! * w * 10;
      uv[i + 1] = uv[i + 1]! * h * 10;
    }
    p.setVerticesData("uv", uv);
    p.position.set(x, y, z);
    p.rotation.set(rotX, rotY, 0);
    p.bakeCurrentTransformIntoVertices();
    return p;
  };

  for (const c of layout.courts) {
    const ground = sandHeightAt(c.z);
    const statics: Array<{ mesh: Mesh; cast: boolean }> = [];
    if (c.kind === "volei") {
      const span = c.hd + POLE_OUT;
      const poles = template(`${c.id}-postes`, [-1, 1].map((s) => placed(CreateCylinder(`${c.id}-poste${s}`, { height: NET_TOP + 0.2, diameter: 0.1, tessellation: 10 }, scene), c.x, sandHeightAt(c.z + s * span) + (NET_TOP + 0.2) / 2, c.z + s * span)), white);
      const band = template(`${c.id}-faixa`, [
        placed(CreateBox(`${c.id}-faixa-topo`, { width: 0.03, height: 0.07, depth: span * 2 }, scene), c.x, ground + NET_TOP - 0.035, c.z),
        placed(CreateBox(`${c.id}-faixa-baixo`, { width: 0.02, height: 0.03, depth: span * 2 }, scene), c.x, ground + NET_TOP - NET_DROP, c.z),
      ], white);
      const antennas = template(`${c.id}-antenas`, [-1, 1].map((s) => placed(CreateCylinder(`${c.id}-antena${s}`, { height: 1.8, diameter: 0.012, tessellation: 6 }, scene), c.x, ground + NET_TOP - NET_DROP + 0.9, c.z + s * c.hd)), red);
      const mesh = net(`${c.id}-rede`, span * 2, NET_DROP - 0.07, c.x, ground + NET_TOP - 0.07 - (NET_DROP - 0.07) / 2, c.z, Math.PI / 2);
      mesh.material = netMat;
      const lines = template(`${c.id}-linhas`, courtLines(scene, c, 0.06, []), tape);
      statics.push({ mesh: poles, cast: true }, { mesh: band, cast: true }, { mesh: antennas, cast: false }, { mesh, cast: kit.high }, { mesh: lines, cast: false });
      for (const s of [-1, 1]) collision.addCylinder(new Vector3(c.x, sandHeightAt(c.z + s * span), c.z + s * span), NET_TOP + 0.2, 0.12);
    } else {
      const parts: Mesh[] = [];
      const nets: Mesh[] = [];
      for (const side of [-1, 1]) {
        const gx = c.x + side * c.hw;
        const back = gx + side * GOAL_DEPTH;
        for (const s of [-1, 1]) parts.push(placed(CreateCylinder(`${c.id}-trave${side}${s}`, { height: GOAL_H, diameter: 0.1, tessellation: 8 }, scene), gx, ground + GOAL_H / 2, c.z + s * GOAL_HALF));
        parts.push(placed(CreateBox(`${c.id}-travessao${side}`, { width: 0.1, height: 0.1, depth: GOAL_HALF * 2 + 0.1 }, scene), gx, ground + GOAL_H, c.z));
        // armação de trás (no chão e em cima)
        parts.push(placed(CreateBox(`${c.id}-base${side}`, { width: 0.05, height: 0.05, depth: GOAL_HALF * 2 }, scene), back, ground + 0.03, c.z));
        nets.push(net(`${c.id}-rede-fundo${side}`, GOAL_HALF * 2, GOAL_H, back, ground + GOAL_H / 2, c.z, Math.PI / 2));
        nets.push(net(`${c.id}-rede-teto${side}`, GOAL_DEPTH, GOAL_HALF * 2, gx + (side * GOAL_DEPTH) / 2, ground + GOAL_H, c.z, 0, Math.PI / 2));
        for (const s of [-1, 1]) nets.push(net(`${c.id}-rede-lado${side}${s}`, GOAL_DEPTH, GOAL_H, gx + (side * GOAL_DEPTH) / 2, ground + GOAL_H / 2, c.z + s * GOAL_HALF, 0));
        for (const s of [-1, 1]) collision.addCylinder(new Vector3(gx, ground, c.z + s * GOAL_HALF), GOAL_H, 0.1);
        collision.addBox(new Vector3(back, ground + GOAL_H / 2, c.z), new Vector3(0.1, GOAL_H, GOAL_HALF * 2));
        for (const s of [-1, 1]) collision.addBox(new Vector3(gx + (side * GOAL_DEPTH) / 2, ground + GOAL_H / 2, c.z + s * GOAL_HALF), new Vector3(GOAL_DEPTH, GOAL_H, 0.06));
      }
      const goals = template(`${c.id}-gols`, parts, white);
      const goalNets = template(`${c.id}-redes`, nets, netMat);
      const lines = template(`${c.id}-linhas`, courtLines(scene, c, 0.1, [[c.x, c.z - c.hd, c.x, c.z + c.hd]]), chalk);
      statics.push({ mesh: goals, cast: true }, { mesh: goalNets, cast: false }, { mesh: lines, cast: false });
    }
    for (const s of statics) kit.register(s.mesh, { cast: s.cast, far: COURT_FAR });
  }
}
