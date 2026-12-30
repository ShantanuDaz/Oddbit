import Peer, { type DataConnection } from 'peerjs';
import { EventBus } from '../core/EventBus';
import type { HeroAppearance } from '../entities/hero/HeroAppearance';
import { useGameStore, type CoopPeerSummary, type EmoteKind } from '../state/useGameStore';
import type { JourneyRecord, JourneyWorldState } from '../storage/OddbitDB';
import {
  BinaryPacketCodec,
  OP_JSON,
  OP_MOVE,
  OP_SHOT,
  OP_SKYRAIL_MOVE,
  OP_SWORD,
  decodeJsonPacket,
  decodeMoveInto,
  decodeShotInto,
  decodeSkyRailMoveInto,
  decodeSwordInto,
  encodeJsonPacket,
  toUint8View,
  type DecodedMove,
  type DecodedShot,
  type DecodedSkyRailMove,
  type DecodedSword,
} from './BinaryProtocol';
import {
  GUEST_CONNECT_TIMEOUT_MS,
  HOST_MAX_RETRIES,
  HOST_RETRY_INTERVAL_MS,
  IDLE_HEARTBEAT_MS,
  MAX_ROOM_PLAYERS,
  SNAPSHOT_INTERVAL_MS,
  roomPeerIdFor,
  type CoopMessage,
  type PeerMeta,
} from './CoopProtocol';

export interface LocalHeroSample {
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  grounded: boolean;
  isJetpacking: boolean;
  weapon: 'gun' | 'sword';
  isSprinting: boolean;
  interiorId: string | null;
}

export interface SkyRailCoopListener {
  onMove?: (move: DecodedSkyRailMove) => void;
  onEvent?: (msg: Extract<CoopMessage, { t: 'SKYRAIL_READY' | 'SKYRAIL_START' | 'SKYRAIL_FINISH' }>) => void;
}

export interface CoopGameBridge {
  onPeerJoined?: (peer: PeerMeta, x: number, y: number, z: number, isDropIn: boolean) => void;
  onPeerLeft?: (playerId: string) => void;
  onMovePacket?: (move: DecodedMove) => void;
  onSwordPacket?: (sword: DecodedSword) => void;
  onShotPacket?: (shot: DecodedShot) => void;
  onAppearanceUpdate?: (playerId: string, displayName: string, appearance: HeroAppearance) => void;
  onWorldUpdate?: (patch: Partial<JourneyWorldState>) => void;
  getLocalLocation?: () => { interiorId: string | null; x: number; y: number; z: number };
}

class CoopServiceImpl {
  private peer: Peer | null = null;
  private isHost = false;
  private localSlot = 0;
  private activeJourneyId: string | null = null;
  private intentionalClose = false;
  private hostRetryCount = 0;
  private hostRetryTimer: number | null = null;
  private lastSendAt = 0;
  private localEmote: EmoteKind | null = null;
  private emoteExpireAt = 0;

  private readonly codec = new BinaryPacketCodec();
  private readonly moveScratch: DecodedMove = {
    slot: 0, x: 0, y: 0, z: 0, yaw: 0, speed: 0,
    grounded: true, isJetpacking: false, weapon: 'sword', isSprinting: false, interiorCode: 0, emote: null,
  };
  private readonly swordScratch: DecodedSword = { slot: 0, comboStep: 0, yaw: 0 };
  private readonly shotScratch: DecodedShot = { slot: 0, ox: 0, oy: 0, oz: 0, dx: 0, dy: 0, dz: 1 };

  private readonly hostRelConns = new Map<string, DataConnection>();
  private readonly hostFastConns = new Map<string, DataConnection>();
  private readonly connToPlayerId = new Map<DataConnection, string>();
  private guestRelConn: DataConnection | null = null;
  private guestFastConn: DataConnection | null = null;
  private readonly peers = new Map<string, PeerMeta>();
  private readonly usedSlots = new Set<number>();
  private bridge: CoopGameBridge = {};

  constructor() {
    if (typeof window !== 'undefined') {
      const cleanup = () => this.destroyPeerOnly();
      window.addEventListener('pagehide', cleanup);
      window.addEventListener('beforeunload', cleanup);
    }
  }

  public setGameBridge(bridge: CoopGameBridge): void { this.bridge = bridge; }
  public getPeers(): ReadonlyMap<string, PeerMeta> { return this.peers; }
  public getLocalSlot(): number { return this.localSlot; }
  public isRoomHost(): boolean { return this.isHost; }
  public isActive(): boolean { return Boolean(this.peer && !this.peer.destroyed); }

  private allocateSlot(): number {
    for (let s = 1; s < MAX_ROOM_PLAYERS; s++) {
      if (!this.usedSlots.has(s)) { this.usedSlots.add(s); return s; }
    }
    return 1;
  }

  public async hostJourney(journey: JourneyRecord): Promise<void> {
    this.disconnect();
    this.intentionalClose = false;
    this.isHost = true;
    this.localSlot = 0;
    this.activeJourneyId = journey.id;
    this.hostRetryCount = 0;
    useGameStore.getState().setCoopState({
      coopIsHost: true, hostEndedModal: false, coopPeers: [],
      coopStatus: journey.privateOffline ? 'offline' : 'opening',
      coopMessage: journey.privateOffline ? 'Private Offline' : 'Opening room…',
    });
    if (journey.privateOffline) return;
    await this.claimHostRoomId(journey.id);
  }

  private claimHostRoomId(journeyId: string): Promise<void> {
    this.clearRetryTimer();
    this.destroyPeerOnly();
    return new Promise((resolve) => {
      let settled = false;
      const peer = new Peer(roomPeerIdFor(journeyId));
      this.peer = peer;
      const done = () => { if (!settled) { settled = true; resolve(); } };
      peer.on('open', () => {
        this.hostRetryCount = 0;
        useGameStore.getState().setCoopState({ coopStatus: 'open', coopMessage: 'Room live' });
        done();
      });
      peer.on('connection', (conn) => this.handleIncomingConnection(conn));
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

  public joinJourney(journeyId: string): Promise<JourneyRecord> {
    this.disconnect();
    this.intentionalClose = false;
    this.isHost = false;
    this.activeJourneyId = journeyId;
    useGameStore.getState().setCoopState({
      coopIsHost: false, hostEndedModal: false, coopPeers: [],
      coopStatus: 'connecting', coopMessage: 'Connecting to Host…',
    });

    return new Promise((resolve, reject) => {
      let finished = false;
      const fail = (message: string) => {
        if (finished) return;
        finished = true;
        window.clearTimeout(timer);
        this.disconnect();
        useGameStore.getState().setCoopState({ coopStatus: 'error', coopMessage: message });
        reject(new Error(message));
      };
      const timer = window.setTimeout(
        () => fail("Host isn't online right now — ask them to open this Journey first!"),
        GUEST_CONNECT_TIMEOUT_MS,
      );

      const peer = new Peer();
      this.peer = peer;
      peer.on('error', () => fail("Host isn't online right now — ask them to open this Journey first!"));
      peer.on('open', () => {
        if (finished) return;
        const target = roomPeerIdFor(journeyId);
        const rel = peer.connect(target, { reliable: true, serialization: 'raw', metadata: { ch: 'rel' } });
        this.guestRelConn = rel;

        const fast = peer.connect(target, { reliable: false, serialization: 'raw', metadata: { ch: 'fast' } });
        this.guestFastConn = fast;
        fast.on('data', (raw) => this.handleGuestBinary(raw));
        fast.on('error', () => { this.guestFastConn = null; });
        fast.on('close', () => { this.guestFastConn = null; });

        rel.on('open', () => {
          const { personalProfile, heroAppearance } = useGameStore.getState();
          rel.send(encodeJsonPacket({
            t: 'HELLO', playerId: personalProfile.playerId,
            displayName: heroAppearance.displayName, heroAppearance,
          } satisfies CoopMessage));
        });
        rel.on('data', (raw) => {
          const bytes = toUint8View(raw);
          if (!bytes || bytes.byteLength === 0) return;
          if (bytes[0] === OP_JSON) {
            const msg = decodeJsonPacket<CoopMessage>(bytes);
            if (!msg) return;
            if (msg.t === 'ROOM_FULL') { fail('This Journey crew is full (max 5 players).'); return; }
            if (msg.t === 'HOST_CLOSING') { this.triggerHostEnded(); return; }
            if (msg.t === 'WELCOME' && !finished) {
              finished = true;
              window.clearTimeout(timer);
              this.localSlot = msg.assignedSlot;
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
              useGameStore.getState().setCoopState({ coopStatus: 'connected', coopMessage: `Connected to ${msg.journeyMeta.hostDisplayName}` });
              resolve(j);
              return;
            }
            this.handleControlMessage(msg);
          } else {
            this.handleGuestBinary(bytes);
          }
        });
        rel.on('close', () => {
          if (!finished) { fail("Host isn't online right now — ask them to open this Journey first!"); return; }
          if (!this.intentionalClose) this.triggerHostEnded();
        });
      });
    });
  }

  private triggerHostEnded(): void {
    this.peers.clear();
    this.syncStorePeers();
    useGameStore.getState().setCoopState({
      coopStatus: 'offline', coopMessage: 'Host ended the session', hostEndedModal: true,
    });
  }

  private handleIncomingConnection(conn: DataConnection): void {
    const ch = (conn.metadata as { ch?: string } | undefined)?.ch ?? 'rel';
    conn.on('data', (raw) => {
      const bytes = toUint8View(raw);
      if (!bytes || bytes.byteLength === 0) return;
      const op = bytes[0];
      if (op === OP_MOVE || op === OP_SWORD || op === OP_SHOT || op === OP_SKYRAIL_MOVE) {
        const senderId = this.connToPlayerId.get(conn);
        const sender = senderId ? this.peers.get(senderId) : undefined;
        if (!sender) return;
        const copy = bytes.slice();
        copy[1] = sender.slot; // stamp authoritative Host slot
        if (op === OP_MOVE) {
          if (decodeMoveInto(copy, this.moveScratch)) this.bridge.onMovePacket?.(this.moveScratch);
          this.relayFromHost(copy, senderId, false);
        } else if (op === OP_SKYRAIL_MOVE) {
          if (decodeSkyRailMoveInto(copy, this.skyRailScratch)) this.skyRailListener?.onMove?.(this.skyRailScratch);
          this.relayFromHost(copy, senderId, false);
        } else if (op === OP_SWORD) {
          if (decodeSwordInto(copy, this.swordScratch)) this.bridge.onSwordPacket?.(this.swordScratch);
          this.relayFromHost(copy, senderId, true);
        } else {
          if (decodeShotInto(copy, this.shotScratch)) this.bridge.onShotPacket?.(this.shotScratch);
          this.relayFromHost(copy, senderId, true);
        }
        return;
      }
      if (op !== OP_JSON) return;
      const msg = decodeJsonPacket<CoopMessage>(bytes);
      if (!msg) return;
      if (msg.t === 'HELLO') {
        if (1 + this.hostRelConns.size >= MAX_ROOM_PLAYERS && !this.hostRelConns.has(msg.playerId)) {
          conn.send(encodeJsonPacket({ t: 'ROOM_FULL' } satisfies CoopMessage));
          conn.close();
          return;
        }
        if (ch === 'fast') {
          this.hostFastConns.set(msg.playerId, conn);
          this.connToPlayerId.set(conn, msg.playerId);
          return;
        }
        const prev = this.hostRelConns.get(msg.playerId);
        if (prev && prev !== conn) prev.close();
        this.hostRelConns.set(msg.playerId, conn);
        this.connToPlayerId.set(conn, msg.playerId);

        const existingMeta = this.peers.get(msg.playerId);
        const slot = existingMeta?.slot ?? this.allocateSlot();
        const hostLoc = this.bridge.getLocalLocation?.() ?? { interiorId: null, x: 0, y: 0, z: 0 };
        const peerMeta: PeerMeta = {
          slot, playerId: msg.playerId, peerId: conn.peer,
          displayName: msg.displayName, isHost: false, heroAppearance: msg.heroAppearance, interiorId: null,
        };
        this.peers.set(msg.playerId, peerMeta);
        this.syncStorePeers();

        const store = useGameStore.getState();
        const active = store.activeJourney;
        if (active) {
          const now = Date.now();
          const others = active.crewMembers.filter((m) => m.playerId !== msg.playerId);
          const updated: JourneyRecord = {
            ...active, lastPlayedAt: now,
            crewMembers: [...others, { playerId: msg.playerId, displayName: msg.displayName, lastSeen: now }],
          };
          void store.saveActiveJourney(updated);
          const hostMeta: PeerMeta = {
            slot: 0, playerId: store.personalProfile.playerId, peerId: this.peer?.id ?? '',
            displayName: store.heroAppearance.displayName, isHost: true,
            heroAppearance: store.heroAppearance, interiorId: hostLoc.interiorId,
          };
          conn.send(encodeJsonPacket({
            t: 'WELCOME', assignedSlot: slot,
            journeyMeta: {
              id: updated.id, name: updated.name, hostPlayerId: updated.hostPlayerId,
              hostDisplayName: updated.hostDisplayName, mode: updated.mode,
              crewMembers: updated.crewMembers, createdAt: updated.createdAt,
            },
            worldState: updated.worldState, hostLocation: hostLoc, peers: [hostMeta, ...this.peers.values()],
          } satisfies CoopMessage));
        }
        this.bridge.onPeerJoined?.(peerMeta, hostLoc.x, hostLoc.y, hostLoc.z, true);
        this.relayFromHost(encodeJsonPacket({
          t: 'PEER_JOINED', peer: peerMeta, x: hostLoc.x, y: hostLoc.y, z: hostLoc.z, isDropIn: true,
        } satisfies CoopMessage), msg.playerId, true);
        EventBus.emit('TOAST_SHOW', { text: `${msg.displayName} landed in Sol Downtown!`, durationMs: 2600 });
      } else if (msg.t === 'APPEARANCE_UPDATE') {
        this.handleControlMessage(msg);
        this.relayFromHost(bytes, msg.playerId, true);
      }
    });

    conn.on('open', () => {
      if (ch === 'fast') {
        for (const [pid, rc] of this.hostRelConns) {
          if (rc.peer === conn.peer) {
            this.hostFastConns.set(pid, conn);
            this.connToPlayerId.set(conn, pid);
            break;
          }
        }
      }
    });

    conn.on('close', () => {
      const playerId = this.connToPlayerId.get(conn);
      if (!playerId) return;
      this.connToPlayerId.delete(conn);
      if (this.hostFastConns.get(playerId) === conn) { this.hostFastConns.delete(playerId); return; }
      if (this.hostRelConns.get(playerId) === conn) {
        this.hostRelConns.delete(playerId);
        this.hostFastConns.delete(playerId);
        const departed = this.peers.get(playerId);
        if (departed) this.usedSlots.delete(departed.slot);
        this.peers.delete(playerId);
        this.syncStorePeers();
        this.bridge.onPeerLeft?.(playerId);
        if (departed) {
          this.relayFromHost(encodeJsonPacket({ t: 'PEER_LEFT', playerId, slot: departed.slot } satisfies CoopMessage), undefined, true);
          EventBus.emit('TOAST_SHOW', { text: `${departed.displayName} left the Journey`, durationMs: 2000 });
        }
      }
    });
  }

  private handleGuestBinary(raw: unknown): void {
    const bytes = toUint8View(raw);
    if (!bytes || bytes.byteLength === 0) return;
    if (bytes[0] === OP_MOVE && decodeMoveInto(bytes, this.moveScratch)) {
      if (this.moveScratch.slot !== this.localSlot) this.bridge.onMovePacket?.(this.moveScratch);
    } else if (bytes[0] === OP_SKYRAIL_MOVE && decodeSkyRailMoveInto(bytes, this.skyRailScratch)) {
      if (this.skyRailScratch.slot !== this.localSlot) this.skyRailListener?.onMove?.(this.skyRailScratch);
    } else if (bytes[0] === OP_SWORD && decodeSwordInto(bytes, this.swordScratch)) {
      if (this.swordScratch.slot !== this.localSlot) this.bridge.onSwordPacket?.(this.swordScratch);
    } else if (bytes[0] === OP_SHOT && decodeShotInto(bytes, this.shotScratch)) {
      if (this.shotScratch.slot !== this.localSlot) this.bridge.onShotPacket?.(this.shotScratch);
    }
  }

  private handleControlMessage(msg: CoopMessage): void {
    if (msg.t === 'PEER_JOINED') {
      if (msg.peer.playerId === useGameStore.getState().personalProfile.playerId) return;
      this.peers.set(msg.peer.playerId, msg.peer);
      this.syncStorePeers();
      this.bridge.onPeerJoined?.(msg.peer, msg.x, msg.y, msg.z, msg.isDropIn);
      EventBus.emit('TOAST_SHOW', { text: `${msg.peer.displayName} landed in Sol Downtown!`, durationMs: 2600 });
    } else if (msg.t === 'PEER_LEFT') {
      this.peers.delete(msg.playerId);
      this.syncStorePeers();
      this.bridge.onPeerLeft?.(msg.playerId);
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
    this.emoteExpireAt = performance.now() + 1100;
  }

  public sendLocalSnapshot(sample: LocalHeroSample, nowMs: number): void {
    if (!this.hasOpenConnections()) return;
    if (this.localEmote && nowMs >= this.emoteExpireAt) this.localEmote = null;
    if (nowMs - this.lastSendAt < SNAPSHOT_INTERVAL_MS) return;

    const buf = this.codec.encodeMove(
      this.localSlot, sample.x, sample.y, sample.z, sample.yaw, sample.speed,
      sample.grounded, sample.isJetpacking, sample.weapon, sample.isSprinting,
      sample.interiorId, this.localEmote,
    );
    const dirty = this.codec.isMoveDirty();
    if (!dirty && nowMs - this.lastSendAt < IDLE_HEARTBEAT_MS) return;
    this.lastSendAt = nowMs;
    this.codec.commitLastMove();
    this.sendBinary(buf, false);
  }

  private skyRailListener: SkyRailCoopListener | null = null;
  private readonly skyRailScratch: DecodedSkyRailMove = {
    slot: 0, lane: 1, y: 0, distance: 0,
    jumping: false, rolling: false, stunned: false, finished: false, coins: 0,
  };

  public setSkyRailListener(listener: SkyRailCoopListener | null): void {
    this.skyRailListener = listener;
  }

  public sendSkyRailMove(lane: number, y: number, distance: number, flags: number, coins: number): void {
    if (!this.hasOpenConnections()) return;
    this.sendBinary(this.codec.encodeSkyRailMove(this.localSlot, lane, y, distance, flags, coins), false);
  }

  public sendSkyRailEvent(
    msg: Extract<CoopMessage, { t: 'SKYRAIL_READY' | 'SKYRAIL_START' | 'SKYRAIL_FINISH' }>,
  ): void {
    if (!this.hasOpenConnections()) return;
    this.sendBinary(encodeJsonPacket(msg), true);
  }

  public sendSwordAttack(comboStep: number, yaw: number): void {
    if (!this.hasOpenConnections()) return;
    this.sendBinary(this.codec.encodeSword(this.localSlot, comboStep, yaw), true);
  }

  public sendGunShot(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number): void {
    if (!this.hasOpenConnections()) return;
    this.sendBinary(this.codec.encodeShot(this.localSlot, ox, oy, oz, dx, dy, dz), true);
  }

  public sendAppearanceUpdate(appearance: HeroAppearance): void {
    if (!this.hasOpenConnections()) return;
    this.sendBinary(encodeJsonPacket({
      t: 'APPEARANCE_UPDATE', playerId: useGameStore.getState().personalProfile.playerId,
      displayName: appearance.displayName, heroAppearance: appearance,
    } satisfies CoopMessage), true);
  }

  public notifyHostClosingAndDisconnect(): void {
    if (this.isHost && this.hasOpenConnections()) {
      this.relayFromHost(encodeJsonPacket({ t: 'HOST_CLOSING' } satisfies CoopMessage), undefined, true);
    }
    this.disconnect();
  }

  private sendBinary(buf: ArrayBuffer | Uint8Array, reliable: boolean): void {
    if (this.isHost) { this.relayFromHost(buf, undefined, reliable); return; }
    const target = reliable ? this.guestRelConn : (this.guestFastConn?.open ? this.guestFastConn : this.guestRelConn);
    if (target?.open) target.send(buf);
  }

  private relayFromHost(buf: ArrayBuffer | Uint8Array, excludeId: string | undefined, reliable: boolean): void {
    for (const [id, rel] of this.hostRelConns) {
      if (id === excludeId) continue;
      const fast = this.hostFastConns.get(id);
      const target = reliable ? rel : (fast?.open ? fast : rel);
      if (target.open) target.send(buf);
    }
  }

  private hasOpenConnections(): boolean {
    return this.isHost ? this.hostRelConns.size > 0 : Boolean(this.guestRelConn?.open);
  }

  private syncStorePeers(): void {
    const list: CoopPeerSummary[] = [];
    for (const p of this.peers.values()) list.push({ ...p });
    useGameStore.getState().setCoopState({ coopPeers: list });
    EventBus.emit('PARTY_SIZE_CHANGED', { partySize: 1 + list.length });
  }

  private clearRetryTimer(): void {
    if (this.hostRetryTimer !== null) { window.clearTimeout(this.hostRetryTimer); this.hostRetryTimer = null; }
  }

  private destroyPeerOnly(): void {
    this.clearRetryTimer();
    this.hostRelConns.forEach((c) => { try { c.close(); } catch { /* noop */ } });
    this.hostFastConns.forEach((c) => { try { c.close(); } catch { /* noop */ } });
    this.hostRelConns.clear(); this.hostFastConns.clear(); this.connToPlayerId.clear();
    if (this.guestRelConn) { try { this.guestRelConn.close(); } catch { /* noop */ } this.guestRelConn = null; }
    if (this.guestFastConn) { try { this.guestFastConn.close(); } catch { /* noop */ } this.guestFastConn = null; }
    if (this.peer) { try { this.peer.destroy(); } catch { /* noop */ } this.peer = null; }
  }

  public disconnect(): void {
    this.intentionalClose = true;
    this.activeJourneyId = null;
    this.usedSlots.clear();
    this.destroyPeerOnly();
    this.peers.clear();
    this.syncStorePeers();
    useGameStore.getState().setCoopState({ coopStatus: 'offline', coopMessage: null, coopIsHost: false, hostEndedModal: false });
  }
}

export const CoopService = new CoopServiceImpl();
