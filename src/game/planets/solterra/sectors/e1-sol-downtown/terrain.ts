import type { PlanetTerrainSpec } from '../../../../world/PlanetTerrain';

export const E1_WATER_Y = -1.2;
export const E1_TERRACE_HEIGHT = 4.0;
export const E1_PLAY_RADIUS = 132;

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Single-source-of-truth continuous heightmap for Sector E1: Sol Downtown.
 * Coordinates are local to E1.center (0, 0) === planet world (0, -600).
 * - Downtown core: flat plateau at y = 0.0
 * - NW Sunlit Terrace Rise: smooth +4.0m climb along Terrace Lane
 * - SW Aurelia Bay shoreline: sculpted drop to vibrant turquoise water
 * - Outer coastline beyond ~120m slopes gently to the surrounding bay
 */
export function getE1Height(x: number, z: number): number {
  let y = 0;

  // NW Sunlit Terrace Rise (+4.0m plateau supporting Hero's Terrace Home)
  const inTerraceX = smoothstep(-34, -46, x) * (1 - smoothstep(-94, -108, x));
  const inTerraceZ = smoothstep(-33, -48, z) * (1 - smoothstep(-80, -94, z));
  y = Math.max(y, E1_TERRACE_HEIGHT * inTerraceX * inTerraceZ);

  // Smooth walkable ramp for Terrace Lane climbing from Clockwork Ave (-34..-48)
  const rampX = smoothstep(-34, -46, x);
  const rampZBand = smoothstep(-51, -46, z) * (1 - smoothstep(-41, -36, z));
  if (x <= -34 && x >= -48 && rampZBand > 0) {
    y = Math.max(y, E1_TERRACE_HEIGHT * rampX * rampZBand);
  }

  // SW Aurelia Bay cove sculpting
  const bayDx = (x + 96) / 48;
  const bayDz = (z - 72) / 44;
  const bayDist = Math.hypot(bayDx, bayDz);
  if (bayDist < 1.25) {
    const carve = (1 - smoothstep(0.55, 1.18, bayDist)) * 3.4;
    y -= carve;
  }

  // Gentle outer coastal drop-off around the city island
  const edgeDist = Math.hypot(x / 138, z / 118);
  if (edgeDist > 0.92) {
    y -= smoothstep(0.92, 1.22, edgeDist) * 3.8;
  }

  return y;
}

export const e1TerrainSpec: PlanetTerrainSpec = {
  size: 320,
  segments: 128,
  playRadius: E1_PLAY_RADIUS,
  getHeight: getE1Height,
  getVertexColor: (_x, _z, y, out) => {
    if (y < E1_WATER_Y + 0.35) out.setHex(0xeed9a6); // Warm golden beach sand
    else if (y > 2.2) out.setHex(0x8cc87c); // Bright sunlit terrace grass
    else out.setHex(0x7cb86e); // Lush warm meadow lawn framing city blocks
  },
  getMapColor: (_x, _z, y) => {
    if (y < E1_WATER_Y) return '#22B8CF';
    if (y < E1_WATER_Y + 0.35) return '#EED9A6';
    if (y > 2.2) return '#8CC87C';
    return '#7CB86E';
  },
  water: {
    y: E1_WATER_Y,
    color: 0x22b8cf,
    opacity: 0.9,
    roughness: 0.16,
    metalness: 0.04,
  },
};
