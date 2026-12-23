import * as THREE from 'three';
import { mix, smoothstep, type PlanetTerrainSpec } from '../../world/PlanetTerrain';

export const SOLTERRA_SIZE = 240;
export const SOLTERRA_HALF = SOLTERRA_SIZE * 0.5;
export const SOLTERRA_PLAY_RADIUS = 94;
export const BEACON_BAY_WATER_Y = -0.65;

/**
 * Key Beacon Bay district centers (single source of truth for terrain, props, NPCs & map).
 */
export const SOLTERRA_POIS = {
  promenade: { x: 0, z: 0, r: 16 },
  launchpad: { x: -32, z: 8, r: 13 },
  gearYard: { x: -26, z: -24, r: 13 },
  relicGarden: { x: 34, z: 8, r: 15 },
  botDock: { x: 0, z: 42, r: 12 },
  observatory: { x: 38, z: -42, r: 15 },
} as const;

/** Smooth walkway factor connecting Horizon Promenade to every district. */
export function getSolterraRoadFactor(x: number, z: number): number {
  let d = 999;

  // Promenade (0,0) -> Launchpad Zero (-32, 8)
  if (x <= 4 && x >= -36) {
    const t = Math.max(0, Math.min(1, -x / 32));
    const rz = mix(0, 8, t);
    d = Math.min(d, Math.abs(z - rz));
  }
  // Promenade (0,0) -> Gear-Yard (-26, -24)
  if (x <= 4 && x >= -30 && z <= 4 && z >= -28) {
    const vx = -26;
    const vz = -24;
    const lenSq = vx * vx + vz * vz;
    const t = Math.max(0, Math.min(1, (x * vx + z * vz) / lenSq));
    d = Math.min(d, Math.hypot(x - vx * t, z - vz * t));
  }
  // Promenade (0,0) -> Relic Garden (34, 8)
  if (x >= -4 && x <= 38) {
    const t = Math.max(0, Math.min(1, x / 34));
    const rz = mix(0, 8, t);
    d = Math.min(d, Math.abs(z - rz));
  }
  // Promenade (0,0) -> Bot-Dock Pier (0, 32)
  if (z >= -2 && z <= 36) {
    d = Math.min(d, Math.abs(x));
  }
  // Promenade (0,0) -> Observatory base (38, -42)
  if (x >= -4 && x <= 42 && z <= 4 && z >= -46) {
    const vx = 38;
    const vz = -42;
    const lenSq = vx * vx + vz * vz;
    const t = Math.max(0, Math.min(1, (x * vx + z * vz) / lenSq));
    d = Math.min(d, Math.hypot(x - vx * t, z - vz * t));
  }

  return 1 - smoothstep(2.0, 4.0, d);
}

/**
 * Single source of truth heightmap for Solterra — Beacon Bay (`240×240`).
 */
export function getSolterraHeight(x: number, z: number): number {
  // 1. Gentle terraced coastal lawn undulation
  let h =
    Math.sin(x * 0.048) * Math.cos(z * 0.046) * 0.85 +
    Math.sin(x * 0.025 + 0.7) * Math.sin(z * 0.028) * 0.95;

  // 2. Smooth central Horizon Promenade (0, 0)
  const dProm = Math.hypot(x, z);
  h = mix(h, 0.0, 1 - smoothstep(14, 24, dProm));

  // 3. Flat Launchpad Zero (-32, 8)
  const dPad = Math.hypot(x + 32, z - 8);
  h = mix(h, 0.05, 1 - smoothstep(11, 20, dPad));

  // 4. Slightly sunken Gear-Yard & Holo-Arena (-26, -24)
  const dGear = Math.hypot(x + 26, z + 24);
  h = mix(h, -0.35, 1 - smoothstep(10, 17, dGear));

  // 5. Elevated botanical Old-Earth Relic Garden (34, 8)
  const dGarden = Math.hypot(x - 34, z - 8);
  h = mix(h, 0.35, 1 - smoothstep(13, 23, dGarden));

  // 6. Dramatic cliffside Skyglass Observatory (38, -42)
  const dObs = Math.hypot(x - 38, z + 42);
  const obsHill = (1 - smoothstep(12, 34, dObs)) * 8.6;
  h += obsHill;
  // Flatten summit terrace for dome + balcony
  const obsFlat = 1 - smoothstep(10, 15, dObs);
  h = mix(h, 8.6, obsFlat);

  // 7. Sparkling Beacon Bay ocean along the southern coastline (z > 29)
  const shoreCurve = 29 + Math.sin(x * 0.045) * 4.5 + Math.cos(x * 0.025) * 3.0;
  if (z > shoreCurve - 6) {
    const seaT = smoothstep(shoreCurve - 4, shoreCurve + 10, z);
    h = mix(h, -2.1, seaT);
  }

  // 8. Dramatic coastal cliffside rim along North / West / East edges (open ocean to South!)
  const dist = Math.hypot(x, z);
  if (dist > SOLTERRA_PLAY_RADIUS - 10 && z < 26) {
    const rimT = smoothstep(SOLTERRA_PLAY_RADIUS - 10, SOLTERRA_HALF - 4, dist);
    const oceanFade = 1 - smoothstep(10, 28, z);
    const ridgeNoise =
      0.72 +
      0.28 * Math.sin(Math.atan2(z, x) * 8.0 + dist * 0.06) +
      0.14 * Math.cos(Math.atan2(z, x) * 14.0);
    h += rimT * rimT * 24.0 * ridgeNoise * oceanFade;
  }

  return h;
}

const cLawn = new THREE.Color(0x4ea66e);
const cLawnLight = new THREE.Color(0x6ec07e);
const cPlaza = new THREE.Color(0xeef0e8);
const cPlazaTrim = new THREE.Color(0xd9d6ca);
const cSand = new THREE.Color(0xeadbb8);
const cSeaBed = new THREE.Color(0x2d7e92);
const cCliff = new THREE.Color(0x8899a4);
const cPeak = new THREE.Color(0xe4ecf0);
const cArena = new THREE.Color(0xdbe3e8);

export const solterraTerrainSpec: PlanetTerrainSpec = {
  size: SOLTERRA_SIZE,
  playRadius: SOLTERRA_PLAY_RADIUS,
  segments: 128,
  water: {
    y: BEACON_BAY_WATER_Y,
    color: 0x1eaed1,
    opacity: 0.78,
    roughness: 0.16,
    metalness: 0.2,
  },
  getHeight: getSolterraHeight,
  getRoadFactor: getSolterraRoadFactor,
  isClearForScatter(x, z, y) {
    if (y < BEACON_BAY_WATER_Y + 0.55) return false;
    if (getSolterraRoadFactor(x, z) > 0.18) return false;
    if (Math.hypot(x, z) < 18) return false;
    if (Math.hypot(x + 32, z - 8) < 15) return false;
    if (Math.hypot(x + 26, z + 24) < 15) return false;
    if (Math.hypot(x - 34, z - 8) < 16) return false;
    if (Math.hypot(x - 38, z + 42) < 17) return false;
    if (Math.abs(x) < 10 && z > 20 && z < 60) return false;
    return true;
  },
  getVertexColor(x, z, y, out) {
    // Base manicured coastal park lawn
    const n = 0.5 + 0.5 * Math.sin(x * 0.08 + 0.4) * Math.cos(z * 0.075 - 0.3);
    out.copy(cLawn).lerp(cLawnLight, n * 0.65);

    // Sandy Beacon Bay shoreline & seabed
    if (y < BEACON_BAY_WATER_Y + 0.9) {
      const sandT = 1 - smoothstep(BEACON_BAY_WATER_Y - 0.1, BEACON_BAY_WATER_Y + 0.9, y);
      out.lerp(cSand, sandT * 0.88);
    }
    if (y < BEACON_BAY_WATER_Y - 0.05) {
      const bedT = smoothstep(BEACON_BAY_WATER_Y - 0.05, BEACON_BAY_WATER_Y - 1.3, y);
      out.lerp(cSeaBed, bedT);
    }

    // Ivory-and-slate terraced promenades & roads
    const road = getSolterraRoadFactor(x, z);
    if (road > 0.01 && y > BEACON_BAY_WATER_Y + 0.15) {
      out.lerp(cPlaza, road * 0.88);
    }

    // Central Horizon Promenade plaza floor
    const dProm = Math.hypot(x, z);
    if (dProm < 15.5) {
      out.lerp(cPlaza, (1 - smoothstep(11, 15.5, dProm)) * 0.92);
    }
    // Launchpad Zero deck
    const dPad = Math.hypot(x + 32, z - 8);
    if (dPad < 13.0) {
      out.lerp(cPlazaTrim, (1 - smoothstep(9.5, 13.0, dPad)) * 0.92);
    }
    // Gear-Yard Arena courtyard floor
    const dGear = Math.hypot(x + 26, z + 24);
    if (dGear < 12.0) {
      out.lerp(cArena, (1 - smoothstep(9.5, 12.0, dGear)) * 0.95);
    }
    // Skyglass Observatory summit terrace
    const dObs = Math.hypot(x - 38, z + 42);
    if (dObs < 13.5 && y > 7.5) {
      out.lerp(cPlaza, (1 - smoothstep(10.0, 13.5, dObs)) * 0.88);
    }

    // Coastal cliffside rim blending
    if (y > 9.5) {
      const cliffT = smoothstep(9.5, 16.5, y);
      out.lerp(cCliff, cliffT * 0.78);
    }
    if (y > 18.0) {
      const peakT = smoothstep(18.0, 23.0, y);
      out.lerp(cPeak, peakT * 0.72);
    }
  },
  getMapColor(x, z, y) {
    if (y < BEACON_BAY_WATER_Y + 0.05) return '#1fa6c9';
    if (Math.hypot(x, z) < 15) return '#eceee7';
    if (Math.hypot(x + 32, z - 8) < 12) return '#dcd8cb';
    if (Math.hypot(x + 26, z + 24) < 11.5) return '#cddbe3';
    if (Math.hypot(x - 38, z + 42) < 13) return '#f0efe8';
    if (getSolterraRoadFactor(x, z) > 0.3) return '#e5e7df';
    if (y > 10.0) return '#8d9ca6';
    if (y > 5.0) return '#60a875';
    return '#4ca66d';
  },
};
