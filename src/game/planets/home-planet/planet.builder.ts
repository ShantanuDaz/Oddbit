import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Bird } from '../../../entities/Bird';
import { EnemyBot } from '../../../entities/EnemyBot';
import { NPC } from '../../../entities/NPC';
import { Wildlife } from '../../../entities/Wildlife';
import { getAssetById } from '../../../catalog/AssetRegistry';
import type { SolidCollider } from '../../../core/Physics';
import { buildInstancedFromPrototype, type InstanceTransform } from '../../../world/FoliageScatter';
import { VillageBuilder } from '../../../world/VillageBuilder';
import { createLoreTablet, type LoadedLevel } from '../../../world/LevelLoader';
import { buildPlanetTerrainMesh } from '../../world/PlanetTerrain';
import type { LevelDefinition } from '../../../core/types';
import {
  BEACON_BAY_WATER_Y,
  getSolterraHeight,
  SOLTERRA_PLAY_RADIUS,
  SOLTERRA_POIS,
  solterraTerrainSpec,
} from './planet.terrain';
import {
  createArcologyBuilding,
  createCafePod,
  createDockCrane,
  createGoalPost,
  createGoldenBadge,
  createHoloBall,
  createHoloEarthGlobe,
  createHoloRing,
  createJumpPad,
  createMagBoostStrip,
  createObservatoryDome,
  createOrbitalRing,
  createRelicGazebo,
  createRelicPedestal,
  createSouvenirPedestal,
  createStarMapOrrery,
  createThrusterCrate,
  createWelcomeArch,
  type RelicKind,
} from './assets';

function seededRand(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** Shared live references animated smoothly in `planet.hooks.ts`. */
export interface SolterraLiveRefs {
  orrerySpin?: THREE.Group;
  holoGlobe?: THREE.Mesh;
  bikeTurntable?: THREE.Group;
  observatoryRing?: THREE.Group;
  holoBall?: THREE.Group;
  jumpPads: THREE.Vector3[];
}

export const solterraLiveRefs: SolterraLiveRefs = {
  jumpPads: [],
};

/** Harbor Gull coastal palette (white, crisp blue-grey, warm gold). */
const HARBOR_GULL_PALETTE = [0xf4f6f8, 0xdbe6ef, 0x2de6e2, 0xf2c144];

/** Builds the wooden & cyan-lit seaside Bot-Dock pier extending over Beacon Bay water. */
function buildBotDockPier(): THREE.Group {
  const g = new THREE.Group();
  const deckMat = new THREE.MeshStandardMaterial({ color: 0xa47a56, roughness: 0.8, metalness: 0.04 });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x2de6e2,
    emissive: 0x2de6e2,
    emissiveIntensity: 0.9,
    roughness: 0.25,
  });
  const deck = new THREE.Mesh(new RoundedBoxGeometry(10.5, 0.45, 26, 1, 0.06), deckMat);
  deck.position.set(0, 0.0, 44);
  deck.receiveShadow = true;
  g.add(deck);

  for (const sx of [-5.1, 5.1]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 25.4), trimMat);
    strip.position.set(sx, 0.26, 44);
    g.add(strip);
    for (const pz of [34, 42, 50, 56]) {
      const pile = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.36, 3.2, 8),
        new THREE.MeshStandardMaterial({ color: 0x5c4a3c, roughness: 0.9 })
      );
      pile.position.set(sx * 0.9, -1.35, pz);
      g.add(pile);
    }
  }
  return g;
}

/**
 * Builds Solterra — Beacon Bay (`240×240` continuous coastal techno-utopia).
 */
export function buildSolterraPlanet(def: LevelDefinition, parent: THREE.Group): LoadedLevel {
  solterraLiveRefs.jumpPads = [];

  // 1. Continuous terrain mesh + sparkling Beacon Bay turquoise ocean (2 draw calls!)
  const { terrain, water } = buildPlanetTerrainMesh(solterraTerrainSpec);
  parent.add(terrain);
  if (water) parent.add(water);

  // Overhead shimmering silver-gold Orbital Ring
  parent.add(createOrbitalRing());

  const windUniform = { value: 0 };
  const heroPosUniform = { value: new THREE.Vector3() };
  const colliders: SolidCollider[] = [];

  // 2. Instanced park groves & golden Solar-Bonsais (canonical Asset Library trees & bushes!)
  const rand = seededRand(2084);
  const treeBuckets: Array<{ id: string; state?: string; list: InstanceTransform[] }> = [
    { id: 'tree_oak_broad', state: 'Meadow Sage', list: [] },
    { id: 'tree_oak_tall', state: 'Golden-Amber', list: [] },
    { id: 'tree_oak_twin', state: 'Teal', list: [] },
    { id: 'tree_pine_classic', list: [] },
    { id: 'tree_pine_spire', list: [] },
  ];
  const bushPositions: InstanceTransform[] = [];
  const boulderPositions: InstanceTransform[] = [];

  for (let i = 0; i < 420; i++) {
    const a = rand() * Math.PI * 2;
    const dist = 18 + Math.pow(rand(), 0.78) * (SOLTERRA_PLAY_RADIUS - 20);
    const x = Math.cos(a) * dist;
    const z = Math.sin(a) * dist;
    const y = getSolterraHeight(x, z);

    if (solterraTerrainSpec.isClearForScatter && !solterraTerrainSpec.isClearForScatter(x, z, y)) continue;
    if (y > 14) continue;

    const roll = rand();
    if (roll < 0.45) {
      const idx = Math.floor(rand() * treeBuckets.length);
      const scale = 0.95 + rand() * 0.65;
      treeBuckets[idx].list.push({ x, y, z, scale, ry: rand() * Math.PI * 2 });
      // Solid tree trunk collider
      colliders.push({ kind: 'cylinder', x, z, radius: 0.42 * scale, minY: y, maxY: y + 4.5 });
    } else if (roll < 0.78) {
      bushPositions.push({ x, y, z, scale: 0.85 + rand() * 0.65, ry: rand() * Math.PI * 2 });
    } else {
      const scale = 0.7 + rand() * 1.1;
      boulderPositions.push({ x, y, z, scale, ry: rand() * Math.PI * 2 });
      // Solid boulder collider
      colliders.push({ kind: 'cylinder', x, z, radius: 0.78 * scale, minY: y, maxY: y + 1.2 * scale });
    }
  }

  for (const bucket of treeBuckets) {
    if (bucket.list.length === 0) continue;
    const asset = getAssetById(bucket.id);
    if (!asset) continue;
    const { group } = asset.create({ windUniform, state: bucket.state });
    buildInstancedFromPrototype(group, bucket.list, parent, { castShadow: true, receiveShadow: true });
  }
  if (bushPositions.length > 0) {
    const bushAsset = getAssetById('foliage_bush_cluster');
    if (bushAsset) {
      const { group } = bushAsset.create({ windUniform });
      buildInstancedFromPrototype(group, bushPositions, parent, { castShadow: false, receiveShadow: true });
    }
  }
  if (boulderPositions.length > 0) {
    const rockAsset = getAssetById('solterra:boulder_coastal');
    if (rockAsset) {
      const { group } = rockAsset.create({ windUniform });
      buildInstancedFromPrototype(group, boulderPositions, parent, { castShadow: false, receiveShadow: true });
    }
  }

  // 3. Background Futuristic Arcology Skyline ringing the coastal cliffs
  const skylineSpots: Array<[number, number, number, number]> = [
    [-58, -56, 22, 6.2],
    [-38, -68, 28, 7.0],
    [-10, -74, 24, 5.8],
    [16, -72, 20, 5.4],
    [68, -52, 26, 6.6],
    [76, -18, 19, 5.2],
    [-68, -22, 18, 5.0],
  ];
  for (const [tx, tz, th, tr] of skylineSpots) {
    const tower = createArcologyBuilding(th, tr);
    const ty = getSolterraHeight(tx, tz) - 1.2;
    tower.position.set(tx, ty, tz);
    parent.add(tower);
    colliders.push({ kind: 'cylinder', x: tx, z: tz, radius: tr * 0.98, minY: ty, maxY: ty + th });
  }

  // 4. Launchpad Zero (Spaceship, Welcome Arch, Star-Map Orrery, Souvenir Pedestals)
  const lp = SOLTERRA_POIS.launchpad;
  const lpY = getSolterraHeight(lp.x, lp.z);
  const pad = VillageBuilder.createLandingPad();
  pad.position.set(lp.x, lpY, lp.z);
  parent.add(pad);

  const ship = VillageBuilder.createSpaceship();
  ship.position.set(lp.x, lpY, lp.z);
  ship.rotation.y = 0.85;
  parent.add(ship);
  colliders.push({ kind: 'cylinder', x: lp.x, z: lp.z, radius: 3.1, minY: lpY, maxY: lpY + 6.5 });

  const welcomeArch = createWelcomeArch();
  const archX = lp.x + 8.5;
  const archZ = lp.z - 2.2;
  const archY = getSolterraHeight(archX, archZ);
  const archRot = Math.PI * 0.42;
  welcomeArch.position.set(archX, archY, archZ);
  welcomeArch.rotation.y = archRot;
  parent.add(welcomeArch);
  // Only the two arch feet are solid so players can walk smoothly through the center!
  for (const sx of [-4.8, 4.8]) {
    const fx = archX + Math.cos(-archRot) * sx;
    const fz = archZ + Math.sin(-archRot) * sx;
    colliders.push({ kind: 'cylinder', x: fx, z: fz, radius: 0.95, minY: archY, maxY: archY + 5.0 });
  }

  const { group: orrery, spinGroup: orrerySpin } = createStarMapOrrery();
  const orrX = lp.x + 5.2;
  const orrZ = lp.z + 5.2;
  const orrY = getSolterraHeight(orrX, orrZ);
  orrery.position.set(orrX, orrY, orrZ);
  parent.add(orrery);
  colliders.push({ kind: 'cylinder', x: orrX, z: orrZ, radius: 1.75, minY: orrY, maxY: orrY + 4.0 });
  solterraLiveRefs.orrerySpin = orrerySpin;

  // Row of empty Souvenir Display Pedestals (ready for future planet trophies!)
  for (let i = 0; i < 4; i++) {
    const ped = createSouvenirPedestal();
    const px = lp.x - 4 + i * 2.2;
    const pz = lp.z + 9.5;
    const py = getSolterraHeight(px, pz);
    ped.position.set(px, py, pz);
    parent.add(ped);
    colliders.push({ kind: 'cylinder', x: px, z: pz, radius: 0.65, minY: py, maxY: py + 1.4 });
  }

  // 5. Horizon Promenade (Central Plaza — Holo Earth Globe, Café Pods, Mag-Boost Lanes, Holo-Ball & Goals)
  const { group: globeGroup, globe: holoGlobe } = createHoloEarthGlobe();
  globeGroup.position.set(0, 0, -2);
  parent.add(globeGroup);
  colliders.push({ kind: 'cylinder', x: 0, z: -2, radius: 3.45, minY: 0, maxY: 6.0 });
  solterraLiveRefs.holoGlobe = holoGlobe;

  const cafeSpots: Array<[number, number, number, number]> = [
    [-11.5, 9.5, 2.35, 0xf07c3e],
    [11.5, 9.5, -2.35, 0x1ba8b8],
    [12.5, -7.5, -1.0, 0xf2c144],
  ];
  for (const [cx, cz, ry, accent] of cafeSpots) {
    const pod = createCafePod(accent);
    const cy = getSolterraHeight(cx, cz);
    pod.position.set(cx, cy, cz);
    pod.rotation.y = ry;
    parent.add(pod);
    colliders.push({ kind: 'box', x: cx, z: cz, halfW: 2.05, halfD: 1.55, rotY: ry, minY: cy, maxY: cy + 3.0 });
  }

  // Giant bouncy Holo-Ball + 2 glowing Goals
  const holoBall = createHoloBall(1.2);
  holoBall.position.set(0, 0, 7.5);
  parent.add(holoBall);
  solterraLiveRefs.holoBall = holoBall;

  const goalL = createGoalPost();
  goalL.position.set(-12.0, 0, 2.0);
  goalL.rotation.y = Math.PI * 0.5;
  const goalR = createGoalPost();
  goalR.position.set(12.0, 0, 2.0);
  goalR.rotation.y = -Math.PI * 0.5;
  parent.add(goalL, goalR);

  // Glowing cyan Mag-Boost Lanes radiating from Promenade
  const strips: Array<[number, number, number]> = [
    [-16, 4, -Math.PI * 0.42],
    [16, 4, Math.PI * 0.42],
    [0, 18, 0],
    [14, -16, -Math.PI * 0.25],
  ];
  for (const [sx, sz, ry] of strips) {
    const strip = createMagBoostStrip(2.5, 11.5);
    strip.position.set(sx, getSolterraHeight(sx, sz), sz);
    strip.rotation.y = ry;
    parent.add(strip);
  }

  // 6. Gear-Yard & Holo-Arena (Northwest sunken courtyard)
  const gy = SOLTERRA_POIS.gearYard;
  const gyY = getSolterraHeight(gy.x, gy.z);
  const arenaRing = createHoloRing(5.6, 0x2de6e2);
  arenaRing.position.set(gy.x, gyY, gy.z);
  arenaRing.rotation.y = 0.6;
  parent.add(arenaRing);

  // Crisp white geometric cover blocks around the arena
  const coverMat = new THREE.MeshStandardMaterial({ color: 0xf4f5f0, roughness: 0.48, metalness: 0.08 });
  const coverGeo = new RoundedBoxGeometry(2.8, 1.35, 1.0, 1, 0.12);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    const bx = gy.x + Math.cos(a) * 7.8;
    const bz = gy.z + Math.sin(a) * 7.8;
    const brot = -a + Math.PI * 0.5;
    const block = new THREE.Mesh(coverGeo, coverMat);
    block.position.set(bx, gyY + 0.675, bz);
    block.rotation.y = brot;
    block.castShadow = block.receiveShadow = true;
    parent.add(block);
    colliders.push({ kind: 'box', x: bx, z: bz, halfW: 1.4, halfD: 0.52, rotY: brot, minY: gyY, maxY: gyY + 1.35 });
  }

  // 7. Old-Earth Relic Garden (East terrace — Golden Solar-Bonsais, Gazebo + Vintage Red Bicycle, 4 Museum Pedestals)
  const rg = SOLTERRA_POIS.relicGarden;
  const rgY = getSolterraHeight(rg.x, rg.z);
  const { group: gazebo, turntable: bikeTurntable } = createRelicGazebo();
  gazebo.position.set(rg.x, rgY, rg.z);
  parent.add(gazebo);
  // Central velvet turntable is solid; outer perimeter stays open to walk around!
  colliders.push({ kind: 'cylinder', x: rg.x, z: rg.z, radius: 1.85, minY: rgY, maxY: rgY + 2.5 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    colliders.push({
      kind: 'cylinder',
      x: rg.x + Math.cos(a) * 3.6,
      z: rg.z + Math.sin(a) * 3.6,
      radius: 0.22,
      minY: rgY,
      maxY: rgY + 4.5,
    });
  }
  solterraLiveRefs.bikeTurntable = bikeTurntable;

  const relicLayout: Array<[RelicKind, number, number]> = [
    ['cone', rg.x - 6.8, rg.z - 5.2],
    ['keyboard', rg.x + 6.8, rg.z - 5.2],
    ['duck', rg.x + 6.8, rg.z + 5.2],
    ['earbuds', rg.x - 6.8, rg.z + 5.2],
  ];
  for (const [kind, rx, rz] of relicLayout) {
    const ped = createRelicPedestal(kind);
    const ry = getSolterraHeight(rx, rz);
    ped.position.set(rx, ry, rz);
    parent.add(ped);
    colliders.push({ kind: 'cylinder', x: rx, z: rz, radius: 0.92, minY: ry, maxY: ry + 2.5 });
  }

  // 8. Bot-Dock & Calibration Pier (South Beacon Bay waterfront)
  parent.add(buildBotDockPier());
  // Solid side guardrails keeping players safely on the pier deck over deep ocean!
  colliders.push({ kind: 'box', x: -5.25, z: 44.0, halfW: 0.25, halfD: 13.0, minY: -0.5, maxY: 2.0 });
  colliders.push({ kind: 'box', x: 5.25, z: 44.0, halfW: 0.25, halfD: 13.0, minY: -0.5, maxY: 2.0 });
  colliders.push({ kind: 'box', x: 0.0, z: 57.0, halfW: 5.5, halfD: 0.25, minY: -0.5, maxY: 2.0 });

  const crane = createDockCrane();
  crane.position.set(3.2, 0.25, 48.0);
  crane.rotation.y = -Math.PI * 0.72;
  parent.add(crane);
  colliders.push({ kind: 'cylinder', x: 3.2, z: 48.0, radius: 1.8, minY: 0.2, maxY: 8.5 });

  const crateSpots: Array<[number, number, number]> = [
    [-3.6, 36.5, 0xf07c3e],
    [-3.4, 38.2, 0x1ba8b8],
    [3.6, 37.5, 0xf2c144],
  ];
  for (const [cx, cz, col] of crateSpots) {
    const crate = createThrusterCrate(col);
    crate.position.set(cx, 0.22, cz);
    parent.add(crate);
    colliders.push({ kind: 'box', x: cx, z: cz, halfW: 0.78, halfD: 0.62, minY: 0.2, maxY: 1.4 });
  }

  // 9. Skyglass Observatory (Northeast cliff summit + Zero-G Jump Pads along climb)
  const obs = SOLTERRA_POIS.observatory;
  const obsY = getSolterraHeight(obs.x, obs.z);
  const { group: obsDome, ringGroup: obsRing } = createObservatoryDome();
  obsDome.position.set(obs.x, obsY, obs.z);
  parent.add(obsDome);
  colliders.push({ kind: 'cylinder', x: obs.x, z: obs.z, radius: 7.2, minY: obsY, maxY: obsY + 12.0 });
  solterraLiveRefs.observatoryRing = obsRing;

  const jumpPadCoords: Array<[number, number]> = [
    [22, -26],
    [29, -34],
    [16, -8],
  ];
  for (const [jx, jz] of jumpPadCoords) {
    const jy = getSolterraHeight(jx, jz);
    const padMesh = createJumpPad();
    padMesh.position.set(jx, jy, jz);
    parent.add(padMesh);
    solterraLiveRefs.jumpPads.push(new THREE.Vector3(jx, jy, jz));
  }

  // Warm lanterns guiding walkways
  const lanternSpots: Array<[number, number]> = [
    [-10, 2], [-22, 6], [10, 2], [22, 6], [-4, 24], [4, 24], [18, -22], [30, -32],
  ];
  for (const [lx, lz] of lanternSpots) {
    const l = VillageBuilder.createLantern();
    const ly = getSolterraHeight(lx, lz);
    l.position.set(lx, ly, lz);
    parent.add(l);
    colliders.push({ kind: 'cylinder', x: lx, z: lz, radius: 0.28, minY: ly, maxY: ly + 2.6 });
  }

  // 10. Entities: NPCs, Wildlife (Robo-Corgis & critters), Birds (Harbor Gulls), Enemies (Holo-Drones & Sweeper-Bots)
  const npcs: NPC[] = [];
  for (const npcDef of def.npcs ?? []) {
    const ny = getSolterraHeight(npcDef.x, npcDef.z);
    const npc = new NPC({ ...npcDef, y: ny });
    parent.add(npc.group, npc.shadow);
    npcs.push(npc);
    colliders.push({ kind: 'cylinder', x: npcDef.x, z: npcDef.z, radius: 0.48, minY: ny, maxY: ny + 2.0 });
  }

  const wildlife: Wildlife[] = [];
  for (const w of def.wildlife ?? []) {
    const wy = getSolterraHeight(w.x, w.z);
    if (wy < BEACON_BAY_WATER_Y + 0.35) continue;
    const animal = new Wildlife(w.id, w.kind === 'boar' ? 'fox' : w.kind, w.x, wy, w.z);
    parent.add(animal.group, animal.shadow);
    wildlife.push(animal);
  }

  const enemies: EnemyBot[] = [];
  for (const e of def.enemies ?? []) {
    const ey = e.z > 31 ? 0.25 : getSolterraHeight(e.x, e.z);
    const bot = new EnemyBot(e.id, e.x, ey, e.z, e.patrolRadius);
    parent.add(bot.group, bot.shadow);
    enemies.push(bot);
  }

  const birds: Bird[] = [];
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const r = 14 + (i % 5) * 13;
    const bx = Math.cos(a) * r;
    const bz = Math.sin(a) * r;
    const by = Math.max(getSolterraHeight(bx, bz), 0);
    const bird = new Bird(bx, by, bz, HARBOR_GULL_PALETTE[i % HARBOR_GULL_PALETTE.length]);
    parent.add(bird.group, bird.shadow);
    birds.push(bird);
  }

  // 11. Collectible Golden Horizon Badges (using Asset Library `createGoldenBadge`)
  const collectibles = (def.collectibles ?? []).map((c) => {
    const badge = createGoldenBadge();
    const cy = Math.max(c.y, (c.z > 31 ? 0.25 : getSolterraHeight(c.x, c.z)) + 1.1);
    badge.position.set(c.x, cy, c.z);
    parent.add(badge);
    return { id: c.id, x: c.x, y: cy, z: c.z, collected: false, mesh: badge, baseY: cy };
  });

  // 12. Lore Tablets / Museum Plaques & Zero-Signal Terminal
  const tablets = (def.tablets ?? []).map((t) => {
    const { group, promptBadge } = createLoreTablet();
    const ty = getSolterraHeight(t.x, t.z);
    group.position.set(t.x, ty, t.z);
    parent.add(group);
    colliders.push({ kind: 'cylinder', x: t.x, z: t.z, radius: 0.65, minY: ty, maxY: ty + 1.8 });
    return { ...t, y: ty, mesh: group, promptBadge };
  });

  // Walkable height function blends the Bot-Dock pier deck cleanly over Beacon Bay ocean
  const getWalkableHeight = (x: number, z: number): number => {
    if (Math.abs(x) <= 5.4 && z >= 30.8 && z <= 57.2) {
      return Math.max(0.24, getSolterraHeight(x, z));
    }
    return getSolterraHeight(x, z);
  };

  // Hidden dummy exit portal (inter-planet travel happens via Commander Rhea & Launchpad Zero)
  const portalGroup = new THREE.Group();
  portalGroup.visible = false;
  const dummyMat = new THREE.MeshStandardMaterial({ color: 0x2de6e2 });
  const dummyCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.1), dummyMat);
  parent.add(portalGroup);

  return {
    platforms: [],
    platformMeshes: [],
    walkableZones: [{ kind: 'circle', x: 0, z: 0, radius: SOLTERRA_PLAY_RADIUS }],
    enemies,
    wildlife,
    birds,
    npcs,
    collectibles,
    tablets,
    symmetryPlates: [],
    crystals: [],
    exitPortal: {
      x: 0,
      y: 0,
      z: -999,
      unlocked: false,
      group: portalGroup,
      ringMat: dummyMat,
      coreMesh: dummyCore,
    },
    windUniform,
    heroPosUniform,
    terrainHeightFn: getWalkableHeight,
    openPlanetRadius: SOLTERRA_PLAY_RADIUS,
    colliders,
    waterY: BEACON_BAY_WATER_Y,
    maxWadeDepth: 0.25,
  };
}
