import type { HeroConfig, HeroInputState } from '../core/types';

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
  encodeInput(input: HeroInputState): number[] {
    return [
      Math.round(input.moveX * 100) / 100,
      Math.round(input.moveZ * 100) / 100,
      Math.round(input.aimX * 100) / 100,
      Math.round(input.aimZ * 100) / 100,
      input.jumpPressed ? 1 : 0,
      input.dodgePressed ? 1 : 0,
      input.firePressed ? 1 : 0,
      input.interactPressed ? 1 : 0,
    ];
  },

  encodeSnapshot(snap: WorldSnapshot): WorldSnapshot {
    return snap;
  },
};
