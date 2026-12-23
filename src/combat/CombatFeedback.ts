import * as THREE from 'three';
import type { CameraRig } from '../controls/CameraRig';
import { EventBus } from '../core/EventBus';
import type { CombatTarget } from '../core/types';
import { combatVisualConfig } from './combatVisualConfig';
import type { CombatVFXPool } from './CombatVFXPool';

const _hitPos = new THREE.Vector3();
const _hitNormal = new THREE.Vector3();

/**
 * Central CombatFeedback coordinator driving hitstop, target hit flash/knockback,
 * sparks, cross-flashes, spring-damped micro camera shake, and reticle hit-markers.
 */
export class CombatFeedback {
  public onLaserShot(cameraRig: CameraRig): void {
    cameraRig.addTrauma(combatVisualConfig.feedback.trauma.laserShot);
    EventBus.emit('CROSSHAIR_BLOOM', { amount: 1.0 });
  }

  public onGunHit(
    bot: CombatTarget,
    hitPoint: THREE.Vector3,
    normal: THREE.Vector3,
    shotDirX: number,
    shotDirZ: number,
    killed: boolean,
    cameraRig: CameraRig,
    vfx: CombatVFXPool,
    accentHex: number
  ): void {
    // No hitstop on rapid laser shots so gunplay stays crisp & fluid.
    bot.applyHitReaction(shotDirX, shotDirZ, 1.8);
    vfx.spawnImpactRingAndScorch(hitPoint, normal, accentHex);
    vfx.spawnSparks(hitPoint, normal, combatVisualConfig.laser.impactSparkCount, accentHex, 7.2);
    cameraRig.addTrauma(killed ? 0.14 : 0.05);
    EventBus.emit('HIT_CONFIRM', { kind: 'gun', kill: killed });
  }

  public onGunSurfaceMiss(
    hitPoint: THREE.Vector3,
    normal: THREE.Vector3,
    vfx: CombatVFXPool,
    accentHex: number
  ): void {
    vfx.spawnImpactRingAndScorch(hitPoint, normal, accentHex);
    vfx.spawnSparks(hitPoint, normal, Math.max(4, combatVisualConfig.laser.impactSparkCount - 2), 0xffe6a3, 5.5);
  }

  public onSwordHit(
    bot: CombatTarget,
    strikeDirX: number,
    strikeDirZ: number,
    comboStep: number,
    killed: boolean,
    cameraRig: CameraRig,
    vfx: CombatVFXPool
  ): number {
    const cfg = combatVisualConfig;
    const phase = cfg.sword.phases[comboStep] ?? cfg.sword.phases[0];
    const isFinisher = comboStep === 2;

    bot.applyHitReaction(strikeDirX, strikeDirZ, phase.knockback);

    _hitPos.set(bot.x, bot.y + 0.75, bot.z);
    _hitNormal.set(-strikeDirX, 0.35, -strikeDirZ).normalize();
    const sparkColor = isFinisher ? cfg.sword.finisherEdgeColor : cfg.sword.edgeColor;

    vfx.spawnCrossFlash(_hitPos, cameraRig.camera.position, 0xffffff);
    vfx.spawnSparks(_hitPos, _hitNormal, cfg.sword.hitSparkCount + (isFinisher ? 5 : 0), sparkColor, isFinisher ? 9.0 : 7.0);

    cameraRig.addTrauma(isFinisher ? cfg.feedback.trauma.swordHit3 : cfg.feedback.trauma.swordHit12);
    EventBus.emit('HIT_CONFIRM', { kind: 'sword', kill: killed });

    return isFinisher ? cfg.feedback.swordHitStopHit3 : cfg.feedback.swordHitStopHit12;
  }
}
