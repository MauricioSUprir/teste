import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import type { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { smoothstep } from "../../core/math";
import { sandHeightAt, sandHeightGlsl } from "./layout";
import type { OrlaKit } from "./kit";
import { waterNormalTexture } from "./textures";
import { addWaves } from "../../render/weatherMaterials";

import { SEA_START_Z, WATER_Y } from "./sea";
import { PRAIA, SHORE_SHIFT } from "./praia";

/**
 * Até onde vai a faixa de água rasa (translúcida) a partir da praia: até onde
 * a areia acaba embaixo (ali a água já ficou opaca). A faixa também não passa
 * das pontas da areia: atrás dela sempre há chão (o reflexo em tela precisa).
 */
const SHORE_END_Z = -84 + SHORE_SHIFT;

/**
 * Mar: degradê de profundidade (turquesa na beira, azul fundo ao longe), duas
 * camadas de ondas, vai e vem na areia e espuma. Duas malhas com o mesmo
 * material: a faixa rasa perto da praia é translúcida (vê-se a areia e quem
 * está dentro d'água) e o mar aberto é opaco (continua com reflexo em tela).
 */
export function buildWater(kit: OrlaKit): void {
  const { scene } = kit;
  const W = 3200;
  /** No oeste o mar vai até depois do aeroporto (v0.15.0), com colunas mais espaçadas. */
  const WEST = 4600;
  const D = 1500;
  const zNear = SEA_START_Z;
  const zFar = SEA_START_Z - D;
  // colunas iguais nas duas malhas (a emenda acompanha as ondas sem fresta)
  const colStep = kit.high ? 4 : 8;
  const cols: number[] = [];
  for (let x = -WEST; x < -W / 2 - 1e-6; x += colStep * 2) cols.push(x);
  for (let x = -W / 2; x <= W / 2 + 1e-6; x += colStep) cols.push(x);
  // faixa rasa: linhas a cada 1,5 m (2,5 m nos perfis leves)
  const shoreRows: number[] = [];
  const shoreStep = kit.high ? 1.5 : 2.5;
  for (let z = zNear; z > SHORE_END_Z + 1e-6; z -= shoreStep) shoreRows.push(z);
  shoreRows.push(SHORE_END_Z);
  // mar aberto: linhas cada vez mais espaçadas (4 m → 40 m)
  const deepRows: number[] = [SHORE_END_Z];
  let step = kit.high ? 4 : 5;
  while (deepRows[deepRows.length - 1]! > zFar) {
    deepRows.push(Math.max(zFar, deepRows[deepRows.length - 1]! - step));
    step = Math.min(40, step * 1.035);
  }
  const uv = { x0: -WEST, w: WEST + W / 2, z0: zFar, d: D };
  // largura da faixa rasa: a da areia, arredondada para casar com as colunas
  const half = Math.floor((PRAIA.half - 4) / 8) * 8;
  const deep = seaGrid(kit, "mar", cols, deepRows, uv, false);
  const shore = seaGrid(kit, "mar-raso", cols.filter((x) => Math.abs(x) <= half + 1e-6), shoreRows, uv, true);
  // dos lados da praia (sem areia embaixo) o raso é opaco, como o mar aberto
  const sideW = seaGrid(kit, "mar-lado-o", cols.filter((x) => x <= -half + 1e-6), shoreRows, uv, false);
  const sideE = seaGrid(kit, "mar-lado-l", cols.filter((x) => x >= half - 1e-6), shoreRows, uv, false);
  shore.hasVertexAlpha = true;
  // antes dos outros transparentes (vidros, chuva, sangue): o que está atrás da água fica atrás
  shore.alphaIndex = 0;

  // 256 px bastam (a textura se repete a cada 14 m e 5 m); 512 custava 4× mais para gerar
  const size = 256;
  const n1 = waterNormalTexture(scene, 0, size);
  n1.uScale = uv.w / 14;
  n1.vScale = D / 14;
  n1.level = 0.5;
  const mat = new PBRMaterial("agua", scene);
  mat.albedoColor = Color3.White();
  mat.metallic = 0;
  mat.roughness = 0.04;
  mat.bumpTexture = n1;
  mat.environmentIntensity = 1.15;
  mat.specularIntensity = 1;
  // segunda camada de ondas (mapa de detalhe) andando em outra direção
  const n2 = waterNormalTexture(scene, 1, size);
  if (kit.high) {
    const det = packDetailFromNormal(n2);
    det.uScale = uv.w / 5;
    det.vScale = D / 5;
    mat.detailMap.texture = det;
    mat.detailMap.isEnabled = true;
    mat.detailMap.diffuseBlendLevel = 0;
    mat.detailMap.roughnessBlendLevel = 0;
    mat.detailMap.bumpLevel = 0.7;
  }
  // ondas de verdade (deslocam os vértices), vai e vem e espuma na beira
  addWaves(mat, sandHeightGlsl());
  for (const m of [deep, shore, sideW, sideE]) {
    m.material = mat;
    m.alwaysSelectAsActiveMesh = true;
    kit.register(m, { receive: kit.profile.level !== "low" });
  }

  const detail = mat.detailMap.texture as Texture | null;
  kit.updaters.push((_dt, t) => {
    n1.uOffset = t * 0.0016;
    n1.vOffset = t * 0.0027;
    if (detail) {
      detail.uOffset = -t * 0.011;
      detail.vOffset = t * 0.006;
    }
  });
}

/**
 * O mapa de detalhe do Babylon espera: R difuso (0,5 neutro), G normal Y,
 * B rugosidade (0,5 neutro), A normal X. Reaproveita o normal map gerado.
 */
function packDetailFromNormal(normal: ReturnType<typeof waterNormalTexture>): ReturnType<typeof waterNormalTexture> {
  const ctx = normal.getContext() as CanvasRenderingContext2D;
  const { width, height } = normal.getSize();
  const img = ctx.getImageData(0, 0, width, height);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const nx = d[i]!;
    const ny = d[i + 1]!;
    d[i] = 128;
    d[i + 1] = ny;
    d[i + 2] = 128;
    d[i + 3] = nx;
  }
  ctx.putImageData(img, 0, 0);
  normal.hasAlpha = true;
  normal.update(false, false);
  return normal;
}

/**
 * Malha do mar em coordenadas do mundo: colunas e linhas dadas (z decrescente,
 * da praia para o fundo). UV pelo mundo (as duas malhas casam a textura).
 * Cor por vértice pela distância da arrebentação; na faixa rasa, a
 * transparência acompanha a profundidade da areia embaixo.
 */
function seaGrid(kit: OrlaKit, name: string, cols: number[], rows: number[], uv: { x0: number; w: number; z0: number; d: number }, shallow: boolean): Mesh {
  const positions: number[] = [];
  const uvs: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const cShallow = new Color3(0.13, 0.62, 0.6); // turquesa da paleta, escurecido pela água
  const cMid = new Color3(0.03, 0.3, 0.36);
  const cDeep = new Color3(0.01, 0.1, 0.17);
  const c = new Color3();
  for (const z of rows) {
    const d = Math.max(0, -z - 50 + SHORE_SHIFT); // distância da arrebentação
    Color3.LerpToRef(cShallow, cMid, smoothstep(0, 60, d), c);
    Color3.LerpToRef(c, cDeep, smoothstep(60, 600, d), c);
    const depth = Math.max(0, WATER_Y - sandHeightAt(z));
    for (const x of cols) {
      positions.push(x, WATER_Y, z);
      normals.push(0, 1, 0);
      uvs.push((x - uv.x0) / uv.w, (z - uv.z0) / uv.d);
      let a = 1;
      // rasinho: vê-se a areia; a partir de ~2 m de fundo, opaco
      if (shallow) a = Math.min(1, 0.3 + depth * 0.34);
      colors.push(c.r, c.g, c.b, a);
    }
  }
  const row = cols.length;
  for (let r = 0; r < rows.length - 1; r++) {
    for (let k = 0; k < row - 1; k++) {
      const a = r * row + k;
      const b = a + row;
      // face para cima (linhas vão de +z para -z, como no CreateGround)
      indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const vd = new VertexData();
  vd.positions = positions;
  vd.normals = normals;
  vd.uvs = uvs;
  vd.colors = colors;
  vd.indices = indices;
  const m = new Mesh(name, kit.scene);
  vd.applyToMesh(m);
  return m;
}
