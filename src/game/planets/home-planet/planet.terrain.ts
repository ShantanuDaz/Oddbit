import * as THREE from 'three';
import { mix, smoothstep, type PlanetTerrainSpec } from '../../world/PlanetTerrain';

export const SOLTERRA_SIZE = 460;
export const SOLTERRA_HALF = SOLTERRA_SIZE * 0.5;
export const SOLTERRA_PLAY_RADIUS = 190;
export const BEACON_BAY_WATER_Y = -0.65;
export const PIER_DECK_Y = 0.5; // 1.15m cleanly above BEACON_BAY_WATER_Y

export const PIER_BOUNDS = {
  minX: 84,
  maxX: 142,
  centerZ: 18,
  halfWidthZ: 5.8,
} as const;

/**
 * Key Beacon Bay district centers (single source of truth for terrain, props, NPCs & map).
 */
export const SOLTERRA_POIS = {
  promenade: { x: 0, z: 0, r: 22 },
  launchpad: { x: -24, z: 68, r: 20 },
  playerHome: { x: -42, z: 28, r: 13 },
  market: { x: 34, z: 38, r: 14 },
  city: { x: 46, z: 42, r: 30 },
  funHouse: { x: 46, z: 73, r: 14 },
  beach: { x: -96, z: 32, r: 30 },
  relicGarden: { x: -78, z: -56, r: 22 },
  gearYard: { x: 74, z: -48, r: 20 },
  huntingGrounds: { x: 96, z: -64, r: 38 },
  botDock: { x: 112, z: 18, r: 16 },
  observatory: { x: 0, z: -112, r: 24 },
} as const;

function distToSegment(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number
): number {
  const vx = bx - ax;
  const vz = bz - az;
  const lenSq = vx * vx + vz * vz;
  const t = lenSq > 0 ? Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / lenSq)) : 0;
  return Math.hypot(px - (ax + vx * t), pz - (az + vz * t));
}

/** Smooth paved walkway factor connecting Horizon Promenade to every district. */
export function getSolterraRoadFactor(x: number, z: number): number {
  let d = 999;
  d = Math.min(d, distToSegment(x, z, 0, 10, -24, 64)); // Promenade -> Launchpad Zero
  d = Math.min(d, distToSegment(x, z, -12, 4, -76, 26)); // Promenade -> Tideglass Beach
  d = Math.min(d, distToSegment(x, z, -10, -10, -72, -52)); // Promenade -> Relic Garden
  d = Math.min(d, distToSegment(x, z, 10, -10, 68, -44)); // Promenade -> Gear-Yard
  d = Math.min(d, distToSegment(x, z, 12, 4, 88, 18)); // Promenade -> Bot-Dock Pier
  d = Math.min(d, distToSegment(x, z, 0, -12, 0, -96)); // Promenade -> Observatory Ramp
  d = Math.min(d, distToSegment(x, z, -12, 62, 12, 42)); // Launchpad Zero -> City Main Ave
  d = Math.min(d, distToSegment(x, z, 10, 42, 76, 42)); // City Main Avenue (Market Street)
  d = Math.min(d, distToSegment(x, z, 46, 20, 46, 66)); // City Cross Street
  d = Math.min(d, distToSegment(x, z, -24, 18, -42, 28)); // Promenade -> Player Home lane
  return 1 - smoothstep(2.8, 5.4, d);
}

/** Smoothly flattens a circular district plateau to `targetH` using `smoothstep`. */
export function flattenPlateau(
  rawH: number,
  x: number,
  z: number,
  cx: number,
  cz: number,
  innerR: number,
  outerR: number,
  targetH: number
): number {
  const dist = Math.hypot(x - cx, z - cz);
  if (dist >= outerR) return rawH;
  return mix(rawH, targetH, 1 - smoothstep(innerR, outerR, dist));
}

/**
 * Single source of truth heightmap for Solterra — Beacon Bay (`460×460`).
 */
export function getSolterraHeight(x: number, z: number): number {
  // 1. Broad sunlit coastal undulation
  let h =
    1.15 +
    Math.sin(x * 0.028) * Math.cos(z * 0.026) * 1.15 +
    Math.sin(x * 0.015 + 0.6) * Math.sin(z * 0.017) * 1.35;

  // 2. Flat district plateaus (buildings & plazas sit dead-level with zero floating corners)
  h = flattenPlateau(h, x, z, 0, 0, 22, 36, 1.2); // Horizon Promenade + Café Pods + Holo-Ball pitch
  h = flattenPlateau(h, x, z, -24, 68, 20, 34, 0.85); // Launchpad Zero
  h = flattenPlateau(h, x, z, -78, -56, 20, 38, 4.6); // Old-Earth Relic Garden
  h = flattenPlateau(h, x, z, 74, -48, 18, 34, 3.8); // Gear-Yard / Hunting Grounds
  h = flattenPlateau(h, x, z, -42, 28, 12, 21, 1.55); // Player's Home coastal terrace
  // Broad flat City & Market Plateau (x: 12..78, z: 18..66)
  h = flattenPlateau(h, x, z, 44, 42, 28, 40, 1.25);
  h = flattenPlateau(h, x, z, 28, 42, 16, 26, 1.25);
  h = flattenPlateau(h, x, z, 62, 42, 16, 26, 1.25);
  // Fun House boardwalk plateau at south coastal edge of city
  h = flattenPlateau(h, x, z, 46, 73, 14, 22, 1.15);

  // 3. Tall dramatic Skyglass Observatory cliff plateau (0, -112)
  const dObs = Math.hypot(x, z + 112);
  h += (1 - smoothstep(22, 62, dObs)) * 15.3;
  h = flattenPlateau(h, x, z, 0, -112, 20, 30, 16.5);

  // Smooth walkable North Ramp connecting Promenade (0,-24, y=1.2) -> Observatory (0,-92, y=16.5)
  if (z <= -16 && z >= -98 && Math.abs(x) < 14) {
    const t = Math.max(0, Math.min(1, (-z - 22) / 68));
    const rampY = mix(1.2, 16.5, smoothstep(0, 1, t));
    const rampBlend = 1 - smoothstep(5.5, 13.5, Math.abs(x));
    h = mix(h, rampY, rampBlend);
  }

  // 7. South Beacon Bay open ocean coastline (curves behind Launchpad Zero!)
  const southShore =
    88 + Math.sin(x * 0.024) * 9.0 + Math.cos(x * 0.013) * 6.0;
  if (z > southShore - 14) {
    const seaT = smoothstep(southShore - 10, southShore + 24, z);
    h = mix(h, -3.4, seaT);
  }

  // 8. West — Tideglass Beach gentle golden sand sloping into a broad shallow turquoise lagoon
  const westCurve =
    -74 + Math.sin(z * 0.028) * 9.0 + smoothstep(-25, 45, z) * -10.0;
  if (x < westCurve + 18 && z > -28) {
    const lagoonFade = smoothstep(-28, 12, z);
    const beachT = smoothstep(westCurve + 14, westCurve - 34, x);
    h = mix(h, -1.85, beachT * lagoonFade);
  }

  // 9. East — Bot-Dock coastline dropping gently into deeper bay water under the pier
  const eastShore =
    92 + Math.sin(z * 0.026) * 7.5 + smoothstep(-28, 28, z) * -4.0;
  if (x > eastShore - 12 && z > -28) {
    const eastFade = smoothstep(-28, 4, z);
    const eastT = smoothstep(eastShore - 8, eastShore + 18, x);
    h = mix(h, -3.6, eastT * eastFade);
  }

  // 10. Dramatic outer coastal cliffside rim along North / far NW / far NE edges
  const dist = Math.hypot(x, z);
  if (dist > SOLTERRA_PLAY_RADIUS - 22 && z < 35) {
    const rimT = smoothstep(SOLTERRA_PLAY_RADIUS - 22, SOLTERRA_HALF - 8, dist);
    const oceanFade = 1 - smoothstep(12, 52, z);
    const ridgeNoise =
      0.72 +
      0.28 * Math.sin(Math.atan2(z, x) * 7.0 + dist * 0.04) +
      0.14 * Math.cos(Math.atan2(z, x) * 13.0);
    h += rimT * rimT * 28.0 * ridgeNoise * oceanFade;
  }

  return h;
}

const cLawn = new THREE.Color(0x4ea66e);
const cLawnLight = new THREE.Color(0x74c680);
const cPlaza = new THREE.Color(0xf0f2eb);
const cPlazaTrim = new THREE.Color(0xded9cb);
const cSand = new THREE.Color(0xefe0b6);
const cShallow = new THREE.Color(0x3cbec9);
const cSeaBed = new THREE.Color(0x1f6e86);
const cCliff = new THREE.Color(0x889aa6);
const cPeak = new THREE.Color(0xe6eef2);
const cArena = new THREE.Color(0xd7e3ea);

export const solterraTerrainSpec: PlanetTerrainSpec = {
  size: SOLTERRA_SIZE,
  playRadius: SOLTERRA_PLAY_RADIUS,
  segments: 192,
  water: {
    y: BEACON_BAY_WATER_Y,
    color: 0x1cb2d6,
    opacity: 0.78,
    roughness: 0.14,
    metalness: 0.22,
  },
  getHeight: getSolterraHeight,
  getRoadFactor: getSolterraRoadFactor,
  isClearForScatter(x, z, y) {
    if (y < BEACON_BAY_WATER_Y + 0.65) return false;
    if (getSolterraRoadFactor(x, z) > 0.16) return false;
    if (Math.hypot(x, z) < 25) return false;
    if (Math.hypot(x + 24, z - 68) < 23) return false;
    if (Math.hypot(x + 78, z + 56) < 24) return false;
    if (Math.hypot(x - 74, z + 48) < 22) return false;
    if (Math.hypot(x, z + 112) < 26) return false;
    if (Math.hypot(x + 42, z - 28) < 13) return false; // Player Home yard
    if (x > 10 && x < 78 && z > 16 && z < 68) return false; // Dense City & Market Street
    if (Math.hypot(x - 46, z - 73) < 16) return false; // Fun House Arcade boardwalk
    if (Math.abs(x) < 12 && z < -18 && z > -98) return false;
    if (x > 74 && x < 148 && Math.abs(z - 18) < 12) return false;
    if (x < -76 && z > 6 && z < 72 && y < 1.2) return false; // Open golden beach
    return true;
  },
  getVertexColor(x, z, y, out) {
    // Base lush coastal park lawn
    const n = 0.5 + 0.5 * Math.sin(x * 0.045 + 0.4) * Math.cos(z * 0.042 - 0.3);
    out.copy(cLawn).lerp(cLawnLight, n * 0.68);

    // Golden Tideglass Beach & shoreline sand
    if (y < BEACON_BAY_WATER_Y + 1.45) {
      const sandT = 1 - smoothstep(BEACON_BAY_WATER_Y - 0.15, BEACON_BAY_WATER_Y + 1.45, y);
      out.lerp(cSand, sandT * 0.92);
    }
    if (y < BEACON_BAY_WATER_Y - 0.05) {
      const shallowT = smoothstep(BEACON_BAY_WATER_Y - 0.05, BEACON_BAY_WATER_Y - 1.1, y);
      out.lerp(cShallow, shallowT * 0.65);
      const bedT = smoothstep(BEACON_BAY_WATER_Y - 1.0, BEACON_BAY_WATER_Y - 2.6, y);
      out.lerp(cSeaBed, bedT);
    }

    // Ivory terraced promenades & roads
    const road = getSolterraRoadFactor(x, z);
    if (road > 0.01 && y > BEACON_BAY_WATER_Y + 0.2) {
      out.lerp(cPlaza, road * 0.9);
    }

    // District plazas
    const dProm = Math.hypot(x, z);
    if (dProm < 23) out.lerp(cPlaza, (1 - smoothstep(16, 23, dProm)) * 0.92);

    const dPad = Math.hypot(x + 24, z - 68);
    if (dPad < 21) out.lerp(cPlazaTrim, (1 - smoothstep(15, 21, dPad)) * 0.92);

    const dGear = Math.hypot(x - 74, z + 48);
    if (dGear < 19) out.lerp(cArena, (1 - smoothstep(14, 19, dGear)) * 0.95);

    const dHome = Math.hypot(x + 42, z - 28);
    if (dHome < 12) out.lerp(cPlazaTrim, (1 - smoothstep(8, 12, dHome)) * 0.65);

    if (x > 16 && x < 74 && z > 20 && z < 64) {
      out.lerp(cPlazaTrim, 0.36);
    }

    const dObs = Math.hypot(x, z + 112);
    if (dObs < 23 && y > 13.5) out.lerp(cPlaza, (1 - smoothstep(17, 23, dObs)) * 0.9);

    // Coastal cliffside rim blending
    if (y > 9.5) {
      const cliffT = smoothstep(9.5, 19.5, y);
      out.lerp(cCliff, cliffT * 0.72);
    }
    if (y > 22.0) {
      const peakT = smoothstep(22.0, 29.0, y);
      out.lerp(cPeak, peakT * 0.65);
    }
  },
  getMapColor(x, z, y) {
    if (x >= PIER_BOUNDS.minX && x <= PIER_BOUNDS.maxX && Math.abs(z - PIER_BOUNDS.centerZ) <= PIER_BOUNDS.halfWidthZ) {
      return '#b08963';
    }
    if (y < BEACON_BAY_WATER_Y + 0.05) return '#1fa6c9';
    if (y < BEACON_BAY_WATER_Y + 0.95) return '#e9dab2';
    if (Math.hypot(x, z) < 21) return '#eceee7';
    if (Math.hypot(x + 24, z - 68) < 19) return '#dcd8cb';
    if (Math.hypot(x - 74, z + 48) < 18) return '#cddbe3';
    if (Math.hypot(x, z + 112) < 21) return '#f0efe8';
    if (Math.hypot(x + 42, z - 28) < 10) return '#e5b869';
    if (x > 18 && x < 74 && z > 22 && z < 64) return '#cfc8bc';
    if (getSolterraRoadFactor(x, z) > 0.28) return '#e5e7df';
    if (y > 14.0) return '#8d9ca6';
    if (y > 6.0) return '#60a875';
    return '#4ca66d';
  },
};
