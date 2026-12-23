import type * as THREE from 'three';
import type { LevelDefinition } from '../../core/types';
import type { LevelHooks, LoadedLevel } from '../../world/LevelLoader';
import type { PlanetTerrainSpec } from '../world/PlanetTerrain';
import { homePlanetConfig } from './home-planet/planet.config';
import { homePlanetHooks } from './home-planet/planet.hooks';
import { solterraTerrainSpec } from './home-planet/planet.terrain';
import { buildSolterraPlanet } from './home-planet/planet.builder';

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
    config: homePlanetConfig,
    hooks: homePlanetHooks,
    terrain: solterraTerrainSpec,
    build: buildSolterraPlanet,
  },
};
