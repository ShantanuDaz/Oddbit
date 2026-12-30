import type { ArcadePerks, ArcadeUpgrades, BoardSkinId } from '../../../storage/OddbitDB';

export const SKYBOARD_DURATION_S = 14;
export const SKYBOARD_SINGLE_COST = 25;
export const SKYBOARD_PACK_COST = 60;
export const SKYBOARD_PACK_QTY = 3;

export const UPGRADE_COSTS = [40, 80, 140, 220] as const; // Lv 1->2, 2->3, 3->4, 4->5
export const MAX_UPGRADE_LEVEL = 5;

export interface BoardSkinMeta {
  id: BoardSkinId;
  name: string;
  cost: number;
  deckHex: number;
  trimHex: number;
  trailHex: number;
  cssSwatch: string;
}

export const BOARD_SKINS: BoardSkinMeta[] = [
  {
    id: 'sunbeam',
    name: 'Sunbeam Gold',
    cost: 0,
    deckHex: 0xf59e0b,
    trimHex: 0xfef08a,
    trailHex: 0xfbbf24,
    cssSwatch: 'linear-gradient(135deg, #fde047, #f59e0b)',
  },
  {
    id: 'plasma',
    name: 'Plasma Wave',
    cost: 120,
    deckHex: 0x06b6d4,
    trimHex: 0xa5f3fc,
    trailHex: 0x22d3ee,
    cssSwatch: 'linear-gradient(135deg, #67e8f9, #0284c7)',
  },
  {
    id: 'prism',
    name: 'Prism Nova',
    cost: 250,
    deckHex: 0xec4899,
    trimHex: 0xfef08a,
    trailHex: 0x38bdf8,
    cssSwatch: 'linear-gradient(135deg, #f472b6, #facc15, #38bdf8)',
  },
];

export type UpgradeKey = keyof ArcadeUpgrades;

export interface UpgradeMeta {
  key: UpgradeKey;
  label: string;
  summary: string;
  durations: readonly [number, number, number, number, number];
  accent: string;
}

export const UPGRADE_LIST: UpgradeMeta[] = [
  {
    key: 'magnet',
    label: 'Sun-Magnet',
    summary: 'Pulls all Sunbits from every lane & roof',
    durations: [6, 8, 10, 12, 14],
    accent: '#f59e0b',
  },
  {
    key: 'jetpack',
    label: 'Sky-Jetpack',
    summary: 'Soar above trains in a Sunbit cloud lane',
    durations: [6, 7.2, 8.5, 9.8, 11],
    accent: '#f97316',
  },
  {
    key: 'boots',
    label: 'Spring Boots',
    summary: 'Double jump height onto train roofs',
    durations: [8, 9.8, 11.5, 13.2, 15],
    accent: '#10b981',
  },
  {
    key: 'multiplier',
    label: '2× Multiplier',
    summary: 'Doubles distance & coin score points',
    durations: [10, 12, 14, 16, 18],
    accent: '#0ea5e9',
  },
];

export function getUpgradeDuration(key: UpgradeKey, perks: ArcadePerks): number {
  const meta = UPGRADE_LIST.find((u) => u.key === key);
  if (!meta) return 6;
  const lv = Math.max(1, Math.min(MAX_UPGRADE_LEVEL, perks.upgrades[key] ?? 1));
  return meta.durations[lv - 1];
}

export function getUpgradeCost(currentLevel: number): number | null {
  if (currentLevel >= MAX_UPGRADE_LEVEL) return null;
  return UPGRADE_COSTS[Math.max(0, currentLevel - 1)];
}

export interface MiniMission {
  id: string;
  label: string;
  target: number;
  reward: number;
  metric: 'coins' | 'boards' | 'roofs' | 'closeCalls' | 'distance';
}

export const MINI_MISSIONS: MiniMission[] = [
  { id: 'coins40', label: 'Collect 40 Sunbits in one run', target: 40, reward: 35, metric: 'coins' },
  { id: 'board1', label: 'Ride a Sky-Board once', target: 1, reward: 25, metric: 'boards' },
  { id: 'roofs3', label: 'Run on 3 Train Roofs', target: 3, reward: 30, metric: 'roofs' },
  { id: 'close3', label: 'Score 3 Close Calls', target: 3, reward: 30, metric: 'closeCalls' },
  { id: 'dist400', label: 'Sprint 400m in one run', target: 400, reward: 40, metric: 'distance' },
];

export function getActiveMission(seedIndex = 0): MiniMission {
  return MINI_MISSIONS[Math.abs(seedIndex) % MINI_MISSIONS.length];
}
