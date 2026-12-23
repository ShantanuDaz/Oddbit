import type { HeroConfig } from '../core/types';

export interface PlayerSnapshot {
  id: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface WorldSnapshot {
  tick: number;
  players: PlayerSnapshot[];
}

export type ReliableNetEvent =
  | { type: 'JOIN_CONFIG'; config: HeroConfig }
  | { type: 'ENTITY_SEVERED'; id: string; kind: 'bot' | 'wildlife' }
  | { type: 'SHARD_COLLECTED'; id: string }
  | { type: 'LEVEL_TRANSITION'; levelId: string };

export const StateSerializer = {
  encodeSnapshot(snap: WorldSnapshot): WorldSnapshot {
    return snap;
  },
};
