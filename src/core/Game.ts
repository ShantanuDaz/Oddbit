import { Engine } from './Engine';
import { EventBus } from './EventBus';
import { GameLoop } from './GameLoop';
import { CombatController } from '../controls/CombatController';
import { CONTROLLER_CONFIG } from '../controls/ControllerConfig';
import { InputController } from '../controls/InputController';
import { PlayerLocomotion } from '../controls/PlayerLocomotion';
import { COOP_CLOAK_ACCENTS, PALETTE, REGION_PALETTES } from './Palette';
import { distSqXZ } from './Physics';
import type { HeroConfig, LevelDefinition } from './types';
import { SoundSynth } from '../audio/SoundSynth';
import { AudioController } from '../audio/AudioController';
import { CombatFeedback } from '../combat/CombatFeedback';
import { CombatVFXPool } from '../combat/CombatVFXPool';
import { combatVisualConfig } from '../combat/combatVisualConfig';
import { ProjectilePool } from '../combat/ProjectilePool';
import { EntityManager } from '../entities/EntityManager';
import { Hero } from '../entities/Hero';
import { MaterialLibrary } from '../graphics/MaterialLibrary';
import { ParticleSystem } from '../graphics/ParticleSystem';
import { useGameStore } from '../state/useGameStore';
import { LevelLoader, type LevelHooks, type LoadedLevel } from '../world/LevelLoader';
import { PLANET_REGISTRY } from '../game/planets/planet-registry';

const LOCKED_LOCOMOTION = {
  moveX: 0,
  moveZ: 0,
  targetYaw: 0,
  turnSpeed: 0,
  snapYaw: false,
  speed: 0,
  accel: 26,
  decel: 26,
};

export class Game {
  public readonly engine: Engine;
  public readonly inputManager: InputController;
  public readonly audio = new SoundSynth();
  private readonly audioController = new AudioController(this.audio);

  private readonly loop: GameLoop;
  private readonly hero = new Hero();
  private readonly locomotion = new PlayerLocomotion();
  private readonly combat = new CombatController();
  private readonly entityManager = new EntityManager();
  private readonly projectiles: ProjectilePool;
  private readonly combatVfx: CombatVFXPool;
  private readonly combatFeedback = new CombatFeedback();
  private readonly particles = new ParticleSystem(0, 48);
  private gunHeat = 0;
  private gunOverheated = false;
  private overheatLockTimer = 0;
  private heatEmitTimer = 0;

  private loadedLevel: LoadedLevel | null = null;
  private currentDef: LevelDefinition | null = null;
  private currentHooks?: LevelHooks;
  private elapsed = 0;
  private hitStopTimer = 0;
  private lobbyMode = true;
  private paused = false;
  private awaitingDiveComplete = false;
  private inputLocked = false;
  private logRenderStatsOnce = false;
  private posEmitTimer = 0;
  private readonly remotePlayers = new Map<string, Hero>();
  private readonly handleAudioGesture = (): void => {
    this.audio.unlock();
    this.audio.startAmbientBed();
  };

  constructor(canvas: HTMLCanvasElement) {
    this.engine = new Engine(canvas);
    this.inputManager = new InputController(canvas);
    this.projectiles = new ProjectilePool(this.engine.scene, 50);
    this.combatVfx = new CombatVFXPool(this.engine.scene);
    this.engine.scene.add(this.particles.group);
    window.addEventListener('pointerdown', this.handleAudioGesture);
    window.addEventListener('keydown', this.handleAudioGesture);

    EventBus.on('PLAYER_INPUT_LOCKED', ({ locked }) => {
      this.inputLocked = locked;
      this.inputManager.setPointerLockEnabled(!locked && !this.paused && !this.lobbyMode);
    });
    EventBus.on('GAME_PAUSED', ({ paused }) => {
      this.paused = paused;
      this.inputManager.setPointerLockEnabled(!paused && !this.inputLocked && !this.lobbyMode);
    });
    EventBus.on('CAMERA_MODE_TOGGLE', () => {
      const stance = this.combat.toggleFirstPerson();
      this.hero.setFirstPersonHidden(stance === 'FIRST_PERSON');
    });
    EventBus.on('STORY_BANNER_SHOW', ({ active, step }) => {
      if (active) {
        this.audio.unlock();
        this.audio.playStoryChime(step ?? 0);
      }
    });
    EventBus.on('TUTORIAL_KEY_PRESSED', ({ stepIndex }) => {
      this.audio.unlock();
      this.audio.playOnboardingChime(stepIndex ?? 0);
    });
    EventBus.on('TRAVEL_TO_PLANET', ({ planetId }) => {
      this.travelToPlanet(planetId);
    });
    EventBus.on('WEAPON_SET', ({ weapon }) => {
      this.combat.setWeapon(weapon, this.hero);
    });

    this.loop = new GameLoop(
      (dt) => this.fixedUpdate(dt),
      () => {
        this.engine.render();
        if (this.logRenderStatsOnce) {
          this.logRenderStatsOnce = false;
          const { calls, triangles } = this.engine.renderer.info.render;
          console.info(`[Oddbit] Render stats — draw calls: ${calls}, triangles: ${triangles}`);
        }
      }
    );
  }

  public loadLevel(def: LevelDefinition, hooks?: LevelHooks): void {
    this.currentDef = def;
    this.currentHooks = hooks;
    this.paused = false;
    this.inputLocked = false;
    this.awaitingDiveComplete = false;
    this.logRenderStatsOnce = true;
    this.audioController.resetLevelState();
    this.engine.clearLevel();
    this.projectiles.clearAll();
    this.combatVfx.clearAll();
    this.gunHeat = 0;
    this.gunOverheated = false;
    this.overheatLockTimer = 0;
    this.hero.setGunHeat(0);
    const regionPalette = REGION_PALETTES[def.regionId] ?? REGION_PALETTES['01_europe'];
    MaterialLibrary.applyRegionPalette(regionPalette);
    this.engine.applyBiome(def.biome);

    this.loadedLevel =
      PLANET_REGISTRY[def.id]?.build?.(def, this.engine.levelGroup) ??
      LevelLoader.load(def, this.engine.levelGroup);
    // Register solid architectural meshes + optional terrain height fn for camera occlusion
    this.engine.setCameraOccluders(this.loadedLevel.platformMeshes, this.loadedLevel.terrainHeightFn);
    this.combat.reset();

    const profile = useGameStore.getState().profile;
    this.hero.applyProfile(profile);
    this.audio.setMuted(profile.audioMuted);
    this.audio.setVolume(profile.audioVolume ?? 0.7);

    this.engine.levelGroup.add(this.hero.group);
    this.engine.levelGroup.add(this.hero.shadow);
    this.hero.spawnAt(def.spawn);

    const stats = {
      levelId: def.id,
      levelName: def.name,
      levelSubtitle: def.subtitle,
      shardsTotal: def.collectibles.length,
      botsTotal: def.enemies.length,
      animalsTotal: def.wildlife.length,
    };
    useGameStore.getState().setLevelStats(stats);
    EventBus.emit('LEVEL_STATS', stats);

    if (this.lobbyMode) {
      this.engine.snapLobbyCamera(def.spawn.x, def.spawn.y, def.spawn.z);
    } else {
      this.engine.cameraRig.snapTo(def.spawn.x, def.spawn.y, def.spawn.z, this.combat.stance);
      this.engine.syncAtmosphere(def.spawn.x, def.spawn.y, def.spawn.z, 1);
      this.currentHooks?.onEnter?.(this.loadedLevel);
    }
  }

  public setLobbyMode(active: boolean): void {
    this.lobbyMode = active;
    this.inputManager.setPointerLockEnabled(!active && !this.paused && !this.inputLocked);
  }

  public beginJourney(): void {
    this.audio.unlock();
    this.audio.startAmbientBed();
    this.lobbyMode = false;
    this.awaitingDiveComplete = true;
    this.hero.setFirstPersonHidden(this.combat.stance === 'FIRST_PERSON');
    this.inputManager.setPointerLockEnabled(!this.paused && !this.inputLocked);
    if (!this.paused && !this.inputLocked) {
      this.inputManager.requestPointerLock();
    }
    if (this.currentDef) {
      this.engine.cameraRig.snapTo(
        this.hero.pos.x,
        this.hero.pos.y,
        this.hero.pos.z,
        this.combat.stance
      );
      const stats = {
        levelId: this.currentDef.id,
        levelName: this.currentDef.name,
        levelSubtitle: this.currentDef.subtitle,
        shardsTotal: this.currentDef.collectibles.length,
        botsTotal: this.currentDef.enemies.length,
        animalsTotal: this.currentDef.wildlife.length,
      };
      useGameStore.getState().setLevelStats(stats);
      EventBus.emit('LEVEL_STATS', stats);
    }
  }

  public refreshHeroProfile(): void {
    const profile = useGameStore.getState().profile;
    this.hero.applyProfile(profile, 0);
    this.audio.setMuted(profile.audioMuted);
    this.audio.setVolume(profile.audioVolume ?? 0.7);
  }

  public spawnLobbyGuest(peerId: string, config?: Partial<HeroConfig>): void {
    if (!this.currentDef || this.remotePlayers.has(peerId)) return;
    const slot = this.remotePlayers.size + 1;
    const guest = new Hero({
      id: peerId,
      name: config?.name || `Traveler ${slot + 1}`,
      resonanceColor: config?.resonanceColor || '#2EE6D6',
      cloakColor: config?.cloakColor || COOP_CLOAK_ACCENTS[slot % COOP_CLOAK_ACCENTS.length],
      playerIndex: slot,
      outfitType: config?.outfitType || 'Poncho',
      headStyle: config?.headStyle || 'Hood',
      weaponConduit: config?.weaponConduit || 'Staff',
    });
    const angle = (slot / 5) * Math.PI * 1.2 + 0.6;
    guest.spawnAt({
      x: this.currentDef.spawn.x + Math.cos(angle) * 1.8,
      y: this.currentDef.spawn.y,
      z: this.currentDef.spawn.z + Math.sin(angle) * 1.4,
    });
    this.engine.levelGroup.add(guest.group);
    this.engine.levelGroup.add(guest.shadow);
    this.remotePlayers.set(peerId, guest);
    EventBus.emit('PARTY_SIZE_CHANGED', { partySize: 1 + this.remotePlayers.size });
  }

  public removeLobbyGuest(peerId: string): void {
    const guest = this.remotePlayers.get(peerId);
    if (!guest) return;
    this.engine.levelGroup.remove(guest.group);
    this.engine.levelGroup.remove(guest.shadow);
    this.remotePlayers.delete(peerId);
    EventBus.emit('PARTY_SIZE_CHANGED', { partySize: 1 + this.remotePlayers.size });
  }

  public start(): void {
    this.loop.start();
  }

  public restartLevel(): void {
    if (this.currentDef) {
      this.loadLevel(this.currentDef, this.currentHooks);
    }
  }

  public getCurrentLevelDef(): LevelDefinition | null {
    return this.currentDef;
  }

  public travelToPlanet(planetId: string): void {
    this.lobbyMode = false;
    this.paused = false;
    this.inputLocked = false;
    const entry = PLANET_REGISTRY[planetId] ?? PLANET_REGISTRY['00_home_planet'];
    this.loadLevel(entry.config, entry.hooks);
  }

  public continueToNextLevel(): void {
    this.travelToPlanet('00_home_planet');
  }

  public resize(width: number, height: number): void {
    this.engine.resize(width, height);
  }

  private fixedUpdate(dt: number): void {
    if (!this.loadedLevel) return;
    if (this.paused && !this.lobbyMode) return;
    if (this.hitStopTimer > 0) {
      this.hitStopTimer -= dt;
      this.particles.update(dt, this.engine.camera.position);
      this.combatVfx.update(dt);
      return;
    }
    this.elapsed += dt;
    const store = useGameStore.getState();

    // Passive blaster cooling + overheat lockout decay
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
      this.hero.setGunHeat(this.gunHeat);
    }
    this.heatEmitTimer += dt;
    if (this.heatEmitTimer >= 0.05) {
      this.heatEmitTimer = 0;
      EventBus.emit('GUN_HEAT_UPDATE', { heat: this.gunHeat, overheated: this.gunOverheated });
    }

    this.loadedLevel.windUniform.value = this.elapsed;
    MaterialLibrary.setWaterTime(this.elapsed);
    this.loadedLevel.heroPosUniform.value.set(this.hero.pos.x, this.hero.pos.y, this.hero.pos.z);
    this.particles.update(dt, this.engine.camera.position);
    this.combatVfx.update(dt);

    for (let i = 0; i < this.loadedLevel.platforms.length; i++) {
      const p = this.loadedLevel.platforms[i];
      if (p.floating && p.bobAmplitude) {
        p.currentY =
          p.baseY + Math.sin(this.elapsed * (p.bobSpeed ?? 1.2) + p.phase) * p.bobAmplitude;
        this.loadedLevel.platformMeshes[i].position.y = p.currentY;
      }
    }

    for (let i = 0; i < this.loadedLevel.crystals.length; i++) {
      this.loadedLevel.crystals[i].rotation.y += 1.4 * dt;
    }

    if (this.lobbyMode) {
      this.entityManager.updateBirds(
        dt,
        this.hero,
        this.loadedLevel.birds,
        this.loadedLevel.platforms
      );
      this.audioController.update(
        dt,
        this.elapsed,
        this.hero,
        this.loadedLevel,
        this.currentDef?.bridges ?? []
      );
      this.engine.updateLobbyCamera(this.elapsed, this.hero.pos.x, this.hero.pos.y, this.hero.pos.z);
      return;
    }

    const input = this.inputManager.poll(dt);
    const isTouchMode = input.activeInputMode === 'touch';

    if (!this.inputLocked) {
      if (input.toggleFirstPerson) {
        this.inputManager.consumeBuffer('toggleFirstPerson');
        const stance = this.combat.toggleFirstPerson();
        this.hero.setFirstPersonHidden(stance === 'FIRST_PERSON');
        EventBus.emit('CAPTION_SHOW', {
          text:
            stance === 'FIRST_PERSON'
              ? '1st-Person View (V to switch)'
              : '3rd-Person View (V to switch)',
          durationMs: 1800,
        });
      }
      if (input.actions.weaponToggle.buffered) {
        this.inputManager.consumeBuffer('weaponToggle');
        this.combat.toggleWeapon(this.hero);
      }
      if (input.lookDeltaX !== 0 || input.lookDeltaY !== 0) {
        // Subtle touch aim-assist friction when crosshair passes over a living enemy
        let friction = 1.0;
        if (
          isTouchMode &&
          this.combat.isReticleOverEnemy(this.engine.cameraRig, this.loadedLevel.enemies)
        ) {
          friction = CONTROLLER_CONFIG.touchAimAssist.reticleFrictionScale;
        }
        this.engine.cameraRig.addLookDelta(
          input.lookDeltaX * friction,
          input.lookDeltaY * friction
        );
      }
      if (input.zoomDelta !== 0) {
        this.engine.cameraRig.addZoomDelta(input.zoomDelta, this.combat.stance);
      }
    }

    const stance = this.inputLocked
      ? this.combat.stance
      : this.combat.updateStance(dt, input, this.hero);

    const interactPressed = !this.inputLocked && input.actions.interact.buffered;
    if (interactPressed) {
      this.inputManager.consumeBuffer('interact');
    }

    if (store.activeTablet) {
      if (interactPressed || input.actions.jump.buffered) {
        this.inputManager.consumeBuffer('jump');
        EventBus.emit('TABLET_CLOSE');
      }
    } else if (this.inputLocked) {
      this.hero.update(
        dt,
        LOCKED_LOCOMOTION,
        false,
        false,
        () => {},
        () => {},
        this.loadedLevel.platforms,
        () => {},
        () => {},
        this.loadedLevel.walkableZones,
        this.loadedLevel.terrainHeightFn,
        this.loadedLevel.colliders,
        this.loadedLevel.waterY,
        this.loadedLevel.maxWadeDepth
      );
    } else {
      const pressedMoves = this.inputManager.getPressedMoveKeys();
      for (let i = 0; i < pressedMoves.length; i++) {
        EventBus.emit('INPUT_ACTION', { action: pressedMoves[i] });
      }

      const loco = this.locomotion.compute(
        input.moveX,
        input.moveY,
        this.hero.grounded,
        this.hero.yaw,
        stance,
        this.engine.cameraRig
      );

      this.hero.update(
        dt,
        loco,
        input.actions.jump.buffered,
        input.actions.dash.buffered,
        () => this.inputManager.consumeBuffer('jump'),
        () => this.inputManager.consumeBuffer('dash'),
        this.loadedLevel.platforms,
        () => {
          this.audio.unlock();
          this.audio.playJump();
          EventBus.emit('INPUT_ACTION', { action: 'JUMP' });
        },
        () => {
          this.audio.unlock();
          this.audio.playDodge();
          EventBus.emit('INPUT_ACTION', { action: 'DASH' });
        },
        this.loadedLevel.walkableZones,
        this.loadedLevel.terrainHeightFn,
        this.loadedLevel.colliders,
        this.loadedLevel.waterY,
        this.loadedLevel.maxWadeDepth
      );

      // Update camera BEFORE gun convergence raycast so exact center-screen ray matches rendered frame
      this.engine.cameraRig.update(this.hero.pos.x, this.hero.pos.y, this.hero.pos.z, stance, dt);
      this.engine.camera.updateMatrixWorld(true);

      // Hybrid Sword / Gun combat driven solely by unified InputState
      if (this.combat.canAttack()) {
        const wantsGunHipFire =
          input.swordAttack &&
          this.combat.activeWeapon === 'gun' &&
          !input.explicitSword;
        const wantsFire = input.fireHeld || wantsGunHipFire;

        if (wantsFire && !this.gunOverheated && this.overheatLockTimer <= 0) {
          this.inputManager.consumeBuffer('swordAttack');
          this.audio.unlock();
          this.audio.playSeverCast();

          const shot = this.combat.triggerGunShot(
            this.hero,
            this.engine.cameraRig,
            this.loadedLevel.enemies,
            this.loadedLevel.platformMeshes
          );

          // Build heat; blend beam halo accent toward warm plasma orange as heat climbs
          this.gunHeat = Math.min(1, this.gunHeat + combatVisualConfig.heat.perShot);
          if (this.gunHeat >= 0.99) {
            this.gunOverheated = true;
            this.overheatLockTimer = combatVisualConfig.heat.overheatLockoutSeconds;
          }
          this.hero.setGunHeat(this.gunHeat);
          EventBus.emit('GUN_HEAT_UPDATE', { heat: this.gunHeat, overheated: this.gunOverheated });

          const beamColor =
            this.gunHeat > 0.65
              ? combatVisualConfig.laser.hotHaloColor
              : combatVisualConfig.laser.haloColor;

          const targetBot = shot.hitBot;
          this.combatVfx.spawnBolt(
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
                  this.engine.cameraRig,
                  this.combatVfx,
                  colorHex
                );
                if (killed) {
                  this.audio.playBotCalmed();
                  EventBus.emit('ENTITY_SEVERED', { id: targetBot.id, kind: 'bot' });
                }
              } else if (didHitSurface) {
                this.combatFeedback.onGunSurfaceMiss(
                  impactPos,
                  impactNormal,
                  this.combatVfx,
                  colorHex
                );
              }
            }
          );
          this.combatVfx.spawnMuzzleFlash(shot.muzzlePos, shot.direction, beamColor);
          this.combatFeedback.onLaserShot(this.engine.cameraRig);
          EventBus.emit('INPUT_ACTION', { action: 'SEVER' });
        } else if (input.swordAttack && !wantsFire) {
          this.inputManager.consumeBuffer('swordAttack');
          this.audio.unlock();
          const swing = this.combat.triggerSwordAttack(
            this.hero,
            this.engine.cameraRig,
            loco.moveX,
            loco.moveZ,
            this.loadedLevel.enemies,
            isTouchMode
          );
          this.hero.yaw = swing.yaw;
          this.hero.applyImpulse(swing.lungeX, swing.lungeZ);
          this.audio.playDodge();

          // Procedural sweeping slash arc ribbon (wider & warmer on Hit 3 finisher!)
          this.combatVfx.spawnSlashRibbon(
            this.hero.pos.x,
            this.hero.pos.y,
            this.hero.pos.z,
            swing.yaw,
            swing.comboStep
          );

          const fwdX = Math.sin(swing.yaw);
          const fwdZ = Math.cos(swing.yaw);
          const hitX = this.hero.pos.x + fwdX * CONTROLLER_CONFIG.combat.swordHitReach;
          const hitZ = this.hero.pos.z + fwdZ * CONTROLLER_CONFIG.combat.swordHitReach;
          const reachBonus = swing.comboStep === 2 ? 0.55 : 0;
          const hitRad = CONTROLLER_CONFIG.combat.swordHitRadius + reachBonus;
          const hitRadSq = hitRad * hitRad;

          let maxHitStop = 0;
          for (const bot of this.loadedLevel.enemies) {
            if (!bot.calmed && distSqXZ(hitX, hitZ, bot.x, bot.z) < hitRadSq) {
              const killed = bot.hitBySever();
              const stop = this.combatFeedback.onSwordHit(
                bot,
                fwdX,
                fwdZ,
                swing.comboStep,
                killed,
                this.engine.cameraRig,
                this.combatVfx
              );
              if (stop > maxHitStop) maxHitStop = stop;
              if (killed) {
                this.audio.playBotCalmed();
                EventBus.emit('ENTITY_SEVERED', { id: bot.id, kind: 'bot' });
              }
              // Synergy reward: landing sword hits rapidly cools the blaster!
              if (this.gunHeat > 0) {
                this.gunHeat = Math.max(0, this.gunHeat - combatVisualConfig.heat.swordHitCoolBonus);
                if (this.gunHeat <= 0.25) {
                  this.gunOverheated = false;
                  this.overheatLockTimer = 0;
                }
                this.hero.setGunHeat(this.gunHeat);
              }
            }
          }
          if (maxHitStop > 0) {
            this.hitStopTimer = maxHitStop;
          }
          EventBus.emit('INPUT_ACTION', { action: 'SEVER' });
        }
      }

      if (this.hero.justLanded) {
        this.hero.justLanded = false;
        this.particles.spawnDustPuff(this.hero.pos.x, this.hero.pos.y, this.hero.pos.z, 5);
        this.audio.playFootstep('grass');
      } else if (this.hero.justStepped) {
        this.hero.justStepped = false;
        this.particles.spawnDustPuff(this.hero.pos.x, this.hero.pos.y, this.hero.pos.z, 2);
        const onPath = Math.abs(this.hero.pos.x) <= 1.05;
        const onBridge =
          this.currentDef?.bridges?.some(
            (b) =>
              this.hero.pos.z <= Math.max(b.from.z, b.to.z) + 0.3 &&
              this.hero.pos.z >= Math.min(b.from.z, b.to.z) - 0.3 &&
              Math.abs(this.hero.pos.x - (b.from.x + b.to.x) * 0.5) <= (b.width ?? 1.25) * 0.6
          ) ?? false;
        this.audio.playFootstep(onBridge ? 'wood' : onPath ? 'stone' : 'grass');
      }
    }

    this.currentHooks?.onUpdate?.(dt, this.elapsed, this.loadedLevel);
    this.audioController.update(
      dt,
      this.elapsed,
      this.hero,
      this.loadedLevel,
      this.currentDef?.bridges ?? []
    );

    this.projectiles.update(dt);
    this.resolveProjectileHits(store.hp);

    this.entityManager.updateBotsAndWildlife(
      dt,
      this.hero,
      this.loadedLevel.enemies,
      this.loadedLevel.wildlife,
      (x, y, z, dx, dz) => {
        this.projectiles.spawn(x, y, z, dx, dz, 7.5, true);
      },
      this.loadedLevel.platforms,
      this.loadedLevel.walkableZones,
      this.loadedLevel.terrainHeightFn
    );
    this.entityManager.updateBirds(
      dt,
      this.hero,
      this.loadedLevel.birds,
      this.loadedLevel.platforms
    );

    this.updateInteractables(interactPressed, store.activeTablet !== null, dt);
    this.updateExitPortal(store.shardsCollected, store.shardsTotal, dt);

    this.posEmitTimer += dt;
    if (this.posEmitTimer >= 0.12) {
      this.posEmitTimer = 0;
      EventBus.emit('PLAYER_POS_UPDATE', {
        x: this.hero.pos.x,
        z: this.hero.pos.z,
        yaw: this.hero.yaw,
      });
    }

    // Ensure camera is updated even when inputLocked or tablet is open
    if (this.inputLocked || store.activeTablet) {
      this.engine.cameraRig.update(this.hero.pos.x, this.hero.pos.y, this.hero.pos.z, stance, dt);
    }
    this.engine.syncAtmosphere(this.hero.pos.x, this.hero.pos.y, this.hero.pos.z, dt);
    if (this.awaitingDiveComplete && this.engine.cameraRig.isDiveComplete()) {
      this.awaitingDiveComplete = false;
      EventBus.emit('GAMEPLAY_STARTED');
      this.currentHooks?.onEnter?.(this.loadedLevel);
    }
  }

  private resolveProjectileHits(_hp: number): void {
    if (!this.loadedLevel) return;
    const active = this.projectiles.getActive();
    for (let i = 0; i < active.length; i++) {
      const proj = active[i];
      if (!proj.active) continue;

      if (proj.isEnemy) {
        if (
          Math.abs(proj.y - (this.hero.pos.y + 0.8)) < 1.1 &&
          distSqXZ(proj.x, proj.z, this.hero.pos.x, this.hero.pos.z) < 0.45
        ) {
          proj.active = false;
          proj.mesh.visible = false;
          const kbX = this.hero.pos.x - proj.x;
          const kbZ = this.hero.pos.z - proj.z;
          if (this.hero.takeDamage(1, kbX, kbZ)) {
            this.audio.playHit();
            EventBus.emit('HERO_DAMAGED', { hp: this.hero.hp, maxHp: this.hero.maxHp });
          }
        }
        continue;
      }

      let consumed = false;
      for (const bot of this.loadedLevel.enemies) {
        if (
          !bot.calmed &&
          Math.abs(proj.y - (bot.y + 0.85)) < 1.3 &&
          distSqXZ(proj.x, proj.z, bot.x, bot.z) < 0.75
        ) {
          consumed = true;
          if (bot.hitBySever()) {
            this.audio.playBotCalmed();
            EventBus.emit('ENTITY_SEVERED', { id: bot.id, kind: 'bot' });
          }
          break;
        }
      }

      if (consumed) {
        this.particles.spawnSeverSparks(proj.x, proj.y, proj.z, 10);
        this.particles.spawnShockwave(proj.x, proj.y - 0.6, proj.z, PALETTE.RESONANCE_CYAN);
        this.hitStopTimer = 0.04; // Crisp 40ms hit-stop on hit
        proj.active = false;
        proj.mesh.visible = false;
      }
    }
  }

  private updateInteractables(
    interactPressed: boolean,
    hasActiveTablet: boolean,
    dt: number
  ): void {
    if (!this.loadedLevel) return;
    const store = useGameStore.getState();

    for (const item of this.loadedLevel.collectibles) {
      if (item.collected) continue;
      item.mesh.rotation.y += 2.2 * dt;
      item.mesh.position.y = item.baseY + Math.sin(this.elapsed * 3 + item.x) * 0.14;
      if (
        Math.abs(this.hero.pos.y + 0.6 - item.baseY) < 1.4 &&
        distSqXZ(this.hero.pos.x, this.hero.pos.z, item.x, item.z) < 0.9
      ) {
        item.collected = true;
        item.mesh.visible = false;
        this.audio.unlock();
        this.audio.playShardPickup();
        EventBus.emit('SHARD_COLLECTED', {
          id: item.id,
          collected: store.shardsCollected + 1,
          total: store.shardsTotal,
        });
      }
    }

    let nearbyLabel: string | null = null;
    for (const tab of this.loadedLevel.tablets) {
      const near =
        Math.abs(this.hero.pos.y - tab.y) < 1.5 &&
        distSqXZ(this.hero.pos.x, this.hero.pos.z, tab.x, tab.z) < 3.0 * 3.0;
      tab.promptBadge.visible = near && !hasActiveTablet;
      if (near) {
        tab.promptBadge.rotation.y += 2.6 * dt;
        tab.promptBadge.position.y = 2.05 + Math.sin(this.elapsed * 4) * 0.08;
        nearbyLabel = 'Read Archive (E)';
        if (interactPressed && !hasActiveTablet) {
          this.audio.unlock();
          this.audio.playShardPickup();
          EventBus.emit('TABLET_OPEN', { id: tab.id, title: tab.title, lines: tab.lines });
          this.inputManager.exitPointerLock();
        }
        break;
      }
    }

    for (let i = 0; i < this.loadedLevel.npcs.length; i++) {
      const npc = this.loadedLevel.npcs[i];
      const near = npc.update(dt, this.elapsed, this.hero.pos.x, this.hero.pos.z);
      if (near && !this.inputLocked && !hasActiveTablet) {
        nearbyLabel = `Talk to ${npc.def.name} (E)`;
        if (interactPressed) {
          this.audio.unlock();
          this.audio.playShardPickup();
          this.inputManager.exitPointerLock();
          EventBus.emit('NPC_DIALOGUE_OPEN', {
            id: npc.def.id,
            name: npc.def.name,
            role: npc.def.role,
            lines: npc.def.lines,
            actions: npc.def.actions,
          });
        }
      }
    }

    if (store.nearbyInteractLabel !== nearbyLabel) {
      EventBus.emit('INTERACT_PROMPT', { label: nearbyLabel });
    }
  }

  private updateExitPortal(shardsCollected: number, shardsTotal: number, dt: number): void {
    if (!this.loadedLevel) return;
    const portal = this.loadedLevel.exitPortal;
    const plates = this.loadedLevel.symmetryPlates;
    const anyPlateActive =
      plates.length > 0 &&
      plates.some((p) => {
        if (distSqXZ(this.hero.pos.x, this.hero.pos.z, p.x, p.z) < 1.25 * 1.25) {
          p.active = true;
        }
        return p.active;
      });
    const shouldUnlock =
      (shardsTotal > 0 && shardsCollected >= shardsTotal) ||
      (shardsTotal === 0 && anyPlateActive);

    if (!portal.unlocked && shouldUnlock) {
      portal.unlocked = true;
      portal.ringMat.color.setHex(PALETTE.HERO1_CORE);
      portal.ringMat.emissiveIntensity = 1.8;
      portal.coreMesh.visible = true;
      this.audio.playBotCalmed();
      if (this.currentDef) {
        EventBus.emit('KEY_UNLOCKED', { levelId: this.currentDef.id });
      }
    }
    if (portal.unlocked) {
      portal.coreMesh.rotation.y += 2.0 * dt;
      if (
        Math.abs(this.hero.pos.y - portal.y) < 1.4 &&
        distSqXZ(this.hero.pos.x, this.hero.pos.z, portal.x, portal.z) < 1.35 * 1.35
      ) {
        if (this.currentDef) {
          const completedId = this.currentDef.id;
          this.paused = true;
          this.currentHooks?.onComplete?.(this.loadedLevel);
          EventBus.emit('LEVEL_COMPLETE', {
            levelId: completedId,
            levelName: this.currentDef.name,
          });
          this.inputManager.setPointerLockEnabled(false);
        }
      }
    }
  }

  public dispose(): void {
    window.removeEventListener('pointerdown', this.handleAudioGesture);
    window.removeEventListener('keydown', this.handleAudioGesture);
    this.audio.stopAmbientBed();
    this.loop.stop();
    this.inputManager.dispose();
    this.engine.dispose();
  }
}
