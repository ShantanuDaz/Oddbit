import { create } from 'zustand';
import {
  DEFAULT_HERO_APPEARANCE,
  type HeroAppearance,
} from '../entities/hero/HeroAppearance';
import {
  clearAllOddbitData,
  createDefaultProfile,
  createJourney as dbCreateJourney,
  deleteJourney as dbDeleteJourney,
  listJourneysSorted,
  loadOrInitProfile,
  saveProfilePatch,
  upsertJourney,
  type CreateJourneyInput,
  type HeroProfile,
  type JourneyRecord,
  type ProfileRecord,
} from '../storage/OddbitDB';

export type AppScreen = 'loading' | 'lobby' | 'playing';

export type CoopConnectionStatus =
  | 'offline'
  | 'opening'
  | 'open'
  | 'reconnecting'
  | 'connecting'
  | 'connected'
  | 'error';

export type EmoteKind = 'wave' | 'cheer' | 'spin';

export interface CoopPeerSummary {
  playerId: string;
  peerId: string;
  displayName: string;
  isHost: boolean;
  heroAppearance: HeroAppearance;
  interiorId: string | null;
}

export interface ActiveTablet {
  title: string;
  lines: string[];
}

export interface ActiveWaypoint {
  label: string;
  x: number;
  z: number;
}

export const DEFAULT_PROFILE: HeroProfile = {
  id: 'local-hero',
  name: DEFAULT_HERO_APPEARANCE.displayName,
  cloakColor: DEFAULT_HERO_APPEARANCE.tunicColor,
  tunicColor: DEFAULT_HERO_APPEARANCE.accentColor,
  glowColor: '#2EE6D6',
  hoodStyle: 'pointed',
  heroAppearance: DEFAULT_HERO_APPEARANCE,
  audioMuted: false,
  audioVolume: 0.7,
  touchMode: 'auto',
  highQuality: true,
  createdAt: 0,
};

function detectTouchDevice(): boolean {
  return (
    typeof window !== 'undefined' &&
    ('ontouchstart' in window || navigator.maxTouchPoints > 0)
  );
}

function toHeroProfile(record: ProfileRecord, prev?: HeroProfile): HeroProfile {
  return {
    id: 'local-hero',
    name: record.heroAppearance.displayName,
    cloakColor: record.heroAppearance.tunicColor,
    tunicColor: record.heroAppearance.accentColor,
    glowColor: prev?.glowColor ?? '#2EE6D6',
    hoodStyle: prev?.hoodStyle ?? 'pointed',
    heroAppearance: record.heroAppearance,
    audioMuted: record.settings.muted,
    audioVolume: record.settings.volume,
    touchMode: prev?.touchMode ?? 'auto',
    highQuality: record.settings.highQuality,
    createdAt: prev?.createdAt ?? 0,
  };
}

interface GameUiState {
  screen: AppScreen;
  profileReady: boolean;
  personalProfile: ProfileRecord;
  profile: HeroProfile;
  heroAppearance: HeroAppearance;
  characterStudioOpen: boolean;
  hasSavedProfile: boolean;
  journeys: JourneyRecord[];
  activeJourneyId: string | null;
  activeJourney: JourneyRecord | null;

  // Co-op state synced from CoopService
  coopStatus: CoopConnectionStatus;
  coopMessage: string | null;
  coopPeers: CoopPeerSummary[];
  coopIsHost: boolean;
  hostEndedModal: boolean;

  // In-game HUD state
  levelId: string;
  levelName: string;
  levelSubtitle: string;
  hp: number;
  maxHp: number;
  shardsCollected: number;
  shardsTotal: number;
  sunbits: number;
  activeTablet: ActiveTablet | null;
  activeWaypoint: ActiveWaypoint | null;
  nearbyInteractLabel: string | null;
  heroAirborne: boolean;
  levelCompleted: boolean;
  isTouchDevice: boolean;
  fps: number;

  // Persistence & navigation actions
  bootstrap: () => Promise<void>;
  setScreen: (screen: AppScreen) => void;
  updateProfile: (patch: Partial<HeroProfile>) => Promise<void>;
  setHeroAppearance: (patch: Partial<HeroAppearance>) => void;
  setCharacterStudioOpen: (open: boolean) => void;
  createJourney: (input: Omit<CreateJourneyInput, 'hostPlayerId' | 'hostDisplayName'>) => Promise<JourneyRecord>;
  saveActiveJourney: (journey: JourneyRecord) => Promise<void>;
  touchJourneyPlayed: (journeyId: string) => Promise<JourneyRecord | null>;
  launchJourney: (journeyId: string) => void;
  removeJourney: (journeyId: string) => Promise<void>;
  wipeAllSaves: () => Promise<void>;

  // Co-op setters
  setCoopState: (patch: Partial<{
    coopStatus: CoopConnectionStatus;
    coopMessage: string | null;
    coopPeers: CoopPeerSummary[];
    coopIsHost: boolean;
    hostEndedModal: boolean;
  }>) => void;
  setActiveJourneyDirect: (journey: JourneyRecord | null) => void;
  refreshJourneys: () => Promise<void>;

  // In-game HUD actions
  setLevelStats: (stats: {
    levelId: string;
    levelName: string;
    levelSubtitle: string;
    shardsTotal: number;
  }) => void;
  setHp: (hp: number) => void;
  incrementShards: () => void;
  addSunbits: (n: number) => void;
  updateArcadePerks: (patch: Partial<ProfileRecord['arcadePerks']>) => void;
  setActiveTablet: (tablet: ActiveTablet | null) => void;
  setActiveWaypoint: (waypoint: ActiveWaypoint | null) => void;
  setNearbyInteractLabel: (label: string | null) => void;
  setHeroAirborne: (airborne: boolean) => void;
  completeCurrentLevel: (levelId: string, levelName: string) => Promise<void>;
  setIsTouchDevice: (isTouch: boolean) => void;
  setFps: (fps: number) => void;
}

const initialPersonal = createDefaultProfile();

export const useGameStore = create<GameUiState>((set, get) => ({
  screen: 'loading',
  profileReady: false,
  personalProfile: initialPersonal,
  profile: toHeroProfile(initialPersonal),
  heroAppearance: initialPersonal.heroAppearance,
  characterStudioOpen: false,
  hasSavedProfile: false,
  journeys: [],
  activeJourneyId: null,
  activeJourney: null,

  coopStatus: 'offline',
  coopMessage: null,
  coopPeers: [],
  coopIsHost: false,
  hostEndedModal: false,

  levelId: '00_home_planet',
  levelName: 'Solterra',
  levelSubtitle: 'Beacon Bay',
  hp: 5,
  maxHp: 5,
  shardsCollected: 0,
  shardsTotal: 0,
  sunbits: 0,
  activeTablet: null,
  activeWaypoint: null,
  nearbyInteractLabel: null,
  heroAirborne: false,
  levelCompleted: false,
  isTouchDevice: detectTouchDevice(),
  fps: 60,

  bootstrap: async () => {
    const [personal, journeys] = await Promise.all([
      loadOrInitProfile(),
      listJourneysSorted(),
    ]);
    const legacyProfile = toHeroProfile(personal, get().profile);
    set({
      personalProfile: personal,
      profile: legacyProfile,
      heroAppearance: personal.heroAppearance,
      sunbits: personal.sunbits,
      hasSavedProfile: true,
      profileReady: true,
      journeys,
      screen: 'lobby',
    });
  },

  setScreen: (screen) => set({ screen }),

  updateProfile: async (patch) => {
    const prevProfile = get().profile;
    const prevPersonal = get().personalProfile;
    const nextProfile: HeroProfile = { ...prevProfile, ...patch };
    const nextPersonal = await saveProfilePatch({
      heroAppearance: patch.heroAppearance ?? prevPersonal.heroAppearance,
      settings: {
        muted: nextProfile.audioMuted,
        volume: nextProfile.audioVolume ?? prevPersonal.settings.volume,
        highQuality: nextProfile.highQuality,
      },
    });
    const touchOverride =
      nextProfile.touchMode === 'always'
        ? true
        : nextProfile.touchMode === 'desktop'
          ? false
          : detectTouchDevice();
    set({
      personalProfile: nextPersonal,
      profile: nextProfile,
      heroAppearance: nextPersonal.heroAppearance,
      hasSavedProfile: true,
      isTouchDevice: touchOverride,
    });
  },

  setHeroAppearance: (patch) => {
    const current = get().heroAppearance;
    const next: HeroAppearance = {
      ...current,
      ...patch,
      displayName: (patch.displayName ?? current.displayName).trim().slice(0, 18) || DEFAULT_HERO_APPEARANCE.displayName,
    };
    const nextProfile = toHeroProfile({ ...get().personalProfile, heroAppearance: next }, get().profile);
    set({
      heroAppearance: next,
      profile: nextProfile,
      personalProfile: { ...get().personalProfile, heroAppearance: next },
      hasSavedProfile: true,
    });
    void saveProfilePatch({ heroAppearance: next });
  },

  setCharacterStudioOpen: (characterStudioOpen) => set({ characterStudioOpen }),

  createJourney: async (input) => {
    const { personalProfile, heroAppearance } = get();
    const journey = await dbCreateJourney({
      ...input,
      hostPlayerId: personalProfile.playerId,
      hostDisplayName: heroAppearance.displayName,
    });
    set((s) => ({
      journeys: [journey, ...s.journeys.filter((j) => j.id !== journey.id)],
      activeJourneyId: journey.id,
      activeJourney: journey,
    }));
    return journey;
  },

  saveActiveJourney: async (journey) => {
    await upsertJourney(journey);
    set((s) => ({
      activeJourney: s.activeJourneyId === journey.id ? journey : s.activeJourney,
      journeys: [journey, ...s.journeys.filter((j) => j.id !== journey.id)].sort(
        (a, b) => b.lastPlayedAt - a.lastPlayedAt,
      ),
    }));
  },

  touchJourneyPlayed: async (journeyId) => {
    const existing = get().journeys.find((j) => j.id === journeyId);
    if (!existing) return null;
    const updated: JourneyRecord = { ...existing, lastPlayedAt: Date.now() };
    await upsertJourney(updated);
    set((s) => ({
      activeJourneyId: updated.id,
      activeJourney: updated,
      journeys: [updated, ...s.journeys.filter((j) => j.id !== updated.id)].sort(
        (a, b) => b.lastPlayedAt - a.lastPlayedAt,
      ),
    }));
    return updated;
  },

  launchJourney: (journeyId) => {
    const journey = get().journeys.find((j) => j.id === journeyId);
    if (!journey) return;
    set({
      activeJourneyId: journey.id,
      activeJourney: journey,
      screen: 'playing',
    });
  },

  removeJourney: async (journeyId) => {
    await dbDeleteJourney(journeyId);
    set((s) => ({
      journeys: s.journeys.filter((j) => j.id !== journeyId),
      activeJourneyId: s.activeJourneyId === journeyId ? null : s.activeJourneyId,
      activeJourney: s.activeJourney?.id === journeyId ? null : s.activeJourney,
    }));
  },

  wipeAllSaves: async () => {
    await clearAllOddbitData();
    const fresh = await loadOrInitProfile();
    set({
      personalProfile: fresh,
      profile: toHeroProfile(fresh),
      heroAppearance: fresh.heroAppearance,
      sunbits: 0,
      hasSavedProfile: true,
      journeys: [],
      activeJourneyId: null,
      activeJourney: null,
      screen: 'lobby',
    });
  },

  setCoopState: (patch) => set(patch),

  setActiveJourneyDirect: (journey) =>
    set((s) => {
      if (!journey) return { activeJourney: null, activeJourneyId: null };
      return {
        activeJourney: journey,
        activeJourneyId: journey.id,
        journeys: [journey, ...s.journeys.filter((j) => j.id !== journey.id)].sort(
          (a, b) => b.lastPlayedAt - a.lastPlayedAt,
        ),
      };
    }),

  refreshJourneys: async () => {
    const journeys = await listJourneysSorted();
    set({ journeys });
  },

  setLevelStats: (stats) =>
    set({
      levelId: stats.levelId,
      levelName: stats.levelName,
      levelSubtitle: stats.levelSubtitle,
      shardsCollected: 0,
      shardsTotal: stats.shardsTotal,
      hp: 5,
      activeTablet: null,
      levelCompleted: false,
    }),
  setHp: (hp) => set({ hp }),
  incrementShards: () => set((s) => ({ shardsCollected: s.shardsCollected + 1 })),
  addSunbits: (n) => {
    const next = Math.max(0, get().sunbits + n);
    set((s) => ({
      sunbits: next,
      personalProfile: { ...s.personalProfile, sunbits: next },
    }));
    void saveProfilePatch({ sunbits: next });
  },
  updateArcadePerks: (patch) => {
    const cur = get().personalProfile.arcadePerks;
    const next = {
      ...cur,
      ...patch,
      upgrades: patch.upgrades ? { ...cur.upgrades, ...patch.upgrades } : cur.upgrades,
    };
    set((s) => ({
      personalProfile: { ...s.personalProfile, arcadePerks: next },
    }));
    void saveProfilePatch({ arcadePerks: next });
  },
  setActiveTablet: (activeTablet) => set({ activeTablet }),
  setActiveWaypoint: (activeWaypoint) => set({ activeWaypoint }),
  setNearbyInteractLabel: (nearbyInteractLabel) => set({ nearbyInteractLabel }),
  setHeroAirborne: (heroAirborne) => set((s) => (s.heroAirborne === heroAirborne ? s : { heroAirborne })),
  completeCurrentLevel: async (levelId, levelName) => {
    if (get().levelCompleted) return;
    set({ levelCompleted: true });
    const journey = get().activeJourney;
    if (!journey) return;
    const badges = journey.worldState.badges.includes(levelId)
      ? journey.worldState.badges
      : [...journey.worldState.badges, levelId];
    const updated: JourneyRecord = {
      ...journey,
      lastPlayedAt: Date.now(),
      worldState: {
        ...journey.worldState,
        badges,
        souvenirs: journey.worldState.souvenirs.includes(levelName)
          ? journey.worldState.souvenirs
          : [...journey.worldState.souvenirs, levelName],
      },
    };
    await get().saveActiveJourney(updated);
  },
  setIsTouchDevice: (isTouchDevice) => set({ isTouchDevice }),
  setFps: (fps) => set({ fps }),
}));
