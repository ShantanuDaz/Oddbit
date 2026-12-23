import { create } from 'zustand';
import {
  clearAllData,
  deleteJourney,
  loadAllJourneys,
  loadProfile,
  saveJourney,
  saveProfile,
  type HeroProfile,
  type JourneyRecord,
} from './journeyDb';

export type AppScreen =
  | 'loading'
  | 'lobby'
  | 'playing';

export interface ActiveTablet {
  title: string;
  lines: string[];
}

export const DEFAULT_PROFILE: HeroProfile = {
  id: 'local-hero',
  name: 'Lyra',
  cloakColor: '#E85D4A',
  tunicColor: '#F5EFE6',
  glowColor: '#2EE6D6',
  hoodStyle: 'pointed',
  audioMuted: false,
  audioVolume: 0.7,
  touchMode: 'auto',
  highQuality: true,
  createdAt: Date.now(),
};

function detectTouchDevice(): boolean {
  return (
    typeof window !== 'undefined' &&
    ('ontouchstart' in window || navigator.maxTouchPoints > 0)
  );
}

interface GameUiState {
  screen: AppScreen;
  profile: HeroProfile;
  hasSavedProfile: boolean;
  journeys: JourneyRecord[];
  activeJourneyId: string | null;

  // In-game HUD state
  levelId: string;
  levelName: string;
  levelSubtitle: string;
  hp: number;
  maxHp: number;
  shardsCollected: number;
  shardsTotal: number;
  botsCalmed: number;
  botsTotal: number;
  animalsFreed: number;
  animalsTotal: number;
  activeTablet: ActiveTablet | null;
  nearbyInteractLabel: string | null;
  levelCompleted: boolean;
  isTouchDevice: boolean;
  fps: number;

  // Persistence & navigation actions
  bootstrap: () => Promise<void>;
  setScreen: (screen: AppScreen) => void;
  updateProfile: (patch: Partial<HeroProfile>) => Promise<void>;
  createJourney: (name: string, partyMembers: string[]) => Promise<JourneyRecord>;
  launchJourney: (journeyId: string) => void;
  markIntroSeenAndPlay: () => Promise<void>;
  removeJourney: (journeyId: string) => Promise<void>;
  wipeAllSaves: () => Promise<void>;

  // In-game HUD actions
  setLevelStats: (stats: {
    levelId: string;
    levelName: string;
    levelSubtitle: string;
    shardsTotal: number;
    botsTotal: number;
    animalsTotal: number;
  }) => void;
  setHp: (hp: number) => void;
  incrementShards: () => void;
  incrementBotsCalmed: () => void;
  incrementAnimalsFreed: () => void;
  setActiveTablet: (tablet: ActiveTablet | null) => void;
  setNearbyInteractLabel: (label: string | null) => void;
  completeCurrentLevel: (levelId: string, levelName: string) => Promise<void>;
  setIsTouchDevice: (isTouch: boolean) => void;
  setFps: (fps: number) => void;
}

export const useGameStore = create<GameUiState>((set, get) => ({
  screen: 'loading',
  profile: DEFAULT_PROFILE,
  hasSavedProfile: false,
  journeys: [],
  activeJourneyId: null,

  levelId: '00_home_planet',
  levelName: 'Home Planet',
  levelSubtitle: 'Open Sanctuary · 240×240',
  hp: 5,
  maxHp: 5,
  shardsCollected: 0,
  shardsTotal: 0,
  botsCalmed: 0,
  botsTotal: 0,
  animalsFreed: 0,
  animalsTotal: 0,
  activeTablet: null,
  nearbyInteractLabel: null,
  levelCompleted: false,
  isTouchDevice: detectTouchDevice(),
  fps: 60,

  bootstrap: async () => {
    const [savedProfile, journeys] = await Promise.all([
      loadProfile(),
      loadAllJourneys(),
    ]);

    if (savedProfile) {
      const touchOverride =
        savedProfile.touchMode === 'always'
          ? true
          : savedProfile.touchMode === 'desktop'
            ? false
            : detectTouchDevice();
      set({
        profile: savedProfile,
        hasSavedProfile: true,
        journeys,
        isTouchDevice: touchOverride,
        screen: 'lobby',
      });
    } else {
      set({
        profile: { ...DEFAULT_PROFILE, createdAt: Date.now() },
        hasSavedProfile: false,
        journeys,
        screen: 'lobby',
      });
    }
  },

  setScreen: (screen) => set({ screen }),

  updateProfile: async (patch) => {
    const next: HeroProfile = { ...get().profile, ...patch };
    await saveProfile(next);
    const touchOverride =
      next.touchMode === 'always'
        ? true
        : next.touchMode === 'desktop'
          ? false
          : detectTouchDevice();
    set({
      profile: next,
      hasSavedProfile: true,
      isTouchDevice: touchOverride,
    });
  },

  createJourney: async (name, partyMembers) => {
    const profile = get().profile;
    const now = Date.now();
    const cleanedParty = Array.from(
      new Set([profile.name, ...partyMembers.map((m) => m.trim()).filter(Boolean)])
    ).slice(0, 5);

    const journey: JourneyRecord = {
      id: `journey-${now}-${Math.random().toString(36).slice(2, 7)}`,
      name: name.trim() || `${profile.name}'s Awakening`,
      hostName: profile.name,
      partyMembers: cleanedParty,
      currentRegion: 'europe',
      unlockedRegions: ['europe'],
      completedLevels: [],
      acquiredSkills: [],
      shardsTotal: 0,
      botsCalmedTotal: 0,
      animalsFreedTotal: 0,
      hasSeenIntro: false,
      timeline: [
        {
          timestamp: now,
          region: 'Europe',
          level: 'Awakening',
          summary: `Party formed (${cleanedParty.join(', ')}) — ready for launch.`,
        },
      ],
      createdAt: now,
      updatedAt: now,
    };

    await saveJourney(journey);
    set((s) => ({
      journeys: [journey, ...s.journeys],
      activeJourneyId: journey.id,
    }));
    return journey;
  },

  launchJourney: (journeyId) => {
    const journey = get().journeys.find((j) => j.id === journeyId);
    if (!journey) return;
    set({
      activeJourneyId: journey.id,
      screen: 'playing',
    });
  },

  markIntroSeenAndPlay: async () => {
    const { activeJourneyId, journeys } = get();
    const journey = journeys.find((j) => j.id === activeJourneyId);
    if (journey && !journey.hasSeenIntro) {
      const updated: JourneyRecord = {
        ...journey,
        hasSeenIntro: true,
        updatedAt: Date.now(),
      };
      await saveJourney(updated);
      set({
        journeys: journeys.map((j) => (j.id === updated.id ? updated : j)),
        screen: 'playing',
      });
    } else {
      set({ screen: 'playing' });
    }
  },

  removeJourney: async (journeyId) => {
    await deleteJourney(journeyId);
    set((s) => ({
      journeys: s.journeys.filter((j) => j.id !== journeyId),
      activeJourneyId: s.activeJourneyId === journeyId ? null : s.activeJourneyId,
    }));
  },

  wipeAllSaves: async () => {
    await clearAllData();
    set({
      profile: { ...DEFAULT_PROFILE, createdAt: Date.now() },
      hasSavedProfile: false,
      journeys: [],
      activeJourneyId: null,
      screen: 'lobby',
    });
  },

  setLevelStats: (stats) =>
    set({
      levelId: stats.levelId,
      levelName: stats.levelName,
      levelSubtitle: stats.levelSubtitle,
      shardsCollected: 0,
      shardsTotal: stats.shardsTotal,
      botsCalmed: 0,
      botsTotal: stats.botsTotal,
      animalsFreed: 0,
      animalsTotal: stats.animalsTotal,
      hp: 5,
      activeTablet: null,
      levelCompleted: false,
    }),
  setHp: (hp) => set({ hp }),
  incrementShards: () => set((s) => ({ shardsCollected: s.shardsCollected + 1 })),
  incrementBotsCalmed: () => set((s) => ({ botsCalmed: s.botsCalmed + 1 })),
  incrementAnimalsFreed: () => set((s) => ({ animalsFreed: s.animalsFreed + 1 })),
  setActiveTablet: (activeTablet) => set({ activeTablet }),
  setNearbyInteractLabel: (nearbyInteractLabel) => set({ nearbyInteractLabel }),
  completeCurrentLevel: async (levelId, levelName) => {
    if (get().levelCompleted) return;
    set({ levelCompleted: true });
    const { activeJourneyId, journeys, shardsCollected, botsCalmed, animalsFreed } = get();
    const journey = journeys.find((j) => j.id === activeJourneyId);
    if (!journey) return;
    const completed = journey.completedLevels.includes(levelId)
      ? journey.completedLevels
      : [...journey.completedLevels, levelId];
    const now = Date.now();
    const updated: JourneyRecord = {
      ...journey,
      completedLevels: completed,
      shardsTotal: journey.shardsTotal + shardsCollected,
      botsCalmedTotal: journey.botsCalmedTotal + botsCalmed,
      animalsFreedTotal: journey.animalsFreedTotal + animalsFreed,
      timeline: [
        {
          timestamp: now,
          region: 'Europe',
          level: levelName,
          summary: `Cleared ${levelName} (${botsCalmed} bots calmed, ${animalsFreed} wildlife freed).`,
        },
        ...journey.timeline,
      ],
      updatedAt: now,
    };
    await saveJourney(updated);
    set({ journeys: journeys.map((j) => (j.id === updated.id ? updated : j)) });
  },
  setIsTouchDevice: (isTouchDevice) => set({ isTouchDevice }),
  setFps: (fps) => set({ fps }),
}));
