import * as THREE from 'three';

interface FxParticle {
  active: boolean;
  life: number;
  maxLife: number;
  vx: number;
  vy: number;
  vz: number;
  mesh: THREE.Mesh;
}

/**
 * Zero-allocation pooled VFX bursts for Sky-Rail Rush:
 * coin pickup sparkles, slide boot sparks, jetpack puffs, and Sky-Board shockwave ring.
 */
export class SkyRailFX {
  public readonly group = new THREE.Group();
  private readonly particles: FxParticle[] = [];
  private readonly shockwave: THREE.Mesh;
  private shockwaveLife = 0;

  constructor() {
    const geo = new THREE.OctahedronGeometry(0.16, 0);
    const mat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
    for (let i = 0; i < 42; i++) {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.particles.push({ active: false, life: 0, maxLife: 0.4, vx: 0, vy: 0, vz: 0, mesh });
    }

    this.shockwave = new THREE.Mesh(
      new THREE.TorusGeometry(1.0, 0.14, 8, 28),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.9 }),
    );
    this.shockwave.rotation.x = Math.PI / 2;
    this.shockwave.visible = false;
    this.group.add(this.shockwave);
  }

  public spawnBurst(x: number, y: number, z: number, count: number, spread = 4.2, colorHex?: number): void {
    let spawned = 0;
    for (let i = 0; i < this.particles.length && spawned < count; i++) {
      const p = this.particles[i];
      if (p.active) continue;
      p.active = true;
      p.life = 0;
      p.maxLife = 0.28 + Math.random() * 0.22;
      p.vx = (Math.random() - 0.5) * spread;
      p.vy = 1.6 + Math.random() * spread * 0.65;
      p.vz = (Math.random() - 0.5) * spread;
      p.mesh.position.set(x, y, z);
      p.mesh.scale.setScalar(1);
      p.mesh.visible = true;
      if (colorHex !== undefined) {
        (p.mesh.material as THREE.MeshBasicMaterial).color.setHex(colorHex);
      }
      spawned++;
    }
  }

  public spawnShockwave(x: number, y: number, z: number): void {
    this.shockwave.position.set(x, y + 0.5, z);
    this.shockwave.scale.setScalar(0.6);
    this.shockwave.visible = true;
    this.shockwaveLife = 0.48;
  }

  public update(dt: number): void {
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.vy -= 12 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      const t = 1 - p.life / p.maxLife;
      p.mesh.scale.setScalar(Math.max(0.05, t));
    }

    if (this.shockwaveLife > 0) {
      this.shockwaveLife -= dt;
      const progress = 1 - Math.max(0, this.shockwaveLife) / 0.48;
      this.shockwave.scale.setScalar(0.8 + progress * 9.5);
      (this.shockwave.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - progress) * 0.9);
      if (this.shockwaveLife <= 0) this.shockwave.visible = false;
    }
  }

  public reset(): void {
    for (let i = 0; i < this.particles.length; i++) {
      this.particles[i].active = false;
      this.particles[i].mesh.visible = false;
    }
    this.shockwaveLife = 0;
    this.shockwave.visible = false;
  }
}
