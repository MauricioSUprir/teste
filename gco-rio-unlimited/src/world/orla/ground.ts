import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateGround } from "@babylonjs/core/Meshes/Builders/groundBuilder";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import type { Material } from "@babylonjs/core/Materials/material";
import { createRng } from "../../core/math";
import { ORLA_HALF_LENGTH, type Rect, SAND_PROFILE, STREET_SIDEWALK, sandHeightAt } from "./layout";
import { MIRANTE_GATE } from "../regiao/plano";
import { OrlaKit, boxUVsInMeters, displace, scaleUVs } from "./kit";
import { calcadaoTextures } from "./textures";
import { addWet } from "../../render/weatherMaterials";
import { addGrime } from "../../render/grimeMaterials";
import { PRAIA, SHORE_SHIFT } from "./praia";

export interface GroundMaterials {
  concrete: PBRMaterial;
  wood: PBRMaterial;
}

/** Chão da orla: asfalto, ciclovia, calçadão, calçadas, canteiro, areia e sinalização. */
/**
 * `openings`: trechos sem o muro da ponta do quarteirão (x do muro e faixa Z),
 * onde a esquina é aberta para a rua transversal (os postos de gasolina).
 */
export function buildGround(kit: OrlaKit, openings: ReadonlyArray<{ x: number; z0: number; z1: number }> = []): GroundMaterials {
  const { scene, layout, collision, textures } = kit;
  const s = layout.strips;
  const L = ORLA_HALF_LENGTH;

  const asphalt = textures.surface("asfalto", { tile: 5, env: 0.35, bump: 0.8 });
  const bike = textures.surface("asfalto", { tile: 5, env: 0.3, tint: new Color3(0.78, 0.3, 0.24), bump: 0.6 });
  const concrete = textures.surface("concreto", { tile: 3, env: 0.45 });
  const sidewalk = textures.surface("calcada", { tile: 2.2, env: 0.45 });
  const wood = textures.surface("madeira", { tile: 2, env: 0.5 });

  const cal = calcadaoTextures(scene, kit.high ? 1024 : 512);
  const calcadao = new PBRMaterial("calcadao", scene);
  calcadao.albedoTexture = cal.albedo;
  cal.albedo.uScale = cal.albedo.vScale = 1 / 6;
  cal.normal.uScale = cal.normal.vScale = 1 / 6;
  cal.normal.level = 0.9;
  calcadao.bumpTexture = cal.normal;
  calcadao.metallic = 0;
  calcadao.roughness = 0.82;
  calcadao.environmentIntensity = 0.45;

  // chuva: asfalto e calçadas escurecem e formam poças; o resto só escurece
  addWet(asphalt, { puddles: 1, darken: 0.5 });
  addGrime(asphalt, "asfalto");
  addWet(bike, { puddles: 0.8, darken: 0.55 });
  addGrime(bike, "asfalto", { amount: 0.5 });
  addWet(sidewalk, { puddles: 0.55, darken: 0.62 });
  addGrime(sidewalk, "piso");
  addWet(calcadao, { puddles: 0.45, darken: 0.6 });
  addGrime(calcadao, "piso", { amount: 0.55 });
  addWet(concrete, { darken: 0.68 });
  addGrime(concrete, "piso");
  addWet(wood, { darken: 0.6 });

  // ---- asfalto único sob toda a cidade (sem buracos nas esquinas) ----
  const end = layout.cityEnd;
  kit.flat("asfalto", { x0: -L, x1: L, z0: s.roadSea[0], z1: end }, 0, asphalt);
  kit.flat("ciclovia", { x0: -L, x1: L, z0: s.bikeLane[0], z1: s.bikeLane[1] }, 0.004, bike);
  collision.addBox(new Vector3(0, -0.5, (s.bikeLane[0] + end) / 2), new Vector3(2 * L, 1, end - s.bikeLane[0]));

  kit.slab("calcadao", { x0: -L, x1: L, z0: s.calcadao[0], z1: s.calcadao[1] }, 0.15, calcadao, concrete);
  kit.slab("canteiro", { x0: -L, x1: L, z0: s.median[0], z1: s.median[1] }, 0.2, sidewalk, concrete);
  // calçada do fim da cidade, ao pé do morro
  // com uma passagem para a Estrada do Mirante, que sobe o morro dali
  const gate = MIRANTE_GATE;
  kit.slab("calcada-limite", { x0: -L, x1: gate.x0, z0: end - STREET_SIDEWALK, z1: end }, 0.15, sidewalk, concrete, 1, true, { n: false, s: true, e: true, w: false });
  kit.slab("calcada-limite", { x0: gate.x1, x1: L, z0: end - STREET_SIDEWALK, z1: end }, 0.15, sidewalk, concrete, 1, true, { n: false, s: true, e: false, w: true });

  // calçada da avenida (interrompida nas ruas transversais)
  let cursor = -L;
  for (const st of [...layout.crossStreets, { x0: L, x1: L, z0: 0, z1: 0 }]) {
    if (st.x0 > cursor) kit.slab(`calcada-av-${cursor}`, { x0: cursor, x1: st.x0, z0: s.sidewalkCity[0], z1: s.sidewalkCity[1] }, 0.15, sidewalk, concrete);
    cursor = st.x1;
  }

  // calçadas em anel em volta de cada quarteirão: meio-fio só do lado da rua.
  // Na fileira da orla, o lado sul é a calçada da avenida.
  const W = STREET_SIDEWALK;
  for (const b of layout.blocks) {
    const hasW = b.x0 > -L + 1;
    const hasE = b.x1 < L - 1;
    const xa = hasW ? b.x0 - W : b.x0;
    const xb = hasE ? b.x1 + W : b.x1;
    const id = `${b.row}-${b.x0}`;
    kit.slab(`calcada-n-${id}`, { x0: xa, x1: xb, z0: b.z1, z1: b.z1 + W }, 0.15, sidewalk, concrete, 1, true, { n: true, s: false, e: hasE, w: hasW });
    if (b.row > 0) kit.slab(`calcada-s-${id}`, { x0: xa, x1: xb, z0: b.z0 - W, z1: b.z0 }, 0.15, sidewalk, concrete, 1, true, { n: false, s: true, e: hasE, w: hasW });
    if (hasW) kit.slab(`calcada-o-${id}`, { x0: b.x0 - W, x1: b.x0, z0: b.z0, z1: b.z1 }, 0.15, sidewalk, concrete, 1, true, { n: false, s: false, e: false, w: true });
    if (hasE) kit.slab(`calcada-l-${id}`, { x0: b.x1, x1: b.x1 + W, z0: b.z0, z1: b.z1 }, 0.15, sidewalk, concrete, 1, true, { n: false, s: false, e: true, w: false });
  }

  // pátios internos e muros nas pontas dos quarteirões
  for (const b of layout.blocks) {
    kit.slab(`patio-${b.row}-${b.x0}`, b, 0.15, concrete, concrete, 1, false);
    for (const wx of [b.x0 + 0.15, b.x1 - 0.15]) {
      // o muro corre a ponta toda, menos onde a esquina é aberta
      let parts: Array<[number, number]> = [[b.z0, b.z1]];
      for (const o of openings) {
        if (Math.abs(o.x - wx) > 1) continue;
        parts = parts.flatMap(([a, c]): Array<[number, number]> => (o.z1 <= a || o.z0 >= c ? [[a, c]] : ([[a, o.z0], [o.z1, c]] as Array<[number, number]>).filter(([p, q]) => q - p > 0.05)));
      }
      for (const [za, zb] of parts) {
        const depth = zb - za;
        const wall = CreateBox(`muro-${wx}`, { width: 0.3, height: 2.6, depth }, scene);
        wall.position.set(wx, 1.3, (za + zb) / 2);
        boxUVsInMeters(wall, 0.3, 2.6, depth);
        wall.material = concrete;
        kit.register(wall, { merge: true });
        collision.addBox(wall.position.clone(), new Vector3(0.3, 2.6, depth));
      }
    }
  }

  // mureta entre calçadão e areia
  const mureta = CreateBox("mureta", { width: 2 * L, height: 0.6, depth: 0.25 }, scene);
  mureta.position.set(0, -0.15, -0.12);
  boxUVsInMeters(mureta, 2 * L, 0.6, 0.25);
  mureta.material = concrete;
  kit.register(mureta, { merge: true });

  buildSand(kit);
  buildRoadPaint(kit);
  return { concrete, wood };
}

/** Areia com relevo suave e faixa molhada (mais escura) perto da água. */
function buildSand(kit: OrlaKit): void {
  const { scene, layout, textures, collision } = kit;
  // a areia vai até um pouco depois da beira (embaixo da água rasa) e de ponta a ponta da praia
  const depth = 84 - SHORE_SHIFT;
  const width = 2 * PRAIA.half;
  const sand = CreateGround("areia", { width, height: depth, subdivisionsX: Math.round(width / 5.25), subdivisionsY: Math.round(depth / 2), updatable: true }, scene);
  sand.position.set(0, 0, -depth / 2);
  const rng = createRng(layout.seed + 1);
  const dunes = Array.from({ length: 6 }, () => [rng.range(0.02, 0.06), rng.range(0, 6.28), rng.range(0.03, 0.08)] as const);
  const height = (x: number, z: number) => {
    const wz = z - depth / 2;
    let y = sandHeightAt(wz);
    if (wz > PRAIA.edge) {
      const t = wz / PRAIA.edge;
      for (const [f, ph, a] of dunes) y += Math.sin(x * f + ph) * a * (1 - t) * t * 4;
    }
    return y - 0.02;
  };
  displace(sand, height);
  // cor por vértice: manchas grandes (quebram a repetição da textura vista de
  // longe); a faixa molhada da beira é feita no shader (escura e brilhante)
  const pos = sand.getVerticesData(VertexBuffer.PositionKind)!;
  const colors: number[] = [];
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i]!;
    const wz = pos[i + 2]! - depth / 2;
    const patch = 0.94 + 0.06 * Math.sin(x * 0.043 + Math.sin(wz * 0.11) * 2.1) * Math.sin(wz * 0.071 + x * 0.013);
    const k = patch;
    colors.push(k, k * 0.97, k * 0.93, 1);
  }
  sand.setVerticesData(VertexBuffer.ColorKind, colors);
  scaleUVs(sand, width, depth, -width / 2, -depth);
  // a foto é de areia fina mais escura; o tom é levado ao dourado claro da areia carioca
  const sandMat = textures.surface("areia", { tile: 3, env: 0.4, tint: new Color3(2.4, 2.6, 2.9), bump: 0.7 });
  // molhada até onde o vai e vem alcança (a linha d'água anda uns 3 m para cada lado de SHORE_LINE_Z)
  addWet(sandMat, { darken: 0.62, shore: [-43.5 + SHORE_SHIFT, -48.5 + SHORE_SHIFT] });
  sand.material = sandMat;
  kit.register(sand);
  kit.register(buildSeabed(kit, -depth, sandMat));
  // colisão com malha bem mais simples e o mesmo relevo (as ondulações têm
  // 100 a 300 m de comprimento): 13× menos triângulos para o motor de física
  const collider = CreateGround("areia-colisao", { width, height: depth, subdivisionsX: Math.round(width / 12), subdivisionsY: Math.round(depth / 5.25), updatable: true }, scene);
  collider.position.set(0, 0, -depth / 2);
  displace(collider, height);
  collider.isVisible = false;
  collider.isPickable = false;
  collider.freezeWorldMatrix();
  collision.addMesh(collider);
}

/** Fundo do mar: rampa até esta altura e depois plano. */
export const SEABED_FLOOR_Y = -4.4;

/**
 * Fundo do mar depois da areia, embaixo do mar aberto. A água rasa é
 * translúcida: olhando de longe e de baixo (da areia, a pé), a vista entra na
 * água e desce menos do que a areia, passando por baixo do fim dela. Sem um
 * fundo ali aparecia o vazio (uma faixa escura no mar). Continua a rampa da
 * areia até `SEABED_FLOOR_Y` e segue plano por 600 m, com o mesmo material
 * (UV em metros, como a areia). Embaixo do mar opaco não aparece.
 */
function buildSeabed(kit: OrlaKit, zStart: number, mat: Material): Mesh {
  const xs = [-(PRAIA.half + 400), PRAIA.half + 400];
  const y = (z: number) => Math.max(SEABED_FLOOR_Y, sandHeightAt(z)) - 0.02;
  // onde a rampa (inclinação da areia) chega ao plano
  const zFlat = zStart - (y(zStart) + 0.02 - SEABED_FLOOR_Y) / SAND_PROFILE.slope;
  const rows = [zStart, zFlat, zStart - 600];
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (const z of rows) {
    for (const x of xs) {
      positions.push(x, y(z), z);
      normals.push(0, 1, 0);
      uvs.push(x, z);
    }
  }
  for (let r = 0; r < rows.length - 1; r++) {
    const a = r * 2;
    const b = a + 2;
    indices.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const vd = new VertexData();
  vd.positions = positions;
  vd.normals = normals;
  vd.uvs = uvs;
  vd.indices = indices;
  const m = new Mesh("fundo-mar", kit.scene);
  vd.applyToMesh(m);
  m.material = mat;
  m.isPickable = false;
  m.freezeWorldMatrix();
  return m;
}

/** Sinalização horizontal: pistas, faixas de pedestres e ciclovia. */
function buildRoadPaint(kit: OrlaKit): void {
  const { scene, layout } = kit;
  const paint = kit.pbr("pintura", new Color3(0.92, 0.92, 0.88), 0.55);
  // tinta no asfalto: deslocamento de profundidade evita que pisque à distância
  paint.zOffset = -2;
  paint.zOffsetUnits = -4;
  addWet(paint, { puddles: 1, darken: 0.8 });
  const mesh = CreateBox("sinalizacao", { size: 1 }, scene);
  mesh.material = paint;
  const m: number[] = [];
  const add = (r: Rect, y: number) =>
    OrlaKit.addMatrix(m, new Vector3((r.x0 + r.x1) / 2, y, (r.z0 + r.z1) / 2), new Vector3(r.x1 - r.x0, 0.02, r.z1 - r.z0));
  for (const r of [...layout.laneMarks, ...layout.crosswalkStripes]) add(r, 0.01);
  for (const r of layout.bikeMarks) add(r, 0.014);
  kit.setThin(mesh, m);
  kit.register(mesh);
}
