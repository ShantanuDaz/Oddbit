import type { DataConnection } from 'peerjs';
import {
  JSON_FALLBACK_MOVE_INTERVAL_MS,
  type CoopMessage,
} from './CoopProtocol';
import { toUint8View } from './BinaryProtocol';

export const FAST_DC_LABEL = 'oddbit-fast';
export const FAST_DC_ID = 10; // avoids PeerJS's own SCTP stream IDs (0/1)

export interface FastChannelHandle {
  dc: RTCDataChannel;
  close: () => void;
}

/**
 * Attaches the raw negotiated unreliable binary RTCDataChannel (`oddbit-fast`)
 * directly on the existing PeerJS `RTCPeerConnection` (Channel 2).
 *
 * // voice hook: future spatial audio tracks attach to this same RTCPeerConnection
 */
export function attachFastDataChannel(
  conn: DataConnection,
  onBinary: (bytes: Uint8Array) => void,
  onStateChange?: (state: RTCDataChannelState) => void,
): FastChannelHandle | null {
  const pc = conn.peerConnection;
  if (!pc || typeof pc.createDataChannel !== 'function') {
    console.warn('[CoopTransport] conn.peerConnection missing when attaching fastDc');
    return null;
  }

  let fastDc: RTCDataChannel;
  try {
    fastDc = pc.createDataChannel(FAST_DC_LABEL, {
      negotiated: true,
      id: FAST_DC_ID,
      ordered: false,
      maxRetransmits: 0,
    });
    fastDc.binaryType = 'arraybuffer';
  } catch (err) {
    console.warn('[CoopTransport] createDataChannel(oddbit-fast) failed:', err);
    return null;
  }

  fastDc.onopen = () => {
    onStateChange?.('open');
  };
  fastDc.onclose = () => {
    onStateChange?.('closed');
  };
  fastDc.onerror = () => {
    onStateChange?.(fastDc.readyState);
  };
  fastDc.onmessage = (ev) => {
    const bytes = toUint8View(ev.data);
    if (bytes && bytes.byteLength > 0) {
      onBinary(bytes);
    }
  };

  return {
    dc: fastDc,
    close: () => {
      try {
        fastDc.onmessage = null;
        fastDc.onopen = null;
        fastDc.onclose = null;
        fastDc.onerror = null;
        fastDc.close();
      } catch {
        /* ignore close errors on dead channels */
      }
    },
  };
}

/** Sends raw binary bytes on `fastDc` if open; returns true if sent via UDP-like fast channel. */
export function trySendFast(fastDc: RTCDataChannel | null, bytes: Uint8Array<ArrayBuffer>): boolean {
  if (!fastDc || fastDc.readyState !== 'open') return false;
  try {
    fastDc.send(bytes);
    return true;
  } catch {
    return false;
  }
}

/** Sends a reliable JSON message over the PeerJS `DataConnection` (Channel 1). */
export function sendReliableJson(conn: DataConnection | null, msg: CoopMessage): boolean {
  if (!conn || !conn.open) return false;
  try {
    conn.send(msg);
    return true;
  } catch {
    return false;
  }
}

/**
 * Helper: sends binary on `fastDc` when open, otherwise falls back to throttled (12Hz)
 * compact JSON over the reliable PeerJS channel so no player ever freezes.
 * Returns the updated `lastFallbackAt` timestamp.
 */
export function sendFastOrJsonFallback(
  fastDc: RTCDataChannel | null,
  relConn: DataConnection | null,
  bytes: Uint8Array<ArrayBuffer>,
  buildFallback: () => CoopMessage,
  nowMs: number,
  lastFallbackAt: number,
): number {
  if (trySendFast(fastDc, bytes)) return lastFallbackAt;
  if (nowMs - lastFallbackAt >= JSON_FALLBACK_MOVE_INTERVAL_MS && relConn?.open) {
    sendReliableJson(relConn, buildFallback());
    return nowMs;
  }
  return lastFallbackAt;
}

export function getIceConnectionState(conn: DataConnection | null): RTCIceConnectionState | 'unknown' {
  const pc = conn?.peerConnection;
  if (!pc) return 'unknown';
  return pc.iceConnectionState ?? 'unknown';
}
