export type SkillId = 'MindSever' | 'Dash' | 'TetherSlingshot' | 'Shield' | 'Burst';

export interface SkillDefinition {
  id: SkillId;
  name: string;
  description: string;
  cooldownSeconds: number;
  unlockedByDefault: boolean;
}

export const SkillRegistry: Record<SkillId, SkillDefinition> = {
  MindSever: {
    id: 'MindSever',
    name: 'Space Gun',
    description: 'Fires a bright energy bolt from your Space Gun to pacify Sentry Bots and free wildlife.',
    cooldownSeconds: 0.24,
    unlockedByDefault: true,
  },
  Dash: {
    id: 'Dash',
    name: 'Resonance Dash',
    description: 'Quick evasive step with brief invulnerability.',
    cooldownSeconds: 0.55,
    unlockedByDefault: true,
  },
  TetherSlingshot: {
    id: 'TetherSlingshot',
    name: 'Tether Slingshot',
    description: 'Pulls two tethered heroes toward each other across gaps.',
    cooldownSeconds: 2.0,
    unlockedByDefault: false,
  },
  Shield: {
    id: 'Shield',
    name: 'Harmonic Shield',
    description: 'Projects a shared dome that deflects static bolts.',
    cooldownSeconds: 4.5,
    unlockedByDefault: false,
  },
  Burst: {
    id: 'Burst',
    name: 'Resonance Burst',
    description: 'Radial sever wave when multiple players synchronize.',
    cooldownSeconds: 5.0,
    unlockedByDefault: false,
  },
};
