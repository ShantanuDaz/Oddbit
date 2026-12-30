import {
  SKYRAIL_FLAG_FINISHED,
  SKYRAIL_FLAG_JUMPING,
  SKYRAIL_FLAG_ROLLING,
  SKYRAIL_FLAG_STUNNED,
  type DecodedSkyRailMove,
} from '../../../network/BinaryProtocol';
import { CoopService } from '../../../network/CoopService';
import type { HeroAppearance } from '../../../entities/hero/HeroAppearance';
import { useGameStore } from '../../../state/useGameStore';

export interface SkyRailRemoteState {
  slot: number;
  playerId: string;
  displayName: string;
  appearance: HeroAppearance;
  lane: number;
  y: number;
  distance: number;
  jumping: boolean;
  rolling: boolean;
  stunned: boolean;
  finished: boolean;
  coins: number;
  ready: boolean;
  finishScore: number;
}

export interface SkyRailCoopCallbacks {
  onStart?: (seed: number, startAt: number) => void;
  onStateChange?: () => void;
}

/**
 * Coordinates Sky-Rail Rush multiplayer packets (`OP_SKYRAIL_MOVE` 9-byte fast channel
 * plus reliable `SKYRAIL_READY`, `SKYRAIL_START`, `SKYRAIL_FINISH` control events).
 */
export class SkyRailCoop {
  public readonly remotes = new Map<number, SkyRailRemoteState>();
  private readonly callbacks: SkyRailCoopCallbacks;
  private lastSendAt = 0;

  constructor(callbacks: SkyRailCoopCallbacks = {}) {
    this.callbacks = callbacks;
    this.syncPeersFromService();
    CoopService.setSkyRailListener({
      onMove: (move) => this.handleMove(move),
      onEvent: (msg) => {
        if (msg.t === 'SKYRAIL_READY') {
          for (const r of this.remotes.values()) {
            if (r.playerId === msg.playerId) r.ready = msg.ready;
          }
          this.callbacks.onStateChange?.();
        } else if (msg.t === 'SKYRAIL_START') {
          this.callbacks.onStart?.(msg.seed, msg.startAt);
        } else if (msg.t === 'SKYRAIL_FINISH') {
          for (const r of this.remotes.values()) {
            if (r.playerId === msg.playerId) {
              r.finished = true;
              r.finishScore = msg.score;
              r.coins = msg.coins;
              r.distance = msg.distance;
            }
          }
          this.callbacks.onStateChange?.();
        }
      },
    });
  }

  public syncPeersFromService(): void {
    for (const p of CoopService.getPeers().values()) {
      if (!this.remotes.has(p.slot)) {
        this.remotes.set(p.slot, {
          slot: p.slot,
          playerId: p.playerId,
          displayName: p.displayName,
          appearance: p.heroAppearance,
          lane: 1,
          y: 0,
          distance: 0,
          jumping: false,
          rolling: false,
          stunned: false,
          finished: false,
          coins: 0,
          ready: false,
          finishScore: 0,
        });
      }
    }
  }

  private handleMove(m: DecodedSkyRailMove): void {
    const r = this.remotes.get(m.slot);
    if (!r) return;
    r.lane = m.lane;
    r.y = m.y;
    r.distance = m.distance;
    r.jumping = m.jumping;
    r.rolling = m.rolling;
    r.stunned = m.stunned;
    r.finished = m.finished;
    r.coins = m.coins;
  }

  public hasCrew(): boolean {
    return CoopService.getPeers().size > 0;
  }

  public sendReady(ready: boolean): void {
    const playerId = useGameStore.getState().personalProfile.playerId;
    CoopService.sendSkyRailEvent({ t: 'SKYRAIL_READY', playerId, ready });
  }

  public sendStart(seed: number, startAt: number): void {
    CoopService.sendSkyRailEvent({ t: 'SKYRAIL_START', seed, startAt });
  }

  public sendFinish(score: number, coins: number, distance: number): void {
    const playerId = useGameStore.getState().personalProfile.playerId;
    CoopService.sendSkyRailEvent({ t: 'SKYRAIL_FINISH', playerId, score, coins, distance });
  }

  public sendLocalMove(
    nowMs: number,
    lane: number,
    y: number,
    distance: number,
    jumping: boolean,
    rolling: boolean,
    stunned: boolean,
    finished: boolean,
    coins: number,
  ): void {
    if (!this.hasCrew()) return;
    if (nowMs - this.lastSendAt < 50) return; // 20 Hz fast unreliable updates
    this.lastSendAt = nowMs;
    let flags = 0;
    if (jumping) flags |= SKYRAIL_FLAG_JUMPING;
    if (rolling) flags |= SKYRAIL_FLAG_ROLLING;
    if (stunned) flags |= SKYRAIL_FLAG_STUNNED;
    if (finished) flags |= SKYRAIL_FLAG_FINISHED;
    CoopService.sendSkyRailMove(lane, y, distance, flags, coins);
  }

  public getRank(localDistance: number): { rank: number; total: number } {
    let rank = 1;
    let total = 1;
    for (const r of this.remotes.values()) {
      total += 1;
      if (r.distance > localDistance) rank += 1;
    }
    return { rank, total };
  }

  public resetRun(): void {
    for (const r of this.remotes.values()) {
      r.lane = 1;
      r.y = 0;
      r.distance = 0;
      r.jumping = false;
      r.rolling = false;
      r.stunned = false;
      r.finished = false;
      r.coins = 0;
      r.finishScore = 0;
    }
  }

  public dispose(): void {
    CoopService.setSkyRailListener(null);
    this.remotes.clear();
  }
}
