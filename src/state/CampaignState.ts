import type { SkillId } from '../combat/SkillRegistry';

export interface RegionProgress {
  regionId: string;
  unlocked: boolean;
  completedLevels: number[];
  overlordCleared: boolean;
}

export interface CampaignSaveData {
  activeRegion: string;
  tutorialCompleted: boolean;
  regions: Record<string, RegionProgress>;
  partySkills: SkillId[];
}

const STORAGE_KEY = 'campaign_state_v1';

const REGION_IDS = [
  '01_europe',
  '02_asia',
  '03_africa',
  '04_north_america',
  '05_south_america',
  '06_oceania',
  '07_antarctica',
  '08_act5_core_finale',
];

function createDefaultState(): CampaignSaveData {
  const regions: Record<string, RegionProgress> = {};
  for (let i = 0; i < REGION_IDS.length; i++) {
    const id = REGION_IDS[i];
    regions[id] = {
      regionId: id,
      unlocked: i === 0,
      completedLevels: [],
      overlordCleared: false,
    };
  }
  return {
    activeRegion: '01_europe',
    tutorialCompleted: false,
    regions,
    partySkills: ['MindSever', 'Dash'],
  };
}

export const CampaignState = {
  load(): CampaignSaveData {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultState();
      return JSON.parse(raw) as CampaignSaveData;
    } catch {
      return createDefaultState();
    }
  },

  save(data: CampaignSaveData): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Ignore storage quota errors
    }
  },

  markTutorialCompleted(): CampaignSaveData {
    const state = this.load();
    state.tutorialCompleted = true;
    this.save(state);
    return state;
  },

  unlockLevel(regionId: string, levelIndex: number): CampaignSaveData {
    const state = this.load();
    const reg = state.regions[regionId];
    if (reg && !reg.completedLevels.includes(levelIndex)) {
      reg.completedLevels.push(levelIndex);
      if (levelIndex === 10) {
        reg.overlordCleared = true;
        const nextIdx = REGION_IDS.indexOf(regionId) + 1;
        if (nextIdx > 0 && nextIdx < REGION_IDS.length) {
          state.regions[REGION_IDS[nextIdx]].unlocked = true;
        }
      }
      this.save(state);
    }
    return state;
  },
};
