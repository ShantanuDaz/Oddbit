import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { PlatformRuntime, SolidCollider } from '../../core/Physics';
import type { CombatTarget, TabletDef, WalkableZone } from '../../core/types';
import type { Bird } from '../../entities/Bird';
import type { NPC } from '../../entities/NPC';
import type { Wildlife } from '../../entities/Wildlife';
import { GeometryCache } from '../../graphics/GeometryCache';
import { MaterialLibrary } from '../../graphics/MaterialLibrary';
import type { InteractiveToysSystem } from './InteractiveToys';

export interface CollectibleRuntime {
  id: string;
  x: number;
  y: number;
  z: number;
  collected: boolean;
  mesh: THREE.Group;
  baseY: number;
}

export interface TabletRuntime extends TabletDef {
  mesh: THREE.Group;
  promptBadge: THREE.Mesh;
}

export interface SymmetryPlateRuntime {
  id: string;
  x: number;
  y: number;
  z: number;
  active: boolean;
  ringMat: THREE.MeshStandardMaterial;
}

export interface ExitPortalRuntime {
  x: number;
  y: number;
  z: number;
  unlocked: boolean;
  group: THREE.Group;
  ringMat: THREE.MeshStandardMaterial;
  coreMesh: THREE.Mesh;
}

export interface LoadedLevel {
  platforms: PlatformRuntime[];
  platformMeshes: THREE.Object3D[];
  walkableZones: WalkableZone[];
  targets: CombatTarget[];
  wildlife: Wildlife[];
  birds: Bird[];
  npcs: NPC[];
  collectibles: CollectibleRuntime[];
  tablets: TabletRuntime[];
  symmetryPlates: SymmetryPlateRuntime[];
  crystals: THREE.Mesh[];
  exitPortal: ExitPortalRuntime;
  tutorialBarrier?: THREE.Group;
  windUniform: { value: number };
  heroPosUniform: { value: THREE.Vector3 };
  terrainHeightFn?: (x: number, z: number) => number;
  openPlanetRadius?: number;
  colliders?: SolidCollider[];
  waterY?: number;
  maxWadeDepth?: number;
  toys?: InteractiveToysSystem;
  restPoint?: {
    x: number;
    y: number;
    z: number;
    label: string;
    toast: string;
  };
  interactPoints?: Array<{
    x: number;
    y: number;
    z: number;
    radius?: number;
    label: string;
    onInteract: (audio: import('../../audio/SoundSynth').SoundSynth) => void;
  }>;
  lampMats?: import('three').MeshStandardMaterial[];
  /** Optional offset added to PLAYER_POS_UPDATE so sector-local 3D coords sync with macro Atlas. */
  worldOriginOffset?: { x: number; z: number };
  /** Optional enterable pocket interiors registered by this planet. */
  interiors?: import('./InteriorLoader').InteriorDefinition[];
  /** Optional lightweight per-frame sunbeam / fountain updater (zero allocations). */
  onVisualUpdate?: (dt: number, elapsed: number, nightFactor: number) => void;
}

export interface LevelHooks {
  onEnter?: (level: LoadedLevel) => void;
  onUpdate?: (
    dt: number,
    elapsed: number,
    level: LoadedLevel,
    extras?: {
      hero: import('../../entities/Hero').Hero;
      particles: import('../../graphics/ParticleSystem').ParticleSystem;
      audio: import('../../audio/SoundSynth').SoundSynth;
    }
  ) => void;
  onComplete?: (level: LoadedLevel) => void;
}

export function createLoreTablet(): {
  group: THREE.Group;
  promptBadge: THREE.Mesh;
} {
  const stoneMat = MaterialLibrary.getRuinsStoneMaterial();
  const flagstoneMat = MaterialLibrary.getFlagstoneMaterial();
  const runeMat = MaterialLibrary.getRootGlowMaterial();
  const slateMat = new THREE.MeshStandardMaterial({
    color: 0x2a3140,
    roughness: 0.8,
    metalness: 0.05,
  });

  const tg = new THREE.Group();

  const plinthGeo = GeometryCache.getOrCreate(
    'prop:lore-tablet-plinth',
    () => new RoundedBoxGeometry(1.16, 0.2, 0.48, 2, 0.05)
  );
  const plinth = new THREE.Mesh(plinthGeo, flagstoneMat);
  plinth.position.y = 0.1;
  plinth.castShadow = plinth.receiveShadow = true;

  const slabGeo = GeometryCache.getOrCreate(
    'prop:lore-tablet-stele',
    () => new RoundedBoxGeometry(0.92, 1.32, 0.26, 2, 0.07)
  );
  const slab = new THREE.Mesh(slabGeo, stoneMat);
  slab.position.y = 0.84;
  slab.castShadow = slab.receiveShadow = true;

  const faceGeo = GeometryCache.getOrCreate(
    'prop:lore-tablet-face',
    () => new RoundedBoxGeometry(0.68, 0.96, 0.05, 2, 0.02)
  );
  const face = new THREE.Mesh(faceGeo, slateMat);
  face.position.set(0, 0.86, 0.125);

  const runeGeo = GeometryCache.getOrCreate(
    'prop:lore-tablet-rune',
    () => new THREE.OctahedronGeometry(0.11, 0)
  );
  const rune = new THREE.Mesh(runeGeo, runeMat);
  rune.position.set(0, 1.08, 0.165);

  // Subtle glowing cyan rune lines flanking and below the embedded crystal
  const lineHGeo = GeometryCache.getOrCreate(
    'prop:lore-tablet-line-h',
    () => new RoundedBoxGeometry(0.42, 0.03, 0.02, 1, 0.008)
  );
  const lineVGeo = GeometryCache.getOrCreate(
    'prop:lore-tablet-line-v',
    () => new RoundedBoxGeometry(0.03, 0.34, 0.02, 1, 0.008)
  );
  const barTop = new THREE.Mesh(lineHGeo, runeMat);
  barTop.position.set(0, 0.82, 0.155);
  const barBot = new THREE.Mesh(lineHGeo, runeMat);
  barBot.scale.set(0.68, 1, 1);
  barBot.position.set(0, 0.66, 0.155);
  const sideL = new THREE.Mesh(lineVGeo, runeMat);
  sideL.position.set(-0.22, 1.06, 0.155);
  const sideR = new THREE.Mesh(lineVGeo, runeMat);
  sideR.position.set(0.22, 1.06, 0.155);

  const badge = new THREE.Mesh(runeGeo, runeMat);
  badge.position.set(0, 2.0, 0);
  badge.visible = false;

  tg.add(plinth, slab, face, rune, barTop, barBot, sideL, sideR, badge);
  return { group: tg, promptBadge: badge };
}
