import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreateGround } from "@babylonjs/core/Meshes/Builders/groundBuilder";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Constants } from "@babylonjs/core/Engines/constants";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CHAIR_PITCH, beachChairs, sandHeightAt } from "./layout";
import { OrlaKit, placed, template } from "./kit";
import type { GroundMaterials } from "./ground";
import { glowTexture } from "./textures";
import { LIGHT_COLORS } from "./cityLights";
import type { PolePoint } from "../regiao/postes";
import { buildCourts } from "./courts";
import { streetClutter } from "./clutter";
import { addWet } from "../../render/weatherMaterials";
import { addGrime } from "../../render/grimeMaterials";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";

export interface KioskAnchor {
  id: string;
  name: string;
  position: Vector3;
}

const UMBRELLA_COLORS = ["#00B8C8", "#008F65", "#F2B134", "#E8623A", "#FFFFFF", "#D93A5B"].map((h) => Color3.FromHexString(h));

/** Mobiliário urbano e da praia: postes (com luz à noite), bancos, quiosques, guarda-sóis e postos. */
export function buildProps(kit: OrlaKit, mats: GroundMaterials, roadPoles: readonly PolePoint[] = []): KioskAnchor[] {
  buildStreetLights(kit, roadPoles);
  buildBenches(kit, mats);
  buildBeach(kit);
  buildCourts(kit);
  return buildKiosks(kit, mats);
}

/** Postes da cidade (layout) e das vias novas (`roadPoles`, com a altura do pé). */
function buildStreetLights(kit: OrlaKit, roadPoles: readonly PolePoint[]): void {
  const { scene, layout, collision } = kit;
  const metal = kit.pbr("metal-poste", new Color3(0.36, 0.4, 0.42), 0.4);
  metal.metallic = 0.7;
  const pole = template("postes", [
    // 8 lados bastam para um poste de 22 cm (com as vias novas são mais de 400 postes)
    placed(CreateCylinder("haste", { height: 8, diameterTop: 0.12, diameterBottom: 0.22, tessellation: 8 }, scene), 0, 4, 0),
    placed(CreateCylinder("base", { height: 0.5, diameter: 0.36, tessellation: 8 }, scene), 0, 0.25, 0),
    placed(CreateBox("braco", { width: 0.1, height: 0.1, depth: 2.2 }, scene), 0, 7.95, 1.05),
  ], metal);
  const lamp = placed(CreateBox("luminarias", { width: 0.36, height: 0.14, depth: 0.75 }, scene), 0, 7.85, 2.0);
  lamp.bakeCurrentTransformIntoVertices();
  const lampMat = kit.pbr("lampada", new Color3(1, 0.96, 0.85), 0.3);
  lampMat.emissiveColor = new Color3(1, 0.82, 0.55);
  lampMat.emissiveIntensity = 0.05;
  lamp.material = lampMat;

  // poça de luz no chão sob cada luminária (só aparece à noite)
  const pool = CreateGround("luz-postes", { width: 1, height: 1 }, scene);
  const poolMat = new StandardMaterial("luz-postes", scene);
  poolMat.diffuseTexture = glowTexture(scene);
  poolMat.diffuseTexture.hasAlpha = true;
  poolMat.useAlphaFromDiffuseTexture = true;
  poolMat.emissiveColor = new Color3(1, 0.78, 0.48);
  poolMat.disableLighting = true;
  poolMat.alphaMode = Constants.ALPHA_ADD;
  poolMat.alpha = 0;
  poolMat.zOffset = -3;
  poolMat.zOffsetUnits = -6;
  pool.material = poolMat;

  const m: number[] = [];
  const pools: number[] = [];
  const lights: number[] = [];
  const all = [...layout.streetLights.map((p) => ({ ...p, y: 0.15, ground: 0 })), ...roadPoles];
  for (const p of all) {
    OrlaKit.addMatrix(m, new Vector3(p.x, p.y, p.z), Vector3.One(), p.rotY);
    // a luz do braço cai 2 m à frente do poste, na direção em que ele aponta
    const fx = Math.sin(p.rotY);
    const fz = Math.cos(p.rotY);
    OrlaKit.addMatrix(pools, new Vector3(p.x + fx * 2, p.ground + 0.06, p.z + fz * 2), new Vector3(16, 1, 16));
    collision.addCylinder(new Vector3(p.x, p.y, p.z), 8, 0.15);
    // luz de verdade: facho largo, um pouco inclinado para a rua (como as luminárias de LED)
    lights.push(kit.cityLights.add({
      position: new Vector3(p.x + fx * 2, p.y + 7.57, p.z + fz * 2),
      direction: new Vector3(fx * 0.22, -1, fz * 0.22),
      color: LIGHT_COLORS.street,
      intensity: STREET_LIGHT_INTENSITY,
      range: 26,
      angle: 2.5,
      inner: 1.35,
      // facho até o chão: desce 7,5 m (inclinado 0,22 para a rua)
      glow: { halo: 1.5, cone: (p.y + 7.57 - p.ground - 0.2) * 1.024, coneRadius: 4.2 },
    }));
  }
  kit.register(kit.setThin(pole, m), { cast: true });
  kit.register(kit.setThin(lamp, m), { cast: true });
  buildClutter(kit, all);
  kit.register(kit.setThin(pool, pools), { receive: false });
  pool.isVisible = false;
  // brilho pintado por poste (alfa por instância): some onde já há luz de verdade
  const poolAlpha = new Float32Array(lights.length * 4).fill(1);
  pool.thinInstanceSetBuffer("color", poolAlpha, 4, false);

  let night = 0;
  kit.lightingHooks.push((day) => {
    night = Math.max(0, 1 - day * 1.8);
    lampMat.emissiveIntensity = 0.05 + night * 6;
    poolMat.alpha = night * 0.8;
    pool.isVisible = night > 0.02;
    kit.cityLights.setNight(night);
  });
  kit.updaters.push((dt) => {
    kit.cityLights.update(dt);
    if (!kit.cityLights.real || night <= 0.02) return;
    let changed = false;
    for (let i = 0; i < lights.length; i++) {
      const a = 1 - kit.cityLights.weight(lights[i]!);
      if (Math.abs(poolAlpha[i * 4 + 3]! - a) > 0.01 || (a === 0) !== (poolAlpha[i * 4 + 3] === 0)) {
        poolAlpha[i * 4 + 3] = a;
        changed = true;
      }
    }
    if (changed) pool.thinInstanceBufferUpdated("color");
  });
}

/**
 * Miudezas da calçada junto aos postes (passe visual, v0.29.0): lixeira no
 * poste, monte de sacos de lixo esperando a coleta e bueiro na sarjeta. São
 * instâncias finas em pedaços: só se desenham perto da câmera.
 */
function buildClutter(kit: OrlaKit, poles: ReadonlyArray<{ x: number; y: number; z: number; ground: number; rotY: number }>): void {
  const { scene, collision } = kit;
  const c = streetClutter(poles, kit.layout.seed + 91);

  // lixeira: cesto num pé curto, pintado (verde-escuro ou laranja gasto)
  const binMat = kit.pbr("lixeira", Color3.White(), 0.55);
  addWet(binMat, { darken: 0.8, vertical: 0.5 });
  addGrime(binMat, "parede", { amount: 0.6 });
  const bin = template("lixeiras", [
    placed(CreateCylinder("pe", { height: 1.0, diameter: 0.07, tessellation: 6 }, scene), 0, 0.5, -0.24),
    placed(CreateCylinder("cesto", { height: 0.52, diameterTop: 0.42, diameterBottom: 0.36, tessellation: 10 }, scene), 0, 0.74, 0),
    placed(CreateCylinder("aro", { height: 0.05, diameter: 0.45, tessellation: 10 }, scene), 0, 1.0, 0),
  ], binMat);
  const binM: number[] = [];
  const binC: number[] = [];
  for (const b of c.bins) {
    OrlaKit.addMatrix(binM, new Vector3(b.x, b.y, b.z), Vector3.One(), b.rotY);
    const col = b.tone < 0.6 ? [0.12, 0.3, 0.2] : [0.78, 0.36, 0.1];
    binC.push(col[0]!, col[1]!, col[2]!, 1);
    collision.addCylinder(new Vector3(b.x, b.y, b.z), 1.05, 0.22);
  }
  if (binM.length) kit.thinCells(bin, "lixeiras", binM, binC, { cell: 160, pad: 2, far: 170 });
  bin.dispose();

  // sacos de lixo: plástico brilhante, preto, azul-escuro ou branco
  const bagMat = kit.pbr("sacos-lixo", Color3.White(), 0.32);
  addWet(bagMat, { darken: 0.9 });
  const bag = CreateSphere("sacos-lixo", { diameter: 1, segments: 5 }, scene);
  bag.material = bagMat;
  const bagM: number[] = [];
  const bagC: number[] = [];
  for (const b of c.bags) {
    const s = b.scale;
    OrlaKit.addMatrix(bagM, new Vector3(b.x, b.y + 0.19 * s, b.z), new Vector3(0.56 * s, 0.44 * s, 0.5 * s), b.rotY, (b.tone - 0.5) * 0.4);
    const col = b.tone < 0.55 ? [0.035, 0.035, 0.04] : b.tone < 0.8 ? [0.05, 0.07, 0.16] : [0.72, 0.72, 0.7];
    bagC.push(col[0]!, col[1]!, col[2]!, 1);
  }
  if (bagM.length) kit.thinCells(bag, "sacos-lixo", bagM, bagC, { cell: 160, pad: 2, far: 130 });
  bag.dispose();

  // bueiro: grelha de ferro na sarjeta
  const grate = new DynamicTexture("bueiro", { width: 64, height: 32 }, scene, true);
  const ctx = grate.getContext();
  ctx.fillStyle = "#3a3a38";
  ctx.fillRect(0, 0, 64, 32);
  ctx.fillStyle = "#080808";
  for (let x = 5; x < 60; x += 6) ctx.fillRect(x, 5, 3, 22);
  grate.update(true);
  const drainMat = kit.pbr("bueiro", new Color3(0.7, 0.68, 0.66), 0.55, grate);
  drainMat.metallic = 0.5;
  addWet(drainMat, { puddles: 1, darken: 0.6 });
  const drain = CreateBox("bueiros", { width: 0.95, height: 0.02, depth: 0.4 }, scene);
  drain.material = drainMat;
  const drainM: number[] = [];
  // a grelha corre ao longo do meio-fio (de lado para o braço do poste)
  for (const d of c.drains) OrlaKit.addMatrix(drainM, new Vector3(d.x, d.y, d.z), Vector3.One(), d.rotY + Math.PI / 2);
  if (drainM.length) kit.thinCells(drain, "bueiros", drainM, null, { cell: 160, pad: 2, far: 110, receive: true });
  drain.dispose();
}

/** Intensidade de cada poste à noite (unidades de luz do Babylon, queda física com a distância). */
export const STREET_LIGHT_INTENSITY = 1100;

function buildBenches(kit: OrlaKit, mats: GroundMaterials): void {
  const { scene, layout, collision } = kit;
  const seat = template("banco-assento", [
    placed(CreateBox("assento", { width: 1.8, height: 0.06, depth: 0.45 }, scene), 0, 0.45, 0),
    placed(CreateBox("encosto", { width: 1.8, height: 0.32, depth: 0.05 }, scene), 0, 0.76, 0.21),
  ], mats.wood);
  const feet = template("banco-pes", [
    placed(CreateBox("pe1", { width: 0.12, height: 0.42, depth: 0.42 }, scene), -0.75, 0.21, 0),
    placed(CreateBox("pe2", { width: 0.12, height: 0.42, depth: 0.42 }, scene), 0.75, 0.21, 0),
  ], mats.concrete);
  const m: number[] = [];
  for (const b of layout.benches) {
    OrlaKit.addMatrix(m, new Vector3(b.x, 0.15, b.z), Vector3.One(), b.rotY);
    collision.addBox(new Vector3(b.x, 0.6, b.z), new Vector3(1.8, 0.9, 0.5), b.rotY);
  }
  for (const mesh of [seat, feet]) kit.register(kit.setThin(mesh, m), { cast: true });
}

/** Guarda-sóis coloridos, cadeiras de praia e postos de salvamento. */
function buildBeach(kit: OrlaKit): void {
  const { scene, layout, collision } = kit;
  const canopyMat = kit.pbr("guarda-sol", Color3.White(), 0.75);
  canopyMat.backFaceCulling = false;
  canopyMat.twoSidedLighting = true;
  const canopy = placed(CreateCylinder("lona", { height: 0.55, diameterTop: 0.08, diameterBottom: 2.6, tessellation: 12, cap: 0 }, scene), 0, 2.15, 0);
  canopy.bakeCurrentTransformIntoVertices();
  canopy.material = canopyMat;
  const stick = placed(CreateCylinder("haste-gs", { height: 2.4, diameter: 0.05, tessellation: 6 }, scene), 0, 1.2, 0);
  stick.bakeCurrentTransformIntoVertices();
  stick.material = kit.pbr("aluminio", new Color3(0.8, 0.8, 0.8), 0.35);
  const chairMat = kit.pbr("cadeira", Color3.White(), 0.6);
  const chair = template("cadeira-praia", [
    placed(CreateBox("assento-c", { width: 0.55, height: 0.04, depth: 0.5 }, scene), 0, 0.28, 0),
    placed(CreateBox("encosto-c", { width: 0.55, height: 0.6, depth: 0.04 }, scene), 0, 0.55, 0.3),
  ], chairMat);

  const mU: number[] = [];
  const cU: number[] = [];
  const mC: number[] = [];
  const cC: number[] = [];
  const chairColors = [Color3.FromHexString("#F2B134"), Color3.FromHexString("#FFFFFF"), Color3.FromHexString("#00B8C8"), Color3.FromHexString("#E8623A")];
  for (const u of layout.umbrellas) {
    const y = sandHeightAt(u.z);
    OrlaKit.addMatrix(mU, new Vector3(u.x, y, u.z), Vector3.One(), u.rotY, u.tilt, 0);
    const c = UMBRELLA_COLORS[u.color % UMBRELLA_COLORS.length]!;
    cU.push(c.r, c.g, c.b, 1);
  }
  // cadeiras (mesma conta usada pelos banhistas que sentam nelas)
  for (const u of layout.umbrellas) {
    for (let i = 0; i < u.chairs; i++) {
      const c = beachChairs([u])[i]!;
      OrlaKit.addMatrix(mC, new Vector3(c.x, sandHeightAt(c.z), c.z), Vector3.One(), c.rotY, CHAIR_PITCH);
      const cc = chairColors[(u.color + i) % chairColors.length]!;
      cC.push(cc.r, cc.g, cc.b, 1);
    }
  }
  kit.register(kit.setThin(canopy, mU, cU), { cast: true });
  kit.register(kit.setThin(stick, mU), { cast: false });
  if (mC.length) kit.register(kit.setThin(chair, mC, cC), { cast: kit.high });

  // postos de salvamento: torre com cabine, cobertura e bandeira
  const white = kit.pbr("posto", new Color3(0.95, 0.95, 0.93), 0.55);
  const red = kit.pbr("posto-teto", Color3.FromHexString("#B8432F"), 0.5);
  const legs = template("posto-pernas", [-1, 1].flatMap((sx) => [-1, 1].map((sz) =>
    placed(CreateBox(`perna${sx}${sz}`, { width: 0.18, height: 3.2, depth: 0.18 }, scene), sx * 1.1, 1.6, sz * 1.1))), white);
  const cabin = template("posto-cabine", [
    placed(CreateBox("cabine", { width: 2.8, height: 2.2, depth: 2.8 }, scene), 0, 4.3, 0),
    placed(CreateBox("varanda-p", { width: 3.6, height: 0.12, depth: 3.6 }, scene), 0, 3.2, 0),
    placed(CreateCylinder("mastro", { height: 3, diameter: 0.07 }, scene), 1.5, 6.4, 1.5),
  ], white);
  const roof = template("posto-teto", [placed(CreateCylinder("teto", { height: 0.9, diameterTop: 0.2, diameterBottom: 4.6, tessellation: 4 }, scene), 0, 5.85, 0)], red);
  roof.rotation.y = Math.PI / 4;
  roof.bakeCurrentTransformIntoVertices();
  const flag = template("bandeira", [placed(CreateBox("pano", { width: 0.9, height: 0.6, depth: 0.02 }, scene), 1.95, 7.55, 1.5)], kit.pbr("bandeira", Color3.FromHexString("#E8623A"), 0.7));
  const mP: number[] = [];
  for (const p of layout.lifeguardPosts) {
    OrlaKit.addMatrix(mP, new Vector3(p.x, sandHeightAt(p.z) - 0.1, p.z), Vector3.One(), p.rotY);
    collision.addBox(new Vector3(p.x, 1.6, p.z), new Vector3(2.6, 3.2, 2.6), p.rotY);
  }
  for (const mesh of [legs, cabin, roof, flag]) kit.register(kit.setThin(mesh, mP), { cast: true });
}

function buildKiosks(kit: OrlaKit, mats: GroundMaterials): KioskAnchor[] {
  const { scene, layout, collision } = kit;
  const body = template("quiosque-corpo", [placed(CreateCylinder("corpo", { height: 2.7, diameter: 3.6, tessellation: 8 }, scene), 0, 1.35, 0)], kit.pbr("quiosque", new Color3(0.96, 0.96, 0.93), 0.5));
  const roofMat = kit.pbr("quiosque-teto", Color3.FromHexString("#008F65"), 0.45);
  const roof = template("quiosque-teto", [placed(CreateCylinder("teto", { height: 1.3, diameterTop: 0.3, diameterBottom: 5.6, tessellation: 8 }, scene), 0, 3.35, 0)], roofMat);
  const counter = template("quiosque-balcao", [placed(CreateBox("balcao", { width: 2.8, height: 1.1, depth: 0.6 }, scene), 0, 0.55, 2.05)], mats.wood);
  const stools: Mesh[] = [];
  for (let i = -1; i <= 1; i++) stools.push(placed(CreateCylinder(`banqueta${i}`, { height: 0.75, diameter: 0.38, tessellation: 10 }, scene), i * 0.85, 0.375, 2.75));
  const seats = template("quiosque-banquetas", stools, kit.pbr("banqueta", Color3.FromHexString("#00B8C8"), 0.5));
  const coconuts = template("quiosque-cocos", Array.from({ length: 6 }, (_, i) => placed(CreateSphere(`coco${i}`, { diameter: 0.24, segments: 6 }, scene), -0.9 + i * 0.32, 1.22, 2.0)), kit.pbr("coco-verde", new Color3(0.32, 0.5, 0.16), 0.5));

  const anchors: KioskAnchor[] = [];
  const m: number[] = [];
  for (const k of layout.kiosks) {
    const y = sandHeightAt(k.z);
    OrlaKit.addMatrix(m, new Vector3(k.x, y, k.z), Vector3.One());
    collision.addCylinder(new Vector3(k.x, y, k.z), 2.7, 1.85);
    collision.addBox(new Vector3(k.x, y + 0.55, k.z + 2.05), new Vector3(2.8, 1.1, 0.6));
    anchors.push({ id: k.id, name: k.name, position: new Vector3(k.x, y + 1, k.z + 2.6) });
  }
  for (const mesh of [body, roof, counter, seats, coconuts]) kit.register(kit.setThin(mesh, m), { cast: true });
  return anchors;
}
