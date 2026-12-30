import { Engine } from './Engine';
import { EventBus } from './EventBus';
import { GameLoop } from './GameLoop';
import { CombatController } from '../controls/CombatController';
import { CONTROLLER_CONFIG } from '../controls/ControllerConfig';
import { InputController } from '../controls/InputController';
import { PlayerLocomotion } from '../controls/PlayerLocomotion';
import { COOP_CLOAK_ACCENTS, REGION_PALETTES } from './Palette';
import type { HeroConfig, LevelDefinition } from './types';
import { SoundSynth } from '../audio/SoundSynth';
import { AudioController } from '../audio/AudioController';
import { CombatVFXPool } from '../combat/CombatVFXPool';
import { EntityManager } from '../entities/EntityManager';
import { Hero } from '../entities/Hero';
import { RemoteHeroManager } from '../entities/hero/RemoteHeroManager';
import { CoopService } from '../network/CoopService';
import * as THREE from 'three';
import { AssetDisposal } from './AssetDisposal';
import { MaterialLibrary } from '../graphics/MaterialLibrary';
import { ParticleSystem } from '../graphics/ParticleSystem';
import { useGameStore } from '../state/useGameStore';
import type { LevelHooks, LoadedLevel } from '../game/world/LoreTablet';
import { InteriorLoader, type BuiltInteriorRoom } from '../game/world/InteriorLoader';
import { PLANET_REGISTRY } from '../game/planets/planet-registry';
import { CombatRunner } from './CombatRunner';
import { attachDevBridge, detachDevBridge } from './DevBridge';
import { InteractablesSystem } from './InteractablesSystem';
import { createColliderDebugGroup } from './Physics';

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
  private readonly combatRunner = new CombatRunner();
  private readonly interactables = new InteractablesSystem();
  private readonly entityManager = new EntityManager();
  private readonly combatVfx: CombatVFXPool;
  private readonly particles = new ParticleSystem(0, 48);
  private readonly eventUnsubs: Array<() => void> = [];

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
  private boostTrailTimer = 0;
  private jetpackVfxTimer = 0;
  private lastJetpackFuel = -1;
  private lastJetpackActive = false;
  private lastHeroAirborne = false;
  private readonly nozzleLeftPos = new THREE.Vector3();
  private readonly nozzleRightPos = new THREE.Vector3();
  private lastTodLabel = '';
  private colliderDebugGroup: THREE.Group | null = null;
  private colliderDebugEnabled = false;
  private readonly interiorLoader = new InteriorLoader();
  private interiorGroup: THREE.Group | null = null;
  private activeInterior: BuiltInteriorRoom | null = null;
  private outdoorReturnPos = new THREE.Vector3();
  private outdoorReturnYaw = 0;
  private interiorTransitioning = false;
  private skyRailActive = false;
  private readonly remotePlayers = new Map<string, Hero>();
  private readonly remoteHeroes = new RemoteHeroManager();
  private emoteSeq = 0;
  private localEmoteTimer = 0;
  private localEmoteKind: 'wave' | 'cheer' | 'spin' | null = null;
  private readonly localSnapScratch = {
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vz: 0,
    yaw: 0,
    speed: 0,
    hp: 5,
    grounded: true,
    isJetpacking: false,
    weapon: 'gun' as 'gun' | 'sword',
    isSprinting: false,
    interiorId: null as string | null,
    isDeadOrStunned: false,
    skyRailLane: 1,
    isSliding: false,
  };
  private readonly handleAudioGesture = (): void => {
    this.audio.unlock();
    this.audio.startAmbientBed();
  };
  private readonly handleDebugKey = (e: KeyboardEvent): void => {
    if (e.code === 'F9' && !e.repeat) {
      e.preventDefault();
      this.colliderDebugEnabled = !this.colliderDebugEnabled;
      this.syncColliderDebug();
    } else if (e.code === 'F1' && !e.repeat && !this.lobbyMode) {
      e.preventDefault();
      EventBus.emit('EMOTE_TRIGGER', { emote: 'wave' });
    } else if (e.code === 'F2' && !e.repeat && !this.lobbyMode) {
      e.preventDefault();
      EventBus.emit('EMOTE_TRIGGER', { emote: 'cheer' });
    } else if (e.code === 'F3' && !e.repeat && !this.lobbyMode) {
      e.preventDefault();
      EventBus.emit('EMOTE_TRIGGER', { emote: 'spin' });
    }
  };

  constructor(canvas: HTMLCanvasElement) {
    this.engine = new Engine(canvas);
    this.inputManager = new InputController(canvas);
    this.combatVfx = new CombatVFXPool(this.engine.scene);
    this.engine.scene.add(this.particles.group);
    this.engine.scene.add(this.remoteHeroes.group);
    CoopService.setGameBridge({
      onPeerJoined: (peer, x, y, z, isDropIn) => {
        this.remoteHeroes.addOrUpdatePeer(peer, x, y, z, isDropIn);
      },
      onPeerLeft: (playerId) => {
        this.remoteHeroes.removePeer(playerId);
      },
      onStateRecord: (record) => {
        this.remoteHeroes.applyStateRecord(record);
      },
      onCombatEvent: (event) => {
        this.remoteHeroes.applyCombatEvent(
          event,
          this.combatVfx,
          this.audio,
          this.hero.pos,
          this.loadedLevel?.platformMeshes ?? [],
          this.interiorLoader.getActiveInteriorId(),
        );
      },
      onHostBeacon: (beacon) => {
        if (Math.abs(this.engine.timeOfDay - beacon.timeOfDay) > 0.25) {
          this.engine.timeOfDay = beacon.timeOfDay;
        }
      },
      onAppearanceUpdate: (playerId, displayName, appearance) => {
        this.remoteHeroes.rebuildAppearance(playerId, displayName, appearance);
      },
      getLocalLocation: () => ({
        interiorId: this.interiorLoader.getActiveInteriorId(),
        x: this.hero.pos.x,
        y: this.hero.pos.y,
        z: this.hero.pos.z,
      }),
      getHostBeaconState: () => ({
        planetId: this.currentDef?.id ?? '00_home_planet',
        timeOfDay: this.engine.timeOfDay,
        phase: this.lobbyMode ? 'lobby' : 'play',
      }),
    });
    for (const peer of CoopService.getPeers().values()) {
      this.remoteHeroes.addOrUpdatePeer(peer, this.hero.pos.x, this.hero.pos.y, this.hero.pos.z, false);
    }
    window.addEventListener('pointerdown', this.handleAudioGesture);
    window.addEventListener('keydown', this.handleAudioGesture);
    window.addEventListener('keydown', this.handleDebugKey);

    this.eventUnsubs.push(
      EventBus.on('PLAYER_INPUT_LOCKED', ({ locked }) => {
        this.inputLocked = locked;
        if (locked) this.audio.setJetpackThrust(false);
        this.inputManager.setPointerLockEnabled(!locked && !this.paused && !this.lobbyMode);
      }),
      EventBus.on('GAME_PAUSED', ({ paused }) => {
        this.paused = paused;
        if (paused) this.audio.setJetpackThrust(false);
        this.inputManager.setPointerLockEnabled(!paused && !this.inputLocked && !this.lobbyMode);
      }),
      EventBus.on('CAMERA_MODE_TOGGLE', () => {
        const stance = this.combat.toggleFirstPerson();
        this.hero.setFirstPersonHidden(stance === 'FIRST_PERSON');
      }),
      EventBus.on('TRAVEL_TO_PLANET', ({ planetId }) => {
        this.travelToPlanet(planetId);
      }),
      EventBus.on('WEAPON_SET', ({ weapon }) => {
        this.combat.setWeapon(weapon, this.hero);
      }),
      EventBus.on('TIME_OF_DAY_CYCLE', () => {
        const { hour, label } = this.engine.cycleTimeOfDay();
        this.lastTodLabel = label;
        EventBus.emit('TIME_OF_DAY_UPDATE', { hour, label });
        EventBus.emit('TOAST_SHOW', { text: `Sky: ${label}`, durationMs: 1400 });
      }),
      EventBus.on('ENTER_INTERIOR', ({ interiorId }) => {
        this.enterInterior(interiorId);
      }),
      EventBus.on('EXIT_INTERIOR', () => {
        this.exitInterior();
      }),
      EventBus.on('SUNBIT_COLLECTED', ({ combo }) => {
        this.audio.playSunbitChime(combo);
      }),
      EventBus.on('SKYRAIL_OPEN', () => {
        if (document.pointerLockElement) {
          document.exitPointerLock?.();
        }
        this.skyRailActive = true;
        this.inputLocked = true;
        this.engine.levelGroup.visible = false;
        this.engine.renderer.domElement.style.visibility = 'hidden';
      }),
      EventBus.on('SKYRAIL_CLOSE', () => {
        this.skyRailActive = false;
        this.inputLocked = false;
        this.engine.levelGroup.visible = true;
        this.engine.renderer.domElement.style.visibility = 'visible';
      }),
      EventBus.on('EMOTE_TRIGGER', ({ emote }) => {
        this.emoteSeq += 1;
        this.localEmoteKind = emote;
        this.localEmoteTimer = 1.0;
        this.audio.playShardPickup();
        this.particles.spawnSeverSparks(this.hero.pos.x, this.hero.pos.y + 1.1, this.hero.pos.z, 6);
        CoopService.triggerLocalEmote(emote);
      })
    );

    this.loop = new GameLoop(
      (dt) => this.fixedUpdate(dt),
      () => {
        if (this.skyRailActive) return;
        this.engine.render();
        if (this.logRenderStatsOnce) {
          this.logRenderStatsOnce = false;
          const { calls, triangles } = this.engine.renderer.info.render;
          console.info(`[Oddbit] Render stats — draw calls: ${calls}, triangles: ${triangles}`);
        }
      }
    );

    if (import.meta.env.DEV) {
      attachDevBridge({
        engine: this.engine,
        hero: this.hero,
        combat: this.combat,
        remoteHeroes: this.remoteHeroes,
        getLoadedLevel: () => this.loadedLevel,
        getCurrentDef: () => this.currentDef,
        travelToPlanet: (planetId) => this.travelToPlanet(planetId),
        beginJourney: () => this.beginJourney(),
      });
    }
  }

  public loadLevel(def: LevelDefinition, hooks?: LevelHooks): void {
    this.currentDef = def;
    this.currentHooks = hooks;
    this.paused = false;
    this.inputLocked = false;
    this.awaitingDiveComplete = false;
    this.logRenderStatsOnce = true;
    this.audioController.resetLevelState();
    this.colliderDebugGroup = null;
    this.engine.clearLevel();
    this.combatVfx.clearAll();
    this.combatRunner.reset(this.hero);
    const regionPalette = REGION_PALETTES[def.regionId] ?? REGION_PALETTES['01_europe'];
    MaterialLibrary.applyRegionPalette(regionPalette);
    this.engine.applyBiome(def.biome);

    const builder = PLANET_REGISTRY[def.id]?.build;
    if (!builder) {
      throw new Error(`No planet builder registered in PLANET_REGISTRY for "${def.id}"`);
    }
    this.loadedLevel = builder(def, this.engine.levelGroup);
    if (this.interiorGroup) {
      this.engine.scene.remove(this.interiorGroup);
      AssetDisposal.disposeGroup(this.interiorGroup);
      this.interiorGroup = null;
      this.activeInterior = null;
      this.engine.levelGroup.visible = true;
      this.engine.setIndoorAmbiance(false);
    }
    if (this.loadedLevel.interiors) {
      for (const interior of this.loadedLevel.interiors) {
        this.interiorLoader.registerInterior(interior);
      }
    }
    // Register solid architectural meshes + optional terrain height fn for camera occlusion
    this.engine.setCameraOccluders(this.loadedLevel.platformMeshes, this.loadedLevel.terrainHeightFn);
    this.combat.reset();

    const { profile, heroAppearance } = useGameStore.getState();
    this.engine.setQuality(profile.highQuality);
    this.hero.applyProfile({ ...profile, heroAppearance }, 0);
    this.audio.setMuted(profile.audioMuted);
    this.audio.setVolume(profile.audioVolume ?? 0.7);

    this.engine.levelGroup.add(this.hero.group);
    this.engine.levelGroup.add(this.hero.shadow);
    const spawnGroundY = this.loadedLevel.terrainHeightFn
      ? this.loadedLevel.terrainHeightFn(def.spawn.x, def.spawn.z)
      : def.spawn.y;
    const snappedSpawn = { x: def.spawn.x, y: spawnGroundY, z: def.spawn.z };
    this.hero.spawnAt(snappedSpawn);
    if (this.colliderDebugEnabled) {
      this.syncColliderDebug();
    }

    const stats = {
      levelId: def.id,
      levelName: def.name,
      levelSubtitle: def.subtitle,
      shardsTotal: def.collectibles.length,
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

  public quitToTitle(): void {
    if (this.activeInterior) {
      this.interiorLoader.exitInterior();
      this.engine.levelGroup.add(this.hero.group);
      this.engine.levelGroup.add(this.hero.shadow);
      if (this.interiorGroup) {
        this.engine.scene.remove(this.interiorGroup);
        AssetDisposal.disposeGroup(this.interiorGroup);
        this.interiorGroup = null;
      }
      this.activeInterior = null;
      this.engine.levelGroup.visible = true;
      this.engine.setIndoorAmbiance(false);
    }
    this.remoteHeroes.clear();
    this.audio.setJetpackThrust(false);
    this.paused = false;
    this.lobbyMode = true;
    this.inputManager.setPointerLockEnabled(false);
    if (document.pointerLockElement) {
      document.exitPointerLock?.();
    }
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
      };
      useGameStore.getState().setLevelStats(stats);
      EventBus.emit('LEVEL_STATS', stats);
    }
  }

  public refreshHeroProfile(): void {
    const { profile, heroAppearance } = useGameStore.getState();
    this.engine.setQuality(profile.highQuality);
    this.hero.applyProfile({ ...profile, heroAppearance }, 0);
    this.audio.setMuted(profile.audioMuted);
    this.audio.setVolume(profile.audioVolume ?? 0.7);
    CoopService.sendAppearanceUpdate(heroAppearance);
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
      headStyle: config?.headStyle || 'Crop',
      weaponConduit: config?.weaponConduit || 'Staff',
      heroAppearance: config?.heroAppearance,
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
    if (!this.loadedLevel || this.skyRailActive) return;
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
    this.combatRunner.updateCooling(dt, this.hero);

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
          this.combat.isReticleOverEnemy(this.engine.cameraRig, this.loadedLevel.targets)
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

    const activeTerrainFn = this.activeInterior
      ? () => 0
      : this.loadedLevel.terrainHeightFn;
    const activeColliders = this.activeInterior
      ? this.activeInterior.colliders
      : this.loadedLevel.colliders;
    const activeWaterY = this.activeInterior ? undefined : this.loadedLevel.waterY;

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
        activeTerrainFn,
        activeColliders,
        activeWaterY,
        this.loadedLevel.maxWadeDepth,
        input.actions.jump.isHeld
      );

      this.updateJetpackFeedback(dt);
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
        this.engine.cameraRig,
        input.sprinting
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
        activeTerrainFn,
        activeColliders,
        activeWaterY,
        this.loadedLevel.maxWadeDepth,
        input.actions.jump.isHeld
      );

      this.updateJetpackFeedback(dt);

      // Update camera BEFORE gun convergence raycast so exact center-screen ray matches rendered frame
      this.engine.cameraRig.update(this.hero.pos.x, this.hero.pos.y, this.hero.pos.z, stance, dt);
      this.engine.camera.updateMatrixWorld(true);

      // Hybrid Sword / Gun combat driven solely by unified InputState
      const maxHitStop = this.combatRunner.step({
        hero: this.hero,
        combat: this.combat,
        cameraRig: this.engine.cameraRig,
        combatVfx: this.combatVfx,
        particles: this.particles,
        audio: this.audio,
        inputManager: this.inputManager,
        input,
        moveX: loco.moveX,
        moveZ: loco.moveZ,
        level: this.loadedLevel,
        isTouchMode,
      });
      if (maxHitStop > 0) {
        this.hitStopTimer = maxHitStop;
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

    this.currentHooks?.onUpdate?.(dt, this.elapsed, this.loadedLevel, {
      hero: this.hero,
      particles: this.particles,
      audio: this.audio,
    });
    if (this.activeInterior) {
      this.activeInterior.onUpdate?.(dt, this.elapsed);
    } else {
      this.loadedLevel.onVisualUpdate?.(dt, this.elapsed, this.engine.nightFactor);
      this.loadedLevel.toys?.update(
        dt,
        this.hero,
        this.particles,
        this.audio,
        this.loadedLevel.terrainHeightFn,
        this.loadedLevel.colliders
      );
    }
    if (this.hero.isSpeedBoosted) {
      this.boostTrailTimer += dt;
      if (this.boostTrailTimer >= 0.07) {
        this.boostTrailTimer = 0;
        this.particles.spawnSeverSparks(this.hero.pos.x, this.hero.pos.y + 0.16, this.hero.pos.z, 2);
      }
    } else {
      this.boostTrailTimer = 0;
    }
    this.audioController.update(
      dt,
      this.elapsed,
      this.hero,
      this.loadedLevel,
      this.currentDef?.bridges ?? []
    );

    this.entityManager.updateWildlife(
      dt,
      this.loadedLevel.wildlife,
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

    const activeInteriorId = this.interiorLoader.getActiveInteriorId();
    this.remoteHeroes.update(dt, activeInteriorId, this.particles);
    if (this.localEmoteTimer > 0 && this.localEmoteKind) {
      this.localEmoteTimer = Math.max(0, this.localEmoteTimer - dt);
      if (this.localEmoteKind === 'spin') {
        this.hero.group.rotation.y += dt * Math.PI * 4;
      } else if (this.localEmoteKind === 'cheer') {
        this.hero.group.position.y += Math.abs(Math.sin(this.localEmoteTimer * 10)) * 0.14;
      }
      if (this.localEmoteTimer === 0) this.localEmoteKind = null;
    }
    const snap = this.localSnapScratch;
    snap.x = this.hero.pos.x;
    snap.y = this.hero.pos.y;
    snap.z = this.hero.pos.z;
    snap.vx = this.hero.vel.x;
    snap.vz = this.hero.vel.z;
    snap.yaw = this.hero.yaw;
    snap.hp = this.hero.hp;
    snap.speed = Math.hypot(this.hero.vel.x, this.hero.vel.z);
    snap.grounded = this.hero.grounded;
    snap.isJetpacking = this.hero.isJetpackThrusting || this.hero.isJetpackBoosted;
    snap.weapon = this.combat.activeWeapon === 'sword' ? 'sword' : 'gun';
    snap.isSprinting = this.hero.isSpeedBoosted || snap.speed > 7.2;
    snap.interiorId = this.skyRailActive ? 'skyrail-run' : activeInteriorId;
    snap.isDeadOrStunned = this.hero.hp <= 0;
    CoopService.sendLocalSnapshot(snap, performance.now());

    const interactCtx = {
      hero: this.hero,
      level: this.activeInterior
        ? {
            ...this.loadedLevel,
            tablets: [],
            npcs: [],
            restPoint: undefined,
            interactPoints: this.activeInterior.interactPoints,
          }
        : this.loadedLevel,
      def: this.currentDef,
      hooks: this.currentHooks,
      audio: this.audio,
      inputManager: this.inputManager,
      elapsed: this.elapsed,
      interactPressed,
      inputLocked: this.inputLocked,
      hasActiveTablet: store.activeTablet !== null,
      onLevelComplete: () => {
        this.paused = true;
      },
    };
    this.interactables.updateInteractables(interactCtx, dt);
    if (!this.activeInterior) {
      this.interactables.updateExitPortal(interactCtx, store.shardsCollected, store.shardsTotal, dt);
    }

    this.posEmitTimer += dt;
    if (this.posEmitTimer >= 0.12) {
      this.posEmitTimer = 0;
      const ox = this.loadedLevel.worldOriginOffset?.x ?? 0;
      const oz = this.loadedLevel.worldOriginOffset?.z ?? 0;
      EventBus.emit('PLAYER_POS_UPDATE', {
        x: this.hero.pos.x + ox,
        z: this.hero.pos.z + oz,
        yaw: this.hero.yaw,
      });
    }

    // Ensure camera is updated even when inputLocked or tablet is open
    if (this.inputLocked || store.activeTablet) {
      this.engine.cameraRig.update(this.hero.pos.x, this.hero.pos.y, this.hero.pos.z, stance, dt);
    }
    this.engine.syncAtmosphere(this.hero.pos.x, this.hero.pos.y, this.hero.pos.z, dt);
    const todLabel = this.engine.getTimeOfDayLabel();
    if (todLabel !== this.lastTodLabel) {
      this.lastTodLabel = todLabel;
      EventBus.emit('TIME_OF_DAY_UPDATE', { hour: this.engine.timeOfDay, label: todLabel });
    }
    if (this.loadedLevel.lampMats && this.loadedLevel.lampMats.length > 0) {
      const lampGlow = 0.25 + this.engine.nightFactor * 2.6;
      for (let i = 0; i < this.loadedLevel.lampMats.length; i++) {
        this.loadedLevel.lampMats[i].emissiveIntensity = lampGlow;
      }
    }
    if (this.awaitingDiveComplete && this.engine.cameraRig.isDiveComplete()) {
      this.awaitingDiveComplete = false;
      EventBus.emit('GAMEPLAY_STARTED');
      this.currentHooks?.onEnter?.(this.loadedLevel);
    }
  }

  private enterInterior(interiorId: string): void {
    if (this.interiorTransitioning || this.activeInterior || !this.loadedLevel) return;
    this.interiorTransitioning = true;
    EventBus.emit('SCREEN_FADE', { active: true });
    window.setTimeout(() => {
      const built = this.interiorLoader.enterInterior(interiorId);
      if (!built || !this.loadedLevel) {
        EventBus.emit('SCREEN_FADE', { active: false });
        this.interiorTransitioning = false;
        return;
      }
      this.outdoorReturnPos.copy(this.hero.pos);
      this.outdoorReturnYaw = this.hero.yaw;
      this.engine.levelGroup.visible = false;
      this.interiorGroup = new THREE.Group();
      this.interiorGroup.add(built.group);
      this.interiorGroup.add(this.hero.group);
      this.interiorGroup.add(this.hero.shadow);
      this.engine.scene.add(this.interiorGroup);
      this.activeInterior = built;
      this.engine.setIndoorAmbiance(true);
      this.engine.setCameraOccluders([]);
      this.hero.spawnAt({ x: 0, y: 0.05, z: 3.4 });
      this.hero.yaw = Math.PI;
      this.engine.cameraRig.snapTo(0, 0.05, 3.4, this.combat.stance);
      EventBus.emit('TOAST_SHOW', { text: "Hero's Terrace Home", durationMs: 1600 });
      window.setTimeout(() => {
        EventBus.emit('SCREEN_FADE', { active: false });
        this.interiorTransitioning = false;
      }, 120);
    }, 240);
  }

  private exitInterior(): void {
    if (this.interiorTransitioning || !this.activeInterior || !this.loadedLevel) return;
    this.interiorTransitioning = true;
    EventBus.emit('SCREEN_FADE', { active: true });
    window.setTimeout(() => {
      const def = this.interiorLoader.exitInterior();
      this.engine.levelGroup.add(this.hero.group);
      this.engine.levelGroup.add(this.hero.shadow);
      if (this.interiorGroup) {
        this.engine.scene.remove(this.interiorGroup);
        AssetDisposal.disposeGroup(this.interiorGroup);
        this.interiorGroup = null;
      }
      this.activeInterior = null;
      this.engine.levelGroup.visible = true;
      this.engine.setIndoorAmbiance(false);
      this.engine.setCameraOccluders(this.loadedLevel!.platformMeshes, this.loadedLevel!.terrainHeightFn);
      const exitPos = def?.exitPosition ?? {
        x: this.outdoorReturnPos.x,
        y: this.outdoorReturnPos.y,
        z: this.outdoorReturnPos.z,
      };
      this.hero.spawnAt(exitPos);
      this.hero.yaw = exitPos.yaw ?? this.outdoorReturnYaw;
      this.engine.cameraRig.snapTo(exitPos.x, exitPos.y, exitPos.z, this.combat.stance);
      EventBus.emit('TOAST_SHOW', { text: 'Terrace Lane — E1 Sol Downtown', durationMs: 1600 });
      window.setTimeout(() => {
        EventBus.emit('SCREEN_FADE', { active: false });
        this.interiorTransitioning = false;
      }, 120);
    }, 240);
  }

  private syncColliderDebug(): void {
    if (this.colliderDebugGroup) {
      this.colliderDebugGroup.removeFromParent();
      AssetDisposal.disposeGroup(this.colliderDebugGroup);
      this.colliderDebugGroup = null;
    }
    if (!this.colliderDebugEnabled || !this.loadedLevel) return;
    this.colliderDebugGroup = createColliderDebugGroup(
      this.loadedLevel.colliders ?? [],
      this.loadedLevel.toys
    );
    this.engine.levelGroup.add(this.colliderDebugGroup);
  }

  private updateJetpackFeedback(dt: number): void {
    const active = this.hero.isJetpackThrusting || this.hero.isJetpackBoosted;
    const speedXZ = Math.hypot(this.hero.vel.x, this.hero.vel.z);
    const intensity = this.hero.isJetpackBoosted ? 1 : Math.min(1, speedXZ / 8.0);
    this.audio.setJetpackThrust(active, intensity);

    if (active) {
      this.jetpackVfxTimer += dt;
      const interval = this.hero.isJetpackBoosted ? 0.028 : 0.042;
      if (this.jetpackVfxTimer >= interval) {
        this.jetpackVfxTimer = 0;
        if (this.hero.getJetpackNozzleWorldPositions(this.nozzleLeftPos, this.nozzleRightPos)) {
          this.particles.spawnJetpackExhaust(
            this.nozzleLeftPos.x,
            this.nozzleLeftPos.y,
            this.nozzleLeftPos.z,
            this.hero.isJetpackBoosted
          );
          this.particles.spawnJetpackExhaust(
            this.nozzleRightPos.x,
            this.nozzleRightPos.y,
            this.nozzleRightPos.z,
            this.hero.isJetpackBoosted
          );
        }
      }
    } else {
      this.jetpackVfxTimer = 0;
    }

    const airborne = !this.hero.grounded;
    if (airborne !== this.lastHeroAirborne) {
      this.lastHeroAirborne = airborne;
      useGameStore.getState().setHeroAirborne(airborne);
    }

    if (
      Math.abs(this.hero.jetpackFuel - this.lastJetpackFuel) > 0.01 ||
      active !== this.lastJetpackActive
    ) {
      this.lastJetpackFuel = this.hero.jetpackFuel;
      this.lastJetpackActive = active;
      EventBus.emit('JETPACK_UPDATE', {
        fuel: this.hero.jetpackFuel,
        active,
      });
    }
  }

  public dispose(): void {
    if (import.meta.env.DEV) {
      detachDevBridge();
    }
    window.removeEventListener('pointerdown', this.handleAudioGesture);
    window.removeEventListener('keydown', this.handleAudioGesture);
    window.removeEventListener('keydown', this.handleDebugKey);
    for (const unsub of this.eventUnsubs) unsub();
    this.eventUnsubs.length = 0;
    this.audio.stopAmbientBed();
    this.remoteHeroes.dispose();
    CoopService.setGameBridge({});
    this.loop.stop();
    this.inputManager.dispose();
    this.engine.dispose();
  }
}
