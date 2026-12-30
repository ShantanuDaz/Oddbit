import * as THREE from 'three';
import { EventBus } from '../core/EventBus';
import type { CombatTarget } from '../core/types';
import type { Hero } from '../entities/Hero';
import { CONTROLLER_CONFIG, type PlayerStance, type WeaponKind } from './ControllerConfig';
import type { CameraRig } from './CameraRig';
import type { InputState } from './InputController';

const _raycaster = new THREE.Raycaster();
const _camFwdXZ = new THREE.Vector3();
const _camDir = new THREE.Vector3();
const _targetPoint = new THREE.Vector3();
const _muzzlePos = new THREE.Vector3();
const _shotDir = new THREE.Vector3();
const _hitNormal = new THREE.Vector3(0, 1, 0);
const _tempNormal = new THREE.Vector3();
const _hitsScratch: THREE.Intersection[] = [];

export interface GunShotResult {
  muzzlePos: THREE.Vector3;
  aimTargetPoint: THREE.Vector3;
  direction: THREE.Vector3;
  hitNormal: THREE.Vector3;
  didHitSurface: boolean;
  hitBot: CombatTarget | null;
  hitDistance: number;
}

export interface SwordSwingResult {
  yaw: number;
  lungeX: number;
  lungeZ: number;
  comboStep: number;
}

/**
 * CombatController:
 * - Drives the Player Stance State Machine: EXPLORE_MELEE, RANGED_AIM, FIRST_PERSON.
 * - Handles hybrid sword/gun switching seamlessly:
 *   - Hold Right-Click -> RANGED_AIM + raise gun
 *   - Left-Click (not aiming, sword or explore) -> Sword combo (auto-draws sword + soft magnetism + lunge)
 *   - Left-Click (holding Right-Click, OR gun manually selected via Q/1) -> Fire gun (refreshes 1.2s grace)
 * - Accurate 3rd-person aim convergence: casts ray from exact screen center to find aimTargetPoint,
 *   then computes direction from gun muzzle -> aimTargetPoint with close-range backward-angle clamp.
 */
export class CombatController {
  public stance: PlayerStance = 'EXPLORE_MELEE';
  public activeWeapon: WeaponKind = 'sword';
  public firstPersonEnabled = false;

  private aimGraceTimer = 0;
  private attackCooldown = 0;
  private swordComboStep = 0;
  private swordComboResetTimer = 0;

  private readonly shotResult: GunShotResult = {
    muzzlePos: _muzzlePos,
    aimTargetPoint: _targetPoint,
    direction: _shotDir,
    hitNormal: _hitNormal,
    didHitSurface: false,
    hitBot: null,
    hitDistance: CONTROLLER_CONFIG.combat.gunMaxRange,
  };

  private readonly swingResult: SwordSwingResult = {
    yaw: 0,
    lungeX: 0,
    lungeZ: 0,
    comboStep: 0,
  };

  private emitStance(prev: PlayerStance): void {
    if (prev === this.stance) return;
    EventBus.emit('STANCE_CHANGED', { stance: this.stance });
    EventBus.emit('CAMERA_MODE_CHANGED', {
      mode: this.stance === 'FIRST_PERSON' ? 'first_person' : 'third_person',
    });
  }

  public setWeapon(weapon: WeaponKind, hero: Hero): void {
    if (this.activeWeapon === weapon) return;
    this.activeWeapon = weapon;
    hero.setActiveWeapon(weapon);
    EventBus.emit('WEAPON_CHANGED', { weapon });
  }

  public toggleWeapon(hero: Hero): void {
    this.setWeapon(this.activeWeapon === 'gun' ? 'sword' : 'gun', hero);
  }

  public toggleFirstPerson(): PlayerStance {
    const prev = this.stance;
    this.firstPersonEnabled = !this.firstPersonEnabled;
    this.stance = this.firstPersonEnabled ? 'FIRST_PERSON' : 'EXPLORE_MELEE';
    this.emitStance(prev);
    return this.stance;
  }

  public reset(): void {
    this.stance = this.firstPersonEnabled ? 'FIRST_PERSON' : 'EXPLORE_MELEE';
    this.aimGraceTimer = 0;
    this.attackCooldown = 0;
    this.swordComboStep = 0;
    this.swordComboResetTimer = 0;
  }

  /** Updates stance timers, weapon selection, and returns active PlayerStance. */
  public updateStance(
    dt: number,
    input: InputState,
    hero: Hero
  ): PlayerStance {
    const prev = this.stance;

    if (this.attackCooldown > 0) this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    if (this.aimGraceTimer > 0) this.aimGraceTimer = Math.max(0, this.aimGraceTimer - dt);
    if (this.swordComboResetTimer > 0) {
      this.swordComboResetTimer -= dt;
      if (this.swordComboResetTimer <= 0) this.swordComboStep = 0;
    }

    if (input.selectWeapon) {
      this.setWeapon(input.selectWeapon, hero);
    }

    if (this.firstPersonEnabled) {
      this.stance = 'FIRST_PERSON';
      if (input.aimActive || input.fireHeld) {
        this.setWeapon('gun', hero);
      }
    } else if (input.aimActive || input.fireHeld) {
      this.stance = 'RANGED_AIM';
      this.setWeapon('gun', hero);
    } else if (this.aimGraceTimer > 0 && this.activeWeapon === 'gun') {
      this.stance = 'RANGED_AIM';
    } else {
      this.stance = 'EXPLORE_MELEE';
    }

    hero.setAimingGun(this.stance === 'RANGED_AIM' || (this.stance === 'FIRST_PERSON' && this.activeWeapon === 'gun'));
    this.emitStance(prev);
    return this.stance;
  }

  public canAttack(): boolean {
    return this.attackCooldown <= 0;
  }

  /** Subtle touch crosshair friction: returns true when reticle cone overlaps a living enemy. */
  public isReticleOverEnemy(cameraRig: CameraRig, targets: CombatTarget[]): boolean {
    cameraRig.setCenterAimRay(_raycaster);
    const origin = _raycaster.ray.origin;
    _camDir.copy(_raycaster.ray.direction).normalize();
    const minCos = CONTROLLER_CONFIG.touchAimAssist.reticleFrictionAngleCos;
    const maxDistSq = 45 * 45;

    for (let i = 0; i < targets.length; i++) {
      const target = targets[i];
      if (target.calmed) continue;
      const dx = target.x - origin.x;
      const dy = target.y + 0.72 - origin.y;
      const dz = target.z - origin.z;
      const dSq = dx * dx + dy * dy + dz * dz;
      if (dSq < 0.5 || dSq > maxDistSq) continue;
      const invLen = 1 / Math.sqrt(dSq);
      const dot = (dx * _camDir.x + dy * _camDir.y + dz * _camDir.z) * invLen;
      if (dot >= minCos) return true;
    }
    return false;
  }

  /**
   * Executes a sword attack: auto-switches to sword, snaps hero yaw toward nearest enemy
   * in a forward cone (wider on touch) or camera/input direction, and returns lunge vector.
   */
  public triggerSwordAttack(
    hero: Hero,
    cameraRig: CameraRig,
    moveWorldX: number,
    moveWorldZ: number,
    enemies: CombatTarget[],
    isTouchMode = false
  ): SwordSwingResult {
    const prev = this.stance;
    this.setWeapon('sword', hero);
    this.aimGraceTimer = 0;
    if (!this.firstPersonEnabled) {
      this.stance = 'EXPLORE_MELEE';
      this.emitStance(prev);
    }

    const cfg = CONTROLLER_CONFIG.combat;
    this.attackCooldown = cfg.swordCooldown;
    this.swordComboResetTimer = cfg.swordComboResetSeconds;

    cameraRig.getForwardXZ(_camFwdXZ);
    const hasMove = Math.hypot(moveWorldX, moveWorldZ) > 0.15;
    const baseDirX = hasMove ? moveWorldX : _camFwdXZ.x;
    const baseDirZ = hasMove ? moveWorldZ : _camFwdXZ.z;
    const baseLen = Math.hypot(baseDirX, baseDirZ) || 1;
    const normBaseX = baseDirX / baseLen;
    const normBaseZ = baseDirZ / baseLen;

    // Soft magnetism toward nearest living enemy within forward cone (wider cone on touch)
    let bestDirX = normBaseX;
    let bestDirZ = normBaseZ;
    let bestScore = Infinity;
    const maxRange = isTouchMode
      ? CONTROLLER_CONFIG.touchAimAssist.meleeMagnetismRange
      : cfg.swordMagnetismRange;
    const minDot = isTouchMode
      ? CONTROLLER_CONFIG.touchAimAssist.meleeMagnetismMinDot
      : cfg.swordMagnetismMinDot;
    const rangeSq = maxRange * maxRange;

    for (let i = 0; i < enemies.length; i++) {
      const bot = enemies[i];
      if (bot.calmed) continue;
      const dx = bot.x - hero.pos.x;
      const dz = bot.z - hero.pos.z;
      const dSq = dx * dx + dz * dz;
      if (dSq > rangeSq || dSq < 0.001) continue;
      const dist = Math.sqrt(dSq);
      const dirX = dx / dist;
      const dirZ = dz / dist;
      const dot = dirX * normBaseX + dirZ * normBaseZ;
      if (dot < minDot) continue;
      const score = dist * (1.25 - dot * 0.35);
      if (score < bestScore) {
        bestScore = score;
        bestDirX = dirX;
        bestDirZ = dirZ;
      }
    }

    this.swingResult.yaw = Math.atan2(bestDirX, bestDirZ);
    this.swingResult.lungeX = bestDirX * cfg.swordLungeImpulse;
    this.swingResult.lungeZ = bestDirZ * cfg.swordLungeImpulse;
    this.swingResult.comboStep = this.swordComboStep;
    this.swordComboStep = (this.swordComboStep + 1) % 3;

    hero.triggerSwordSwing(this.swingResult.comboStep);
    return this.swingResult;
  }

  /**
   * Executes a gun shot with accurate 3rd-person aim convergence:
   * 1. Cast ray from exact center of camera (screen crosshair).
   * 2. Find closest hit among active enemies and world occluders (else point at maxRange = 100).
   * 3. Compute shot vector from muzzle world pos -> aimTargetPoint.
   * 4. Clamp extreme close-range backward angles so player never shoots through their own body.
   */
  public triggerGunShot(
    hero: Hero,
    cameraRig: CameraRig,
    enemies: CombatTarget[],
    occluders: THREE.Object3D[],
    isTouchMode = false
  ): GunShotResult {
    const prev = this.stance;
    this.setWeapon('gun', hero);
    this.aimGraceTimer = CONTROLLER_CONFIG.combat.aimGraceSeconds;
    if (!this.firstPersonEnabled) {
      this.stance = 'RANGED_AIM';
      this.emitStance(prev);
    }

    const cfg = CONTROLLER_CONFIG.combat;
    this.attackCooldown = cfg.gunFireCooldown;
    hero.triggerGunRecoil();

    // 1. Center-screen camera ray
    cameraRig.setCenterAimRay(_raycaster);
    _raycaster.near = 0.25;
    _raycaster.far = cfg.gunMaxRange;
    const rayOrigin = _raycaster.ray.origin;
    _camDir.copy(_raycaster.ray.direction).normalize();

    let bestDist: number = cfg.gunMaxRange;
    let hitBot: CombatTarget | null = null;
    let didHitSurface = false;
    _hitNormal.set(0, 1, 0);

    // 2a. Check world occluders first
    if (occluders.length > 0) {
      _hitsScratch.length = 0;
      _raycaster.intersectObjects(occluders, false, _hitsScratch);
      for (let i = 0; i < _hitsScratch.length; i++) {
        const hit = _hitsScratch[i];
        if (hit.distance < bestDist) {
          bestDist = hit.distance;
          didHitSurface = true;
          if (hit.face) {
            _tempNormal.copy(hit.face.normal).transformDirection(hit.object.matrixWorld).normalize();
            _hitNormal.copy(_tempNormal);
          } else {
            _hitNormal.copy(_camDir).negate();
          }
        }
      }
      _hitsScratch.length = 0;
    }

    // 2b. Check living bots along exact center-screen ray (generous sphere radius for crisp feel)
    const botHitRadiusSq = 1.05 * 1.05;
    for (let i = 0; i < enemies.length; i++) {
      const bot = enemies[i];
      if (bot.calmed) continue;
      const bx = bot.x - rayOrigin.x;
      const by = bot.y + 0.72 - rayOrigin.y;
      const bz = bot.z - rayOrigin.z;
      const proj = bx * _camDir.x + by * _camDir.y + bz * _camDir.z;
      if (proj < 0 || proj > bestDist) continue;
      const cx = rayOrigin.x + _camDir.x * proj - bot.x;
      const cy = rayOrigin.y + _camDir.y * proj - (bot.y + 0.72);
      const cz = rayOrigin.z + _camDir.z * proj - bot.z;
      if (cx * cx + cy * cy + cz * cz <= botHitRadiusSq) {
        bestDist = proj;
        hitBot = bot;
        didHitSurface = false;
        _hitNormal.copy(_camDir).negate();
      }
    }

    // 2c. Gentle mobile aim-assist: steer aim within ~8° forward cone toward closest uncalmed target
    if (isTouchMode && !hitBot) {
      const minCos = Math.cos((8 * Math.PI) / 180);
      let bestAssistDot = minCos;
      let assistBot: CombatTarget | null = null;
      let assistDist = bestDist;
      for (let i = 0; i < enemies.length; i++) {
        const bot = enemies[i];
        if (bot.calmed) continue;
        const dx = bot.x - rayOrigin.x;
        const dy = bot.y + 0.72 - rayOrigin.y;
        const dz = bot.z - rayOrigin.z;
        const dist = Math.hypot(dx, dy, dz);
        if (dist < 0.5 || dist > bestDist) continue;
        const dot = (dx * _camDir.x + dy * _camDir.y + dz * _camDir.z) / dist;
        if (dot > bestAssistDot) {
          bestAssistDot = dot;
          assistBot = bot;
          assistDist = dist;
        }
      }
      if (assistBot) {
        hitBot = assistBot;
        bestDist = assistDist;
        didHitSurface = false;
        _camDir.set(
          assistBot.x - rayOrigin.x,
          assistBot.y + 0.72 - rayOrigin.y,
          assistBot.z - rayOrigin.z
        ).normalize();
        _hitNormal.copy(_camDir).negate();
      }
    }

    _targetPoint.copy(rayOrigin).addScaledVector(_camDir, bestDist);

    // 3. Muzzle world position (in 1st-person, spawn cleanly slightly below/right of eye camera)
    if (this.stance === 'FIRST_PERSON') {
      _muzzlePos.copy(cameraRig.camera.position).addScaledVector(_camDir, 0.45);
      _muzzlePos.y -= 0.14;
    } else if (!hero.getGunMuzzleWorldPos(_muzzlePos)) {
      _muzzlePos.set(
        hero.pos.x + Math.sin(hero.yaw) * 0.55,
        hero.pos.y + 0.95,
        hero.pos.z + Math.cos(hero.yaw) * 0.55
      );
    }

    // 4. Compute shot vector muzzle -> aimTargetPoint & clamp close-range backward angles
    _shotDir.subVectors(_targetPoint, _muzzlePos);
    const shotLen = _shotDir.length();
    if (shotLen < 0.05 || _shotDir.normalize().dot(_camDir) < cfg.minMuzzleForwardDot) {
      _shotDir.copy(_camDir);
      _targetPoint.copy(_muzzlePos).addScaledVector(_shotDir, Math.max(4, bestDist));
    }

    this.shotResult.hitBot = hitBot;
    this.shotResult.didHitSurface = didHitSurface;
    this.shotResult.hitDistance = Math.min(cfg.gunMaxRange, _muzzlePos.distanceTo(_targetPoint));
    return this.shotResult;
  }
}
