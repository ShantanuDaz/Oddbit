import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createAdditiveHalo } from '../core/Engine';
import { PALETTE } from '../core/Palette';
import { getTerrainHeightAt, type PlatformRuntime, type SolidCollider } from '../core/Physics';
import type { LevelDefinition, TabletDef, WalkableZone } from '../core/types';
import { GeometryCache } from '../graphics/GeometryCache';
import { MaterialLibrary } from '../graphics/MaterialLibrary';
import { BIRD_PALETTE, Bird } from '../entities/Bird';
import { EnemyBot } from '../entities/EnemyBot';
import { NPC } from '../entities/NPC';
import { Wildlife } from '../entities/Wildlife';
import { IslandBuilder } from './IslandBuilder';
import { FoliageScatter, type ContactShadowEntry } from './FoliageScatter';
import { PlacementGrid } from './PlacementGrid';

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
  platformMeshes: THREE.Group[];
  walkableZones: WalkableZone[];
  enemies: EnemyBot[];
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
}

export interface LevelHooks {
  onEnter?: (level: LoadedLevel) => void;
  onUpdate?: (dt: number, elapsed: number, level: LoadedLevel) => void;
  onComplete?: (level: LoadedLevel) => void;
}

export function createSymmetryMedallion(): {
  group: THREE.Group;
  ringMat: THREE.MeshStandardMaterial;
} {
  const stoneMat = MaterialLibrary.getFlagstoneMaterial();
  const trimMat = MaterialLibrary.getBrassMaterial();
  const plateGroup = new THREE.Group();

  const plinthGeo = GeometryCache.getOrCreate(
    'prop:medallion-plinth',
    () => new THREE.CylinderGeometry(0.86, 0.98, 0.18, 8)
  );
  const plinth = new THREE.Mesh(plinthGeo, stoneMat);
  plinth.position.y = 0.09;
  plinth.castShadow = true;
  plinth.receiveShadow = true;

  const collarGeo = GeometryCache.getOrCreate(
    'prop:medallion-collar',
    () => new THREE.CylinderGeometry(0.74, 0.78, 0.04, 8)
  );
  const collar = new THREE.Mesh(collarGeo, trimMat);
  collar.position.y = 0.175;
  collar.receiveShadow = true;

  const capGeo = GeometryCache.getOrCreate(
    'prop:medallion-cap',
    () => new THREE.CylinderGeometry(0.64, 0.68, 0.06, 8)
  );
  const cap = new THREE.Mesh(capGeo, stoneMat);
  cap.position.y = 0.2;
  cap.receiveShadow = true;

  const ringMat = new THREE.MeshStandardMaterial({
    color: PALETTE.ACTIVE_PLATE,
    emissive: PALETTE.ACTIVE_PLATE,
    emissiveIntensity: 1.15,
    roughness: 0.3,
  });
  const inlayGeo = GeometryCache.getOrCreate(
    'prop:medallion-inlay',
    () => new THREE.RingGeometry(0.4, 0.56, 8)
  );
  const inlay = new THREE.Mesh(inlayGeo, ringMat);
  inlay.rotation.x = -Math.PI / 2;
  inlay.position.y = 0.232;

  const runeGeo = GeometryCache.getOrCreate(
    'prop:medallion-rune',
    () => new THREE.OctahedronGeometry(0.11, 0)
  );
  const centerRune = new THREE.Mesh(runeGeo, ringMat);
  centerRune.scale.set(1, 0.35, 1);
  centerRune.position.y = 0.238;

  plateGroup.add(plinth, collar, cap, inlay, centerRune);
  return { group: plateGroup, ringMat };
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

export function createVineStoneGate(): THREE.Group {
  const gate = new THREE.Group();
  const stoneMat = MaterialLibrary.getRuinsStoneMaterial();
  const flagstoneMat = MaterialLibrary.getFlagstoneMaterial();
  const woodMat = MaterialLibrary.getWoodMaterial();
  const leafMat = MaterialLibrary.getGrassMaterial(0.3, 1.2);

  // Fluted LatheGeometry stone gateposts
  const pillarGeo = GeometryCache.getOrCreate('tutorial:gate-pillar-lathe', () => {
    const pts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.24, 0.0),
      new THREE.Vector2(0.22, 0.14),
      new THREE.Vector2(0.17, 0.2),
      new THREE.Vector2(0.16, 0.96),
      new THREE.Vector2(0.21, 1.06),
      new THREE.Vector2(0.23, 1.16),
      new THREE.Vector2(0.0, 1.2),
    ];
    return new THREE.LatheGeometry(pts, 10);
  });
  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(pillarGeo, stoneMat);
    pillar.position.set(side * 1.18, 0, 0);
    pillar.castShadow = pillar.receiveShadow = true;
    const cap = new THREE.Mesh(
      GeometryCache.getOrCreate('tutorial:gate-cap-v2', () => new THREE.CylinderGeometry(0.24, 0.25, 0.08, 10)),
      flagstoneMat
    );
    cap.position.set(side * 1.18, 1.21, 0);
    cap.castShadow = true;
    gate.add(pillar, cap);
  }

  // Two smooth cedar rails
  const railGeo = GeometryCache.getOrCreate(
    'tutorial:gate-rail',
    () => new THREE.CylinderGeometry(0.055, 0.055, 2.24, 10)
  );
  for (const ry of [0.4, 0.78]) {
    const rail = new THREE.Mesh(railGeo, woodMat);
    rail.rotation.z = Math.PI * 0.5;
    rail.position.y = ry;
    rail.castShadow = true;
    gate.add(rail);
  }

  // Curved TubeGeometry vines wrapped around the rails
  const vineGeo = GeometryCache.getOrCreate('tutorial:gate-vine-tube', () => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.05, 0.82, 0.05),
      new THREE.Vector3(-0.45, 0.72, -0.06),
      new THREE.Vector3(0.15, 0.84, 0.06),
      new THREE.Vector3(0.75, 0.62, -0.05),
      new THREE.Vector3(1.05, 0.42, 0.05),
    ]);
    return new THREE.TubeGeometry(curve, 12, 0.028, 5, false);
  });
  const vine = new THREE.Mesh(vineGeo, leafMat);
  vine.castShadow = true;
  gate.add(vine);

  // Small leaf clusters along the vines
  const leafGeo = GeometryCache.getOrCreate(
    'tutorial:gate-leaf',
    () => new RoundedBoxGeometry(0.22, 0.12, 0.18, 1, 0.05)
  );
  const leafCoords: Array<[number, number, number, number]> = [
    [-0.65, 0.82, 0.06, 0.2],
    [0.05, 0.76, -0.05, -0.18],
    [0.68, 0.83, 0.05, 0.25],
    [-0.35, 0.42, -0.05, -0.12],
    [0.45, 0.43, 0.05, 0.15],
  ];
  for (const [lx, ly, lz, rot] of leafCoords) {
    const leaf = new THREE.Mesh(leafGeo, leafMat);
    leaf.position.set(lx, ly, lz);
    leaf.rotation.y = rot;
    leaf.castShadow = true;
    gate.add(leaf);
  }

  return gate;
}

export const LevelLoader = {
  load(def: LevelDefinition, parent: THREE.Group): LoadedLevel {
    const platforms: PlatformRuntime[] = [];
    const platformMeshes: THREE.Group[] = [];
    const crystals: THREE.Mesh[] = [];
    const windUniform = { value: 0 };
    const heroPosUniform = { value: new THREE.Vector3() };

    // 1. Grounded Continuous Terrain + Stepped Forest Plateaus
    const placement = new PlacementGrid();
    placement.addCircle(def.spawn.x, def.spawn.z, 1.3, 0.5);

    if (def.bridges) {
      for (const b of def.bridges) {
        const minBx = Math.min(b.from.x, b.to.x) - (b.width ?? 1.25) * 0.5;
        const maxBx = Math.max(b.from.x, b.to.x) + (b.width ?? 1.25) * 0.5;
        const minBz = Math.min(b.from.z, b.to.z);
        const maxBz = Math.max(b.from.z, b.to.z);
        placement.addRect(minBx, maxBx, minBz, maxBz, 0.8);

        // Register turquoise forest stream beneath the bridge so trees never spawn in water
        const cx = (b.from.x + b.to.x) * 0.5;
        const cz = (b.from.z + b.to.z) * 0.5;
        placement.addRect(cx - 13.2, cx + 13.2, cz - 1.35, cz + 1.35, 0.7);
      }
    }
    if (def.symmetryPlates) {
      for (const sp of def.symmetryPlates) {
        placement.addCircle(sp.x, sp.z, 1.0, 0.7);
      }
    }
    for (const e of def.enemies) placement.addCircle(e.x, e.z, 0.9, 0.7);
    for (const w of def.wildlife) placement.addCircle(w.x, w.z, 0.85, 0.7);
    for (const t of def.tablets) placement.addCircle(t.x, t.z, 0.75, 0.7);

    parent.add(IslandBuilder.buildGroundedTerrain(def));
    for (let i = 0; i < def.platforms.length; i++) {
      const p = def.platforms[i];
      const hasShrine =
        (def.symmetryPlates?.some(
          (sp) =>
            Math.abs(sp.x - p.x) <= p.width * 0.5 &&
            Math.abs(sp.z - p.z) <= p.depth * 0.5
        ) ??
          false) ||
        def.props.some(
          (pr) =>
            pr.type === 'arch' &&
            Math.abs(pr.x - p.x) <= p.width * 0.5 &&
            Math.abs(pr.z - p.z) <= p.depth * 0.5
        );
      const hasSideTerrace = true;
      const group = IslandBuilder.buildIsland(p, {
        hasShrine,
        hasSideTerrace,
        placement,
      });
      parent.add(group);
      platformMeshes.push(group);

      platforms.push({
        ...p,
        currentY: p.y,
        baseY: p.y,
        phase: i * 1.1,
      });

      // Register raised side terrace surface so creatures & hero snap to its top (p.y + 0.42)
      if (p.width >= 10 && p.depth >= 8 && hasSideTerrace) {
        const stepW = p.width * 0.26;
        const stepD = p.depth * 0.28;
        const stepX = p.x - p.width * 0.34;
        const stepZ = p.z + p.depth * 0.26;
        platforms.push({
          id: `${p.id}-side-terrace`,
          x: stepX,
          y: p.y + 0.42,
          z: stepZ,
          width: stepW,
          height: 0.42,
          depth: stepD,
          color: p.color,
          currentY: p.y + 0.42,
          baseY: p.y + 0.42,
          phase: i * 1.1,
        });
      }
    }

    // 2. Bridges (+ walkable surface colliders so players never walk on empty air between terraces)
    if (def.bridges) {
      for (let i = 0; i < def.bridges.length; i++) {
        const b = def.bridges[i];
        parent.add(IslandBuilder.buildBridge(b));
        const cx = (b.from.x + b.to.x) * 0.5;
        const cz = (b.from.z + b.to.z) * 0.5;
        const cy = (b.from.y + b.to.y) * 0.5 + 0.05;
        const w = Math.max(b.width ?? 1.25, Math.abs(b.to.x - b.from.x) + 0.4);
        const d = Math.max(b.width ?? 1.25, Math.abs(b.to.z - b.from.z) + 0.4);
        platforms.push({
          id: `bridge-col-${b.id}`,
          x: cx,
          y: cy,
          z: cz,
          width: w,
          height: 0.3,
          depth: d,
          color: 0x9e6240,
          currentY: cy,
          baseY: cy,
          phase: 0,
        });
      }
    }

    // 3. Story Props (registered in PlacementGrid before foliage scatter)
    const shadowEntries: ContactShadowEntry[] = [];
    for (const prop of def.props) {
      const radius = IslandBuilder.getPropFootprintRadius(prop);
      let placedProp = prop;
      if (prop.type !== 'arch' && prop.type !== 'rootArch') {
        const spot = placement.findClearSpot(prop.x, prop.z, radius * 0.85, 2.0);
        if (spot && (spot.x !== prop.x || spot.z !== prop.z)) {
          placedProp = { ...prop, x: spot.x, z: spot.z };
        }
      }
      placement.addCircle(placedProp.x, placedProp.z, radius, 0.6);

      const propGroup = IslandBuilder.buildProp(placedProp, windUniform);
      parent.add(propGroup);
      IslandBuilder.collectPropShadows(placedProp, shadowEntries);
      if (placedProp.type === 'crystal' && propGroup.children[0]) {
        crystals.push(propGroup.children[0] as THREE.Mesh);
      }
    }

    // 4. Instanced Foliage & Wildflowers (respecting PlacementGrid)
    FoliageScatter.scatterGroundCover(
      def,
      parent,
      windUniform,
      heroPosUniform,
      shadowEntries,
      placement
    );

    // 4a. Single batched InstancedMesh for all static grounded contact shadows
    const shadowBatch = FoliageScatter.buildContactShadowBatch(shadowEntries);
    if (shadowBatch) {
      parent.add(shadowBatch);
    }

    // 4b. Distant Atmospheric Scenery (floating ruins & background Sentry Bots)
    if (def.distantScenery) {
      for (const item of def.distantScenery) {
        parent.add(IslandBuilder.buildDistantScenery(item));
      }
    }

    // 5. Symmetry Plates: Carved, beveled stone medallions with recessed glowing inlays
    const symmetryPlates: SymmetryPlateRuntime[] = [];
    if (def.symmetryPlates) {
      for (const sp of def.symmetryPlates) {
        const { group: plateGroup, ringMat } = createSymmetryMedallion();
        plateGroup.position.set(sp.x, sp.y, sp.z);
        parent.add(plateGroup);
        symmetryPlates.push({
          id: sp.id,
          x: sp.x,
          y: sp.y,
          z: sp.z,
          active: false,
          ringMat,
        });
      }
    }

    // 6. Enemies (Sentry Bots)
    const enemies: EnemyBot[] = [];
    for (const e of def.enemies) {
      const spawnY = getTerrainHeightAt(e.x, e.z, platforms);
      const bot = new EnemyBot(e.id, e.x, spawnY, e.z, e.patrolRadius);
      parent.add(bot.group);
      parent.add(bot.shadow);
      enemies.push(bot);
    }

    // 7. Wildlife
    const wildlife: Wildlife[] = [];
    for (const w of def.wildlife) {
      const spawnY = getTerrainHeightAt(w.x, w.z, platforms);
      const animal = new Wildlife(w.id, w.kind === 'boar' ? 'fox' : w.kind, w.x, spawnY, w.z);
      parent.add(animal.group);
      parent.add(animal.shadow);
      wildlife.push(animal);
    }

    // 7a. NPCs (friendly village/planet characters)
    const npcs: NPC[] = [];
    if (def.npcs) {
      for (const npcDef of def.npcs) {
        const npc = new NPC(npcDef);
        parent.add(npc.group);
        parent.add(npc.shadow);
        npcs.push(npc);
      }
    }

    // 7b. Ambient Soft-Geometric Birds (different colors; some flying, some sitting ~5s ± random ms)
    const birds: Bird[] = [];
    for (let i = 0; i < def.platforms.length; i++) {
      const p = def.platforms[i];
      if (p.width < 6) continue;
      const count = p.width >= 10 ? 3 : 2;
      for (let b = 0; b < count; b++) {
        const bx = p.x + (b - 1) * (p.width * 0.22);
        const bz = p.z + ((i + b) % 2 === 0 ? 1.8 : -1.8);
        const colorHex = BIRD_PALETTE[(i * 3 + b) % BIRD_PALETTE.length];
        const alwaysFly = b === count - 1 && i % 2 === 1;
        const spawnY = getTerrainHeightAt(bx, bz, platforms);
        const bird = new Bird(bx, spawnY, bz, colorHex, alwaysFly, i * 3 + b);
        parent.add(bird.group);
        parent.add(bird.shadow);
        birds.push(bird);
      }
    }

    // 8. Collectibles (Resonance Shards)
    const collectibles: CollectibleRuntime[] = [];
    const shardGeo = new THREE.OctahedronGeometry(0.28, 0);
    const shardMat = new THREE.MeshStandardMaterial({
      color: PALETTE.HERO2_CORE,
      emissive: PALETTE.HERO2_ACCENT,
      emissiveIntensity: 0.85,
      roughness: 0.25,
      flatShading: true,
    });
    for (const c of def.collectibles) {
      const cg = new THREE.Group();
      const mesh = new THREE.Mesh(shardGeo, shardMat);
      mesh.scale.set(0.85, 1.35, 0.85);
      cg.add(mesh);
      cg.add(createAdditiveHalo(PALETTE.HERO2_CORE, 0.4, 0.18));
      cg.position.set(c.x, c.y, c.z);
      parent.add(cg);
      collectibles.push({
        id: c.id,
        x: c.x,
        y: c.y,
        z: c.z,
        collected: false,
        mesh: cg,
        baseY: c.y,
      });
    }

    // 9. Lore Tablets
    const tablets: TabletRuntime[] = [];
    for (const t of def.tablets) {
      const { group: tg, promptBadge: badge } = createLoreTablet();
      tg.position.set(t.x, t.y, t.z);
      parent.add(tg);
      tablets.push({ ...t, mesh: tg, promptBadge: badge });
    }

    // 10. Exit Portal
    const lastPlatform = def.platforms[def.platforms.length - 1];
    const px = lastPlatform ? lastPlatform.x : 0;
    const py = lastPlatform ? lastPlatform.y : 0;
    const pz = lastPlatform ? lastPlatform.z : -12;

    const portalGroup = new THREE.Group();
    const ringMat = new THREE.MeshStandardMaterial({
      color: PALETTE.STONE_SLATE,
      emissive: PALETTE.RESONANCE_CYAN,
      emissiveIntensity: 0.35,
      roughness: 0.3,
    });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.1, 8, 24), ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.06;
    const coreMesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.38, 0),
      MaterialLibrary.getRootGlowMaterial()
    );
    coreMesh.position.y = 1.05;
    coreMesh.visible = false;
    portalGroup.add(ring, coreMesh);
    portalGroup.position.set(px, py, pz);
    parent.add(portalGroup);

    // 11. Walkable zones

    const walkableZones: WalkableZone[] =
      def.walkableZones && def.walkableZones.length > 0
        ? def.walkableZones
        : [
            ...def.platforms.map((p) => ({
              kind: 'rect' as const,
              minX: p.x - p.width * 0.5,
              maxX: p.x + p.width * 0.5,
              minZ: p.z - p.depth * 0.5,
              maxZ: p.z + p.depth * 0.5,
            })),
            ...(def.bridges ?? []).map((b) => ({
              kind: 'rect' as const,
              minX: Math.min(b.from.x, b.to.x) - (b.width ?? 1.25) * 0.5,
              maxX: Math.max(b.from.x, b.to.x) + (b.width ?? 1.25) * 0.5,
              minZ: Math.min(b.from.z, b.to.z) - 0.2,
              maxZ: Math.max(b.from.z, b.to.z) + 0.2,
            })),
          ];

    return {
      platforms,
      platformMeshes,
      walkableZones,
      enemies,
      wildlife,
      birds,
      npcs,
      collectibles,
      tablets,
      symmetryPlates,
      crystals,
      exitPortal: {
        x: px,
        y: py,
        z: pz,
        unlocked: false,
        group: portalGroup,
        ringMat,
        coreMesh,
      },
      windUniform,
      heroPosUniform,
    };
  },
};
