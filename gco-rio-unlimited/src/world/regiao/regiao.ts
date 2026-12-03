import { type OrlaLayout, createHillHeight } from "../orla/layout";
import { type RegionNetwork, buildRegionNetwork } from "./rede";
import { type RegionTerrain, createRegionTerrain } from "./terreno";

/**
 * Região em volta da cidade (função pura): relevo, estradas e bairros novos.
 * `height` é o relevo final (com os cortes e aterros das estradas); nas
 * comunidades e na cidade ele é o mesmo morro de antes.
 */
export interface Region {
  terrain: RegionTerrain;
  net: RegionNetwork;
  height(x: number, z: number): number;
}

export function createRegion(layout: OrlaLayout): Region {
  const hill = createHillHeight(layout.seed, layout.cityEnd);
  const terrain = createRegionTerrain(hill, layout.seed);
  const net = buildRegionNetwork(terrain);
  return { terrain, net, height: net.height };
}
