import * as THREE from 'three';
import { PALETTE } from '../core/Palette';

export interface Projectile {
  active: boolean;
  isEnemy: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  mesh: THREE.Mesh;
}

/**
 * Fixed pool of 50 orbs; toggles .visible instead of scene.add/remove.
 */
export class ProjectilePool {
  private readonly pool: Projectile[] = [];
  private readonly playerMat: THREE.MeshStandardMaterial;
  private readonly enemyMat: THREE.MeshStandardMaterial;

  constructor(scene: THREE.Scene, count = 50) {
    const geo = new THREE.OctahedronGeometry(0.18, 1);
    this.playerMat = new THREE.MeshStandardMaterial({
      color: PALETTE.HERO1_CORE,
      emissive: PALETTE.RESONANCE_CYAN,
      emissiveIntensity: 1.75,
      roughness: 0.2,
    });
    this.enemyMat = new THREE.MeshStandardMaterial({
      color: PALETTE.ALERT_CRIMSON,
      emissive: PALETTE.ALERT_CRIMSON,
      emissiveIntensity: 1.75,
      roughness: 0.2,
    });

    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(geo, this.playerMat);
      mesh.visible = false;
      scene.add(mesh);
      this.pool.push({
        active: false,
        isEnemy: false,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        mesh,
      });
    }
  }

  public spawn(
    x: number,
    y: number,
    z: number,
    dirX: number,
    dirZ: number,
    speed: number,
    isEnemy: boolean,
    dirY = 0
  ): void {
    for (let i = 0; i < this.pool.length; i++) {
      const p = this.pool[i];
      if (p.active) continue;
      p.active = true;
      p.isEnemy = isEnemy;
      p.x = x;
      p.y = y;
      p.z = z;
      p.vx = dirX * speed;
      p.vy = dirY * speed;
      p.vz = dirZ * speed;
      p.life = 1.65;
      p.mesh.material = isEnemy ? this.enemyMat : this.playerMat;
      p.mesh.position.set(x, y, z);
      p.mesh.visible = true;
      return;
    }
  }

  public update(dt: number): void {
    for (let i = 0; i < this.pool.length; i++) {
      const p = this.pool[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.mesh.position.set(p.x, p.y, p.z);
      p.mesh.rotation.y += 6 * dt;
    }
  }

  public getActive(): readonly Projectile[] {
    return this.pool;
  }

  public clearAll(): void {
    for (let i = 0; i < this.pool.length; i++) {
      this.pool[i].active = false;
      this.pool[i].mesh.visible = false;
    }
  }
}
