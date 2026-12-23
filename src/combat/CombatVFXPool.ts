import * as THREE from 'three';
import { combatVisualConfig } from './combatVisualConfig';

const _start = new THREE.Vector3();
const _end = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _normal = new THREE.Vector3();
const _quat = new THREE.Quaternion();

interface BoltItem {
  active: boolean;
  pos: THREE.Vector3;
  target: THREE.Vector3;
  dir: THREE.Vector3;
  normal: THREE.Vector3;
  speed: number;
  remainingDist: number;
  colorHex: number;
  didHitSurface: boolean;
  onArrive?: (pos: THREE.Vector3, normal: THREE.Vector3, dirX: number, dirZ: number, colorHex: number, didHitSurface: boolean) => void;
  group: THREE.Group;
  coreMat: THREE.MeshBasicMaterial;
  haloMat: THREE.MeshBasicMaterial;
}

interface MuzzleItem {
  active: boolean;
  life: number;
  maxLife: number;
  group: THREE.Group;
  coreMat: THREE.MeshBasicMaterial;
  haloMat: THREE.MeshBasicMaterial;
}

interface RingItem {
  active: boolean;
  life: number;
  maxLife: number;
  maxScale: number;
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
}

interface ScorchItem {
  active: boolean;
  life: number;
  maxLife: number;
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
}

interface SparkItem {
  active: boolean;
  life: number;
  maxLife: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
}

interface CrossFlashItem {
  active: boolean;
  life: number;
  maxLife: number;
  group: THREE.Group;
  mat: THREE.MeshBasicMaterial;
}

interface RibbonItem {
  active: boolean;
  life: number;
  maxLife: number;
  group: THREE.Group;
  innerMat: THREE.MeshBasicMaterial;
  outerMat: THREE.MeshBasicMaterial;
  direction: number;
}

/**
 * Fully pre-allocated, zero-GC object-pooled combat VFX system.
 * Uses layered additive-blended geometry (`AdditiveBlending`, `depthWrite: false`)
 * instead of heavy bloom post-processing so mobile devices maintain 60 FPS.
 */
export class CombatVFXPool {
  private readonly bolts: BoltItem[] = [];
  private readonly muzzles: MuzzleItem[] = [];
  private readonly rings: RingItem[] = [];
  private readonly scorches: ScorchItem[] = [];
  private readonly sparks: SparkItem[] = [];
  private readonly crossFlashes: CrossFlashItem[] = [];
  private readonly ribbons: RibbonItem[] = [];

  constructor(scene: THREE.Scene) {
    const cfg = combatVisualConfig;

    // 1. Two-layer traveling laser bolts (elongated glowing bullet, NOT a full-length torch beam)
    const coreGeo = new THREE.CylinderGeometry(
      cfg.laser.boltCoreRadius * 0.65,
      cfg.laser.boltCoreRadius,
      cfg.laser.boltCoreLength,
      6
    );
    const haloGeo = new THREE.CylinderGeometry(
      cfg.laser.boltHaloRadius * 0.55,
      cfg.laser.boltHaloRadius,
      cfg.laser.boltHaloLength,
      8
    );
    for (let i = 0; i < cfg.pools.beams; i++) {
      const group = new THREE.Group();
      group.visible = false;
      const coreMat = new THREE.MeshBasicMaterial({
        color: cfg.laser.coreColor,
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const haloMat = new THREE.MeshBasicMaterial({
        color: cfg.laser.haloColor,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      group.add(new THREE.Mesh(haloGeo, haloMat), new THREE.Mesh(coreGeo, coreMat));
      scene.add(group);
      this.bolts.push({
        active: false,
        pos: new THREE.Vector3(),
        target: new THREE.Vector3(),
        dir: new THREE.Vector3(),
        normal: new THREE.Vector3(0, 1, 0),
        speed: cfg.laser.boltSpeed,
        remainingDist: 0,
        colorHex: cfg.laser.haloColor,
        didHitSurface: false,
        onArrive: undefined,
        group,
        coreMat,
        haloMat,
      });
    }

    // 2. Two-layer additive star/cone muzzle flashes
    const starGeo = new THREE.PlaneGeometry(1, 0.32);
    const coneGeo = new THREE.ConeGeometry(0.16, 0.55, 6);
    coneGeo.rotateX(Math.PI / 2);
    for (let i = 0; i < cfg.pools.muzzleFlashes; i++) {
      const group = new THREE.Group();
      group.visible = false;
      const coreMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const haloMat = new THREE.MeshBasicMaterial({
        color: cfg.laser.haloColor,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const p1 = new THREE.Mesh(starGeo, coreMat);
      const p2 = new THREE.Mesh(starGeo, haloMat);
      p2.rotation.z = Math.PI * 0.5;
      const cone = new THREE.Mesh(coneGeo, haloMat);
      cone.position.z = 0.22;
      group.add(p1, p2, cone);
      scene.add(group);
      this.muzzles.push({
        active: false,
        life: 0,
        maxLife: cfg.laser.muzzleFlashDuration,
        group,
        coreMat,
        haloMat,
      });
    }

    // 3. Surface-aligned impact rings
    const ringGeo = new THREE.RingGeometry(0.32, 0.5, 20);
    for (let i = 0; i < cfg.pools.impactRings; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: cfg.laser.haloColor,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.visible = false;
      scene.add(mesh);
      this.rings.push({
        active: false,
        life: 0,
        maxLife: cfg.laser.impactRingDuration,
        maxScale: cfg.laser.impactRingMaxScale,
        mesh,
        mat,
      });
    }

    // 4. Cooling scorch / hot-spot decals
    const scorchGeo = new THREE.CircleGeometry(0.24, 14);
    for (let i = 0; i < cfg.pools.scorchDecals; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xff8a3d,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(scorchGeo, mat);
      mesh.visible = false;
      scene.add(mesh);
      this.scorches.push({
        active: false,
        life: 0,
        maxLife: cfg.laser.scorchDuration,
        mesh,
        mat,
      });
    }

    // 5. Elongated directional spark streaks
    const sparkGeo = new THREE.BoxGeometry(0.032, 0.032, 0.28);
    for (let i = 0; i < cfg.pools.sparks; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xfff3c4,
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(sparkGeo, mat);
      mesh.visible = false;
      scene.add(mesh);
      this.sparks.push({
        active: false,
        life: 0,
        maxLife: 0.24,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        mesh,
        mat,
      });
    }

    // 6. Sword cross-shaped hit flash
    const crossGeo = new THREE.PlaneGeometry(0.88, 0.14);
    for (let i = 0; i < cfg.pools.crossFlashes; i++) {
      const group = new THREE.Group();
      group.visible = false;
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const bar1 = new THREE.Mesh(crossGeo, mat);
      const bar2 = new THREE.Mesh(crossGeo, mat);
      bar2.rotation.z = Math.PI * 0.5;
      group.add(bar1, bar2);
      scene.add(group);
      this.crossFlashes.push({ active: false, life: 0, maxLife: 0.11, group, mat });
    }

    // 7. Curved procedural slash arc ribbons (bright white leading edge + vibrant halo)
    const innerArcGeo = new THREE.RingGeometry(0.76, 1.0, 22, 1, -Math.PI * 0.42, Math.PI * 0.84);
    innerArcGeo.rotateX(-Math.PI * 0.5);
    const outerArcGeo = new THREE.RingGeometry(0.54, 1.02, 22, 1, -Math.PI * 0.46, Math.PI * 0.92);
    outerArcGeo.rotateX(-Math.PI * 0.5);
    for (let i = 0; i < cfg.pools.slashRibbons; i++) {
      const group = new THREE.Group();
      group.visible = false;
      const innerMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const outerMat = new THREE.MeshBasicMaterial({
        color: cfg.sword.edgeColor,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const outer = new THREE.Mesh(outerArcGeo, outerMat);
      const inner = new THREE.Mesh(innerArcGeo, innerMat);
      inner.position.y = 0.01;
      group.add(outer, inner);
      scene.add(group);
      this.ribbons.push({
        active: false,
        life: 0,
        maxLife: cfg.sword.ribbonDuration,
        group,
        innerMat,
        outerMat,
        direction: 1,
      });
    }
  }

  public spawnBolt(
    sx: number,
    sy: number,
    sz: number,
    ex: number,
    ey: number,
    ez: number,
    hitNormal: THREE.Vector3,
    didHitSurface: boolean,
    haloHex: number = combatVisualConfig.laser.haloColor,
    onArrive?: (
      pos: THREE.Vector3,
      normal: THREE.Vector3,
      dirX: number,
      dirZ: number,
      colorHex: number,
      didHitSurface: boolean
    ) => void
  ): void {
    for (let i = 0; i < this.bolts.length; i++) {
      const b = this.bolts[i];
      if (b.active) continue;
      _start.set(sx, sy, sz);
      _end.set(ex, ey, ez);
      _dir.subVectors(_end, _start);
      const dist = Math.max(0.2, _dir.length());
      _dir.divideScalar(dist);

      b.active = true;
      b.pos.copy(_start);
      b.target.copy(_end);
      b.dir.copy(_dir);
      b.normal.copy(hitNormal);
      b.speed = combatVisualConfig.laser.boltSpeed;
      b.remainingDist = dist;
      b.colorHex = haloHex;
      b.didHitSurface = didHitSurface;
      b.onArrive = onArrive;
      b.haloMat.color.setHex(haloHex);
      b.coreMat.opacity = 1;
      b.haloMat.opacity = 0.88;
      b.group.position.copy(_start).addScaledVector(_dir, Math.min(dist * 0.5, 0.55));
      b.group.quaternion.setFromUnitVectors(_up, _dir);
      b.group.scale.set(1, Math.min(1, dist / combatVisualConfig.laser.boltHaloLength), 1);
      b.group.visible = true;
      return;
    }
  }

  public spawnMuzzleFlash(
    pos: THREE.Vector3,
    dir: THREE.Vector3,
    colorHex: number = combatVisualConfig.laser.haloColor
  ): void {
    for (let i = 0; i < this.muzzles.length; i++) {
      const m = this.muzzles[i];
      if (m.active) continue;
      m.active = true;
      m.life = 0;
      m.maxLife = combatVisualConfig.laser.muzzleFlashDuration;
      m.haloMat.color.setHex(colorHex);
      m.coreMat.opacity = 1;
      m.haloMat.opacity = 0.9;
      m.group.position.copy(pos);
      _quat.setFromUnitVectors(_normal.set(0, 0, 1), dir);
      m.group.quaternion.copy(_quat);
      // Randomized roll so consecutive shots never look identical
      m.group.rotateZ(Math.random() * Math.PI * 2);
      const s = combatVisualConfig.laser.muzzleFlashScale * (0.9 + Math.random() * 0.25);
      m.group.scale.setScalar(s);
      m.group.visible = true;
      return;
    }
  }

  public spawnImpactRingAndScorch(
    pos: THREE.Vector3,
    normal: THREE.Vector3,
    colorHex: number = combatVisualConfig.laser.haloColor
  ): void {
    _quat.setFromUnitVectors(_normal.set(0, 0, 1), normal);

    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i];
      if (r.active) continue;
      r.active = true;
      r.life = 0;
      r.maxLife = combatVisualConfig.laser.impactRingDuration;
      r.maxScale = combatVisualConfig.laser.impactRingMaxScale;
      r.mat.color.setHex(colorHex);
      r.mat.opacity = 0.95;
      r.mesh.position.copy(pos).addScaledVector(normal, 0.03);
      r.mesh.quaternion.copy(_quat);
      r.mesh.scale.setScalar(0.18);
      r.mesh.visible = true;
      break;
    }

    for (let i = 0; i < this.scorches.length; i++) {
      const sc = this.scorches[i];
      if (sc.active) continue;
      sc.active = true;
      sc.life = 0;
      sc.maxLife = combatVisualConfig.laser.scorchDuration;
      sc.mat.color.setHex(0xff8a3d);
      sc.mat.opacity = 0.72;
      sc.mesh.position.copy(pos).addScaledVector(normal, 0.02);
      sc.mesh.quaternion.copy(_quat);
      sc.mesh.scale.setScalar(0.7 + Math.random() * 0.35);
      sc.mesh.visible = true;
      break;
    }
  }

  public spawnSparks(
    pos: THREE.Vector3,
    normal: THREE.Vector3,
    count: number,
    colorHex: number = 0xfff3c4,
    speed = 6.5
  ): void {
    let spawned = 0;
    for (let i = 0; i < this.sparks.length && spawned < count; i++) {
      const s = this.sparks[i];
      if (s.active) continue;
      s.active = true;
      s.life = 0;
      s.maxLife = 0.16 + Math.random() * 0.14;
      s.pos.copy(pos);
      s.vel
        .set((Math.random() - 0.5) * 1.6, (Math.random() - 0.1) * 1.6, (Math.random() - 0.5) * 1.6)
        .addScaledVector(normal, 1.1)
        .normalize()
        .multiplyScalar(speed * (0.65 + Math.random() * 0.65));
      s.mat.color.setHex(colorHex);
      s.mat.opacity = 1;
      s.mesh.position.copy(s.pos);
      s.mesh.scale.set(1, 1, 0.8 + Math.random() * 0.7);
      s.mesh.visible = true;
      spawned++;
    }
  }

  public spawnCrossFlash(pos: THREE.Vector3, cameraPos: THREE.Vector3, colorHex = 0xffffff): void {
    for (let i = 0; i < this.crossFlashes.length; i++) {
      const c = this.crossFlashes[i];
      if (c.active) continue;
      c.active = true;
      c.life = 0;
      c.maxLife = 0.11;
      c.mat.color.setHex(colorHex);
      c.mat.opacity = 1;
      c.group.position.copy(pos);
      c.group.lookAt(cameraPos);
      c.group.rotateZ(Math.PI * 0.25 + (Math.random() - 0.5) * 0.3);
      c.group.scale.setScalar(0.55);
      c.group.visible = true;
      return;
    }
  }

  public spawnSlashRibbon(
    originX: number,
    originY: number,
    originZ: number,
    yaw: number,
    comboStep: number
  ): void {
    const phase = combatVisualConfig.sword.phases[comboStep] ?? combatVisualConfig.sword.phases[0];
    const isFinisher = comboStep === 2;
    const colorHex = isFinisher
      ? combatVisualConfig.sword.finisherEdgeColor
      : combatVisualConfig.sword.edgeColor;

    for (let i = 0; i < this.ribbons.length; i++) {
      const r = this.ribbons[i];
      if (r.active) continue;
      r.active = true;
      r.life = 0;
      r.maxLife = combatVisualConfig.sword.ribbonDuration * (isFinisher ? 1.25 : 1);
      r.direction = comboStep === 1 ? -1 : 1;
      r.innerMat.color.setHex(0xffffff);
      r.innerMat.opacity = isFinisher ? 1.0 : 0.92;
      r.outerMat.color.setHex(colorHex);
      r.outerMat.opacity = isFinisher ? 0.92 : 0.78;
      r.group.position.set(originX, originY + 0.85, originZ);
      r.group.rotation.set(0, yaw - Math.PI * 0.5, phase.ribbonRoll);
      r.group.scale.setScalar(phase.arcRadius * 0.92);
      r.group.visible = true;
      return;
    }
  }

  public update(dt: number): void {
    // Traveling laser bolts (fast elongated bullet projectiles)
    for (let i = 0; i < this.bolts.length; i++) {
      const b = this.bolts[i];
      if (!b.active) continue;
      const step = b.speed * dt;
      if (step >= b.remainingDist) {
        b.active = false;
        b.group.visible = false;
        const cb = b.onArrive;
        b.onArrive = undefined;
        if (cb) {
          cb(b.target, b.normal, b.dir.x, b.dir.z, b.colorHex, b.didHitSurface);
        }
        continue;
      }
      b.pos.addScaledVector(b.dir, step);
      b.remainingDist -= step;
      b.group.position.copy(b.pos);
    }

    // Muzzle flashes
    for (let i = 0; i < this.muzzles.length; i++) {
      const m = this.muzzles[i];
      if (!m.active) continue;
      m.life += dt;
      const t = m.life / m.maxLife;
      if (t >= 1) {
        m.active = false;
        m.group.visible = false;
        continue;
      }
      const fade = 1 - t;
      m.coreMat.opacity = fade;
      m.haloMat.opacity = fade * 0.85;
      m.group.scale.multiplyScalar(1 + dt * 6);
    }

    // Impact rings
    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i];
      if (!r.active) continue;
      r.life += dt;
      const t = r.life / r.maxLife;
      if (t >= 1) {
        r.active = false;
        r.mesh.visible = false;
        continue;
      }
      const eased = 1 - (1 - t) * (1 - t);
      r.mesh.scale.setScalar(0.18 + eased * r.maxScale);
      r.mat.opacity = (1 - t) * 0.92;
    }

    // Scorch decals
    for (let i = 0; i < this.scorches.length; i++) {
      const sc = this.scorches[i];
      if (!sc.active) continue;
      sc.life += dt;
      const t = sc.life / sc.maxLife;
      if (t >= 1) {
        sc.active = false;
        sc.mesh.visible = false;
        continue;
      }
      sc.mat.opacity = (1 - t) * 0.65;
    }

    // Directional sparks with brief gravity & drag
    for (let i = 0; i < this.sparks.length; i++) {
      const s = this.sparks[i];
      if (!s.active) continue;
      s.life += dt;
      const t = s.life / s.maxLife;
      if (t >= 1) {
        s.active = false;
        s.mesh.visible = false;
        continue;
      }
      s.vel.y -= 14 * dt;
      const drag = Math.exp(-5.5 * dt);
      s.vel.multiplyScalar(drag);
      s.pos.addScaledVector(s.vel, dt);
      s.mesh.position.copy(s.pos);
      const vLen = s.vel.length();
      if (vLen > 0.05) {
        _dir.copy(s.vel).divideScalar(vLen);
        s.mesh.quaternion.setFromUnitVectors(_normal.set(0, 0, 1), _dir);
      }
      s.mat.opacity = 1 - t;
    }

    // Cross flashes
    for (let i = 0; i < this.crossFlashes.length; i++) {
      const c = this.crossFlashes[i];
      if (!c.active) continue;
      c.life += dt;
      const t = c.life / c.maxLife;
      if (t >= 1) {
        c.active = false;
        c.group.visible = false;
        continue;
      }
      c.group.scale.setScalar(0.55 + t * 0.95);
      c.mat.opacity = 1 - t;
    }

    // Slash ribbons: sweep forward & dissolve smoothly
    for (let i = 0; i < this.ribbons.length; i++) {
      const r = this.ribbons[i];
      if (!r.active) continue;
      r.life += dt;
      const t = r.life / r.maxLife;
      if (t >= 1) {
        r.active = false;
        r.group.visible = false;
        continue;
      }
      const fade = 1 - t;
      r.innerMat.opacity = fade * 0.95;
      r.outerMat.opacity = fade * 0.72;
      r.group.rotation.y += r.direction * dt * 6.5;
      r.group.scale.multiplyScalar(1 + dt * 0.5);
    }
  }

  public clearAll(): void {
    for (const b of this.bolts) {
      b.active = false;
      b.onArrive = undefined;
      b.group.visible = false;
    }
    for (const m of this.muzzles) {
      m.active = false;
      m.group.visible = false;
    }
    for (const r of this.rings) {
      r.active = false;
      r.mesh.visible = false;
    }
    for (const sc of this.scorches) {
      sc.active = false;
      sc.mesh.visible = false;
    }
    for (const s of this.sparks) {
      s.active = false;
      s.mesh.visible = false;
    }
    for (const c of this.crossFlashes) {
      c.active = false;
      c.group.visible = false;
    }
    for (const r of this.ribbons) {
      r.active = false;
      r.group.visible = false;
    }
  }
}
