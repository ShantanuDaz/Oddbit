import * as THREE from 'three';
import { AssetDisposal } from '../../core/AssetDisposal';
import type { SectorBlueprint } from './BlueprintTypes';

export interface SectorStreamerOptions {
  /** Radius (meters) inside which sectors stay loaded. */
  loadRadius?: number;
  /** Extra hysteresis buffer (meters) before unloading distant sectors. */
  unloadBuffer?: number;
  /** Optional custom builder for `live` sectors; falls back to placeholder when omitted. */
  buildSector?: (sector: SectorBlueprint) => THREE.Group;
  /** Optional callback fired whenever a sector mounts or unmounts. */
  onSectorChange?: (sectorId: string, mounted: boolean) => void;
}

/**
 * Lightweight distance-based sector streamer for large Blueprint-First planets.
 * Ready to wire into Pass 2+ 3D planet builders. Unbuilt (`under-development` /
 * `planned`) sectors automatically receive cute striped road barriers and a
 * floating holo-sign.
 */
export class SectorStreamer {
  private readonly parent: THREE.Group;
  private readonly sectors: SectorBlueprint[];
  private readonly loadRadius: number;
  private readonly unloadRadius: number;
  private readonly buildSector?: (sector: SectorBlueprint) => THREE.Group;
  private readonly onSectorChange?: (sectorId: string, mounted: boolean) => void;
  private readonly activeGroups = new Map<string, THREE.Group>();

  constructor(
    parent: THREE.Group,
    sectors: SectorBlueprint[],
    options: SectorStreamerOptions = {},
  ) {
    this.parent = parent;
    this.sectors = sectors;
    this.loadRadius = options.loadRadius ?? 520;
    this.unloadRadius = this.loadRadius + (options.unloadBuffer ?? 110);
    this.buildSector = options.buildSector;
    this.onSectorChange = options.onSectorChange;
  }

  /** Streams in active/adjacent sectors and disposes distant sector groups cleanly. */
  update(playerX: number, playerZ: number): void {
    for (let i = 0; i < this.sectors.length; i++) {
      const sector = this.sectors[i];
      const dx = playerX - sector.center.x;
      const dz = playerZ - sector.center.z;
      const dist = Math.hypot(dx, dz);
      const loaded = this.activeGroups.has(sector.id);

      if (!loaded && dist <= this.loadRadius + sector.radius) {
        const group =
          sector.buildStatus === 'live' && this.buildSector
            ? this.buildSector(sector)
            : this.buildUnderDevelopmentPlaceholder(sector);
        group.name = `sector_${sector.id}`;
        this.activeGroups.set(sector.id, group);
        this.parent.add(group);
        this.onSectorChange?.(sector.id, true);
      } else if (loaded && dist > this.unloadRadius + sector.radius) {
        this.unloadSector(sector.id);
      }
    }
  }

  /** Returns IDs of currently mounted sectors. */
  getActiveSectorIds(): string[] {
    return Array.from(this.activeGroups.keys());
  }

  /** Immediately unmounts and disposes all active sector groups. */
  disposeAll(): void {
    for (const id of Array.from(this.activeGroups.keys())) {
      this.unloadSector(id);
    }
  }

  private unloadSector(sectorId: string): void {
    const group = this.activeGroups.get(sectorId);
    if (!group) return;
    this.activeGroups.delete(sectorId);
    this.parent.remove(group);
    AssetDisposal.disposeGroup(group);
    this.onSectorChange?.(sectorId, false);
  }

  /**
   * Builds a stylized cute construction boundary for unbuilt sectors:
   * striped road barriers around the perimeter entry + a floating holo-sign.
   */
  buildUnderDevelopmentPlaceholder(sector: SectorBlueprint): THREE.Group {
    const group = new THREE.Group();
    group.name = `placeholder_${sector.id}`;
    group.position.set(sector.center.x, 0, sector.center.z);

    // Striped barrier material (cream + warm tangerine)
    const stripeCanvas = document.createElement('canvas');
    stripeCanvas.width = 128;
    stripeCanvas.height = 32;
    const sctx = stripeCanvas.getContext('2d');
    if (sctx) {
      sctx.fillStyle = '#fff6e6';
      sctx.fillRect(0, 0, 128, 32);
      sctx.fillStyle = '#ff8b4a';
      for (let x = -32; x < 160; x += 32) {
        sctx.beginPath();
        sctx.moveTo(x, 0);
        sctx.lineTo(x + 16, 0);
        sctx.lineTo(x + 32, 32);
        sctx.lineTo(x + 16, 32);
        sctx.closePath();
        sctx.fill();
      }
    }
    const stripeTex = new THREE.CanvasTexture(stripeCanvas);
    stripeTex.colorSpace = THREE.SRGBColorSpace;
    const barrierMat = new THREE.MeshStandardMaterial({
      map: stripeTex,
      roughness: 0.55,
      metalness: 0.05,
    });
    const postMat = new THREE.MeshStandardMaterial({
      color: 0x3b4958,
      roughness: 0.6,
    });
    const boardGeo = new THREE.BoxGeometry(5.2, 0.72, 0.24);
    const postGeo = new THREE.CylinderGeometry(0.12, 0.15, 1.4, 8);

    // Place 6 friendly striped barriers evenly around the sector ring
    const barrierCount = 6;
    const ringRadius = Math.max(18, Math.min(sector.radius * 0.45, 56));
    for (let i = 0; i < barrierCount; i++) {
      const angle = (i / barrierCount) * Math.PI * 2;
      const barrier = new THREE.Group();
      barrier.position.set(
        Math.cos(angle) * ringRadius,
        0,
        Math.sin(angle) * ringRadius,
      );
      barrier.rotation.y = -angle + Math.PI * 0.5;

      const board = new THREE.Mesh(boardGeo, barrierMat);
      board.position.y = 1.05;
      barrier.add(board);

      const leftPost = new THREE.Mesh(postGeo, postMat);
      leftPost.position.set(-2.1, 0.7, 0);
      barrier.add(leftPost);

      const rightPost = new THREE.Mesh(postGeo, postMat);
      rightPost.position.set(2.1, 0.7, 0);
      barrier.add(rightPost);

      group.add(barrier);
    }

    // Floating cute holo-sign above sector center
    const signCanvas = document.createElement('canvas');
    signCanvas.width = 512;
    signCanvas.height = 192;
    const ctx = signCanvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = 'rgba(255, 248, 236, 0.94)';
      ctx.strokeStyle = '#ff9a52';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.roundRect(12, 12, 488, 168, 36);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#d96b27';
      ctx.font = '800 34px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('UNDER DEVELOPMENT', 256, 82);

      ctx.fillStyle = '#2d4054';
      ctx.font = '700 28px Inter, system-ui, sans-serif';
      ctx.fillText(`${sector.code} · ${sector.name}`, 256, 134);
    }

    const signTex = new THREE.CanvasTexture(signCanvas);
    signTex.colorSpace = THREE.SRGBColorSpace;
    const signMat = new THREE.SpriteMaterial({
      map: signTex,
      transparent: true,
      depthWrite: false,
    });
    const sign = new THREE.Sprite(signMat);
    sign.position.set(0, 7.5, 0);
    sign.scale.set(16, 6, 1);
    group.add(sign);

    return group;
  }
}
