import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import type { Material } from "@babylonjs/core/Materials/material";
import type { BaseTexture } from "@babylonjs/core/Materials/Textures/baseTexture";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { CreatePlane } from "@babylonjs/core/Meshes/Builders/planeBuilder";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { PhysicsBody } from "@babylonjs/core/Physics/v2/physicsBody";
import { PhysicsShapeBox } from "@babylonjs/core/Physics/v2/physicsShape";
import { PhysicsMotionType } from "@babylonjs/core/Physics/v2/IPhysicsEnginePlugin";
import type { OrlaKit } from "../orla/kit";
import { createBaker } from "./light";
import { type FurnitureGeos, PlaceGeo, type ShellGeos, buildDoorLeaf, buildFurniture, buildRollUp, buildShell } from "./interiorGeo";
import { FLOOR_Y, type FloorKind, type PlaceSpec, doorWorld, insideRoom, toWorld } from "./places";
import { FLOOR_TILE, floorTexture, paintTexture, productAtlas, rollUpTexture, signAtlas, woodTexture } from "./placeTextures";
import { FRONT_DEPTH, localBox, placeColliders } from "./structure";
import { brl } from "../../city/commerceRules";

/** Estabelecimentos já montados na cidade. */
export interface PlacesWorld {
  readonly places: readonly PlaceSpec[];
  /** Atualiza portas, móveis por proximidade e o "dentro/fora" do jogador. */
  update(dt: number, player: { x: number; y: number; z: number }, car: { x: number; z: number } | null): void;
  /** Pessoas extras que abrem as portas (clientes, polícia...). */
  extraDoorOpeners: Array<() => ReadonlyArray<{ x: number; z: number }>>;
  /** 0 = fora, 1 = dentro de um estabelecimento (suavizado: o olho se adapta). */
  readonly indoor: number;
  /** Estabelecimento onde o jogador está agora. */
  readonly current: PlaceSpec | null;
  /** Quantos interiores estão com móveis montados agora. */
  readonly furnished: number;
  /** Abertura atual da porta (0 a 1). */
  doorOpen(id: string): number;
  /**
   * Imóvel trancado (v0.20.0): a porta não abre, uma parede invisível fecha o vão
   * e a placa "VENDE-SE" fica na fachada. Comprado, destranca.
   */
  setLocked(id: string, locked: boolean): void;
  isLocked(id: string): boolean;
}

const FLOOR_KINDS: FloorKind[] = ["ladrilho", "ceramica", "porcelanato", "madeira", "cimento"];

interface DoorState {
  p: PlaceSpec;
  open: number;
  /** Folhas de correr (malhas e para onde andam no mundo) ou o portão de enrolar. */
  leaves: Array<{ meshes: Mesh[]; dir: number }>;
  rollUp: Mesh | null;
}

interface FurnState {
  p: PlaceSpec;
  meshes: Mesh[] | null;
  enabled: boolean;
}

export function buildPlaces(kit: OrlaKit, places: PlaceSpec[]): PlacesWorld {
  const { scene, collision } = kit;
  const high = kit.high;
  const texSize = high ? 512 : 256;

  // ---- materiais sem luz em tempo real (a luz está assada nos vértices) ----
  const unlit = (name: string, tex: BaseTexture | null, tile = 1): StandardMaterial => {
    const m = new StandardMaterial(name, scene);
    // sem luz, o Babylon mostra só a parte emissiva: emissiva branca × textura × cor do vértice
    m.disableLighting = true;
    m.emissiveColor = Color3.White();
    m.specularColor = Color3.Black();
    if (tex) {
      m.diffuseTexture = tex;
      const t = tex as unknown as { uScale: number; vScale: number };
      t.uScale = 1 / tile;
      t.vScale = 1 / tile;
    }
    return m;
  };
  const matPaint = unlit("interior-pintura", paintTexture(scene, texSize), 1.5);
  const matFloors = Object.fromEntries(FLOOR_KINDS.map((k) => [k, unlit(`interior-piso-${k}`, floorTexture(scene, k, high ? 512 : 256), FLOOR_TILE[k])])) as Record<FloorKind, StandardMaterial>;
  let matWood: StandardMaterial | null = null;
  let matAtlas: StandardMaterial | null = null;

  const matGlass = new PBRMaterial("vidro-lojas", scene);
  matGlass.albedoColor = new Color3(0.55, 0.66, 0.68);
  matGlass.alpha = 0.2;
  matGlass.metallic = 0;
  matGlass.roughness = 0.06;
  matGlass.backFaceCulling = false;
  matGlass.environmentIntensity = 1.1;
  matGlass.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;

  const matFront = kit.pbr("vitrines-fachada", Color3.White(), 0.45);
  matFront.metallic = 0.25;

  const sign = signAtlas(scene, places, high);
  const matSign = kit.pbr("letreiros-lojas", Color3.White(), 0.4, sign.tex);
  matSign.emissiveTexture = sign.tex;
  matSign.emissiveColor = Color3.White();
  matSign.emissiveIntensity = 0;
  kit.lightingHooks.push((day) => {
    matSign.emissiveIntensity = Math.max(0.12, 1 - day * 1.6) * 1.6;
  });

  // ---- casca de todas as salas (poucas malhas mescladas) ----
  const shell: ShellGeos = {
    walls: new PlaceGeo(),
    floors: Object.fromEntries(FLOOR_KINDS.map((k) => [k, new PlaceGeo()])) as Record<FloorKind, PlaceGeo>,
    front: new PlaceGeo(),
    glass: new PlaceGeo(),
    signs: new PlaceGeo(),
  };
  places.forEach((p, i) => {
    buildShell(p, shell, createBaker(p), { index: i, rows: sign.rows });
    for (const c of placeColliders(p)) collision.addBox(new Vector3(...c.center), new Vector3(...c.size), c.yaw);
    // luz de verdade no meio da sala: ilumina quem está dentro (de dia e de noite)
    const [lx, lz] = toWorld(p, (p.room.u0 + p.room.u1) / 2, (p.room.v0 + p.room.v1) / 2);
    kit.cityLights.add({
      position: new Vector3(lx, p.room.h - 0.2, lz),
      direction: new Vector3(0, -1, 0),
      color: new Color3(...p.lamp.color),
      intensity: 260,
      range: 9,
      angle: 2.6,
      inner: 1.6,
      always: true,
    });
  });
  const add = (geo: PlaceGeo, name: string, mat: Material, opts: { receive?: boolean; colors?: boolean } = {}) => {
    const m = geo.toMesh(name, scene, opts.colors ?? true);
    if (!m) return null;
    m.material = mat;
    kit.register(m, { receive: opts.receive ?? false });
    return m;
  };
  add(shell.walls, "interiores-paredes", matPaint);
  for (const k of FLOOR_KINDS) add(shell.floors[k], `interiores-piso-${k}`, matFloors[k]);
  add(shell.front, "vitrines-fachada", matFront, { receive: true });
  add(shell.glass, "vitrines-vidro", matGlass, { colors: false });
  add(shell.signs, "letreiros-lojas", matSign, { colors: false });

  // ---- portas automáticas e portões de enrolar ----
  let matRoll: PBRMaterial | null = null;
  const doors: DoorState[] = places.map((p) => {
    const s: DoorState = { p, open: 0, leaves: [], rollUp: null };
    if (p.vehicle) {
      if (!matRoll) {
        const t = rollUpTexture(scene);
        t.uScale = 1 / 1.6;
        t.vScale = 1 / 1.6;
        matRoll = kit.pbr("porta-enrolar", Color3.White(), 0.5, t);
        matRoll.metallic = 0.5;
      }
      const g = new PlaceGeo();
      buildRollUp(p, g);
      const m = g.toMesh(`portao-${p.id}`, scene, false)!;
      m.material = matRoll;
      const [x, z] = toWorld(p, p.door.u, 0.05);
      m.setPivotPoint(new Vector3(x, p.door.h, z));
      m.receiveShadows = true;
      m.isPickable = false;
      s.rollUp = m;
    } else {
      // +u no mundo: +x (fachada para o mar) ou −x (fachada para o morro)
      const ux = p.facing === -1 ? 1 : -1;
      for (const side of [-1, 1] as const) {
        const frame = new PlaceGeo();
        const glass = new PlaceGeo();
        buildDoorLeaf(p, frame, glass, side);
        const fm = frame.toMesh(`porta-${p.id}-${side}`, scene, true)!;
        fm.material = matFront;
        const gm = glass.toMesh(`porta-vidro-${p.id}-${side}`, scene, false)!;
        gm.material = matGlass;
        for (const m of [fm, gm]) m.isPickable = false;
        s.leaves.push({ meshes: [fm, gm], dir: side * ux });
      }
    }
    return s;
  });

  // ---- móveis: montados quando o jogador chega perto ----
  const furn: FurnState[] = places.map((p) => ({ p, meshes: null, enabled: false }));
  const radius = kit.profile.level === "low" ? 32 : kit.profile.level === "medium" ? 42 : 60;
  const buildFurn = (s: FurnState) => {
    if (!matWood) matWood = unlit("interior-madeira", woodTexture(scene, high ? 256 : 128), 1);
    if (!matAtlas) matAtlas = unlit("interior-produtos", productAtlas(scene, high ? 256 : 128));
    const g: FurnitureGeos = { paint: new PlaceGeo(), wood: new PlaceGeo(), atlas: new PlaceGeo(), glass: new PlaceGeo() };
    buildFurniture(s.p, g, createBaker(s.p));
    const meshes: Mesh[] = [];
    const put = (geo: PlaceGeo, suffix: string, mat: Material, colors = true) => {
      const m = geo.toMesh(`moveis-${s.p.id}-${suffix}`, scene, colors);
      if (!m) return;
      m.material = mat;
      m.isPickable = false;
      m.freezeWorldMatrix();
      meshes.push(m);
    };
    put(g.paint, "pintura", matPaint);
    put(g.wood, "madeira", matWood);
    put(g.atlas, "produtos", matAtlas);
    put(g.glass, "vidro", matGlass, false);
    s.meshes = meshes;
    s.enabled = true;
  };

  // ---- imóveis à venda: tranca (física) e placa VENDE-SE ----
  const locked = new Set(places.filter((p) => p.kind === "imovel").map((p) => p.id));
  const lockBodies = new Map<string, PhysicsBody>();
  const plaques = new Map<string, Mesh>();
  for (const p of places) {
    if (!p.home) continue;
    const tex = new DynamicTexture(`placa-venda-${p.id}`, { width: 256, height: 160 }, scene, true);
    const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
    ctx.fillStyle = "#c8261e";
    ctx.fillRect(0, 0, 256, 160);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(8, 8, 240, 144);
    ctx.fillStyle = "#c8261e";
    ctx.fillRect(14, 14, 228, 70);
    ctx.textAlign = "center";
    // o texto encolhe até caber (a largura da fonte muda de aparelho para aparelho)
    const fit = (text: string, weight: number, size: number, max: number) => {
      let s = size;
      ctx.font = `${weight} ${s}px sans-serif`;
      while (s > 16 && ctx.measureText(text).width > max) ctx.font = `${weight} ${(s -= 2)}px sans-serif`;
    };
    ctx.fillStyle = "#ffffff";
    fit("VENDE-SE", 900, 54, 212);
    ctx.fillText("VENDE-SE", 128, 68);
    ctx.fillStyle = "#1b1b1b";
    fit(brl(p.home.price), 800, 44, 220);
    ctx.fillText(brl(p.home.price), 128, 134);
    tex.update();
    const mat = new StandardMaterial(`placa-venda-${p.id}`, scene);
    mat.disableLighting = true;
    mat.emissiveTexture = tex;
    mat.diffuseColor = Color3.Black();
    mat.specularColor = Color3.Black();
    const m = CreatePlane(`placa-venda-${p.id}`, { width: 0.8, height: 0.5 }, scene);
    m.material = mat;
    // na vitrine, ao lado da porta, virada para a calçada
    const du = p.door.u + (p.door.u > (p.room.u0 + p.room.u1) / 2 ? -1 : 1) * (p.door.w / 2 + 0.75);
    const [x, z] = toWorld(p, du, -0.03);
    m.position.set(x, FLOOR_Y + 1.5, z);
    m.rotation.y = p.facing === -1 ? 0 : Math.PI;
    m.isPickable = false;
    plaques.set(p.id, m);
  }
  const syncLocks = () => {
    if (!scene.isPhysicsEnabled()) return;
    for (const p of places) {
      if (!p.home) continue;
      const want = locked.has(p.id);
      const body = lockBodies.get(p.id);
      if (want && !body) {
        // parede invisível no vão da porta (do piso até a verga)
        const b = localBox(p, p.door.u - p.door.w / 2 - 0.05, p.door.u + p.door.w / 2 + 0.05, FLOOR_Y, p.door.h, -0.06, FRONT_DEPTH + 0.06);
        const node = new TransformNode(`tranca-${p.id}`, scene);
        node.position.set(...b.center);
        const nb = new PhysicsBody(node, PhysicsMotionType.STATIC, false, scene);
        nb.shape = new PhysicsShapeBox(Vector3.Zero(), Quaternion.Identity(), new Vector3(...b.size), scene);
        lockBodies.set(p.id, nb);
      } else if (!want && body) {
        const node = body.transformNode;
        body.shape?.dispose();
        body.dispose();
        node.dispose();
        lockBodies.delete(p.id);
      }
    }
  };

  let timer = 0;
  let indoor = 0;
  let current: PlaceSpec | null = null;
  let furnished = 0;
  const extraDoorOpeners: PlacesWorld["extraDoorOpeners"] = [];

  return {
    places,
    extraDoorOpeners,
    get indoor() {
      return indoor;
    },
    get current() {
      return current;
    },
    get furnished() {
      return furnished;
    },
    doorOpen(id: string) {
      return doors.find((d) => d.p.id === id)?.open ?? 0;
    },
    setLocked(id: string, on: boolean) {
      if (on) locked.add(id);
      else locked.delete(id);
      plaques.get(id)?.setEnabled(on);
      syncLocks();
    },
    isLocked(id: string) {
      return locked.has(id);
    },
    update(dt, player, car) {
      // dentro/fora (o olho se adapta aos poucos)
      current = null;
      for (const p of places) {
        if (player.y < p.room.h && player.y > -1 && insideRoom(p, player.x, player.z, -0.05)) {
          current = p;
          break;
        }
      }
      indoor += ((current ? 1 : 0) - indoor) * Math.min(1, dt * 2.2);

      // portas: abrem quando alguém chega perto (o carro do jogador, nas garagens)
      const extra = extraDoorOpeners.flatMap((f) => f());
      if (lockBodies.size < locked.size) syncLocks(); // a física termina de carregar depois da cidade
      for (const d of doors) {
        const c = doorWorld(d.p, 0);
        const near = (x: number, z: number, r: number) => (x - c.x) ** 2 + (z - c.z) ** 2 < r * r;
        let want = near(player.x, player.z, d.p.vehicle ? 3.2 : 2.6) && Math.abs(player.y - FLOOR_Y) < 2.5;
        if (!want && car && d.p.vehicle) want = near(car.x, car.z, 9);
        if (!want) for (const e of extra) if (near(e.x, e.z, 2.2)) want = true;
        if (locked.has(d.p.id)) want = false;
        const target = want ? 1 : 0;
        if (d.open === target) continue;
        const speed = d.p.vehicle ? (want ? 0.9 : 0.6) : want ? 2.6 : 1.4;
        d.open = target > d.open ? Math.min(1, d.open + dt * speed) : Math.max(0, d.open - dt * speed);
        const e = d.open * d.open * (3 - 2 * d.open);
        if (d.rollUp) d.rollUp.scaling.y = 1 - e * 0.94;
        for (const leaf of d.leaves) for (const m of leaf.meshes) m.position.x = leaf.dir * e * (d.p.door.w / 2 - 0.04);
      }

      // móveis por proximidade (no máximo um interior novo por quadro)
      timer -= dt;
      if (timer > 0) return;
      timer = 0.3;
      let built = false;
      furnished = 0;
      for (const s of furn) {
        const [x, z] = toWorld(s.p, (s.p.room.u0 + s.p.room.u1) / 2, s.p.room.v1 / 2);
        const dist = Math.hypot(x - player.x, z - player.z);
        if (!s.meshes) {
          if (dist < radius && !built) {
            buildFurn(s);
            built = true;
          }
        } else {
          const on = dist < radius + 12;
          if (on !== s.enabled) {
            s.enabled = on;
            for (const m of s.meshes) m.setEnabled(on);
          }
        }
        if (s.meshes && s.enabled) furnished++;
      }
      if (built) timer = 0;
    },
  };
}
