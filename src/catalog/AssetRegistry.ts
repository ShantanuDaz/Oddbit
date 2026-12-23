import * as THREE from 'three';
import { COOP_CLOAK_ACCENTS, PALETTE, RESONANCE_PALETTE } from '../core/Palette';
import { Bird, BIRD_PALETTE } from '../entities/Bird';
import { CharacterFactory } from '../entities/CharacterFactory';
import { EnemyBot } from '../entities/EnemyBot';
import { TetherSystem } from '../entities/TetherSystem';
import { Wildlife } from '../entities/Wildlife';
import { FoliageScatter, type OakColorKind } from '../world/FoliageScatter';
import {
  IslandBuilder,
  createBaseGrassSlab,
  createLimestoneCliffBlock,
  createOchrePathTile,
  createStasisPod,
  createSteppedTerraceBlock,
  createStoneRuinArch,
  createWaterCanalTile,
} from '../world/IslandBuilder';
import {
  createLoreTablet,
  createSymmetryMedallion,
  createVineStoneGate,
} from '../world/LevelLoader';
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
  states?: readonly string[];
  defaultState?: string;
  create: (ctx: AssetBuildContext) => AssetInstance;
}

function wrapMesh(obj: THREE.Object3D): THREE.Group {
  if (obj instanceof THREE.Group) return obj;
  const g = new THREE.Group();
  g.add(obj);
  return g;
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
  // Category A: Terrain & Water Tiles
  {
    id: 'terrain_grass_slab',
    name: 'Base Grass Slab',
    category: 'terrain',
    biome: 'temperate_forest',
    sourceFile: 'src/world/IslandBuilder.ts',
    aliases: ['grass', 'slab', 'ground', 'meadow'],
    tags: ['terrain', 'walkable', 'modular'],
    footprint: { shape: 'box', width: 3.2, depth: 3.2, clearance: 0.0 },
    placement: {
      surface: 'any',
      walkable: true,
      blocksMovement: false,
      supportsInstancing: true,
      randomYaw: false,
      scaleRange: [1, 1],
    },
    wind: { enabled: false, swayAmplitude: 0, trunkAnchorY: 0 },
    useCase: 'Modular ground tile for clearings and hills.',
    create: () => {
      const g = createBaseGrassSlab(3.2, 3.2, 0);
      g.position.y = 0.34;
      return { group: g };
    },
  },
  {
    id: 'terrain_path_ochre',
    name: 'Ochre Trail Tile',
    category: 'terrain',
    biome: 'temperate_forest',
    sourceFile: 'src/world/IslandBuilder.ts',
    aliases: ['path', 'trail', 'ochre', 'stepping tile'],
    tags: ['terrain', 'path', 'walkable', 'instanced'],
    footprint: { shape: 'box', width: 0.96, depth: 0.96, clearance: 0.05 },
    placement: {
      surface: 'grass',
      walkable: true,
      blocksMovement: false,
      supportsInstancing: true,
      randomYaw: false,
      scaleRange: [0.95, 1.05],
    },
    wind: { enabled: false, swayAmplitude: 0, trunkAnchorY: 0 },
    useCase: 'Guides player sightlines through forest clearings.',
    create: () => ({ group: wrapMesh(createOchrePathTile()) }),
  },
  {
    id: 'terrain_cliff_limestone',
    name: 'Limestone Cliff Block',
    category: 'terrain',
    biome: 'temperate_forest',
    sourceFile: 'src/world/IslandBuilder.ts',
    aliases: ['cliff', 'limestone', 'rock wall', 'ridge'],
    tags: ['terrain', 'collider', 'stone'],
    footprint: { shape: 'box', width: 2.75, depth: 2.75, clearance: 0.2 },
    placement: {
      surface: 'any',
      walkable: false,
      blocksMovement: true,
      supportsInstancing: true,
      randomYaw: false,
      scaleRange: [0.85, 1.3],
    },
    wind: { enabled: false, swayAmplitude: 0, trunkAnchorY: 0 },
    useCase: 'Forms natural stepped rock ridges and elevation walls.',
    create: () => {
      const mesh = createLimestoneCliffBlock(2.4, 1.2, 2.4, -0.45, 0.75);
      mesh.position.y = 0.6;
      return { group: wrapMesh(mesh) };
    },
  },
  {
    id: 'terrain_terrace_step',
    name: 'Stepped Grass Terrace',
    category: 'terrain',
    biome: 'temperate_forest',
    sourceFile: 'src/world/IslandBuilder.ts',
    aliases: ['terrace', 'dais', 'step', 'overlook'],
    tags: ['terrain', 'walkable', 'elevation'],
    footprint: { shape: 'box', width: 2.6, depth: 2.2, clearance: 0.2 },
    placement: {
      surface: 'grass',
      walkable: true,
      blocksMovement: false,
      supportsInstancing: false,
      randomYaw: false,
      scaleRange: [1, 1],
    },
    wind: { enabled: false, swayAmplitude: 0, trunkAnchorY: 0 },
    useCase: 'Creates playable elevated daises and overlooks.',
    create: () => ({ group: createSteppedTerraceBlock(2.6, 2.2, 0) }),
  },
  {
    id: 'terrain_stream_canal',
    name: 'Natural Stream Canal',
    category: 'terrain',
    biome: 'temperate_forest',
    sourceFile: 'src/world/IslandBuilder.ts',
    aliases: ['stream', 'water', 'canal', 'creek'],
    tags: ['terrain', 'water', 'collider', 'animated'],
    footprint: { shape: 'box', width: 1.45, depth: 3.8, clearance: 0.2 },
    placement: {
      surface: 'grass',
      walkable: false,
      blocksMovement: true,
      supportsInstancing: false,
      randomYaw: false,
      scaleRange: [1, 1],
    },
    wind: { enabled: false, swayAmplitude: 0, trunkAnchorY: 0 },
    useCase: 'Divides zones naturally; requires jumping or bridges.',
    create: () => ({ group: createWaterCanalTile(3.8) }),
  },
  {
    id: 'terrain_cedar_bridge',
    name: 'Cedar Plank Bridge',
    category: 'terrain',
    biome: 'temperate_forest',
    sourceFile: 'src/world/IslandBuilder.ts',
    aliases: ['bridge', 'cedar', 'plank bridge', 'crossing'],
    tags: ['terrain', 'walkable', 'wood'],
    footprint: { shape: 'box', width: 1.25, depth: 2.8, clearance: 0.1 },
    placement: {
      surface: 'water',
      walkable: true,
      blocksMovement: false,
      supportsInstancing: false,
      randomYaw: false,
      scaleRange: [1, 1],
    },
    wind: { enabled: false, swayAmplitude: 0, trunkAnchorY: 0 },
    useCase: 'Connects walkable zones across streams and terrace gaps.',
    create: () => ({
      group: IslandBuilder.buildBridge({
        id: 'catalog-bridge',
        from: { x: 0, y: 0.04, z: -1.4 },
        to: { x: 0, y: 0.04, z: 1.4 },
        width: 1.25,
      }),
    }),
  },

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
    id: 'arch_ruin_semicircle',
    name: 'Stone Ruin Arch',
    category: 'architecture',
    biome: 'temperate_forest',
    sourceFile: 'src/world/IslandBuilder.ts',
    aliases: ['arch', 'ruin arch', 'stone arch', 'gateway'],
    tags: ['architecture', 'ruins', 'landmark'],
    footprint: { shape: 'box', width: 3.4, depth: 0.75, clearance: 0.4 },
    placement: {
      surface: 'grass',
      walkable: true,
      blocksMovement: false,
      supportsInstancing: false,
      randomYaw: false,
      scaleRange: [0.9, 1.2],
    },
    wind: { enabled: false, swayAmplitude: 0, trunkAnchorY: 0 },
    useCase: 'Frames trail entrances, Symmetry Gates, and vista focal points.',
    create: () => ({ group: createStoneRuinArch() }),
  },
  {
    id: 'prop_stasis_pod',
    name: 'Cryo-Stasis Pod',
    category: 'architecture',
    biome: 'temperate_forest',
    sourceFile: 'src/world/IslandBuilder.ts',
    aliases: ['stasis pod', 'pod', 'cryo pod', 'capsule'],
    tags: ['prop', 'story', 'collider', 'landmark'],
    footprint: { shape: 'circle', radius: 0.95, clearance: 0.8 },
    placement: {
      surface: 'grass',
      walkable: false,
      blocksMovement: true,
      supportsInstancing: false,
      randomYaw: false,
      scaleRange: [1, 1],
    },
    wind: { enabled: false, swayAmplitude: 0, trunkAnchorY: 0 },
    useCase: 'Awakening landmarks and environmental storytelling.',
    create: () => ({ group: createStasisPod() }),
  },
  {
    id: 'prop_lore_tablet',
    name: 'Carved Stone Lore Tablet',
    category: 'architecture',
    biome: 'temperate_forest',
    sourceFile: 'src/world/LevelLoader.ts',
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
  {
    id: 'prop_symmetry_medallion',
    name: 'Symmetry Medallion',
    category: 'architecture',
    biome: 'temperate_forest',
    sourceFile: 'src/world/LevelLoader.ts',
    aliases: ['medallion', 'pressure plate', 'symmetry plate', 'switch'],
    tags: ['prop', 'puzzle', 'walkable', 'coop'],
    footprint: { shape: 'circle', radius: 0.98, clearance: 0.4 },
    placement: {
      surface: 'any',
      walkable: true,
      blocksMovement: false,
      supportsInstancing: false,
      randomYaw: false,
      scaleRange: [1, 1],
    },
    wind: { enabled: false, swayAmplitude: 0, trunkAnchorY: 0 },
    useCase: 'Co-op / Echo weight-triggered gate switches.',
    states: ['Dormant', 'Activated'],
    defaultState: 'Dormant',
    create: ({ state }) => {
      const { group, ringMat } = createSymmetryMedallion();
      const activated = state === 'Activated';
      ringMat.color.setHex(activated ? PALETTE.RESONANCE_CYAN : PALETTE.ACTIVE_PLATE);
      ringMat.emissive.setHex(activated ? PALETTE.RESONANCE_CYAN : PALETTE.ACTIVE_PLATE);
      ringMat.emissiveIntensity = activated ? 2.1 : 1.15;
      return { group };
    },
  },
  {
    id: 'gate_vine_barrier',
    name: 'Vine & Timber Gate',
    category: 'architecture',
    biome: 'temperate_forest',
    sourceFile: 'src/world/LevelLoader.ts',
    aliases: ['gate', 'vine gate', 'barrier', 'timber gate'],
    tags: ['prop', 'puzzle', 'collider'],
    footprint: { shape: 'box', width: 2.7, depth: 0.45, clearance: 0.25 },
    placement: {
      surface: 'path',
      walkable: false,
      blocksMovement: true,
      supportsInstancing: false,
      randomYaw: false,
      scaleRange: [1, 1],
    },
    wind: { enabled: false, swayAmplitude: 0, trunkAnchorY: 0 },
    useCase: 'Gates progression until tutorial/puzzle conditions are met.',
    create: () => ({ group: createVineStoneGate() }),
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
  {
    id: 'char_stasis_citizen',
    name: 'Reclining Stasis Citizen',
    category: 'characters',
    biome: 'temperate_forest',
    sourceFile: 'src/entities/CharacterFactory.ts',
    aliases: ['citizen', 'sleeper', 'stasis citizen'],
    tags: ['npc', 'story', 'stasis'],
    footprint: { shape: 'circle', radius: 0.3, clearance: 0.1 },
    placement: {
      surface: 'any',
      walkable: false,
      blocksMovement: false,
      supportsInstancing: false,
      randomYaw: false,
      scaleRange: [1, 1],
    },
    wind: { enabled: false, swayAmplitude: 0, trunkAnchorY: 0 },
    useCase: 'Embedded in prop_stasis_pod. Visualizes sleeping humanity across ruins.',
    create: () => {
      const citizen = CharacterFactory.createStasisCitizen();
      citizen.position.y = 0.35;
      return { group: citizen };
    },
  },
  {
    id: 'char_echo_spirit',
    name: 'Echo (Fox Wisp Companion)',
    category: 'characters',
    biome: 'temperate_forest',
    sourceFile: 'src/entities/CharacterFactory.ts',
    aliases: ['echo', 'companion', 'fox spirit', 'wisp'],
    tags: ['companion', 'solo_partner', 'animated'],
    footprint: { shape: 'circle', radius: 0.28, clearance: 0.2 },
    placement: {
      surface: 'any',
      walkable: false,
      blocksMovement: false,
      supportsInstancing: false,
      randomYaw: false,
      scaleRange: [1, 1],
    },
    wind: { enabled: false, swayAmplitude: 0, trunkAnchorY: 0 },
    useCase: 'Assists solo players with tethers and Symmetry Medallions.',
    create: () => {
      const echo = CharacterFactory.createEcho();
      echo.root.position.y = 0.45;
      return {
        group: wrapMesh(echo.root),
        update: (_dt, elapsed) => {
          echo.root.position.y = 0.45 + Math.sin(elapsed * 3.0) * 0.08;
          for (let i = 0; i < echo.tailSegments.length; i++) {
            echo.tailSegments[i].position.x = Math.sin(elapsed * 6 - i * 0.7) * 0.05 * (i + 1);
          }
        },
      };
    },
  },
  {
    id: 'char_psychic_tether',
    name: 'Psychic Tether Preview',
    category: 'characters',
    biome: 'temperate_forest',
    sourceFile: 'src/entities/TetherSystem.ts',
    aliases: ['tether', 'resonance web', 'psychic tether'],
    tags: ['vfx', 'coop', 'ribbon'],
    footprint: { shape: 'box', width: 2.0, depth: 1.0, clearance: 0.2 },
    placement: {
      surface: 'any',
      walkable: false,
      blocksMovement: false,
      supportsInstancing: false,
      randomYaw: false,
      scaleRange: [1, 1],
    },
    wind: { enabled: false, swayAmplitude: 0, trunkAnchorY: 0 },
    useCase: 'Resonance energy ribbon linking Hero and Echo / party travelers.',
    create: () => {
      const group = new THREE.Group();
      const hero = CharacterFactory.createHero({
        id: 'tether-hero',
        name: 'Hero',
        playerIndex: 0,
        cloakColor: COOP_CLOAK_ACCENTS[0],
        resonanceColor: RESONANCE_PALETTE[0],
        outfitType: 'Poncho',
        headStyle: 'Hood',
        weaponConduit: 'Staff',
      });
      hero.root.position.set(-0.75, 0, 0.2);
      hero.root.rotation.y = 0.4;

      const echo = CharacterFactory.createEcho();
      echo.root.position.set(0.85, 0.75, -0.2);
      echo.root.rotation.y = -0.5;

      const tether = new TetherSystem(4);
      tether.setAnchors([hero.chestCrystal, echo.crystalAnchor]);

      group.add(hero.root, echo.root, tether.line);
      group.updateMatrixWorld(true);
      tether.update();
      return {
        group,
        update: (_dt, elapsed) => {
          echo.root.position.y = 0.75 + Math.sin(elapsed * 2.8) * 0.1;
          for (let i = 0; i < echo.tailSegments.length; i++) {
            echo.tailSegments[i].position.x = Math.sin(elapsed * 6 - i * 0.7) * 0.05 * (i + 1);
          }
          group.updateMatrixWorld(true);
          tether.update();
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
    useCase: 'Tutorial & early puzzle creature to free via Mind Sever.',
    states: ['Static-Collared', 'Freed'],
    defaultState: 'Static-Collared',
    create: ({ state }) => {
      const fox = new Wildlife('catalog-fox', 'fox', 0, 0, 0);
      if (state === 'Freed') fox.hitBySever();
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
    useCase: 'Clearing landmark creature freed via Mind Sever.',
    states: ['Static-Collared', 'Freed'],
    defaultState: 'Static-Collared',
    create: ({ state }) => {
      const deer = new Wildlife('catalog-deer', 'deer', 0, 0, 0);
      if (state === 'Freed') deer.hitBySever();
      return {
        group: deer.group,
        update: (dt) => {
          deer.update(dt);
          deer.group.position.set(0, deer.group.position.y, 0);
        },
      };
    },
  },
  {
    id: 'bot_sentry_walker',
    name: 'Sentry Bot',
    category: 'wildlife_bots',
    biome: 'temperate_forest',
    sourceFile: 'src/entities/EnemyBot.ts',
    aliases: ['bot', 'sentry', 'sentry bot', 'walker'],
    tags: ['bot', 'patrol', 'mind_pulse'],
    footprint: { shape: 'circle', radius: 0.45, clearance: 0.4 },
    placement: {
      surface: 'any',
      walkable: false,
      blocksMovement: true,
      supportsInstancing: false,
      randomYaw: false,
      scaleRange: [1, 1],
    },
    wind: { enabled: false, swayAmplitude: 0, trunkAnchorY: 0 },
    useCase: 'Non-lethal patrol obstacle pacified with Mind Pulse.',
    states: ['Patrolling', 'Powered-Down'],
    defaultState: 'Patrolling',
    create: ({ state }) => {
      const bot = new EnemyBot('catalog-bot', 0, 0, 0, 0);
      if (state === 'Powered-Down') {
        bot.hitBySever();
        bot.hitBySever();
      }
      return {
        group: bot.group,
        update: (dt, elapsed) => {
          if (bot.calmed) {
            bot.update(dt, 100, 100, () => {});
          } else {
            bot.group.rotation.y = Math.sin(elapsed * 0.8) * 0.45;
            bot.update(dt, 100, 100, () => {});
            bot.group.position.set(0, 0, 0);
          }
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
