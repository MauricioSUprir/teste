import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { CreateDisc } from "@babylonjs/core/Meshes/Builders/discBuilder";
import { CreatePlane } from "@babylonjs/core/Meshes/Builders/planeBuilder";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Scene } from "@babylonjs/core/scene";
import { Geo, type RGBA, type V3 } from "../world/favela/geo";
import { type Station, cap, lampAt, loft, materials, panel } from "../air/planeModel";

/**
 * Helicóptero da polícia (v0.26.0), gerado por código: cabine com vidro
 * grande na frente, motor em cima, cauda fina com deriva e estabilizador,
 * rotor principal de quatro pás, rotor de cauda, esquis, holofote embaixo do
 * nariz e as luzes da polícia. Pintura branca em cima e azul-marinho
 * embaixo, com a faixa ciano das viaturas e "POLÍCIA" na cauda.
 *
 * Eixos: +Z é o nariz, +X a direita, +Y para cima; a origem fica no chão,
 * embaixo dos esquis.
 */
export interface HeliModel {
  root: TransformNode;
  /** Malhas que fazem sombra. */
  meshes: Mesh[];
  /** Ponto do holofote (espaço do helicóptero). */
  lamp: Vector3;
  /** Porta do atirador, do lado direito (espaço do helicóptero). */
  door: Vector3;
  /** Motor (de onde sai a fumaça). */
  engine: Vector3;
  /** Rotores, luzes e holofote (a cada quadro). `rotor` 0 a 1; `police` pisca o giroflex. */
  update(dt: number, rotor: number, time: number, police: boolean, lamp: boolean): void;
  setVisible(on: boolean): void;
  dispose(): void;
}

const WHITE: RGBA = [0.93, 0.94, 0.95, 1];
const NAVY: RGBA = [0.04, 0.12, 0.24, 1];
const CYAN: RGBA = [0.0, 0.62, 0.7, 1];
const DARK: RGBA = [0.08, 0.085, 0.09, 1];
const GRAY: RGBA = [0.32, 0.33, 0.35, 1];
const METAL: RGBA = [0.55, 0.56, 0.58, 1];

/** Altura da barriga acima dos esquis. */
const Y0 = 0.32;

/** Corpo: do nariz à emenda da cauda (z decrescendo). */
const BODY: Station[] = [
  { z: 2.45, r: 0.14, cy: 1.18 + Y0, sx: 1.1 },
  { z: 2.3, r: 0.46, cy: 1.16 + Y0, sx: 1.1 },
  { z: 2.0, r: 0.72, cy: 1.2 + Y0, sx: 1.05 },
  { z: 1.5, r: 0.88, cy: 1.27 + Y0, sx: 1.0 },
  { z: 0.8, r: 0.96, cy: 1.34 + Y0, sx: 0.95 },
  { z: -0.2, r: 0.98, cy: 1.4 + Y0, sx: 0.92 },
  { z: -1.0, r: 0.86, cy: 1.5 + Y0, sx: 0.88 },
  { z: -1.6, r: 0.56, cy: 1.65 + Y0, sx: 0.86 },
  { z: -1.95, r: 0.3, cy: 1.76 + Y0, sx: 0.9 },
];

/** Cauda: tubo afinando até a deriva. */
const BOOM: Station[] = [
  { z: -1.7, r: 0.32, cy: 1.76 + Y0 },
  { z: -3.4, r: 0.21, cy: 1.86 + Y0 },
  { z: -5.65, r: 0.13, cy: 1.96 + Y0 },
];

/** Capô do motor, em cima da cabine. */
const ENGINE: Station[] = [
  { z: 0.55, r: 0.1, cy: 2.3 + Y0, sx: 2.6 },
  { z: 0.35, r: 0.28, cy: 2.3 + Y0, sx: 1.7 },
  { z: -0.6, r: 0.34, cy: 2.33 + Y0, sx: 1.5 },
  { z: -1.4, r: 0.27, cy: 2.3 + Y0, sx: 1.4 },
  { z: -1.75, r: 0.12, cy: 2.28 + Y0, sx: 1.6 },
];

const HUB_Y = 2.98 + Y0;
const ROTOR_R = 5.3;
const TAIL_ROTOR: V3 = [0.2, 2.25 + Y0, -5.5];

/** Pintura do corpo: branco em cima, azul-marinho embaixo, faixa ciano no meio. */
function livery(a: number): RGBA {
  const s = Math.sin(a);
  if (Math.abs(s + 0.12) < 0.09) return CYAN;
  return s < -0.12 ? NAVY : WHITE;
}

/** Vidro da cabine: o para-brisa grande na frente e as janelas das portas. */
function isGlass(a: number, z: number): boolean {
  const s = Math.sin(a);
  const c = Math.cos(a);
  // para-brisa: a frente toda, de cima até um pouco abaixo da linha do meio
  if (z > 0.95 && z < 2.2 && s > -0.05) return true;
  // bolha embaixo do para-brisa (vista dos pés do piloto)
  if (z > 1.55 && z < 2.15 && s > -0.55 && s <= -0.05 && Math.abs(c) < 0.85) return true;
  // janelas das portas (dos dois lados), deixando o teto e as colunas pintados
  if (z > -0.75 && z < 0.75 && s > 0.05 && s < 0.72 && Math.abs(c) > 0.55) return true;
  return false;
}

function bodyGeo(): { body: Geo; glass: Geo; gear: Geo } {
  const body = new Geo();
  const glass = new Geo();
  const gear = new Geo();
  loft(body, BODY, 20, (a) => livery(a), (a, z) => !isGlass(a, z));
  loft(glass, BODY, 20, () => DARK, (a, z) => isGlass(a, z), 0.004);
  cap(body, BODY[BODY.length - 1]!, 20, -1, NAVY);
  loft(body, BOOM, 12, (a) => (Math.sin(a) < -0.2 ? NAVY : WHITE));
  cap(body, BOOM[BOOM.length - 1]!, 12, -1, WHITE);
  loft(body, ENGINE, 14, () => WHITE);
  cap(body, ENGINE[0]!, 14, 1, GRAY);
  cap(body, ENGINE[ENGINE.length - 1]!, 14, -1, DARK);
  // saídas do escape, uma de cada lado do motor
  for (const side of [-1, 1]) gear.box(side * 0.42, 2.18 + Y0, -1.25, 0.12, 0.2, 0.42, 0, DARK, { bottom: true });
  // mastro do rotor
  gear.prism(0, 2.55 + Y0, -0.2, 0.09, HUB_Y - (2.55 + Y0), 10, METAL);
  // deriva (em cima e embaixo da cauda) e estabilizador com plaquinhas nas pontas
  panel(body, { x: 0, y: 1.98 + Y0, z: -4.85, chord: 0.85, t: 0.1 }, { x: 0, y: 3.05 + Y0, z: -5.35, chord: 0.55, t: 0.06 }, NAVY, true);
  panel(body, { x: 0, y: 1.98 + Y0, z: -4.95, chord: 0.7, t: 0.08 }, { x: 0, y: 1.45 + Y0, z: -5.2, chord: 0.45, t: 0.05 }, NAVY, true);
  for (const side of [-1, 1]) {
    panel(body, { x: side * 0.12, y: 1.9 + Y0, z: -4.1, chord: 0.55, t: 0.06 }, { x: side * 1.0, y: 1.9 + Y0, z: -4.18, chord: 0.45, t: 0.05 }, WHITE);
    panel(body, { x: side * 1.0, y: 1.72 + Y0, z: -4.12, chord: 0.5, t: 0.04 }, { x: side * 1.0, y: 2.12 + Y0, z: -4.22, chord: 0.4, t: 0.03 }, NAVY, true);
  }
  // esquis: tubo no chão com a ponta da frente curvada para cima, e as travessas até a barriga
  for (const side of [-1, 1]) {
    const x = side * 1.05;
    gear.beam([x, 0.06, -1.35], [x, 0.06, 1.25], 0.09, GRAY);
    gear.beam([x, 0.06, 1.25], [x, 0.22, 1.5], 0.09, GRAY);
    gear.beam([x, 0.22, 1.5], [x, 0.36, 1.58], 0.08, GRAY);
    for (const z of [0.85, -0.75]) gear.beam([x, 0.06, z], [side * 0.55, 0.55 + Y0, z], 0.08, GRAY);
  }
  // holofote: suporte e o corpo do farol, embaixo do nariz, do lado direito
  gear.box(0.45, 0.6 + Y0 - 0.05, 1.62, 0.12, 0.2, 0.12, 0, DARK);
  gear.prism(0.45, 0.32 + Y0 - 0.05, 1.62, 0.17, 0.28, 12, DARK, false);
  // antena e câmera térmica embaixo da barriga
  gear.prism(-0.35, 0.5 + Y0, 1.25, 0.13, 0.22, 10, GRAY);
  return { body, glass, gear };
}

/** Rotor principal (na origem, gira em volta de Y): cubo e quatro pás finas. */
function rotorGeo(): Geo {
  const g = new Geo();
  g.box(0, -0.06, 0, 0.55, 0.14, 0.55, Math.PI / 4, METAL, { bottom: true });
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2;
    const d: V3 = [Math.sin(a), 0, Math.cos(a)];
    const side: V3 = [Math.cos(a), 0, -Math.sin(a)];
    const w = 0.16;
    const at = (r: number, s: number, y: number): V3 => [d[0] * r + side[0] * s, y, d[2] * r + side[2] * s];
    for (const [y, ny] of [
      [0.01, 1],
      [-0.01, -1],
    ] as const) {
      g.quad(at(0.25, -w, y), at(ROTOR_R - 0.25, -w, y), at(ROTOR_R - 0.25, w, y), at(0.25, w, y), [0, ny, 0], [0, 0, 1, 0, 1, 1, 0, 1], DARK);
      // ponta amarela (vista de longe, girando)
      g.quad(at(ROTOR_R - 0.25, -w, y), at(ROTOR_R, -w, y), at(ROTOR_R, w, y), at(ROTOR_R - 0.25, w, y), [0, ny, 0], [0, 0, 1, 0, 1, 1, 0, 1], [0.85, 0.65, 0.1, 1]);
    }
  }
  return g;
}

/** Rotor de cauda (na origem, gira em volta de X): duas pás. */
function tailRotorGeo(): Geo {
  const g = new Geo();
  for (const sgn of [-1, 1]) {
    const w = 0.07;
    for (const nx of [-1, 1]) {
      const x = nx * 0.01;
      g.quad([x, 0.06 * sgn, -w], [x, 0.78 * sgn, -w], [x, 0.78 * sgn, w], [x, 0.06 * sgn, w], [nx, 0, 0], [0, 0, 1, 0, 1, 1, 0, 1], DARK);
    }
  }
  g.box(0, -0.05, 0, 0.12, 0.1, 0.12, 0, METAL, { bottom: true });
  return g;
}

/** Texto da cauda (um material por cena). */
function wordMaterial(scene: Scene): StandardMaterial {
  const found = scene.getMaterialByName("heli-palavra") as StandardMaterial | null;
  if (found) return found;
  const tex = new DynamicTexture("heli-texto", { width: 512, height: 128 }, scene, true);
  const g = tex.getContext() as CanvasRenderingContext2D;
  g.clearRect(0, 0, 512, 128);
  g.fillStyle = "#0b2a4a";
  g.font = "bold 96px Arial, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText("POLÍCIA", 256, 68);
  tex.hasAlpha = true;
  tex.update();
  const m = new StandardMaterial("heli-palavra", scene);
  m.diffuseTexture = tex;
  m.useAlphaFromDiffuseTexture = true;
  m.backFaceCulling = false;
  m.specularColor = Color3.Black();
  return m;
}

let serial = 1;

export function buildHeli(scene: Scene): HeliModel {
  const id = serial++;
  const mats = materials(scene);
  const root = new TransformNode(`heli-${id}`, scene);
  const meshes: Mesh[] = [];
  const add = (g: Geo, name: string, mat: PBRMaterial, colors: boolean): Mesh => {
    const m = g.toMesh(`heli-${name}-${id}`, scene, colors)!;
    m.material = mat;
    m.parent = root;
    m.isPickable = false;
    meshes.push(m);
    return m;
  };
  const parts = bodyGeo();
  add(parts.body, "corpo", mats.paint, true);
  add(parts.glass, "vidro", mats.glass, false);
  add(parts.gear, "pecas", mats.gear, true);
  const rotor = add(rotorGeo(), "rotor", mats.gear, true);
  rotor.position.set(0, HUB_Y, -0.2);
  const tail = add(tailRotorGeo(), "rotor-cauda", mats.gear, true);
  tail.position.set(TAIL_ROTOR[0], TAIL_ROTOR[1], TAIL_ROTOR[2]);
  // disco borrado do rotor girando rápido (as pás sozinhas piscam)
  const blurMat = (scene.getMaterialByName("heli-rotor-disco") as StandardMaterial | null) ?? (() => {
    const m = new StandardMaterial("heli-rotor-disco", scene);
    m.diffuseColor = new Color3(0.1, 0.1, 0.11);
    m.specularColor = Color3.Black();
    m.alpha = 0.16;
    m.backFaceCulling = false;
    return m;
  })();
  const disc = CreateDisc(`heli-disco-${id}`, { radius: ROTOR_R, tessellation: 40 }, scene);
  disc.rotation.x = Math.PI / 2;
  disc.position.set(0, HUB_Y, -0.2);
  disc.parent = root;
  disc.material = blurMat;
  disc.isPickable = false;
  const tailDisc = CreateDisc(`heli-disco-cauda-${id}`, { radius: 0.78, tessellation: 20 }, scene);
  tailDisc.rotation.y = Math.PI / 2;
  tailDisc.position.set(TAIL_ROTOR[0] + 0.02, TAIL_ROTOR[1], TAIL_ROTOR[2]);
  tailDisc.parent = root;
  tailDisc.material = blurMat;
  tailDisc.isPickable = false;
  // "POLÍCIA" dos dois lados da cauda
  const word = wordMaterial(scene);
  for (const side of [-1, 1]) {
    const w = CreatePlane(`heli-nome-${id}`, { width: 1.5, height: 0.36 }, scene);
    w.parent = root;
    w.position.set(side * 0.255, 1.86 + Y0, -2.9);
    w.rotation.y = (-side * Math.PI) / 2;
    w.material = word;
    w.isPickable = false;
  }
  // luzes: navegação (vermelha à esquerda, verde à direita, branca na cauda),
  // farol anticolisão em cima e o giroflex vermelho e azul embaixo
  lampAt(scene, `heli-nav-e-${id}`, [-1.04, 1.92 + Y0, -4.15], 0.1, mats.red, root);
  lampAt(scene, `heli-nav-d-${id}`, [1.04, 1.92 + Y0, -4.15], 0.1, mats.green, root);
  lampAt(scene, `heli-nav-c-${id}`, [0, 1.98 + Y0, -5.72], 0.09, mats.white, root);
  const beacon = lampAt(scene, `heli-farol-${id}`, [0, 2.68 + Y0, -1.0], 0.14, mats.red, root);
  const blue = (scene.getMaterialByName("heli-luz-azul") as PBRMaterial | null) ?? (() => {
    const m = new PBRMaterial("heli-luz-azul", scene);
    m.albedoColor = Color3.Black();
    m.emissiveColor = new Color3(0.15, 0.35, 1);
    m.emissiveIntensity = 3;
    m.disableLighting = true;
    return m;
  })();
  const sirenRed = lampAt(scene, `heli-giro-v-${id}`, [-0.32, 0.5 + Y0, 0.3], 0.16, mats.red, root);
  const sirenBlue = lampAt(scene, `heli-giro-a-${id}`, [0.32, 0.5 + Y0, 0.3], 0.16, blue, root);
  // lente do holofote (acesa à noite)
  const lens = lampAt(scene, `heli-lente-${id}`, [0.45, 0.28 + Y0 - 0.05, 1.62], 0.26, mats.white, root);
  let visible = true;
  let tailSpin = 0;
  return {
    root,
    meshes,
    lamp: new Vector3(0.45, 0.2 + Y0, 1.62),
    door: new Vector3(1.25, 1.2 + Y0, 0),
    engine: new Vector3(0, 2.5 + Y0, -1.5),
    update(dt, r, time, police, lampOn) {
      // giro de mentira (2 voltas/s no principal) para a pá não "parar" na tela
      rotor.rotation.y += dt * r * Math.PI * 2 * 2.1;
      tailSpin += dt * r * Math.PI * 2 * 5.3;
      tail.rotation.x = tailSpin;
      disc.isVisible = visible && r > 0.5;
      tailDisc.isVisible = visible && r > 0.5;
      beacon.isVisible = visible && r > 0.05 && time % 1.1 < 0.12;
      const on = Math.floor(time * 5) % 2 === 0;
      sirenRed.isVisible = visible && police && on;
      sirenBlue.isVisible = visible && police && !on;
      lens.isVisible = visible && lampOn;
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
