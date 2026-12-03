import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreatePlane } from "@babylonjs/core/Meshes/Builders/planeBuilder";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3, Vector4 } from "@babylonjs/core/Maths/math.vector";
import { createRng } from "../../core/math";
import { BUILDING_STYLES, type BuildingSpec, type BuildingStyle, SHOP_SIGN_COUNT } from "./layout";
import { OrlaKit } from "./kit";
import * as T from "./textures";
import { addWet } from "../../render/weatherMaterials";
import { LIGHT_COLORS } from "./cityLights";
import type { PlaceSpec } from "../places/places";
import { frontSpec, groundPieces } from "../places/structure";

/** Intensidade da luz que cada vitrine joga na calçada à noite. */
export const SHOP_LIGHT_INTENSITY = 360;

const BUILDING_COLORS = [
  new Color3(0.95, 0.94, 0.91), // branco gelo
  new Color3(0.94, 0.87, 0.73), // creme
  new Color3(0.96, 0.88, 0.62), // amarelo claro
  new Color3(0.93, 0.74, 0.64), // salmão
  new Color3(0.74, 0.84, 0.89), // azul claro
  new Color3(0.76, 0.87, 0.78), // verde-água
  new Color3(0.8, 0.8, 0.78), // cinza claro
  new Color3(0.94, 0.8, 0.82), // rosa
];
const AWNING_COLORS = ["#008F65", "#B8432F", "#00B8C8", "#F2B134", "#1F3A6B", "#E8D5AE"].map((h) => Color3.FromHexString(h));

/** Índices das faces de CreateBox: +Z, -Z, +X, -X, topo, base. */
const FACE = { pz: 0, nz: 1, px: 2, nx: 3, top: 4, bottom: 5 } as const;
/** Região de parede lisa no módulo (peitoril do primeiro vão do andar térreo do módulo). */
const PLAIN = new Vector4(0.04, 0.015, 0.21, 0.1);
const BAY = 3.6;

/** Prédios da orla: fachadas com relevo, térreo comercial ou pilotis, recuos, varandas, toldos e letreiros. */
export function buildBuildings(kit: OrlaKit, places: readonly PlaceSpec[] = []): void {
  const { scene, layout, collision, textures } = kit;
  const placeOf = new Map(places.map((p) => [p.buildingId, p]));
  const texSize = kit.high ? 1024 : 512;

  // ---- materiais de fachada: 5 estilos × 8 cores, texturas compartilhadas por estilo ----
  const styleTex = new Map<BuildingStyle, T.FacadeTextures>();
  BUILDING_STYLES.forEach((st, i) => styleTex.set(st, T.facadeTextures(scene, st, texSize, 300 + i)));
  const detail = kit.high ? new Texture(textures.url("reboco_detalhe.webp"), scene, { gammaSpace: false }) : null;
  if (detail) {
    detail.uScale = 7;
    detail.vScale = 3;
  }
  const facadeMats = new Map<string, PBRMaterial>();
  const allEmissive: PBRMaterial[] = [];
  const facadeMat = (style: BuildingStyle, color: number): PBRMaterial => {
    const key = `${style}-${color}`;
    let m = facadeMats.get(key);
    if (m) return m;
    const tex = styleTex.get(style)!;
    m = new PBRMaterial(`fachada-${key}`, scene);
    m.albedoTexture = tex.albedo;
    m.albedoColor = BUILDING_COLORS[color]!;
    m.metallicTexture = tex.metalRough;
    m.useRoughnessFromMetallicTextureGreen = true;
    m.useMetallnessFromMetallicTextureBlue = true;
    m.useRoughnessFromMetallicTextureAlpha = false;
    m.metallic = 1;
    m.roughness = 1;
    m.bumpTexture = tex.normal;
    tex.normal.level = 0.9;
    m.invertNormalMapX = true;
    m.emissiveTexture = tex.emissive;
    m.emissiveColor = Color3.White();
    m.emissiveIntensity = 0;
    m.environmentIntensity = 0.9;
    if (detail) {
      m.detailMap.texture = detail;
      m.detailMap.isEnabled = true;
      m.detailMap.diffuseBlendLevel = 0.35;
      m.detailMap.roughnessBlendLevel = 0.3;
      m.detailMap.bumpLevel = 0.8;
    }
    // chuva: paredes escurecem um pouco (a água escorre)
    addWet(m, { darken: 0.78, vertical: 0.6 });
    facadeMats.set(key, m);
    allEmissive.push(m);
    return m;
  };

  const store = T.storefrontTextures(scene, texSize);
  const matStore = kit.pbr("lojas", Color3.White(), 0.25, store.albedo);
  matStore.emissiveTexture = store.emissive;
  matStore.emissiveColor = Color3.White();
  matStore.emissiveIntensity = 0;
  matStore.metallic = 0.2;
  allEmissive.push(matStore);
  const matLobby = kit.pbr("portaria", new Color3(0.32, 0.38, 0.4), 0.15);
  matLobby.metallic = 0.4;
  const matSlab = kit.pbr("lajes", new Color3(0.93, 0.92, 0.89), 0.75);
  const matRoof = textures.surface("concreto", { tile: 3, env: 0.4, tint: new Color3(0.8, 0.79, 0.76) });
  const matColumn = kit.pbr("colunas", new Color3(0.9, 0.89, 0.86), 0.6);
  addWet(matRoof, { puddles: 0.8, darken: 0.6 });
  addWet(matSlab, { darken: 0.7 });

  const byMaterial = new Map<PBRMaterial, Mesh[]>();
  const push = (mat: PBRMaterial, mesh: Mesh) => byMaterial.set(mat, [...(byMaterial.get(mat) ?? []), mesh]);

  const balcony: number[] = [];
  const roofObj: number[] = [];
  const columns: number[] = [];
  const awnings: number[] = [];
  const awningColors: number[] = [];
  const signs: Mesh[] = [];
  const rng = createRng(layout.seed + 3);

  const box = (name: string, w: number, h: number, d: number, cx: number, cy: number, cz: number, faceUV?: Vector4[]) => {
    const m = CreateBox(name, { width: w, height: h, depth: d, faceUV }, scene);
    m.position.set(cx, cy, cz);
    return m;
  };

  /** UV das fachadas: módulo de 4 vãos × 2 andares; empenas lisas nas divisas. */
  const bodyUV = (w: number, d: number, floors: number, corner: { left: boolean; right: boolean }, all = false) => {
    const uv = Array.from({ length: 6 }, () => PLAIN.clone());
    const nb = Math.max(2, Math.round(w / BAY)) / 4;
    const nbSide = Math.max(2, Math.round(d / BAY)) / 4;
    uv[FACE.pz] = new Vector4(0, 0, nb, floors / 2);
    uv[FACE.nz] = new Vector4(0, 0, nb, floors / 2);
    if (corner.right || all) uv[FACE.px] = new Vector4(0, 0, nbSide, floors / 2);
    if (corner.left || all) uv[FACE.nx] = new Vector4(0, 0, nbSide, floors / 2);
    return uv;
  };

  for (const b of layout.buildings) buildOne(b);

  function buildOne(b: BuildingSpec): void {
    const { rect } = b;
    const w = rect.x1 - rect.x0;
    const d = rect.z1 - rect.z0;
    const cx = (rect.x0 + rect.x1) / 2;
    const cz = (rect.z0 + rect.z1) / 2;
    const gH = b.groundFloorHeight;
    const block = layout.blocks.find((bl) => rect.x0 >= bl.x0 - 0.01 && rect.x1 <= bl.x1 + 0.01);
    const corner = { left: !!block && Math.abs(rect.x0 - block.x0) < 0.01, right: !!block && Math.abs(rect.x1 - block.x1) < 0.01 };
    const front = b.facing; // -1 = mar
    const facadeZ = front === -1 ? rect.z0 : rect.z1;
    const mainFloors = b.floors - b.setbackFloors;
    const mainH = mainFloors * b.floorHeight;
    const mat = facadeMat(b.style, b.colorIndex);

    // ---- térreo ----
    if (b.pilotis) {
      // colunas na frente e portaria de vidro recuada
      const inset = 3.2;
      const lobby = box(`${b.id}-portaria`, w - 1, gH, d - inset, cx, gH / 2, cz - front * inset / 2);
      push(matLobby, lobby);
      const n = Math.max(2, Math.round(w / 4.5));
      for (let i = 0; i <= n; i++) {
        const x = rect.x0 + 0.5 + (i / n) * (w - 1);
        OrlaKit.addMatrix(columns, new Vector3(x, gH / 2, facadeZ - front * 0.6), new Vector3(0.55, gH, 0.55));
      }
      // laje sobre os pilotis
      push(matSlab, box(`${b.id}-laje`, w, 0.35, d, cx, gH - 0.175, cz));
    } else {
      const gUV = (pw: number, pd: number, left: boolean, right: boolean) => {
        const uv = Array.from({ length: 6 }, () => new Vector4(0.05, 0.85, 0.2, 0.95));
        const bays = Math.max(1, Math.round(pw / 4)) / 4;
        uv[FACE.pz] = new Vector4(0, 0, bays, 1);
        uv[FACE.nz] = new Vector4(0, 0, bays, 1);
        if (right) uv[FACE.px] = new Vector4(0, 0, Math.max(1, Math.round(pd / 4)) / 4, 1);
        if (left) uv[FACE.nx] = new Vector4(0, 0, Math.max(1, Math.round(pd / 4)) / 4, 1);
        return uv;
      };
      const place = placeOf.get(b.id);
      if (place) {
        // o térreo vira: a loja (montada em places/) + os trechos fechados em volta
        for (const g of groundPieces(place, gH + mainH)) {
          const pw = g.x1 - g.x0;
          const pd = g.z1 - g.z0;
          const center = new Vector3((g.x0 + g.x1) / 2, (g.y0 + g.y1) / 2, (g.z0 + g.z1) / 2);
          if (g.visible) {
            const left = corner.left && Math.abs(g.x0 - rect.x0) < 0.01;
            const right = corner.right && Math.abs(g.x1 - rect.x1) < 0.01;
            push(matStore, box(`${b.id}-terreo`, pw, g.y1 - g.y0, pd, center.x, center.y, center.z, gUV(pw, pd, left, right)));
          }
          collision.addBox(center, new Vector3(pw, g.y1 - g.y0, pd));
        }
      } else {
        push(matStore, box(`${b.id}-terreo`, w, gH, d, cx, gH / 2, cz, gUV(w, d, corner.left, corner.right)));
      }
      // toldo inclinado sobre a calçada (na loja: da cor dela e só onde cabe)
      const awningOk = !place || (!place.vehicle && place.kind !== "banco" && place.kind !== "tiro");
      const aw = place ? Math.min(place.width - 0.8, 9) : Math.min(w - 2, rng.range(6, 11));
      const ax = place ? (place.x0 + place.x1) / 2 : cx + rng.range(-(w - aw) / 2 + 0.5, (w - aw) / 2 - 0.5);
      if (place) {
        // mantém a sequência do sorteio igual para os outros prédios
        rng.next();
        rng.next();
      }
      if (awningOk) {
        // na loja o toldo fica logo abaixo da faixa do letreiro (não esconde o nome)
        const ay = place ? frontSpec(place).topGlass - 0.27 : gH - 0.95;
        OrlaKit.addMatrix(awnings, new Vector3(ax, ay, facadeZ + front * 0.75), new Vector3(aw, 0.06, 1.6), 0, front * -0.32);
        const c = place ? new Color3(...place.accent) : AWNING_COLORS[b.awningColor % AWNING_COLORS.length]!;
        awningColors.push(c.r, c.g, c.b, 1);
      }
      // letreiro acima do toldo (atlas 4 × 4); a loja de verdade tem o próprio letreiro
      if (b.shopSign >= 0 && !place) signs.push(signPlane(b.shopSign % SHOP_SIGN_COUNT, ax, gH - 0.35, facadeZ + front * 0.04, Math.min(aw, 5), front));
      // à noite a vitrine joga luz na calçada (sob o toldo, apontada para fora)
      kit.cityLights.add({
        position: new Vector3(ax, gH - 1.2, facadeZ + front * 0.9),
        direction: new Vector3(0, -0.85, front * 0.55),
        color: (b.colorIndex + b.awningColor) % 3 === 0 ? LIGHT_COLORS.shopCool : LIGHT_COLORS.shopWarm,
        intensity: SHOP_LIGHT_INTENSITY,
        range: 12,
        angle: 2.4,
        inner: 1.2,
      });
    }

    // ---- corpo ----
    const body = box(`${b.id}-corpo`, w, mainH, d, cx, gH + mainH / 2, cz, bodyUV(w, d, mainFloors, corner));
    push(mat, body);
    let topY = gH + mainH;
    let roofRect = { x0: rect.x0, x1: rect.x1, z0: rect.z0, z1: rect.z1 };

    // cobertura escalonada (andares recuados com terraço na frente)
    if (b.setbackFloors > 0) {
      const sb = 3.5;
      const uw = w - 2;
      const ud = d - sb;
      const uH = b.setbackFloors * b.floorHeight;
      const ucz = cz - front * sb / 2;
      push(mat, box(`${b.id}-recuo`, uw, uH, ud, cx, topY + uH / 2, ucz, bodyUV(uw, ud, b.setbackFloors, corner, true)));
      // guarda-corpo do terraço
      OrlaKit.addMatrix(roofObj, new Vector3(cx, topY + 0.55, facadeZ - front * 0.12), new Vector3(w, 1.1, 0.24));
      roofRect = { x0: cx - uw / 2, x1: cx + uw / 2, z0: ucz - ud / 2, z1: ucz + ud / 2 };
      topY += uH;
    }

    if (!placeOf.has(b.id)) collision.addBox(new Vector3(cx, (gH + mainH) / 2, cz), new Vector3(w, gH + mainH, d));

    // ---- varandas na fachada principal ----
    if (b.balconies) {
      const bw = w - 0.8;
      const solid = b.style === "deco" || b.style === "classic";
      for (let f = 0; f < mainFloors; f++) {
        const y = gH + f * b.floorHeight;
        OrlaKit.addMatrix(balcony, new Vector3(cx, y + 0.08, facadeZ + front * 0.7), new Vector3(bw, 0.16, 1.4));
        OrlaKit.addMatrix(balcony, new Vector3(cx, y + 0.16 + (solid ? 0.5 : 0.08), facadeZ + front * 1.34), new Vector3(bw, solid ? 1.0 : 0.16, 0.1));
        if (!solid) OrlaKit.addMatrix(balcony, new Vector3(cx, y + 1.1, facadeZ + front * 1.34), new Vector3(bw, 0.06, 0.08));
      }
    }

    // ---- cobertura: platibanda, casa de máquinas e caixa d'água ----
    const rw = roofRect.x1 - roofRect.x0;
    const rd = roofRect.z1 - roofRect.z0;
    const rcx = (roofRect.x0 + roofRect.x1) / 2;
    const rcz = (roofRect.z0 + roofRect.z1) / 2;
    OrlaKit.addMatrix(roofObj, new Vector3(rcx, topY + 0.45, roofRect.z0 + 0.12), new Vector3(rw, 0.9, 0.24));
    OrlaKit.addMatrix(roofObj, new Vector3(rcx, topY + 0.45, roofRect.z1 - 0.12), new Vector3(rw, 0.9, 0.24));
    OrlaKit.addMatrix(roofObj, new Vector3(roofRect.x0 + 0.12, topY + 0.45, rcz), new Vector3(0.24, 0.9, rd));
    OrlaKit.addMatrix(roofObj, new Vector3(roofRect.x1 - 0.12, topY + 0.45, rcz), new Vector3(0.24, 0.9, rd));
    const mx = rcx + rng.range(-rw / 5, rw / 5);
    const mz = rcz + rng.range(-rd / 6, rd / 6);
    OrlaKit.addMatrix(roofObj, new Vector3(mx, topY + 1.4, mz), new Vector3(rng.range(3.5, 5.5), 2.8, rng.range(3.5, 5)));
    OrlaKit.addMatrix(roofObj, new Vector3(mx + rng.range(-1, 1), topY + 3.6, mz), new Vector3(2.6, 1.6, 2.6));
  }

  // ---- mescla por material ----
  for (const [mat, meshes] of byMaterial) {
    const merged = Mesh.MergeMeshes(meshes, true, true);
    if (!merged) continue;
    merged.name = `predios-${mat.name}`;
    merged.material = mat;
    kit.register(merged, { cast: true });
  }

  const unit = (name: string, mat: PBRMaterial) => {
    const m = CreateBox(name, { size: 1 }, scene);
    m.material = mat;
    return m;
  };
  kit.register(kit.setThin(unit("varandas", matSlab), balcony), { cast: true });
  kit.register(kit.setThin(unit("coberturas", matRoof), roofObj), { cast: true });
  const col = CreateCylinder("pilotis", { height: 1, diameter: 1, tessellation: 12 }, scene);
  col.material = matColumn;
  if (columns.length) kit.register(kit.setThin(col, columns), { cast: true });
  else col.dispose();
  const awn = unit("toldos", kit.pbr("toldo", Color3.White(), 0.8));
  kit.register(kit.setThin(awn, awnings, awningColors), { cast: true });

  // ---- letreiros (uma malha, atlas de nomes fictícios, acendem à noite) ----
  if (signs.length) {
    const atlas = T.signAtlasTexture(scene);
    const matSign = kit.pbr("letreiros", Color3.White(), 0.5, atlas);
    matSign.emissiveTexture = atlas;
    matSign.emissiveColor = Color3.White();
    matSign.emissiveIntensity = 0;
    allEmissive.push(matSign);
    const merged = Mesh.MergeMeshes(signs, true, true)!;
    merged.name = "letreiros";
    merged.material = matSign;
    kit.register(merged);
  }

  // janelas, vitrines e letreiros acendem ao anoitecer
  kit.lightingHooks.push((day) => {
    const night = Math.max(0, 1 - day * 1.6);
    for (const m of allEmissive) m.emissiveIntensity = night * (m === matStore ? 1.4 : 1.8);
  });

  function signPlane(index: number, x: number, y: number, z: number, width: number, front: -1 | 1): Mesh {
    const p = CreatePlane("letreiro", { width, height: width / 4.2, sideOrientation: Mesh.FRONTSIDE }, scene);
    const col = index % 4;
    const row = Math.floor(index / 4);
    const u0 = col / 4 + 0.004;
    const u1 = (col + 1) / 4 - 0.004;
    const v1 = 1 - row / 4 - 0.008;
    const v0 = 1 - (row + 1) / 4 + 0.008;
    // plano padrão: vértices (-,-), (+,-), (+,+), (-,+)
    p.setVerticesData(VertexBuffer.UVKind, [u0, v0, u1, v0, u1, v1, u0, v1]);
    p.position.set(x, y, z);
    // CreatePlane olha para -Z; os prédios dos fundos olham para +Z
    if (front === 1) p.rotation.y = Math.PI;
    return p;
  }
}
