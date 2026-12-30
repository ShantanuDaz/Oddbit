import * as THREE from 'three';
import type { SoundSynth } from '../../audio/SoundSynth';
import { EventBus } from '../../core/EventBus';
import { useGameStore } from '../../state/useGameStore';

export interface SunbitSpawn {
  x: number;
  y: number;
  z: number;
  value?: number;
}

interface ActiveSunbit {
  x: number;
  baseY: number;
  z: number;
  value: number;
  phase: number;
  collected: boolean;
  mesh: THREE.Group;
  ring: THREE.Mesh;
}

/**
 * Lightweight pooled 3D Sunbit Coin pickup system for outdoor exploration (E1 rooftops,
 * Lantern Alley jump-pad arcs, Fountain Square rim). Zero per-frame heap allocations.
 */
export class SunbitsSystem {
  public readonly group = new THREE.Group();
  private readonly coins: ActiveSunbit[] = [];
  private readonly coinGeo: THREE.CylinderGeometry;
  private readonly rimGeo: THREE.TorusGeometry;
  private readonly sunGeo: THREE.OctahedronGeometry;
  private readonly coinMat: THREE.MeshStandardMaterial;
  private readonly coreMat: THREE.MeshStandardMaterial;
  private readonly haloMat: THREE.MeshBasicMaterial;
  private combo = 0;
  private lastPickupTime = -10;

  constructor(spawns: SunbitSpawn[]) {
    this.group.name = 'sunbits_system';
    this.coinGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.13, 16);
    this.coinGeo.rotateZ(Math.PI / 2);
    this.rimGeo = new THREE.TorusGeometry(0.62, 0.045, 6, 20);
    this.rimGeo.rotateX(Math.PI / 2);
    this.sunGeo = new THREE.OctahedronGeometry(0.24, 0);

    this.coinMat = new THREE.MeshStandardMaterial({
      color: 0xffd23f,
      emissive: 0xd97706,
      emissiveIntensity: 0.45,
      metalness: 0.65,
      roughness: 0.22,
    });
    this.coreMat = new THREE.MeshStandardMaterial({
      color: 0xfff8c4,
      emissive: 0xffd23f,
      emissiveIntensity: 0.8,
      roughness: 0.15,
    });
    this.haloMat = new THREE.MeshBasicMaterial({
      color: 0xffe066,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    for (let i = 0; i < spawns.length; i++) {
      const s = spawns[i];
      const holder = new THREE.Group();
      const disc = new THREE.Mesh(this.coinGeo, this.coinMat);
      const star = new THREE.Mesh(this.sunGeo, this.coreMat);
      const ring = new THREE.Mesh(this.rimGeo, this.haloMat);
      ring.position.y = -0.32;
      holder.add(disc, star, ring);
      holder.position.set(s.x, s.y, s.z);
      this.group.add(holder);

      this.coins.push({
        x: s.x,
        baseY: s.y,
        z: s.z,
        value: s.value ?? 5,
        phase: i * 0.63,
        collected: false,
        mesh: holder,
        ring,
      });
    }
  }

  public getRemainingCount(): number {
    let n = 0;
    for (let i = 0; i < this.coins.length; i++) {
      if (!this.coins[i].collected) n++;
    }
    return n;
  }

  public update(elapsed: number, heroPos: THREE.Vector3, audio?: SoundSynth): void {
    const pickupRadiusSq = 1.95 * 1.95;
    for (let i = 0; i < this.coins.length; i++) {
      const c = this.coins[i];
      if (c.collected) continue;

      const bob = Math.sin(elapsed * 2.8 + c.phase) * 0.22;
      const curY = c.baseY + bob;
      c.mesh.position.y = curY;
      c.mesh.rotation.y = elapsed * 2.3 + c.phase;
      const pulse = 0.88 + Math.sin(elapsed * 4.2 + c.phase) * 0.16;
      c.ring.scale.set(pulse, pulse, pulse);

      const dx = heroPos.x - c.x;
      const dz = heroPos.z - c.z;
      const dy = heroPos.y + 0.9 - curY;
      if (dx * dx + dz * dz < pickupRadiusSq && dy * dy < 2.1 * 2.1) {
        c.collected = true;
        c.mesh.visible = false;
        if (elapsed - this.lastPickupTime < 2.2) {
          this.combo += 1;
        } else {
          this.combo = 0;
        }
        this.lastPickupTime = elapsed;
        useGameStore.getState().addSunbits(c.value);
        if (audio) {
          audio.playSunbitChime(this.combo);
        } else {
          EventBus.emit('SUNBIT_COLLECTED', { amount: c.value, combo: this.combo });
        }
        EventBus.emit('TOAST_SHOW', {
          text: `+${c.value} Sunbits`,
          durationMs: 900,
        });
      }
    }
  }

  public dispose(): void {
    this.coinGeo.dispose();
    this.rimGeo.dispose();
    this.sunGeo.dispose();
    this.coinMat.dispose();
    this.coreMat.dispose();
    this.haloMat.dispose();
  }
}
