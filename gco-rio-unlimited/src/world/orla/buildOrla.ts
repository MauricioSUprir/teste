import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import type { Scene } from "@babylonjs/core/scene";
import type { StaticCollision } from "../../physics/Physics";
import type { QualityProfile } from "../../render/quality";
import type { TextureLibrary } from "../../render/TextureLibrary";
import type { LoadTimer } from "../../core/LoadTimer";
import { ORLA_HALF_LENGTH, type OrlaLayout } from "./layout";
import { type Region, createRegion } from "../regiao/regiao";
import { MAP_LIMITS } from "../regiao/plano";
import { SHOULDER_FLAT } from "../regiao/rede";
import { type BuiltRoads, buildEstradas } from "../regiao/buildEstradas";
import { createDistrictLots } from "../regiao/bairros";
import { type BuiltBairros, buildBairros } from "../regiao/buildBairros";
import { type FavelaLayout, createFavelaLayout } from "../favela/layout";
import { type BuiltFavela, buildFavela } from "../favela/buildFavela";
import { OrlaKit } from "./kit";
import { buildGround } from "./ground";
import { buildWater } from "./water";
import { SEA_LIMIT_Z, setSeabed } from "./sea";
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
  /** Região em volta da cidade: relevo, estradas, via expressa e bairros novos. */
  region: Region;
  regionStats: BuiltRoads & { reliefTriangles: number; reliefMeshes: number };
  /** Prédios, cais e árvores dos bairros novos. */
  bairros: BuiltBairros;
}

/** Constrói toda a orla a partir do layout de dados, módulo por módulo. */
export function buildOrla(scene: Scene, layout: OrlaLayout, collision: StaticCollision, profile: QualityProfile, textures: TextureLibrary, timer?: LoadTimer): BuiltOrla {
  const kit = new OrlaKit(scene, layout, collision, profile, textures);
  const t = <T>(name: string, fn: () => T): T => (timer ? timer.measure(name, fn) : fn());
  const mats = t("chão", () => buildGround(kit));
  t("mar", () => buildWater(kit));
  // região em volta (relevo, estradas, bairros); as comunidades usam o mesmo relevo
  const region = t("região (dados)", () => createRegion(layout));
  const favela = t("comunidades (dados)", () => createFavelaLayout(layout, region.height));
  setSeabed(region.height);
  const terrainMat = t("natureza", () => buildNature(kit, favela, region));
  const placeSpecs = t("estabelecimentos (dados)", () => createPlaces(layout));
  t("prédios", () => buildBuildings(kit, placeSpecs));
  const places = t("estabelecimentos", () => buildPlaces(kit, placeSpecs));
  const kiosks = t("objetos", () => buildProps(kit, mats));
  // casinhas de cenário: fora das estradas (asfalto, acostamento e talude) e dos bairros novos
  const avoid = (x: number, z: number, r: number) => {
    if (region.terrain.districtAt(x, z, r + 10)) return true;
    const q = region.net.roadAt(x, z, 60);
    if (!q) return false;
    const road = region.net.roads[q.r]!;
    return q.d < road.hw + road.sidewalk + SHOULDER_FLAT + r + 6;
  };
  const favelaStats = t("comunidades", () => buildFavela(kit, favela, terrainMat, avoid));
  const roads = t("estradas", () => buildEstradas(kit, region));
  const lots = t("bairros (dados)", () => createDistrictLots(region.net, layout.seed));
  const bairros = t("bairros", () => buildBairros(kit, region, lots));
  t("luzes", () => kit.cityLights.build());

  // limites invisíveis da área jogável: só em volta da região inteira. A
  // cidade, as comunidades e o mar se emendam com o relevo e as estradas novas.
  const s = layout.strips;
  const L = ORLA_HALF_LENGTH;
  const wall = (x0: number, x1: number, z0: number, z1: number) =>
    collision.addBox(new Vector3((x0 + x1) / 2, 180, (z0 + z1) / 2), new Vector3(Math.max(1, x1 - x0), 440, Math.max(1, z1 - z0)));
  const A = MAP_LIMITS;
  wall(A.x0 - 1, A.x0, SEA_LIMIT_Z - 5, A.z1 + 1);
  wall(A.x1, A.x1 + 1, SEA_LIMIT_Z - 5, A.z1 + 1);
  wall(A.x0, A.x1, A.z1, A.z1 + 1);
  // o mar é aberto: dá para nadar até a boia de limite, bem longe da praia
  wall(A.x0, A.x1, SEA_LIMIT_Z - 1, SEA_LIMIT_Z);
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
    region,
    regionStats: { ...roads, reliefTriangles: kit.reliefStats.triangles, reliefMeshes: kit.reliefStats.meshes },
    bairros,
    update(dt: number) {
      time += dt;
      for (const u of kit.updaters) u(dt, time);
    },
    setDaylight(day: number) {
      for (const h of kit.lightingHooks) h(day);
    },
  };
}
