export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export type OutfitType = 'Poncho' | 'Coat' | 'Vest';
export type HeadStyle = 'Crop' | 'Hood' | 'Braids' | 'Goggles' | 'BotanistHat';
export type WeaponConduit = 'Staff' | 'Lantern' | 'TuningFork' | 'Prism';

export interface HeroConfig {
  id: string;
  name: string;
  resonanceColor: string;
  cloakColor?: string;
  playerIndex?: number;
  outfitType: OutfitType;
  headStyle: HeadStyle;
  weaponConduit: WeaponConduit;
}

export interface PlatformDef {
  id: string;
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
  depth: number;
  color: number;
  trimColor?: number;
  floating?: boolean;
  bobAmplitude?: number;
  bobSpeed?: number;
}

export interface BridgeDef {
  id: string;
  from: Vec3;
  to: Vec3;
  width?: number;
}

export type WalkableZone =
  | { kind: 'rect'; minX: number; maxX: number; minZ: number; maxZ: number }
  | { kind: 'circle'; x: number; z: number; radius: number };

export interface SymmetryPlateDef {
  id: string;
  x: number;
  y: number;
  z: number;
}

export interface PropDef {
  type:
    | 'pillar'
    | 'arch'
    | 'tree'
    | 'ruinWall'
    | 'stasisPod'
    | 'openStasisPod'
    | 'rootArch'
    | 'crystal'
    | 'gear'
    | 'steppingStone';
  x: number;
  y: number;
  z: number;
  scale?: number;
  rotationY?: number;
  color?: number;
}

export interface DistantSceneryDef {
  kind: 'ruin' | 'bot';
  x: number;
  y: number;
  z: number;
  scale?: number;
}

export interface EnemySpawnDef {
  id: string;
  x: number;
  y: number;
  z: number;
  patrolRadius: number;
}

export interface WildlifeSpawnDef {
  id: string;
  kind: 'fox' | 'deer' | 'boar';
  x: number;
  y: number;
  z: number;
}

export interface CollectibleDef {
  id: string;
  kind: 'shard' | 'empathyHeart';
  x: number;
  y: number;
  z: number;
}

export interface TabletDef {
  id: string;
  x: number;
  y: number;
  z: number;
  title: string;
  lines: string[];
}

export interface NpcActionDef {
  id: string;
  label: string;
  targetPlanetId?: string;
}

export interface NpcDef {
  id: string;
  name: string;
  role: string;
  x: number;
  y: number;
  z: number;
  rotationY?: number;
  cloakColor: string;
  accentColor: string;
  lines: string[];
  actions?: NpcActionDef[];
}

export interface MapLandmarkDef {
  id: string;
  label: string;
  kind: 'spawn' | 'ship' | 'npc' | 'house' | 'overlook' | 'gate' | 'ruin' | 'treasure';
  x: number;
  z: number;
}

export interface LevelBiome {
  skyColor: number;
  fogColor: number;
  fogDensity: number;
  sunColor: number;
  hemiSky: number;
  hemiGround: number;
  grassColor: number;
}

export interface LevelDefinition {
  id: string;
  regionId: string;
  name: string;
  subtitle: string;
  biome: LevelBiome;
  spawn: Vec3;
  platforms: PlatformDef[];
  bridges?: BridgeDef[];
  walkableZones?: WalkableZone[];
  symmetryPlates?: SymmetryPlateDef[];
  props: PropDef[];
  enemies: EnemySpawnDef[];
  wildlife: WildlifeSpawnDef[];
  collectibles: CollectibleDef[];
  tablets: TabletDef[];
  npcs?: NpcDef[];
  landmarks?: MapLandmarkDef[];
  distantScenery?: DistantSceneryDef[];
  weather?: 'sunlit' | 'mist' | 'windy' | 'corrupted';
}

export interface HeroInputState {
  moveX: number;
  moveZ: number;
  aimX: number;
  aimY: number;
  aimZ: number;
  hasPointerAim: boolean;
  jumpPressed: boolean;
  dodgePressed: boolean;
  firePressed: boolean;
  interactPressed: boolean;
}
