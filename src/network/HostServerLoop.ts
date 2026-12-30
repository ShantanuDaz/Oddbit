import type { DataConnection } from 'peerjs';
import type { HeroAppearance } from '../entities/hero/HeroAppearance';
import {
  MAX_WORLD_SNAPSHOT_BYTES,
  copyPlayerRecord,
  createEmptyPlayerRecord,
  encodeWorldSnapshotInto,
  isSeqNewer,
  type PlayerStateRecord,
  type WorldOrigin,
} from './BinaryProtocol';
import {
  KEYFRAME_INTERVAL_MS,
  MAX_ROOM_PLAYERS,
  PICKUP_MAX_DIST,
  SHOT_COOLDOWN_MS,
  SNAPSHOT_TICK_MS,
  SWORD_COOLDOWN_MS,
  type CombatEventPayload,
  type CompactMovePayload,
} from './CoopProtocol';
import type { FastChannelHandle } from './CoopTransport';

export interface VerifiedPeer {
  peerId: string;
  slot: number;
  playerId: string;
  displayName: string;
  appearance: HeroAppearance;
  conn: DataConnection;
  fastHandle: FastChannelHandle | null;
  lastClientSeq: number;
  hasClientSeq: boolean;
  lastHeardAt: number;
  lastSwordAt: number;
  lastShotAt: number;
  lastFallbackAt: number;
}

/**
 * Pure Host-authoritative listen-server state machine (slots 0..4).
 * Zero per-frame heap allocations inside the 30Hz snapshot loop.
 */
export class HostServerLoop {
  public readonly verifiedPeers = new Map<string, VerifiedPeer>(); // keyed by PeerJS peerId
  public readonly playerIdToPeerId = new Map<string, string>();
  public readonly playersBySlot: PlayerStateRecord[] = [];
  public readonly activeSlots: boolean[] = [true, false, false, false, false];
  public readonly dirtySlots: boolean[] = [false, false, false, false, false];

  private readonly snapshotBuf = new ArrayBuffer(MAX_WORLD_SNAPSHOT_BYTES);
  private readonly snapshotView = new DataView(this.snapshotBuf);
  private readonly snapshotBytes = new Uint8Array(this.snapshotBuf);
  private readonly packIndices: number[] = [0, 0, 0, 0, 0];
  private readonly claimedPickups = new Set<string>();
  private readonly usedSlots = new Set<number>([0]);

  private hostSeq = 0;
  private lastTickAt = 0;
  private lastKeyframeAt = 0;

  constructor() {
    for (let i = 0; i < MAX_ROOM_PLAYERS; i++) {
      this.playersBySlot.push(createEmptyPlayerRecord(i));
    }
  }

  public reset(): void {
    for (const p of this.verifiedPeers.values()) {
      p.fastHandle?.close();
      try { p.conn.close(); } catch { /* noop */ }
    }
    this.verifiedPeers.clear();
    this.playerIdToPeerId.clear();
    this.claimedPickups.clear();
    this.usedSlots.clear();
    this.usedSlots.add(0);
    for (let i = 0; i < MAX_ROOM_PLAYERS; i++) {
      this.activeSlots[i] = i === 0;
      this.dirtySlots[i] = false;
    }
    this.hostSeq = 0;
    this.lastTickAt = 0;
    this.lastKeyframeAt = 0;
  }

  /** Allocates a guest slot (1..4), reclaiming the old slot if `playerId` is reconnecting. */
  public allocateOrReclaimSlot(playerId: string): { slot: number; reclaimedPeer: VerifiedPeer | null } | null {
    const oldPeerId = this.playerIdToPeerId.get(playerId);
    if (oldPeerId) {
      const oldPeer = this.verifiedPeers.get(oldPeerId) ?? null;
      if (oldPeer) {
        return { slot: oldPeer.slot, reclaimedPeer: oldPeer };
      }
      this.playerIdToPeerId.delete(playerId);
    }
    for (let s = 1; s < MAX_ROOM_PLAYERS; s++) {
      if (!this.usedSlots.has(s)) {
        this.usedSlots.add(s);
        return { slot: s, reclaimedPeer: null };
      }
    }
    return null;
  }

  public registerPeer(entry: VerifiedPeer): void {
    const prevPeerId = this.playerIdToPeerId.get(entry.playerId);
    if (prevPeerId && prevPeerId !== entry.peerId) {
      const prev = this.verifiedPeers.get(prevPeerId);
      if (prev) {
        prev.fastHandle?.close();
        try { prev.conn.close(); } catch { /* noop */ }
        this.verifiedPeers.delete(prevPeerId);
      }
    }
    this.verifiedPeers.set(entry.peerId, entry);
    this.playerIdToPeerId.set(entry.playerId, entry.peerId);
    this.usedSlots.add(entry.slot);
    this.activeSlots[entry.slot] = true;
    this.dirtySlots[entry.slot] = true;
  }

  public removePeerByPeerId(peerId: string): VerifiedPeer | null {
    const entry = this.verifiedPeers.get(peerId);
    if (!entry) return null;
    entry.fastHandle?.close();
    this.verifiedPeers.delete(peerId);
    if (this.playerIdToPeerId.get(entry.playerId) === peerId) {
      this.playerIdToPeerId.delete(entry.playerId);
      this.usedSlots.delete(entry.slot);
      this.activeSlots[entry.slot] = false;
      this.dirtySlots[entry.slot] = false;
    }
    return entry;
  }

  public updateHostState(state: PlayerStateRecord): void {
    const target = this.playersBySlot[0];
    copyPlayerRecord(target, state);
    target.slot = 0; // Host exclusively owns slot 0
    this.activeSlots[0] = true;
    this.dirtySlots[0] = true;
  }

  /** Gatekeeps and applies a guest's `OP_CLIENT_STATE` or JSON fallback move. */
  public applyClientState(
    peerId: string,
    seq: number,
    state: PlayerStateRecord,
    nowMs: number,
  ): VerifiedPeer | null {
    const entry = this.verifiedPeers.get(peerId);
    if (!entry || entry.slot === 0) return null; // Reject unverified or slot-0 spoofing
    if (entry.hasClientSeq && !isSeqNewer(seq, entry.lastClientSeq)) {
      return null; // Drop stale / out-of-order UDP packet
    }
    entry.hasClientSeq = true;
    entry.lastClientSeq = seq & 0xffff;
    entry.lastHeardAt = nowMs;

    const target = this.playersBySlot[entry.slot];
    copyPlayerRecord(target, state);
    target.slot = entry.slot; // Always stamp authenticated slot
    this.activeSlots[entry.slot] = true;
    this.dirtySlots[entry.slot] = true;
    return entry;
  }

  /** Validates fire-rate / swing-rate cooldowns and returns stamped authoritative event. */
  public validateCombatEvent(
    peerId: string,
    event: CombatEventPayload,
    nowMs: number,
  ): CombatEventPayload | null {
    const entry = this.verifiedPeers.get(peerId);
    if (!entry) return null;
    entry.lastHeardAt = nowMs;

    if (event.kind === 'sword') {
      if (nowMs - entry.lastSwordAt < SWORD_COOLDOWN_MS) return null;
      entry.lastSwordAt = nowMs;
      return {
        slot: entry.slot,
        kind: 'sword',
        comboStep: (event.comboStep ?? 0) & 0x03,
        yaw: event.yaw ?? this.playersBySlot[entry.slot].yaw,
      };
    }

    if (nowMs - entry.lastShotAt < SHOT_COOLDOWN_MS) return null;
    entry.lastShotAt = nowMs;
    if (!event.origin || !event.dir) return null;
    return {
      slot: entry.slot,
      kind: 'shot',
      origin: event.origin,
      dir: event.dir,
    };
  }

  /** Validates world pickup distance (<= 4.5m) and prevents double-claims. */
  public validatePickup(
    peerId: string,
    itemId: string,
    x: number,
    y: number,
    z: number,
  ): { accepted: boolean; slot: number } {
    const entry = this.verifiedPeers.get(peerId);
    if (!entry) return { accepted: false, slot: -1 };
    if (this.claimedPickups.has(itemId)) {
      return { accepted: false, slot: entry.slot };
    }
    const p = this.playersBySlot[entry.slot];
    const dx = p.x - x;
    const dy = p.y - y;
    const dz = p.z - z;
    if (dx * dx + dy * dy + dz * dz > PICKUP_MAX_DIST * PICKUP_MAX_DIST) {
      return { accepted: false, slot: entry.slot };
    }
    this.claimedPickups.add(itemId);
    return { accepted: true, slot: entry.slot };
  }

  public getActiveSlotNumbers(): number[] {
    const out: number[] = [];
    for (let i = 0; i < MAX_ROOM_PLAYERS; i++) {
      if (this.activeSlots[i]) out.push(i);
    }
    return out;
  }

  /** Runs the 30Hz snapshot tick with delta compression + 500ms full keyframes. */
  public step(
    nowMs: number,
    origin: WorldOrigin,
    onBroadcast: (packet: Uint8Array<ArrayBuffer>, hostSeq: number, slotIndices: number[], count: number) => void,
  ): void {
    if (this.verifiedPeers.size === 0) return;
    if (nowMs - this.lastTickAt < SNAPSHOT_TICK_MS) return;
    this.lastTickAt = nowMs;

    const isKeyframe = nowMs - this.lastKeyframeAt >= KEYFRAME_INTERVAL_MS;
    if (isKeyframe) this.lastKeyframeAt = nowMs;

    let count = 0;
    for (let s = 0; s < MAX_ROOM_PLAYERS; s++) {
      if (!this.activeSlots[s]) continue;
      if (isKeyframe || this.dirtySlots[s]) {
        this.packIndices[count++] = s;
        this.dirtySlots[s] = false;
      }
    }
    if (count === 0) return;

    this.hostSeq = (this.hostSeq + 1) & 0xffff;
    const byteLen = encodeWorldSnapshotInto(
      this.snapshotView,
      this.hostSeq,
      this.playersBySlot,
      this.packIndices,
      count,
      origin,
    );
    onBroadcast(this.snapshotBytes.subarray(0, byteLen), this.hostSeq, this.packIndices, count);
  }
}

export function recordToCompactJson(r: PlayerStateRecord): CompactMovePayload {
  return {
    slot: r.slot,
    x: Math.round(r.x * 100) / 100,
    y: Math.round(r.y * 100) / 100,
    z: Math.round(r.z * 100) / 100,
    vx: Math.round(r.vx * 10) / 10,
    vz: Math.round(r.vz * 10) / 10,
    yaw: Math.round(r.yaw * 1000) / 1000,
    hp: r.hp,
    emote: r.emote,
    emoteSeq: r.emoteSeq,
    grounded: r.grounded,
    isJetpacking: r.isJetpacking,
    isSprinting: r.isSprinting,
    weapon: r.weapon,
    interiorCode: r.interiorCode,
    isDeadOrStunned: r.isDeadOrStunned,
    skyRailLane: r.skyRailLane,
    isSliding: r.isSliding,
  };
}

export function compactJsonToRecord(src: CompactMovePayload, out: PlayerStateRecord): void {
  out.slot = src.slot ?? 0;
  out.x = src.x;
  out.y = src.y;
  out.z = src.z;
  out.vx = src.vx;
  out.vz = src.vz;
  out.yaw = src.yaw;
  out.hp = src.hp;
  out.emote = src.emote;
  out.emoteSeq = src.emoteSeq;
  out.grounded = src.grounded;
  out.isJetpacking = src.isJetpacking;
  out.isSprinting = src.isSprinting;
  out.weapon = src.weapon;
  out.interiorCode = src.interiorCode;
  out.isDeadOrStunned = src.isDeadOrStunned;
  out.skyRailLane = src.skyRailLane;
  out.isSliding = src.isSliding;
}
