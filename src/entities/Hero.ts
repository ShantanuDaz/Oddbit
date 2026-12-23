import * as THREE from 'three';
import { createBlobShadow } from '../core/Engine';
import {
  constrainToWalkableZones,
  resolveGroundSupport,
  resolveHorizontalPlatformCollisions,
  resolveSlopeLimit,
  resolveSolidColliders,
  resolveWaterBoundary,
  type PlatformRuntime,
  type SolidCollider,
} from '../core/Physics';
import { combatVisualConfig } from '../combat/combatVisualConfig';
import { CONTROLLER_CONFIG } from '../controls/ControllerConfig';
import { PlayerLocomotion, type LocomotionResult } from '../controls/PlayerLocomotion';
import type { HeadStyle, HeroConfig, Vec3, WalkableZone } from '../core/types';
import type { HeroProfile } from '../state/journeyDb';
import { CharacterFactory, type HeroRig } from './CharacterFactory';

function mapHoodToHeadStyle(hood: HeroProfile['hoodStyle']): HeadStyle {
  if (hood === 'crown') return 'BotanistHat';
  if (hood === 'cowl') return 'Goggles';
  return 'Hood';
}

export class Hero {
  public readonly group = new THREE.Group();
  public readonly visual = new THREE.Group();
  public readonly shadow: THREE.Mesh;

  private rig!: HeroRig;
  private walkCycle = 0;
  private idleTime = 0;
  private stepDustTimer = 0;
  public justLanded = false;
  public justStepped = false;

  public readonly pos = { x: 0, y: 0, z: 0 };
  public readonly vel = { x: 0, y: 0, z: 0 };
  public readonly radius = 0.45;

  public yaw = 0;
  public hp = 5;
  public maxHp = 5;
  public grounded = false;

  private coyoteTimer = 0;
  private dodgeTimer = 0;
  private dodgeCooldown = 0;
  private dodgeDirX = 0;
  private dodgeDirZ = 1;
  private invulnTimer = 0;
  private squashY = 1;
  private groundY = 0;
  private lastSafePos: Vec3 = { x: 0, y: 0, z: 0 };
  private flashMaterials: Array<{
    mat: THREE.MeshStandardMaterial;
    baseEmissive: number;
    baseIntensity: number;
  }> = [];
  private wasInvuln = false;
  private firstPersonHidden = false;
  public activeWeapon: 'gun' | 'sword' = 'sword';
  private gunMesh: THREE.Group | null = null;
  private gunMuzzle: THREE.Object3D | null = null;
  private gunGlowMat: THREE.MeshStandardMaterial | null = null;
  private swordMesh: THREE.Group | null = null;
  private swordEdgeMat: THREE.MeshStandardMaterial | null = null;
  private swordSwingTimer = 0;
  private swordComboStep = 0;
  private gunRecoilTimer = 0;
  private gunHeat = 0;
  private gunBlend = 0; // 0 = holstered, 1 = raised
  private swordBlend = 1; // 0 = slung/dissolved, 1 = drawn
  private isAimingGun = false;

  constructor(config?: HeroConfig) {
    const defaultCfg: HeroConfig = config ?? {
      id: 'local-hero',
      name: 'Lyra',
      resonanceColor: '#2EE6D6',
      cloakColor: '#E85D4A',
      playerIndex: 0,
      outfitType: 'Poncho',
      headStyle: 'Hood',
      weaponConduit: 'Staff',
    };
    this.buildRig(defaultCfg);
    this.group.add(this.visual);
    this.shadow = createBlobShadow(0.55, 0.28);
  }

  private buildRig(config: HeroConfig): void {
    if (this.rig) {
      this.visual.remove(this.rig.root);
    }
    this.rig = CharacterFactory.createHero(config);
    // Keep ground shadow managed by Hero for jump projection
    this.rig.shadowDisc.visible = false;
    this.visual.add(this.rig.root);
    this.attachWeapons();

    const seen = new Set<THREE.Material>();
    this.flashMaterials = [];
    this.rig.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
        if (obj.material !== this.rig.resonanceMat && !seen.has(obj.material)) {
          seen.add(obj.material);
          this.flashMaterials.push({
            mat: obj.material,
            baseEmissive: obj.material.emissive.getHex(),
            baseIntensity: obj.material.emissiveIntensity,
          });
        }
      }
    });
  }

  public getChestCrystal(): THREE.Object3D {
    return this.rig.chestCrystal;
  }

  private attachWeapons(): void {
    const gunBodyMat = new THREE.MeshStandardMaterial({ color: 0xede7db, roughness: 0.34, metalness: 0.22 });
    const gunTrimMat = new THREE.MeshStandardMaterial({ color: 0x262c38, roughness: 0.4, metalness: 0.65 });
    const gunGlowMat = new THREE.MeshStandardMaterial({
      color: combatVisualConfig.laser.haloColor,
      emissive: combatVisualConfig.laser.haloColor,
      emissiveIntensity: 1.4,
      roughness: 0.22,
    });
    const swordEdgeMat = new THREE.MeshStandardMaterial({
      color: combatVisualConfig.sword.edgeColor,
      emissive: combatVisualConfig.sword.edgeColor,
      emissiveIntensity: 1.35,
      roughness: 0.2,
    });
    this.gunGlowMat = gunGlowMat;
    this.swordEdgeMat = swordEdgeMat;

    // 1. Sleek Energy Blaster / Sidearm (oriented along right arm -Y = forward)
    const gun = new THREE.Group();
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.38, 0.105), gunBodyMat);
    receiver.position.set(0, -0.39, 0.025);
    const shroud = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.18, 0.075), gunTrimMat);
    shroud.position.set(0, -0.46, 0.06);
    const coreVent = new THREE.Mesh(new THREE.BoxGeometry(0.112, 0.22, 0.032), gunGlowMat);
    coreVent.position.set(0, -0.42, 0.025);
    const muzzleCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.09, 8), gunTrimMat);
    muzzleCollar.position.set(0, -0.6, 0.025);
    const muzzleRing = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.04, 8), gunGlowMat);
    muzzleRing.position.set(0, -0.65, 0.025);
    const muzzleTip = new THREE.Object3D();
    muzzleTip.position.set(0, -0.69, 0.025);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.14), gunTrimMat);
    grip.position.set(0, -0.26, -0.05);
    grip.rotation.x = 0.22;
    gun.add(receiver, shroud, coreVent, muzzleCollar, muzzleRing, muzzleTip, grip);
    this.rig.rightArmPivot.add(gun);
    this.gunMesh = gun;
    this.gunMuzzle = muzzleTip;

    // 2. Sharp Iconic Energy Sword (dark metallic spine + bright emissive cutting edge)
    const sword = new THREE.Group();
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.2, 6), gunTrimMat);
    hilt.rotation.x = Math.PI * 0.5;
    hilt.position.set(0, -0.25, 0.08);
    const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.038, 0), gunGlowMat);
    pommel.position.set(0, -0.25, -0.02);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 0.05), gunTrimMat);
    guard.position.set(0, -0.25, 0.18);
    const guardTrim = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.045, 0.02), gunGlowMat);
    guardTrim.position.set(0, -0.25, 0.2);
    // Tapered metallic spine
    const spine = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.024, 0.72), gunTrimMat);
    spine.position.set(-0.014, -0.25, 0.56);
    // Bright glowing plasma cutting edge
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.016, 0.78), swordEdgeMat);
    edge.position.set(0.02, -0.25, 0.59);
    sword.add(hilt, pommel, guard, guardTrim, spine, edge);
    this.rig.rightArmPivot.add(sword);
    this.swordMesh = sword;

    this.gunBlend = this.activeWeapon === 'gun' ? 1 : 0;
    this.swordBlend = this.activeWeapon === 'sword' ? 1 : 0;
    this.gunMesh.scale.setScalar(Math.max(0.001, this.gunBlend));
    this.swordMesh.scale.setScalar(Math.max(0.001, this.swordBlend));
  }

  public setActiveWeapon(weapon: 'gun' | 'sword'): void {
    this.activeWeapon = weapon;
  }

  public setGunHeat(heat: number): void {
    this.gunHeat = Math.max(0, Math.min(1, heat));
  }

  public setAimingGun(aiming: boolean): void {
    this.isAimingGun = aiming;
  }

  public triggerSwordSwing(comboStep = 0): void {
    this.swordComboStep = comboStep;
    const phase = combatVisualConfig.sword.phases[comboStep] ?? combatVisualConfig.sword.phases[0];
    this.swordSwingTimer = phase.total;
    this.squashY = comboStep === 2 ? 0.87 : 0.91;
  }

  public triggerGunRecoil(): void {
    this.gunRecoilTimer = combatVisualConfig.laser.recoilDuration;
    this.squashY = 0.94;
  }

  public applyImpulse(vx: number, vz: number): void {
    this.vel.x = vx;
    this.vel.z = vz;
  }

  public getGunMuzzleWorldPos(out: THREE.Vector3): boolean {
    if (!this.gunMuzzle) return false;
    this.group.updateMatrixWorld(true);
    this.gunMuzzle.getWorldPosition(out);
    return true;
  }

  public applyProfile(profile: HeroProfile, playerIndex = 0): void {
    const legacyTeal = profile.cloakColor.toLowerCase() === '#3ecfb2';
    const cloakColor = legacyTeal ? '#E85D4A' : profile.cloakColor;
    const glowColor =
      profile.glowColor.toLowerCase() === '#5ef2ff' ? '#2EE6D6' : profile.glowColor;

    this.buildRig({
      id: profile.id,
      name: profile.name,
      resonanceColor: glowColor || '#2EE6D6',
      cloakColor: cloakColor || undefined,
      playerIndex,
      outfitType: 'Poncho',
      headStyle: mapHoodToHeadStyle(profile.hoodStyle),
      weaponConduit: 'Staff',
    });
    this.rig.tunicMat.color.set(profile.tunicColor || '#F5EFE6');
  }

  public spawnAt(pos: Vec3): void {
    this.lastSafePos = { ...pos };
    this.pos.x = pos.x;
    this.pos.y = pos.y;
    this.pos.z = pos.z;
    this.vel.x = 0;
    this.vel.y = 0;
    this.vel.z = 0;
    this.hp = this.maxHp;
    this.grounded = true;
    this.groundY = pos.y;
    this.syncTransforms(0);
  }

  public update(
    dt: number,
    locomotion: LocomotionResult,
    jumpBuffered: boolean,
    dodgeBuffered: boolean,
    onConsumeJump: () => void,
    onConsumeDodge: () => void,
    platforms: PlatformRuntime[],
    onJump: () => void,
    onDodge: () => void,
    walkableZones: WalkableZone[] = [],
    terrainHeightFn?: (x: number, z: number) => number,
    colliders: readonly SolidCollider[] = [],
    waterY?: number,
    maxWadeDepth = 0.28
  ): void {
    const cfg = CONTROLLER_CONFIG.locomotion;

    if (this.dodgeCooldown > 0) this.dodgeCooldown -= dt;
    if (this.invulnTimer > 0) this.invulnTimer -= dt;

    if (this.grounded) {
      this.coyoteTimer = cfg.coyoteSeconds;
    } else if (this.coyoteTimer > 0) {
      this.coyoteTimer -= dt;
    }

    if (dodgeBuffered && this.dodgeCooldown <= 0 && this.dodgeTimer <= 0) {
      const len = Math.hypot(locomotion.moveX, locomotion.moveZ);
      if (len > 0.1) {
        this.dodgeDirX = locomotion.moveX / len;
        this.dodgeDirZ = locomotion.moveZ / len;
      } else {
        this.dodgeDirX = Math.sin(this.yaw);
        this.dodgeDirZ = Math.cos(this.yaw);
      }
      this.dodgeTimer = cfg.dodgeDuration;
      this.dodgeCooldown = cfg.dodgeCooldown;
      this.invulnTimer = Math.max(this.invulnTimer, cfg.dodgeInvuln);
      this.squashY = 0.72;
      onConsumeDodge();
      onDodge();
    }

    if (this.dodgeTimer > 0) {
      this.dodgeTimer -= dt;
      this.vel.x = this.dodgeDirX * cfg.dodgeSpeed;
      this.vel.z = this.dodgeDirZ * cfg.dodgeSpeed;
    } else {
      const hasMove = Math.hypot(locomotion.moveX, locomotion.moveZ) > 0.04;
      const rate = hasMove ? locomotion.accel : locomotion.decel;
      const blend = 1 - Math.exp(-rate * dt);
      this.vel.x += (locomotion.moveX * locomotion.speed - this.vel.x) * blend;
      this.vel.z += (locomotion.moveZ * locomotion.speed - this.vel.z) * blend;
      if (!hasMove && Math.hypot(this.vel.x, this.vel.z) < 0.03) {
        this.vel.x = 0;
        this.vel.z = 0;
      }
    }

    if (jumpBuffered && this.coyoteTimer > 0) {
      this.vel.y = cfg.jumpVelocity;
      this.grounded = false;
      this.coyoteTimer = 0;
      this.squashY = 1.16;
      onConsumeJump();
      onJump();
    }

    this.vel.y += cfg.gravity * dt;
    const prevX = this.pos.x;
    const prevZ = this.pos.z;
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    resolveHorizontalPlatformCollisions(this.pos, this.radius, platforms);
    if (colliders.length > 0) {
      resolveSolidColliders(this.pos, this.radius, 1.7, colliders);
    }
    if (terrainHeightFn && waterY !== undefined) {
      resolveWaterBoundary(this.pos, prevX, prevZ, waterY, maxWadeDepth, terrainHeightFn);
    }
    if (terrainHeightFn) {
      resolveSlopeLimit(this.pos, prevX, prevZ, terrainHeightFn, 1.45, 0.42);
    }
    if (walkableZones.length > 0) {
      constrainToWalkableZones(this.pos, this.radius, walkableZones);
    }
    // Second pass prevents corner-tunneling during fast dashes
    if (colliders.length > 0) {
      resolveSolidColliders(this.pos, this.radius, 1.7, colliders);
    }

    const prevY = this.pos.y;
    this.pos.y += this.vel.y * dt;

    if (terrainHeightFn) {
      const groundH = terrainHeightFn(this.pos.x, this.pos.z);
      this.groundY = groundH;
      if (this.vel.y <= 0 && this.pos.y <= groundH + 0.08) {
        if (!this.grounded && this.vel.y < -6) {
          this.squashY = 0.84;
          this.justLanded = true;
        }
        this.pos.y = groundH;
        this.vel.y = 0;
        this.grounded = true;
        if (waterY === undefined || groundH >= waterY - maxWadeDepth) {
          this.lastSafePos.x = this.pos.x;
          this.lastSafePos.y = groundH;
          this.lastSafePos.z = this.pos.z;
        }
      } else {
        this.grounded = false;
      }
      void prevY;
    } else {
      const support = resolveGroundSupport(
        this.pos.x,
        prevY,
        this.pos.z,
        this.radius,
        platforms,
        0.55
      );

      if (support && this.vel.y <= 0 && this.pos.y <= support.currentY) {
        if (!this.grounded && this.vel.y < -6) {
          this.squashY = 0.84;
          this.justLanded = true;
        }
        this.pos.y = support.currentY;
        this.vel.y = 0;
        this.grounded = true;
        this.groundY = support.currentY;

        if (
          Math.abs(this.pos.x - support.x) <= Math.max(0, support.width * 0.5 - this.radius) &&
          Math.abs(this.pos.z - support.z) <= Math.max(0, support.depth * 0.5 - this.radius)
        ) {
          this.lastSafePos.x = this.pos.x;
          this.lastSafePos.y = support.currentY;
          this.lastSafePos.z = this.pos.z;
        }
      } else {
        this.grounded = false;
        const below = resolveGroundSupport(
          this.pos.x,
          this.pos.y + 0.1,
          this.pos.z,
          this.radius,
          platforms,
          20
        );
        this.groundY = below ? below.currentY : this.pos.y - 6;
      }
    }

    if (this.pos.y < -3.5) {
      this.pos.x = this.lastSafePos.x;
      this.pos.y = this.lastSafePos.y + 0.6;
      this.pos.z = this.lastSafePos.z;
      this.vel.x = 0;
      this.vel.y = 0;
      this.vel.z = 0;
    }

    // Stance-driven facing handled cleanly by PlayerLocomotion
    if (locomotion.snapYaw) {
      this.yaw = locomotion.targetYaw;
    } else if (locomotion.turnSpeed > 0) {
      this.yaw = PlayerLocomotion.dampYaw(this.yaw, locomotion.targetYaw, locomotion.turnSpeed, dt);
    }

    this.syncTransforms(dt);
  }

  public setFirstPersonHidden(hidden: boolean): void {
    this.firstPersonHidden = hidden;
    // Hide only the head mesh in 1st-person so arms/weapon stay cleanly visible without clipping
    if (this.rig) {
      this.rig.headPivot.visible = !hidden;
    }
    this.visual.visible = true;
  }

  public takeDamage(amount: number, knockbackX = 0, knockbackZ = 0): boolean {
    if (this.invulnTimer > 0) return false;
    this.hp = Math.max(0, this.hp - amount);
    this.invulnTimer = 0.9;
    this.squashY = 1.25;
    const kbLen = Math.hypot(knockbackX, knockbackZ);
    if (kbLen > 0.001) {
      this.vel.x = (knockbackX / kbLen) * 6.5;
      this.vel.z = (knockbackZ / kbLen) * 6.5;
    }
    if (this.hp === 0) {
      this.hp = this.maxHp;
      this.pos.x = this.lastSafePos.x;
      this.pos.y = this.lastSafePos.y + 0.6;
      this.pos.z = this.lastSafePos.z;
      this.vel.x = 0;
      this.vel.y = 0;
      this.vel.z = 0;
    }
    return true;
  }

  private syncTransforms(dt: number): void {
    this.group.position.set(this.pos.x, this.pos.y, this.pos.z);
    this.group.rotation.y = this.yaw;

    this.idleTime += dt;
    this.squashY += (1 - this.squashY) * Math.min(1, 14 * dt);
    const invSquash = 1 / Math.sqrt(Math.max(0.5, this.squashY));
    this.visual.scale.set(invSquash, this.squashY, invSquash);

    const speedXZ = Math.hypot(this.vel.x, this.vel.z);
    if (this.grounded && speedXZ > 0.4) {
      this.walkCycle += dt * speedXZ * 2.2;
      this.stepDustTimer += dt;
      if (this.stepDustTimer >= 0.24) {
        this.stepDustTimer = 0;
        this.justStepped = true;
      }
      const swing = Math.sin(this.walkCycle) * 0.68;
      this.rig.leftLegPivot.rotation.x = swing;
      this.rig.rightLegPivot.rotation.x = -swing;
      this.rig.leftArmPivot.rotation.x = -swing * 0.65;
      this.rig.rightArmPivot.rotation.x = swing * 0.65;
      this.rig.bodyPivot.position.y = 0.36 + Math.abs(Math.sin(this.walkCycle)) * 0.055;
      this.rig.headPivot.rotation.x += (0.06 - this.rig.headPivot.rotation.x) * Math.min(1, 10 * dt);

      // 3-segment scarf trailing behind velocity
      for (let i = 0; i < this.rig.scarfSegments.length; i++) {
        const seg = this.rig.scarfSegments[i];
        const wave = Math.sin(this.walkCycle - i * 0.65) * 0.05;
        seg.position.x += (wave - seg.position.x) * Math.min(1, 12 * dt);
        seg.position.y += (0.04 * i - seg.position.y) * Math.min(1, 10 * dt);
      }
    } else {
      const relax = Math.min(1, 10 * dt);
      const idleBob = Math.sin(this.idleTime * 2.4) * 0.012;
      this.rig.leftLegPivot.rotation.x *= 1 - relax;
      this.rig.rightLegPivot.rotation.x *= 1 - relax;
      this.rig.leftArmPivot.rotation.x *= 1 - relax;
      this.rig.rightArmPivot.rotation.x *= 1 - relax;
      this.rig.bodyPivot.position.y += (0.36 + idleBob - this.rig.bodyPivot.position.y) * relax;
      this.rig.headPivot.rotation.x += (idleBob * 1.5 - this.rig.headPivot.rotation.x) * relax;
      for (let i = 0; i < this.rig.scarfSegments.length; i++) {
        const seg = this.rig.scarfSegments[i];
        seg.position.x *= 1 - relax;
        seg.position.y += (-i * 0.05 - seg.position.y) * relax;
      }
    }

    // Smooth stance blend (~120ms raise/holster instead of popping instantly)
    const blendAlpha = 1 - Math.exp(-combatVisualConfig.laser.stanceBlendSpeed * dt);
    const targetGun = this.activeWeapon === 'gun' ? 1 : 0;
    const targetSword = this.activeWeapon === 'sword' ? 1 : 0;
    this.gunBlend += (targetGun - this.gunBlend) * blendAlpha;
    this.swordBlend += (targetSword - this.swordBlend) * blendAlpha;

    if (this.gunMesh) {
      this.gunMesh.visible = this.gunBlend > 0.04;
      this.gunMesh.scale.setScalar(Math.max(0.001, this.gunBlend));
    }
    if (this.swordMesh) {
      this.swordMesh.visible = this.swordBlend > 0.04;
      this.swordMesh.scale.setScalar(Math.max(0.001, this.swordBlend));
    }

    // Heat-reactive blaster vents & barrel glow (cyan -> orange plasma)
    if (this.gunGlowMat) {
      const h = this.gunHeat;
      const coolR = 0x00, coolG = 0xe5, coolB = 0xff;
      const hotR = 0xff, hotG = 0x6b, hotB = 0x2b;
      const r = Math.round(coolR + (hotR - coolR) * h);
      const g = Math.round(coolG + (hotG - coolG) * h);
      const b = Math.round(coolB + (hotB - coolB) * h);
      const hex = (r << 16) | (g << 8) | b;
      this.gunGlowMat.color.setHex(hex);
      this.gunGlowMat.emissive.setHex(hex);
      this.gunGlowMat.emissiveIntensity = 1.25 + h * 1.1;
    }

    // 3-Phase Procedural 3-Hit Sword Combo (Anticipation -> Active Whip -> Recovery)
    if (this.swordSwingTimer > 0) {
      this.swordSwingTimer -= dt;
      const phase =
        combatVisualConfig.sword.phases[this.swordComboStep] ?? combatVisualConfig.sword.phases[0];
      const elapsed = phase.total - Math.max(0, this.swordSwingTimer);
      const isFinisher = this.swordComboStep === 2;

      if (this.swordEdgeMat) {
        const edgeHex = isFinisher
          ? combatVisualConfig.sword.finisherEdgeColor
          : combatVisualConfig.sword.edgeColor;
        this.swordEdgeMat.color.setHex(edgeHex);
        this.swordEdgeMat.emissive.setHex(edgeHex);
        this.swordEdgeMat.emissiveIntensity = elapsed < phase.anticipation + phase.active ? 2.6 : 1.5;
      }

      if (elapsed < phase.anticipation) {
        // Phase 1: Anticipation wind-up
        const t = elapsed / phase.anticipation;
        if (this.swordComboStep === 0) {
          this.rig.rightArmPivot.rotation.x = -1.6 - t * 0.45;
          this.rig.rightArmPivot.rotation.z = -0.85 * t;
        } else if (this.swordComboStep === 1) {
          this.rig.rightArmPivot.rotation.x = -0.95 + t * 0.35;
          this.rig.rightArmPivot.rotation.z = 0.9 * t;
        } else {
          // Hit 3 wide wind-up
          this.rig.rightArmPivot.rotation.x = -1.8 - t * 0.65;
          this.rig.rightArmPivot.rotation.z = -1.05 * t;
        }
        this.rig.bodyPivot.rotation.y = -0.22 * t;
      } else if (elapsed < phase.anticipation + phase.active) {
        // Phase 2: Fast, snappy active slash whip
        const t = (elapsed - phase.anticipation) / phase.active;
        const eased = 1 - (1 - t) * (1 - t);
        if (this.swordComboStep === 0) {
          this.rig.rightArmPivot.rotation.x = -2.05 + eased * 2.15;
          this.rig.rightArmPivot.rotation.z = -0.85 + eased * 1.9;
        } else if (this.swordComboStep === 1) {
          this.rig.rightArmPivot.rotation.x = -0.6 - eased * 1.5;
          this.rig.rightArmPivot.rotation.z = 0.9 - eased * 1.95;
        } else {
          this.rig.rightArmPivot.rotation.x = -2.45 + eased * 2.85;
          this.rig.rightArmPivot.rotation.z = -1.05 + eased * 2.3;
        }
        this.rig.bodyPivot.rotation.y = -0.22 + eased * 0.55;
      } else {
        // Phase 3: Recovery / follow-through
        const t = (elapsed - phase.anticipation - phase.active) / phase.recovery;
        const relax = 1 - Math.min(1, t);
        this.rig.bodyPivot.rotation.y *= relax;
        this.rig.rightArmPivot.rotation.z *= relax;
      }
      this.rig.rightArmPivot.position.z = 0;
    } else {
      this.rig.bodyPivot.rotation.y *= 1 - Math.min(1, 14 * dt);
      if (this.swordEdgeMat) {
        this.swordEdgeMat.color.setHex(combatVisualConfig.sword.edgeColor);
        this.swordEdgeMat.emissive.setHex(combatVisualConfig.sword.edgeColor);
        this.swordEdgeMat.emissiveIntensity = 1.35;
      }
      if (this.activeWeapon === 'gun' || this.gunBlend > 0.15) {
        if (this.gunRecoilTimer > 0) this.gunRecoilTimer -= dt;
        const recoilT = Math.max(0, this.gunRecoilTimer / combatVisualConfig.laser.recoilDuration);
        const kickPitch = recoilT * 0.34;
        const kickBack = recoilT * 0.095;
        const aimPitch = this.isAimingGun || recoilT > 0 ? -1.48 : -1.06;
        this.rig.rightArmPivot.rotation.x = aimPitch + kickPitch;
        this.rig.rightArmPivot.rotation.z = 0;
        this.rig.rightArmPivot.position.z = -kickBack;
        if (this.isAimingGun || recoilT > 0) {
          this.rig.leftArmPivot.rotation.x = -1.05;
          this.rig.leftArmPivot.rotation.z = -0.35;
        } else {
          this.rig.leftArmPivot.rotation.z = 0;
        }
      } else {
        this.rig.rightArmPivot.rotation.z = 0;
        this.rig.rightArmPivot.position.z = 0;
        this.rig.leftArmPivot.rotation.z = 0;
      }
    }

    // BodyPivot leans 10° (0.175 rad) into velocity or spins on dodge
    if (this.dodgeTimer > 0) {
      this.rig.bodyPivot.rotation.x += 18 * dt;
    } else {
      const targetLean = this.grounded ? Math.min(0.175, speedXZ * 0.024) : 0;
      this.rig.bodyPivot.rotation.x += (targetLean - this.rig.bodyPivot.rotation.x) * (1 - Math.exp(-12 * dt));
    }

    this.visual.visible = true;
    this.rig.headPivot.visible = !this.firstPersonHidden;
    if (this.invulnTimer > 0) {
      this.wasInvuln = true;
      const pulse = 0.45 + 0.55 * Math.abs(Math.sin(this.invulnTimer * 18));
      for (let i = 0; i < this.flashMaterials.length; i++) {
        const entry = this.flashMaterials[i];
        entry.mat.emissive.setHex(0xff5a4e);
        entry.mat.emissiveIntensity = pulse * 0.85;
      }
    } else if (this.wasInvuln) {
      this.wasInvuln = false;
      for (let i = 0; i < this.flashMaterials.length; i++) {
        const entry = this.flashMaterials[i];
        entry.mat.emissive.setHex(entry.baseEmissive);
        entry.mat.emissiveIntensity = entry.baseIntensity;
      }
    }

    const heightAboveGround = Math.max(0, this.pos.y - this.groundY);
    const shadowScale = Math.max(0.42, 1 - heightAboveGround * 0.11);
    this.shadow.position.set(this.pos.x, this.groundY + 0.03, this.pos.z);
    this.shadow.scale.setScalar(shadowScale);
    this.shadow.visible = heightAboveGround < 7;
  }
}
