import type { LevelHooks } from '../../../world/LevelLoader';
import { solterraLiveRefs } from './planet.builder';

/**
 * Live Solterra animations:
 * - Spinning holographic Star-Map Orrery beside Launchpad Zero
 * - Rotating Holo-Earth Globe above Horizon Promenade fountain
 * - Rotating Vintage Red Bicycle turntable inside the Relic Garden gazebo
 * - Slowly turning Skyglass Observatory crown light-ring
 * - Gentle hovering Holo-Ball bob in the central plaza
 */
export const homePlanetHooks: LevelHooks = {
  onUpdate(dt, elapsed) {
    if (solterraLiveRefs.orrerySpin) {
      solterraLiveRefs.orrerySpin.rotation.y += dt * 0.48;
    }
    if (solterraLiveRefs.holoGlobe) {
      solterraLiveRefs.holoGlobe.rotation.y += dt * 0.36;
    }
    if (solterraLiveRefs.bikeTurntable) {
      solterraLiveRefs.bikeTurntable.rotation.y += dt * 0.42;
    }
    if (solterraLiveRefs.observatoryRing) {
      solterraLiveRefs.observatoryRing.rotation.y += dt * 0.25;
    }
    if (solterraLiveRefs.holoBall) {
      solterraLiveRefs.holoBall.position.y = Math.abs(Math.sin(elapsed * 1.4)) * 0.35;
      solterraLiveRefs.holoBall.rotation.y += dt * 0.35;
    }
  },
};
