import type { HeroAppearance } from '../entities/hero/HeroAppearance';
import type { JourneyRecord, JourneyWorldState } from '../storage/OddbitDB';

export const MAX_ROOM_PLAYERS = 5;
export const ROOM_ID_PREFIX = 'oddbit-j-';
export const GUEST_CONNECT_TIMEOUT_MS = 4500;
export const HOST_RETRY_INTERVAL_MS = 6000;
export const HOST_MAX_RETRIES = 5;
export const SNAPSHOT_INTERVAL_MS = 50; // 20Hz active
export const IDLE_HEARTBEAT_MS = 1000; // 1Hz idle gating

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
  | { t: 'SKYRAIL_READY'; playerId: string; ready: boolean }
  | { t: 'SKYRAIL_START'; seed: number; startAt: number }
  | { t: 'SKYRAIL_FINISH'; playerId: string; score: number; coins: number; distance: number };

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
