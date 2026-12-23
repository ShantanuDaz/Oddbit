import * as THREE from 'three';
import { createBlobShadow } from '../core/Engine';
import { PALETTE } from '../core/Palette';
import { distSqXZ, getTerrainHeightAt, type PlatformRuntime } from '../core/Physics';
import { GeometryCache } from '../graphics/GeometryCache';
import { MaterialLibrary } from '../graphics/MaterialLibrary';

export const BIRD_PALETTE = [
  0xe86f68, // Coral Robin
  0xfde047, // Buttercup Finch
  0x38bdf8, // Cerulean Jay
  0xf5efe6, // Cream Dove
  0x2dd4bf, // Calm Teal Wren
  0xf59e0b, // Marigold Sparrow
] as const;

type BirdState = 'sitting' | 'flying' | 'landing';

export class Bird {
  public readonly group = new THREE.Group();
  public readonly shadow: THREE.Mesh;

  private readonly wingL: THREE.Group;
  private readonly wingR: THREE.Group;
  private readonly headGroup: THREE.Group;

  private readonly homeX: number;
  private readonly homeY: number;
  private readonly homeZ: number;
  private readonly alwaysFly: boolean;
  private readonly cruiseRadius: number;
  private readonly cruiseHeight: number;
  private readonly cruiseSpeed: number;

  private state: BirdState;
  private stateTimer: number;
  private angle: number;
  private flapPhase: number;
  private hopPhase = 0;

  private x: number;
  private y: number;
  private z: number;
  private targetX: number;
  private targetZ: number;

  constructor(
    x: number,
    y: number,
    z: number,
    colorHex: number,
    alwaysFly = false,
    seed = 0
  ) {
    this.homeX = x;
    this.homeY = y;
    this.homeZ = z;
    this.alwaysFly = alwaysFly;
    this.angle = seed * 1.7;
    this.flapPhase = seed * 3.1;
    this.cruiseRadius = alwaysFly ? 4.5 + (seed % 3) * 1.8 : 2.6 + (seed % 3) * 0.9;
    this.cruiseHeight = alwaysFly ? 2.6 + (seed % 4) * 0.65 : 1.7 + (seed % 3) * 0.45;
    this.cruiseSpeed = alwaysFly ? 0.65 + (seed % 3) * 0.15 : 0.95 + (seed % 2) * 0.2;

    this.x = x;
    this.y = alwaysFly ? y + this.cruiseHeight : y;
    this.z = z;
    this.targetX = x;
    this.targetZ = z;

    if (alwaysFly) {
      this.state = 'flying';
      this.stateTimer = 999;
    } else {
      // Most perched birds start on the ground for a calm forest feel
      this.state = seed % 3 === 2 ? 'flying' : 'sitting';
      this.stateTimer =
        this.state === 'sitting'
          ? 7.0 + Math.random() * 7.0 // ~7s–14s with random ms
          : 3.5 + Math.random() * 3.0;
    }

    const bodyMat = MaterialLibrary.createVinylMaterial(colorHex, 0.5);
    const bellyMat = MaterialLibrary.getVinylMaterial('bird-belly', 0xf7efe2, 0.52);
    const beakMat = MaterialLibrary.getVinylMaterial('bird-beak', PALETTE.HERO_HEM_GOLD, 0.48);
    const eyeMat = MaterialLibrary.getPianoBlackMaterial();
    const footMat = MaterialLibrary.getVinylMaterial('bird-foot', PALETTE.DARK_SLATE, 0.52);

    // Plump LatheGeometry tear-drop robin body (rotated forward along +Z)
    const bodyGeo = GeometryCache.getOrCreate('bird:teardrop-lathe-v2', () => {
      const pts = [
        new THREE.Vector2(0.0, -0.17),
        new THREE.Vector2(0.05, -0.14),
        new THREE.Vector2(0.115, -0.04),
        new THREE.Vector2(0.125, 0.05),
        new THREE.Vector2(0.095, 0.13),
        new THREE.Vector2(0.0, 0.16),
      ];
      const g = new THREE.LatheGeometry(pts, 8);
      g.rotateX(Math.PI * 0.5);
      return g;
    });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.y = 0.12;
    body.castShadow = true;
    this.group.add(body);

    const bellyGeo = GeometryCache.getOrCreate(
      'bird:belly-v2',
      () => new THREE.SphereGeometry(0.095, 6, 5)
    );
    const belly = new THREE.Mesh(bellyGeo, bellyMat);
    belly.position.set(0, 0.09, 0.04);
    belly.scale.set(0.9, 0.85, 1.05);
    this.group.add(belly);

    const tailGeo = GeometryCache.getOrCreate(
      'bird:tail-v2',
      () => new THREE.BoxGeometry(0.085, 0.025, 0.13)
    );
    const tail = new THREE.Mesh(tailGeo, bodyMat);
    tail.position.set(0, 0.14, -0.18);
    tail.rotation.x = 0.35;
    this.group.add(tail);

    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 0.21, 0.1);
    const headGeo = GeometryCache.getOrCreate(
      'bird:head-sphere-v2',
      () => new THREE.SphereGeometry(0.095, 8, 6)
    );
    const head = new THREE.Mesh(headGeo, bodyMat);
    head.castShadow = true;
    this.headGroup.add(head);

    const beakGeo = GeometryCache.getOrCreate('bird:beak-v2', () => {
      const g = new THREE.ConeGeometry(0.028, 0.075, 6);
      g.rotateX(Math.PI * 0.5);
      return g;
    });
    const beak = new THREE.Mesh(beakGeo, beakMat);
    beak.position.set(0, -0.01, 0.1);
    this.headGroup.add(beak);

    // Glossy black catchlight eyes
    const eyeGeo = GeometryCache.getOrCreate(
      'bird:eye-catchlight-v2',
      () => new THREE.SphereGeometry(0.02, 6, 5)
    );
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(eyeGeo, eyeMat);
      eye.position.set(side * 0.06, 0.018, 0.068);
      this.headGroup.add(eye);
    }
    this.group.add(this.headGroup);

    // Sleek folded wing fins
    const wingGeo = GeometryCache.getOrCreate(
      'bird:wing-fin-v2',
      () => new THREE.BoxGeometry(0.14, 0.026, 0.14)
    );
    this.wingL = new THREE.Group();
    this.wingL.position.set(-0.095, 0.13, -0.01);
    const wingLMesh = new THREE.Mesh(wingGeo, bodyMat);
    wingLMesh.position.x = -0.06;
    wingLMesh.castShadow = true;
    this.wingL.add(wingLMesh);

    this.wingR = new THREE.Group();
    this.wingR.position.set(0.095, 0.13, -0.01);
    const wingRMesh = new THREE.Mesh(wingGeo, bodyMat);
    wingRMesh.position.x = 0.06;
    wingRMesh.castShadow = true;
    this.wingR.add(wingRMesh);

    // 2 tiny dark capsule feet
    const footGeo = GeometryCache.getOrCreate(
      'bird:foot-v2',
      () => new THREE.CapsuleGeometry(0.012, 0.04, 1, 5)
    );
    for (const side of [-1, 1]) {
      const foot = new THREE.Mesh(footGeo, footMat);
      foot.position.set(side * 0.045, 0.028, 0.01);
      this.group.add(foot);
    }

    this.group.add(this.wingL, this.wingR);
    this.group.position.set(this.x, this.y, this.z);

    this.shadow = createBlobShadow(0.2, 0.28);
    this.shadow.position.set(this.x, this.homeY + 0.025, this.z);
  }

  private nextSitDuration(): number {
    // Stay on the floor longer (~10s–16s with random ms variance)
    return 10.0 + Math.random() * 6.0;
  }

  private nextFlyDuration(): number {
    return 4.0 + Math.random() * 3.5;
  }

  public update(
    dt: number,
    heroX: number,
    heroZ: number,
    platforms: PlatformRuntime[] = []
  ): void {
    this.stateTimer -= dt;
    const floorY =
      platforms.length > 0 ? getTerrainHeightAt(this.x, this.z, platforms) : this.homeY;

    // Startle & fly away immediately if the player approaches within 3.0 units
    const fleeRangeSq = 3.0 * 3.0;
    if (
      !this.alwaysFly &&
      (this.state === 'sitting' || this.state === 'landing') &&
      distSqXZ(this.x, this.z, heroX, heroZ) < fleeRangeSq
    ) {
      this.state = 'flying';
      this.stateTimer = this.nextFlyDuration();
      this.angle = Math.atan2(this.z - heroZ, this.x - heroX);
    }

    if (this.state === 'sitting') {
      // Gently hop & look around while resting on the floor
      this.hopPhase += dt * 4.2;
      const hop = Math.max(0, Math.sin(this.hopPhase)) > 0.88 ? Math.sin(this.hopPhase * 3) * 0.04 : 0;
      this.y += (floorY + hop - this.y) * Math.min(1, 10 * dt);

      // Folded wings & curious head turn
      this.wingL.rotation.z += (1.15 - this.wingL.rotation.z) * Math.min(1, 10 * dt);
      this.wingR.rotation.z += (-1.15 - this.wingR.rotation.z) * Math.min(1, 10 * dt);
      this.headGroup.rotation.y = Math.sin(this.hopPhase * 0.45) * 0.35;

      if (this.stateTimer <= 0) {
        this.state = 'flying';
        this.stateTimer = this.nextFlyDuration();
      }
    } else if (this.state === 'flying') {
      this.angle += dt * this.cruiseSpeed;
      this.flapPhase += dt * 13.5;

      const fx = this.homeX + Math.cos(this.angle) * this.cruiseRadius;
      const fz = this.homeZ + Math.sin(this.angle) * this.cruiseRadius;
      const fy = this.homeY + this.cruiseHeight + Math.sin(this.angle * 2) * 0.35;

      const dx = fx - this.x;
      const dz = fz - this.z;
      const smooth = Math.min(1, 4.5 * dt);
      this.x += dx * smooth;
      this.y += (fy - this.y) * smooth;
      this.z += dz * smooth;

      if (dx * dx + dz * dz > 0.0004) {
        this.group.rotation.y = Math.atan2(dx, dz);
      }

      const flap = Math.sin(this.flapPhase) * 0.68;
      this.wingL.rotation.z = flap;
      this.wingR.rotation.z = -flap;
      this.headGroup.rotation.y = 0;

      if (!this.alwaysFly && this.stateTimer <= 0) {
        this.state = 'landing';
        this.targetX = this.homeX + (Math.random() - 0.5) * 2.2;
        this.targetZ = this.homeZ + (Math.random() - 0.5) * 2.2;
      }
    } else {
      // Landing smoothly onto a nearby floor spot
      this.flapPhase += dt * 10.0;
      const dx = this.targetX - this.x;
      const dy = floorY - this.y;
      const dz = this.targetZ - this.z;
      const smooth = Math.min(1, 3.2 * dt);
      this.x += dx * smooth;
      this.y += dy * smooth;
      this.z += dz * smooth;

      if (dx * dx + dz * dz > 0.0004) {
        this.group.rotation.y = Math.atan2(dx, dz);
      }

      const flap = Math.sin(this.flapPhase) * 0.4;
      this.wingL.rotation.z = flap;
      this.wingR.rotation.z = -flap;

      if (Math.abs(dy) < 0.06 && dx * dx + dz * dz < 0.08) {
        this.y = floorY;
        this.state = 'sitting';
        this.stateTimer = this.nextSitDuration();
      }
    }

    this.group.position.set(this.x, this.y, this.z);
    const heightAboveFloor = Math.max(0, this.y - floorY);
    this.shadow.position.set(this.x, floorY + 0.025, this.z);
    this.shadow.scale.setScalar(Math.max(0.35, 1 - heightAboveFloor * 0.22));
  }
}
