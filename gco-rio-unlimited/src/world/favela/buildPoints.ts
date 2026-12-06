import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreatePlane } from "@babylonjs/core/Meshes/Builders/planeBuilder";
import { CreateTorus } from "@babylonjs/core/Meshes/Builders/torusBuilder";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import type { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Scene } from "@babylonjs/core/scene";
import type { OrlaKit } from "../orla/kit";
import type { FavelaLayout } from "./layout";
import { type FactionPointSpec, POINT } from "./points";
import { FACTIONS, type FactionId, HOME_FACTION } from "../../city/factionRules";

/** Malhas de um ponto que mudam durante o jogo. */
export interface BuiltPoint {
  spec: FactionPointSpec;
  /** Pichação na mureta (troca de facção quando o ponto muda de dono). */
  tag: Mesh;
  /** O caixa do ponto (mochila em cima da mesa): some depois de pego. */
  stash: Mesh;
  /** Onde fica o caixa (para o aviso de pegar). */
  stashAt: Vector3;
}

export interface BuiltPoints {
  points: BuiltPoint[];
  /** Material da pichação de cada facção. */
  tags: Record<FactionId, PBRMaterial>;
  /** Pinta a pichação do ponto com a facção dona. */
  setOwner(id: string, owner: FactionId): void;
}

/** Textura de bloco de concreto (cinza, com as juntas). */
function blockTexture(scene: Scene): DynamicTexture {
  const tex = new DynamicTexture("ponto-bloco", { width: 256, height: 128 }, scene, true);
  const g = tex.getContext() as unknown as CanvasRenderingContext2D;
  g.fillStyle = "#8d8a84";
  g.fillRect(0, 0, 256, 128);
  // pintas do concreto
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 900; i++) {
    const v = 110 + Math.floor(rnd() * 60);
    g.fillStyle = `rgb(${v},${v - 3},${v - 8})`;
    g.fillRect(rnd() * 256, rnd() * 128, 2, 2);
  }
  // juntas: fiadas de 32 px (20 cm) com os blocos desencontrados
  g.fillStyle = "#5f5c57";
  for (let r = 0; r < 4; r++) {
    g.fillRect(0, r * 32, 256, 3);
    for (let c = 0; c < 4; c++) g.fillRect(((c * 64 + (r % 2) * 32) % 256) | 0, r * 32, 3, 32);
  }
  tex.update();
  return tex;
}

/** Pichação da facção: o nome em spray, com contorno, sombra e escorrido. */
function tagTexture(scene: Scene, f: (typeof FACTIONS)[FactionId]): DynamicTexture {
  const W = 512;
  const H = 192;
  const tex = new DynamicTexture(`ponto-pichacao-${f.id}`, { width: W, height: H }, scene, true);
  tex.hasAlpha = true;
  const g = tex.getContext() as unknown as CanvasRenderingContext2D;
  g.clearRect(0, 0, W, H);
  const font = (s: number) => `900 ${s}px "Big Shoulders Display", "Arial Black", sans-serif`;
  let size = 128;
  g.font = font(size);
  while (size > 40 && g.measureText(f.tag).width > W - 60) g.font = font((size -= 4));
  g.textAlign = "center";
  g.textBaseline = "middle";
  const x = W / 2;
  const y = H / 2 + 6;
  g.save();
  g.translate(x, y);
  g.rotate(-0.06);
  // escorrido de tinta embaixo das letras
  g.fillStyle = f.css;
  let seed = f.id === "tubaroes" ? 3 : f.id === "carcaras" ? 9 : 17;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const w = g.measureText(f.tag).width;
  for (let i = 0; i < 9; i++) {
    const dx = -w / 2 + rnd() * w;
    g.fillRect(dx, size * 0.2, 3 + rnd() * 3, 18 + rnd() * 34);
  }
  // contorno preto grosso, depois a cor e um brilho
  g.lineJoin = "round";
  g.strokeStyle = "#101010";
  g.lineWidth = 16;
  g.strokeText(f.tag, 0, 0);
  g.fillStyle = f.css;
  g.fillText(f.tag, 0, 0);
  g.strokeStyle = "rgba(255,255,255,0.55)";
  g.lineWidth = 3;
  g.strokeText(f.tag, -2, -3);
  g.restore();
  // símbolo: barbatana (Tubarões), garra de três riscos (Carcarás) ou cobra em S (Jararacas), no canto
  g.save();
  g.translate(W - 46, 40);
  g.fillStyle = "#101010";
  g.strokeStyle = "#101010";
  if (f.id === "tubaroes") {
    g.beginPath();
    g.moveTo(-26, 22);
    g.quadraticCurveTo(-4, -2, 6, -30);
    g.quadraticCurveTo(10, 2, 26, 22);
    g.closePath();
    g.fill();
  } else if (f.id === "jararacas") {
    g.lineWidth = 8;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(-22, 26);
    g.bezierCurveTo(-34, 4, 20, 8, 8, -10);
    g.bezierCurveTo(0, -22, -18, -20, -8, -30);
    g.stroke();
    // cabeça e língua
    g.beginPath();
    g.ellipse(-4, -32, 8, 5.5, -0.5, 0, Math.PI * 2);
    g.fill();
    g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(3, -36);
    g.lineTo(12, -40);
    g.moveTo(3, -36);
    g.lineTo(11, -33);
    g.stroke();
  } else {
    g.lineWidth = 7;
    g.lineCap = "round";
    for (const k of [-14, 0, 14]) {
      g.beginPath();
      g.moveTo(k - 8, -24);
      g.quadraticCurveTo(k + 8, 0, k - 2, 26);
      g.stroke();
    }
  }
  g.restore();
  tex.update();
  return tex;
}

/**
 * Monta os pontos de facção: mureta pichada, pneus e tambores (com colisão;
 * a mureta segura bala), mesa e cadeiras de plástico, rádio e o caixa do
 * ponto. Cada ponto vira poucas malhas (uma por material, juntas), que somem
 * de longe.
 */
export function buildFactionPoints(kit: OrlaKit, fav: FavelaLayout, specs: readonly FactionPointSpec[]): BuiltPoints {
  const { scene, collision } = kit;
  const block = kit.pbr("ponto-mureta", Color3.White(), 0.95, blockTexture(scene));
  const rubber = kit.pbr("ponto-pneu", new Color3(0.05, 0.05, 0.055), 0.9);
  const barrelBlue = kit.pbr("ponto-tambor-azul", new Color3(0.08, 0.22, 0.5), 0.6);
  const barrelRust = kit.pbr("ponto-tambor-ferrugem", new Color3(0.42, 0.18, 0.07), 0.75);
  const plastic = kit.pbr("ponto-plastico", new Color3(0.86, 0.86, 0.84), 0.45);
  const plasticRed = kit.pbr("ponto-plastico-vermelho", new Color3(0.62, 0.08, 0.06), 0.45);
  const black = kit.pbr("ponto-radio", new Color3(0.04, 0.04, 0.045), 0.5);
  const bag = kit.pbr("ponto-mochila", new Color3(0.12, 0.16, 0.1), 0.85);
  const tags = {} as Record<FactionId, PBRMaterial>;
  for (const id of Object.keys(FACTIONS) as FactionId[]) {
    const m = kit.pbr(`ponto-pichacao-${id}`, Color3.White(), 0.9, tagTexture(scene, FACTIONS[id]));
    m.useAlphaFromAlbedoTexture = true;
    m.transparencyMode = 1; // teste de alfa (borda nítida, sem ordenar)
    m.alphaCutOff = 0.4;
    tags[id] = m;
  }
  const far = kit.high ? 170 : 120;
  const out: BuiltPoint[] = [];
  const ground = (x: number, z: number) => fav.surface(x, z) + 0.06;

  specs.forEach((q, qi) => {
    const parts = new Map<PBRMaterial, Mesh[]>();
    const put = (m: Mesh, mat: PBRMaterial) => {
      const list = parts.get(mat) ?? [];
      list.push(m);
      parts.set(mat, list);
    };
    const tag = `ponto-${q.id}`;
    // mureta: segue o piso (a base vai abaixo do ponto mais baixo)
    const { wall } = q;
    const ends = [-1, 1].map((k) => ground(wall.x + q.tx * (k * wall.len) / 2, wall.z + q.tz * (k * wall.len) / 2));
    const y0 = Math.min(...ends) - 0.35;
    const y1 = Math.max(...ends) + POINT.wallHeight;
    const wm = CreateBox(`${tag}-mureta`, { width: wall.thick, height: y1 - y0, depth: wall.len }, scene);
    wm.position.set(wall.x, (y0 + y1) / 2, wall.z);
    wm.rotation.y = wall.yaw;
    put(wm, block);
    collision.addBox(new Vector3(wall.x, (y0 + y1) / 2, wall.z), new Vector3(wall.thick, y1 - y0, wall.len), wall.yaw);
    // pichação na face de dentro (virada para o caminho)
    const tagMesh = CreatePlane(`${tag}-pichacao`, { width: wall.len - 0.15, height: (wall.len - 0.15) * (192 / 512) }, scene);
    const fx = Math.sin(q.faceYaw);
    const fz = Math.cos(q.faceYaw);
    const mid = ground(wall.x, wall.z);
    tagMesh.position.set(wall.x + fx * (wall.thick / 2 + 0.012), mid + 0.55, wall.z + fz * (wall.thick / 2 + 0.012));
    // o plano olha para −z local: gira para a face ficar virada para o caminho
    tagMesh.rotation.y = q.faceYaw + Math.PI;
    // começa com a facção da casa (o jogo pinta o dono salvo ao carregar)
    tagMesh.material = tags[HOME_FACTION[q.side] ?? "carcaras"];
    kit.register(tagMesh, { far });
    // pneus empilhados
    for (const t of q.tires) {
      const gy = ground(t.x, t.z);
      for (let i = 0; i < t.n; i++) {
        const m = CreateTorus(`${tag}-pneu`, { diameter: 0.56, thickness: 0.22, tessellation: 14 }, scene);
        m.position.set(t.x + (i % 2) * 0.04, gy + 0.11 + i * 0.21, t.z - (i % 2) * 0.03);
        m.rotation.y = qi + i;
        put(m, rubber);
      }
      collision.addCylinder(new Vector3(t.x, gy - 0.05, t.z), t.n * 0.21 + 0.1, 0.4);
    }
    // tambores (um azul, um enferrujado), com os aros
    q.barrels.forEach((b, i) => {
      const gy = ground(b.x, b.z);
      const m = CreateCylinder(`${tag}-tambor`, { diameter: 0.58, height: 0.88, tessellation: 14 }, scene);
      m.position.set(b.x, gy + 0.44, b.z);
      put(m, i === 0 ? barrelBlue : barrelRust);
      for (const hy of [0.3, 0.6]) {
        const r = CreateTorus(`${tag}-aro`, { diameter: 0.6, thickness: 0.03, tessellation: 14 }, scene);
        r.position.set(b.x, gy + hy, b.z);
        put(r, i === 0 ? barrelBlue : barrelRust);
      }
      collision.addCylinder(new Vector3(b.x, gy - 0.05, b.z), 0.95, 0.3);
    });
    // mesa de plástico (com o rádio e o caixa) e as duas cadeiras
    const ty = ground(q.table.x, q.table.z);
    const yaw = wall.yaw;
    const tableTop = CreateBox(`${tag}-mesa`, { width: 0.7, height: 0.035, depth: 0.7 }, scene);
    tableTop.position.set(q.table.x, ty + 0.72, q.table.z);
    tableTop.rotation.y = yaw;
    put(tableTop, plastic);
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
      const leg = CreateCylinder(`${tag}-perna`, { diameter: 0.045, height: 0.72, tessellation: 6 }, scene);
      const lx = a * 0.3;
      const lz = b * 0.3;
      leg.position.set(q.table.x + lx * Math.cos(yaw) + lz * Math.sin(yaw), ty + 0.36, q.table.z - lx * Math.sin(yaw) + lz * Math.cos(yaw));
      put(leg, plastic);
    }
    collision.addBox(new Vector3(q.table.x, ty + 0.37, q.table.z), new Vector3(0.72, 0.74, 0.72), yaw);
    q.chairs.forEach((c, i) => {
      const cy = ground(c.x, c.z);
      const mat = i === 0 ? plasticRed : plastic;
      const seat = CreateBox(`${tag}-cadeira`, { width: 0.44, height: 0.04, depth: 0.42 }, scene);
      seat.position.set(c.x, cy + 0.44, c.z);
      seat.rotation.y = c.yaw;
      put(seat, mat);
      const back = CreateBox(`${tag}-encosto`, { width: 0.44, height: 0.42, depth: 0.035 }, scene);
      back.position.set(c.x - Math.sin(c.yaw) * 0.2, cy + 0.66, c.z - Math.cos(c.yaw) * 0.2);
      back.rotation.set(-0.12, c.yaw, 0);
      put(back, mat);
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
        const leg = CreateCylinder(`${tag}-perna-cadeira`, { diameter: 0.035, height: 0.44, tessellation: 5 }, scene);
        const lx = a * 0.19;
        const lz = b * 0.18;
        leg.position.set(c.x + lx * Math.cos(c.yaw) + lz * Math.sin(c.yaw), cy + 0.22, c.z - lx * Math.sin(c.yaw) + lz * Math.cos(c.yaw));
        put(leg, mat);
      }
    });
    // rádio (com antena) num canto da mesa
    const rx = q.table.x + Math.cos(yaw) * 0.2;
    const rz = q.table.z - Math.sin(yaw) * 0.2;
    const radio = CreateBox(`${tag}-radio`, { width: 0.07, height: 0.17, depth: 0.04 }, scene);
    radio.position.set(rx, ty + 0.82, rz);
    radio.rotation.y = yaw + 0.4;
    put(radio, black);
    const ant = CreateCylinder(`${tag}-antena`, { diameter: 0.012, height: 0.14, tessellation: 4 }, scene);
    ant.position.set(rx + 0.02, ty + 0.97, rz);
    put(ant, black);
    // junta tudo por material numa malha só por ponto
    const merged: Mesh[] = [];
    for (const [mat, list] of parts) {
      const m = Mesh.MergeMeshes(list, true, true);
      if (!m) continue;
      m.name = `${tag}-${mat.name}`;
      m.material = mat;
      kit.register(m, { cast: true, far });
      merged.push(m);
    }
    // o caixa: mochila em pé na mesa, do outro lado do rádio
    const sx = q.table.x - Math.cos(yaw) * 0.12;
    const sz = q.table.z + Math.sin(yaw) * 0.12;
    // corpo e aba numa malha só (some e aparece de uma vez)
    const body = CreateBox(`faccao-caixa-${q.id}-corpo`, { width: 0.3, height: 0.4, depth: 0.17 }, scene);
    const flap = CreateBox(`faccao-caixa-${q.id}-aba`, { width: 0.31, height: 0.12, depth: 0.19 }, scene);
    flap.position.set(0, 0.17, 0.012);
    const stash = Mesh.MergeMeshes([body, flap], true, true) ?? body;
    stash.name = `faccao-caixa-${q.id}`;
    stash.position.set(sx, ty + 0.94, sz);
    stash.rotation.y = q.faceYaw;
    stash.material = bag;
    kit.register(stash, { cast: true, far });
    // escondido até o ponto ser tomado (isVisible: o setEnabled é dos pedaços de longe)
    stash.isVisible = false;
    out.push({ spec: q, tag: tagMesh, stash, stashAt: new Vector3(sx, ty + 0.9, sz) });
  });

  return {
    points: out,
    tags,
    setOwner(id, owner) {
      const p = out.find((b) => b.spec.id === id);
      if (p) p.tag.material = tags[owner];
    },
  };
}
