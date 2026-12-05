import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import type { Scene } from "@babylonjs/core/scene";
import type { StaticCollision } from "../../physics/Physics";
import type { QualityProfile } from "../../render/quality";
import type { TextureLibrary } from "../../render/TextureLibrary";
import type { LoadTimer } from "../../core/LoadTimer";
import type { OrlaLayout } from "./layout";
import { type Region, createRegion } from "../regiao/regiao";
import { MAP_LIMITS } from "../regiao/plano";
import { SHOULDER_FLAT } from "../regiao/rede";
import { type BuiltRoads, buildEstradas } from "../regiao/buildEstradas";
import { type Lot, createDistrictLots, postoFromLot } from "../regiao/bairros";
import { createRoadLights } from "../regiao/postes";
import { type BuiltBairros, buildBairros } from "../regiao/buildBairros";
import { type FavelaLayout, createFavelaLayout } from "../favela/layout";
import { type BuiltFavela, buildFavela } from "../favela/buildFavela";
import { type BuiltPoints, buildFactionPoints } from "../favela/buildPoints";
import { createFactionPoints } from "../favela/points";
import { OrlaKit } from "./kit";
import type { CityLights } from "./cityLights";
import { buildMarina } from "../../sea/buildMarina";
import { buildGround } from "./ground";
import { buildWater } from "./water";
import { SEA_LIMIT_Z, setSeabed } from "./sea";
import { buildNature } from "./nature";
import { buildBuildings } from "./buildings";
import { type KioskAnchor, buildProps } from "./props";
import { createPlaces } from "../places/places";
import { type CityVariety, cityCivicLots, cityLotsAsDistrictLots, diversifyCity } from "./variedade";
import { type CivicSite, civicSites } from "../civico/civico";
import { type BuiltCivico, buildCivico } from "../civico/buildCivico";
import { buildPostos } from "./posto";
import { type PlacesWorld, buildPlaces } from "../places/buildPlaces";
import { type Counter, createCounters } from "../balcoes/balcoes";
import { PRAIA } from "./praia";
import { LightGlows, glowRanges } from "../../render/lightGlows";
import { WEATHER_UNIFORMS } from "../../render/weatherMaterials";

export type { KioskAnchor };

export interface BuiltOrla {
  kiosks: KioskAnchor[];
  shadowCasters: AbstractMesh[];
  update(dt: number): void;
  /** 0 = noite, 1 = dia: acende janelas, vitrines, letreiros e postes. */
  setDaylight(day: number): void;
  stats: { meshes: number; buildings: number; colliders: number };
  /** Luzes da cidade: quantas existem, se são de verdade e quantas estão acesas agora. */
  lights: { readonly count: number; readonly real: boolean; readonly active: number; readonly activeIndoor: number; readonly nightLevel: number; addMoving: CityLights["addMoving"] };
  /** Brilho no ar dos postes (halo e facho, v0.29.0). */
  glows: LightGlows;
  /** Comunidades nas laterais (relevo, caminhos e casas). */
  favela: FavelaLayout;
  favelaStats: BuiltFavela;
  /** Pontos de facção nas comunidades (v0.21.0). */
  factionPoints: BuiltPoints;
  /** Lojas, bancos, bares, garagens e oficinas onde se entra. */
  places: PlacesWorld;
  /** Região em volta da cidade: relevo, estradas, via expressa e bairros novos. */
  region: Region;
  regionStats: BuiltRoads & { reliefTriangles: number; reliefMeshes: number; roadLights: number };
  /** Prédios, cais e árvores dos bairros novos. */
  bairros: BuiltBairros;
  /** Lotes dos bairros novos (dados): testes e mapa. */
  districtLots: readonly Lot[];
  /** Balcões (v0.17.0): lojas de balcão dos bairros, caixas eletrônicos e ambulantes. */
  counters: readonly Counter[];
  /** Variedade dos prédios da cidade: torres, sobrados, casas, galpões, igreja, postos e jardins. */
  variety: CityVariety;
  /** Hospitais, delegacias e o presídio (v0.11.0). */
  civic: CivicSite[];
  civicStats: BuiltCivico;
  /** Pedaços desenhados conforme a distância: quantos estão completos, simplificados e escondidos agora. */
  chunks(): { chunks: number; full: number; simple: number; hidden: number };
}

/** Constrói toda a orla a partir do layout de dados, módulo por módulo. */
export function buildOrla(scene: Scene, layout: OrlaLayout, collision: StaticCollision, profile: QualityProfile, textures: TextureLibrary, timer?: LoadTimer): BuiltOrla {
  const kit = new OrlaKit(scene, layout, collision, profile, textures);
  const t = <T>(name: string, fn: () => T): T => (timer ? timer.measure(name, fn) : fn());
  // dados da cidade: as lojas primeiro (ficam como estão), depois a variedade dos outros lotes
  const placeSpecs = t("estabelecimentos (dados)", () => createPlaces(layout));
  const variety = t("variedade (dados)", () => diversifyCity(layout, new Set(placeSpecs.map((p) => p.buildingId))));
  // a esquina do posto é aberta para a rua transversal (sem o muro da ponta do quarteirão)
  const openings = variety.postos.map((p) => ({ x: p.corner === -1 ? p.rect.x0 + 0.15 : p.rect.x1 - 0.15, z0: p.rect.z0, z1: p.rect.z1 }));
  const mats = t("chão", () => buildGround(kit, openings));
  t("mar", () => buildWater(kit));
  // região em volta (relevo, estradas, bairros); as comunidades usam o mesmo relevo
  const region = t("região (dados)", () => createRegion(layout));
  const favela = t("comunidades (dados)", () => createFavelaLayout(layout, region.height));
  setSeabed(region.height);
  const terrainMat = t("natureza", () => buildNature(kit, favela, region));
  t("prédios", () => buildBuildings(kit, placeSpecs, variety.buildings));
  // lotes dos bairros novos: o posto de estrada entra junto com os postos da cidade
  const lots = t("bairros (dados)", () => createDistrictLots(region.net, layout.seed));
  lots.filter((l) => l.kind === "posto").forEach((l, i) => variety.postos.push(postoFromLot(l, i)));
  t("postos", () => buildPostos(kit, variety.postos));
  const places = t("estabelecimentos", () => buildPlaces(kit, placeSpecs));
  // postes da cidade e das vias novas (ruas dos bairros e via expressa)
  const roadPoles = createRoadLights(region.net);
  const kiosks = t("objetos", () => buildProps(kit, mats, roadPoles));
  // casinhas de cenário: fora das estradas (asfalto, acostamento e talude) e dos bairros novos
  const avoid = (x: number, z: number, r: number) => {
    if (region.terrain.districtAt(x, z, r + 10)) return true;
    const q = region.net.roadAt(x, z, 60);
    if (!q) return false;
    const road = region.net.roads[q.r]!;
    return q.d < road.hw + road.sidewalk + SHOULDER_FLAT + r + 6;
  };
  // pontos de facção (v0.21.0): sem poste em cima da barricada
  const factionSpecs = t("pontos de facção (dados)", () => createFactionPoints(favela));
  const favelaStats = t("comunidades", () => buildFavela(kit, favela, terrainMat, avoid, factionSpecs.map((q) => ({ x: q.x, z: q.z, r: 6.5 }))));
  const factionPoints = t("pontos de facção", () => buildFactionPoints(kit, favela, factionSpecs));
  const roads = t("estradas", () => buildEstradas(kit, region));
  // os sobrados, casas, galpões e a igreja da cidade usam os mesmos construtores dos bairros
  // comércio de balcão (v0.17.0): lojas dos bairros, caixas 24h e ambulantes (dados)
  const counters = t("balcões (dados)", () => createCounters(layout, region.net, lots, placeSpecs, roadPoles));
  const bairros = t("bairros", () => buildBairros(kit, region, [...lots, ...cityLotsAsDistrictLots(variety.lots)], counters));
  // hospitais, delegacias e o presídio: os dos bairros e os da cidade
  // marina do Cais (v0.24.0): píer de madeira saindo do cais do porto, com os barcos amarrados
  if (Number.isFinite(bairros.quayY)) t("marina", () => buildMarina(kit, bairros.quayY));
  const civic = civicSites([...lots, ...cityCivicLots(layout, variety.civic)]);
  const civicStats = t("prédios públicos", () => buildCivico(kit, civic));
  t("luzes", () => kit.cityLights.build());
  // brilho no ar dos postes (halo e facho), em todos os perfis
  const glows = t("brilho das luzes", () => new LightGlows(scene, kit.cityLights.glowPoints(), glowRanges(profile.level, profile.viewDistance)));
  kit.lightingHooks.push((day) => glows.setNight(Math.max(0, 1 - day * 1.8)));
  kit.updaters.push(() => glows.update(Math.max(WEATHER_UNIFORMS.rain, WEATHER_UNIFORMS.wet * 0.7), scene.fogDensity));

  // limites invisíveis da área jogável: só em volta da região inteira. A
  // cidade, as comunidades e o mar se emendam com o relevo e as estradas novas.
  const s = layout.strips;
  const wall = (x0: number, x1: number, z0: number, z1: number) =>
    collision.addBox(new Vector3((x0 + x1) / 2, 180, (z0 + z1) / 2), new Vector3(Math.max(1, x1 - x0), 440, Math.max(1, z1 - z0)));
  const A = MAP_LIMITS;
  wall(A.x0 - 1, A.x0, SEA_LIMIT_Z - 5, A.z1 + 1);
  wall(A.x1, A.x1 + 1, SEA_LIMIT_Z - 5, A.z1 + 1);
  wall(A.x0, A.x1, A.z1, A.z1 + 1);
  // o mar é aberto: dá para nadar até a boia de limite, bem longe da praia
  wall(A.x0, A.x1, SEA_LIMIT_Z - 1, SEA_LIMIT_Z);
  // carro não entra no mar (a pessoa entra): parede só para veículos na beira d'água
  collision.addVehicleBarrier(new Vector3(0, 2, s.waterEdge - 3), new Vector3(2 * PRAIA.half, 8, 1));
  // a colisão é criada depois, quando a física terminar de carregar
  t("mescla", () => kit.finalize());

  let time = 0;
  return {
    kiosks,
    shadowCasters: kit.casters,
    stats: { meshes: kit.statics.length, buildings: variety.buildings.length + variety.lots.length + variety.postos.length + variety.civic.length, colliders: collision.count },
    lights: kit.cityLights,
    glows,
    favela,
    favelaStats,
    factionPoints,
    places,
    region,
    regionStats: { ...roads, reliefTriangles: kit.reliefStats.triangles, reliefMeshes: kit.reliefStats.meshes, roadLights: roadPoles.length },
    bairros,
    districtLots: lots,
    counters,
    variety,
    civic,
    civicStats,
    chunks: () => kit.chunks.stats(),
    update(dt: number) {
      time += dt;
      for (const u of kit.updaters) u(dt, time);
    },
    setDaylight(day: number) {
      for (const h of kit.lightingHooks) h(day);
    },
  };
}
