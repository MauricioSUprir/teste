import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import type { Scene } from "@babylonjs/core/scene";
import type { StaticCollision } from "../../physics/Physics";
import type { QualityProfile } from "../../render/quality";
import type { TextureLibrary } from "../../render/TextureLibrary";
import type { LoadTimer } from "../../core/LoadTimer";
import { ORLA_HALF_LENGTH, type OrlaLayout, createHillHeight } from "./layout";
import { FAVELA, type FavelaLayout, createFavelaLayout } from "../favela/layout";
import { type BuiltFavela, buildFavela } from "../favela/buildFavela";
import { OrlaKit } from "./kit";
import { buildGround } from "./ground";
import { buildWater } from "./water";
import { SEA_LIMIT_Z } from "./sea";
import { buildNature } from "./nature";
import { buildBuildings } from "./buildings";
import { type KioskAnchor, buildProps } from "./props";
import { createPlaces } from "../places/places";
import { type PlacesWorld, buildPlaces } from "../places/buildPlaces";

export type { KioskAnchor };

export interface BuiltOrla {
  kiosks: KioskAnchor[];
  shadowCasters: AbstractMesh[];
  update(dt: number): void;
  /** 0 = noite, 1 = dia: acende janelas, vitrines, letreiros e postes. */
  setDaylight(day: number): void;
  stats: { meshes: number; buildings: number; colliders: number };
  /** Luzes da cidade: quantas existem, se são de verdade e quantas estão acesas agora. */
  lights: { readonly count: number; readonly real: boolean; readonly active: number; readonly activeIndoor: number };
  /** Comunidades nas laterais (relevo, caminhos e casas). */
  favela: FavelaLayout;
  favelaStats: BuiltFavela;
  /** Lojas, bancos, bares, garagens e oficinas onde se entra. */
  places: PlacesWorld;
}

/** Constrói toda a orla a partir do layout de dados, módulo por módulo. */
export function buildOrla(scene: Scene, layout: OrlaLayout, collision: StaticCollision, profile: QualityProfile, textures: TextureLibrary, timer?: LoadTimer): BuiltOrla {
  const kit = new OrlaKit(scene, layout, collision, profile, textures);
  const t = <T>(name: string, fn: () => T): T => (timer ? timer.measure(name, fn) : fn());
  const mats = t("chão", () => buildGround(kit));
  t("mar", () => buildWater(kit));
  const favela = t("comunidades (dados)", () => createFavelaLayout(layout, createHillHeight(layout.seed, layout.cityEnd)));
  const terrainMat = t("natureza", () => buildNature(kit, favela));
  const placeSpecs = t("estabelecimentos (dados)", () => createPlaces(layout));
  t("prédios", () => buildBuildings(kit, placeSpecs));
  const places = t("estabelecimentos", () => buildPlaces(kit, placeSpecs));
  const kiosks = t("objetos", () => buildProps(kit, mats));
  const favelaStats = t("comunidades", () => buildFavela(kit, favela, terrainMat));
  t("luzes", () => kit.cityLights.build());

  // limites invisíveis da área jogável
  const s = layout.strips;
  const L = ORLA_HALF_LENGTH;
  const end = layout.cityEnd;
  // o mar é aberto: dá para entrar nadando até a boia de limite, bem longe da praia
  const wall = (x0: number, x1: number, z0: number, z1: number) =>
    collision.addBox(new Vector3((x0 + x1) / 2, 40, (z0 + z1) / 2), new Vector3(Math.max(1, x1 - x0), 120, Math.max(1, z1 - z0)));
  // laterais da cidade: abertas onde começam as comunidades (as ruas continuam morro acima)
  const F = FAVELA;
  for (const sx of [-1, 1]) {
    const x = sx * (L + 0.5);
    wall(x - 0.5, x + 0.5, SEA_LIMIT_Z - 5, F.playZ0);
    wall(x - 0.5, x + 0.5, end, F.playZ1);
    // limites da comunidade: fundo do morro, frente (praia) e atrás
    const xo = sx * (L + F.playU + 0.5);
    wall(xo - 0.5, xo + 0.5, F.playZ0, F.playZ1);
    const a = Math.min(sx * L, xo);
    const b = Math.max(sx * L, xo);
    wall(a, b, F.playZ0 - 1, F.playZ0);
    wall(a, b, F.playZ1, F.playZ1 + 1);
  }
  wall(-L, L, SEA_LIMIT_Z - 1, SEA_LIMIT_Z);
  wall(-L, L, end, end + 1);
  // carro não entra no mar (a pessoa entra): parede só para veículos na beira d'água
  collision.addVehicleBarrier(new Vector3(0, 2, s.waterEdge - 3), new Vector3(2 * L, 8, 1));
  // a colisão é criada depois, quando a física terminar de carregar
  t("mescla", () => kit.finalize());

  let time = 0;
  return {
    kiosks,
    shadowCasters: kit.casters,
    stats: { meshes: kit.statics.length, buildings: layout.buildings.length, colliders: collision.count },
    lights: kit.cityLights,
    favela,
    favelaStats,
    places,
    update(dt: number) {
      time += dt;
      for (const u of kit.updaters) u(dt, time);
    },
    setDaylight(day: number) {
      for (const h of kit.lightingHooks) h(day);
    },
  };
}
