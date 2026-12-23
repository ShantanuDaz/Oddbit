import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { PALETTE } from '../core/Palette';
export { getTerrainHeightAt } from '../core/Physics';
import type {
  BridgeDef,
  DistantSceneryDef,
  LevelDefinition,
  PlatformDef,
  PropDef,
} from '../core/types';
import { CharacterFactory } from '../entities/CharacterFactory';
import { GeometryCache } from '../graphics/GeometryCache';
import { MaterialLibrary } from '../graphics/MaterialLibrary';
import { FoliageScatter, type ContactShadowEntry } from './FoliageScatter';
import type { PlacementGrid } from './PlacementGrid';

export function createBaseGrassSlab(width = 3.2, depth = 3.2, y = 0): THREE.Group {
  const group = new THREE.Group();
  const minDim = Math.min(width, depth);
  const deckHeight = 0.34;
  const deckRadius = Math.min(0.1, minDim * 0.04);
  const deckGeo = GeometryCache.getOrCreate(
    `deck:${width.toFixed(2)}:${deckHeight}:${depth.toFixed(2)}:${deckRadius.toFixed(2)}`,
    () => new RoundedBoxGeometry(width, deckHeight, depth, 2, deckRadius)
  );
  const deckMat = MaterialLibrary.getGrassMaterial(y - 0.35, y + 0.15);
  const deck = new THREE.Mesh(deckGeo, deckMat);
  deck.position.y = -deckHeight * 0.5;
  deck.castShadow = true;
  deck.receiveShadow = true;
  group.add(deck);
  return group;
}

export function createOchrePathTile(): THREE.Mesh {
  const tileGeo = GeometryCache.getOrCreate(
    'path:ochre-tile',
    () => new RoundedBoxGeometry(0.96, 0.08, 0.96, 2, 0.04)
  );
  const tile = new THREE.Mesh(tileGeo, MaterialLibrary.getSandyOchreMaterial());
  tile.position.y = 0.04;
  tile.castShadow = true;
  tile.receiveShadow = true;
  return tile;
}

export function createLimestoneCliffBlock(width = 2.4, height = 1.2, depth = 2.4, baseBottom = -0.45, topY = 0.75): THREE.Mesh {
  const minDim = Math.min(width, depth);
  const radius = Math.min(0.14, minDim * 0.06);
  const cliffGeo = GeometryCache.getOrCreate(
    `terrace-base:${width.toFixed(2)}:${height.toFixed(2)}:${depth.toFixed(2)}:${radius.toFixed(2)}`,
    () => new RoundedBoxGeometry(width + 0.35, height, depth + 0.35, 2, radius)
  );
  const cliffMat = MaterialLibrary.getLimestoneCliffMaterial(baseBottom, topY);
  const mesh = new THREE.Mesh(cliffGeo, cliffMat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function createSteppedTerraceBlock(stepW = 2.6, stepD = 2.2, y = 0): THREE.Group {
  const group = new THREE.Group();
  const cliffMat = MaterialLibrary.getLimestoneCliffMaterial(y - 0.45, y + 0.45);
  const grassMat = MaterialLibrary.getGrassMaterial(y - 0.35, y + 0.25);
  const stepBlockGeo = GeometryCache.getOrCreate(
    `terrace-step:${stepW.toFixed(2)}:${stepD.toFixed(2)}`,
    () => new RoundedBoxGeometry(stepW, 0.42, stepD, 2, 0.08)
  );
  const stepGrassGeo = GeometryCache.getOrCreate(
    `terrace-grass:${stepW.toFixed(2)}:${stepD.toFixed(2)}`,
    () => new RoundedBoxGeometry(stepW * 0.98, 0.16, stepD * 0.98, 2, 0.06)
  );
  const stepBlock = new THREE.Mesh(stepBlockGeo, cliffMat);
  stepBlock.position.y = 0.21;
  stepBlock.castShadow = true;
  stepBlock.receiveShadow = true;
  const stepGrass = new THREE.Mesh(stepGrassGeo, grassMat);
  stepGrass.position.y = 0.43;
  stepGrass.castShadow = true;
  stepGrass.receiveShadow = true;
  group.add(stepBlock, stepGrass);
  return group;
}

export function createWaterCanalTile(channelLen = 3.8): THREE.Group {
  const group = new THREE.Group();
  const waterMat = MaterialLibrary.getAetherWaterMaterial();
  const earthMat = MaterialLibrary.getClayColorMaterial('canal-earth-bank', 0x7a6552);
  const grassMat = MaterialLibrary.getGrassMaterial(0.02, 0.14);
  const boulderCoolMat = MaterialLibrary.getClayColorMaterial('canal-boulder-cool', 0x8a8d8f);
  const boulderWarmMat = MaterialLibrary.getClayColorMaterial('canal-boulder-warm', 0xa8a298);
  const lilyMat = MaterialLibrary.getVinylMaterial('canal-lilypad', 0x54a84e, 0.48);
  const reedMat = MaterialLibrary.getGrassMaterial(0, 0.5);
  const cattailTipMat = MaterialLibrary.getClayColorMaterial('canal-cattail-tip', 0x7a4e2d);

  // Recessed turquoise water strip (no rectangular brown box frame)
  const waterGeo = GeometryCache.getOrCreate(`canal-water-strip:${channelLen.toFixed(2)}`, () => {
    const g = new THREE.PlaneGeometry(0.96, channelLen - 0.06, 2, 6);
    g.rotateX(-Math.PI / 2);
    return g;
  });
  const water = new THREE.Mesh(waterGeo, waterMat);
  water.position.y = 0.055;
  water.castShadow = false;
  water.receiveShadow = true;
  group.add(water);

  // Chamfered earth + grass shoulder banks flanking the recessed stream
  const bankEarthGeo = GeometryCache.getOrCreate(
    `canal-bank-earth-v4:${channelLen.toFixed(2)}`,
    () => new THREE.BoxGeometry(0.45, 0.11, channelLen)
  );
  const bankGrassGeo = GeometryCache.getOrCreate(
    `canal-bank-grass:${channelLen.toFixed(2)}`,
    () => new RoundedBoxGeometry(0.43, 0.068, channelLen - 0.02, 1, 0.025)
  );
  for (const side of [-1, 1]) {
    const earth = new THREE.Mesh(bankEarthGeo, earthMat);
    earth.position.set(side * 0.62, 0.035, 0);
    earth.receiveShadow = true;
    const grass = new THREE.Mesh(bankGrassGeo, grassMat);
    grass.position.set(side * 0.62, 0.098, 0);
    grass.receiveShadow = true;
    grass.castShadow = true;
    group.add(earth, grass);
  }

  // 13 varied overlapping smooth river boulders lining the banks
  const boulderGeo = GeometryCache.getOrCreate('canal:river-boulder-v3', () => {
    const g = new THREE.DodecahedronGeometry(0.14, 0);
    g.scale(1.15, 0.72, 0.98);
    return g;
  });
  const boulders: Array<[number, number, number, number, number, boolean]> = [
    [-0.46, -1.52, 1.32, 0.2, 0.11, false],
    [-0.56, -1.28, 0.85, 1.1, 0.125, true],
    [-0.42, -0.82, 1.05, 0.7, 0.1, true],
    [-0.52, -0.22, 1.38, 2.2, 0.115, false],
    [-0.5, 0.78, 1.24, 1.5, 0.115, false],
    [-0.46, 1.38, 0.95, 2.7, 0.11, true],
    [0.48, -1.42, 1.18, 0.9, 0.11, true],
    [0.54, -0.96, 0.76, 1.9, 0.12, false],
    [0.44, -0.38, 1.35, 0.3, 0.115, false],
    [0.52, 0.28, 0.92, 2.4, 0.12, true],
    [0.46, 0.92, 1.28, 1.2, 0.11, false],
    [0.54, 1.46, 0.84, 0.6, 0.12, true],
  ];
  for (const [bx, bz, s, ry, by, warm] of boulders) {
    const b = new THREE.Mesh(boulderGeo, warm ? boulderWarmMat : boulderCoolMat);
    b.position.set(bx, by, bz);
    b.scale.set(s, s * 0.85, s * 1.08);
    b.rotation.set(0.08 * Math.sin(ry), ry, 0.06 * Math.cos(ry));
    b.castShadow = true;
    b.receiveShadow = true;
    group.add(b);
  }

  // 1 notched floating lily pad
  const lilyGeo = GeometryCache.getOrCreate(
    'canal:lilypad-v4',
    () => new THREE.CylinderGeometry(0.16, 0.16, 0.014, 8, 1, false, 0.28, Math.PI * 1.82)
  );
  const lilyPad = new THREE.Mesh(lilyGeo, lilyMat);
  lilyPad.position.set(0.1, 0.066, -0.15);
  lilyPad.rotation.y = 0.7;
  lilyPad.receiveShadow = true;
  group.add(lilyPad);

  // 2 small bank clumps of cattail reeds with brown cylinder tips
  const stalkGeo = GeometryCache.getOrCreate(
    'canal:cattail-stalk-v3',
    () => new THREE.CylinderGeometry(0.011, 0.014, 0.42, 4)
  );
  const tipGeo = GeometryCache.getOrCreate(
    'canal:cattail-tip-v3',
    () => new THREE.CylinderGeometry(0.025, 0.025, 0.11, 5)
  );
  const clumps: Array<[number, number, Array<[number, number, number, number]>]> = [
    [
      -0.55,
      -0.58,
      [
        [0, 0, 0.08, 0.04],
        [0.05, 0.05, -0.06, -0.08],
      ],
    ],
    [
      0.54,
      0.64,
      [
        [0, 0, -0.07, 0.05],
        [-0.05, 0.06, 0.08, -0.06],
      ],
    ],
  ];
  for (const [cx, cz, stalks] of clumps) {
    for (const [ox, oz, rx, rz] of stalks) {
      const stalkPivot = new THREE.Group();
      stalkPivot.position.set(cx + ox, 0.11, cz + oz);
      stalkPivot.rotation.set(rx, 0, rz);
      const stalk = new THREE.Mesh(stalkGeo, reedMat);
      stalk.position.y = 0.21;
      const tip = new THREE.Mesh(tipGeo, cattailTipMat);
      tip.position.y = 0.36;
      stalkPivot.add(stalk, tip);
      group.add(stalkPivot);
    }
  }

  return group;
}

export function createStoneRuinArch(): THREE.Group {
  const group = new THREE.Group();
  const stoneMat = MaterialLibrary.getRuinsStoneMaterial();
  const flagstoneMat = MaterialLibrary.getFlagstoneMaterial();
  const vineMat = MaterialLibrary.getGrassMaterial(0.4, 2.2);
  const blockCount = 7;
  const archRadius = 1.35;

  const plinthGeo = GeometryCache.getOrCreate(
    'prop:arch-plinth-v2',
    () => new RoundedBoxGeometry(0.84, 0.22, 0.84, 1, 0.06)
  );
  const blockGeo = GeometryCache.getOrCreate(
    'prop:arch-block-s1',
    () => new RoundedBoxGeometry(0.64, 0.54, 0.6, 1, 0.08)
  );
  const grooveGeo = GeometryCache.getOrCreate(
    'prop:arch-groove',
    () => new RoundedBoxGeometry(0.72, 0.07, 0.7, 1, 0.02)
  );
  const baseGeo = GeometryCache.getOrCreate(
    'prop:arch-base-s1',
    () => new RoundedBoxGeometry(0.66, 0.92, 0.66, 1, 0.08)
  );
  for (const side of [-1, 1]) {
    const plinth = new THREE.Mesh(plinthGeo, flagstoneMat);
    plinth.position.set(side * archRadius, 0.11, 0);
    plinth.castShadow = plinth.receiveShadow = true;
    const base = new THREE.Mesh(baseGeo, stoneMat);
    base.position.set(side * archRadius, 0.56, 0);
    base.castShadow = base.receiveShadow = true;
    const groove = new THREE.Mesh(grooveGeo, flagstoneMat);
    groove.position.set(side * archRadius, 0.94, 0);
    group.add(plinth, base, groove);
  }
  for (let i = 0; i < blockCount; i++) {
    const theta = (i / (blockCount - 1)) * Math.PI;
    const bx = Math.cos(theta) * archRadius;
    const by = 1.02 + Math.sin(theta) * archRadius;
    const block = new THREE.Mesh(blockGeo, i === 3 ? flagstoneMat : stoneMat);
    block.position.set(bx, by, 0);
    block.rotation.z = theta - Math.PI * 0.5;
    block.castShadow = block.receiveShadow = true;
    group.add(block);
  }

  // 2 draping TubeGeometry ivy vines hugging the curved stone masonry snugly
  const vine1Geo = GeometryCache.getOrCreate('prop:arch-vine-1-v2', () => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.72, 2.22, 0.23),
      new THREE.Vector3(-1.08, 1.9, 0.24),
      new THREE.Vector3(-1.3, 1.4, 0.24),
      new THREE.Vector3(-1.33, 0.9, 0.23),
    ]);
    return new THREE.TubeGeometry(curve, 10, 0.032, 5, false);
  });
  const vine2Geo = GeometryCache.getOrCreate('prop:arch-vine-2-v2', () => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.42, 2.34, -0.23),
      new THREE.Vector3(0.92, 2.06, -0.24),
      new THREE.Vector3(1.24, 1.62, -0.24),
    ]);
    return new THREE.TubeGeometry(curve, 8, 0.03, 5, false);
  });
  const vine1 = new THREE.Mesh(vine1Geo, vineMat);
  const vine2 = new THREE.Mesh(vine2Geo, vineMat);
  vine1.castShadow = vine2.castShadow = false;
  group.add(vine1, vine2);

  return group;
}

export function createStasisPod(): THREE.Group {
  const group = new THREE.Group();
  const stoneMat = MaterialLibrary.getRuinsStoneMaterial();
  const titaniumMat = MaterialLibrary.getBrushedMetalMaterial('titanium', 0x9aa4b2);
  const stripMat = MaterialLibrary.getFrostedAcrylicMaterial('pod-status', 0x7ce8d8, 0x7ce8d8, 0.55);

  const plinthGeo = GeometryCache.getOrCreate(
    'prop:pod-plinth',
    () => new THREE.CylinderGeometry(0.76, 0.86, 0.24, 18)
  );
  const capRingGeo = GeometryCache.getOrCreate(
    'prop:pod-cap-ring',
    () => new THREE.CylinderGeometry(0.7, 0.72, 0.1, 18)
  );
  const spineGeo = GeometryCache.getOrCreate(
    'prop:pod-spine',
    () => new RoundedBoxGeometry(0.24, 1.48, 0.14, 1, 0.04)
  );
  const stripGeo = GeometryCache.getOrCreate(
    'prop:pod-strip',
    () => new RoundedBoxGeometry(0.06, 1.16, 0.04, 1, 0.015)
  );
  const glassDomeGeo = GeometryCache.getOrCreate('prop:pod-glass-lathe', () => {
    const pts = [
      new THREE.Vector2(0.64, 0.29),
      new THREE.Vector2(0.64, 1.61),
      new THREE.Vector2(0.56, 1.92),
      new THREE.Vector2(0.36, 2.15),
      new THREE.Vector2(0.0, 2.25),
    ];
    return new THREE.LatheGeometry(pts, 18);
  });
  const pillowGeo = GeometryCache.getOrCreate(
    'prop:pod-pillow',
    () => new RoundedBoxGeometry(0.54, 0.3, 0.46, 1, 0.08)
  );

  const plinth = new THREE.Mesh(plinthGeo, stoneMat);
  plinth.position.y = 0.12;
  plinth.castShadow = plinth.receiveShadow = true;

  const lowerCap = new THREE.Mesh(capRingGeo, titaniumMat);
  lowerCap.position.y = 0.28;

  const spine = new THREE.Mesh(spineGeo, titaniumMat);
  spine.position.set(0, 0.96, -0.62);
  spine.castShadow = true;

  const statusStrip = new THREE.Mesh(stripGeo, stripMat);
  statusStrip.position.set(0, 0.96, -0.69);

  const pillowMat = MaterialLibrary.getVinylMaterial('pod-pillow', PALETTE.STONE_MID, 0.62);
  const pillow = new THREE.Mesh(pillowGeo, pillowMat);
  pillow.position.set(0, 0.45, -0.14);
  pillow.rotation.x = -0.35;

  const citizen = CharacterFactory.createStasisCitizen();
  citizen.position.set(0, 0.66, 0.04);

  const glassMat = MaterialLibrary.getStasisGlassMaterial();
  const glassDome = new THREE.Mesh(glassDomeGeo, glassMat);

  group.add(
    plinth,
    lowerCap,
    spine,
    statusStrip,
    pillow,
    citizen,
    glassDome
  );
  return group;
}

/**
 * Builds Grounded Soft-Geometric Forest Terrain:
 * 1. Continuous expansive base grass/earth terrain plane extending beyond camera edges
 * 2. Grounded stepped RoundedBoxGeometry (segments: 2) limestone terraces & grass plateaus
 * 3. Recessed turquoise forest streams (#1CA3C4) + 4-5 plank rounded cedar bridges (#9E6240)
 * 4. Semicircular 9-block stone arches & cylindrical glass-and-brass Stasis Pods
 */
export const IslandBuilder = {
  buildGroundedTerrain(def: LevelDefinition): THREE.Group {
    const group = new THREE.Group();

    // Expansive continuous grass/earth plane so no empty void is ever visible
    const groundGeo = GeometryCache.getOrCreate('terrain:base-plane', () => {
      const g = new THREE.PlaneGeometry(240, 240);
      g.rotateX(-Math.PI / 2);
      return g;
    });
    const groundMat = MaterialLibrary.getGrassMaterial(-1.2, 0.35);
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.position.y = -0.35;
    ground.receiveShadow = true;
    group.add(ground);

    // Recessed turquoise forest streams (#1CA3C4) beneath bridges
    if (def.bridges && def.bridges.length > 0) {
      const waterMat = MaterialLibrary.getAetherWaterMaterial();
      const bankMat = MaterialLibrary.getFlagstoneMaterial();
      const streamGeo = GeometryCache.getOrCreate(
        'terrain:forest-stream',
        () => new RoundedBoxGeometry(26, 0.14, 2.2, 2, 0.04)
      );
      const bankGeo = GeometryCache.getOrCreate(
        'terrain:stream-bank',
        () => new RoundedBoxGeometry(26.4, 0.16, 0.45, 2, 0.05)
      );

      for (const b of def.bridges) {
        const cx = (b.from.x + b.to.x) * 0.5;
        const cz = (b.from.z + b.to.z) * 0.5;
        const cy = Math.min(b.from.y, b.to.y) - 0.32;
        const stream = new THREE.Mesh(streamGeo, waterMat);
        stream.position.set(cx, cy, cz);
        stream.receiveShadow = true;

        const bankN = new THREE.Mesh(bankGeo, bankMat);
        bankN.position.set(cx, cy + 0.02, cz - 1.2);
        bankN.receiveShadow = true;
        const bankS = new THREE.Mesh(bankGeo, bankMat);
        bankS.position.set(cx, cy + 0.02, cz + 1.2);
        bankS.receiveShadow = true;

        group.add(stream, bankN, bankS);
      }
    }

    return group;
  },

  buildIsland(
    p: PlatformDef,
    options: { hasShrine?: boolean; hasSideTerrace?: boolean; placement?: PlacementGrid } = {}
  ): THREE.Group {
    const { hasShrine = false, hasSideTerrace = true, placement } = options;
    const group = new THREE.Group();
    const minDim = Math.min(p.width, p.depth);
    // Grounded base extends smoothly down into the continuous terrain (-0.38)
    const baseBottom = -0.45;
    const totalRise = Math.max(0.45, p.y - baseBottom);
    const cliffMat = MaterialLibrary.getLimestoneCliffMaterial(baseBottom, p.y);

    // Layer 1: Grounded stepped RoundedBoxGeometry (segments: 2) limestone terrace
    const skirtHeight = totalRise;
    const skirtRadius = Math.min(0.14, minDim * 0.06);
    const skirtGeo = GeometryCache.getOrCreate(
      `terrace-base:${p.width.toFixed(2)}:${skirtHeight.toFixed(2)}:${p.depth.toFixed(2)}:${skirtRadius.toFixed(2)}`,
      () => new RoundedBoxGeometry(p.width + 0.35, skirtHeight, p.depth + 0.35, 2, skirtRadius)
    );
    const skirtMesh = new THREE.Mesh(skirtGeo, cliffMat);
    skirtMesh.position.y = -skirtHeight * 0.5 - 0.12;
    skirtMesh.castShadow = true;
    skirtMesh.receiveShadow = true;
    group.add(skirtMesh);

    // Layer 2: Smooth rounded grass plateau (or stone slab when trimColor is omitted)
    const deckHeight = 0.34;
    const deckRadius = Math.min(0.1, minDim * 0.04);
    const deckGeo = GeometryCache.getOrCreate(
      `deck:${p.width.toFixed(2)}:${deckHeight}:${p.depth.toFixed(2)}:${deckRadius.toFixed(2)}`,
      () => new RoundedBoxGeometry(p.width, deckHeight, p.depth, 2, deckRadius)
    );
    const deckMat =
      p.trimColor !== undefined
        ? MaterialLibrary.getGrassMaterial(p.y - 0.35, p.y + 0.15)
        : MaterialLibrary.getRuinsStoneMaterial();
    const deck = new THREE.Mesh(deckGeo, deckMat);
    deck.position.y = -deckHeight * 0.5;
    deck.castShadow = true;
    deck.receiveShadow = true;
    group.add(deck);

    const flagstoneMat = MaterialLibrary.getFlagstoneMaterial();
    const sandyMat = MaterialLibrary.getSandyOchreMaterial();
    const terracottaMat = MaterialLibrary.getTerracottaMaterial();
    const copingMat = MaterialLibrary.getRuinsStoneMaterial();

    // Clean stepped side terrace ledge on larger islands
    if (p.width >= 10 && p.depth >= 8) {
      if (hasSideTerrace) {
        const grassMat = MaterialLibrary.getGrassMaterial(p.y - 0.35, p.y + 0.25);
        const stepW = p.width * 0.26;
        const stepD = p.depth * 0.28;
        const stepBlockGeo = GeometryCache.getOrCreate(
          `terrace-step:${stepW.toFixed(2)}:${stepD.toFixed(2)}`,
          () => new RoundedBoxGeometry(stepW, 0.42, stepD, 2, 0.08)
        );
        const stepGrassGeo = GeometryCache.getOrCreate(
          `terrace-grass:${stepW.toFixed(2)}:${stepD.toFixed(2)}`,
          () => new RoundedBoxGeometry(stepW * 0.98, 0.16, stepD * 0.98, 2, 0.06)
        );
        const stepX = -p.width * 0.34;
        const stepZ = p.depth * 0.26;
        const stepBlock = new THREE.Mesh(stepBlockGeo, cliffMat);
        stepBlock.position.set(stepX, 0.12, stepZ);
        stepBlock.castShadow = true;
        stepBlock.receiveShadow = true;
        const stepGrass = new THREE.Mesh(stepGrassGeo, grassMat);
        stepGrass.position.set(stepX, 0.34, stepZ);
        stepGrass.castShadow = true;
        stepGrass.receiveShadow = true;
        group.add(stepBlock, stepGrass);

        placement?.addRect(
          p.x + stepX - stepW * 0.5,
          p.x + stepX + stepW * 0.5,
          p.z + stepZ - stepD * 0.5,
          p.z + stepZ + stepD * 0.5,
          0.65
        );
      }

      // Raised stone-stepped shrine / Symmetry Gate dais (only on platforms with a shrine or gate)
      if (hasShrine) {
        const tierW = p.width * 0.42;
        const tierD = p.depth * 0.22;
        const tier1Geo = GeometryCache.getOrCreate(
          `shrine-t1:${tierW.toFixed(2)}:${tierD.toFixed(2)}`,
          () => new RoundedBoxGeometry(tierW, 0.18, tierD, 2, 0.06)
        );
        const tier1 = new THREE.Mesh(tier1Geo, flagstoneMat);
        tier1.position.set(0, 0.08, -p.depth * 0.28);
        tier1.castShadow = true;
        tier1.receiveShadow = true;

        const tier2Geo = GeometryCache.getOrCreate(
          `shrine-t2:${(tierW * 0.72).toFixed(2)}:${(tierD * 0.68).toFixed(2)}`,
          () => new RoundedBoxGeometry(tierW * 0.72, 0.16, tierD * 0.68, 2, 0.06)
        );
        const tier2 = new THREE.Mesh(tier2Geo, copingMat);
        tier2.position.set(0, 0.2, -p.depth * 0.3);
        tier2.castShadow = true;
        tier2.receiveShadow = true;
        group.add(tier1, tier2);

        placement?.addRect(
          p.x - tierW * 0.5,
          p.x + tierW * 0.5,
          p.z - p.depth * 0.28 - tierD * 0.5,
          p.z - p.depth * 0.28 + tierD * 0.5,
          0.6
        );
      }

      // Neat slightly raised rounded ochre stone path tiles (#D9A760) via InstancedMesh
      // Use a single shared 1.00u grid so the main path and east branch share uniform seams
      const step = 1.0;
      const tilePositions: Array<{ x: number; z: number; sx: number; sz: number }> = [];
      const mainCount = Math.max(4, Math.floor((p.depth * 0.66) / step));
      const startZ = Math.round(p.depth * 0.38);
      for (let i = 0; i < mainCount; i++) {
        const tz = startZ - i * step;
        tilePositions.push({ x: -0.5, z: tz, sx: 0.96, sz: 0.96 });
        tilePositions.push({ x: 0.5, z: tz, sx: 0.96, sz: 0.96 });
      }
      const eastCount = Math.max(2, Math.floor((p.width * 0.44) / step));
      const branchZ = startZ - Math.floor(mainCount * 0.5) * step;
      for (let i = 1; i <= eastCount; i++) {
        const tx = 0.5 + i * step;
        tilePositions.push({ x: tx, z: branchZ, sx: 0.96, sz: 0.96 });
        tilePositions.push({ x: tx, z: branchZ + step, sx: 0.96, sz: 0.96 });
      }

      placement?.addRect(
        p.x - 1.0,
        p.x + 1.0,
        p.z + startZ - (mainCount - 1) * step - 0.5,
        p.z + startZ + 0.5,
        0.65
      );
      placement?.addRect(
        p.x + 1.0,
        p.x + 0.5 + eastCount * step + 0.5,
        p.z + branchZ - 0.5,
        p.z + branchZ + step + 0.5,
        0.65
      );

      const tileGeo = GeometryCache.getOrCreate(
        'path:ochre-tile',
        () => new RoundedBoxGeometry(0.96, 0.08, 0.96, 2, 0.04)
      );
      const tileInst = new THREE.InstancedMesh(tileGeo, sandyMat, tilePositions.length);
      const dummy = new THREE.Object3D();
      for (let i = 0; i < tilePositions.length; i++) {
        const tp = tilePositions[i];
        dummy.position.set(tp.x, 0.025, tp.z);
        dummy.scale.set(tp.sx, 1, tp.sz);
        dummy.updateMatrix();
        tileInst.setMatrixAt(i, dummy.matrix);
      }
      tileInst.instanceMatrix.needsUpdate = true;
      tileInst.receiveShadow = true;
      tileInst.castShadow = false;
      group.add(tileInst);
    }

    if (p.width >= 14) {
      // Natural Stream Canal (#28A8C2) with river pebbles and bank reeds
      const channelLen = p.depth * 0.68;
      const channelX = -p.width * 0.27;
      const canal = createWaterCanalTile(channelLen);
      canal.position.set(channelX, -0.05, 0);
      group.add(canal);

      placement?.addRect(
        p.x + channelX - 0.72,
        p.x + channelX + 0.72,
        p.z - channelLen * 0.5 - 0.14,
        p.z + channelLen * 0.5 + 0.14,
        0.65
      );
    }

    // Subtle terracotta corner accent on non-grass ruin platforms
    if (p.trimColor === undefined) {
      const trimGeo = GeometryCache.getOrCreate(
        `ruin-trim:${p.width.toFixed(2)}:${p.depth.toFixed(2)}`,
        () => new RoundedBoxGeometry(p.width * 0.92, 0.06, p.depth * 0.92, 2, 0.03)
      );
      const trim = new THREE.Mesh(trimGeo, terracottaMat);
      trim.position.y = 0.015;
      trim.receiveShadow = true;
      group.add(trim);
    }

    group.position.set(p.x, p.y, p.z);
    return group;
  },

  buildBridge(bridge: BridgeDef): THREE.Group {
    const group = new THREE.Group();
    const dx = bridge.to.x - bridge.from.x;
    const dy = bridge.to.y - bridge.from.y;
    const dz = bridge.to.z - bridge.from.z;
    const dist = Math.hypot(dx, dz);
    // Clean 4-5 plank rounded cedar bridge (#9E6240)
    const plankCount = Math.max(4, Math.min(5, Math.round(dist / 0.65) || 5));
    const width = bridge.width ?? 1.25;
    const plankDepth = Math.min(0.46, Math.max(0.32, (dist / plankCount) * 0.82));

    const cedarMat = MaterialLibrary.getWoodMaterial();
    const darkWoodMat = MaterialLibrary.getDarkWoodMaterial();

    const plankGeo = GeometryCache.getOrCreate(
      `bridge:plank-s1:${width.toFixed(2)}:${plankDepth.toFixed(2)}`,
      () => new RoundedBoxGeometry(width, 0.13, plankDepth, 1, 0.045)
    );
    const yaw = Math.atan2(dx, dz);
    const perpX = Math.cos(yaw);
    const perpZ = -Math.sin(yaw);

    for (let i = 0; i < plankCount; i++) {
      const t = (i + 0.5) / plankCount;
      const plank = new THREE.Mesh(plankGeo, cedarMat);
      plank.position.set(
        bridge.from.x + dx * t,
        bridge.from.y + dy * t - 0.02 + Math.sin(t * Math.PI) * 0.1,
        bridge.from.z + dz * t
      );
      plank.rotation.y = yaw;
      plank.castShadow = true;
      plank.receiveShadow = true;
      group.add(plank);
    }

    // Tapered LatheGeometry corner posts (flush with bottom of planks) & curved TubeGeometry rails
    const postGeo = GeometryCache.getOrCreate('bridge:post-lathe', () => {
      const pts = [
        new THREE.Vector2(0.0, -0.24),
        new THREE.Vector2(0.085, -0.24),
        new THREE.Vector2(0.072, 0.14),
        new THREE.Vector2(0.088, 0.19),
        new THREE.Vector2(0.06, 0.24),
        new THREE.Vector2(0.0, 0.25),
      ];
      return new THREE.LatheGeometry(pts, 10);
    });
    const railGeo = GeometryCache.getOrCreate(`bridge:rail-tube:${dist.toFixed(2)}`, () => {
      const half = dist * 0.5 + 0.06;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, -half),
        new THREE.Vector3(0, 0.08, 0),
        new THREE.Vector3(0, 0, half),
      ]);
      return new THREE.TubeGeometry(curve, 10, 0.04, 6, false);
    });

    for (const side of [-1, 1]) {
      const offset = side * (width * 0.5 + 0.04);
      for (const end of [bridge.from, bridge.to]) {
        const post = new THREE.Mesh(postGeo, darkWoodMat);
        post.position.set(end.x + perpX * offset, end.y + 0.155, end.z + perpZ * offset);
        post.castShadow = true;
        group.add(post);
      }
      const rail = new THREE.Mesh(railGeo, cedarMat);
      rail.position.set(
        bridge.from.x + dx * 0.5 + perpX * offset,
        bridge.from.y + dy * 0.5 + 0.34,
        bridge.from.z + dz * 0.5 + perpZ * offset
      );
      rail.rotation.y = yaw;
      rail.castShadow = true;
      group.add(rail);
    }

    return group;
  },

  buildProp(prop: PropDef, windUniform: { value: number }): THREE.Group {
    const group = new THREE.Group();
    const stoneMat = MaterialLibrary.getRuinsStoneMaterial();
    const flagstoneMat = MaterialLibrary.getFlagstoneMaterial();
    const terracottaMat = MaterialLibrary.getTerracottaMaterial();
    const brassMat = MaterialLibrary.getBrassMaterial();
    const scale = prop.scale ?? 1;

    switch (prop.type) {
      case 'tree': {
        const variantSeed = Math.abs(Math.round(prop.x * 3 + prop.z * 5));
        group.add(FoliageScatter.createTree(windUniform, variantSeed));
        break;
      }
      case 'pillar': {
        const baseGeo = GeometryCache.getOrCreate(
          'prop:pillar-base',
          () => new RoundedBoxGeometry(0.9, 0.28, 0.9, 2, 0.06)
        );
        const shaftGeo = GeometryCache.getOrCreate(
          'prop:pillar-shaft',
          () => new THREE.CylinderGeometry(0.28, 0.32, 1.8, 16)
        );
        const capGeo = GeometryCache.getOrCreate(
          'prop:pillar-cap',
          () => new RoundedBoxGeometry(0.84, 0.24, 0.84, 2, 0.06)
        );
        const base = new THREE.Mesh(baseGeo, flagstoneMat);
        base.position.y = 0.14;
        const shaft = new THREE.Mesh(shaftGeo, stoneMat);
        shaft.position.y = 1.15;
        shaft.castShadow = shaft.receiveShadow = true;
        const cap = new THREE.Mesh(capGeo, terracottaMat);
        cap.position.y = 2.15;
        cap.castShadow = true;
        group.add(base, shaft, cap);
        break;
      }
      case 'arch': {
        group.add(createStoneRuinArch());
        break;
      }
      case 'ruinWall': {
        const wallGeo = GeometryCache.getOrCreate(
          'prop:ruin-wall',
          () => new RoundedBoxGeometry(2.4, 1.3, 0.45, 2, 0.07)
        );
        const copingGeo = GeometryCache.getOrCreate(
          'prop:ruin-coping',
          () => new RoundedBoxGeometry(2.5, 0.18, 0.54, 2, 0.05)
        );
        const wall = new THREE.Mesh(wallGeo, stoneMat);
        wall.position.y = 0.65;
        wall.castShadow = wall.receiveShadow = true;
        const coping = new THREE.Mesh(copingGeo, terracottaMat);
        coping.position.y = 1.38;
        coping.castShadow = true;
        group.add(wall, coping);
        break;
      }
      case 'gear': {
        const rimGeo = GeometryCache.getOrCreate(
          'prop:gear',
          () => new THREE.CylinderGeometry(0.85, 0.85, 0.18, 20)
        );
        const rim = new THREE.Mesh(rimGeo, brassMat);
        rim.rotation.x = 0.35;
        rim.position.y = 0.12;
        rim.castShadow = true;
        group.add(rim);
        break;
      }
      case 'steppingStone': {
        const sGeo = GeometryCache.getOrCreate(
          'prop:stepping-stone',
          () => new RoundedBoxGeometry(0.95, 0.14, 0.78, 2, 0.06)
        );
        const s = new THREE.Mesh(sGeo, flagstoneMat);
        s.position.y = 0.035;
        s.receiveShadow = true;
        group.add(s);
        break;
      }
      case 'stasisPod': {
        group.add(createStasisPod());
        break;
      }
      case 'openStasisPod': {
        const plinthGeo = GeometryCache.getOrCreate(
          'prop:pod-plinth',
          () => new THREE.CylinderGeometry(0.76, 0.86, 0.28, 20)
        );
        const brassRingGeo = GeometryCache.getOrCreate(
          'prop:pod-ring',
          () => new THREE.CylinderGeometry(0.72, 0.72, 0.08, 20)
        );
        const openCylGeo = GeometryCache.getOrCreate(
          'prop:pod-open-cyl',
          () => new THREE.CylinderGeometry(0.66, 0.66, 0.44, 18, 1, true, 0, Math.PI * 1.1)
        );
        const plinth = new THREE.Mesh(plinthGeo, stoneMat);
        plinth.position.y = 0.14;
        plinth.castShadow = plinth.receiveShadow = true;
        const brassRim = new THREE.Mesh(brassRingGeo, brassMat);
        brassRim.position.y = 0.3;
        const glassMat = MaterialLibrary.getStasisGlassMaterial();
        const openShell = new THREE.Mesh(openCylGeo, glassMat);
        openShell.position.y = 0.52;
        openShell.rotation.y = Math.PI * 0.6;
        group.add(plinth, brassRim, openShell);
        break;
      }
      case 'rootArch': {
        const woodMat = MaterialLibrary.getDarkWoodMaterial();
        const glowMat = MaterialLibrary.getRootGlowMaterial();
        for (const side of [-1, 1]) {
          const curve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(side * 1.45, 0, 0),
            new THREE.Vector3(side * 1.15, 1.45, 0.15 * side),
            new THREE.Vector3(side * 0.35, 2.35, 0),
            new THREE.Vector3(0, 2.55, 0),
          ]);
          const rootMesh = new THREE.Mesh(
            new THREE.TubeGeometry(curve, 10, 0.14, 8, false),
            woodMat
          );
          rootMesh.castShadow = true;
          group.add(rootMesh);
        }
        const apexGeo = GeometryCache.getOrCreate(
          'prop:root-apex',
          () => new THREE.SphereGeometry(0.18, 12, 10)
        );
        const apexCrystal = new THREE.Mesh(apexGeo, glowMat);
        apexCrystal.position.set(0, 2.38, 0);
        apexCrystal.scale.set(0.85, 1.35, 0.85);
        group.add(apexCrystal);
        break;
      }
      case 'crystal': {
        const crystalMat = MaterialLibrary.getRootGlowMaterial();
        const crystalGeo = GeometryCache.getOrCreate(
          'prop:crystal-cyl',
          () => new THREE.CylinderGeometry(0.08, 0.28, 1.15, 8)
        );
        const crystal = new THREE.Mesh(crystalGeo, crystalMat);
        crystal.position.y = 0.7;
        group.add(crystal);
        break;
      }
    }

    group.position.set(prop.x, prop.y, prop.z);
    group.scale.setScalar(scale);
    if (prop.rotationY) group.rotation.y = prop.rotationY;
    return group;
  },

  getPropFootprintRadius(prop: PropDef): number {
    const scale = prop.scale ?? 1;
    switch (prop.type) {
      case 'tree':
        return 0.75 * scale;
      case 'pillar':
        return 0.65 * scale;
      case 'stasisPod':
      case 'openStasisPod':
        return 0.95 * scale;
      case 'ruinWall':
        return 1.3 * scale;
      case 'gear':
        return 0.9 * scale;
      case 'crystal':
        return 0.45 * scale;
      case 'arch':
      case 'rootArch':
        return 1.55 * scale;
      default:
        return 0.5 * scale;
    }
  },

  collectPropShadows(prop: PropDef, out: ContactShadowEntry[]): void {
    const scale = prop.scale ?? 1;
    switch (prop.type) {
      case 'tree':
        out.push({ x: prop.x, y: prop.y, z: prop.z, radius: 0.72 * scale });
        break;
      case 'pillar':
        out.push({ x: prop.x, y: prop.y, z: prop.z, radius: 0.75 * scale });
        break;
      case 'stasisPod':
      case 'openStasisPod':
        out.push({ x: prop.x, y: prop.y, z: prop.z, radius: 1.05 * scale });
        break;
      case 'ruinWall':
        out.push({ x: prop.x, y: prop.y, z: prop.z, radius: 1.35 * scale });
        break;
      case 'gear':
        out.push({ x: prop.x, y: prop.y, z: prop.z, radius: 0.92 * scale });
        break;
      case 'crystal':
        out.push({ x: prop.x, y: prop.y, z: prop.z, radius: 0.48 * scale });
        break;
      case 'arch':
      case 'rootArch': {
        const rot = prop.rotationY ?? 0;
        const offset = (prop.type === 'arch' ? 1.35 : 1.45) * scale;
        const cos = Math.cos(rot);
        const sin = Math.sin(rot);
        for (const side of [-1, 1]) {
          out.push({
            x: prop.x + side * offset * cos,
            y: prop.y,
            z: prop.z - side * offset * sin,
            radius: 0.62 * scale,
          });
        }
        break;
      }
      default:
        break;
    }
  },

  buildDistantScenery(item: DistantSceneryDef): THREE.Group {
    const group = new THREE.Group();
    const cliffMat = MaterialLibrary.getLimestoneCliffMaterial(item.y - 6, item.y + 1);
    const stoneMat = MaterialLibrary.getRuinsStoneMaterial();
    const scale = item.scale ?? 1;

    if (item.kind === 'ruin') {
      const baseGeo = GeometryCache.getOrCreate(
        'distant:ruin-base',
        () => new RoundedBoxGeometry(5.2, 1.4, 4.8, 2, 0.2)
      );
      const topGeo = GeometryCache.getOrCreate(
        'distant:ruin-top',
        () => new RoundedBoxGeometry(5.6, 0.55, 5.2, 2, 0.1)
      );
      const pillarGeo = GeometryCache.getOrCreate(
        'distant:ruin-pillar',
        () => new THREE.CylinderGeometry(0.32, 0.36, 2.6, 14)
      );
      const lintelGeo = GeometryCache.getOrCreate(
        'distant:ruin-lintel',
        () => new RoundedBoxGeometry(3.2, 0.45, 0.75, 2, 0.08)
      );
      const base = new THREE.Mesh(baseGeo, cliffMat);
      base.position.y = -0.7;
      const top = new THREE.Mesh(topGeo, stoneMat);
      const pillarL = new THREE.Mesh(pillarGeo, stoneMat);
      pillarL.position.set(-1.3, 1.4, -0.4);
      const pillarR = new THREE.Mesh(pillarGeo, stoneMat);
      pillarR.position.set(1.2, 1.2, 0.5);
      const lintel = new THREE.Mesh(lintelGeo, stoneMat);
      lintel.position.set(-0.05, 2.8, 0);
      group.add(base, top, pillarL, pillarR, lintel);
    } else {
      const bodyGeo = GeometryCache.getOrCreate(
        'distant:bot-body',
        () => new RoundedBoxGeometry(1.1, 0.9, 1.0, 2, 0.16)
      );
      const eyeGeo = GeometryCache.getOrCreate(
        'distant:bot-eye',
        () => new THREE.SphereGeometry(0.16, 10, 8)
      );
      const body = new THREE.Mesh(bodyGeo, cliffMat);
      const eye = new THREE.Mesh(eyeGeo, new THREE.MeshBasicMaterial({ color: 0xf43f5e }));
      eye.position.set(0, 0.05, 0.5);
      group.add(body, eye);
    }

    group.position.set(item.x, item.y, item.z);
    group.scale.setScalar(scale);
    return group;
  },
};
