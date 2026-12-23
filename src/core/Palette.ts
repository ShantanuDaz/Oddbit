export interface RegionPalette {
  id: string;
  grassTop: number;
  grassBase: number;
  stoneTop: number;
  stoneUnderside: number;
  water: number;
  skyZenith: number;
  skyHorizon: number;
  sunColor: number;
  shadowFill: number;
}

/**
 * Global immutable tokens + Regional Biome Palettes from COLOR_SYSTEM.md.
 */
export const PALETTE = {
  // Region 01 Europe defaults (overridden dynamically by MaterialLibrary.applyRegionPalette)
  GRASS_TIPS: 0x5b9e4d,
  GRASS_BASE: 0x2a5438,
  GRASS_SHADED: 0x2a5438,
  FOLIAGE_LIGHT: 0x5b9e4d,
  FOLIAGE_DEEP: 0x22523f,

  // Limestone Cliffs & Ruins (Warm Sandstone Clay -> Slate Underside)
  LIMESTONE_TOP: 0xcbb494,
  LIMESTONE_UNDERSIDE: 0x564e5e,
  STONE_SUNLIT: 0xcbb494,
  STONE_MID: 0xc4ab89,
  STONE_SLATE: 0x564e5e,
  WARM_BRASS: 0xd4a359,
  TERRACOTTA: 0xc87d55,
  SANDY_OCHRE: 0xc88f50,
  FLAGSTONE_SUNLIT: 0xcbb494,
  WOOD_WARM: 0x9b6342,
  WOOD_DARK: 0x6b4a35,
  ROPE_TAN: 0xc9a773,

  // Aether Water / Glass
  AETHER_WATER: 0x2396b0,

  // Wildflowers (COLOR_SYSTEM.md)
  FLOWER_BUTTERCUP: 0xfde047,
  FLOWER_CREAM: 0xfde047,
  FLOWER_CORAL: 0xfb7185,
  FLOWER_LAVENDER: 0xc084fc,

  // Iconic Hero Default & 1-5 Co-op Cloak Accents (COLOR_SYSTEM.md)
  HERO_PONCHO_DEFAULT: 0xe85d4a,
  HERO_HEM_GOLD: 0xf59e0b,
  HERO_HOOD_CREAM: 0xf5efe6,
  HERO_BOOTS_BROWN: 0x3d281e,
  HERO_HAIR_BROWN: 0x5c3a28,

  // Global Immutable Hero Resonance Accents (1-5 Players)
  RESONANCE_CYAN: 0x2ee6d6,
  RESONANCE_AMBER: 0xffb03b,
  RESONANCE_CORAL: 0xff5e7e,
  RESONANCE_JADE: 0x3ce37c,
  RESONANCE_PERIWINKLE: 0x5b9bff,

  // Hero Accents
  HERO1_ACCENT: 0x2ee6d6,
  HERO1_CORE: 0xe0fffc,
  HERO2_ACCENT: 0xffb03b,
  HERO2_CORE: 0xffe29a,
  ECHO_CYAN: 0x2ee6d6,
  ECHO_CORE: 0xe0fffc,

  // Hostile / Corrupted Static
  STATIC_VIOLET: 0x9333ea,
  STATIC_EYE: 0xf43f5e,
  CORRUPTION_VIOLET: 0x9333ea,
  ALERT_CRIMSON: 0xf43f5e,

  // Severed / Freed / Safe
  CALM_TEAL: 0x14b8a6,
  FREED_SPARK: 0xfde047,

  // Interactive Objectives
  RADIANT_GOLD: 0xfbbf24,
  ACTIVE_PLATE: 0x38bdf8,

  // Act V Palette Override
  ACT5_OBSIDIAN: 0x232036,
  ACT5_CRIMSON: 0xe11d48,
  ACT5_GUIDING_LIGHT: 0x7ef9e5,

  // Sky, Clouds & Fog
  SKY_ZENITH: 0x7ec0e8,
  SKY_HORIZON: 0xf5efe0,
  CLOUD_CREAM: 0xfffdf7,
  FOG_MIST: 0xf5efe0,
  FOG_GOLDEN: 0xf5efe0,

  // Soft Clay & Low-Angle Warm Light Rig
  HEMI_SKY: 0xb8dcf5,
  HEMI_GROUND: 0x2b324c,
  SUN_LIGHT: 0xffd48a,
  RIM_LIGHT: 0x8ecae6,

  // Character skin & eyes
  DARK_SLATE: 0x1e2430,
  WARM_SKIN: 0xf0c8a8,
} as const;

export const COOP_CLOAK_ACCENTS = [
  '#E85D4A', // P1 Saffron-Crimson
  '#3B82F6', // P2 Royal Cobalt
  '#F59E0B', // P3 Sunlit Marigold
  '#A855F7', // P4 Orchid Plum
  '#10B981', // P5 Emerald Jade
] as const;

export const RESONANCE_PALETTE = [
  '#2EE6D6', // P1 Cyan
  '#FFB03B', // P2 Amber
  '#FF5E7E', // P3 Coral
  '#3CE37C', // P4 Jade
  '#5B9BFF', // P5 Periwinkle
] as const;

export const REGION_PALETTES: Record<string, RegionPalette> = {
  '01_europe': {
    id: '01_europe',
    grassTop: 0x5b9e4d,
    grassBase: 0x2a5438,
    stoneTop: 0xcbb494,
    stoneUnderside: 0x564e5e,
    water: 0x2396b0,
    skyZenith: 0x7ec0e8,
    skyHorizon: 0xcfdce0,
    sunColor: 0xffd48a,
    shadowFill: 0x2b324c,
  },
};
