export type BodyStyle = 'neutral' | 'feminine' | 'masculine';
export type HairStyle =
  | 'tousled'
  | 'bob'
  | 'ponytail'
  | 'twin-buns'
  | 'long-wave'
  | 'curly'
  | 'short-crop'
  | 'braid';
export type EyeStyle = 'bright' | 'gentle' | 'determined' | 'cheerful';
export type OutfitStyle = 'adventurer-tunic' | 'explorer-vest' | 'street-jacket';
export type AccessoryKind = 'none' | 'scarf' | 'glasses' | 'satchel';

export interface HeroAppearance {
  displayName: string;
  bodyStyle: BodyStyle;
  skinColor: string;
  hairStyle: HairStyle;
  hairColor: string;
  eyeStyle: EyeStyle;
  eyeColor: string;
  blush: boolean;
  freckles: boolean;
  outfitStyle: OutfitStyle;
  tunicColor: string;
  accentColor: string;
  pantsColor: string;
  bootColor: string;
  accessory: AccessoryKind;
}

export const HERO_APPEARANCE_STORAGE_KEY = 'oddbit-hero-appearance-v1';

export const BODY_STYLES: ReadonlyArray<{ id: BodyStyle; label: string; desc: string }> = [
  { id: 'neutral', label: 'Neutral', desc: 'Balanced cozy tunic' },
  { id: 'feminine', label: 'Feminine', desc: 'Flared A-line silhouette' },
  { id: 'masculine', label: 'Masculine', desc: 'Structured adventurer frame' },
];

export const HAIR_STYLES: ReadonlyArray<{ id: HairStyle; label: string }> = [
  { id: 'tousled', label: 'Tousled' },
  { id: 'bob', label: 'Soft Bob' },
  { id: 'ponytail', label: 'Ponytail' },
  { id: 'twin-buns', label: 'Twin Buns' },
  { id: 'long-wave', label: 'Long Wave' },
  { id: 'curly', label: 'Curly' },
  { id: 'short-crop', label: 'Short Crop' },
  { id: 'braid', label: 'Braid' },
];

export const EYE_STYLES: ReadonlyArray<{ id: EyeStyle; label: string; desc: string }> = [
  { id: 'bright', label: 'Bright', desc: 'Classic wide sparkle' },
  { id: 'gentle', label: 'Gentle', desc: 'Warm rounded gaze' },
  { id: 'determined', label: 'Determined', desc: 'Focused explorer brow' },
  { id: 'cheerful', label: 'Cheerful', desc: 'Smiling happy eyes' },
];

export const OUTFIT_STYLES: ReadonlyArray<{ id: OutfitStyle; label: string; desc: string }> = [
  { id: 'adventurer-tunic', label: 'Adventurer Tunic', desc: 'Classic belted V-collar tunic' },
  { id: 'explorer-vest', label: 'Explorer Vest', desc: 'Layered contrast vest & shirt' },
  { id: 'street-jacket', label: 'Street Jacket', desc: 'Cropped Solterra jacket' },
];

export const ACCESSORY_OPTIONS: ReadonlyArray<{ id: AccessoryKind; label: string; desc: string }> = [
  { id: 'none', label: 'None', desc: 'Clean silhouette' },
  { id: 'scarf', label: 'Trail Scarf', desc: 'Fluttering neck scarf' },
  { id: 'glasses', label: 'Round Glasses', desc: 'Thin gold spectacles' },
  { id: 'satchel', label: 'Satchel', desc: 'Crossbody leather pouch' },
];

/** 8 warm natural storybook skin tones. */
export const SKIN_SWATCHES: readonly string[] = [
  '#FDE2CC',
  '#F4C9A8',
  '#E7B38A',
  '#D89B6E',
  '#BE7E53',
  '#9C613B',
  '#764528',
  '#522F1C',
];

/** 10 natural + stylized hair shades. */
export const HAIR_SWATCHES: readonly string[] = [
  '#2E221B',
  '#5A3825',
  '#8C5532',
  '#C98A42',
  '#E7C26B',
  '#C45534',
  '#D96A88',
  '#4B72B0',
  '#3A9A8C',
  '#E6DFD5',
];

/** 7 expressive eye shades. */
export const EYE_SWATCHES: readonly string[] = [
  '#2F4F3E',
  '#3B7BB8',
  '#6E4E34',
  '#2B2626',
  '#7C5BA6',
  '#2E9C8E',
  '#B8742E',
];

/** 10 Zelda / warm storybook tunic colors. */
export const TUNIC_SWATCHES: readonly string[] = [
  '#2E9E6B', // Forest Emerald
  '#E86A4A', // Sunset Coral
  '#3B82C4', // Sky Cobalt
  '#E5A93B', // Saffron Gold
  '#C95D43', // Terracotta
  '#2A9D8F', // Teal
  '#F4ECD8', // Cream
  '#B84A78', // Berry
  '#4B56A6', // Indigo
  '#6D9C76', // Sage
];

/** Accent trim / collar / scarf swatches. */
export const ACCENT_SWATCHES: readonly string[] = [
  '#F5E8CE', // Warm Cream
  '#E5A93B', // Saffron Gold
  '#E86A4A', // Coral
  '#2E9E6B', // Emerald
  '#3B82C4', // Sky Blue
  '#D8566A', // Rose
  '#2A9D8F', // Teal
  '#2B3A4A', // Deep Slate
];

/** Pants & boot leather swatches. */
export const LEATHER_SWATCHES: readonly string[] = [
  '#5C3D28', // Saddle Brown
  '#3F2A1D', // Espresso
  '#7F5539', // Warm Tan
  '#9C6B43', // Buckskin
  '#2F3A47', // Charcoal Slate
  '#4A5866', // Denim Slate
  '#D9CEB8', // Canvas Cream
  '#6B4D57', // Plum Leather
];

export const DEFAULT_HERO_APPEARANCE: HeroAppearance = {
  displayName: 'Kael',
  bodyStyle: 'neutral',
  skinColor: '#F4C9A8',
  hairStyle: 'tousled',
  hairColor: '#8C5532',
  eyeStyle: 'bright',
  eyeColor: '#2F4F3E',
  blush: true,
  freckles: false,
  outfitStyle: 'adventurer-tunic',
  tunicColor: '#2E9E6B',
  accentColor: '#F5E8CE',
  pantsColor: '#4A5866',
  bootColor: '#5C3D28',
  accessory: 'none',
};

function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function randomizeAppearance(currentName?: string): HeroAppearance {
  const namePool = ['Kael', 'Mira', 'Rowan', 'Pip', 'Sora', 'Wren', 'Lina', 'Tobi'];
  const keptName = currentName && currentName.trim().length > 0 ? currentName.trim() : pick(namePool);
  return {
    displayName: keptName,
    bodyStyle: pick(['neutral', 'feminine', 'masculine']),
    skinColor: pick(SKIN_SWATCHES),
    hairStyle: pick(HAIR_STYLES).id,
    hairColor: pick(HAIR_SWATCHES),
    eyeStyle: pick(EYE_STYLES).id,
    eyeColor: pick(EYE_SWATCHES),
    blush: Math.random() > 0.28,
    freckles: Math.random() > 0.65,
    outfitStyle: pick(OUTFIT_STYLES).id,
    tunicColor: pick(TUNIC_SWATCHES),
    accentColor: pick(ACCENT_SWATCHES),
    pantsColor: pick(LEATHER_SWATCHES),
    bootColor: pick(LEATHER_SWATCHES.slice(0, 5)),
    accessory: pick(ACCESSORY_OPTIONS).id,
  };
}

export function loadStoredHeroAppearance(): HeroAppearance {
  if (typeof window === 'undefined') return { ...DEFAULT_HERO_APPEARANCE };
  try {
    const raw = window.localStorage.getItem(HERO_APPEARANCE_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_HERO_APPEARANCE };
    const parsed = JSON.parse(raw) as Partial<HeroAppearance>;
    return {
      ...DEFAULT_HERO_APPEARANCE,
      ...parsed,
      displayName:
        typeof parsed.displayName === 'string' && parsed.displayName.trim()
          ? parsed.displayName.trim().slice(0, 18)
          : DEFAULT_HERO_APPEARANCE.displayName,
    };
  } catch {
    return { ...DEFAULT_HERO_APPEARANCE };
  }
}

export function saveStoredHeroAppearance(appearance: HeroAppearance): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(HERO_APPEARANCE_STORAGE_KEY, JSON.stringify(appearance));
  } catch {
    // Ignore storage quota errors in private browsing
  }
}
