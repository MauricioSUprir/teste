import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreateIcoSphere } from "@babylonjs/core/Meshes/Builders/icoSphereBuilder";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Matrix, Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { createRng } from "../../core/math";
import { ORLA_HALF_LENGTH, sandHeightAt } from "./layout";
import { OrlaKit, scaleUVs, template } from "./kit";
import { palmFrondTexture } from "./textures";
import { addWet, addWind } from "../../render/weatherMaterials";
import type { FavelaLayout } from "../favela/layout";
import { Geo } from "../favela/geo";
import { TERRAIN_GRID, terrainNormal } from "../favela/terrain";
import { HILL_TINT } from "../favela/buildFavela";

/**
 * Morros com mata, pedras nas pontas da praia, palmeiras e árvores de calçada.
 * Devolve o material do relevo (as comunidades usam o mesmo na malha fina).
 */
export function buildNature(kit: OrlaKit, fav: FavelaLayout): PBRMaterial {
  const terrain = buildHills(kit, fav);
  buildPalms(kit);
  buildSidewalkTrees(kit);
  return terrain;
}

function buildHills(kit: OrlaKit, fav: FavelaLayout): PBRMaterial {
  const { scene, layout, textures, profile, collision } = kit;
  const height = fav.height;
  // o terreno começa na praia (morros laterais) e vai até bem atrás do bairro;
  // dentro da cidade ele fica abaixo do asfalto. Nas comunidades a malha tem
  // um buraco: lá entra a malha fina (buildFavela), com a mesma borda.
  const G = TERRAIN_GRID;
  const z0 = G.z0;
  const W = G.width;
  const D = layout.cityEnd + 680 - z0;
  const nx = Math.round(W / G.step);
  const nz = Math.ceil(D / G.step);
  const geo = new Geo();
  const row = nx + 1;
  const hs = new Float32Array(row * (nz + 1));
  for (let k = 0; k <= nz; k++) for (let i = 0; i <= nx; i++) hs[k * row + i] = height(G.x0 + i * G.step, z0 + k * G.step);
  for (let k = 0; k <= nz; k++) {
    for (let i = 0; i <= nx; i++) {
      const x = G.x0 + i * G.step;
      const z = z0 + k * G.step;
      // normal pelos vizinhos da grade (= diferença central com o passo da grade,
      // a mesma conta que a malha fina das comunidades usa na emenda)
      let n = i > 0 && i < nx && k > 0 && k < nz ? null : terrainNormal(height, x, z, G.step);
      if (!n) {
        const dx = (hs[k * row + i + 1]! - hs[k * row + i - 1]!) / (2 * G.step);
        const dz = (hs[(k + 1) * row + i]! - hs[(k - 1) * row + i]!) / (2 * G.step);
        const l = Math.hypot(dx, 1, dz);
        n = [-dx / l, 1 / l, -dz / l];
      }
      geo.vertex([x, hs[k * row + i]!, z], n, x, z, HILL_TINT);
    }
  }
  const hole = (x: number, z: number) => fav.rects.some((r) => x >= r.x0 - 1e-6 && x + G.step <= r.x1 + 1e-6 && z >= r.z0 - 1e-6 && z + G.step <= r.z1 + 1e-6);
  for (let k = 0; k < nz; k++) {
    for (let i = 0; i < nx; i++) {
      if (hole(G.x0 + i * G.step, z0 + k * G.step)) continue;
      const a = k * row + i;
      geo.indices.push(a, a + 1, a + row, a + 1, a + row + 1, a + row);
    }
  }
  const hill = geo.toMesh("morro", scene, true)!;
  const terrainMat = textures.surface("mata", { tile: 22, env: 0.25 });
  hill.material = terrainMat;
  kit.register(hill);

  // mata atlântica: copas baixas e densas espalhadas pelo morro
  const count = { low: 1000, medium: 2200, high: 4200, ultra: 6000, cinematic: 6000 }[profile.level];
  const rng = createRng(layout.seed + 9);
  const trunk = CreateCylinder("mata-tronco", { height: 1, diameterTop: 0.5, diameterBottom: 0.8, tessellation: 5 }, scene);
  trunk.position.y = 0.5;
  trunk.bakeCurrentTransformIntoVertices();
  trunk.material = kit.pbr("mata-tronco", new Color3(0.3, 0.24, 0.18), 0.9);
  const crownParts = [
    place(CreateIcoSphere("c1", { radius: 1, subdivisions: 1 }, scene), 0, 1.6, 0, 1.25, 0.9, 1.2),
    place(CreateIcoSphere("c2", { radius: 1, subdivisions: 1 }, scene), 0.55, 2.1, 0.2, 0.8, 0.7, 0.85),
    place(CreateIcoSphere("c3", { radius: 1, subdivisions: 1 }, scene), -0.45, 2.0, -0.3, 0.85, 0.75, 0.8),
  ];
  const crown = template("mata-copas", crownParts, kit.pbr("mata-folhas", Color3.White(), 0.92));
  (crown.material as PBRMaterial).environmentIntensity = 0.35;
  addWind(crown.material!, { height: 3, amplitude: 0.12, flutter: 0.25 });
  const mats: number[] = [];
  const colors: number[] = [];
  const greens = [[0.16, 0.32, 0.12], [0.2, 0.38, 0.15], [0.12, 0.27, 0.1], [0.24, 0.36, 0.14], [0.28, 0.4, 0.2]];
  let placedCount = 0;
  for (let tries = 0; tries < count * 3 && placedCount < count; tries++) {
    const x = rng.range(-W / 2 + 20, W / 2 - 20);
    const z = z0 + rng.range(20, D - 40);
    const y = height(x, z);
    if (y < 1.5) continue;
    // na comunidade só no alto, longe das casas e dos becos (com tronco sólido)
    const inFavela = fav.inside(x, z);
    if (inFavela && (Math.abs(x) - ORLA_HALF_LENGTH < 186 || fav.occupied(x, z, 3))) continue;
    // inclinação aproximada: evita topos de pedra muito íngremes
    const slope = Math.abs(height(x + 4, z) - y) + Math.abs(height(x, z + 4) - y);
    if (slope > 7 && rng.chance(0.6)) continue;
    const s = rng.range(3.5, 7.5);
    if (inFavela) collision.addCylinder(new Vector3(x, y - 0.4, z), 3, 0.22 * s);
    Matrix.Compose(new Vector3(s, s * rng.range(0.8, 1.2), s), Quaternion.RotationYawPitchRoll(rng.range(0, 6.28), 0, 0), new Vector3(x, y - 0.4, z)).copyToArray(mats, mats.length);
    const g = rng.pick(greens);
    const k = rng.range(0.85, 1.15);
    colors.push(g[0]! * k, g[1]! * k, g[2]! * k, 1);
    placedCount++;
  }
  kit.setThin(trunk, mats);
  kit.setThin(crown, mats, colors);
  kit.register(trunk, { receive: false });
  kit.register(crown, { receive: false });

  // pedras nas pontas da praia (com mata por cima)
  const rockMat = textures.surface("pedra", { tile: 18, env: 0.3, tint: new Color3(0.82, 0.8, 0.78) });
  const greenCap = textures.surface("mata", { tile: 20, env: 0.25, tint: new Color3(0.7, 0.86, 0.62) });
  const L = ORLA_HALF_LENGTH;
  const blob = (name: string, mat: PBRMaterial, x: number, y: number, z: number, sx: number, sy: number, sz: number, cast = false) => {
    const m = CreateSphere(name, { diameter: 1, segments: 40, updatable: true }, scene);
    roughen(m, x * 0.13 + z * 0.07);
    m.scaling.set(sx, sy, sz);
    m.position.set(x, y, z);
    // UV em metros aproximados para a textura não esticar
    scaleUVs(m, Math.max(sx, sz) * 3, sy * 1.5);
    m.material = mat;
    kit.register(m, { cast });
  };
  // as pontas da praia acabam antes das comunidades (que começam em z = 96)
  blob("pedra-ponta", rockMat, L + 110, -14, -40, 130, 70, 236, true);
  blob("pedra-ponta-mata", greenCap, L + 140, 2, -14, 110, 52, 176);
  blob("pedra-ponta-2", rockMat, L + 60, -6, -95, 42, 26, 50, true);
  blob("morro-ponta", greenCap, -L - 120, -10, -36, 200, 90, 236);
  blob("morro-ponta-pedra", rockMat, -L - 70, -8, -70, 70, 40, 80, true);
  return terrainMat;
}

/** Deforma uma esfera unitária ao longo das normais: rocha irregular em vez de bolha lisa. */
function roughen(m: Mesh, seed: number): void {
  const pos = m.getVerticesData(VertexBuffer.PositionKind)!;
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i]!;
    const y = pos[i + 1]!;
    const z = pos[i + 2]!;
    const n =
      0.16 * Math.sin(x * 9 + seed) * Math.cos(z * 7 - seed) +
      0.08 * Math.sin(y * 17 + x * 11 + seed * 2) +
      0.05 * Math.cos(z * 23 - y * 13) +
      (y > 0.15 ? 0.06 * Math.sin(x * 31 + z * 29) : 0);
    const k = 1 + n;
    pos[i] = x * k;
    pos[i + 1] = y * (1 + n * 0.6);
    pos[i + 2] = z * k;
  }
  m.updateVerticesData(VertexBuffer.PositionKind, pos);
  const normals: number[] = [];
  VertexData.ComputeNormals(pos, m.getIndices()!, normals);
  m.updateVerticesData(VertexBuffer.NormalKind, normals);
}

function place(m: Mesh, x: number, y: number, z: number, sx: number, sy: number, sz: number): Mesh {
  m.position.set(x, y, z);
  m.scaling.set(sx, sy, sz);
  return m;
}

/** Palmeiras: tronco com casca, coqueiros e coroa de folhas com transparência. */
function buildPalms(kit: OrlaKit): void {
  const { scene, layout, collision, textures, profile } = kit;
  const trunkH = 8.5;
  const trunk = CreateCylinder("palmeira-tronco", { height: trunkH, diameterTop: 0.26, diameterBottom: 0.44, tessellation: 10, subdivisions: 8 }, scene);
  trunk.position.y = trunkH / 2;
  trunk.bakeCurrentTransformIntoVertices();
  scaleUVs(trunk, 1.1, trunkH);
  trunk.material = textures.surface("casca", { tile: 1.2, env: 0.3, tint: new Color3(0.85, 0.78, 0.68) });
  // palmeira inteira balança junto (mesma altura e amplitude no tronco, folhas e cocos)
  const palmWind = { height: trunkH, amplitude: 0.42 };
  addWind(trunk.material, palmWind);
  addWet(trunk.material as PBRMaterial, { darken: 0.7, vertical: 1 });

  const seg = 10;
  const len = 3.6;
  const halfW = 0.6;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    const x = t * len;
    const y = 0.55 * t - 1.75 * t * t;
    const fold = 0.12 * Math.sin(t * Math.PI); // dobra em "V" ao longo da nervura
    positions.push(x, y + fold, -halfW, x, y, 0, x, y + fold, halfW);
    uvs.push(t, 0, t, 0.5, t, 1);
    if (i < seg) {
      const a = i * 3;
      indices.push(a, a + 1, a + 3, a + 1, a + 4, a + 3, a + 1, a + 2, a + 4, a + 2, a + 5, a + 4);
    }
  }
  const fronds: Mesh[] = [];
  const count = 12;
  const rng = createRng(77);
  for (let k = 0; k < count; k++) {
    const vd = new VertexData();
    vd.positions = positions.slice();
    vd.uvs = uvs.slice();
    vd.indices = indices.slice();
    const normals: number[] = [];
    VertexData.ComputeNormals(vd.positions, vd.indices, normals);
    vd.normals = normals;
    const f = new Mesh(`folha-${k}`, scene);
    vd.applyToMesh(f);
    const s = rng.range(0.8, 1.1);
    f.scaling.set(s, s, s);
    f.rotation.set(0, (k / count) * Math.PI * 2 + rng.range(-0.15, 0.15), rng.range(-0.25, 0.3));
    f.position.y = trunkH - 0.1;
    fronds.push(f);
  }
  const frondMat = new PBRMaterial("palmeira-folha", scene);
  frondMat.albedoTexture = palmFrondTexture(scene);
  frondMat.useAlphaFromAlbedoTexture = true;
  frondMat.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHATEST;
  frondMat.alphaCutOff = 0.45;
  frondMat.backFaceCulling = false;
  frondMat.twoSidedLighting = true;
  frondMat.metallic = 0;
  frondMat.roughness = 0.65;
  addWind(frondMat, { ...palmWind, flutter: 1 });
  const crown = template("palmeira-copa", fronds, frondMat);
  const nuts = template(
    "palmeira-cocos",
    Array.from({ length: 5 }, (_, i) => place(CreateSphere(`coco-${i}`, { diameter: 0.28, segments: 6 }, scene), Math.cos(i * 1.3) * 0.22, trunkH - 0.45 - (i % 2) * 0.15, Math.sin(i * 1.3) * 0.22, 1, 1.15, 1)),
    kit.pbr("coco", new Color3(0.36, 0.4, 0.16), 0.6),
  );
  addWind(nuts.material!, palmWind);

  const palmsToUse = layout.palms.filter((_, i) => profile.propDensity >= 1 || i % Math.round(1 / profile.propDensity) === 0 || i < 40);
  const m: number[] = [];
  for (const p of palmsToUse) {
    const base = new Vector3(p.x, p.z > 0 ? layout.strips.median[0] > p.z ? 0.15 : 0.2 : sandHeightAt(p.z), p.z);
    Matrix.Compose(new Vector3(p.scale, p.scale, p.scale), Quaternion.RotationYawPitchRoll(p.rotY, p.lean, 0), base).copyToArray(m, m.length);
    collision.addCylinder(base, 3, 0.22 * p.scale);
  }
  for (const mesh of [trunk, crown, nuts]) {
    kit.setThin(mesh, m);
    kit.register(mesh, { cast: true });
  }
}

/**
 * Amendoeiras nas calçadas: copa em camadas horizontais, típica das ruas
 * cariocas. Com o bairro grande são centenas de árvores, então a copa tem dois
 * níveis de detalhe por grupo de quarteirões: completa perto da câmera e
 * simplificada longe (no perfil Baixo, só a simplificada).
 */
function buildSidewalkTrees(kit: OrlaKit): void {
  const { scene, layout, collision, textures, profile } = kit;
  const trunk = CreateCylinder("amendoeira-tronco", { height: 3.2, diameterTop: 0.22, diameterBottom: 0.34, tessellation: 8 }, scene);
  trunk.position.y = 1.6;
  trunk.bakeCurrentTransformIntoVertices();
  scaleUVs(trunk, 0.9, 3.2);
  trunk.material = textures.surface("casca", { tile: 1, env: 0.3 });
  const leaves = textures.surface("mata", { tile: 1.6, env: 0.3, tint: new Color3(0.55, 0.85, 0.45), bump: 1.4 });
  addWind(leaves, { height: 5.5, amplitude: 0.1, flutter: 0.55 });
  addWet(leaves, { darken: 0.8, vertical: 1 });
  const canopyModel = (name: string, seg: number) =>
    template(name, [
      place(CreateSphere("t1", { diameter: 1, segments: seg }, scene), 0, 3.4, 0, 5.2, 1.3, 4.8),
      place(CreateSphere("t2", { diameter: 1, segments: seg }, scene), 0.3, 4.4, -0.2, 4.0, 1.2, 3.8),
      place(CreateSphere("t3", { diameter: 1, segments: Math.max(3, seg - 2) }, scene), -0.2, 5.3, 0.2, 2.6, 1.0, 2.6),
    ], leaves);
  const lod = profile.level !== "low";
  const hiModel = lod ? canopyModel("amendoeira-copa", 9) : null;
  const loModel = canopyModel("amendoeira-copa-longe", 3);

  // grupos por célula de ~130 × 100 m
  const cells = new Map<string, { m: number[]; c: number[]; x: number; z: number; n: number }>();
  const rng = createRng(layout.seed + 13);
  for (const t of layout.sidewalkTrees) {
    const k = `${Math.floor((t.x + 400) / 130)}:${Math.floor(t.z / 100)}`;
    let cell = cells.get(k);
    if (!cell) cells.set(k, (cell = { m: [], c: [], x: 0, z: 0, n: 0 }));
    OrlaKit.addMatrix(cell.m, new Vector3(t.x, 0.15, t.z), new Vector3(t.scale, t.scale, t.scale), t.rotY);
    // amendoeiras têm folhas avermelhadas em parte do ano
    const red = rng.chance(0.2);
    cell.c.push(red ? 1.25 : rng.range(0.85, 1.05), red ? 0.75 : rng.range(0.9, 1.05), red ? 0.5 : 0.9, 1);
    cell.x += t.x;
    cell.z += t.z;
    cell.n++;
    collision.addCylinder(new Vector3(t.x, 0.15, t.z), 3, 0.18 * t.scale);
  }
  // Cada grupo precisa de geometria própria: no Babylon as matrizes das
  // instâncias finas ficam na geometria, e clones que a compartilham
  // sobrescrevem as posições uns dos outros (árvores deformadas e gigantes).
  const own = (model: Mesh, name: string): Mesh => {
    const m = model.clone(name) as Mesh;
    m.makeGeometryUnique();
    return m;
  };
  const groups: Array<{ x: number; z: number; hi: Mesh | null; lo: Mesh }> = [];
  let i = 0;
  for (const cell of cells.values()) {
    // os moldes ficam intactos (sem instâncias) e cada grupo recebe uma cópia
    kit.register(kit.setThin(own(trunk, `amendoeira-tronco-${i}`), cell.m), { cast: true });
    const lo = own(loModel, `amendoeira-copa-longe-${i}`);
    kit.register(kit.setThin(lo, cell.m, cell.c), { cast: true });
    let hi: Mesh | null = null;
    if (hiModel) {
      hi = own(hiModel, `amendoeira-copa-${i}`);
      kit.register(kit.setThin(hi, cell.m, cell.c), { cast: true });
    }
    groups.push({ x: cell.x / cell.n, z: cell.z / cell.n, hi, lo });
    i++;
  }
  trunk.dispose();
  loModel.dispose();
  hiModel?.dispose();
  if (!lod) return;
  // troca de detalhe pela distância da câmera ao centro do grupo
  const NEAR = 95;
  let wait = 0;
  kit.updaters.push((dt) => {
    wait -= dt;
    if (wait > 0) return;
    wait = 0.25;
    const cam = scene.activeCamera?.globalPosition;
    if (!cam) return;
    for (const g of groups) {
      const near = Math.hypot(cam.x - g.x, cam.z - g.z) < NEAR;
      if (g.hi!.isEnabled() !== near) {
        g.hi!.setEnabled(near);
        g.lo.setEnabled(!near);
      }
    }
  });
  for (const g of groups) g.hi!.setEnabled(false);
}
