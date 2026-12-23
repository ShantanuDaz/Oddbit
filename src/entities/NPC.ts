import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createBlobShadow } from '../core/Engine';
import { PALETTE } from '../core/Palette';
import type { NpcDef } from '../core/types';
import { GeometryCache } from '../graphics/GeometryCache';
import { MaterialLibrary } from '../graphics/MaterialLibrary';

/**
 * Reusable stylized 2.5-head toy-figure NPC with idle breathing,
 * smooth turn-to-face-player behavior, and a floating interaction gem badge.
 */
export class NPC {
  public readonly def: NpcDef;
  public readonly group = new THREE.Group();
  public readonly shadow: THREE.Mesh;
  public readonly promptBadge: THREE.Mesh;

  private readonly bodyPivot = new THREE.Group();
  private readonly baseYaw: number;
  private currentYaw: number;
  private readonly phaseOffset: number;

  constructor(def: NpcDef) {
    this.def = def;
    this.baseYaw = def.rotationY ?? 0;
    this.currentYaw = this.baseYaw;
    this.phaseOffset = (def.x * 0.7 + def.z * 0.4) % (Math.PI * 2);

    const cloakMat = MaterialLibrary.createVinylMaterial(def.cloakColor, 0.52);
    const accentMat = MaterialLibrary.createVinylMaterial(def.accentColor, 0.48);
    const skinMat = MaterialLibrary.getVinylMaterial('hero-skin', 0xecc09e, 0.5);
    const hairMat = MaterialLibrary.getVinylMaterial('npc-hair-brown', 0x3b2c25, 0.54);
    const eyeMat = MaterialLibrary.getPianoBlackMaterial();
    const metalMat = MaterialLibrary.getBrassMaterial();

    this.bodyPivot.position.y = 0.34;
    this.group.add(this.bodyPivot);

    // Coat / torso
    const torsoGeo = GeometryCache.getOrCreate(
      'npc:torso-v1',
      () => new RoundedBoxGeometry(0.42, 0.52, 0.3, 2, 0.08)
    );
    const torso = new THREE.Mesh(torsoGeo, cloakMat);
    torso.position.y = 0.24;
    torso.castShadow = true;
    torso.receiveShadow = true;
    this.bodyPivot.add(torso);

    // Scarf / collar accent
    const collarGeo = GeometryCache.getOrCreate(
      'npc:collar-v1',
      () => new THREE.TorusGeometry(0.16, 0.055, 5, 10)
    );
    const collar = new THREE.Mesh(collarGeo, accentMat);
    collar.rotation.x = Math.PI * 0.5;
    collar.position.set(0, 0.5, 0.01);
    this.bodyPivot.add(collar);

    // Head
    const headGeo = GeometryCache.getOrCreate(
      'npc:head-v1',
      () => new THREE.SphereGeometry(0.24, 10, 8)
    );
    const head = new THREE.Mesh(headGeo, skinMat);
    head.position.set(0, 0.72, 0);
    head.scale.set(1.0, 1.04, 0.96);
    head.castShadow = true;
    this.bodyPivot.add(head);

    // Cap / hair dome
    const capGeo = GeometryCache.getOrCreate(
      'npc:cap-v1',
      () => new THREE.SphereGeometry(0.255, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.56)
    );
    const cap = new THREE.Mesh(capGeo, hairMat);
    cap.position.set(0, 0.76, -0.02);
    cap.rotation.x = -0.14;
    this.bodyPivot.add(cap);

    // Pilot visor rim
    const rimGeo = GeometryCache.getOrCreate(
      'npc:visor-rim-v1',
      () => new THREE.BoxGeometry(0.26, 0.04, 0.14)
    );
    const rim = new THREE.Mesh(rimGeo, metalMat);
    rim.position.set(0, 0.82, 0.21);
    this.bodyPivot.add(rim);

    // Expressive catchlight eyes
    const eyeGeo = GeometryCache.getOrCreate(
      'npc:eye-v1',
      () => new THREE.SphereGeometry(0.036, 6, 5)
    );
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(eyeGeo, eyeMat);
      eye.position.set(side * 0.095, 0.71, 0.215);
      this.bodyPivot.add(eye);
    }

    // Simple stubby arms
    const armGeo = GeometryCache.getOrCreate(
      'npc:arm-v1',
      () => new THREE.CapsuleGeometry(0.055, 0.22, 1, 5)
    );
    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(armGeo, cloakMat);
      arm.position.set(side * 0.27, 0.24, 0);
      arm.rotation.z = side * 0.14;
      this.bodyPivot.add(arm);
    }

    // Legs connecting coat to boots (prevents floating shoes!)
    const legGeo = GeometryCache.getOrCreate(
      'npc:leg-v1',
      () => new THREE.CapsuleGeometry(0.068, 0.24, 1, 5)
    );
    const pantsMat = MaterialLibrary.getVinylMaterial('npc-pants', 0x2f3644, 0.56);

    // Feet / boots
    const footGeo = GeometryCache.getOrCreate(
      'npc:foot-v1',
      () => new RoundedBoxGeometry(0.14, 0.12, 0.2, 1, 0.04)
    );
    for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(legGeo, pantsMat);
      leg.position.set(side * 0.1, 0.24, 0);
      leg.castShadow = true;
      this.group.add(leg);

      const foot = new THREE.Mesh(footGeo, hairMat);
      foot.position.set(side * 0.1, 0.06, 0.03);
      this.group.add(foot);
    }

    // Floating interaction badge (cyan diamond) shown when player is near
    const badgeGeo = GeometryCache.getOrCreate(
      'npc:badge-v1',
      () => new THREE.OctahedronGeometry(0.15, 0)
    );
    const badgeMat = MaterialLibrary.getFrostedAcrylicMaterial(
      'npc-badge-mat',
      PALETTE.RESONANCE_CYAN,
      PALETTE.RESONANCE_CYAN,
      1.1
    );
    this.promptBadge = new THREE.Mesh(badgeGeo, badgeMat);
    this.promptBadge.position.set(0, 1.72, 0);
    this.promptBadge.visible = false;
    this.group.add(this.promptBadge);

    this.group.position.set(def.x, def.y, def.z);
    this.group.rotation.y = this.currentYaw;

    this.shadow = createBlobShadow(0.5, 0.26);
    this.shadow.position.set(def.x, def.y + 0.03, def.z);
  }

  public update(dt: number, elapsed: number, heroX: number, heroZ: number): boolean {
    // Gentle idle breathing
    this.bodyPivot.position.y = 0.34 + Math.sin(elapsed * 2.2 + this.phaseOffset) * 0.018;

    const dx = heroX - this.def.x;
    const dz = heroZ - this.def.z;
    const distSq = dx * dx + dz * dz;
    const near = distSq < 3.4 * 3.4;

    const targetYaw = distSq < 6.0 * 6.0 ? Math.atan2(dx, dz) : this.baseYaw;
    let diff = targetYaw - this.currentYaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.currentYaw += diff * Math.min(1, 5.5 * dt);
    this.group.rotation.y = this.currentYaw;

    this.promptBadge.visible = near;
    if (near) {
      this.promptBadge.rotation.y += 2.6 * dt;
      this.promptBadge.position.y = 1.72 + Math.sin(elapsed * 4.2) * 0.08;
    }

    return near;
  }
}
