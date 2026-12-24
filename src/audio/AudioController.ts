import { distSqXZ } from '../core/Physics';
import type { BridgeDef } from '../core/types';
import type { Hero } from '../entities/Hero';
import type { LoadedLevel } from '../game/world/LoreTablet';
import type { SoundSynth } from './SoundSynth';

/**
 * Peaceful woodland nature soundscape scheduler:
 * - No continuous music loops, arpeggios, pads, or sonar pings
 * - Gentle 12-25s breeze swells
 * - Sparse distant birdsong (5-14s randomized cooldown)
 * - Proximity stream trickle within 4 units of water
 * Zero per-frame allocations inside update(dt).
 */
export class AudioController {
  private readonly synth: SoundSynth;
  private breezeCooldown = 6.0;
  private birdCooldown = 3.5;
  private prevActivePlates = 0;

  constructor(synth: SoundSynth) {
    this.synth = synth;
  }

  public resetLevelState(): void {
    this.prevActivePlates = 0;
  }

  public update(
    dt: number,
    elapsed: number,
    hero: Hero,
    level: LoadedLevel,
    bridges: BridgeDef[],
    _echoPos?: { x: number; z: number }
  ): void {
    if (!this.synth.isReady()) return;

    this.synth.startAmbientBed();

    // Plate activation acoustic chime
    let activePlates = 0;
    for (let i = 0; i < level.symmetryPlates.length; i++) {
      if (level.symmetryPlates[i].active) activePlates += 1;
    }
    if (activePlates > this.prevActivePlates) {
      this.synth.playMedallionTone(activePlates);
    }
    this.prevActivePlates = activePlates;

    // 1. Dynamic breathing breeze swell every 12-25s, subtly synced with tree sway
    this.breezeCooldown -= dt;
    if (this.breezeCooldown <= 0 && Math.sin(elapsed * 1.35) > 0.2) {
      this.breezeCooldown = 12 + Math.random() * 13;
      this.synth.triggerBreezeSwell(4.5 + Math.random() * 2.5);
    }

    // 2. Sparse, distant woodland birdsong once every 5-14s (never overlapping)
    this.birdCooldown -= dt;
    if (this.birdCooldown <= 0) {
      this.birdCooldown = 5 + Math.random() * 9;
      this.synth.playDistantBirdCall();
    }

    // 3. Proximity stream murmur: fades in within 4 units of a water canal/stream, 0 away
    let minStreamDistSq = Infinity;
    for (let i = 0; i < bridges.length; i++) {
      const b = bridges[i];
      const streamZ = (b.from.z + b.to.z) * 0.5;
      const streamX = (b.from.x + b.to.x) * 0.5;
      const clampedX = Math.max(streamX - 13, Math.min(hero.pos.x, streamX + 13));
      const dSq = distSqXZ(hero.pos.x, hero.pos.z, clampedX, streamZ);
      if (dSq < minStreamDistSq) minStreamDistSq = dSq;
    }

    if (minStreamDistSq < 16) {
      // Within 4 units -> smooth fade in (0..1)
      const prox = Math.max(0, 1 - Math.sqrt(minStreamDistSq) / 4);
      this.synth.setStreamProximity(prox);
    } else {
      this.synth.setStreamProximity(0);
    }

    // 4. Coastal ocean surf wash on planets with a water plane (zero allocations)
    if (level.waterY !== undefined && level.terrainHeightFn) {
      const hFn = level.terrainHeightFn;
      const wY = level.waterY;
      const hx = hero.pos.x;
      const hz = hero.pos.z;
      const minElevDiff = hero.pos.y - wY;
      let surfProx = 0;

      if (minElevDiff < 4.5) {
        const elevFactor = Math.max(0, 1 - Math.max(0, minElevDiff) / 4.5);
        // Sample 4 cardinal offsets at 10m and 22m to detect nearby shoreline/open water
        const nearWet =
          hFn(hx + 10, hz) <= wY + 0.3 ||
          hFn(hx - 10, hz) <= wY + 0.3 ||
          hFn(hx, hz + 10) <= wY + 0.3 ||
          hFn(hx, hz - 10) <= wY + 0.3;
        const farWet =
          hFn(hx + 24, hz) <= wY + 0.3 ||
          hFn(hx - 24, hz) <= wY + 0.3 ||
          hFn(hx, hz + 24) <= wY + 0.3 ||
          hFn(hx, hz - 24) <= wY + 0.3;
        const onPierOrShore = minElevDiff < 1.6 && hFn(hx, hz) >= wY - 0.1;

        if (nearWet || (onPierOrShore && farWet)) {
          surfProx = Math.max(0.55, elevFactor);
        } else if (farWet) {
          surfProx = elevFactor * 0.45;
        }
      }
      this.synth.setOceanProximity(surfProx);
    } else {
      this.synth.setOceanProximity(0);
    }
  }
}
