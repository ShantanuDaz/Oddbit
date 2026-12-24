import type { LevelHooks } from '../../world/LoreTablet';
import { solterraLiveRefs } from './planet.builder';

/**
 * Live Solterra animations:
 * - Spinning holographic Star-Map Orrery beside Launchpad Zero
 * - Rotating Holo-Earth Globe above Horizon Promenade fountain
 * - Rotating Vintage Red Bicycle turntable inside the Relic Garden gazebo
 * - Slowly turning Skyglass Observatory crown light-ring
 * (Holo-Ball physics are driven live by `InteractiveToysSystem`.)
 */
export const homePlanetHooks: LevelHooks = {
  onUpdate(dt, elapsed, _level, extras) {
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
    if (solterraLiveRefs.homeBeaconMat) {
      solterraLiveRefs.homeBeaconMat.emissiveIntensity = 1.0 + 0.55 * Math.sin(elapsed * 3.0);
    }
    if (extras) {
      solterraLiveRefs.funHouse?.update(dt, elapsed, extras.particles, extras.audio);
      solterraLiveRefs.hunting?.update(dt, elapsed, extras.hero, extras.particles, extras.audio);
    }
  },
};
