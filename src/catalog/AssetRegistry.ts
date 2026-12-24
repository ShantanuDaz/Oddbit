import * as THREE from 'three';
import { COOP_CLOAK_ACCENTS, RESONANCE_PALETTE } from '../core/Palette';
import { Bird, BIRD_PALETTE } from '../entities/Bird';
import { CharacterFactory } from '../entities/CharacterFactory';
import { Wildlife } from '../entities/Wildlife';
import { FoliageScatter, type OakColorKind } from '../world/FoliageScatter';
import { createLoreTablet } from '../game/world/LoreTablet';
import { SOLTERRA_ASSET_DEFS } from '../game/planets/home-planet/assets';

export type AssetCategoryId =
  | 'terrain'
  | 'foliage'
  | 'architecture'
  | 'characters'
  | 'wildlife_bots';

export const ASSET_CATEGORY_LABELS: Record<AssetCategoryId, string> = {
  terrain: 'Terrain & Water Tiles',
  foliage: 'Foliage, Trees & Botanicals',
  architecture: 'Ruins, Architecture & Props',
  characters: 'Characters & Companions',
  wildlife_bots: 'Forest Wildlife & Bots',
};

export const ASSET_CATEGORIES: readonly AssetCategoryId[] = [
  'terrain',
  'foliage',
  'architecture',
  'characters',
  'wildlife_bots',
] as const;

export interface AssetMeta {
  id: string;
  name: string;
  category: AssetCategoryId;
  biome: 'temperate_forest';
  aliases: string[];
  tags: string[];
  footprint: {
    shape: 'circle' | 'box';
    radius?: number;
    width?: number;
    depth?: number;
    clearance: number;
  };
  placement: {
    surface: 'grass' | 'path' | 'water' | 'terrace' | 'any';
    walkable: boolean;
    blocksMovement: boolean;
    supportsInstancing: boolean;
    randomYaw: boolean;
    scaleRange: [number, number];
  };
  wind: {
    enabled: boolean;
    swayAmplitude: number;
    trunkAnchorY: number;
  };
  useCase: string;
}

export interface AssetBuildContext {
  windUniform: { value: number };
  state?: string;
}

export interface AssetInstance {
  group: THREE.Group;
  update?: (dt: number, elapsed: number) => void;
}

export interface CatalogAssetDef extends AssetMeta {
  sourceFile: string;
  /** Optional static `.glb` URL (loaded asynchronously via `ModelLoader`). */
  glbUrl?: string;
  states?: readonly string[];
  defaultState?: string;
  create: (ctx: AssetBuildContext) => AssetInstance;
}

const OAK_COLOR_STATES = ['Teal', 'Golden-Amber', 'Coral', 'Meadow Sage'] as const;

function parseOakColor(state?: string, fallback: OakColorKind = 'teal'): OakColorKind {
  if (state === 'Teal') return 'teal';
  if (state === 'Golden-Amber') return 'amber';
  if (state === 'Coral') return 'coral';
  if (state === 'Meadow Sage') return 'sage';
  return fallback;
}

const HERO_SWATCH_STATES = [
  'Idle · P1 Saffron',
  'Walk · P1 Saffron',
  'Idle · P2 Cobalt',
  'Idle · P3 Marigold',
  'Idle · P4 Orchid',
  'Idle · P5 Emerald',
] as const;

function parseHeroState(state?: string): { playerIndex: number; walking: boolean } {
  const s = state ?? HERO_SWATCH_STATES[0];
  const walking = s.startsWith('Walk');
  if (s.includes('P2')) return { playerIndex: 1, walking };
  if (s.includes('P3')) return { playerIndex: 2, walking };
  if (s.includes('P4')) return { playerIndex: 3, walking };
  if (s.includes('P5')) return { playerIndex: 4, walking };
  return { playerIndex: 0, walking };
}

export const ASSET_REGISTRY: readonly CatalogAssetDef[] = [
  // Category B: Foliage, Trees & Botanicals
  {
    id: 'tree_oak_broad',
    name: 'Cuboid Oak — Broad Crown',
    category: 'foliage',
    biome: 'temperate_forest',
    sourceFile: 'src/world/FoliageScatter.ts',
    aliases: ['oak', 'broad oak', 'tree', 'canopy tree'],
    tags: ['tree', 'canopy', 'wind_sway', 'collider'],
    footprint: { shape: 'circle', radius: 0.65, clearance: 0.7 },
    placement: {
      surface: 'grass',
      walkable: false,
      blocksMovement: true,
      supportsInstancing: true,
      randomYaw: true,
      scaleRange: [0.85, 1.25],
    },
    wind: { enabled: true, swayAmplitude: 0.09, trunkAnchorY: 0.0 },
    useCase: 'Primary clearing border tree and sunlit landmark.',
    states: OAK_COLOR_STATES,
    defaultState: 'Teal',
    create: ({ windUniform, state }) => ({
      group: FoliageScatter.createOakBroad(windUniform, parseOakColor(state, 'teal')),
    }),
  },
  {
    id: 'tree_oak_tall',
    name: 'Cuboid Oak — Tall Asymmetric',
    category: 'foliage',
    biome: 'temperate_forest',
    sourceFile: 'src/world/FoliageScatter.ts',
    aliases: ['tall oak', 'asymmetric oak', 'tree'],
    tags: ['tree', 'canopy', 'wind_sway', 'collider'],
    footprint: { shape: 'circle', radius: 0.55, clearance: 0.6 },
    placement: {
      surface: 'grass',
      walkable: false,
      blocksMovement: true,
      supportsInstancing: true,
      randomYaw: true,
      scaleRange: [0.85, 1.25],
    },
    wind: { enabled: true, swayAmplitude: 0.11, trunkAnchorY: 0.0 },
    useCase: 'Adds height rhythm alongside broad oaks.',
    states: OAK_COLOR_STATES,
    defaultState: 'Golden-Amber',
    create: ({ windUniform, state }) => ({
      group: FoliageScatter.createOakTall(windUniform, parseOakColor(state, 'amber')),
    }),
  },
  {
    id: 'tree_oak_twin',
    name: 'Cuboid Oak — Twin Bough',
    category: 'foliage',
    biome: 'temperate_forest',
    sourceFile: 'src/world/FoliageScatter.ts',
    aliases: ['twin oak', 'forked oak', 'tree'],
    tags: ['tree', 'canopy', 'wind_sway', 'collider'],
    footprint: { shape: 'circle', radius: 0.7, clearance: 0.75 },
    placement: {
      surface: 'grass',
      walkable: false,
      blocksMovement: true,
      supportsInstancing: true,
      randomYaw: true,
      scaleRange: [0.85, 1.2],
    },
    wind: { enabled: true, swayAmplitude: 0.1, trunkAnchorY: 0.0 },
    useCase: 'Great near stream bends and stone arches.',
    states: OAK_COLOR_STATES,
    defaultState: 'Coral',
    create: ({ windUniform, state }) => ({
      group: FoliageScatter.createOakTwin(windUniform, parseOakColor(state, 'coral')),
    }),
  },
  {
    id: 'tree_pine_classic',
    name: 'Cone Pine — Classic 3-Tier',
    category: 'foliage',
    biome: 'temperate_forest',
    sourceFile: 'src/world/FoliageScatter.ts',
    aliases: ['pine', 'conifer', 'evergreen', 'pine tree'],
    tags: ['tree', 'pine', 'wind_sway', 'collider'],
    footprint: { shape: 'circle', radius: 0.65, clearance: 0.6 },
    placement: {
      surface: 'grass',
      walkable: false,
      blocksMovement: true,
      supportsInstancing: true,
      randomYaw: true,
      scaleRange: [0.85, 1.3],
    },
    wind: { enabled: true, swayAmplitude: 0.08, trunkAnchorY: 0.0 },
    useCase: 'Inner-to-middle forest ring anchor.',
    create: ({ windUniform }) => ({
      group: FoliageScatter.createPineClassic(windUniform),
    }),
  },
  {
    id: 'tree_pine_spire',
    name: 'Cone Pine — Slender Spire',
    category: 'foliage',
    biome: 'temperate_forest',
    sourceFile: 'src/world/FoliageScatter.ts',
    aliases: ['spire pine', 'tall pine', 'evergreen'],
    tags: ['tree', 'pine', 'wind_sway', 'collider'],
    footprint: { shape: 'circle', radius: 0.55, clearance: 0.5 },
    placement: {
      surface: 'grass',
      walkable: false,
      blocksMovement: true,
      supportsInstancing: true,
      randomYaw: true,
      scaleRange: [0.9, 1.35],
    },
    wind: { enabled: true, swayAmplitude: 0.1, trunkAnchorY: 0.0 },
    useCase: 'Middle and outer forest ring density.',
    create: ({ windUniform }) => ({
      group: FoliageScatter.createPineSpire(windUniform),
    }),
  },
  {
    id: 'tree_pine_windswept',
    name: 'Cone Pine — Weathered',
    category: 'foliage',
    biome: 'temperate_forest',
    sourceFile: 'src/world/FoliageScatter.ts',
    aliases: ['windswept pine', 'weathered pine', 'ridge pine'],
    tags: ['tree', 'pine', 'wind_sway', 'collider'],
    footprint: { shape: 'circle', radius: 0.6, clearance: 0.6 },
    placement: {
      surface: 'grass',
      walkable: false,
      blocksMovement: true,
      supportsInstancing: true,
      randomYaw: true,
      scaleRange: [0.85, 1.2],
    },
    wind: { enabled: true, swayAmplitude: 0.09, trunkAnchorY: 0.0 },
    useCase: 'Ridge edges and rocky outcrops.',
    create: ({ windUniform }) => ({
      group: FoliageScatter.createPineWindswept(windUniform),
    }),
  },
  {
    id: 'foliage_bush_cluster',
    name: 'Rounded Bush Cluster',
    category: 'foliage',
    biome: 'temperate_forest',
    sourceFile: 'src/world/FoliageScatter.ts',
    aliases: ['bush', 'shrub', 'hedge', 'foliage'],
    tags: ['foliage', 'bush', 'wind_sway'],
    footprint: { shape: 'circle', radius: 0.55, clearance: 0.3 },
    placement: {
      surface: 'grass',
      walkable: false,
      blocksMovement: false,
      supportsInstancing: true,
      randomYaw: true,
      scaleRange: [0.75, 1.25],
    },
    wind: { enabled: true, swayAmplitude: 0.05, trunkAnchorY: 0.0 },
    useCase: 'Softens cliff bases, tree trunks, and path corners.',
    create: ({ windUniform }) => ({
      group: FoliageScatter.createRoundedBushCluster(windUniform),
    }),
  },
  {
    id: 'flora_wildflower_meadow',
    name: 'Meadow 5-Petal Blossoms',
    category: 'foliage',
    biome: 'temperate_forest',
    sourceFile: 'src/world/FoliageScatter.ts',
    aliases: ['flowers', 'wildflowers', 'blossoms', 'meadow'],
    tags: ['flora', 'decor', 'wind_sway'],
    footprint: { shape: 'circle', radius: 0.25, clearance: 0.1 },
    placement: {
      surface: 'grass',
      walkable: true,
      blocksMovement: false,
      supportsInstancing: true,
      randomYaw: true,
      scaleRange: [0.85, 1.2],
    },
    wind: { enabled: true, swayAmplitude: 0.06, trunkAnchorY: 0.0 },
    useCase: 'Sunny clearing edges and path shoulders.',
    create: ({ windUniform }) => ({
      group: FoliageScatter.createWildflowerMeadow(windUniform),
    }),
  },
  {
    id: 'flora_lavender_sprigs',
    name: 'Wild Lavender Sprigs',
    category: 'foliage',
    biome: 'temperate_forest',
    sourceFile: 'src/world/FoliageScatter.ts',
    aliases: ['lavender', 'purple flower', 'sprigs'],
    tags: ['flora', 'decor', 'wind_sway'],
    footprint: { shape: 'circle', radius: 0.22, clearance: 0.1 },
    placement: {
      surface: 'grass',
      walkable: true,
      blocksMovement: false,
      supportsInstancing: true,
      randomYaw: true,
      scaleRange: [0.85, 1.15],
    },
    wind: { enabled: true, swayAmplitude: 0.06, trunkAnchorY: 0.0 },
    useCase: 'Clusters near ancient ruins and stone tablets.',
    create: ({ windUniform }) => ({
      group: FoliageScatter.createLavenderSprigs(windUniform),
    }),
  },
  {
    id: 'flora_forest_fern',
    name: 'Arching Forest Fern',
    category: 'foliage',
    biome: 'temperate_forest',
    sourceFile: 'src/world/FoliageScatter.ts',
    aliases: ['fern', 'frond', 'forest fern'],
    tags: ['flora', 'decor', 'wind_sway'],
    footprint: { shape: 'circle', radius: 0.32, clearance: 0.15 },
    placement: {
      surface: 'grass',
      walkable: true,
      blocksMovement: false,
      supportsInstancing: true,
      randomYaw: true,
      scaleRange: [0.8, 1.3],
    },
    wind: { enabled: true, swayAmplitude: 0.07, trunkAnchorY: 0.0 },
    useCase: 'Shady tree bases and damp stream banks.',
    create: ({ windUniform }) => ({
      group: FoliageScatter.createForestFern(windUniform),
    }),
  },

  // Category C: Ruins, Architecture & Puzzle Props
  {
    id: 'prop_lore_tablet',
    name: 'Carved Stone Lore Tablet',
    category: 'architecture',
    biome: 'temperate_forest',
    sourceFile: 'src/game/world/LoreTablet.ts',
    aliases: ['tablet', 'lore tablet', 'stele', 'monolith'],
    tags: ['prop', 'interactable', 'lore', 'collider'],
    footprint: { shape: 'box', width: 0.95, depth: 0.5, clearance: 0.6 },
    placement: {
      surface: 'grass',
      walkable: false,
      blocksMovement: true,
      supportsInstancing: false,
      randomYaw: false,
      scaleRange: [1, 1],
    },
    wind: { enabled: false, swayAmplitude: 0, trunkAnchorY: 0 },
    useCase: 'Placed on grass shoulders beside trails for [E] Read lore.',
    create: () => {
      const { group } = createLoreTablet();
      return { group };
    },
  },

  // Category D: Stylized Toy/Chibi Digital-Era Humans & Companions
  {
    id: 'char_hero_traveler',
    name: 'Iconic Hero (Toy/Chibi Traveler)',
    category: 'characters',
    biome: 'temperate_forest',
    sourceFile: 'src/entities/CharacterFactory.ts',
    aliases: ['hero', 'player', 'traveler', 'chibi'],
    tags: ['player', 'coop_slot', 'rigged'],
    footprint: { shape: 'circle', radius: 0.35, clearance: 0.2 },
    placement: {
      surface: 'any',
      walkable: false,
      blocksMovement: false,
      supportsInstancing: false,
      randomYaw: false,
      scaleRange: [1, 1],
    },
    wind: { enabled: false, swayAmplitude: 0, trunkAnchorY: 0 },
    useCase: 'Playable avatar for Players 1-5.',
    states: HERO_SWATCH_STATES,
    defaultState: HERO_SWATCH_STATES[0],
    create: ({ state }) => {
      const { playerIndex, walking } = parseHeroState(state);
      const rig = CharacterFactory.createHero({
        id: 'catalog-hero',
        name: `Hero P${playerIndex + 1}`,
        playerIndex,
        cloakColor: COOP_CLOAK_ACCENTS[playerIndex],
        resonanceColor: RESONANCE_PALETTE[playerIndex],
        outfitType: 'Poncho',
        headStyle: 'Hood',
        weaponConduit: 'Staff',
      });
      return {
        group: rig.root,
        update: (_dt, elapsed) => {
          if (walking) {
            const cycle = elapsed * 8.5;
            rig.leftLegPivot.rotation.x = Math.sin(cycle) * 0.55;
            rig.rightLegPivot.rotation.x = -Math.sin(cycle) * 0.55;
            rig.leftArmPivot.rotation.x = -Math.sin(cycle) * 0.42;
            rig.rightArmPivot.rotation.x = Math.sin(cycle) * 0.42;
            rig.bodyPivot.position.y = 0.5 + Math.abs(Math.sin(cycle)) * 0.045;
            rig.bodyPivot.rotation.x = 0.14;
            for (let i = 0; i < rig.scarfSegments.length; i++) {
              rig.scarfSegments[i].position.x = Math.sin(elapsed * 7 - i * 0.8) * 0.04 * (i + 1);
            }
          } else {
            rig.bodyPivot.position.y = 0.5 + Math.sin(elapsed * 2.2) * 0.015;
            rig.bodyPivot.rotation.x = 0;
          }
        },
      };
    },
  },

  // Category E: Forest Wildlife & Sentry Bots
  {
    id: 'wildlife_songbird',
    name: 'Woodland Songbird',
    category: 'wildlife_bots',
    biome: 'temperate_forest',
    sourceFile: 'src/entities/Bird.ts',
    aliases: ['bird', 'songbird', 'robin'],
    tags: ['wildlife', 'ambient', 'animated'],
    footprint: { shape: 'circle', radius: 0.2, clearance: 0.1 },
    placement: {
      surface: 'any',
      walkable: false,
      blocksMovement: false,
      supportsInstancing: false,
      randomYaw: true,
      scaleRange: [0.9, 1.1],
    },
    wind: { enabled: false, swayAmplitude: 0, trunkAnchorY: 0 },
    useCase: 'Perches on arches/grass, hops, and chirps in sync with SoundSynth.',
    states: ['Sitting', 'Flying'],
    defaultState: 'Sitting',
    create: ({ state }) => {
      const flying = state === 'Flying';
      const bird = new Bird(0, 0, 0, BIRD_PALETTE[0], flying, 0);
      bird.group.position.set(0, flying ? 0.85 : 0, 0);
      const group = new THREE.Group();
      group.add(bird.group);
      return {
        group,
        update: (dt, elapsed) => {
          if (flying) {
            bird.group.position.y = 0.85 + Math.sin(elapsed * 4) * 0.12;
            const flap = Math.sin(elapsed * 18) * 0.65;
            bird.group.children.forEach((c) => {
              if (c.position.x < -0.05) c.rotation.z = flap;
              if (c.position.x > 0.05) c.rotation.z = -flap;
            });
          } else {
            bird.group.position.y = Math.abs(Math.sin(elapsed * 3.2)) * 0.03;
            bird.group.rotation.y = Math.sin(elapsed * 0.9 + dt) * 0.25;
          }
        },
      };
    },
  },
  {
    id: 'wildlife_forest_fox',
    name: 'Forest Fox',
    category: 'wildlife_bots',
    biome: 'temperate_forest',
    sourceFile: 'src/entities/Wildlife.ts',
    aliases: ['fox', 'forest fox', 'wildlife'],
    tags: ['wildlife', 'puzzle', 'mind_sever'],
    footprint: { shape: 'circle', radius: 0.38, clearance: 0.3 },
    placement: {
      surface: 'grass',
      walkable: false,
      blocksMovement: true,
      supportsInstancing: false,
      randomYaw: true,
      scaleRange: [1, 1],
    },
    wind: { enabled: false, swayAmplitude: 0, trunkAnchorY: 0 },
    useCase: 'Ambient roaming woodland fox.',
    create: () => {
      const fox = new Wildlife('catalog-fox', 'fox', 0, 0, 0);
      return {
        group: fox.group,
        update: (dt) => {
          fox.update(dt);
          fox.group.position.set(0, fox.group.position.y, 0);
        },
      };
    },
  },
  {
    id: 'wildlife_forest_deer',
    name: 'Forest Deer',
    category: 'wildlife_bots',
    biome: 'temperate_forest',
    sourceFile: 'src/entities/Wildlife.ts',
    aliases: ['deer', 'stag', 'forest deer', 'wildlife'],
    tags: ['wildlife', 'puzzle', 'mind_sever'],
    footprint: { shape: 'circle', radius: 0.45, clearance: 0.35 },
    placement: {
      surface: 'grass',
      walkable: false,
      blocksMovement: true,
      supportsInstancing: false,
      randomYaw: true,
      scaleRange: [1, 1],
    },
    wind: { enabled: false, swayAmplitude: 0, trunkAnchorY: 0 },
    useCase: 'Ambient roaming forest deer.',
    create: () => {
      const deer = new Wildlife('catalog-deer', 'deer', 0, 0, 0);
      return {
        group: deer.group,
        update: (dt) => {
          deer.update(dt);
          deer.group.position.set(0, deer.group.position.y, 0);
        },
      };
    },
  },
  ...SOLTERRA_ASSET_DEFS,
];

export const LIBRARY_TREE_ASSET_IDS = [
  'tree_oak_broad',
  'tree_oak_tall',
  'tree_oak_twin',
  'tree_pine_classic',
  'tree_pine_spire',
  'tree_pine_windswept',
] as const;

export type LibraryTreeAssetId = (typeof LIBRARY_TREE_ASSET_IDS)[number];

export function getAssetById(id: string): CatalogAssetDef | undefined {
  return ASSET_REGISTRY.find((a) => a.id === id);
}
