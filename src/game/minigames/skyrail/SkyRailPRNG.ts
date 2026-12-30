/**
 * Deterministic PRNG, smooth asymptotic speed curve, and strict per-lane
 * clearance chunk generator for Sky-Rail Rush.
 * Guarantees zero overlapping obstacles and at least 1 playable path per Z slice.
 */
export const LANE_POSITIONS = [-2.55, 0, 2.55] as const;
export const CHUNK_LENGTH = 28;
export const TRAIN_ROOF_Y = 2.45;
export const JETPACK_CRUISE_Y = 7.6;
export const LAUNCH_RUNWAY_M = 45;

export type SkyRailObstacleKind =
  | 'train_parked'
  | 'train_ramp'
  | 'train_oncoming'
  | 'hurdle'
  | 'gantry'
  | 'ramp'
  | 'boost';

export type SkyRailPowerupKind = 'magnet' | 'jetpack' | 'boots' | 'multiplier';

export interface SkyRailObstacleDef {
  lane: 0 | 1 | 2;
  kind: SkyRailObstacleKind;
  zOffset: number;
  length: number;
  oncomingSpeed?: number;
}

export interface SkyRailCoinDef {
  lane: 0 | 1 | 2;
  y: number;
  zOffset: number;
}

export interface SkyRailPowerupDef {
  lane: 0 | 1 | 2;
  kind: SkyRailPowerupKind;
  zOffset: number;
}

export interface SkyRailChunkPattern {
  obstacles: SkyRailObstacleDef[];
  coins: SkyRailCoinDef[];
  powerups: SkyRailPowerupDef[];
}

/** Fair, flow-state speed curve: 13.5 m/s start, ~16.1 @ 200m, ~19.2 @ 500m, ~29 m/s cap. */
export function speedAtDistance(distance: number): number {
  const d = Math.max(0, distance);
  return 13.5 + 15.5 * (1 - Math.exp(-d / 1100));
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function addCoinLine(
  coins: SkyRailCoinDef[],
  lane: 0 | 1 | 2,
  startZ: number,
  count: number,
  stepZ: number,
  baseY: number,
  arcHeight = 0,
): void {
  for (let i = 0; i < count; i++) {
    const t = count > 1 ? i / (count - 1) : 0;
    coins.push({ lane, y: baseY + Math.sin(t * Math.PI) * arcHeight, zOffset: startZ + i * stepZ });
  }
}

const POWERUPS: SkyRailPowerupKind[] = ['magnet', 'jetpack', 'boots', 'multiplier'];

type Span = [number, number];

function canReserve(reserved: Span[][], lane: number, zCenter: number, length: number): boolean {
  const extraFront = 4;
  const extraBack = 6;
  const s = zCenter - length * 0.5 - extraFront;
  const e = zCenter + length * 0.5 + extraBack;
  const list = reserved[lane];
  for (let i = 0; i < list.length; i++) {
    if (s < list[i][1] && e > list[i][0]) return false;
  }
  return true;
}

function tryAddObstacle(
  obstacles: SkyRailObstacleDef[],
  reserved: Span[][],
  def: SkyRailObstacleDef,
): boolean {
  const rampExtra = def.kind === 'train_ramp' ? 5.6 : 0;
  const effectiveCenter = def.zOffset - rampExtra * 0.5;
  const effectiveLen = def.length + rampExtra;
  if (!canReserve(reserved, def.lane, effectiveCenter, effectiveLen)) return false;
  reserved[def.lane].push([effectiveCenter - effectiveLen * 0.5, effectiveCenter + effectiveLen * 0.5]);
  obstacles.push(def);
  return true;
}

export function generateChunkPattern(rand: () => number, idx: number): SkyRailChunkPattern {
  const obstacles: SkyRailObstacleDef[] = [];
  const coins: SkyRailCoinDef[] = [];
  const powerups: SkyRailPowerupDef[] = [];
  const reserved: Span[][] = [[], [], []];

  // Rhythmic breather: Coin-Weave runway every 5 chunks
  if (idx % 5 === 4) {
    const weaveLane = Math.floor(rand() * 3) as 0 | 1 | 2;
    const nextLane = ((weaveLane + 1) % 3) as 0 | 1 | 2;
    addCoinLine(coins, weaveLane, 4, 4, 2.8, 0.95);
    addCoinLine(coins, nextLane, 16, 4, 2.8, 0.95);
    if (rand() < 0.45) {
      powerups.push({ lane: nextLane, kind: POWERUPS[Math.floor(rand() * POWERUPS.length)], zOffset: 13 });
    }
    return { obstacles, coins, powerups };
  }

  const safe = Math.floor(rand() * 3) as 0 | 1 | 2;
  const otherA = ((safe + 1) % 3) as 0 | 1 | 2;
  const otherB = ((safe + 2) % 3) as 0 | 1 | 2;
  const roll = rand();

  if (roll < 0.25) {
    // Pattern 1: Parked Sky-Train with Boarding Ramp + Elevated Rooftop Coins
    tryAddObstacle(obstacles, reserved, { lane: safe, kind: 'train_ramp', zOffset: 16, length: 10.6 });
    addCoinLine(coins, safe, 12, 5, 2.2, TRAIN_ROOF_Y + 0.95);
    tryAddObstacle(obstacles, reserved, { lane: otherA, kind: 'train_parked', zOffset: 15, length: 11.2 });
    if (rand() > 0.45) {
      tryAddObstacle(obstacles, reserved, { lane: otherB, kind: 'hurdle', zOffset: 13, length: 1.4 });
    }
  } else if (roll < 0.46) {
    // Pattern 2: Oncoming Moving Express Train + open/parked adjacent lane
    const spd = 9.0 + rand() * 3.5;
    tryAddObstacle(obstacles, reserved, { lane: otherA, kind: 'train_oncoming', zOffset: 24, length: 11.2, oncomingSpeed: spd });
    addCoinLine(coins, safe, 5, 5, 3.2, 0.95);
    if (rand() > 0.5) {
      tryAddObstacle(obstacles, reserved, { lane: otherB, kind: 'train_parked', zOffset: 14, length: 11.2 });
    } else {
      tryAddObstacle(obstacles, reserved, { lane: otherB, kind: 'hurdle', zOffset: 14, length: 1.4 });
    }
  } else if (roll < 0.65) {
    // Pattern 3: Low Holographic Hurdles with Jump Arc Coins
    tryAddObstacle(obstacles, reserved, { lane: safe, kind: 'hurdle', zOffset: 14, length: 1.4 });
    tryAddObstacle(obstacles, reserved, { lane: otherA, kind: 'hurdle', zOffset: 14, length: 1.4 });
    addCoinLine(coins, safe, 8.5, 5, 2.6, 0.95, 2.2);
    if (rand() > 0.45) {
      tryAddObstacle(obstacles, reserved, { lane: otherB, kind: 'train_parked', zOffset: 15, length: 11.2 });
    }
  } else if (roll < 0.82) {
    // Pattern 4: Overhead Solterra Metro Gantry Gates (SLIDE UNDER)
    tryAddObstacle(obstacles, reserved, { lane: safe, kind: 'gantry', zOffset: 14, length: 1.8 });
    tryAddObstacle(obstacles, reserved, { lane: otherA, kind: 'gantry', zOffset: 14, length: 1.8 });
    addCoinLine(coins, safe, 8, 4, 3.0, 0.55);
    if (rand() > 0.5) {
      tryAddObstacle(obstacles, reserved, { lane: otherB, kind: 'train_ramp', zOffset: 16, length: 10.6 });
    }
  } else {
    // Pattern 5: Speed Boost lane + Ramped Train Rooftop Hop
    tryAddObstacle(obstacles, reserved, { lane: safe, kind: 'boost', zOffset: 10, length: 4.5 });
    addCoinLine(coins, safe, 5, 5, 3.4, 0.95);
    tryAddObstacle(obstacles, reserved, { lane: otherA, kind: 'train_ramp', zOffset: 16, length: 10.6 });
    addCoinLine(coins, otherA, 12, 4, 2.4, TRAIN_ROOF_Y + 0.95);
  }

  // Power-up spawn (~22% chance after chunk 1, placed safely in open lane)
  if (idx >= 1 && rand() < 0.22) {
    powerups.push({ lane: safe, kind: POWERUPS[Math.floor(rand() * POWERUPS.length)], zOffset: 24 });
  }

  return { obstacles, coins, powerups };
}
