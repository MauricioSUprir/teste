import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreatePlane } from "@babylonjs/core/Meshes/Builders/planeBuilder";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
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
import { addGrime } from "../../render/grimeMaterials";
import { LIGHT_COLORS } from "./cityLights";
import type { PlaceSpec } from "../places/places";
import { frontSpec, groundPieces } from "../places/structure";
import { gradilTexture } from "../regiao/texturas";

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

/**
 * Prédios da orla: fachadas com relevo, térreo comercial ou pilotis, recuos,
 * varandas, toldos e letreiros. `specs` são os prédios comuns que ficaram
 * depois da variedade da cidade (variedade.ts); alguns têm jardim na frente.
 */
export function buildBuildings(kit: OrlaKit, places: readonly PlaceSpec[] = [], specs: readonly BuildingSpec[] = kit.layout.buildings): void {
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
    addGrime(m, "parede");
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
  addGrime(matRoof, "telhado", { amount: 0.8 });
  addWet(matSlab, { darken: 0.7 });
  addGrime(matSlab, "piso", { amount: 0.7 });

  const byMaterial = new Map<PBRMaterial, Mesh[]>();
  const push = (mat: PBRMaterial, mesh: Mesh) => byMaterial.set(mat, [...(byMaterial.get(mat) ?? []), mesh]);

  const balcony: number[] = [];
  const roofObj: number[] = [];
  const columns: number[] = [];
  const awnings: number[] = [];
  const awningColors: number[] = [];
  const signs: Mesh[] = [];
  const bushes: number[] = [];
  const rng = createRng(layout.seed + 3);
  // ar-condicionado e cano de descida nas fachadas (v0.29.0): sorteio próprio,
  // para não mudar o resto da cidade
  const detailRng = createRng(layout.seed + 57);
  const acs: number[] = [];
  const acFans: number[] = [];
  const pipes: number[] = [];

  // jardins na frente dos prédios recuados: grama, mureta com grade, arbustos
  const matGrass = textures.surface("mata", { tile: 2.2, env: 0.3, tint: new Color3(0.62, 0.86, 0.5) });
  addWet(matGrass, { darken: 0.7 });
  const matBush = textures.surface("mata", { tile: 1.2, env: 0.25, tint: new Color3(0.42, 0.66, 0.36), bump: 1.4 });
  const matPath = kit.pbr("caminho-jardim", new Color3(0.82, 0.79, 0.74), 0.8);
  addWet(matPath, { puddles: 0.5, darken: 0.7 });
  addGrime(matPath, "piso", { amount: 0.7 });
  let matFence: PBRMaterial | null = null;
  const fenceMat = () => {
    if (matFence) return matFence;
    matFence = kit.pbr("grade-jardim", Color3.White(), 0.5, gradilTexture(scene));
    matFence.useAlphaFromAlbedoTexture = true;
    matFence.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHATEST;
    matFence.alphaCutOff = 0.5;
    matFence.backFaceCulling = false;
    matFence.twoSidedLighting = true;
    matFence.metallic = 0.5;
    return matFence;
  };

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

  /** Planta com UV em metros (para grama e piso). */
  const flatBox = (name: string, w: number, h: number, d: number, x: number, y0: number, z: number) => {
    const uv = (a: number, c: number) => new Vector4(0, 0, a, c);
    const faceUV = [uv(w, h), uv(w, h), uv(d, h), uv(d, h), uv(w, d), uv(w, d)];
    return box(name, w, h, d, x, y0 + h / 2, z, faceUV);
  };

  for (const b of specs) buildOne(b);

  function buildYard(b: BuildingSpec, yard: number): void {
    const { x0, x1 } = b.rect;
    const cx = (x0 + x1) / 2;
    const f = b.facing;
    const line = f === -1 ? b.rect.z0 : b.rect.z1; // divisa com a calçada
    const zMid = line - f * (yard / 2);
    const gate = 2.4;
    const g0 = cx - gate / 2;
    const g1 = cx + gate / 2;
    const ground = 0.15;
    // caminho do portão até a portaria e canteiros dos dois lados
    push(matPath, flatBox(`${b.id}-caminho`, gate, 0.05, yard, cx, ground, zMid));
    for (const [a0, a1] of [
      [x0 + 0.25, g0],
      [g1, x1 - 0.25],
    ] as const) {
      if (a1 - a0 < 0.6) continue;
      push(matGrass, flatBox(`${b.id}-grama`, a1 - a0, 0.32, yard - 0.5, (a0 + a1) / 2, ground, line - f * (yard / 2 + 0.1)));
      // arbustos redondos no canteiro
      const n = Math.max(1, Math.round((a1 - a0) / 3.2));
      for (let i = 0; i < n; i++) {
        const r = rng.range(0.55, 0.95);
        const bx = a0 + ((i + 0.5) / n) * (a1 - a0) + rng.range(-0.4, 0.4);
        const bz = line - f * rng.range(1.2, Math.max(1.3, yard - 1.4));
        OrlaKit.addMatrix(bushes, new Vector3(bx, ground + 0.32 + r * 0.55, bz), new Vector3(r * 2.1, r * 1.5, r * 2.1));
      }
    }
    // mureta com grade na calçada (o portão fica aberto) e muretas nas divisas
    const H = 0.9;
    const FH = 1.05;
    for (const [a0, a1] of [
      [x0, g0],
      [g1, x1],
    ] as const) {
      const sw = a1 - a0;
      if (sw < 0.3) continue;
      const mx = (a0 + a1) / 2;
      const mz = line - f * 0.14;
      push(matSlab, box(`${b.id}-mureta`, sw, H, 0.28, mx, ground + H / 2, mz));
      const grade = CreatePlane(`${b.id}-grade`, { width: sw, height: FH, sideOrientation: Mesh.FRONTSIDE }, scene);
      grade.position.set(mx, ground + H + FH / 2, mz);
      grade.setVerticesData(VertexBuffer.UVKind, [0, 0, sw, 0, sw, 1, 0, 1]);
      push(fenceMat(), grade);
      collision.addBox(new Vector3(mx, ground + (H + FH) / 2, mz), new Vector3(sw, H + FH, 0.3));
    }
    for (const sx of [x0 + 0.12, x1 - 0.12]) {
      push(matSlab, box(`${b.id}-divisa`, 0.24, H, yard, sx, ground + H / 2, zMid));
      collision.addBox(new Vector3(sx, ground + H / 2, zMid), new Vector3(0.24, H, yard));
    }
    // à noite, uma arandela no portão ilumina a entrada
    kit.cityLights.add({
      position: new Vector3(cx, ground + 2.6, line - f * 0.6),
      direction: new Vector3(0, -1, -f * 0.6),
      color: LIGHT_COLORS.shopWarm,
      intensity: 120,
      range: 9,
      angle: 2.2,
      inner: 1.1,
    });
  }

  function buildOne(spec: BuildingSpec): void {
    const yard = spec.frontYard ?? 0;
    // o prédio recuado ocupa só o fundo do lote; a frente vira jardim
    const b: BuildingSpec = yard > 0 ? { ...spec, rect: spec.facing === -1 ? { ...spec.rect, z0: spec.rect.z0 + yard } : { ...spec.rect, z1: spec.rect.z1 - yard } } : spec;
    if (yard > 0) buildYard(spec, yard);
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

    // ---- ar-condicionado nos pilares entre as janelas e cano de descida ----
    {
      const bays = Math.max(2, Math.round(w / BAY));
      const bayW = w / bays;
      for (let fl = 0; fl < mainFloors; fl++) {
        const y0 = gH + fl * b.floorHeight;
        for (let k = 1; k < bays; k++) {
          if (!detailRng.chance(0.2)) continue;
          const x = rect.x0 + k * bayW;
          // com varanda, o aparelho fica no chão dela, encostado na parede
          const y = b.balconies ? y0 + 0.16 + 0.25 : y0 + detailRng.range(0.95, 1.35);
          const out = b.balconies ? 0.3 : 0.23;
          OrlaKit.addMatrix(acs, new Vector3(x, y, facadeZ + front * out), new Vector3(0.74, 0.5, 0.42));
          OrlaKit.addMatrix(acFans, new Vector3(x + 0.1, y, facadeZ + front * (out + 0.215)), new Vector3(0.38, 0.38, 0.01));
        }
      }
      if (detailRng.chance(0.75)) {
        const px = detailRng.chance(0.5) ? rect.x1 - 0.2 : rect.x0 + 0.2;
        const top = gH + mainH;
        OrlaKit.addMatrix(pipes, new Vector3(px, (top + 0.15) / 2, facadeZ + front * 0.1), new Vector3(0.11, top - 0.15, 0.11));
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
    // torres comerciais: mastro de antena sobre a casa de máquinas
    if (b.floors >= 16) OrlaKit.addMatrix(roofObj, new Vector3(mx, topY + 2.8 + 4, mz), new Vector3(0.35, 8, 0.35));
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
  if (bushes.length) {
    const bush = CreateSphere("arbustos", { diameter: 1, segments: 6 }, scene);
    bush.material = matBush;
    kit.register(kit.setThin(bush, bushes), { cast: true });
  } else matBush.dispose();
  // ar-condicionado (caixa clara com a grade escura do ventilador) e canos
  if (acs.length) {
    const matAc = kit.pbr("ar-condicionado", new Color3(0.84, 0.84, 0.81), 0.45);
    addWet(matAc, { darken: 0.85, vertical: 0.5 });
    addGrime(matAc, "parede", { amount: 0.5 });
    // o molde é copiado para cada pedaço e depois descartado
    const ac = unit("ar-condicionado", matAc);
    kit.thinCells(ac, "ar-condicionado", acs, null, { cell: 150, pad: 2, far: 260 });
    ac.dispose();
    const fan = unit("ar-grade", kit.pbr("ar-grade", new Color3(0.1, 0.1, 0.11), 0.7));
    kit.thinCells(fan, "ar-grade", acFans, null, { cell: 150, pad: 2, far: 140 });
    fan.dispose();
  }
  if (pipes.length) {
    const matPipe = kit.pbr("cano", new Color3(0.58, 0.58, 0.56), 0.5);
    addGrime(matPipe, "parede", { amount: 0.6 });
    const pipe = CreateCylinder("canos", { height: 1, diameter: 1, tessellation: 6 }, scene);
    pipe.material = matPipe;
    kit.thinCells(pipe, "canos", pipes, null, { cell: 150, pad: 2, far: 320 });
    pipe.dispose();
  }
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
