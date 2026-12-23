import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { combatVisualConfig } from '../combat/combatVisualConfig';
import { createBlobShadow } from '../core/Engine';
import { PALETTE } from '../core/Palette';
import {
  constrainToWalkableZones,
  distSqXZ,
  getTerrainHeightAt,
  resolveHorizontalPlatformCollisions,
  type PlatformRuntime,
} from '../core/Physics';
import type { WalkableZone } from '../core/types';
import { GeometryCache } from '../graphics/GeometryCache';
import { MaterialLibrary } from '../graphics/MaterialLibrary';

const _botPos = { x: 0, y: 0, z: 0 };

export class EnemyBot {
  public readonly id: string;
  public readonly group = new THREE.Group();
  public readonly shadow: THREE.Mesh;

  public x: number;
  public y: number;
  public z: number;
  public readonly radius = 0.55;
  public calmed = false;
  public aggroEnabled = true;

  private readonly originX: number;
  private readonly originZ: number;
  private readonly patrolRadius: number;
  private angle = Math.random() * Math.PI * 2;
  private fireTimer = 1.2 + Math.random();
  private hp = 2;

  private readonly eyeMat: THREE.MeshStandardMaterial;
  private readonly gyroRing: THREE.Mesh;
  private readonly bodyMesh: THREE.Group;
  private readonly flashEntries: Array<{
    mat: THREE.MeshStandardMaterial;
    baseEmissive: number;
    baseIntensity: number;
  }> = [];
  private hitFlashTimer = 0;
  private kbVelX = 0;
  private kbVelZ = 0;

  constructor(id: string, x: number, y: number, z: number, patrolRadius: number) {
    this.id = id;
    this.x = x;
    this.y = y;
    this.z = z;
    this.originX = x;
    this.originZ = z;
    this.patrolRadius = patrolRadius;

    this.bodyMesh = new THREE.Group();
    const brassMat = MaterialLibrary.getBrassMaterial();
    const chassisMat = MaterialLibrary.getVinylMaterial('bot-ivory-ceramic', 0xe6dfd2, 0.42);
    const slateMat = MaterialLibrary.getVinylMaterial('bot-dark-slate', 0x3a4152, 0.5);
    const screenMat = MaterialLibrary.getPianoBlackMaterial();
    this.eyeMat = MaterialLibrary.createFrostedAcrylicMaterial(
      PALETTE.ALERT_CRIMSON,
      PALETTE.ALERT_CRIMSON,
      0.95
    );

    // Smooth ivory RoundedBoxGeometry (segments: 2) ceramic chassis (#E6DFD2)
    const chassisGeo = GeometryCache.getOrCreate(
      'bot:chassis-rounded-v3',
      () => new RoundedBoxGeometry(0.56, 0.44, 0.5, 2, 0.12)
    );
    const chassis = new THREE.Mesh(chassisGeo, chassisMat);
    chassis.position.y = 0.64;
    chassis.castShadow = chassis.receiveShadow = true;
    this.bodyMesh.add(chassis);

    // Subtle horizontal seam detail around the chassis
    const seamGeo = GeometryCache.getOrCreate(
      'bot:chassis-seam-v4',
      () => new THREE.BoxGeometry(0.564, 0.014, 0.504)
    );
    const seam = new THREE.Mesh(seamGeo, slateMat);
    seam.position.y = 0.58;
    this.bodyMesh.add(seam);

    // Circular side ear-caps
    const earCapGeo = GeometryCache.getOrCreate('bot:ear-cap-v4', () => {
      const g = new THREE.CylinderGeometry(0.11, 0.11, 0.045, 8);
      g.rotateZ(Math.PI / 2);
      return g;
    });
    for (const side of [-1, 1]) {
      const earCap = new THREE.Mesh(earCapGeo, chassisMat);
      earCap.position.set(side * 0.285, 0.64, 0);
      earCap.castShadow = true;
      this.bodyMesh.add(earCap);
    }

    // Underside swivel collar + 4 dark-slate angled hip joints + 4 brushed-gold capsule legs
    const collarGeo = GeometryCache.getOrCreate(
      'bot:underside-collar-v4',
      () => new THREE.CylinderGeometry(0.16, 0.13, 0.08, 8)
    );
    const collar = new THREE.Mesh(collarGeo, slateMat);
    collar.position.y = 0.41;
    this.bodyMesh.add(collar);

    const hipGeo = GeometryCache.getOrCreate(
      'bot:hip-joint-v4',
      () => new THREE.CylinderGeometry(0.036, 0.036, 0.14, 5)
    );
    const legGeo = GeometryCache.getOrCreate(
      'bot:leg-v4',
      () => new THREE.CapsuleGeometry(0.052, 0.18, 1, 5)
    );
    const legSpecs: Array<[number, number]> = [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ];
    for (const [sx, sz] of legSpecs) {
      const yaw = Math.atan2(sx, sz);
      const hipPivot = new THREE.Group();
      hipPivot.position.set(sx * 0.12, 0.39, sz * 0.12);
      hipPivot.rotation.y = yaw;

      const hip = new THREE.Mesh(hipGeo, slateMat);
      hip.position.set(0, -0.04, 0.06);
      hip.rotation.x = 0.85;
      hipPivot.add(hip);

      const leg = new THREE.Mesh(legGeo, brassMat);
      leg.position.set(0, -0.17, 0.14);
      leg.rotation.x = 0.22;
      leg.castShadow = true;
      hipPivot.add(leg);

      this.bodyMesh.add(hipPivot);
    }

    // Brushed-gold top halo on a short top pin
    const pinGeo = GeometryCache.getOrCreate(
      'bot:halo-pin-v3',
      () => new THREE.CylinderGeometry(0.028, 0.034, 0.09, 6)
    );
    const haloPin = new THREE.Mesh(pinGeo, brassMat);
    haloPin.position.y = 0.89;
    this.bodyMesh.add(haloPin);

    const ringGeo = GeometryCache.getOrCreate(
      'bot:gyro-ring-v4',
      () => new THREE.TorusGeometry(0.18, 0.032, 4, 10)
    );
    this.gyroRing = new THREE.Mesh(ringGeo, brassMat);
    this.gyroRing.rotation.x = Math.PI / 2;
    this.gyroRing.position.y = 0.96;
    this.gyroRing.castShadow = true;
    this.bodyMesh.add(this.gyroRing);

    // Glossy piano-black recessed visor screen + one expressive glowing eye (no outer bubble)
    const screenGeo = GeometryCache.getOrCreate(
      'bot:screen-v3',
      () => new RoundedBoxGeometry(0.42, 0.21, 0.07, 1, 0.04)
    );
    const screen = new THREE.Mesh(screenGeo, screenMat);
    screen.position.set(0, 0.65, 0.245);
    this.bodyMesh.add(screen);

    const eyeGeo = GeometryCache.getOrCreate(
      'bot:eye-v4',
      () => new THREE.SphereGeometry(0.062, 6, 4)
    );
    const eye = new THREE.Mesh(eyeGeo, this.eyeMat);
    eye.scale.set(1.0, 1.0, 0.5);
    eye.position.set(0.075, 0.65, 0.28);
    this.bodyMesh.add(eye);

    this.group.add(this.bodyMesh);
    this.group.position.set(this.x, this.y, this.z);

    // Clone materials? No—track unique MeshStandardMaterials for brief white hit-flash
    const seen = new Set<THREE.Material>();
    this.bodyMesh.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
        if (obj.material !== this.eyeMat && !seen.has(obj.material)) {
          seen.add(obj.material);
          this.flashEntries.push({
            mat: obj.material,
            baseEmissive: obj.material.emissive.getHex(),
            baseIntensity: obj.material.emissiveIntensity,
          });
        }
      }
    });

    this.shadow = createBlobShadow(0.55, 0.28);
    this.shadow.position.set(this.x, this.y + 0.03, this.z);
  }

  public applyHitReaction(dirX: number, dirZ: number, knockbackSpeed: number): void {
    this.hitFlashTimer = combatVisualConfig.feedback.targetFlashDuration;
    this.kbVelX = dirX * knockbackSpeed;
    this.kbVelZ = dirZ * knockbackSpeed;
    for (let i = 0; i < this.flashEntries.length; i++) {
      const e = this.flashEntries[i];
      e.mat.emissive.setHex(0xffffff);
      e.mat.emissiveIntensity = 1.4;
    }
  }

  public hitBySever(): boolean {
    if (this.calmed) return false;
    this.hp -= 1;
    if (this.hp <= 0) {
      this.calmed = true;
      this.eyeMat.color.setHex(PALETTE.CALM_TEAL);
      this.eyeMat.emissive.setHex(PALETTE.CALM_TEAL);
      this.eyeMat.emissiveIntensity = 0.9;
      return true;
    }
    return false;
  }

  public update(
    dt: number,
    heroX: number,
    heroZ: number,
    onFire: (x: number, y: number, z: number, dirX: number, dirZ: number) => void,
    platforms: PlatformRuntime[] = [],
    walkableZones: WalkableZone[] = [],
    terrainHeightFn?: (x: number, z: number) => number
  ): void {
    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer -= dt;
      if (this.hitFlashTimer <= 0) {
        for (let i = 0; i < this.flashEntries.length; i++) {
          const e = this.flashEntries[i];
          e.mat.emissive.setHex(e.baseEmissive);
          e.mat.emissiveIntensity = e.baseIntensity;
        }
      }
    }

    if (Math.hypot(this.kbVelX, this.kbVelZ) > 0.05) {
      _botPos.x = this.x + this.kbVelX * dt;
      _botPos.y = this.y;
      _botPos.z = this.z + this.kbVelZ * dt;
      if (platforms.length > 0) {
        resolveHorizontalPlatformCollisions(_botPos, this.radius, platforms);
      }
      if (walkableZones.length > 0) {
        constrainToWalkableZones(_botPos, this.radius, walkableZones);
      }
      this.x = _botPos.x;
      this.z = _botPos.z;
      const damp = Math.exp(-10 * dt);
      this.kbVelX *= damp;
      this.kbVelZ *= damp;
    }

    if (this.calmed) {
      this.bodyMesh.position.y += (-0.16 - this.bodyMesh.position.y) * Math.min(1, 5 * dt);
      this.gyroRing.position.y += (0.94 - this.gyroRing.position.y) * Math.min(1, 5 * dt);
      return;
    }

    this.gyroRing.rotation.z += 2.2 * dt;

    const dSq = distSqXZ(this.x, this.z, heroX, heroZ);
    if (this.aggroEnabled && dSq < 12 * 12) {
      const dx = heroX - this.x;
      const dz = heroZ - this.z;
      const dist = Math.max(0.01, Math.hypot(dx, dz));
      this.group.rotation.y = Math.atan2(dx, dz);

      this.fireTimer -= dt;
      if (this.fireTimer <= 0) {
        this.fireTimer = 2.35;
        onFire(this.x, this.y + 0.7, this.z, dx / dist, dz / dist);
      }
    } else {
      this.angle += dt * 0.85;
      const targetX = this.originX + Math.cos(this.angle) * this.patrolRadius;
      const targetZ = this.originZ + Math.sin(this.angle) * this.patrolRadius;
      const dx = targetX - this.x;
      const dz = targetZ - this.z;
      _botPos.x = this.x + dx * Math.min(1, 2.5 * dt);
      _botPos.y = this.y;
      _botPos.z = this.z + dz * Math.min(1, 2.5 * dt);
      if (platforms.length > 0) {
        resolveHorizontalPlatformCollisions(_botPos, this.radius, platforms);
      }
      if (walkableZones.length > 0) {
        constrainToWalkableZones(_botPos, this.radius, walkableZones);
      }
      this.x = _botPos.x;
      this.z = _botPos.z;
      this.group.rotation.y = Math.atan2(dx, dz);
    }

    if (terrainHeightFn) {
      this.y = Math.max(-0.4, terrainHeightFn(this.x, this.z));
    } else if (platforms.length > 0) {
      this.y = getTerrainHeightAt(this.x, this.z, platforms);
    }
    this.bodyMesh.position.y = Math.sin(this.angle * 3) * 0.06;
    this.group.position.set(this.x, this.y, this.z);
    this.shadow.position.set(this.x, this.y + 0.03, this.z);
  }
}
