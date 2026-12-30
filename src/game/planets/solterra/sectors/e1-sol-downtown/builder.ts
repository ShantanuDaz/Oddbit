import * as THREE from 'three';
import { getAssetById } from '../../../../../catalog/AssetRegistry';
import { EventBus } from '../../../../../core/EventBus';
import type { SolidCollider } from '../../../../../core/Physics';
import {
  addBoxColliderFromObject,
  collectMeshTargets,
  groundObjectToY,
  loadGlbModel,
} from '../../../../../graphics/ModelLoader';
import {
  createSunbeamCluster,
  ProceduralTextures,
  type SunbeamCluster,
} from '../../../../../graphics/ProceduralTextures';
import { InteractiveToysSystem } from '../../../../world/InteractiveToys';
import { buildPlanetTerrainMesh } from '../../../../world/PlanetTerrain';
import { createJumpPad, createMagBoostStrip } from '../../../home-planet/assets';
import { E1_SOL_DOWNTOWN } from './blueprint';
import { E1_PLAY_RADIUS, E1_WATER_Y, e1TerrainSpec, getE1Height } from './terrain';
import {
  addBuildingAOSkirt,
  buildExitDevGate,
  buildLanternAlleyStrings,
  buildSunbeamFountain,
  populateVehicleBay,
  type FountainAnimRefs,
} from './props';

import { buildE1StreetDressing, type E1DressingRefs } from './dressing';
import { buildSkyRailArcadeFacade, getE1SunbitSpawns } from './arcadeFacade';
import { SunbitsSystem } from '../../../../world/SunbitsSystem';

export interface E1BuildResult {
  colliders: SolidCollider[];
  solidTargets: THREE.Object3D[];
  toys: InteractiveToysSystem;
  sunbits: SunbitsSystem;
  lampMats: THREE.MeshStandardMaterial[];
  fountain: FountainAnimRefs;
  sunbeams: SunbeamCluster;
  dressing: E1DressingRefs;
  heroHomeDoorPos: { x: number; y: number; z: number };
  gearWorkshopDoorPos: { x: number; y: number; z: number };
  skyRailArcadeDoorPos: { x: number; y: number; z: number };
  heroHomeBeaconMat: THREE.MeshStandardMaterial;
  skyRailBeaconMat: THREE.MeshStandardMaterial;
  worldOriginOffset: { x: number; z: number };
}

function makeDoorBeacon(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  colorHex: number,
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: 1.4,
    roughness: 0.25,
    transparent: true,
    opacity: 0.88,
  });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.08, 8, 28), mat);
  ring.rotation.x = Math.PI / 2;
  ring.position.set(x, y + 0.09, z);
  parent.add(ring);

  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: ProceduralTextures.getWarmHaloTexture(),
      color: colorHex,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  halo.position.set(x, y + 1.4, z);
  halo.scale.set(2.8, 2.8, 1);
  parent.add(halo);
  return mat;
}

function buildStreetsAndSidewalks(parent: THREE.Group): void {
  const asphaltEW = ProceduralTextures.getAsphaltTexture().clone();
  asphaltEW.needsUpdate = true;
  asphaltEW.repeat.set(1, 16);
  asphaltEW.rotation = Math.PI / 2;
  asphaltEW.center.set(0.5, 0.5);

  const asphaltNS = ProceduralTextures.getAsphaltTexture().clone();
  asphaltNS.needsUpdate = true;
  asphaltNS.repeat.set(1, 14);

  const cobbleWide = ProceduralTextures.getCobblestoneTexture().clone();
  cobbleWide.needsUpdate = true;
  cobbleWide.repeat.set(18, 22);

  const cobbleLane = ProceduralTextures.getCobblestoneTexture().clone();
  cobbleLane.needsUpdate = true;
  cobbleLane.repeat.set(3, 28);

  const roadMatEW = new THREE.MeshStandardMaterial({ map: asphaltEW, roughness: 0.86, metalness: 0.04 });
  const roadMatNS = new THREE.MeshStandardMaterial({ map: asphaltNS, roughness: 0.86, metalness: 0.04 });
  const sidewalkMat = new THREE.MeshStandardMaterial({
    map: cobbleWide,
    color: 0xfbf4e4,
    roughness: 0.8,
  });
  const laneMat = new THREE.MeshStandardMaterial({
    map: cobbleLane,
    color: 0xf7ecda,
    roughness: 0.78,
  });

  // Sunbeam Boulevard (E-W: split cleanly outside Fountain Square r=22.0m)
  const ewSegLen = 118 - 22; // 96m per side
  for (const dir of [-1, 1]) {
    const cx = dir * (22 + ewSegLen * 0.5);
    const blvdRoad = new THREE.Mesh(new THREE.BoxGeometry(ewSegLen, 0.08, 16), roadMatEW);
    blvdRoad.position.set(cx, 0.04, 0);
    blvdRoad.receiveShadow = true;
    parent.add(blvdRoad);

    for (const sz of [-10.5, 10.5]) {
      const sw = new THREE.Mesh(new THREE.BoxGeometry(ewSegLen, 0.18, 5.2), sidewalkMat);
      sw.position.set(cx, 0.09, sz);
      sw.receiveShadow = true;
      parent.add(sw);
    }
  }

  // Clockwork Avenue (N-S: split cleanly outside Fountain Square r=22.0m)
  const nsSegLen = 96 - 22; // 74m per side
  for (const dir of [-1, 1]) {
    const cz = dir * (22 + nsSegLen * 0.5);
    const aveRoad = new THREE.Mesh(new THREE.BoxGeometry(16, 0.08, nsSegLen), roadMatNS);
    aveRoad.position.set(0, 0.045, cz);
    aveRoad.receiveShadow = true;
    parent.add(aveRoad);

    for (const sx of [-10.5, 10.5]) {
      const sw = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.18, nsSegLen), sidewalkMat);
      sw.position.set(sx, 0.09, cz);
      sw.receiveShadow = true;
      parent.add(sw);
    }
  }

  // Fountain Square 22m-radius roundabout apron
  const plazaRing = new THREE.Mesh(
    new THREE.CylinderGeometry(22.5, 22.8, 0.1, 44),
    new THREE.MeshStandardMaterial({
      color: 0x38414e,
      roughness: 0.85,
      bumpMap: ProceduralTextures.getPlasterGrainTexture(),
      bumpScale: 0.02,
    }),
  );
  plazaRing.position.set(0, 0.03, 0);
  plazaRing.receiveShadow = true;
  parent.add(plazaRing);

  // Crisp white zebra crosswalks at all 4 approaches to Fountain Square
  const stripeMat = new THREE.MeshBasicMaterial({ color: 0xf7f3ea });
  for (let i = -3; i <= 3; i++) {
    const offset = i * 2.0;
    const zN = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 4.0), stripeMat);
    zN.rotation.x = -Math.PI / 2;
    zN.position.set(offset, 0.095, -24.5);
    parent.add(zN);

    const zS = zN.clone();
    zS.position.set(offset, 0.095, 24.5);
    parent.add(zS);

    const xW = new THREE.Mesh(new THREE.PlaneGeometry(4.0, 1.1), stripeMat);
    xW.rotation.x = -Math.PI / 2;
    xW.position.set(-24.5, 0.095, offset);
    parent.add(xW);

    const xE = xW.clone();
    xE.position.set(24.5, 0.095, offset);
    parent.add(xE);
  }

  // Lantern Alley (East pedestrian cobblestone lane, 11m wide)
  const alley = new THREE.Mesh(new THREE.BoxGeometry(11.2, 0.16, 174), laneMat);
  alley.position.set(54, 0.08, 0);
  alley.receiveShadow = true;
  parent.add(alley);

  // Terrace Lane (NW cobblestone lane following the +4m heightmap ramp)
  const stepCount = 26;
  const tileGeo = new THREE.BoxGeometry(3.8, 0.24, 11.2);
  for (let i = 0; i < stepCount; i++) {
    const x = -14 - i * 3.35;
    const z = -44;
    const y = getE1Height(x, z);
    const prevY = getE1Height(x + 3.35, z);
    const slab = new THREE.Mesh(tileGeo, laneMat);
    slab.position.set(x, y + 0.04, z);
    slab.rotation.z = -Math.atan2(y - prevY, 3.35);
    slab.receiveShadow = true;
    parent.add(slab);
  }
}

function scatterStreetFurniture(
  parent: THREE.Group,
  colliders: SolidCollider[],
  solidTargets: THREE.Object3D[],
  windUniform: { value: number },
): void {
  // Sparse curated puffy oak accent trees framing corners (city feel, NOT a forest)
  const treeSpots: Array<[number, number, number]> = [
    [-16, -16, 1.05],
    [16, -16, 1.0],
    [-16, 16, 1.05],
    [16, 16, 0.95],
    [-76, -54, 1.15],
    [-46, -54, 0.92],
    [-92, -32, 1.1],
    [82, -14, 1.0],
    [-76, 36, 1.05],
    [84, 34, 1.0],
  ];
  const oakAsset = getAssetById('tree_oak_broad');
  if (oakAsset) {
    for (const [tx, tz, sc] of treeSpots) {
      const { group } = oakAsset.create({ windUniform, state: 'Meadow Sage' });
      const ty = getE1Height(tx, tz);
      group.position.set(tx, ty, tz);
      group.scale.setScalar(sc);
      parent.add(group);
      colliders.push({ kind: 'cylinder', x: tx, z: tz, radius: 0.42 * sc, minY: ty - 1, maxY: ty + 4.5 });
    }
  }

  // Streetlamps & benches around Fountain Square & Boulevard
  const lampSpots: Array<[number, number]> = [
    [-12.5, -18], [12.5, -18], [-12.5, 18], [12.5, 18],
    [-38, -12.2], [-66, -12.2], [38, -12.2], [68, -12.2],
    [-38, 12.2], [38, 12.2], [68, 12.2],
    [-12.2, -52], [12.2, -52], [-12.2, 52], [12.2, 52],
    [-50, -39], [-74, -39],
  ];
  for (const [lx, lz] of lampSpots) {
    loadGlbModel('/models/solterra/city/poste_luz.glb')
      .then((lamp) => {
        const y = getE1Height(lx, lz);
        lamp.scale.setScalar(1.1);
        lamp.position.set(lx, y, lz);
        groundObjectToY(lamp, y);
        parent.add(lamp);
      })
      .catch(() => { /* optional */ });
  }

  const benchSpots: Array<[number, number, number]> = [
    [-7.8, -7.8, Math.PI * 0.25],
    [7.8, -7.8, -Math.PI * 0.25],
    [-7.8, 7.8, Math.PI * 0.75],
    [7.8, 7.8, -Math.PI * 0.75],
    [-48, -51, 0],
    [-74, -51, 0],
  ];
  for (const [bx, bz, ry] of benchSpots) {
    loadGlbModel('/models/solterra/city/banco_praca.glb')
      .then((bench) => {
        const y = getE1Height(bx, bz);
        bench.position.set(bx, y, bz);
        bench.rotation.y = ry;
        groundObjectToY(bench, y);
        parent.add(bench);
        solidTargets.push(bench);
      })
      .catch(() => { /* optional */ });
  }
}

/**
 * Builds Sector E1: Sol Downtown directly from `E1_SOL_DOWNTOWN` blueprint metadata.
 * All blueprint entity coordinates are in planet world space (centered at 0, -600);
 * locally we render centered at (0, 0) for crisp floating-point & shadow precision.
 */
export function buildE1SolDowntown(
  parent: THREE.Group,
  windUniform: { value: number },
): E1BuildResult {
  const cx = E1_SOL_DOWNTOWN.center.x;
  const cz = E1_SOL_DOWNTOWN.center.z;

  // 1. Continuous terrain + vibrant turquoise Aurelia Bay water
  const { terrain, water } = buildPlanetTerrainMesh(e1TerrainSpec);
  parent.add(terrain);
  if (water) parent.add(water);

  // 2. Textured streets, sidewalks, crosswalks, Terrace Lane ramp & Lantern Alley
  buildStreetsAndSidewalks(parent);

  const colliders: SolidCollider[] = [];
  const solidTargets: THREE.Object3D[] = [];
  const lampMats: THREE.MeshStandardMaterial[] = [];
  const toys = new InteractiveToysSystem({ waterY: E1_WATER_Y, maxPlayRadius: E1_PLAY_RADIUS });

  // Shared baked-style AO contact skirt material
  const aoMat = new THREE.MeshBasicMaterial({
    map: ProceduralTextures.getGroundAOTexture(),
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
  });
  aoMat.userData.sharedResource = true;

  // 3. Fountain Square centerpiece & Lantern Alley warm amber string lights
  const fountain = buildSunbeamFountain(parent, colliders, solidTargets);
  buildLanternAlleyStrings(parent, 54, -76, 76, lampMats);

  // 4. Populate every building, vehicle bay, jump pad & gate strictly from E1_SOL_DOWNTOWN.entities
  // Door positions are placed 2.0m outside each building's front SolidCollider face.
  const heroHomeDoorPos = { x: -62, y: getE1Height(-62, -55), z: -55 };
  const gearWorkshopDoorPos = { x: 18.5, y: getE1Height(18.5, -22), z: -22 };
  const skyRailArcadeDoorPos = { x: 28, y: getE1Height(28, 13.5), z: 13.5 };
  let heroHomeBeaconMat = new THREE.MeshStandardMaterial({ color: 0xffc857 });
  let skyRailBeaconMat = new THREE.MeshStandardMaterial({ color: 0x22d3ee });

  const tmpBox = new THREE.Box3();
  const tmpSize = new THREE.Vector3();

  for (const ent of E1_SOL_DOWNTOWN.entities) {
    const lx = ent.x - cx;
    const lz = ent.z - cz;
    const ly = getE1Height(lx, lz);

    if (ent.id === 'e1-fountain-plaza') continue;

    if (ent.id === 'e1-vehicle-bay') {
      populateVehicleBay(parent, lx, lz, colliders, solidTargets);
      continue;
    }

    if (ent.id === 'e1-lantern-jump-pad') {
      const padMesh = createJumpPad();
      padMesh.position.set(lx, ly + 0.08, lz);
      parent.add(padMesh);
      toys.addJumpPad({
        position: new THREE.Vector3(lx, ly + 0.08, lz),
        radius: 2.1,
        launchVy: 22.0,
        cooldown: 0,
        mesh: padMesh,
      });

      const by = getE1Height(54, -18) + 0.08;
      const stripMesh = createMagBoostStrip();
      stripMesh.position.set(54, by, -18);
      parent.add(stripMesh);
      toys.addMagBoost({
        position: new THREE.Vector3(54, by, -18),
        halfW: 1.8,
        halfD: 3.4,
        rotY: 0,
        boostMultiplier: 1.65,
        duration: 2.2,
        cooldown: 0,
        mesh: stripMesh,
      });
      continue;
    }

    if (ent.buildStatus === 'under-development') {
      const sublabel = ent.id === 'e1-gate-north' ? 'E3 Clockwork Plaza' : 'Arch Bridge → Savanna';
      buildExitDevGate(parent, colliders, ent.name, sublabel, lx, lz, ent.rotY);
      continue;
    }

    // Standard building / enterable interior (loaded from public/models/solterra/city/*.glb)
    // AO skirt is added INSIDE the load callback so orphaned shadow blobs never float on empty grass!
    if (ent.id === 'e1-hero-home') {
      heroHomeDoorPos.x = lx;
      heroHomeDoorPos.y = ly;
      heroHomeDoorPos.z = lz + ent.depth * 0.5 + 2.0;
      heroHomeBeaconMat = makeDoorBeacon(parent, heroHomeDoorPos.x, heroHomeDoorPos.y, heroHomeDoorPos.z, 0xffc857);
    } else if (ent.id === 'e1-gear-workshop') {
      gearWorkshopDoorPos.x = lx - ent.depth * 0.5 - 2.0;
      gearWorkshopDoorPos.y = ly;
      gearWorkshopDoorPos.z = lz;
      makeDoorBeacon(parent, gearWorkshopDoorPos.x, gearWorkshopDoorPos.y, gearWorkshopDoorPos.z, 0x48bfe3);
    } else if (ent.id === 'e1-sky-rail-arcade') {
      skyRailArcadeDoorPos.x = lx;
      skyRailArcadeDoorPos.y = ly;
      skyRailArcadeDoorPos.z = lz - ent.depth * 0.5 - 2.0;
      skyRailBeaconMat = makeDoorBeacon(
        parent,
        skyRailArcadeDoorPos.x,
        skyRailArcadeDoorPos.y,
        skyRailArcadeDoorPos.z,
        0x22d3ee,
      );
      buildSkyRailArcadeFacade(parent, lx, ly, lz, ent.width, ent.depth, lampMats);
    }

    const modelUrl = ent.assetRef ? `/${ent.assetRef.replace(/^public\//, '')}` : null;
    if (modelUrl) {
      loadGlbModel(modelUrl)
        .then((model) => {
          tmpBox.setFromObject(model);
          tmpBox.getSize(tmpSize);
          const sx = ent.width / Math.max(0.2, tmpSize.x);
          const sy = ent.height / Math.max(0.2, tmpSize.y);
          const sz = ent.depth / Math.max(0.2, tmpSize.z);
          model.scale.set(sx, sy, sz);
          model.position.set(lx, ly, lz);
          model.rotation.y = ent.rotY;
          groundObjectToY(model, ly, 0.04);
          parent.add(model);
          addBuildingAOSkirt(parent, lx, ly, lz, ent.width, ent.depth, ent.rotY, aoMat);
          collectMeshTargets(model, solidTargets);
          addBoxColliderFromObject(model, ent.rotY, colliders, 0.05);
        })
        .catch(() => {
          EventBus.emit('TOAST_SHOW', { text: `Missing model: ${ent.name}`, durationMs: 1200 });
        });
    }
  }

  // 5. Curated street dressing, corner accent trees, planters, curb cars, awnings & 1-draw grass
  scatterStreetFurniture(parent, colliders, solidTargets, windUniform);
  const dressing = buildE1StreetDressing(parent, colliders, solidTargets, lampMats);

  // 6. Lightweight Storybook Sunbeam diagonal god-rays over Lantern Alley, Fountain Square & Terrace Lane
  const sunbeams = createSunbeamCluster(
    [
      { x: 54, y: 0, z: -28, width: 9.5, height: 32, yaw: 0.35 },
      { x: 54, y: 0, z: 4, width: 8.5, height: 30, yaw: 0.42 },
      { x: 54, y: 0, z: 36, width: 9.0, height: 32, yaw: 0.38 },
      { x: 2, y: 0, z: -2, width: 14, height: 36, yaw: 0.48 },
      { x: -10, y: 0, z: 8, width: 10, height: 30, yaw: 0.5 },
      { x: -58, y: 4, z: -52, width: 11, height: 30, yaw: 0.4 },
      { x: -44, y: 2.5, z: -44, width: 9, height: 28, yaw: 0.46 },
      { x: -24, y: 0, z: 22, width: 9.5, height: 30, yaw: 0.52 },
      { x: 26, y: 0, z: -26, width: 9.5, height: 30, yaw: 0.32 },
      { x: 92, y: 0, z: 44, width: 11, height: 32, yaw: 0.44 },
    ],
    0.30,
  );
  parent.add(sunbeams.group);

  // 7. Collectible 3D Sunbit coins across Fountain Square, Jump Pad arc & rooftops
  const sunbits = new SunbitsSystem(getE1SunbitSpawns());
  parent.add(sunbits.group);

  return {
    colliders,
    solidTargets,
    toys,
    sunbits,
    lampMats,
    fountain,
    sunbeams,
    dressing,
    heroHomeDoorPos,
    gearWorkshopDoorPos,
    skyRailArcadeDoorPos,
    heroHomeBeaconMat,
    skyRailBeaconMat,
    worldOriginOffset: { x: cx, z: cz },
  };
}
