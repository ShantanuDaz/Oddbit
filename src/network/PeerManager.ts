import Peer, { type DataConnection } from 'peerjs';
import type { HeroConfig } from '../core/types';
import type { ReliableNetEvent, WorldSnapshot } from './StateSerializer';

export interface PeerHandlers {
  onSnapshot?: (snapshot: WorldSnapshot) => void;
  onReliableEvent?: (event: ReliableNetEvent, fromPeerId: string) => void;
  onPeerConnected?: (peerId: string) => void;
  onPeerDisconnected?: (peerId: string) => void;
}

/**
 * PeerJS Star Topology (Host-Authoritative, 1-5 Players).
 * Dual Channels:
 * - { reliable: false } for 30Hz movement inputs & world snapshots
 * - { reliable: true } for join config, combat events, key fragments, level transitions
 */
export class PeerManager {
  private peer: Peer | null = null;
  private isHost = false;
  private readonly unreliableConns = new Map<string, DataConnection>();
  private readonly reliableConns = new Map<string, DataConnection>();
  private readonly handlers: PeerHandlers;

  constructor(handlers: PeerHandlers = {}) {
    this.handlers = handlers;
  }

  public hostRoom(roomId?: string): Promise<string> {
    this.isHost = true;
    return new Promise((resolve, reject) => {
      const peer = roomId ? new Peer(roomId) : new Peer();
      this.peer = peer;

      peer.on('open', (id) => resolve(id));
      peer.on('error', (err) => reject(err));
      peer.on('connection', (conn) => this.registerConnection(conn));
    });
  }

  public joinRoom(hostId: string, localConfig: HeroConfig): Promise<void> {
    this.isHost = false;
    return new Promise((resolve, reject) => {
      const peer = new Peer();
      this.peer = peer;

      peer.on('open', () => {
        const rel = peer.connect(hostId, { reliable: true, metadata: { channel: 'reliable' } });
        const unrel = peer.connect(hostId, { reliable: false, metadata: { channel: 'unreliable' } });
        this.registerConnection(rel);
        this.registerConnection(unrel);

        rel.on('open', () => {
          rel.send({ type: 'JOIN_CONFIG', config: localConfig } satisfies ReliableNetEvent);
          resolve();
        });
      });
      peer.on('error', (err) => reject(err));
    });
  }

  private registerConnection(conn: DataConnection): void {
    const isReliable = (conn.metadata as { channel?: string } | undefined)?.channel !== 'unreliable';

    conn.on('open', () => {
      if (isReliable) {
        this.reliableConns.set(conn.peer, conn);
        this.handlers.onPeerConnected?.(conn.peer);
      } else {
        this.unreliableConns.set(conn.peer, conn);
      }
    });

    conn.on('data', (data) => {
      if (isReliable) {
        this.handlers.onReliableEvent?.(data as ReliableNetEvent, conn.peer);
      } else {
        this.handlers.onSnapshot?.(data as WorldSnapshot);
      }
    });

    conn.on('close', () => {
      this.reliableConns.delete(conn.peer);
      this.unreliableConns.delete(conn.peer);
      this.handlers.onPeerDisconnected?.(conn.peer);
    });
  }

  public broadcastSnapshot(snapshot: WorldSnapshot): void {
    if (!this.isHost) return;
    for (const conn of this.unreliableConns.values()) {
      if (conn.open) conn.send(snapshot);
    }
  }

  public sendReliableEvent(event: ReliableNetEvent): void {
    for (const conn of this.reliableConns.values()) {
      if (conn.open) conn.send(event);
    }
  }

  public getConnectedCount(): number {
    return 1 + this.reliableConns.size;
  }

  public dispose(): void {
    this.reliableConns.clear();
    this.unreliableConns.clear();
    this.peer?.destroy();
    this.peer = null;
  }
}
