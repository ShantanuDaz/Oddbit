import type * as THREE from 'three';
import type { LevelDefinition } from '../../core/types';
import type { LevelHooks, LoadedLevel } from '../world/LoreTablet';
import type { PlanetTerrainSpec } from '../world/PlanetTerrain';
import { homePlanetHooks } from './home-planet/planet.hooks';
import { buildSolterraE1, solterraE1Config } from './solterra/solterra.builder';
import { e1TerrainSpec } from './solterra/sectors/e1-sol-downtown/terrain';

export interface PlanetEntry {
  id: string;
  config: LevelDefinition;
  hooks: LevelHooks;
  terrain?: PlanetTerrainSpec;
  build?: (def: LevelDefinition, parent: THREE.Group) => LoadedLevel;
}

export const PLANET_REGISTRY: Record<string, PlanetEntry> = {
  '00_home_planet': {
    id: '00_home_planet',
    config: solterraE1Config,
    hooks: homePlanetHooks,
    terrain: e1TerrainSpec,
    build: buildSolterraE1,
  },
};
