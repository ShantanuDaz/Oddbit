import type { HeroAppearance } from '../entities/hero/HeroAppearance';
import type { EmoteKind } from '../state/useGameStore';
import type { JourneyRecord, JourneyWorldState } from '../storage/OddbitDB';
import type { WorldOrigin } from './BinaryProtocol';

export const MAX_ROOM_PLAYERS = 5;
export const ROOM_ID_PREFIX = 'oddbit-j-';
export const GUEST_CONNECT_TIMEOUT_MS = 6500;
export const HOST_RETRY_INTERVAL_MS = 6000;
export const HOST_MAX_RETRIES = 5;

// Pass 3.8 timing constants
export const SNAPSHOT_TICK_MS = 33.33; // ~30 Hz
export const KEYFRAME_INTERVAL_MS = 500; // full state self-heal
export const KEEPALIVE_INTERVAL_MS = 420; // idle client keepalive
export const JSON_FALLBACK_MOVE_INTERVAL_MS = 83; // 12 Hz fallback if fastDc unavailable
export const HOST_BEACON_INTERVAL_MS = 2000;
export const WATCHDOG_CHECK_INTERVAL_MS = 2000;
export const HOST_SILENCE_TIMEOUT_MS = 10000;
export const ICE_DISCONNECT_TIMEOUT_MS = 4000;
export const MAX_RECONNECT_ATTEMPTS = 3;
export const RECONNECT_BACKOFF_MS = 2000;

// Host validation thresholds
export const PICKUP_MAX_DIST = 4.5;
export const SWORD_COOLDOWN_MS = 180;
export const SHOT_COOLDOWN_MS = 90;

export const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

export interface PeerMeta {
  slot: number;
  playerId: string;
  peerId: string;
  displayName: string;
  isHost: boolean;
  heroAppearance: HeroAppearance;
  interiorId: string | null;
}

export interface JourneyMetaPayload {
  id: string;
  name: string;
  hostPlayerId: string;
  hostDisplayName: string;
  mode: 'solo' | 'crew';
  crewMembers: JourneyRecord['crewMembers'];
  createdAt: number;
}

export interface CompactMovePayload {
  slot?: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  hp: number;
  emote: EmoteKind | null;
  emoteSeq: number;
  grounded: boolean;
  isJetpacking: boolean;
  isSprinting: boolean;
  weapon: 'sword' | 'gun';
  interiorCode: number;
  isDeadOrStunned: boolean;
  skyRailLane: number;
  isSliding: boolean;
}

export interface CombatEventPayload {
  slot?: number;
  kind: 'sword' | 'shot';
  comboStep?: number;
  yaw?: number;
  origin?: { x: number; y: number; z: number };
  dir?: { x: number; y: number; z: number };
}

export type CoopMessage =
  | {
      t: 'HELLO';
      playerId: string;
      displayName: string;
      heroAppearance: HeroAppearance;
    }
  | {
      t: 'WELCOME';
      assignedSlot: number;
      journeyMeta: JourneyMetaPayload;
      worldState: JourneyWorldState;
      hostLocation: { interiorId: string | null; x: number; y: number; z: number };
      origin: WorldOrigin;
      planetId: string;
      timeOfDay: number;
      peers: PeerMeta[];
    }
  | { t: 'ROOM_FULL' }
  | { t: 'HOST_CLOSING' }
  | { t: 'PEER_JOINED'; peer: PeerMeta; x: number; y: number; z: number; isDropIn: boolean }
  | { t: 'PEER_LEFT'; playerId: string; slot: number }
  | {
      t: 'APPEARANCE_UPDATE';
      playerId: string;
      displayName: string;
      heroAppearance: HeroAppearance;
    }
  | { t: 'WORLD_UPDATE'; worldState: Partial<JourneyWorldState> }
  | {
      t: 'HOST_BEACON';
      planetId: string;
      timeOfDay: number;
      phase: string;
      origin: WorldOrigin;
      activeSlots: number[];
    }
  | { t: 'COMBAT_EVENT'; event: CombatEventPayload }
  | { t: 'PICKUP_EVENT'; itemId: string; x: number; y: number; z: number }
  | { t: 'PICKUP_REJECT'; itemId: string }
  | { t: 'FALLBACK_MOVE'; seq: number; state: CompactMovePayload }
  | { t: 'FALLBACK_SNAPSHOT'; hostSeq: number; states: CompactMovePayload[] }
  | { t: 'SKYRAIL_READY'; playerId: string; ready: boolean }
  | { t: 'SKYRAIL_START'; seed: number; startAt: number }
  | { t: 'SKYRAIL_FINISH'; playerId: string; score: number; coins: number; distance: number }
  | {
      t: 'SKYRAIL_MOVE_FB';
      slot: number;
      lane: number;
      y: number;
      distance: number;
      flags: number;
      coins: number;
    };

export function roomPeerIdFor(journeyId: string): string {
  return `${ROOM_ID_PREFIX}${journeyId}`;
}

export function buildInviteUrl(journeyId: string): string {
  if (typeof window === 'undefined') return `?room=${journeyId}`;
  return `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(journeyId)}`;
}

/** Extracts a raw Journey ID from either a bare ID or a full `?room=...` URL. */
export function parseRoomInput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    if (trimmed.includes('://') || trimmed.includes('?')) {
      const url = new URL(
        trimmed.includes('://') ? trimmed : `https://local.invalid/${trimmed.replace(/^\//, '')}`,
      );
      const room = url.searchParams.get('room');
      if (room) return room.trim();
    }
  } catch {
    // Fall through to raw ID
  }
  return trimmed.replace(/^oddbit-j-/, '');
}
