import * as THREE from 'three';

interface LaserEntry {
  active: boolean;
  life: number;
  maxLife: number;
  group: THREE.Group;
  coreMat: THREE.MeshBasicMaterial;
  glowMat: THREE.MeshBasicMaterial;
}

const _start = new THREE.Vector3();
const _end = new THREE.Vector3();
const _mid = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

/**
 * Pooled sci-fi laser beams fired directly from the hero's Space Gun muzzle.
 * Each beam renders a bright white-hot core inside an additive cyan outer sheath.
 */
export class LaserBeamPool {
  private readonly pool: LaserEntry[] = [];
  private readonly coreGeo = new THREE.CylinderGeometry(0.028, 0.028, 1, 6);
  private readonly glowGeo = new THREE.CylinderGeometry(0.085, 0.085, 1, 8);

  constructor(scene: THREE.Scene, count = 12) {
    for (let i = 0; i < count; i++) {
      const group = new THREE.Group();
      group.visible = false;

      const coreMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const glowMat = new THREE.MeshBasicMaterial({
        color: 0x2ee6d6,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });

      const core = new THREE.Mesh(this.coreGeo, coreMat);
      const glow = new THREE.Mesh(this.glowGeo, glowMat);
      group.add(glow, core);
      scene.add(group);

      this.pool.push({
        active: false,
        life: 0,
        maxLife: 0.14,
        group,
        coreMat,
        glowMat,
      });
    }
  }

  public spawn(
    sx: number,
    sy: number,
    sz: number,
    ex: number,
    ey: number,
    ez: number,
    colorHex = 0x2ee6d6
  ): void {
    for (let i = 0; i < this.pool.length; i++) {
      const entry = this.pool[i];
      if (entry.active) continue;

      _start.set(sx, sy, sz);
      _end.set(ex, ey, ez);
      _dir.subVectors(_end, _start);
      const len = Math.max(0.1, _dir.length());
      _dir.divideScalar(len);
      _mid.addVectors(_start, _end).multiplyScalar(0.5);

      entry.active = true;
      entry.life = 0;
      entry.maxLife = 0.13;
      entry.glowMat.color.setHex(colorHex);
      entry.coreMat.opacity = 1;
      entry.glowMat.opacity = 0.78;
      entry.group.position.copy(_mid);
      entry.group.quaternion.setFromUnitVectors(_up, _dir);
      entry.group.scale.set(1, len, 1);
      entry.group.visible = true;
      return;
    }
  }

  public update(dt: number): void {
    for (let i = 0; i < this.pool.length; i++) {
      const entry = this.pool[i];
      if (!entry.active) continue;
      entry.life += dt;
      const t = entry.life / entry.maxLife;
      if (t >= 1) {
        entry.active = false;
        entry.group.visible = false;
        continue;
      }
      const fade = 1 - t;
      entry.coreMat.opacity = fade;
      entry.glowMat.opacity = fade * 0.75;
      const thickness = Math.max(0.18, 1 - t * 0.75);
      entry.group.scale.x = thickness;
      entry.group.scale.z = thickness;
    }
  }

  public clearAll(): void {
    for (let i = 0; i < this.pool.length; i++) {
      this.pool[i].active = false;
      this.pool[i].group.visible = false;
    }
  }
}
