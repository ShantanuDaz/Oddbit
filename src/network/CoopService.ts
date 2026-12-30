import Peer, { type DataConnection } from 'peerjs';
import { EventBus } from '../core/EventBus';
import type { HeroAppearance } from '../entities/hero/HeroAppearance';
import { useGameStore, type CoopPeerSummary, type EmoteKind } from '../state/useGameStore';
import type { JourneyRecord, JourneyWorldState } from '../storage/OddbitDB';
import {
  CLIENT_STATE_BYTES,
  MAX_SNAPSHOT_PLAYERS,
  OP_CLIENT_STATE,
  OP_SKYRAIL_MOVE,
  OP_WORLD_SNAPSHOT,
  SKYRAIL_MOVE_PACKET_BYTES,
  ZERO_ORIGIN,
  copyPlayerRecord,
  createEmptyPlayerRecord,
  decodeClientStateInto,
  decodeSkyRailMoveInto,
  decodeWorldSnapshotInto,
  encodeClientStateInto,
  encodeSkyRailMoveInto,
  interiorIdToCode,
  isSeqNewer,
  type DecodedSkyRailMove,
  type PlayerStateRecord,
  type WorldOrigin,
} from './BinaryProtocol';
import {
  GUEST_CONNECT_TIMEOUT_MS,
  HOST_BEACON_INTERVAL_MS,
  HOST_MAX_RETRIES,
  HOST_RETRY_INTERVAL_MS,
  HOST_SILENCE_TIMEOUT_MS,
  ICE_DISCONNECT_TIMEOUT_MS,
  ICE_SERVERS,
  KEEPALIVE_INTERVAL_MS,
  MAX_RECONNECT_ATTEMPTS,
  RECONNECT_BACKOFF_MS,
  SNAPSHOT_TICK_MS,
  WATCHDOG_CHECK_INTERVAL_MS,
  roomPeerIdFor,
  type CombatEventPayload,
  type CoopMessage,
  type PeerMeta,
} from './CoopProtocol';
import {
  attachFastDataChannel,
  getIceConnectionState,
  sendFastOrJsonFallback,
  sendReliableJson,
  trySendFast,
  type FastChannelHandle,
} from './CoopTransport';
import {
  HostServerLoop,
  compactJsonToRecord,
  recordToCompactJson,
  type VerifiedPeer,
} from './HostServerLoop';

export interface LocalHeroSample {
  x: number; y: number; z: number;
  vx?: number; vz?: number;
  yaw: number; speed: number;
  hp?: number;
  grounded: boolean;
  isJetpacking: boolean;
  weapon: 'gun' | 'sword';
  isSprinting: boolean;
  interiorId: string | null;
  isDeadOrStunned?: boolean;
  skyRailLane?: number;
  isSliding?: boolean;
}

export interface SkyRailCoopListener {
  onMove?: (move: DecodedSkyRailMove) => void;
  onEvent?: (msg: Extract<CoopMessage, { t: 'SKYRAIL_READY' | 'SKYRAIL_START' | 'SKYRAIL_FINISH' }>) => void;
}

export interface CoopGameBridge {
  onPeerJoined?: (peer: PeerMeta, x: number, y: number, z: number, isDropIn: boolean) => void;
  onPeerLeft?: (playerId: string) => void;
  onStateRecord?: (record: PlayerStateRecord) => void;
  onCombatEvent?: (event: CombatEventPayload) => void;
  onPickupReject?: (itemId: string) => void;
  onHostBeacon?: (beacon: Extract<CoopMessage, { t: 'HOST_BEACON' }>) => void;
  onAppearanceUpdate?: (playerId: string, displayName: string, appearance: HeroAppearance) => void;
  onWorldUpdate?: (patch: Partial<JourneyWorldState>) => void;
  getLocalLocation?: () => { interiorId: string | null; x: number; y: number; z: number };
  getHostBeaconState?: () => { planetId: string; timeOfDay: number; phase: string };
}

class CoopServiceImpl {
  private peer: Peer | null = null;
  private isHost = false;
  private localSlot = 0;
  private activeJourneyId: string | null = null;
  private intentionalClose = false;
  private hostRetryCount = 0;
  private hostRetryTimer: number | null = null;
  private beaconTimer: number | null = null;
  private watchdogTimer: number | null = null;
  private reconnectTimer: number | null = null;
  private reconnectAttempts = 0;
  private iceBadSinceMs = 0;
  private lastHostHeardAt = 0;
  private worldOrigin: WorldOrigin = { ...ZERO_ORIGIN };

  private readonly hostLoop = new HostServerLoop();
  private readonly peers = new Map<string, PeerMeta>();
  private guestRelConn: DataConnection | null = null;
  private guestFastHandle: FastChannelHandle | null = null;
  private guestLastFallbackAt = 0;
  private guestLastHostSeq = 0;
  private guestHasHostSeq = false;

  private clientSeq = 0;
  private lastClientSendAt = 0;
  private localEmote: EmoteKind | null = null;
  private localEmoteSeq = 0;
  private emoteExpireAt = 0;

  // Zero-alloc reusable buffers & scratch records
  private readonly clientBuf = new ArrayBuffer(CLIENT_STATE_BYTES);
  private readonly clientView = new DataView(this.clientBuf);
  private readonly clientBytes = new Uint8Array(this.clientBuf);
  private readonly skyRailBuf = new ArrayBuffer(SKYRAIL_MOVE_PACKET_BYTES);
  private readonly skyRailView = new DataView(this.skyRailBuf);
  private readonly skyRailBytes = new Uint8Array(this.skyRailBuf);
  private readonly localRecord = createEmptyPlayerRecord(0);
  private readonly lastSentRecord = createEmptyPlayerRecord(0);
  private hasSentOnce = false;
  private readonly incomingScratch = createEmptyPlayerRecord(0);
  private readonly snapshotScratch: PlayerStateRecord[] = Array.from(
    { length: MAX_SNAPSHOT_PLAYERS },
    (_, i) => createEmptyPlayerRecord(i),
  );
  private readonly snapshotHeader = { hostSeq: 0, count: 0 };
  private readonly skyRailScratch: DecodedSkyRailMove = {
    slot: 0, lane: 1, y: 0, distance: 0,
    jumping: false, rolling: false, stunned: false, finished: false, coins: 0,
  };

  private bridge: CoopGameBridge = {};
  private skyRailListener: SkyRailCoopListener | null = null;

  constructor() {
    if (typeof window !== 'undefined') {
      const cleanup = () => this.destroyPeerOnly();
      window.addEventListener('pagehide', cleanup);
      window.addEventListener('beforeunload', cleanup);
    }
  }

  public setGameBridge(bridge: CoopGameBridge): void { this.bridge = bridge; }
  public setSkyRailListener(listener: SkyRailCoopListener | null): void { this.skyRailListener = listener; }
  public getPeers(): ReadonlyMap<string, PeerMeta> { return this.peers; }
  public getLocalSlot(): number { return this.localSlot; }
  public isRoomHost(): boolean { return this.isHost; }
  public isActive(): boolean { return Boolean(this.peer && !this.peer.destroyed); }
  public getWorldOrigin(): WorldOrigin { return this.worldOrigin; }
  public getFastChannelState(): RTCDataChannelState | 'none' {
    if (this.isHost) {
      for (const p of this.hostLoop.verifiedPeers.values()) {
        if (p.fastHandle) return p.fastHandle.dc.readyState;
      }
      return 'none';
    }
    return this.guestFastHandle?.dc.readyState ?? 'none';
  }
  public getDebugStats() {
    return {
      isHost: this.isHost,
      localSlot: this.localSlot,
      fastState: this.getFastChannelState(),
      fastOrdered: this.guestFastHandle?.dc.ordered ?? null,
      fastMaxRetransmits: this.guestFastHandle?.dc.maxRetransmits ?? null,
      peerCount: this.peers.size,
      lastHostHeardAt: this.lastHostHeardAt,
      reconnectAttempts: this.reconnectAttempts,
    };
  }

  public setWorldOrigin(x: number, y: number, z: number): void {
    this.worldOrigin.x = x;
    this.worldOrigin.y = y;
    this.worldOrigin.z = z;
  }

  public async hostJourney(journey: JourneyRecord): Promise<void> {
    this.disconnect();
    this.intentionalClose = false;
    this.isHost = true;
    this.localSlot = 0;
    this.activeJourneyId = journey.id;
    this.hostRetryCount = 0;
    this.hostLoop.reset();
    useGameStore.getState().setCoopState({
      coopIsHost: true, hostEndedModal: false, coopPeers: [],
      coopStatus: journey.privateOffline ? 'offline' : 'opening',
      coopMessage: journey.privateOffline ? 'Private Offline' : 'Opening room…',
    });
    if (journey.privateOffline) return;
    await this.claimHostRoomId(journey.id);
    this.startHostBeaconTimer();
  }

  private claimHostRoomId(journeyId: string): Promise<void> {
    this.clearTimers();
    this.destroyPeerOnly();
    return new Promise((resolve) => {
      let settled = false;
      const peer = new Peer(roomPeerIdFor(journeyId), { config: { iceServers: ICE_SERVERS } });
      this.peer = peer;
      const done = () => { if (!settled) { settled = true; resolve(); } };
      peer.on('open', () => {
        this.hostRetryCount = 0;
        useGameStore.getState().setCoopState({ coopStatus: 'open', coopMessage: 'Room live' });
        done();
      });
      peer.on('connection', (conn) => this.handleHostIncomingConnection(conn));
      peer.on('error', (err) => {
        const type = (err as { type?: string }).type ?? '';
        if (type === 'unavailable-id' && !this.intentionalClose && this.activeJourneyId === journeyId) {
          this.destroyPeerOnly();
          if (this.hostRetryCount < HOST_MAX_RETRIES) {
            this.hostRetryCount += 1;
            useGameStore.getState().setCoopState({
              coopStatus: 'reconnecting',
              coopMessage: `Reconnecting room… (${this.hostRetryCount}/${HOST_MAX_RETRIES})`,
            });
            this.hostRetryTimer = window.setTimeout(() => {
              if (!this.intentionalClose && this.activeJourneyId === journeyId) void this.claimHostRoomId(journeyId);
            }, HOST_RETRY_INTERVAL_MS);
          } else {
            useGameStore.getState().setCoopState({ coopStatus: 'offline', coopMessage: 'Playing Offline' });
          }
          done();
          return;
        }
        if (useGameStore.getState().coopStatus !== 'open') {
          useGameStore.getState().setCoopState({ coopStatus: 'offline', coopMessage: 'Playing Offline' });
        }
        done();
      });
    });
  }

  public joinJourney(journeyId: string, isReconnect = false): Promise<JourneyRecord> {
    if (!isReconnect) {
      this.disconnect();
      this.reconnectAttempts = 0;
    } else {
      this.destroyPeerOnly();
    }
    this.intentionalClose = false;
    this.isHost = false;
    this.activeJourneyId = journeyId;
    this.guestHasHostSeq = false;
    useGameStore.getState().setCoopState({
      coopIsHost: false, hostEndedModal: false,
      coopStatus: isReconnect ? 'reconnecting' : 'connecting',
      coopMessage: isReconnect ? 'Reconnecting to Host…' : 'Connecting to Host…',
    });

    return new Promise((resolve, reject) => {
      let finished = false;
      const fail = (message: string) => {
        if (finished) return;
        finished = true;
        window.clearTimeout(timer);
        if (!isReconnect) {
          this.disconnect();
          useGameStore.getState().setCoopState({ coopStatus: 'error', coopMessage: message });
        }
        reject(new Error(message));
      };
      const timer = window.setTimeout(
        () => fail("Host isn't online right now — ask them to open this Journey first!"),
        GUEST_CONNECT_TIMEOUT_MS,
      );

      const peer = new Peer({ config: { iceServers: ICE_SERVERS } });
      this.peer = peer;
      peer.on('error', () => fail("Host isn't online right now — ask them to open this Journey first!"));
      peer.on('open', () => {
        if (finished) return;
        const conn = peer.connect(roomPeerIdFor(journeyId), {
          reliable: true,
          serialization: 'json',
        });
        this.guestRelConn = conn;

        const tryAttachFast = () => {
          if (this.guestFastHandle || this.guestRelConn !== conn) return;
          this.guestFastHandle = attachFastDataChannel(conn, (bytes) => this.handleGuestBinary(bytes));
        };

        conn.on('open', () => {
          this.lastHostHeardAt = Date.now();
          this.iceBadSinceMs = 0;
          tryAttachFast();
          const { personalProfile, heroAppearance } = useGameStore.getState();
          sendReliableJson(conn, {
            t: 'HELLO',
            playerId: personalProfile.playerId,
            displayName: heroAppearance.displayName,
            heroAppearance,
          });
        });

        conn.on('data', (raw) => {
          this.lastHostHeardAt = Date.now();
          const msg = raw as CoopMessage;
          if (!msg || typeof msg !== 'object' || !('t' in msg)) return;
          if (msg.t === 'ROOM_FULL') { fail('This Journey crew is full (max 5 players).'); return; }
          if (msg.t === 'HOST_CLOSING') { this.triggerHostEnded(); return; }
          if (msg.t === 'WELCOME' && !finished) {
            finished = true;
            window.clearTimeout(timer);
            tryAttachFast();
            this.reconnectAttempts = 0;
            this.localSlot = msg.assignedSlot;
            this.worldOrigin = { ...msg.origin };
            const j: JourneyRecord = {
              id: msg.journeyMeta.id, name: msg.journeyMeta.name,
              hostPlayerId: msg.journeyMeta.hostPlayerId, hostDisplayName: msg.journeyMeta.hostDisplayName,
              mode: msg.journeyMeta.mode, privateOffline: false, crewMembers: msg.journeyMeta.crewMembers,
              createdAt: msg.journeyMeta.createdAt, lastPlayedAt: Date.now(), worldState: msg.worldState,
            };
            void useGameStore.getState().saveActiveJourney(j);
            this.peers.clear();
            const localId = useGameStore.getState().personalProfile.playerId;
            for (const p of msg.peers) {
              if (p.playerId !== localId) {
                this.peers.set(p.playerId, p);
                this.bridge.onPeerJoined?.(p, msg.hostLocation.x, msg.hostLocation.y, msg.hostLocation.z, false);
              }
            }
            this.syncStorePeers();
            useGameStore.getState().setActiveJourneyDirect(j);
            useGameStore.getState().setCoopState({
              coopStatus: 'connected',
              coopMessage: `Connected to ${msg.journeyMeta.hostDisplayName}`,
            });
            this.startClientWatchdog();
            resolve(j);
            return;
          }
          this.handleGuestControlMessage(msg);
        });

        conn.on('close', () => {
          if (!finished) { fail("Host isn't online right now — ask them to open this Journey first!"); return; }
          if (!this.intentionalClose) this.scheduleReconnect();
        });
      });
    });
  }

  private handleHostIncomingConnection(conn: DataConnection): void {
    const peerId = conn.peer;
    let attachedHandle: FastChannelHandle | null = null;
    const ensureFast = () => {
      if (attachedHandle) return attachedHandle;
      attachedHandle = attachFastDataChannel(conn, (bytes) => this.handleHostBinary(peerId, bytes));
      const existing = this.hostLoop.verifiedPeers.get(peerId);
      if (existing && attachedHandle) existing.fastHandle = attachedHandle;
      return attachedHandle;
    };

    conn.on('open', () => { ensureFast(); });
    conn.on('data', (raw) => {
      const msg = raw as CoopMessage;
      if (!msg || typeof msg !== 'object' || !('t' in msg)) return;
      const nowMs = Date.now();

      if (msg.t === 'HELLO') {
        const alloc = this.hostLoop.allocateOrReclaimSlot(msg.playerId);
        if (!alloc) {
          sendReliableJson(conn, { t: 'ROOM_FULL' });
          conn.close();
          return;
        }
        const entry: VerifiedPeer = {
          peerId, slot: alloc.slot, playerId: msg.playerId,
          displayName: msg.displayName, appearance: msg.heroAppearance,
          conn, fastHandle: ensureFast(), lastClientSeq: 0, hasClientSeq: false,
          lastHeardAt: nowMs, lastSwordAt: 0, lastShotAt: 0, lastFallbackAt: 0,
        };
        if (alloc.reclaimedPeer && alloc.reclaimedPeer.peerId !== peerId) {
          this.hostLoop.removePeerByPeerId(alloc.reclaimedPeer.peerId);
        }
        this.hostLoop.registerPeer(entry);
        const hostLoc = this.bridge.getLocalLocation?.() ?? { interiorId: null, x: 0, y: 0, z: 0 };
        const peerMeta: PeerMeta = {
          slot: entry.slot, playerId: msg.playerId, peerId,
          displayName: msg.displayName, isHost: false, heroAppearance: msg.heroAppearance, interiorId: null,
        };
        this.peers.set(msg.playerId, peerMeta);
        this.syncStorePeers();

        const store = useGameStore.getState();
        const active = store.activeJourney;
        const beacon = this.bridge.getHostBeaconState?.() ?? { planetId: '00_home_planet', timeOfDay: 10, phase: 'play' };
        if (active) {
          const others = active.crewMembers.filter((m) => m.playerId !== msg.playerId);
          const updated: JourneyRecord = {
            ...active, lastPlayedAt: nowMs,
            crewMembers: [...others, { playerId: msg.playerId, displayName: msg.displayName, lastSeen: nowMs }],
          };
          void store.saveActiveJourney(updated);
          const hostMeta: PeerMeta = {
            slot: 0, playerId: store.personalProfile.playerId, peerId: this.peer?.id ?? '',
            displayName: store.heroAppearance.displayName, isHost: true,
            heroAppearance: store.heroAppearance, interiorId: hostLoc.interiorId,
          };
          sendReliableJson(conn, {
            t: 'WELCOME', assignedSlot: entry.slot,
            journeyMeta: {
              id: updated.id, name: updated.name, hostPlayerId: updated.hostPlayerId,
              hostDisplayName: updated.hostDisplayName, mode: updated.mode,
              crewMembers: updated.crewMembers, createdAt: updated.createdAt,
            },
            worldState: updated.worldState, hostLocation: hostLoc,
            origin: this.worldOrigin, planetId: beacon.planetId, timeOfDay: beacon.timeOfDay,
            peers: [hostMeta, ...this.peers.values()],
          });
        }
        this.bridge.onPeerJoined?.(peerMeta, hostLoc.x, hostLoc.y, hostLoc.z, !alloc.reclaimedPeer);
        this.broadcastJson({
          t: 'PEER_JOINED', peer: peerMeta, x: hostLoc.x, y: hostLoc.y, z: hostLoc.z, isDropIn: !alloc.reclaimedPeer,
        }, peerId);
        if (!alloc.reclaimedPeer) {
          EventBus.emit('TOAST_SHOW', { text: `${msg.displayName} landed in Sol Downtown!`, durationMs: 2600 });
        }
        return;
      }

      // Strict gatekeeping: drop all game messages from unverified peerIds
      const sender = this.hostLoop.verifiedPeers.get(peerId);
      if (!sender) return;
      sender.lastHeardAt = nowMs;

      if (msg.t === 'FALLBACK_MOVE') {
        compactJsonToRecord(msg.state, this.incomingScratch);
        const applied = this.hostLoop.applyClientState(peerId, msg.seq, this.incomingScratch, nowMs);
        if (applied) this.bridge.onStateRecord?.(this.hostLoop.playersBySlot[applied.slot]);
      } else if (msg.t === 'COMBAT_EVENT') {
        const stamped = this.hostLoop.validateCombatEvent(peerId, msg.event, nowMs);
        if (stamped) {
          this.bridge.onCombatEvent?.(stamped);
          this.broadcastJson({ t: 'COMBAT_EVENT', event: stamped }, peerId);
        }
      } else if (msg.t === 'PICKUP_EVENT') {
        const res = this.hostLoop.validatePickup(peerId, msg.itemId, msg.x, msg.y, msg.z);
        if (!res.accepted) sendReliableJson(conn, { t: 'PICKUP_REJECT', itemId: msg.itemId });
        else this.broadcastJson(msg, peerId);
      } else if (msg.t === 'APPEARANCE_UPDATE') {
        this.handleGuestControlMessage(msg);
        this.broadcastJson(msg, peerId);
      } else if (msg.t === 'SKYRAIL_READY' || msg.t === 'SKYRAIL_START' || msg.t === 'SKYRAIL_FINISH') {
        this.skyRailListener?.onEvent?.(msg);
        this.broadcastJson(msg, peerId);
      }
    });

    conn.on('close', () => {
      const removed = this.hostLoop.removePeerByPeerId(peerId);
      if (!removed) return;
      if (this.peers.get(removed.playerId)?.peerId === peerId) {
        this.peers.delete(removed.playerId);
        this.syncStorePeers();
        this.bridge.onPeerLeft?.(removed.playerId);
        this.broadcastJson({ t: 'PEER_LEFT', playerId: removed.playerId, slot: removed.slot });
        EventBus.emit('TOAST_SHOW', { text: `${removed.displayName} left the Journey`, durationMs: 2000 });
      }
    });
  }

  private handleHostBinary(peerId: string, bytes: Uint8Array): void {
    const op = bytes[0];
    if (op === OP_CLIENT_STATE) {
      const seq = decodeClientStateInto(bytes, this.incomingScratch, this.worldOrigin);
      if (seq < 0) return;
      const entry = this.hostLoop.applyClientState(peerId, seq, this.incomingScratch, Date.now());
      if (entry) this.bridge.onStateRecord?.(this.hostLoop.playersBySlot[entry.slot]);
    } else if (op === OP_SKYRAIL_MOVE) {
      const sender = this.hostLoop.verifiedPeers.get(peerId);
      if (!sender) return;
      if (decodeSkyRailMoveInto(bytes, this.skyRailScratch)) {
        this.skyRailScratch.slot = sender.slot;
        this.skyRailListener?.onMove?.(this.skyRailScratch);
        const copy = bytes.slice();
        copy[1] = sender.slot;
        for (const p of this.hostLoop.verifiedPeers.values()) {
          if (p.peerId !== peerId) trySendFast(p.fastHandle?.dc ?? null, copy);
        }
      }
    }
  }

  private handleGuestBinary(bytes: Uint8Array): void {
    this.lastHostHeardAt = Date.now();
    const op = bytes[0];
    if (op === OP_WORLD_SNAPSHOT) {
      if (!decodeWorldSnapshotInto(bytes, this.snapshotScratch, this.worldOrigin, this.snapshotHeader)) return;
      if (this.guestHasHostSeq && !isSeqNewer(this.snapshotHeader.hostSeq, this.guestLastHostSeq)) return;
      this.guestHasHostSeq = true;
      this.guestLastHostSeq = this.snapshotHeader.hostSeq;
      for (let i = 0; i < this.snapshotHeader.count; i++) {
        const rec = this.snapshotScratch[i];
        if (rec.slot !== this.localSlot) this.bridge.onStateRecord?.(rec);
      }
    } else if (op === OP_SKYRAIL_MOVE) {
      if (decodeSkyRailMoveInto(bytes, this.skyRailScratch) && this.skyRailScratch.slot !== this.localSlot) {
        this.skyRailListener?.onMove?.(this.skyRailScratch);
      }
    }
  }

  private handleGuestControlMessage(msg: CoopMessage): void {
    if (msg.t === 'PEER_JOINED') {
      if (msg.peer.playerId === useGameStore.getState().personalProfile.playerId) return;
      this.peers.set(msg.peer.playerId, msg.peer);
      this.syncStorePeers();
      this.bridge.onPeerJoined?.(msg.peer, msg.x, msg.y, msg.z, msg.isDropIn);
    } else if (msg.t === 'PEER_LEFT') {
      this.peers.delete(msg.playerId);
      this.syncStorePeers();
      this.bridge.onPeerLeft?.(msg.playerId);
    } else if (msg.t === 'FALLBACK_SNAPSHOT') {
      if (this.guestHasHostSeq && !isSeqNewer(msg.hostSeq, this.guestLastHostSeq)) return;
      this.guestHasHostSeq = true;
      this.guestLastHostSeq = msg.hostSeq;
      for (const s of msg.states) {
        compactJsonToRecord(s, this.incomingScratch);
        if (this.incomingScratch.slot !== this.localSlot) this.bridge.onStateRecord?.(this.incomingScratch);
      }
    } else if (msg.t === 'COMBAT_EVENT') {
      if (msg.event.slot !== this.localSlot) this.bridge.onCombatEvent?.(msg.event);
    } else if (msg.t === 'PICKUP_REJECT') {
      this.bridge.onPickupReject?.(msg.itemId);
    } else if (msg.t === 'HOST_BEACON') {
      this.worldOrigin = { ...msg.origin };
      this.bridge.onHostBeacon?.(msg);
    } else if (msg.t === 'APPEARANCE_UPDATE') {
      const p = this.peers.get(msg.playerId);
      if (p) { p.displayName = msg.displayName; p.heroAppearance = msg.heroAppearance; this.syncStorePeers(); }
      this.bridge.onAppearanceUpdate?.(msg.playerId, msg.displayName, msg.heroAppearance);
    } else if (msg.t === 'WORLD_UPDATE') {
      this.bridge.onWorldUpdate?.(msg.worldState);
    } else if (msg.t === 'SKYRAIL_READY' || msg.t === 'SKYRAIL_START' || msg.t === 'SKYRAIL_FINISH') {
      this.skyRailListener?.onEvent?.(msg);
    }
  }

  public triggerLocalEmote(emote: EmoteKind): void {
    this.localEmote = emote;
    this.localEmoteSeq = (this.localEmoteSeq + 1) & 0x03;
    this.emoteExpireAt = performance.now() + 1100;
  }

  public sendLocalSnapshot(sample: LocalHeroSample, nowMs: number): void {
    if (!this.hasOpenConnections()) return;
    if (this.localEmote && nowMs >= this.emoteExpireAt) this.localEmote = null;

    const r = this.localRecord;
    r.slot = this.localSlot;
    r.x = sample.x; r.y = sample.y; r.z = sample.z;
    r.vx = sample.vx ?? 0; r.vz = sample.vz ?? 0;
    r.yaw = sample.yaw;
    r.hp = sample.hp ?? 5;
    r.emote = this.localEmote;
    r.emoteSeq = this.localEmoteSeq;
    r.grounded = sample.grounded;
    r.isJetpacking = sample.isJetpacking;
    r.isSprinting = sample.isSprinting;
    r.weapon = sample.weapon;
    r.interiorCode = interiorIdToCode(sample.interiorId);
    r.isDeadOrStunned = sample.isDeadOrStunned ?? false;
    r.skyRailLane = sample.skyRailLane ?? 1;
    r.isSliding = sample.isSliding ?? false;

    if (this.isHost) {
      this.hostLoop.updateHostState(r);
      this.hostLoop.step(nowMs, this.worldOrigin, (packet, hostSeq, indices, count) => {
        for (const p of this.hostLoop.verifiedPeers.values()) {
          p.lastFallbackAt = sendFastOrJsonFallback(
            p.fastHandle?.dc ?? null, p.conn, packet,
            () => ({
              t: 'FALLBACK_SNAPSHOT', hostSeq,
              states: indices.slice(0, count).map((idx) => recordToCompactJson(this.hostLoop.playersBySlot[idx])),
            }),
            nowMs, p.lastFallbackAt,
          );
        }
      });
      return;
    }

    const prev = this.lastSentRecord;
    const urgent =
      !this.hasSentOnce || r.weapon !== prev.weapon || r.grounded !== prev.grounded ||
      r.isJetpacking !== prev.isJetpacking || r.interiorCode !== prev.interiorCode ||
      r.emoteSeq !== prev.emoteSeq || r.isSliding !== prev.isSliding || r.skyRailLane !== prev.skyRailLane;
    if (!urgent && nowMs - this.lastClientSendAt < SNAPSHOT_TICK_MS) return;

    const moved =
      Math.hypot(r.x - prev.x, r.y - prev.y, r.z - prev.z) > 0.03 ||
      Math.abs(r.yaw - prev.yaw) > 0.015 ||
      Math.hypot(r.vx - prev.vx, r.vz - prev.vz) > 0.4;
    if (!urgent && !moved && nowMs - this.lastClientSendAt < KEEPALIVE_INTERVAL_MS) return;

    this.hasSentOnce = true;
    this.lastClientSendAt = nowMs;
    copyPlayerRecord(prev, r);
    this.clientSeq = (this.clientSeq + 1) & 0xffff;
    encodeClientStateInto(this.clientView, this.clientSeq, r, this.worldOrigin);
    this.guestLastFallbackAt = sendFastOrJsonFallback(
      this.guestFastHandle?.dc ?? null, this.guestRelConn, this.clientBytes,
      () => ({ t: 'FALLBACK_MOVE', seq: this.clientSeq, state: recordToCompactJson(r) }),
      nowMs, this.guestLastFallbackAt,
    );
  }

  public sendSwordAttack(comboStep: number, yaw: number): void {
    const event: CombatEventPayload = { slot: this.localSlot, kind: 'sword', comboStep, yaw };
    if (this.isHost) this.broadcastJson({ t: 'COMBAT_EVENT', event });
    else sendReliableJson(this.guestRelConn, { t: 'COMBAT_EVENT', event });
  }

  public sendGunShot(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number): void {
    const event: CombatEventPayload = {
      slot: this.localSlot, kind: 'shot', origin: { x: ox, y: oy, z: oz }, dir: { x: dx, y: dy, z: dz },
    };
    if (this.isHost) this.broadcastJson({ t: 'COMBAT_EVENT', event });
    else sendReliableJson(this.guestRelConn, { t: 'COMBAT_EVENT', event });
  }

  public sendPickupEvent(itemId: string, x: number, y: number, z: number): void {
    if (this.isHost) this.broadcastJson({ t: 'PICKUP_EVENT', itemId, x, y, z });
    else sendReliableJson(this.guestRelConn, { t: 'PICKUP_EVENT', itemId, x, y, z });
  }

  public sendSkyRailMove(lane: number, y: number, distance: number, flags: number, coins: number): void {
    if (!this.hasOpenConnections()) return;
    encodeSkyRailMoveInto(this.skyRailView, this.localSlot, lane, y, distance, flags, coins);
    if (this.isHost) {
      for (const p of this.hostLoop.verifiedPeers.values()) trySendFast(p.fastHandle?.dc ?? null, this.skyRailBytes);
    } else {
      trySendFast(this.guestFastHandle?.dc ?? null, this.skyRailBytes);
    }
  }

  public sendSkyRailEvent(msg: Extract<CoopMessage, { t: 'SKYRAIL_READY' | 'SKYRAIL_START' | 'SKYRAIL_FINISH' }>): void {
    if (this.isHost) this.broadcastJson(msg);
    else sendReliableJson(this.guestRelConn, msg);
  }

  public sendAppearanceUpdate(appearance: HeroAppearance): void {
    const msg: CoopMessage = {
      t: 'APPEARANCE_UPDATE', playerId: useGameStore.getState().personalProfile.playerId,
      displayName: appearance.displayName, heroAppearance: appearance,
    };
    if (this.isHost) this.broadcastJson(msg);
    else sendReliableJson(this.guestRelConn, msg);
  }

  public notifyHostClosingAndDisconnect(): void {
    if (this.isHost && this.hasOpenConnections()) this.broadcastJson({ t: 'HOST_CLOSING' });
    this.disconnect();
  }

  private startHostBeaconTimer(): void {
    if (this.beaconTimer !== null) window.clearInterval(this.beaconTimer);
    this.beaconTimer = window.setInterval(() => {
      if (!this.isHost || this.hostLoop.verifiedPeers.size === 0) return;
      const b = this.bridge.getHostBeaconState?.() ?? { planetId: '00_home_planet', timeOfDay: 10, phase: 'play' };
      this.broadcastJson({
        t: 'HOST_BEACON', planetId: b.planetId, timeOfDay: b.timeOfDay,
        phase: b.phase, origin: this.worldOrigin, activeSlots: this.hostLoop.getActiveSlotNumbers(),
      });
    }, HOST_BEACON_INTERVAL_MS);
  }

  private startClientWatchdog(): void {
    if (this.watchdogTimer !== null) window.clearInterval(this.watchdogTimer);
    this.watchdogTimer = window.setInterval(() => {
      if (this.isHost || this.intentionalClose || !this.activeJourneyId) return;
      const now = Date.now();
      const iceState = getIceConnectionState(this.guestRelConn);
      if (iceState === 'failed' || iceState === 'disconnected') {
        if (this.iceBadSinceMs === 0) this.iceBadSinceMs = now;
      } else {
        this.iceBadSinceMs = 0;
      }
      const silentTooLong = this.lastHostHeardAt > 0 && now - this.lastHostHeardAt > HOST_SILENCE_TIMEOUT_MS;
      const iceStuck = this.iceBadSinceMs > 0 && now - this.iceBadSinceMs > ICE_DISCONNECT_TIMEOUT_MS;
      if (silentTooLong || iceStuck) this.scheduleReconnect();
    }, WATCHDOG_CHECK_INTERVAL_MS);
  }

  private scheduleReconnect(): void {
    if (this.intentionalClose || !this.activeJourneyId || this.reconnectTimer !== null) return;
    if (this.reconnectAttempts >= MAX_RECONNECT_ATTEMPTS) {
      this.triggerHostEnded();
      return;
    }
    this.reconnectAttempts += 1;
    const journeyId = this.activeJourneyId;
    useGameStore.getState().setCoopState({
      coopStatus: 'reconnecting',
      coopMessage: `Reconnecting to Host… (${this.reconnectAttempts}/${MAX_RECONNECT_ATTEMPTS})`,
    });
    this.destroyPeerOnly();
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      if (this.intentionalClose || this.activeJourneyId !== journeyId) return;
      this.joinJourney(journeyId, true).catch(() => this.scheduleReconnect());
    }, RECONNECT_BACKOFF_MS);
  }

  private triggerHostEnded(): void {
    this.clearTimers();
    this.destroyPeerOnly();
    this.peers.clear();
    this.syncStorePeers();
    useGameStore.getState().setCoopState({
      coopStatus: 'offline', coopMessage: 'Host ended the session', hostEndedModal: true,
    });
  }

  private broadcastJson(msg: CoopMessage, excludePeerId?: string): void {
    for (const p of this.hostLoop.verifiedPeers.values()) {
      if (p.peerId !== excludePeerId) sendReliableJson(p.conn, msg);
    }
  }

  private hasOpenConnections(): boolean {
    return this.isHost ? this.hostLoop.verifiedPeers.size > 0 : Boolean(this.guestRelConn?.open);
  }

  private syncStorePeers(): void {
    const list: CoopPeerSummary[] = [];
    for (const p of this.peers.values()) list.push({ ...p });
    useGameStore.getState().setCoopState({ coopPeers: list });
    EventBus.emit('PARTY_SIZE_CHANGED', { partySize: 1 + list.length });
  }

  private clearTimers(): void {
    if (this.hostRetryTimer !== null) { window.clearTimeout(this.hostRetryTimer); this.hostRetryTimer = null; }
    if (this.beaconTimer !== null) { window.clearInterval(this.beaconTimer); this.beaconTimer = null; }
    if (this.watchdogTimer !== null) { window.clearInterval(this.watchdogTimer); this.watchdogTimer = null; }
    if (this.reconnectTimer !== null) { window.clearTimeout(this.reconnectTimer); this.reconnectTimer = null; }
  }

  private destroyPeerOnly(): void {
    this.hostLoop.reset();
    if (this.guestFastHandle) { this.guestFastHandle.close(); this.guestFastHandle = null; }
    if (this.guestRelConn) { try { this.guestRelConn.close(); } catch { /* noop */ } this.guestRelConn = null; }
    if (this.peer) { try { this.peer.destroy(); } catch { /* noop */ } this.peer = null; }
  }

  public disconnect(): void {
    this.intentionalClose = true;
    this.activeJourneyId = null;
    this.hasSentOnce = false;
    this.clearTimers();
    this.destroyPeerOnly();
    this.peers.clear();
    this.syncStorePeers();
    useGameStore.getState().setCoopState({ coopStatus: 'offline', coopMessage: null, coopIsHost: false, hostEndedModal: false });
  }
}

export const CoopService = new CoopServiceImpl();
