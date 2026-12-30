import type { SoundSynth } from '../audio/SoundSynth';
import { CombatFeedback } from '../combat/CombatFeedback';
import type { CombatVFXPool } from '../combat/CombatVFXPool';
import { combatVisualConfig } from '../combat/combatVisualConfig';
import type { CameraRig } from '../controls/CameraRig';
import type { CombatController } from '../controls/CombatController';
import { CONTROLLER_CONFIG } from '../controls/ControllerConfig';
import type { InputController, InputState } from '../controls/InputController';
import type { Hero } from '../entities/Hero';
import type { LoadedLevel } from '../game/world/LoreTablet';
import type { ParticleSystem } from '../graphics/ParticleSystem';
import { CoopService } from '../network/CoopService';
import { EventBus } from './EventBus';
import { distSqXZ } from './Physics';

export interface CombatStepContext {
  hero: Hero;
  combat: CombatController;
  cameraRig: CameraRig;
  combatVfx: CombatVFXPool;
  particles: ParticleSystem;
  audio: SoundSynth;
  inputManager: InputController;
  input: InputState;
  moveX: number;
  moveZ: number;
  level: LoadedLevel;
  isTouchMode: boolean;
}

/**
 * Runs per-frame Space Gun & Energy Sword combat execution, blaster heat
 * accumulation/cooling/overheat lockout, and `GUN_HEAT_UPDATE` event emission.
 */
export class CombatRunner {
  private readonly combatFeedback = new CombatFeedback();
  private gunHeat = 0;
  private gunOverheated = false;
  private overheatLockTimer = 0;
  private heatEmitTimer = 0;

  public reset(hero: Hero): void {
    this.gunHeat = 0;
    this.gunOverheated = false;
    this.overheatLockTimer = 0;
    this.heatEmitTimer = 0;
    hero.setGunHeat(0);
  }

  public updateCooling(dt: number, hero: Hero): void {
    if (this.overheatLockTimer > 0) {
      this.overheatLockTimer = Math.max(0, this.overheatLockTimer - dt);
    }
    if (this.gunHeat > 0) {
      const coolRate = this.gunOverheated
        ? combatVisualConfig.heat.overheatCoolRate
        : combatVisualConfig.heat.passiveCoolRate;
      this.gunHeat = Math.max(0, this.gunHeat - coolRate * dt);
      if (this.gunOverheated && this.gunHeat <= 0.15) {
        this.gunOverheated = false;
      }
      hero.setGunHeat(this.gunHeat);
    }
    this.heatEmitTimer += dt;
    if (this.heatEmitTimer >= 0.05) {
      this.heatEmitTimer = 0;
      EventBus.emit('GUN_HEAT_UPDATE', { heat: this.gunHeat, overheated: this.gunOverheated });
    }
  }

  /**
   * Executes gun or sword input if off cooldown.
   * Returns any hit-stop duration (in seconds) triggered by sword impacts.
   */
  public step(ctx: CombatStepContext): number {
    const {
      hero,
      combat,
      cameraRig,
      combatVfx,
      particles,
      audio,
      inputManager,
      input,
      moveX,
      moveZ,
      level,
      isTouchMode,
    } = ctx;

    if (!combat.canAttack()) return 0;

    const wantsGunHipFire =
      input.swordAttack &&
      combat.activeWeapon === 'gun' &&
      !input.explicitSword;
    const wantsFire = input.fireHeld || wantsGunHipFire;

    if (wantsFire && !this.gunOverheated && this.overheatLockTimer <= 0) {
      inputManager.consumeBuffer('swordAttack');
      audio.unlock();
      audio.playBlasterShot();

      const shot = combat.triggerGunShot(
        hero,
        cameraRig,
        level.targets,
        level.platformMeshes,
        isTouchMode
      );

      // Allow Space Gun shots to launch interactive physics balls!
      level.toys?.tryHitBallWithRay(
        shot.muzzlePos,
        shot.direction,
        shot.hitDistance + 1.0,
        19.5,
        particles,
        audio
      );

      // Build heat; blend beam halo accent toward warm plasma orange as heat climbs
      this.gunHeat = Math.min(1, this.gunHeat + combatVisualConfig.heat.perShot);
      if (this.gunHeat >= 0.99) {
        this.gunOverheated = true;
        this.overheatLockTimer = combatVisualConfig.heat.overheatLockoutSeconds;
      }
      hero.setGunHeat(this.gunHeat);
      EventBus.emit('GUN_HEAT_UPDATE', { heat: this.gunHeat, overheated: this.gunOverheated });

      const beamColor =
        this.gunHeat > 0.65
          ? combatVisualConfig.laser.hotHaloColor
          : combatVisualConfig.laser.haloColor;

      const targetBot = shot.hitBot;
      combatVfx.spawnBolt(
        shot.muzzlePos.x,
        shot.muzzlePos.y,
        shot.muzzlePos.z,
        shot.aimTargetPoint.x,
        shot.aimTargetPoint.y,
        shot.aimTargetPoint.z,
        shot.hitNormal,
        shot.didHitSurface,
        beamColor,
        (impactPos, impactNormal, dirX, dirZ, colorHex, didHitSurface) => {
          if (targetBot && !targetBot.calmed) {
            const killed = targetBot.hitBySever();
            this.combatFeedback.onGunHit(
              targetBot,
              impactPos,
              impactNormal,
              dirX,
              dirZ,
              killed,
              cameraRig,
              combatVfx,
              colorHex
            );
            if (killed) {
              audio.playBotCalmed();
            }
          } else if (didHitSurface) {
            this.combatFeedback.onGunSurfaceMiss(
              impactPos,
              impactNormal,
              combatVfx,
              colorHex
            );
          }
        }
      );
      combatVfx.spawnMuzzleFlash(shot.muzzlePos, shot.direction, beamColor);
      CoopService.sendGunShot(
        shot.muzzlePos.x,
        shot.muzzlePos.y,
        shot.muzzlePos.z,
        shot.direction.x,
        shot.direction.y,
        shot.direction.z,
      );
      this.combatFeedback.onLaserShot(cameraRig);
      EventBus.emit('INPUT_ACTION', { action: 'SEVER' });
      return 0;
    }

    if (input.swordAttack && !wantsFire) {
      inputManager.consumeBuffer('swordAttack');
      audio.unlock();
      const swing = combat.triggerSwordAttack(
        hero,
        cameraRig,
        moveX,
        moveZ,
        level.targets,
        isTouchMode
      );
      hero.yaw = swing.yaw;
      hero.applyImpulse(swing.lungeX, swing.lungeZ);
      audio.playDodge();

      // Procedural sweeping slash arc ribbon (wider & warmer on Hit 3 finisher!)
      combatVfx.spawnSlashRibbon(
        hero.pos.x,
        hero.pos.y,
        hero.pos.z,
        swing.yaw,
        swing.comboStep
      );
      CoopService.sendSwordAttack(swing.comboStep, swing.yaw);

      const fwdX = Math.sin(swing.yaw);
      const fwdZ = Math.cos(swing.yaw);
      const hitX = hero.pos.x + fwdX * CONTROLLER_CONFIG.combat.swordHitReach;
      const hitZ = hero.pos.z + fwdZ * CONTROLLER_CONFIG.combat.swordHitReach;
      const reachBonus = swing.comboStep === 2 ? 0.55 : 0;
      const hitRad = CONTROLLER_CONFIG.combat.swordHitRadius + reachBonus;
      const hitRadSq = hitRad * hitRad;

      // Allow Energy Sword swings to bat interactive physics balls!
      level.toys?.tryHitBallWithSword(
        hitX,
        hero.pos.y + 0.9,
        hitZ,
        hitRad,
        fwdX,
        fwdZ,
        swing.comboStep === 2 ? 22.0 : 16.5,
        particles,
        audio
      );

      let maxHitStop = 0;
      for (const target of level.targets) {
        if (!target.calmed && distSqXZ(hitX, hitZ, target.x, target.z) < hitRadSq) {
          const killed = target.hitBySever();
          const stop = this.combatFeedback.onSwordHit(
            target,
            fwdX,
            fwdZ,
            swing.comboStep,
            killed,
            cameraRig,
            combatVfx
          );
          if (stop > maxHitStop) maxHitStop = stop;
          if (killed) {
            audio.playBotCalmed();
          }
          // Synergy reward: landing sword hits rapidly cools the blaster!
          if (this.gunHeat > 0) {
            this.gunHeat = Math.max(0, this.gunHeat - combatVisualConfig.heat.swordHitCoolBonus);
            if (this.gunHeat <= 0.25) {
              this.gunOverheated = false;
              this.overheatLockTimer = 0;
            }
            hero.setGunHeat(this.gunHeat);
          }
        }
      }
      EventBus.emit('INPUT_ACTION', { action: 'SEVER' });
      return maxHitStop;
    }

    return 0;
  }
}
