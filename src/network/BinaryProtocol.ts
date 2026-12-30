import type { EmoteKind } from '../state/useGameStore';

export const OP_MOVE = 0x01;
export const OP_SWORD = 0x02;
export const OP_SHOT = 0x03;
export const OP_SKYRAIL_MOVE = 0x04;
export const OP_JSON = 0x7f;

export const MOVE_PACKET_BYTES = 12;
export const SWORD_PACKET_BYTES = 5;
export const SHOT_PACKET_BYTES = 11;
export const SKYRAIL_MOVE_PACKET_BYTES = 9;

export const SKYRAIL_FLAG_JUMPING = 1 << 0;
export const SKYRAIL_FLAG_ROLLING = 1 << 1;
export const SKYRAIL_FLAG_STUNNED = 1 << 2;
export const SKYRAIL_FLAG_FINISHED = 1 << 3;

export const FLAG_GROUNDED = 1 << 0;
export const FLAG_JETPACK = 1 << 1;
export const FLAG_WEAPON_GUN = 1 << 2;
export const FLAG_SPRINTING = 1 << 3;

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

export function interiorIdToCode(interiorId: string | null): number {
  if (!interiorId) return 0;
  if (interiorId.includes('home') || interiorId.includes('terrace')) return 1;
  if (interiorId.includes('workshop')) return 2;
  if (interiorId.includes('arcade')) return 3;
  return 1;
}

export function codeToInteriorId(code: number): string | null {
  if (code === 1) return 'solterra-hero-home';
  if (code === 2) return 'solterra-workshop';
  if (code === 3) return 'solterra-arcade';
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

function clampInt16(v: number): number {
  if (v > 32767) return 32767;
  if (v < -32768) return -32768;
  return v | 0;
}

function clampInt8(v: number): number {
  if (v > 127) return 127;
  if (v < -128) return -128;
  return v | 0;
}

function clampUint8(v: number): number {
  if (v > 255) return 255;
  if (v < 0) return 0;
  return v | 0;
}

function wrapAngleRad(rad: number): number {
  let a = rad % (Math.PI * 2);
  if (a > Math.PI) a -= Math.PI * 2;
  if (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export interface DecodedMove {
  slot: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  grounded: boolean;
  isJetpacking: boolean;
  weapon: 'gun' | 'sword';
  isSprinting: boolean;
  interiorCode: number;
  emote: EmoteKind | null;
}

export interface DecodedSword {
  slot: number;
  comboStep: number;
  yaw: number;
}

export interface DecodedShot {
  slot: number;
  ox: number;
  oy: number;
  oz: number;
  dx: number;
  dy: number;
  dz: number;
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

/** Zero-allocation binary packet encoder with pre-allocated ArrayBuffers. */
export class BinaryPacketCodec {
  public readonly moveBuf = new ArrayBuffer(MOVE_PACKET_BYTES);
  public readonly moveView = new DataView(this.moveBuf);
  public readonly moveBytes = new Uint8Array(this.moveBuf);
  public readonly lastMoveBytes = new Uint8Array(MOVE_PACKET_BYTES);

  public readonly swordBuf = new ArrayBuffer(SWORD_PACKET_BYTES);
  public readonly swordView = new DataView(this.swordBuf);

  public readonly shotBuf = new ArrayBuffer(SHOT_PACKET_BYTES);
  public readonly shotView = new DataView(this.shotBuf);

  public readonly skyRailBuf = new ArrayBuffer(SKYRAIL_MOVE_PACKET_BYTES);
  public readonly skyRailView = new DataView(this.skyRailBuf);

  public encodeSkyRailMove(
    slot: number,
    lane: number,
    y: number,
    distance: number,
    flags: number,
    coins: number,
  ): ArrayBuffer {
    const v = this.skyRailView;
    v.setUint8(0, OP_SKYRAIL_MOVE);
    v.setUint8(1, clampUint8(slot));
    v.setUint8(2, clampUint8(lane));
    v.setInt16(3, clampInt16(Math.round(y * 100)), true);
    const d = Math.max(0, Math.min(65535, Math.round(distance)));
    v.setUint16(5, d, true);
    v.setUint8(7, clampUint8(flags));
    v.setUint8(8, clampUint8(coins));
    return this.skyRailBuf;
  }

  public encodeMove(
    slot: number,
    x: number,
    y: number,
    z: number,
    yaw: number,
    speed: number,
    grounded: boolean,
    isJetpacking: boolean,
    weapon: 'gun' | 'sword',
    isSprinting: boolean,
    interiorId: string | null,
    emote: EmoteKind | null,
  ): ArrayBuffer {
    let flags = 0;
    if (grounded) flags |= FLAG_GROUNDED;
    if (isJetpacking) flags |= FLAG_JETPACK;
    if (weapon === 'gun') flags |= FLAG_WEAPON_GUN;
    if (isSprinting) flags |= FLAG_SPRINTING;
    flags |= (interiorIdToCode(interiorId) & 0x03) << 4;
    flags |= (emoteToCode(emote) & 0x03) << 6;

    const v = this.moveView;
    v.setUint8(0, OP_MOVE);
    v.setUint8(1, clampUint8(slot));
    v.setInt16(2, clampInt16(Math.round(x * 20)), true);
    v.setInt16(4, clampInt16(Math.round(y * 100)), true);
    v.setInt16(6, clampInt16(Math.round(z * 20)), true);
    v.setInt16(8, clampInt16(Math.round(wrapAngleRad(yaw) * 10000)), true);
    v.setUint8(10, clampUint8(Math.round(speed * 15)));
    v.setUint8(11, flags);
    return this.moveBuf;
  }

  /** Returns true when current move bytes meaningfully differ from the last sent snapshot. */
  public isMoveDirty(): boolean {
    const cur = this.moveBytes;
    const prev = this.lastMoveBytes;
    if (cur[11] !== prev[11] || cur[10] !== prev[10]) return true;
    const curYaw = this.moveView.getInt16(8, true);
    const prevYaw = (prev[8] | (prev[9] << 8)) << 16 >> 16;
    if (Math.abs(curYaw - prevYaw) >= 100) return true; // >= 0.01 rad
    for (let i = 2; i < 8; i++) {
      if (cur[i] !== prev[i]) return true;
    }
    return false;
  }

  public commitLastMove(): void {
    this.lastMoveBytes.set(this.moveBytes);
  }

  public encodeSword(slot: number, comboStep: number, yaw: number): ArrayBuffer {
    const v = this.swordView;
    v.setUint8(0, OP_SWORD);
    v.setUint8(1, clampUint8(slot));
    v.setUint8(2, clampUint8(comboStep & 0x03));
    v.setInt16(3, clampInt16(Math.round(wrapAngleRad(yaw) * 10000)), true);
    return this.swordBuf;
  }

  public encodeShot(
    slot: number,
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
  ): ArrayBuffer {
    const v = this.shotView;
    v.setUint8(0, OP_SHOT);
    v.setUint8(1, clampUint8(slot));
    v.setInt16(2, clampInt16(Math.round(ox * 20)), true);
    v.setInt16(4, clampInt16(Math.round(oy * 100)), true);
    v.setInt16(6, clampInt16(Math.round(oz * 20)), true);
    v.setInt8(8, clampInt8(Math.round(dx * 127)));
    v.setInt8(9, clampInt8(Math.round(dy * 127)));
    v.setInt8(10, clampInt8(Math.round(dz * 127)));
    return this.shotBuf;
  }
}

export function encodeJsonPacket(payload: unknown): Uint8Array {
  const jsonBytes = textEncoder.encode(JSON.stringify(payload));
  const out = new Uint8Array(1 + jsonBytes.length);
  out[0] = OP_JSON;
  out.set(jsonBytes, 1);
  return out;
}

export function toUint8View(raw: unknown): Uint8Array | null {
  if (raw instanceof ArrayBuffer) return new Uint8Array(raw);
  if (ArrayBuffer.isView(raw)) {
    return new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength);
  }
  return null;
}

export function decodeMoveInto(bytes: Uint8Array, out: DecodedMove): boolean {
  if (bytes.byteLength < MOVE_PACKET_BYTES || bytes[0] !== OP_MOVE) return false;
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const flags = v.getUint8(11);
  out.slot = v.getUint8(1);
  out.x = v.getInt16(2, true) / 20;
  out.y = v.getInt16(4, true) / 100;
  out.z = v.getInt16(6, true) / 20;
  out.yaw = v.getInt16(8, true) / 10000;
  out.speed = v.getUint8(10) / 15;
  out.grounded = Boolean(flags & FLAG_GROUNDED);
  out.isJetpacking = Boolean(flags & FLAG_JETPACK);
  out.weapon = flags & FLAG_WEAPON_GUN ? 'gun' : 'sword';
  out.isSprinting = Boolean(flags & FLAG_SPRINTING);
  out.interiorCode = (flags >> 4) & 0x03;
  out.emote = codeToEmote((flags >> 6) & 0x03);
  return true;
}

export function decodeSwordInto(bytes: Uint8Array, out: DecodedSword): boolean {
  if (bytes.byteLength < SWORD_PACKET_BYTES || bytes[0] !== OP_SWORD) return false;
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  out.slot = v.getUint8(1);
  out.comboStep = v.getUint8(2);
  out.yaw = v.getInt16(3, true) / 10000;
  return true;
}

export function decodeShotInto(bytes: Uint8Array, out: DecodedShot): boolean {
  if (bytes.byteLength < SHOT_PACKET_BYTES || bytes[0] !== OP_SHOT) return false;
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  out.slot = v.getUint8(1);
  out.ox = v.getInt16(2, true) / 20;
  out.oy = v.getInt16(4, true) / 100;
  out.oz = v.getInt16(6, true) / 20;
  out.dx = v.getInt8(8) / 127;
  out.dy = v.getInt8(9) / 127;
  out.dz = v.getInt8(10) / 127;
  return true;
}

export function decodeSkyRailMoveInto(bytes: Uint8Array, out: DecodedSkyRailMove): boolean {
  if (bytes.byteLength < SKYRAIL_MOVE_PACKET_BYTES || bytes[0] !== OP_SKYRAIL_MOVE) return false;
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const flags = v.getUint8(7);
  out.slot = v.getUint8(1);
  out.lane = v.getUint8(2);
  out.y = v.getInt16(3, true) / 100;
  out.distance = v.getUint16(5, true);
  out.jumping = Boolean(flags & SKYRAIL_FLAG_JUMPING);
  out.rolling = Boolean(flags & SKYRAIL_FLAG_ROLLING);
  out.stunned = Boolean(flags & SKYRAIL_FLAG_STUNNED);
  out.finished = Boolean(flags & SKYRAIL_FLAG_FINISHED);
  out.coins = v.getUint8(8);
  return true;
}

export function decodeJsonPacket<T>(bytes: Uint8Array): T | null {
  if (bytes.byteLength < 2 || bytes[0] !== OP_JSON) return null;
  try {
    const str = textDecoder.decode(bytes.subarray(1));
    return JSON.parse(str) as T;
  } catch {
    return null;
  }
}
