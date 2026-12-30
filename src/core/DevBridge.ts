import type { CombatController } from '../controls/CombatController';
import type { Hero } from '../entities/Hero';
import type { LoadedLevel } from '../game/world/LoreTablet';
import { PLANET_REGISTRY } from '../game/planets/planet-registry';
import { useGameStore } from '../state/useGameStore';
import { CoopService } from '../network/CoopService';
import type { RemoteHeroManager } from '../entities/hero/RemoteHeroManager';
import { EventBus } from './EventBus';
import type { Engine } from './Engine';
import type { LevelDefinition } from './types';

export interface DevBridgeLandmark {
  id: string;
  name: string;
  kind: string;
  x: number;
  y: number;
  z: number;
}

export interface DevBridgeTarget {
  id: string;
  x: number;
  y: number;
  z: number;
  calmed: boolean;
}

export interface DevBridgeState {
  screen: string;
  planetId: string;
  heroPos: { x: number; y: number; z: number };
  heroYaw: number;
  hp: number;
  badges: number;
  timeOfDay: number;
  jetpackFuel: number;
  nearbyPrompt: string | null;
}

export interface OddbitDevBridge {
  isReady: () => boolean;
  enterPlaying: () => void;
  loadPlanet: (planetId: string) => boolean;
  getState: () => DevBridgeState;
  getLandmarks: () => DevBridgeLandmark[];
  getTargets: () => DevBridgeTarget[];
  teleport: (x: number, z: number, yaw?: number, yOffset?: number) => void;
  setCamera: (yaw: number, pitch: number) => void;
  lookAt: (x: number, y: number, z: number) => void;
  setTimeOfDay: (hour: number) => void;
  setWeapon: (kind: 'gun' | 'sword') => void;
  getCoopStats: () => ReturnType<typeof CoopService.getDebugStats>;
  getRemoteHeroes: () => ReturnType<RemoteHeroManager['getRemoteStates']>;
  getPlayerId: () => string;
  triggerSword: () => void;
  triggerShot: () => void;
  hostTestJourney: (id: string) => Promise<void>;
  joinTestJourney: (id: string) => Promise<void>;
  disconnectCoop: () => void;
}

export interface DevBridgeContext {
  engine: Engine;
  hero: Hero;
  combat: CombatController;
  remoteHeroes: RemoteHeroManager;
  getLoadedLevel: () => LoadedLevel | null;
  getCurrentDef: () => LevelDefinition | null;
  travelToPlanet: (planetId: string) => void;
  beginJourney: () => void;
}

declare global {
  interface Window {
    __ODDBIT_DEV__?: OddbitDevBridge;
  }
}

function sampleGroundY(level: LoadedLevel | null, x: number, z: number): number {
  if (!level) return 0;
  if (level.terrainHeightFn) return level.terrainHeightFn(x, z);
  return 0;
}

export function createDevBridge(ctx: DevBridgeContext): OddbitDevBridge {
  return {
    isReady: () => ctx.getLoadedLevel() !== null && ctx.getCurrentDef() !== null,

    enterPlaying: () => {
      const store = useGameStore.getState();
      if (store.screen === 'lobby') {
        store.setScreen('playing');
      }
      ctx.beginJourney();
    },

    loadPlanet: (planetId: string) => {
      if (!PLANET_REGISTRY[planetId]) return false;
      const store = useGameStore.getState();
      if (store.screen === 'lobby') {
        store.setScreen('playing');
      }
      ctx.travelToPlanet(planetId);
      return true;
    },

    getState: () => {
      const store = useGameStore.getState();
      const def = ctx.getCurrentDef();
      return {
        screen: store.screen,
        planetId: def?.id ?? store.levelId,
        heroPos: {
          x: ctx.hero.pos.x,
          y: ctx.hero.pos.y,
          z: ctx.hero.pos.z,
        },
        heroYaw: ctx.hero.yaw,
        hp: ctx.hero.hp,
        badges: store.shardsCollected,
        timeOfDay: ctx.engine.timeOfDay,
        jetpackFuel: ctx.hero.jetpackFuel,
        nearbyPrompt: store.nearbyInteractLabel,
      };
    },

    getLandmarks: () => {
      const def = ctx.getCurrentDef();
      const level = ctx.getLoadedLevel();
      const list = def?.landmarks ?? [];
      return list.map((lm) => ({
        id: lm.id,
        name: lm.label,
        kind: lm.kind,
        x: lm.x,
        y: sampleGroundY(level, lm.x, lm.z),
        z: lm.z,
      }));
    },

    getTargets: () => {
      const level = ctx.getLoadedLevel();
      if (!level) return [];
      return level.targets
        .filter((t) => !t.calmed)
        .map((t) => ({
          id: t.id,
          x: t.x,
          y: t.y,
          z: t.z,
          calmed: t.calmed,
        }));
    },

    teleport: (x: number, z: number, yaw?: number, yOffset = 0.05) => {
      const level = ctx.getLoadedLevel();
      const groundY = sampleGroundY(level, x, z);
      const y = groundY + yOffset;
      const heroYaw =
        typeof yaw === 'number'
          ? Math.atan2(-Math.sin(yaw), -Math.cos(yaw))
          : undefined;
      ctx.hero.teleportTo(x, y, z, heroYaw);
      if (typeof yaw === 'number') {
        ctx.engine.cameraRig.setAngles(yaw, -0.14);
      }
      ctx.engine.cameraRig.update(x, y, z, ctx.combat.stance, 1);
      ctx.engine.syncAtmosphere(x, y, z, 0);
    },

    setCamera: (yaw: number, pitch: number) => {
      ctx.engine.cameraRig.setAngles(yaw, pitch);
      ctx.engine.cameraRig.update(
        ctx.hero.pos.x,
        ctx.hero.pos.y,
        ctx.hero.pos.z,
        ctx.combat.stance,
        1
      );
    },

    lookAt: (x: number, y: number, z: number) => {
      const dx = x - ctx.hero.pos.x;
      const dz = z - ctx.hero.pos.z;
      const dy = y - (ctx.hero.pos.y + 1.1);
      const horiz = Math.max(0.001, Math.hypot(dx, dz));
      const camYaw = Math.atan2(-dx, -dz);
      const camPitch = Math.atan2(dy, horiz);
      ctx.hero.yaw = Math.atan2(dx, dz);
      ctx.engine.cameraRig.setAngles(camYaw, camPitch);
      ctx.engine.cameraRig.update(
        ctx.hero.pos.x,
        ctx.hero.pos.y,
        ctx.hero.pos.z,
        ctx.combat.stance,
        1
      );
    },

    setTimeOfDay: (hour: number) => {
      const { hour: nextHour, label } = ctx.engine.setTimeOfDay(hour);
      EventBus.emit('TIME_OF_DAY_UPDATE', { hour: nextHour, label });
      ctx.engine.syncAtmosphere(ctx.hero.pos.x, ctx.hero.pos.y, ctx.hero.pos.z, 0);
    },

    setWeapon: (kind: 'gun' | 'sword') => {
      ctx.combat.setWeapon(kind, ctx.hero);
    },

    getCoopStats: () => CoopService.getDebugStats(),

    getRemoteHeroes: () => ctx.remoteHeroes.getRemoteStates(),

    getPlayerId: () => useGameStore.getState().personalProfile.playerId,

    triggerSword: () => {
      CoopService.sendSwordAttack(1, ctx.hero.yaw);
    },

    triggerShot: () => {
      const fx = Math.sin(ctx.hero.yaw);
      const fz = Math.cos(ctx.hero.yaw);
      CoopService.sendGunShot(ctx.hero.pos.x, ctx.hero.pos.y + 1.1, ctx.hero.pos.z, fx, 0, fz);
    },

    hostTestJourney: async (id: string) => {
      const store = useGameStore.getState();
      const now = Date.now();
      const j = {
        id,
        name: 'Verify Room',
        hostPlayerId: store.personalProfile.playerId,
        hostDisplayName: store.heroAppearance.displayName,
        mode: 'crew' as const,
        privateOffline: false,
        crewMembers: [{ playerId: store.personalProfile.playerId, displayName: store.heroAppearance.displayName, lastSeen: now }],
        createdAt: now,
        lastPlayedAt: now,
        worldState: {
          currentPlanetId: '00_home_planet',
          unlockedPlanets: ['00_home_planet'],
          timeOfDay: 10,
          badges: [],
          souvenirs: [],
          arcadeHighScores: {},
        },
      };
      await store.saveActiveJourney(j);
      store.setActiveJourneyDirect(j);
      await CoopService.hostJourney(j);
    },

    joinTestJourney: async (id: string) => {
      await CoopService.joinJourney(id);
    },

    disconnectCoop: () => {
      CoopService.disconnect();
    },
  };
}

export function attachDevBridge(ctx: DevBridgeContext): void {
  if (!import.meta.env.DEV) return;
  window.__ODDBIT_DEV__ = createDevBridge(ctx);
}

export function detachDevBridge(): void {
  if (!import.meta.env.DEV) return;
  delete window.__ODDBIT_DEV__;
}
