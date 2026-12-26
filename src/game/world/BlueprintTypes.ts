/**
 * Shared Blueprint-First World Architecture types.
 * Single source of truth consumed by BOTH the 2.5D Interactive World Atlas UI
 * (`src/ui/PlanetMap.tsx` + `src/ui/map/`) and future 3D sector builders.
 */

export type BuildStatus = 'planned' | 'under-development' | 'live';

export type EntityKind =
  | 'static-building'
  | 'enterable-interior'
  | 'interactive-toy'
  | 'landmark'
  | 'npc-hub'
  | 'vehicle-spawn';

export type AssetLane = 'sculta' | 'cc0-pack' | 'procedural';

export type BiomeKind =
  | 'coastal-tech'
  | 'rainforest'
  | 'grand-city'
  | 'savanna'
  | 'ancient-future'
  | 'coral-lagoon'
  | 'snow-polar';

export type CollisionKind =
  | 'solid-box'
  | 'walkthrough-arch'
  | 'trigger-only'
  | 'none';

export type DoodleKind =
  | 'mountain'
  | 'pagoda'
  | 'ghat'
  | 'tree-cluster'
  | 'ferris'
  | 'penguin'
  | 'rocket'
  | 'townhouse'
  | 'sailboat'
  | 'acacia'
  | 'waterfall';

export interface Vec2 {
  x: number;
  z: number;
}

export interface MappedEntity {
  id: string;
  name: string;
  streetName?: string;
  kind: EntityKind;
  buildStatus: BuildStatus;
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  rotY: number;
  assetLane: AssetLane;
  assetRef?: string;
  interiorId?: string;
  collision: CollisionKind;
  roofColor?: string;
  wallColor?: string;
  tags?: string[];
  description?: string;
}

export interface StreetDef {
  id: string;
  name: string;
  width: number;
  points: Vec2[];
  kind: 'avenue' | 'alley' | 'boardwalk' | 'highway';
}

export interface SectorBlueprint {
  id: string;
  code: string;
  continentId: string;
  name: string;
  subtitle: string;
  buildStatus: BuildStatus;
  center: Vec2;
  radius: number;
  storySummary: string;
  themeTags: string[];
  streets: StreetDef[];
  entities: MappedEntity[];
}

export interface BridgeDef {
  id: string;
  name: string;
  fromContinentId: string;
  toContinentId: string;
  from: Vec2;
  to: Vec2;
  width: number;
  style: 'sky-bridge' | 'viaduct' | 'arch' | 'causeway' | 'polar-span';
}

export interface IsletDef {
  x: number;
  z: number;
  rx: number;
  rz: number;
  rot: number;
}

export interface ContinentDoodle {
  kind: DoodleKind;
  x: number;
  z: number;
  scale?: number;
}

export interface ContinentDef {
  id: string;
  index: number;
  name: string;
  earthEcho: string;
  subtitle: string;
  biome: BiomeKind;
  topColor: string;
  cliffColor: string;
  accentColor: string;
  labelPos: Vec2;
  polygon: Vec2[];
  islets?: IsletDef[];
  highwayLoop: Vec2[];
  doodles: ContinentDoodle[];
}

export interface PlanetBlueprint {
  planetId: string;
  name: string;
  subtitle: string;
  worldSize: number;
  halfSize: number;
  fullyExplored: boolean;
  continents: ContinentDef[];
  bridges: BridgeDef[];
  sectors: SectorBlueprint[];
}
