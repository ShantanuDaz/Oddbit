import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Bird } from '../../../entities/Bird';
import { NPC } from '../../../entities/NPC';
import { Wildlife } from '../../../entities/Wildlife';
import { getAssetById } from '../../../catalog/AssetRegistry';
import type { SolidCollider } from '../../../core/Physics';
import {
  addBoxColliderFromObject,
  alignObjectToTerrain,
  collectMeshTargets,
  groundObjectToY,
  loadGlbModel,
} from '../../../graphics/ModelLoader';
import { buildInstancedFromPrototype, type InstanceTransform } from '../../../world/FoliageScatter';
import { VillageBuilder } from '../../../world/VillageBuilder';
import { createLoreTablet, type LoadedLevel } from '../../world/LoreTablet';
import { InteractiveToysSystem } from '../../world/InteractiveToys';
import { buildPlanetTerrainMesh } from '../../world/PlanetTerrain';
import type { LevelDefinition } from '../../../core/types';
import {
  BEACON_BAY_WATER_Y,
  getSolterraHeight,
  PIER_BOUNDS,
  PIER_DECK_Y,
  SOLTERRA_PLAY_RADIUS,
  SOLTERRA_POIS,
  solterraTerrainSpec,
} from './planet.terrain';
import { buildSolterraCity, PLAYER_HOME_DOOR } from './city.builder';
import { FunHouseSystem } from './funhouse.builder';
import { RobotHuntingSystem } from './hunting.system';
import {
  createArcologyBuilding,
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
  lampMats: THREE.MeshStandardMaterial[];
  homeBeaconMat?: THREE.MeshStandardMaterial;
  funHouse?: FunHouseSystem;
  hunting?: RobotHuntingSystem;
}

export const solterraLiveRefs: SolterraLiveRefs = {
  jumpPads: [],
  lampMats: [],
};

const HARBOR_GULL_PALETTE = [0xf4f6f8, 0xdbe6ef, 0x2de6e2, 0xf2c144];

/** Flush white-ceramic paved district plaza with brushed-gold trim ring and 0.35m skirt. */
function addDistrictPlaza(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  radius: number,
  surfaceHex = 0xf2f2ec,
  trimHex = 0xd9b86c
): void {
  const slab = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius + 0.35, 0.38, 40),
    new THREE.MeshStandardMaterial({ color: surfaceHex, roughness: 0.72, metalness: 0.05 })
  );
  slab.position.set(x, y - 0.17, z);
  slab.receiveShadow = true;
  parent.add(slab);

  const trim = new THREE.Mesh(
    new THREE.TorusGeometry(radius - 0.15, 0.12, 6, 48),
    new THREE.MeshStandardMaterial({ color: trimHex, roughness: 0.38, metalness: 0.55 })
  );
  trim.rotation.x = Math.PI * 0.5;
  trim.position.set(x, y + 0.025, z);
  trim.receiveShadow = true;
  parent.add(trim);
}

/** Builds the elevated wooden & cyan-lit Bot-Dock pier extending East over Beacon Bay water. */
function buildBotDockPier(): THREE.Group {
  const g = new THREE.Group();
  const lenX = PIER_BOUNDS.maxX - PIER_BOUNDS.minX;
  const centerX = (PIER_BOUNDS.minX + PIER_BOUNDS.maxX) * 0.5;
  const deckW = PIER_BOUNDS.halfWidthZ * 2;
  const cz = PIER_BOUNDS.centerZ;

  const deckMat = new THREE.MeshStandardMaterial({ color: 0xa87d56, roughness: 0.78, metalness: 0.04 });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x2de6e2,
    emissive: 0x2de6e2,
    emissiveIntensity: 0.9,
    roughness: 0.25,
  });
  const pileMat = new THREE.MeshStandardMaterial({ color: 0x5c4a3c, roughness: 0.9 });

  const deck = new THREE.Mesh(new RoundedBoxGeometry(lenX, 0.5, deckW, 1, 0.06), deckMat);
  deck.position.set(centerX, PIER_DECK_Y - 0.25, cz);
  deck.receiveShadow = true;
  deck.castShadow = true;
  g.add(deck);

  for (const sz of [cz - PIER_BOUNDS.halfWidthZ + 0.25, cz + PIER_BOUNDS.halfWidthZ - 0.25]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(lenX - 0.6, 0.12, 0.2), trimMat);
    strip.position.set(centerX, PIER_DECK_Y + 0.06, sz);
    g.add(strip);
    for (let px = PIER_BOUNDS.minX + 6; px <= PIER_BOUNDS.maxX - 3; px += 10) {
      const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 5.0, 8), pileMat);
      pile.position.set(px, PIER_DECK_Y - 2.6, sz * 1.0 + (sz < cz ? 0.4 : -0.4));
      g.add(pile);
    }
  }
  return g;
}

/**
 * Builds Solterra — Beacon Bay (`460×460` sunlit coastal techno-utopia).
 */
export function buildSolterraPlanet(def: LevelDefinition, parent: THREE.Group): LoadedLevel {
  solterraLiveRefs.jumpPads = [];

  // 1. Continuous terrain mesh + sparkling Beacon Bay turquoise ocean (2 draw calls!)
  const { terrain, water } = buildPlanetTerrainMesh(solterraTerrainSpec);
  parent.add(terrain);
  if (water) parent.add(water);

  // Overhead shimmering silver-gold Orbital Ring
  const orbitalRing = createOrbitalRing();
  orbitalRing.scale.setScalar(1.85);
  parent.add(orbitalRing);

  const windUniform = { value: 0 };
  const heroPosUniform = { value: new THREE.Vector3() };
  const colliders: SolidCollider[] = [];
  const solidTargets: THREE.Object3D[] = [];
  const toys = new InteractiveToysSystem({
    waterY: BEACON_BAY_WATER_Y,
    maxPlayRadius: SOLTERRA_PLAY_RADIUS,
  });

  // 2. Instanced sunny rounded oak groves & coastal boulders (no dark conifers)
  const rand = seededRand(2084);
  const treeBuckets: Array<{ id: string; state?: string; list: InstanceTransform[] }> = [
    { id: 'tree_oak_broad', state: 'Meadow Sage', list: [] },
    { id: 'tree_oak_tall', state: 'Golden-Amber', list: [] },
    { id: 'tree_oak_twin', state: 'Teal', list: [] },
  ];
  const bushPositions: InstanceTransform[] = [];
  const boulderPositions: InstanceTransform[] = [];

  for (let i = 0; i < 680; i++) {
    const a = rand() * Math.PI * 2;
    const dist = 26 + Math.pow(rand(), 0.72) * (SOLTERRA_PLAY_RADIUS - 30);
    const x = Math.cos(a) * dist;
    const z = Math.sin(a) * dist;
    const y = getSolterraHeight(x, z);

    if (solterraTerrainSpec.isClearForScatter && !solterraTerrainSpec.isClearForScatter(x, z, y)) continue;
    if (y > 18) continue;

    const roll = rand();
    if (roll < 0.48) {
      const idx = Math.floor(rand() * treeBuckets.length);
      const scale = 1.0 + rand() * 0.75;
      treeBuckets[idx].list.push({ x, y, z, scale, ry: rand() * Math.PI * 2 });
      colliders.push({ kind: 'cylinder', x, z, radius: 0.42 * scale, minY: y - 2.0, maxY: y + 4.8 });
    } else if (roll < 0.8) {
      bushPositions.push({ x, y, z, scale: 0.9 + rand() * 0.75, ry: rand() * Math.PI * 2 });
    } else {
      const scale = 0.75 + rand() * 1.25;
      boulderPositions.push({ x, y, z, scale, ry: rand() * Math.PI * 2 });
      colliders.push({ kind: 'cylinder', x, z, radius: 0.78 * scale, minY: y - 2.0, maxY: y + 1.3 * scale });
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

  // 2b. Dense low-poly CC0 City, Market Street, Parked Vehicles & Player Home
  const cityResult = buildSolterraCity(parent, colliders, solidTargets);
  solterraLiveRefs.lampMats = cityResult.lampMats;
  solterraLiveRefs.homeBeaconMat = cityResult.homeBeaconMat;

  // 2c. Fun House Arcade (Shooting Gallery + Hoop Ball Toss) & Robot Hunting Preserve
  const funHouse = new FunHouseSystem(parent, colliders, solidTargets, toys);
  const hunting = new RobotHuntingSystem(parent, colliders);
  solterraLiveRefs.funHouse = funHouse;
  solterraLiveRefs.hunting = hunting;

  // 3. Distant Futuristic Arcology Skyline ringing the northern coastal cliffs
  const skylineSpots: Array<[number, number, number, number]> = [
    [-128, -118, 34, 9.2],
    [-86, -148, 42, 10.5],
    [-42, -162, 32, 8.6],
    [42, -162, 36, 9.0],
    [92, -146, 40, 10.2],
    [138, -108, 30, 8.4],
    [152, -48, 26, 7.6],
    [-148, -56, 28, 8.0],
  ];
  for (const [tx, tz, th, tr] of skylineSpots) {
    const tower = createArcologyBuilding(th, tr);
    const ty = getSolterraHeight(tx, tz) - 1.5;
    tower.position.set(tx, ty, tz);
    parent.add(tower);
    collectMeshTargets(tower, solidTargets);
    colliders.push({ kind: 'cylinder', x: tx, z: tz, radius: tr * 0.98, minY: ty - 2.0, maxY: ty + th });
  }

  // 4. South Waterfront — Launchpad Zero (Spaceship, Welcome Arch GLB, Star-Map Orrery, Souvenir Pedestals)
  const lp = SOLTERRA_POIS.launchpad;
  const lpY = getSolterraHeight(lp.x, lp.z);
  addDistrictPlaza(parent, lp.x, lpY, lp.z, 17.5, 0xeeece4);
  const pad = VillageBuilder.createLandingPad();
  pad.position.set(lp.x, lpY + 0.02, lp.z);
  parent.add(pad);

  const ship = VillageBuilder.createSpaceship();
  ship.position.set(lp.x, lpY + 0.02, lp.z);
  ship.rotation.y = 0.35;
  parent.add(ship);
  collectMeshTargets(ship, solidTargets);
  colliders.push({ kind: 'cylinder', x: lp.x, z: lp.z, radius: 3.1, minY: lpY - 2.0, maxY: lpY + 6.5 });

  const archAnchor = new THREE.Group();
  const archX = lp.x + 4.8;
  const archZ = lp.z - 12.2;
  const archY = getSolterraHeight(archX, archZ);
  const archRot = -0.32;
  archAnchor.position.set(archX, archY, archZ);
  archAnchor.rotation.y = archRot;
  parent.add(archAnchor);
  loadGlbModel('/models/solterra/welcome-arch.glb')
    .then((model) => {
      if (!archAnchor.parent) return;
      archAnchor.add(model);
      groundObjectToY(model, archY);
      collectMeshTargets(model, solidTargets);
      // Measure actual arch width in unrotated space and collide ONLY the left & right pylons
      const savedQ = archAnchor.quaternion.clone();
      archAnchor.quaternion.identity();
      archAnchor.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(model);
      archAnchor.quaternion.copy(savedQ);
      archAnchor.updateMatrixWorld(true);
      const size = new THREE.Vector3();
      box.getSize(size);
      const pylonHalfW = Math.max(0.65, Math.min(1.35, size.x * 0.1));
      const pylonHalfD = Math.max(0.65, size.z * 0.5 + 0.08);
      const pylonOffset = Math.max(2.2, size.x * 0.5 - pylonHalfW);
      const cos = Math.cos(archRot);
      const sin = Math.sin(archRot);
      for (const sx of [-pylonOffset, pylonOffset]) {
        colliders.push({
          kind: 'box',
          x: archX + sx * cos,
          z: archZ + sx * sin,
          halfW: pylonHalfW,
          halfD: pylonHalfD,
          rotY: archRot,
          minY: box.min.y - 2.0,
          maxY: box.max.y + 0.5,
        });
      }
    })
    .catch((err) => console.error('[Solterra] Failed to load welcome-arch.glb:', err));

  const { group: orrery, spinGroup: orrerySpin } = createStarMapOrrery();
  const orrX = lp.x + 11.5;
  const orrZ = lp.z + 3.0;
  const orrY = getSolterraHeight(orrX, orrZ);
  orrery.position.set(orrX, orrY, orrZ);
  parent.add(orrery);
  collectMeshTargets(orrery, solidTargets);
  colliders.push({ kind: 'cylinder', x: orrX, z: orrZ, radius: 1.75, minY: orrY - 2.0, maxY: orrY + 4.0 });
  solterraLiveRefs.orrerySpin = orrerySpin;

  for (let i = 0; i < 4; i++) {
    const ped = createSouvenirPedestal();
    const px = lp.x - 10 + i * 2.4;
    const pz = lp.z + 9.2;
    const py = getSolterraHeight(px, pz);
    ped.position.set(px, py, pz);
    parent.add(ped);
    collectMeshTargets(ped, solidTargets);
    colliders.push({ kind: 'cylinder', x: px, z: pz, radius: 0.65, minY: py - 2.0, maxY: py + 1.4 });
  }

  // 5. Center — Horizon Promenade (Holo Earth Globe, Café Pod GLBs, Mag-Boost Lanes, Holo-Ball & Goals)
  const promY = getSolterraHeight(0, 0);
  addDistrictPlaza(parent, 0, promY, 0, 21.5, 0xf2f2ec);
  const { group: globeGroup, globe: holoGlobe } = createHoloEarthGlobe();
  globeGroup.position.set(0, promY, -3);
  parent.add(globeGroup);
  collectMeshTargets(globeGroup, solidTargets);
  colliders.push({ kind: 'cylinder', x: 0, z: -3, radius: 3.45, minY: promY - 2.0, maxY: promY + 6.0 });
  solterraLiveRefs.holoGlobe = holoGlobe;

  const cafeSpots: Array<[number, number, number]> = [
    [-16.5, 11.5, 2.35],
    [16.5, 11.5, -2.35],
    [17.5, -10.5, -1.0],
  ];
  for (const [cx, cz, ry] of cafeSpots) {
    const cafeAnchor = new THREE.Group();
    const cy = getSolterraHeight(cx, cz);
    cafeAnchor.position.set(cx, cy, cz);
    cafeAnchor.rotation.y = ry;
    parent.add(cafeAnchor);
    loadGlbModel('/models/solterra/cafe-pod.glb')
      .then((model) => {
        if (!cafeAnchor.parent) return;
        cafeAnchor.add(model);
        groundObjectToY(model, cy);
        collectMeshTargets(model, solidTargets);
        addBoxColliderFromObject(cafeAnchor, ry, colliders, 0.08);
      })
      .catch((err) => console.error('[Solterra] Failed to load cafe-pod.glb:', err));
  }

  const holoBall = createHoloBall(1.25);
  holoBall.position.set(0, promY, 8.5);
  parent.add(holoBall);
  solterraLiveRefs.holoBall = holoBall;
  toys.addBall({
    mesh: holoBall,
    spinMesh: holoBall.children[0],
    radius: 1.25,
    pos: new THREE.Vector3(0, promY, 8.5),
    vel: new THREE.Vector3(),
    spawnPos: new THREE.Vector3(0, promY, 8.5),
    respawnTimer: 0,
    bounceCooldown: 0,
    kickCooldown: 0,
  });

  const goalL = createGoalPost();
  goalL.position.set(-14.0, promY, 2.5);
  goalL.rotation.y = Math.PI * 0.5;
  const goalR = createGoalPost();
  goalR.position.set(14.0, promY, 2.5);
  goalR.rotation.y = -Math.PI * 0.5;
  parent.add(goalL, goalR);
  for (const [gx, gz, gRot] of [
    [-14.0, 2.5, Math.PI * 0.5],
    [14.0, 2.5, -Math.PI * 0.5],
  ] as const) {
    toys.addGoal({
      position: new THREE.Vector3(gx, promY, gz),
      rotY: gRot,
      halfWidth: 2.35,
      height: 2.8,
      halfDepth: 1.15,
    });
    // Left & right goal posts collide solidly; center opening stays open for Hero & Holo-Ball
    const cos = Math.cos(gRot);
    const sin = Math.sin(gRot);
    for (const sx of [-2.4, 2.4]) {
      colliders.push({
        kind: 'cylinder',
        x: gx + sx * cos,
        z: gz + sx * sin,
        radius: 0.24,
        minY: promY - 2.0,
        maxY: promY + 3.0,
      });
    }
  }

  const strips: Array<[number, number, number]> = [
    [-8, 22, -0.34],
    [46, 26, 0],
    [0, -34, 0],
    [-34, -24, Math.PI * 0.3],
    [34, -22, -Math.PI * 0.32],
  ];
  for (const [sx, sz, ry] of strips) {
    const sy = getSolterraHeight(sx, sz);
    const strip = createMagBoostStrip(2.8, 12.5);
    alignObjectToTerrain(strip, sx, sz, ry, getSolterraHeight, 0.02);
    parent.add(strip);
    toys.addMagBoost({
      position: new THREE.Vector3(sx, sy, sz),
      halfW: 1.4,
      halfD: 6.25,
      rotY: ry,
      boostMultiplier: 1.85,
      duration: 1.6,
      mesh: strip,
      cooldown: 0,
    });
  }

  // 6. Northeast — Gear-Yard & Holo-Arena
  const gy = SOLTERRA_POIS.gearYard;
  const gyY = getSolterraHeight(gy.x, gy.z);
  const arenaRing = createHoloRing(6.8, 0x2de6e2);
  arenaRing.position.set(gy.x, gyY, gy.z);
  arenaRing.rotation.y = 0.6;
  parent.add(arenaRing);

  const coverMat = new THREE.MeshStandardMaterial({ color: 0xf4f5f0, roughness: 0.48, metalness: 0.08 });
  const coverGeo = new RoundedBoxGeometry(3.2, 1.4, 1.05, 1, 0.12);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    const bx = gy.x + Math.cos(a) * 9.5;
    const bz = gy.z + Math.sin(a) * 9.5;
    const brot = -a + Math.PI * 0.5;
    const block = new THREE.Mesh(coverGeo, coverMat);
    block.position.set(bx, gyY + 0.7, bz);
    block.rotation.y = brot;
    block.castShadow = block.receiveShadow = true;
    parent.add(block);
    solidTargets.push(block);
    colliders.push({ kind: 'box', x: bx, z: bz, halfW: 1.6, halfD: 0.54, rotY: brot, minY: gyY - 2.0, maxY: gyY + 1.4 });
  }

  // 7. Northwest — Old-Earth Relic Garden plateau
  const rg = SOLTERRA_POIS.relicGarden;
  const rgY = getSolterraHeight(rg.x, rg.z);
  addDistrictPlaza(parent, rg.x, rgY, rg.z, 16.5, 0xefeee6);
  const { group: gazebo, turntable: bikeTurntable } = createRelicGazebo();
  gazebo.position.set(rg.x, rgY, rg.z);
  parent.add(gazebo);
  collectMeshTargets(gazebo, solidTargets);
  colliders.push({ kind: 'cylinder', x: rg.x, z: rg.z, radius: 1.85, minY: rgY - 2.0, maxY: rgY + 2.5 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    colliders.push({
      kind: 'cylinder',
      x: rg.x + Math.cos(a) * 3.6,
      z: rg.z + Math.sin(a) * 3.6,
      radius: 0.24,
      minY: rgY - 2.0,
      maxY: rgY + 4.5,
    });
  }
  solterraLiveRefs.bikeTurntable = bikeTurntable;

  const relicLayout: Array<[RelicKind, number, number]> = [
    ['cone', rg.x - 8.2, rg.z - 6.5],
    ['keyboard', rg.x + 8.2, rg.z - 6.5],
    ['duck', rg.x + 8.2, rg.z + 6.5],
    ['earbuds', rg.x - 8.2, rg.z + 6.5],
  ];
  for (const [kind, rx, rz] of relicLayout) {
    const ped = createRelicPedestal(kind);
    const ry = getSolterraHeight(rx, rz);
    ped.position.set(rx, ry, rz);
    parent.add(ped);
    collectMeshTargets(ped, solidTargets);
    colliders.push({ kind: 'cylinder', x: rx, z: rz, radius: 0.92, minY: ry - 2.0, maxY: ry + 2.5 });
  }

  // 8. East — Elevated Bot-Dock Pier extending over Beacon Bay water
  const dockPier = buildBotDockPier();
  parent.add(dockPier);
  collectMeshTargets(dockPier, solidTargets);
  const pzC = PIER_BOUNDS.centerZ;
  const pHalfLen = (PIER_BOUNDS.maxX - PIER_BOUNDS.minX) * 0.5;
  const pMidX = (PIER_BOUNDS.minX + PIER_BOUNDS.maxX) * 0.5;
  colliders.push({ kind: 'box', x: pMidX, z: pzC - PIER_BOUNDS.halfWidthZ + 0.1, halfW: pHalfLen, halfD: 0.25, minY: -2.5, maxY: 2.5 });
  colliders.push({ kind: 'box', x: pMidX, z: pzC + PIER_BOUNDS.halfWidthZ - 0.1, halfW: pHalfLen, halfD: 0.25, minY: -2.5, maxY: 2.5 });
  colliders.push({ kind: 'box', x: PIER_BOUNDS.maxX - 0.1, z: pzC, halfW: 0.25, halfD: PIER_BOUNDS.halfWidthZ, minY: -2.5, maxY: 2.5 });

  const crane = createDockCrane();
  crane.position.set(124, PIER_DECK_Y, pzC - 2.6);
  crane.rotation.y = Math.PI * 0.15;
  parent.add(crane);
  collectMeshTargets(crane, solidTargets);
  colliders.push({ kind: 'cylinder', x: 124, z: pzC - 2.6, radius: 1.8, minY: PIER_DECK_Y - 2.0, maxY: PIER_DECK_Y + 8.5 });

  const crateSpots: Array<[number, number, number]> = [
    [98, pzC - 3.6, 0xf07c3e],
    [100, pzC - 3.4, 0x1ba8b8],
    [102, pzC + 3.6, 0xf2c144],
  ];
  for (const [cx, cz, col] of crateSpots) {
    const crate = createThrusterCrate(col);
    crate.position.set(cx, PIER_DECK_Y, cz);
    parent.add(crate);
    collectMeshTargets(crate, solidTargets);
    colliders.push({ kind: 'box', x: cx, z: cz, halfW: 0.78, halfD: 0.62, minY: PIER_DECK_Y - 2.0, maxY: PIER_DECK_Y + 1.2 });
  }

  // 9. North — Skyglass Observatory cliff plateau + Zero-G Jump Pads along climb
  const obs = SOLTERRA_POIS.observatory;
  const obsY = getSolterraHeight(obs.x, obs.z);
  addDistrictPlaza(parent, obs.x, obsY, obs.z, 18.0, 0xf3f4ee);
  const { group: obsDome, ringGroup: obsRing } = createObservatoryDome();
  obsDome.position.set(obs.x, obsY, obs.z);
  parent.add(obsDome);
  collectMeshTargets(obsDome, solidTargets);
  colliders.push({ kind: 'cylinder', x: obs.x, z: obs.z, radius: 7.2, minY: obsY - 2.0, maxY: obsY + 12.0 });
  solterraLiveRefs.observatoryRing = obsRing;

  const jumpPadSpecs: Array<{ x: number; z: number; launchVy: number; fx?: number; fz?: number; fBoost?: number }> = [
    { x: 0, z: -48, launchVy: 17.5, fx: 0, fz: -1, fBoost: 6.5 },
    { x: 0, z: -76, launchVy: 18.5, fx: 0, fz: -1, fBoost: 7.5 },
    { x: 0, z: -104, launchVy: 19.5, fx: 0, fz: -1, fBoost: 7.0 },
    { x: 52, z: -32, launchVy: 16.5, fx: 0.7, fz: -0.7, fBoost: 5.5 },
    { x: -46, z: -12, launchVy: 16.5, fx: -0.75, fz: -0.65, fBoost: 5.5 },
  ];
  for (const jp of jumpPadSpecs) {
    const jy = getSolterraHeight(jp.x, jp.z);
    const padMesh = createJumpPad();
    alignObjectToTerrain(padMesh, jp.x, jp.z, 0, getSolterraHeight, 0.02);
    parent.add(padMesh);
    const padPos = new THREE.Vector3(jp.x, jy, jp.z);
    solterraLiveRefs.jumpPads.push(padPos);
    toys.addJumpPad({
      position: padPos,
      radius: 1.75,
      launchVy: jp.launchVy,
      forwardDir: jp.fx !== undefined && jp.fz !== undefined ? new THREE.Vector3(jp.fx, 0, jp.fz).normalize() : undefined,
      forwardBoost: jp.fBoost ?? 0,
      mesh: padMesh,
      cooldown: 0,
    });
  }

  // Warm lanterns lining key walkways & beach terrace
  const lanternSpots: Array<[number, number]> = [
    [-12, 18], [-18, 44], [12, 12], [58, 16], [-32, -16], [32, -16], [-8, -56], [8, -56], [-62, 24],
  ];
  for (const [lx, lz] of lanternSpots) {
    const l = VillageBuilder.createLantern();
    const ly = getSolterraHeight(lx, lz);
    l.position.set(lx, ly, lz);
    parent.add(l);
    colliders.push({ kind: 'cylinder', x: lx, z: lz, radius: 0.28, minY: ly - 2.0, maxY: ly + 2.6 });
  }

  // Walkable height function elevates the Bot-Dock pier planks cleanly above water!
  const getWalkableHeight = (x: number, z: number): number => {
    if (
      x >= PIER_BOUNDS.minX &&
      x <= PIER_BOUNDS.maxX &&
      Math.abs(z - PIER_BOUNDS.centerZ) <= PIER_BOUNDS.halfWidthZ
    ) {
      return Math.max(PIER_DECK_Y, getSolterraHeight(x, z));
    }
    return getSolterraHeight(x, z);
  };

  // 10. Entities: NPCs, Wildlife, Harbor Gulls
  const npcs: NPC[] = [];
  for (const npcDef of def.npcs ?? []) {
    const ny = getWalkableHeight(npcDef.x, npcDef.z);
    const npc = new NPC({ ...npcDef, y: ny });
    parent.add(npc.group, npc.shadow);
    npcs.push(npc);
    colliders.push({ kind: 'cylinder', x: npcDef.x, z: npcDef.z, radius: 0.48, minY: ny, maxY: ny + 2.0 });
  }

  const wildlife: Wildlife[] = [];
  for (const w of def.wildlife ?? []) {
    const wy = getWalkableHeight(w.x, w.z);
    if (wy < BEACON_BAY_WATER_Y + 0.35) continue;
    const animal = new Wildlife(w.id, w.kind === 'boar' ? 'fox' : w.kind, w.x, wy, w.z);
    parent.add(animal.group, animal.shadow);
    wildlife.push(animal);
  }

  const birds: Bird[] = [];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const r = 22 + (i % 6) * 20;
    const bx = Math.cos(a) * r;
    const bz = Math.sin(a) * r;
    const by = Math.max(getSolterraHeight(bx, bz), 1.0);
    const bird = new Bird(bx, by, bz, HARBOR_GULL_PALETTE[i % HARBOR_GULL_PALETTE.length]);
    parent.add(bird.group, bird.shadow);
    birds.push(bird);
  }

  // 11. Collectible Golden Horizon Badges
  const collectibles = (def.collectibles ?? []).map((c) => {
    const badge = createGoldenBadge();
    const cy = Math.max(c.y, getWalkableHeight(c.x, c.z) + 1.15);
    badge.position.set(c.x, cy, c.z);
    parent.add(badge);
    return { id: c.id, x: c.x, y: cy, z: c.z, collected: false, mesh: badge, baseY: cy };
  });

  // 12. Lore Tablets / Museum Plaques & Zero-Signal Terminal
  const tablets = (def.tablets ?? []).map((t) => {
    const { group, promptBadge } = createLoreTablet();
    const ty = getWalkableHeight(t.x, t.z);
    group.position.set(t.x, ty, t.z);
    parent.add(group);
    colliders.push({ kind: 'cylinder', x: t.x, z: t.z, radius: 0.65, minY: ty - 2.0, maxY: ty + 1.8 });
    return { ...t, y: ty, mesh: group, promptBadge };
  });

  // Hidden dummy exit portal (inter-planet travel happens via Commander Rhea & Launchpad Zero)
  const portalGroup = new THREE.Group();
  portalGroup.visible = false;
  const dummyMat = new THREE.MeshStandardMaterial({ color: 0x2de6e2 });
  const dummyCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.1), dummyMat);
  parent.add(portalGroup);

  return {
    platforms: [],
    platformMeshes: solidTargets,
    walkableZones: [{ kind: 'circle', x: 0, z: 0, radius: SOLTERRA_PLAY_RADIUS }],
    targets: [...funHouse.targets, ...hunting.targets],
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
    toys,
    restPoint: {
      x: PLAYER_HOME_DOOR.x,
      y: getSolterraHeight(PLAYER_HOME_DOOR.x, PLAYER_HOME_DOOR.z),
      z: PLAYER_HOME_DOOR.z,
      label: 'Rest at Home (E)',
      toast: 'Rested at Home — Full Energy!',
    },
    interactPoints: [
      {
        x: funHouse.startPedestalPos.x,
        y: funHouse.startPedestalPos.y,
        z: funHouse.startPedestalPos.z,
        radius: 2.8,
        label: 'Start Shooting Gallery (30s) (E)',
        onInteract: (audio) => {
          funHouse.startGallery(audio);
        },
      },
      {
        x: hunting.rangerBoardPos.x,
        y: hunting.rangerBoardPos.y,
        z: hunting.rangerBoardPos.z,
        radius: 3.0,
        label: 'Start Hunting Challenge (60s) (E)',
        onInteract: (audio) => {
          hunting.interactRangerBoard(audio);
        },
      },
    ],
    lampMats: cityResult.lampMats,
  };
}
