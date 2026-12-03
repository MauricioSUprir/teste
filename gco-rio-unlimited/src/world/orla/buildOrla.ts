import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import type { Scene } from "@babylonjs/core/scene";
import type { StaticCollision } from "../../physics/Physics";
import type { QualityProfile } from "../../render/quality";
import type { TextureLibrary } from "../../render/TextureLibrary";
import type { LoadTimer } from "../../core/LoadTimer";
import { ORLA_HALF_LENGTH, type OrlaLayout } from "./layout";
import { OrlaKit } from "./kit";
import { buildGround } from "./ground";
import { buildWater } from "./water";
import { buildNature } from "./nature";
import { buildBuildings } from "./buildings";
import { type KioskAnchor, buildProps } from "./props";

export type { KioskAnchor };

export interface BuiltOrla {
  kiosks: KioskAnchor[];
  shadowCasters: AbstractMesh[];
  update(dt: number): void;
  /** 0 = noite, 1 = dia: acende janelas, vitrines, letreiros e postes. */
  setDaylight(day: number): void;
  stats: { meshes: number; buildings: number; colliders: number };
  /** Luzes da cidade: quantas existem, se são de verdade e quantas estão acesas agora. */
  lights: { readonly count: number; readonly real: boolean; readonly active: number };
}

/** Constrói toda a orla a partir do layout de dados, módulo por módulo. */
export function buildOrla(scene: Scene, layout: OrlaLayout, collision: StaticCollision, profile: QualityProfile, textures: TextureLibrary, timer?: LoadTimer): BuiltOrla {
  const kit = new OrlaKit(scene, layout, collision, profile, textures);
  const t = <T>(name: string, fn: () => T): T => (timer ? timer.measure(name, fn) : fn());
  const mats = t("chão", () => buildGround(kit));
  t("mar", () => buildWater(kit));
  t("natureza", () => buildNature(kit));
  t("prédios", () => buildBuildings(kit));
  const kiosks = t("objetos", () => buildProps(kit, mats));
  t("luzes", () => kit.cityLights.build());

  // limites invisíveis da área jogável
  const s = layout.strips;
  const L = ORLA_HALF_LENGTH;
  const end = layout.cityEnd;
  const zMid = (s.waterEdge + end) / 2;
  const zLen = end - s.waterEdge + 10;
  collision.addBox(new Vector3(-L - 0.5, 10, zMid), new Vector3(1, 40, zLen));
  collision.addBox(new Vector3(L + 0.5, 10, zMid), new Vector3(1, 40, zLen));
  collision.addBox(new Vector3(0, 10, s.waterEdge + 2), new Vector3(2 * L, 40, 1));
  collision.addBox(new Vector3(0, 10, end + 0.5), new Vector3(2 * L, 40, 1));
  // a colisão é criada depois, quando a física terminar de carregar
  t("mescla", () => kit.finalize());

  let time = 0;
  return {
    kiosks,
    shadowCasters: kit.casters,
    stats: { meshes: kit.statics.length, buildings: layout.buildings.length, colliders: collision.count },
    lights: kit.cityLights,
    update(dt: number) {
      time += dt;
      for (const u of kit.updaters) u(dt, time);
    },
    setDaylight(day: number) {
      for (const h of kit.lightingHooks) h(day);
    },
  };
}
