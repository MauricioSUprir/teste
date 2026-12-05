import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Geo, type RGBA } from "../world/favela/geo";
import type { OrlaKit } from "../world/orla/kit";
import { WATER_Y } from "../world/orla/sea";
import { COLONIA, PIER, fingerZs } from "./marina";

/** Some além disto da câmera (m). */
const MARINA_FAR = 650;

/**
 * Marina do Cais em 3D (v0.24.0): rampa de madeira descendo do cais, a
 * passarela do píer mar adentro sobre estacas, os dedos dos dois lados com
 * cabeços de amarração, luminárias e a placa. O piso tem colisão (anda-se
 * nele); as estacas também. Na colônia de pescadores, só as boias de
 * fundeio (os botes são os barcos de verdade).
 */
export function buildMarina(kit: OrlaKit, quayY: number): void {
  const { scene, collision } = kit;
  const wood = new PBRMaterial("marina-madeira", scene);
  wood.albedoColor = Color3.White();
  wood.metallic = 0;
  wood.roughness = 0.88;
  const metal = new PBRMaterial("marina-metal", scene);
  metal.albedoColor = Color3.White();
  metal.metallic = 0.6;
  metal.roughness = 0.4;

  const deck = new Geo();
  const piles = new Geo();
  const fittings = new Geo();
  const P = PIER;
  const plank: RGBA = [0.56, 0.42, 0.29, 1];
  const plankDark: RGBA = [0.47, 0.35, 0.24, 1];
  const pileColor: RGBA = [0.32, 0.25, 0.18, 1];
  const x0 = P.x - P.width / 2;
  const x1 = P.x + P.width / 2;
  const T = 0.22;

  // rampa: do cais (quayY) até o piso do píer (deckY), tábuas atravessadas
  const zr = P.z0 - P.ramp;
  const yAt = (z: number) => (z >= zr ? P.deckY + ((quayY - P.deckY) * (z - zr)) / (P.z0 - zr) : P.deckY);
  for (let z = P.z0; z > zr + 1e-6; z -= 0.5) {
    const za = z;
    const zb = Math.max(zr, z - 0.48);
    const c = Math.round((P.z0 - z) / 0.5) % 2 ? plank : plankDark;
    deck.quad([x0, yAt(za), za], [x1, yAt(za), za], [x1, yAt(zb), zb], [x0, yAt(zb), zb], [0, 1, 0], [0, 0, P.width, 0, P.width, 0.5, 0, 0.5], c);
  }
  // passarela: tampo em pedaços de 2 m (cor alternada como tábuas velhas e novas)
  for (let z = zr; z > P.z1 + 1e-6; z -= 2) {
    const zb = Math.max(P.z1, z - 2);
    const c = Math.round((zr - z) / 2) % 3 === 1 ? plankDark : plank;
    deck.box(P.x, P.deckY - T, (z + zb) / 2, P.width, T, z - zb, 0, c);
  }
  // dedos dos dois lados
  const fingers = fingerZs();
  for (const fz of fingers) {
    for (const s of [-1, 1]) {
      const cx = P.x + s * (P.width / 2 + P.fingerLength / 2);
      deck.box(cx, P.deckY - T, fz, P.fingerLength, T, P.fingerWidth, 0, plank);
      // cabeço de amarração na ponta e no meio
      for (const k of [0.45, 0.95]) {
        const bx = P.x + s * (P.width / 2 + P.fingerLength * k);
        fittings.prism(bx, P.deckY, fz, 0.1, 0.28, 8, [0.15, 0.15, 0.16, 1]);
      }
      // estacas na ponta do dedo
      const tip = P.x + s * (P.width / 2 + P.fingerLength - 0.2);
      piles.prism(tip, WATER_Y - 4, fz, 0.16, P.deckY + 4.9 - WATER_Y, 8, pileColor);
      collision.addCylinder(new Vector3(tip, WATER_Y - 4, fz), P.deckY + 4.9 - WATER_Y, 0.2);
    }
  }
  // estacas da passarela, dos dois lados, a cada 6 m (sobem 0,7 m acima do piso)
  for (let z = zr - 1; z > P.z1; z -= 6) {
    for (const s of [-1, 1]) {
      const px = P.x + s * (P.width / 2 + 0.12);
      piles.prism(px, WATER_Y - 4, z, 0.18, P.deckY + 4.7 - WATER_Y, 8, pileColor);
      collision.addCylinder(new Vector3(px, WATER_Y - 4, z), P.deckY + 4.7 - WATER_Y, 0.2);
    }
  }
  // luminárias a cada 3 dedos, do lado esquerdo; placa no começo da rampa
  fingers.forEach((fz, i) => {
    if (i % 2) return;
    const lx = P.x - P.width / 2 + 0.15;
    fittings.prism(lx, P.deckY, fz + 2, 0.05, 2.8, 8, [0.2, 0.2, 0.22, 1]);
    fittings.box(lx, P.deckY + 2.8, fz + 2, 0.3, 0.25, 0.3, 0, [0.95, 0.9, 0.7, 1]);
  });
  for (const s of [-1, 1]) {
    fittings.prism(P.x + s * (P.width / 2 + 0.25), quayY, P.z0 + 1.2, 0.06, 2.6, 8, [0.2, 0.2, 0.22, 1]);
  }
  fittings.box(P.x, quayY + 2.2, P.z0 + 1.2, P.width + 0.6, 0.6, 0.08, 0, [0.07, 0.2, 0.38, 1]);
  fittings.box(P.x, quayY + 2.32, P.z0 + 1.15, P.width + 0.3, 0.12, 0.02, 0, [0.95, 0.95, 0.92, 1]);

  const dm = deck.toMesh("marina-piso", scene, true);
  if (dm) {
    dm.material = wood;
    kit.register(dm, { cast: true, far: MARINA_FAR });
    collision.addMesh(dm);
  }
  const pm = piles.toMesh("marina-estacas", scene, true);
  if (pm) {
    pm.material = wood;
    kit.register(pm, { cast: true, far: MARINA_FAR });
  }
  const fm = fittings.toMesh("marina-ferragens", scene, true);
  if (fm) {
    fm.material = metal;
    kit.register(fm, { cast: true, far: MARINA_FAR });
  }

  // colônia de pescadores: boias de fundeio laranja perto dos botes
  const buoys = new Geo();
  for (const [dx, dz] of [
    [-14, -6],
    [12, -9],
    [20, -38],
  ]) buoys.prism(COLONIA.x + dx, WATER_Y - 0.15, COLONIA.z + dz, 0.3, 0.4, 10, [0.95, 0.45, 0.1, 1]);
  const bm = buoys.toMesh("colonia-boias", scene, true);
  if (bm) {
    bm.material = metal;
    kit.register(bm, { far: MARINA_FAR });
  }
}
