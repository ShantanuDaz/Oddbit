import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createBlobShadow } from '../core/Engine';
import { PALETTE } from '../core/Palette';
import {
  constrainToWalkableZones,
  getTerrainHeightAt,
  resolveHorizontalPlatformCollisions,
  type PlatformRuntime,
} from '../core/Physics';
import type { WalkableZone } from '../core/types';
import { GeometryCache } from '../graphics/GeometryCache';
import { MaterialLibrary } from '../graphics/MaterialLibrary';

const _wildlifePos = { x: 0, y: 0, z: 0 };

export class Wildlife {
  public readonly id: string;
  public readonly group = new THREE.Group();
  public readonly shadow: THREE.Mesh;

  public x: number;
  public y: number;
  public z: number;
  public readonly radius = 0.5;
  public freed = true;

  private readonly originX: number;
  private readonly originZ: number;
  private readonly collar: THREE.Mesh;
  private readonly legs: THREE.Mesh[] = [];
  private hopPhase = Math.random() * Math.PI * 2;
  private targetX: number;
  private targetZ: number;
  private pauseTimer = 0.6 + Math.random() * 2.0;

  constructor(id: string, kind: 'fox' | 'deer', x: number, y: number, z: number) {
    this.id = id;
    this.x = x;
    this.y = y;
    this.z = z;
    this.originX = x;
    this.originZ = z;
    this.targetX = x;
    this.targetZ = z;

    const creamMat = MaterialLibrary.getVinylMaterial('wildlife-cream', PALETTE.STONE_SUNLIT, 0.5);
    const eyeMat = MaterialLibrary.getPianoBlackMaterial();
    const darkPawMat = MaterialLibrary.getVinylMaterial('wildlife-paw', 0x242834, 0.52);

    if (kind === 'fox') {
      const foxMat = MaterialLibrary.getVinylMaterial('wildlife-fox', 0xd96b27, 0.5);

      const bodyGeo = GeometryCache.getOrCreate(
        'wildlife:fox-body-v3',
        () => new RoundedBoxGeometry(0.34, 0.22, 0.5, 1, 0.08)
      );
      const body = new THREE.Mesh(bodyGeo, foxMat);
      body.position.y = 0.24;
      body.castShadow = body.receiveShadow = true;
      this.group.add(body);

      const chestGeo = GeometryCache.getOrCreate(
        'wildlife:fox-chest-v4',
        () => new THREE.SphereGeometry(0.13, 5, 4)
      );
      const chest = new THREE.Mesh(chestGeo, creamMat);
      chest.position.set(0, 0.22, 0.2);
      chest.scale.set(0.95, 0.9, 0.8);
      this.group.add(chest);

      const legGeo = GeometryCache.getOrCreate(
        'wildlife:fox-leg-v3',
        () => new THREE.CapsuleGeometry(0.036, 0.1, 1, 5)
      );
      const pawGeo = GeometryCache.getOrCreate(
        'wildlife:fox-paw-v4',
        () => new THREE.BoxGeometry(0.072, 0.052, 0.082)
      );
      const legOffsets: Array<[number, number]> = [
        [-0.11, 0.16],
        [0.11, 0.16],
        [-0.11, -0.16],
        [0.11, -0.16],
      ];
      for (const [lx, lz] of legOffsets) {
        const leg = new THREE.Mesh(legGeo, foxMat);
        leg.position.set(lx, 0.1, lz);
        leg.castShadow = true;
        const paw = new THREE.Mesh(pawGeo, darkPawMat);
        paw.position.set(0, -0.065, 0.01);
        leg.add(paw);
        this.group.add(leg);
        this.legs.push(leg);
      }

      // Oversized stylized designer-toy fox head with cream cheek tufts
      const headGeo = GeometryCache.getOrCreate(
        'wildlife:fox-head-v3',
        () => new RoundedBoxGeometry(0.32, 0.25, 0.3, 1, 0.09)
      );
      const head = new THREE.Mesh(headGeo, foxMat);
      head.position.set(0, 0.43, 0.28);
      head.castShadow = true;
      this.group.add(head);

      const cheekGeo = GeometryCache.getOrCreate(
        'wildlife:fox-cheek-v4',
        () => new THREE.SphereGeometry(0.085, 5, 4)
      );
      for (const side of [-1, 1]) {
        const cheek = new THREE.Mesh(cheekGeo, creamMat);
        cheek.position.set(side * 0.125, 0.38, 0.31);
        cheek.scale.set(0.8, 0.7, 0.9);
        this.group.add(cheek);
      }

      const eyeGeo = GeometryCache.getOrCreate(
        'wildlife:catchlight-eye-v4',
        () => new THREE.SphereGeometry(0.028, 7, 5)
      );
      for (const side of [-1, 1]) {
        const eye = new THREE.Mesh(eyeGeo, eyeMat);
        eye.position.set(side * 0.082, 0.45, 0.425);
        this.group.add(eye);
      }

      const noseGeo = GeometryCache.getOrCreate(
        'wildlife:nose-dot-v3',
        () => new THREE.SphereGeometry(0.024, 5, 4)
      );
      const nose = new THREE.Mesh(noseGeo, eyeMat);
      nose.position.set(0, 0.405, 0.445);
      this.group.add(nose);

      const earGeo = GeometryCache.getOrCreate(
        'wildlife:fox-ear-v3',
        () => new THREE.ConeGeometry(0.072, 0.17, 6)
      );
      for (const side of [-1, 1]) {
        const ear = new THREE.Mesh(earGeo, foxMat);
        ear.position.set(side * 0.095, 0.61, 0.25);
        ear.rotation.z = -side * 0.18;
        ear.castShadow = true;
        this.group.add(ear);
      }

      // Curved TubeGeometry fluffy white-tipped tail
      const tailGeo = GeometryCache.getOrCreate('wildlife:fox-tail-tube-v3', () => {
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0.24, -0.22),
          new THREE.Vector3(0, 0.32, -0.38),
          new THREE.Vector3(0.06, 0.45, -0.48),
        ]);
        return new THREE.TubeGeometry(curve, 6, 0.075, 5, false);
      });
      const tail = new THREE.Mesh(tailGeo, foxMat);
      tail.castShadow = true;
      this.group.add(tail);

      const tailTipGeo = GeometryCache.getOrCreate(
        'wildlife:fox-tail-tip-v3',
        () => new THREE.SphereGeometry(0.082, 6, 5)
      );
      const tailTip = new THREE.Mesh(tailTipGeo, creamMat);
      tailTip.position.set(0.06, 0.46, -0.49);
      this.group.add(tailTip);
    } else {
      // Forest Deer: warm fawn-tan satin-vinyl body (#C99A6B), oversized head, TubeGeometry antlers
      const deerMat = MaterialLibrary.getVinylMaterial('wildlife-deer', 0xc99a6b, 0.5);
      const antlerMat = MaterialLibrary.getVinylMaterial('wildlife-antler', 0x8c6d53, 0.54);

      const bodyGeo = GeometryCache.getOrCreate(
        'wildlife:deer-body-v3',
        () => new RoundedBoxGeometry(0.36, 0.3, 0.62, 1, 0.1)
      );
      const body = new THREE.Mesh(bodyGeo, deerMat);
      body.position.y = 0.5;
      body.castShadow = body.receiveShadow = true;
      this.group.add(body);

      const legGeo = GeometryCache.getOrCreate(
        'wildlife:deer-leg-v3',
        () => new THREE.CapsuleGeometry(0.035, 0.28, 1, 5)
      );
      const legOffsets: Array<[number, number]> = [
        [-0.11, 0.2],
        [0.11, 0.2],
        [-0.11, -0.2],
        [0.11, -0.2],
      ];
      for (const [lx, lz] of legOffsets) {
        const leg = new THREE.Mesh(legGeo, deerMat);
        leg.position.set(lx, 0.19, lz);
        leg.castShadow = true;
        this.group.add(leg);
        this.legs.push(leg);
      }

      const neckGeo = GeometryCache.getOrCreate(
        'wildlife:deer-neck-v3',
        () => new THREE.CapsuleGeometry(0.075, 0.16, 1, 6)
      );
      const neck = new THREE.Mesh(neckGeo, deerMat);
      neck.position.set(0, 0.7, 0.24);
      neck.rotation.x = 0.22;
      neck.castShadow = true;
      this.group.add(neck);

      // Gentle oversized head with glossy catchlight eyes
      const headGeo = GeometryCache.getOrCreate(
        'wildlife:deer-head-v3',
        () => new RoundedBoxGeometry(0.28, 0.24, 0.32, 1, 0.09)
      );
      const head = new THREE.Mesh(headGeo, deerMat);
      head.position.set(0, 0.89, 0.32);
      head.castShadow = true;
      this.group.add(head);

      const eyeGeo = GeometryCache.getOrCreate(
        'wildlife:catchlight-eye-v4',
        () => new THREE.SphereGeometry(0.028, 7, 5)
      );
      for (const side of [-1, 1]) {
        const eye = new THREE.Mesh(eyeGeo, eyeMat);
        eye.position.set(side * 0.095, 0.91, 0.465);
        this.group.add(eye);
      }

      const earGeo = GeometryCache.getOrCreate(
        'wildlife:deer-ear-v3',
        () => new THREE.ConeGeometry(0.048, 0.14, 6)
      );
      for (const side of [-1, 1]) {
        const ear = new THREE.Mesh(earGeo, deerMat);
        ear.position.set(side * 0.15, 0.98, 0.25);
        ear.rotation.z = -side * 0.68;
        this.group.add(ear);
      }

      // Graceful curved TubeGeometry branching antlers
      for (const side of [-1, 1]) {
        const beamGeo = GeometryCache.getOrCreate(`wildlife:deer-antler-beam-v3-${side}`, () => {
          const curve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(side * 0.06, 0.99, 0.28),
            new THREE.Vector3(side * 0.13, 1.13, 0.26),
            new THREE.Vector3(side * 0.16, 1.26, 0.32),
          ]);
          return new THREE.TubeGeometry(curve, 5, 0.018, 5, false);
        });
        const tineGeo = GeometryCache.getOrCreate(`wildlife:deer-antler-tine-v3-${side}`, () => {
          const curve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(side * 0.12, 1.11, 0.27),
            new THREE.Vector3(side * 0.18, 1.15, 0.34),
          ]);
          return new THREE.TubeGeometry(curve, 3, 0.014, 4, false);
        });
        const beam = new THREE.Mesh(beamGeo, antlerMat);
        beam.castShadow = true;
        const tine = new THREE.Mesh(tineGeo, antlerMat);
        this.group.add(beam, tine);
      }

      // White tail tuft
      const tailGeo = GeometryCache.getOrCreate(
        'wildlife:deer-tail-v3',
        () => new THREE.SphereGeometry(0.065, 6, 5)
      );
      const tail = new THREE.Mesh(tailGeo, creamMat);
      tail.position.set(0, 0.56, -0.34);
      this.group.add(tail);
    }

    // Shared Static Corruption Collar: single tilted glowing violet torus ring + 4 orbiting static sparks
    const collarGeo = GeometryCache.getOrCreate(
      'wildlife:collar-ring-v4',
      () => new THREE.TorusGeometry(0.18, 0.026, 4, 8)
    );
    const collarMat = MaterialLibrary.getFrostedAcrylicMaterial(
      'static-collar',
      PALETTE.CORRUPTION_VIOLET,
      PALETTE.CORRUPTION_VIOLET,
      0.85
    );
    this.collar = new THREE.Mesh(collarGeo, collarMat);
    if (kind === 'fox') {
      this.collar.position.set(0, 0.35, 0.2);
      this.collar.rotation.x = Math.PI * 0.38;
    } else {
      this.collar.position.set(0, 0.72, 0.26);
      this.collar.rotation.x = Math.PI * 0.44;
    }

    const sparkGeo = GeometryCache.getOrCreate(
      'wildlife:collar-spark',
      () => new THREE.OctahedronGeometry(0.024, 0)
    );
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const spark = new THREE.Mesh(sparkGeo, collarMat);
      spark.position.set(Math.cos(a) * 0.23, Math.sin(a) * 0.23, (i % 2 === 0 ? 1 : -1) * 0.03);
      this.collar.add(spark);
    }
    this.collar.visible = false;
    this.group.add(this.collar);

    this.group.position.set(this.x, this.y, this.z);
    this.shadow = createBlobShadow(0.45, 0.28);
    this.shadow.position.set(this.x, this.y + 0.03, this.z);
  }

  public hitBySever(): boolean {
    return false;
  }

  public update(
    dt: number,
    platforms: PlatformRuntime[] = [],
    walkableZones: WalkableZone[] = [],
    terrainHeightFn?: (x: number, z: number) => number
  ): void {
    this.hopPhase += dt * (this.freed ? 7 : 3);

    if (!this.freed) {
      if (platforms.length > 0) {
        this.y = getTerrainHeightAt(this.x, this.z, platforms);
        this.group.position.set(this.x, this.y, this.z);
        this.shadow.position.set(this.x, this.y + 0.03, this.z);
      }
      this.collar.rotation.z += 2.2 * dt;
      this.group.rotation.y += Math.sin(this.hopPhase) * 0.02;
      return;
    }

    // Free-roaming autonomous animal behavior (choose random destinations, pause/graze, roam widely)
    if (this.pauseTimer > 0) {
      this.pauseTimer -= dt;
      this.hopPhase += dt * 2.0;
      this.group.position.set(this.x, this.y, this.z);
      this.shadow.position.set(this.x, this.y + 0.03, this.z);
      if (this.pauseTimer <= 0) {
        const angle = Math.random() * Math.PI * 2;
        const dist = 2.5 + Math.random() * 7.5;
        this.targetX = this.originX + Math.cos(angle) * dist;
        this.targetZ = this.originZ + Math.sin(angle) * dist;
      }
      return;
    }

    const dx = this.targetX - this.x;
    const dz = this.targetZ - this.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.45) {
      this.pauseTimer = 1.6 + Math.random() * 3.0;
      return;
    }
    const speed = 1.65;
    const nextX = this.x + (dx / dist) * speed * dt;
    const nextZ = this.z + (dz / dist) * speed * dt;
    if (terrainHeightFn && terrainHeightFn(nextX, nextZ) < -0.18) {
      // Avoid walking into river water; pick a new target
      this.pauseTimer = 0.8 + Math.random() * 1.4;
      return;
    }
    _wildlifePos.x = nextX;
    _wildlifePos.y = this.y;
    _wildlifePos.z = nextZ;

    if (platforms.length > 0) {
      resolveHorizontalPlatformCollisions(_wildlifePos, this.radius, platforms);
    }
    if (walkableZones.length > 0) {
      constrainToWalkableZones(_wildlifePos, this.radius, walkableZones);
    }
    this.x = _wildlifePos.x;
    this.z = _wildlifePos.z;
    if (terrainHeightFn) {
      this.y = Math.max(-0.4, terrainHeightFn(this.x, this.z));
    } else if (platforms.length > 0) {
      this.y = getTerrainHeightAt(this.x, this.z, platforms);
    }

    const swing = Math.sin(this.hopPhase * 1.4) * 0.45;
    for (let i = 0; i < this.legs.length; i++) {
      this.legs[i].rotation.x = i % 2 === 0 ? swing : -swing;
    }

    const hopY = Math.abs(Math.sin(this.hopPhase)) * 0.28;
    this.group.position.set(this.x, this.y + hopY, this.z);
    this.group.rotation.y = Math.atan2(dx, dz);
    this.shadow.position.set(this.x, this.y + 0.03, this.z);
    this.shadow.scale.setScalar(Math.max(0.6, 1 - hopY * 0.4));
  }
}
