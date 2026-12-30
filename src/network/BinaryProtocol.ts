import type { EmoteKind } from '../state/useGameStore';

// Authoritative Pass 3.8 binary packet opcodes (Channel 2: raw unreliable RTCDataChannel)
export const OP_CLIENT_STATE = 0x01; // 17 bytes: Client -> Host
export const OP_WORLD_SNAPSHOT = 0x02; // 4 + 14*N bytes: Host -> Guests
export const OP_SKYRAIL_MOVE = 0x04; // 9 bytes: compact Sky-Rail race sample

export const PLAYER_RECORD_BYTES = 14;
export const CLIENT_STATE_BYTES = 17; // 1 op + 2 seq + 14 record
export const WORLD_SNAPSHOT_HEADER_BYTES = 4; // 1 op + 2 hostSeq + 1 count
export const MAX_SNAPSHOT_PLAYERS = 5;
export const MAX_WORLD_SNAPSHOT_BYTES =
  WORLD_SNAPSHOT_HEADER_BYTES + PLAYER_RECORD_BYTES * MAX_SNAPSHOT_PLAYERS; // 74 bytes
export const SKYRAIL_MOVE_PACKET_BYTES = 9;

// Safe origin-relative quantization scales (clamped to [-32767, 32767] -> never wraps!)
export const ORIGIN_SCALE_XZ = 16; // +-2,047.9m range, 6.25cm precision
export const ORIGIN_SCALE_Y = 32; // +-1,023.9m range, 3.125cm precision
export const VEL_SCALE = 7; // +-16 m/s scaled x7 into Int8 [-112, 112]
export const VEL_MAX_MPS = 16;
export const YAW_SCALE = 10000;

// PlayerStateRecord flags (Uint16 bitmask)
export const FLAG_GROUNDED = 1 << 0;
export const FLAG_JETPACK = 1 << 1;
export const FLAG_SPRINTING = 1 << 2;
export const FLAG_WEAPON_GUN = 1 << 3; // 0 = sword, 1 = gun
export const FLAG_INTERIOR_SHIFT = 4; // bits 4..6 (3 bits, 0..4)
export const FLAG_INTERIOR_MASK = 0x07 << 4;
export const FLAG_DEAD_OR_STUNNED = 1 << 7;
export const FLAG_SKYRAIL_LANE_SHIFT = 8; // bits 8..9 (2 bits, 0..2)
export const FLAG_SKYRAIL_LANE_MASK = 0x03 << 8;
export const FLAG_SLIDING = 1 << 10;

// Sky-Rail move flags
export const SKYRAIL_FLAG_JUMPING = 1 << 0;
export const SKYRAIL_FLAG_ROLLING = 1 << 1;
export const SKYRAIL_FLAG_STUNNED = 1 << 2;
export const SKYRAIL_FLAG_FINISHED = 1 << 3;

export interface WorldOrigin {
  x: number;
  y: number;
  z: number;
}

export const ZERO_ORIGIN: WorldOrigin = { x: 0, y: 0, z: 0 };

export interface PlayerStateRecord {
  slot: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  hp: number; // 0..15
  emote: EmoteKind | null; // 0..3
  emoteSeq: number; // 0..3
  grounded: boolean;
  isJetpacking: boolean;
  isSprinting: boolean;
  weapon: 'sword' | 'gun';
  interiorCode: number; // 0=outdoor, 1=hero-home, 2=workshop, 3=arcade, 4=skyrail-run
  isDeadOrStunned: boolean;
  skyRailLane: number; // 0..2
  isSliding: boolean;
}

export interface DecodedSkyRailMove {
  slot: number;
  lane: number;
  y: number;
  distance: number;
  jumping: boolean;
  rolling: boolean;
  stunned: boolean;
  finished: boolean;
  coins: number;
}

export function createEmptyPlayerRecord(slot = 0): PlayerStateRecord {
  return {
    slot,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vz: 0,
    yaw: 0,
    hp: 5,
    emote: null,
    emoteSeq: 0,
    grounded: true,
    isJetpacking: false,
    isSprinting: false,
    weapon: 'sword',
    interiorCode: 0,
    isDeadOrStunned: false,
    skyRailLane: 1,
    isSliding: false,
  };
}

export function copyPlayerRecord(dst: PlayerStateRecord, src: PlayerStateRecord): void {
  dst.slot = src.slot;
  dst.x = src.x;
  dst.y = src.y;
  dst.z = src.z;
  dst.vx = src.vx;
  dst.vz = src.vz;
  dst.yaw = src.yaw;
  dst.hp = src.hp;
  dst.emote = src.emote;
  dst.emoteSeq = src.emoteSeq;
  dst.grounded = src.grounded;
  dst.isJetpacking = src.isJetpacking;
  dst.isSprinting = src.isSprinting;
  dst.weapon = src.weapon;
  dst.interiorCode = src.interiorCode;
  dst.isDeadOrStunned = src.isDeadOrStunned;
  dst.skyRailLane = src.skyRailLane;
  dst.isSliding = src.isSliding;
}

export function interiorIdToCode(interiorId: string | null): number {
  if (!interiorId) return 0;
  if (interiorId === 'skyrail-run' || interiorId.includes('skyrail')) return 4;
  if (interiorId.includes('home') || interiorId.includes('terrace')) return 1;
  if (interiorId.includes('workshop')) return 2;
  if (interiorId.includes('arcade')) return 3;
  return 1;
}

export function codeToInteriorId(code: number): string | null {
  if (code === 1) return 'solterra-hero-home';
  if (code === 2) return 'solterra-workshop';
  if (code === 3) return 'solterra-arcade';
  if (code === 4) return 'skyrail-run';
  return null;
}

export function emoteToCode(emote: EmoteKind | null): number {
  if (emote === 'wave') return 1;
  if (emote === 'cheer') return 2;
  if (emote === 'spin') return 3;
  return 0;
}

export function codeToEmote(code: number): EmoteKind | null {
  if (code === 1) return 'wave';
  if (code === 2) return 'cheer';
  if (code === 3) return 'spin';
  return null;
}

/** Wrap-around safe uint16 sequence comparison. */
export function isSeqNewer(incoming: number, last: number): boolean {
  const diff = (incoming - last) & 0xffff;
  return diff > 0 && diff < 0x8000;
}

function clampInt16Safe(v: number): number {
  if (v > 32767) return 32767;
  if (v < -32767) return -32767;
  return v | 0;
}

function clampInt8Safe(v: number): number {
  if (v > 127) return 127;
  if (v < -127) return -127;
  return v | 0;
}

function clampVelMps(v: number): number {
  if (v > VEL_MAX_MPS) return VEL_MAX_MPS;
  if (v < -VEL_MAX_MPS) return -VEL_MAX_MPS;
  return v;
}

function wrapAngleRad(rad: number): number {
  let a = rad % (Math.PI * 2);
  if (a > Math.PI) a -= Math.PI * 2;
  if (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function packFlags(s: PlayerStateRecord): number {
  let flags = 0;
  if (s.grounded) flags |= FLAG_GROUNDED;
  if (s.isJetpacking) flags |= FLAG_JETPACK;
  if (s.isSprinting) flags |= FLAG_SPRINTING;
  if (s.weapon === 'gun') flags |= FLAG_WEAPON_GUN;
  flags |= (s.interiorCode & 0x07) << FLAG_INTERIOR_SHIFT;
  if (s.isDeadOrStunned) flags |= FLAG_DEAD_OR_STUNNED;
  flags |= (s.skyRailLane & 0x03) << FLAG_SKYRAIL_LANE_SHIFT;
  if (s.isSliding) flags |= FLAG_SLIDING;
  return flags;
}

/** Packs one exact 14-byte player state record into `view` at `offset`. */
export function packPlayerRecord(
  view: DataView,
  offset: number,
  s: PlayerStateRecord,
  origin: WorldOrigin,
): void {
  const rx = Math.round((s.x - origin.x) * ORIGIN_SCALE_XZ);
  const ry = Math.round((s.y - origin.y) * ORIGIN_SCALE_Y);
  const rz = Math.round((s.z - origin.z) * ORIGIN_SCALE_XZ);
  const vx = Math.round(clampVelMps(s.vx) * VEL_SCALE);
  const vz = Math.round(clampVelMps(s.vz) * VEL_SCALE);
  const yaw = Math.round(wrapAngleRad(s.yaw) * YAW_SCALE);
  const hp = Math.max(0, Math.min(15, s.hp | 0));
  const emoteBits = ((emoteToCode(s.emote) & 0x03) << 2) | (s.emoteSeq & 0x03);
  const hpAndEmote = ((emoteBits & 0x0f) << 4) | (hp & 0x0f);

  view.setUint8(offset, s.slot & 0xff);
  view.setInt16(offset + 1, clampInt16Safe(rx), true);
  view.setInt16(offset + 3, clampInt16Safe(ry), true);
  view.setInt16(offset + 5, clampInt16Safe(rz), true);
  view.setInt8(offset + 7, clampInt8Safe(vx));
  view.setInt8(offset + 8, clampInt8Safe(vz));
  view.setInt16(offset + 9, clampInt16Safe(yaw), true);
  view.setUint8(offset + 11, hpAndEmote);
  view.setUint16(offset + 12, packFlags(s), true);
}

/** Unpacks one exact 14-byte player state record from `view` at `offset`. */
export function unpackPlayerRecord(
  view: DataView,
  offset: number,
  out: PlayerStateRecord,
  origin: WorldOrigin,
): void {
  const hpAndEmote = view.getUint8(offset + 11);
  const emoteBits = (hpAndEmote >> 4) & 0x0f;
  const flags = view.getUint16(offset + 12, true);

  out.slot = view.getUint8(offset);
  out.x = view.getInt16(offset + 1, true) / ORIGIN_SCALE_XZ + origin.x;
  out.y = view.getInt16(offset + 3, true) / ORIGIN_SCALE_Y + origin.y;
  out.z = view.getInt16(offset + 5, true) / ORIGIN_SCALE_XZ + origin.z;
  out.vx = view.getInt8(offset + 7) / VEL_SCALE;
  out.vz = view.getInt8(offset + 8) / VEL_SCALE;
  out.yaw = view.getInt16(offset + 9, true) / YAW_SCALE;
  out.hp = hpAndEmote & 0x0f;
  out.emote = codeToEmote((emoteBits >> 2) & 0x03);
  out.emoteSeq = emoteBits & 0x03;
  out.grounded = (flags & FLAG_GROUNDED) !== 0;
  out.isJetpacking = (flags & FLAG_JETPACK) !== 0;
  out.isSprinting = (flags & FLAG_SPRINTING) !== 0;
  out.weapon = (flags & FLAG_WEAPON_GUN) !== 0 ? 'gun' : 'sword';
  out.interiorCode = (flags & FLAG_INTERIOR_MASK) >> FLAG_INTERIOR_SHIFT;
  out.isDeadOrStunned = (flags & FLAG_DEAD_OR_STUNNED) !== 0;
  out.skyRailLane = (flags & FLAG_SKYRAIL_LANE_MASK) >> FLAG_SKYRAIL_LANE_SHIFT;
  out.isSliding = (flags & FLAG_SLIDING) !== 0;
}

/** Encodes `OP_CLIENT_STATE` (17 bytes exact) into a pre-allocated buffer. */
export function encodeClientStateInto(
  view: DataView,
  seq: number,
  state: PlayerStateRecord,
  origin: WorldOrigin,
): void {
  view.setUint8(0, OP_CLIENT_STATE);
  view.setUint16(1, seq & 0xffff, true);
  packPlayerRecord(view, 3, state, origin);
}

/** Decodes `OP_CLIENT_STATE` (17 bytes) using strict byteOffset-safe DataView. Returns seq or -1. */
export function decodeClientStateInto(
  bytes: Uint8Array,
  out: PlayerStateRecord,
  origin: WorldOrigin,
): number {
  if (bytes.byteLength < CLIENT_STATE_BYTES || bytes[0] !== OP_CLIENT_STATE) return -1;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const seq = view.getUint16(1, true);
  unpackPlayerRecord(view, 3, out, origin);
  return seq;
}

/** Encodes `OP_WORLD_SNAPSHOT` (`4 + 14*N` bytes) into a pre-allocated buffer. Returns byte length. */
export function encodeWorldSnapshotInto(
  view: DataView,
  hostSeq: number,
  records: PlayerStateRecord[],
  slotIndices: number[],
  count: number,
  origin: WorldOrigin,
): number {
  const n = Math.max(0, Math.min(MAX_SNAPSHOT_PLAYERS, count));
  view.setUint8(0, OP_WORLD_SNAPSHOT);
  view.setUint16(1, hostSeq & 0xffff, true);
  view.setUint8(3, n);
  for (let i = 0; i < n; i++) {
    packPlayerRecord(view, WORLD_SNAPSHOT_HEADER_BYTES + i * PLAYER_RECORD_BYTES, records[slotIndices[i]], origin);
  }
  return WORLD_SNAPSHOT_HEADER_BYTES + n * PLAYER_RECORD_BYTES;
}

/** Decodes `OP_WORLD_SNAPSHOT` into pre-allocated `outRecords`. Returns `{ hostSeq, count }` via out object. */
export function decodeWorldSnapshotInto(
  bytes: Uint8Array,
  outRecords: PlayerStateRecord[],
  origin: WorldOrigin,
  outHeader: { hostSeq: number; count: number },
): boolean {
  if (bytes.byteLength < WORLD_SNAPSHOT_HEADER_BYTES || bytes[0] !== OP_WORLD_SNAPSHOT) return false;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const hostSeq = view.getUint16(1, true);
  const count = view.getUint8(3);
  const expectedBytes = WORLD_SNAPSHOT_HEADER_BYTES + count * PLAYER_RECORD_BYTES;
  if (count > outRecords.length || bytes.byteLength < expectedBytes) return false;
  for (let i = 0; i < count; i++) {
    unpackPlayerRecord(view, WORLD_SNAPSHOT_HEADER_BYTES + i * PLAYER_RECORD_BYTES, outRecords[i], origin);
  }
  outHeader.hostSeq = hostSeq;
  outHeader.count = count;
  return true;
}

export function encodeSkyRailMoveInto(
  view: DataView,
  slot: number,
  lane: number,
  y: number,
  distance: number,
  flags: number,
  coins: number,
): void {
  view.setUint8(0, OP_SKYRAIL_MOVE);
  view.setUint8(1, slot & 0xff);
  view.setUint8(2, lane & 0xff);
  view.setInt16(3, clampInt16Safe(Math.round(y * 100)), true);
  view.setUint16(5, Math.max(0, Math.min(65535, Math.round(distance))), true);
  view.setUint8(7, flags & 0xff);
  view.setUint8(8, coins & 0xff);
}

export function decodeSkyRailMoveInto(bytes: Uint8Array, out: DecodedSkyRailMove): boolean {
  if (bytes.byteLength < SKYRAIL_MOVE_PACKET_BYTES || bytes[0] !== OP_SKYRAIL_MOVE) return false;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const flags = view.getUint8(7);
  out.slot = view.getUint8(1);
  out.lane = view.getUint8(2);
  out.y = view.getInt16(3, true) / 100;
  out.distance = view.getUint16(5, true);
  out.jumping = (flags & SKYRAIL_FLAG_JUMPING) !== 0;
  out.rolling = (flags & SKYRAIL_FLAG_ROLLING) !== 0;
  out.stunned = (flags & SKYRAIL_FLAG_STUNNED) !== 0;
  out.finished = (flags & SKYRAIL_FLAG_FINISHED) !== 0;
  out.coins = view.getUint8(8);
  return true;
}

export function toUint8View(raw: unknown): Uint8Array | null {
  if (raw instanceof ArrayBuffer) return new Uint8Array(raw);
  if (ArrayBuffer.isView(raw)) {
    return new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength);
  }
  return null;
}
