import type { PlatformRuntime } from '../core/Physics';
import type { WalkableZone } from '../core/types';
import type { Bird } from './Bird';
import type { Hero } from './Hero';
import type { Wildlife } from './Wildlife';

/**
 * Coordinates Hero, Wildlife, and Birds.
 */
export class EntityManager {
  public updateWildlife(
    dt: number,
    wildlife: Wildlife[],
    platforms: PlatformRuntime[] = [],
    walkableZones: WalkableZone[] = [],
    terrainHeightFn?: (x: number, z: number) => number
  ): void {
    for (let i = 0; i < wildlife.length; i++) {
      wildlife[i].update(dt, platforms, walkableZones, terrainHeightFn);
    }
  }

  public updateBirds(
    dt: number,
    hero: Hero,
    birds: Bird[],
    platforms: PlatformRuntime[] = []
  ): void {
    for (let i = 0; i < birds.length; i++) {
      birds[i].update(dt, hero.pos.x, hero.pos.z, platforms);
    }
  }
}
