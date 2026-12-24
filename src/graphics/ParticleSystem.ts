import * as THREE from 'three';
import { PALETTE } from '../core/Palette';

interface AtmosphericMote {
  isPetal: boolean;
  x: number;
  y: number;
  z: number;
  vy: number;
  driftSpeed: number;
  phase: number;
  sx: number;
  sy: number;
  sz: number;
}

interface SparkParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

interface DustParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  baseScale: number;
}

interface ShockwaveRing {
  active: boolean;
  life: number;
  maxLife: number;
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
}

/**
 * Pre-allocated GPU particle pool for drifting pollen, impact sparks,
 * footstep/landing dust puffs, and radial shockwave rings.
 * Zero per-frame allocations.
 */
export class ParticleSystem {
  public readonly group = new THREE.Group();

  private readonly motes: AtmosphericMote[] = [];
  private readonly moteMesh: THREE.InstancedMesh;
  private elapsed = 0;

  private readonly sparks: SparkParticle[] = [];
  private readonly sparkMesh: THREE.InstancedMesh;

  private readonly dust: DustParticle[] = [];
  private readonly dustMesh: THREE.InstancedMesh;

  private readonly shockwaves: ShockwaveRing[] = [];
  private readonly dummy = new THREE.Object3D();
  private readonly jetSparkColor = new THREE.Color();

  constructor(pollenCount = 90, sparkPoolSize = 48, dustPoolSize = 32) {
    // 1. Pooled slow-drifting golden pollen motes & occasional falling leaf petals (single InstancedMesh)
    const moteGeo = new THREE.PlaneGeometry(0.11, 0.08);
    const moteMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    });
    this.moteMesh = new THREE.InstancedMesh(moteGeo, moteMat, Math.max(1, pollenCount));
    this.moteMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.moteMesh.frustumCulled = false;
    this.moteMesh.visible = pollenCount > 0;

    const petalColors = [0xf2c14e, 0xf7a8b0, 0x9be068];
    const tmpColor = new THREE.Color();
    for (let i = 0; i < pollenCount; i++) {
      const isPetal = i % 6 === 0;
      const x = (Math.random() - 0.5) * 34;
      const y = Math.random() * 6.8;
      const z = (Math.random() - 0.5) * 34 - 4;
      const scale = isPetal ? 1.15 + Math.random() * 0.45 : 0.65 + Math.random() * 0.45;
      this.motes.push({
        isPetal,
        x,
        y,
        z,
        vy: isPetal ? -(0.35 + Math.random() * 0.28) : 0.18 + Math.random() * 0.22,
        driftSpeed: 0.4 + Math.random() * 0.6,
        phase: Math.random() * Math.PI * 2,
        sx: scale,
        sy: isPetal ? scale * 0.72 : scale,
        sz: scale,
      });
      this.dummy.position.set(x, y, z);
      this.dummy.scale.set(scale, isPetal ? scale * 0.72 : scale, scale);
      this.dummy.updateMatrix();
      this.moteMesh.setMatrixAt(i, this.dummy.matrix);
      tmpColor.setHex(
        isPetal ? petalColors[i % petalColors.length] : PALETTE.FLOWER_CREAM
      );
      this.moteMesh.setColorAt(i, tmpColor);
    }
    this.moteMesh.instanceMatrix.needsUpdate = true;
    if (this.moteMesh.instanceColor) this.moteMesh.instanceColor.needsUpdate = true;
    this.group.add(this.moteMesh);

    // 2. Pooled impact sparks via single InstancedMesh
    const sparkGeo = new THREE.OctahedronGeometry(0.08, 0);
    const sparkMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.sparkMesh = new THREE.InstancedMesh(sparkGeo, sparkMat, sparkPoolSize);
    this.sparkMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.sparkMesh.frustumCulled = false;

    const defaultSparkColor = new THREE.Color(PALETTE.HERO1_CORE);
    for (let i = 0; i < sparkPoolSize; i++) {
      this.sparks.push({
        active: false,
        x: 0,
        y: -999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.4,
      });
      this.dummy.position.set(0, -999, 0);
      this.dummy.scale.setScalar(0);
      this.dummy.updateMatrix();
      this.sparkMesh.setMatrixAt(i, this.dummy.matrix);
      this.sparkMesh.setColorAt(i, defaultSparkColor);
    }
    this.sparkMesh.instanceMatrix.needsUpdate = true;
    if (this.sparkMesh.instanceColor) this.sparkMesh.instanceColor.needsUpdate = true;
    this.group.add(this.sparkMesh);

    // 3. Pooled footstep / jump-landing dust puffs
    const dustGeo = new THREE.IcosahedronGeometry(0.11, 0);
    const dustMat = new THREE.MeshBasicMaterial({
      color: PALETTE.STONE_SUNLIT,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    this.dustMesh = new THREE.InstancedMesh(dustGeo, dustMat, dustPoolSize);
    this.dustMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.dustMesh.frustumCulled = false;

    for (let i = 0; i < dustPoolSize; i++) {
      this.dust.push({
        active: false,
        x: 0,
        y: -999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.35,
        baseScale: 1,
      });
      this.dummy.position.set(0, -999, 0);
      this.dummy.scale.setScalar(0);
      this.dummy.updateMatrix();
      this.dustMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.dustMesh.instanceMatrix.needsUpdate = true;
    this.group.add(this.dustMesh);

    // 4. Pooled radial shockwave rings
    const ringGeo = new THREE.RingGeometry(0.45, 0.58, 24);
    ringGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 4; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: PALETTE.RESONANCE_CYAN,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.shockwaves.push({
        active: false,
        life: 0,
        maxLife: 0.32,
        mesh,
        mat,
      });
    }
  }

  public spawnSeverSparks(x: number, y: number, z: number, count = 8): void {
    const tmpColor = new THREE.Color(PALETTE.HERO1_CORE);
    let spawned = 0;
    for (let i = 0; i < this.sparks.length && spawned < count; i++) {
      const s = this.sparks[i];
      if (s.active) continue;
      const angle = (spawned / count) * Math.PI * 2 + Math.random() * 0.4;
      const speed = 2.4 + Math.random() * 2.6;
      s.active = true;
      s.x = x;
      s.y = y;
      s.z = z;
      s.vx = Math.cos(angle) * speed;
      s.vy = 1.6 + Math.random() * 2.2;
      s.vz = Math.sin(angle) * speed;
      s.life = 0;
      s.maxLife = 0.35 + Math.random() * 0.15;
      this.sparkMesh.setColorAt(i, tmpColor);
      spawned += 1;
    }
    if (spawned > 0 && this.sparkMesh.instanceColor) {
      this.sparkMesh.instanceColor.needsUpdate = true;
    }
  }

  public spawnJetpackExhaust(x: number, y: number, z: number, isBoosted = false): void {
    const sparkColor = this.jetSparkColor;
    let sparksSpawned = 0;
    for (let i = 0; i < this.sparks.length && sparksSpawned < 2; i++) {
      const s = this.sparks[i];
      if (s.active) continue;
      const warm = Math.random() > 0.35;
      sparkColor.setHex(isBoosted ? (warm ? 0xffd266 : 0x9cf7ff) : warm ? 0xffa838 : 0x5ef2ff);
      s.active = true;
      s.x = x + (Math.random() - 0.5) * 0.06;
      s.y = y;
      s.z = z + (Math.random() - 0.5) * 0.06;
      s.vx = (Math.random() - 0.5) * 0.9;
      s.vy = -(3.2 + Math.random() * (isBoosted ? 2.6 : 1.5));
      s.vz = (Math.random() - 0.5) * 0.9;
      s.life = 0;
      s.maxLife = 0.22 + Math.random() * 0.12;
      this.sparkMesh.setColorAt(i, sparkColor);
      sparksSpawned += 1;
    }
    if (sparksSpawned > 0 && this.sparkMesh.instanceColor) {
      this.sparkMesh.instanceColor.needsUpdate = true;
    }

    // Soft downward smoke puff
    for (let i = 0; i < this.dust.length; i++) {
      const d = this.dust[i];
      if (d.active) continue;
      d.active = true;
      d.x = x + (Math.random() - 0.5) * 0.08;
      d.y = y - 0.06;
      d.z = z + (Math.random() - 0.5) * 0.08;
      d.vx = (Math.random() - 0.5) * 0.45;
      d.vy = -(1.4 + Math.random() * 0.7);
      d.vz = (Math.random() - 0.5) * 0.45;
      d.life = 0;
      d.maxLife = 0.3 + Math.random() * 0.14;
      d.baseScale = isBoosted ? 0.95 : 0.65;
      break;
    }
  }

  public spawnDustPuff(x: number, y: number, z: number, count = 3): void {
    let spawned = 0;
    for (let i = 0; i < this.dust.length && spawned < count; i++) {
      const d = this.dust[i];
      if (d.active) continue;
      const angle = (spawned / count) * Math.PI * 2 + Math.random() * 0.8;
      const speed = 0.6 + Math.random() * 0.9;
      d.active = true;
      d.x = x + (Math.random() - 0.5) * 0.2;
      d.y = y + 0.08;
      d.z = z + (Math.random() - 0.5) * 0.2;
      d.vx = Math.cos(angle) * speed;
      d.vy = 0.45 + Math.random() * 0.45;
      d.vz = Math.sin(angle) * speed;
      d.life = 0;
      d.maxLife = 0.28 + Math.random() * 0.12;
      d.baseScale = 0.7 + Math.random() * 0.55;
      spawned += 1;
    }
  }

  public spawnShockwave(x: number, y: number, z: number, colorHex: number = PALETTE.RESONANCE_CYAN): void {
    for (let i = 0; i < this.shockwaves.length; i++) {
      const sw = this.shockwaves[i];
      if (sw.active) continue;
      sw.active = true;
      sw.life = 0;
      sw.mat.color.setHex(colorHex);
      sw.mat.opacity = 0.95;
      sw.mesh.position.set(x, y + 0.15, z);
      sw.mesh.scale.setScalar(0.5);
      sw.mesh.visible = true;
      return;
    }
  }

  public update(dt: number, cameraPos?: THREE.Vector3): void {
    this.elapsed += dt;
    for (let i = 0; i < this.motes.length; i++) {
      const m = this.motes[i];
      m.y += m.vy * dt;
      let px = m.x;
      let pz = m.z;
      if (m.isPetal) {
        if (m.y < -0.25) m.y = 6.2 + (i % 5) * 0.25;
        const sway = Math.sin(this.elapsed * 1.4 + m.phase);
        px = m.x + sway * 0.45;
        pz = m.z + Math.cos(this.elapsed * 1.1 + m.phase) * 0.35;
        this.dummy.position.set(px, m.y, pz);
        this.dummy.rotation.set(this.elapsed * 1.6 + m.phase, this.elapsed * 0.9, sway * 0.7);
      } else {
        if (m.y > 7.2) m.y = -0.5;
        const sway = Math.sin(this.elapsed * m.driftSpeed + m.phase);
        px = m.x + sway * 0.3;
        pz = m.z + Math.cos(this.elapsed * 0.6 + m.phase) * 0.25;
        this.dummy.position.set(px, m.y, pz);
        this.dummy.rotation.set(0.4, this.elapsed * 0.5 + m.phase, 0);
      }
      // Shrink motes that drift close to the camera lens so they never appear as giant flat polygons
      let nearFade = 1;
      if (cameraPos) {
        const dx = px - cameraPos.x;
        const dy = m.y - cameraPos.y;
        const dz = pz - cameraPos.z;
        const dSq = dx * dx + dy * dy + dz * dz;
        if (dSq < 12.25) {
          nearFade = Math.max(0, (Math.sqrt(dSq) - 1.5) / 2.0);
        }
      }
      this.dummy.scale.set(m.sx * nearFade, m.sy * nearFade, m.sz * nearFade);
      this.dummy.updateMatrix();
      this.moteMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.moteMesh.instanceMatrix.needsUpdate = true;

    let sparksChanged = false;
    for (let i = 0; i < this.sparks.length; i++) {
      const s = this.sparks[i];
      if (!s.active) continue;
      sparksChanged = true;
      s.life += dt;
      if (s.life >= s.maxLife) {
        s.active = false;
        this.dummy.position.set(0, -999, 0);
        this.dummy.scale.setScalar(0);
        this.dummy.updateMatrix();
        this.sparkMesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }
      s.vy -= 8.0 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      this.dummy.position.set(s.x, s.y, s.z);
      this.dummy.scale.setScalar(1 - s.life / s.maxLife);
      this.dummy.updateMatrix();
      this.sparkMesh.setMatrixAt(i, this.dummy.matrix);
    }
    if (sparksChanged) this.sparkMesh.instanceMatrix.needsUpdate = true;

    let dustChanged = false;
    for (let i = 0; i < this.dust.length; i++) {
      const d = this.dust[i];
      if (!d.active) continue;
      dustChanged = true;
      d.life += dt;
      if (d.life >= d.maxLife) {
        d.active = false;
        this.dummy.position.set(0, -999, 0);
        this.dummy.scale.setScalar(0);
        this.dummy.updateMatrix();
        this.dustMesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.z += d.vz * dt;
      const t = d.life / d.maxLife;
      this.dummy.position.set(d.x, d.y, d.z);
      this.dummy.scale.setScalar(d.baseScale * (1 - t * 0.7));
      this.dummy.updateMatrix();
      this.dustMesh.setMatrixAt(i, this.dummy.matrix);
    }
    if (dustChanged) this.dustMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < this.shockwaves.length; i++) {
      const sw = this.shockwaves[i];
      if (!sw.active) continue;
      sw.life += dt;
      const t = sw.life / sw.maxLife;
      if (t >= 1) {
        sw.active = false;
        sw.mesh.visible = false;
        continue;
      }
      sw.mesh.scale.setScalar(0.5 + t * 3.6);
      sw.mat.opacity = 0.95 * (1 - t);
    }
  }
}
