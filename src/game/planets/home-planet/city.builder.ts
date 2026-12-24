import * as THREE from 'three';
import type { SolidCollider } from '../../../core/Physics';
import {
  addBoxColliderFromObject,
  collectMeshTargets,
  groundObjectToY,
  loadGlbModel,
} from '../../../graphics/ModelLoader';
import { getSolterraHeight, SOLTERRA_POIS } from './planet.terrain';

const CITY_MODEL_BASE = '/models/solterra/city/';

/** Uniform scale factor matching kit-cidade-lowpoly's 1.90u lot to ~8.0m lots next to the 1.5m Hero. */
export const CITY_SCALE = 4.2;
const PROP_SCALE = 3.0;
const LAMP_SCALE = 3.6;

/** Doorstep interaction point for the Player's Home (`E` to rest & heal). */
export const PLAYER_HOME_DOOR = {
  x: SOLTERRA_POIS.playerHome.x,
  z: SOLTERRA_POIS.playerHome.z + 5.6,
};

interface Placement {
  file: string;
  x: number;
  z: number;
  rotY?: number;
  scale?: number;
  collider?: boolean;
  pad?: number;
}

export interface CityBuildResult {
  lampMats: THREE.MeshStandardMaterial[];
  homeBeaconMat: THREE.MeshStandardMaterial;
  buildingCount: number;
}

function makeHomeSignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#20323e';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, 496, 112);
    ctx.fillStyle = '#fff8e7';
    ctx.font = 'bold 46px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Home Sweet Home', 256, 66);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function addPavedAvenues(parent: THREE.Group, cityY: number): void {
  const asphaltMat = new THREE.MeshStandardMaterial({ color: 0x3b424c, roughness: 0.9, metalness: 0.05 });
  const walkMat = new THREE.MeshStandardMaterial({ color: 0xe6e1d6, roughness: 0.82, metalness: 0.03 });
  const dashMat = new THREE.MeshStandardMaterial({ color: 0xf6df8c, roughness: 0.65 });

  // Sidewalk base strips
  const mainWalk = new THREE.Mesh(new THREE.BoxGeometry(66, 0.16, 13.6), walkMat);
  mainWalk.position.set(44, cityY - 0.04, 42);
  mainWalk.receiveShadow = true;
  parent.add(mainWalk);

  const crossWalk = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.16, 46), walkMat);
  crossWalk.position.set(46, cityY - 0.04, 42);
  crossWalk.receiveShadow = true;
  parent.add(crossWalk);

  // Asphalt road lanes slightly recessed above grass, below sidewalk curb
  const mainRoad = new THREE.Mesh(new THREE.BoxGeometry(66, 0.18, 7.6), asphaltMat);
  mainRoad.position.set(44, cityY - 0.02, 42);
  mainRoad.receiveShadow = true;
  parent.add(mainRoad);

  const crossRoad = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.18, 46), asphaltMat);
  crossRoad.position.set(46, cityY - 0.02, 42);
  crossRoad.receiveShadow = true;
  parent.add(crossRoad);

  // Painted yellow center dashes along Main Avenue
  const dashGeo = new THREE.BoxGeometry(2.6, 0.04, 0.24);
  for (let x = 14; x <= 74; x += 6) {
    if (Math.abs(x - 46) < 4.5) continue;
    const d = new THREE.Mesh(dashGeo, dashMat);
    d.position.set(x, cityY + 0.08, 42);
    parent.add(d);
  }
  const crossDashGeo = new THREE.BoxGeometry(0.24, 0.04, 2.6);
  for (let z = 22; z <= 62; z += 6) {
    if (Math.abs(z - 42) < 4.5) continue;
    const d = new THREE.Mesh(crossDashGeo, dashMat);
    d.position.set(46, cityY + 0.08, z);
    parent.add(d);
  }
}

/**
 * Builds Solterra's dense low-poly city, colorful Market Street, parked vehicles,
 * street lamps, and the Player's cozy coastal Home using cached CC0 `.glb` models.
 */
export function buildSolterraCity(
  parent: THREE.Group,
  colliders: SolidCollider[],
  solidTargets: THREE.Object3D[]
): CityBuildResult {
  const cityY = getSolterraHeight(SOLTERRA_POIS.city.x, SOLTERRA_POIS.city.z);
  addPavedAvenues(parent, cityY);

  const lampMats: THREE.MeshStandardMaterial[] = [];

  // Tight shoulder-to-shoulder city layout (1.90 * 4.2 = ~8.0m lots; 8.6–9.2m spacing!)
  const buildings: Placement[] = [
    // --- North side of Main Avenue (z = 31.2) facing South (+Z) ---
    { file: 'loja_esquina.glb', x: 20, z: 31.2, rotY: 0 },
    { file: 'loja_simples.glb', x: 28.6, z: 31.2, rotY: 0 },
    { file: 'restaurante.glb', x: 37.2, z: 31.2, rotY: 0 },
    // Cross street gap around x = 46 (40..52)
    { file: 'predio_misto.glb', x: 56.2, z: 31.2, rotY: 0 },
    { file: 'predio_apartamentos.glb', x: 64.8, z: 31.2, rotY: 0 },
    { file: 'predio_alto.glb', x: 73.4, z: 31.2, rotY: 0 },

    // --- Second North Row (z = 22.0) — Apartments & Cozy Houses ---
    { file: 'casa_media.glb', x: 28.6, z: 22.0, rotY: 0 },
    { file: 'casa_terraco.glb', x: 37.2, z: 22.0, rotY: 0 },
    { file: 'predio_alto.glb', x: 56.2, z: 22.0, rotY: Math.PI },
    { file: 'casa_simples.glb', x: 64.8, z: 22.0, rotY: 0 },
    { file: 'casa_simples_b.glb', x: 73.4, z: 22.0, rotY: 0 },

    // --- South side of Main Avenue (z = 52.8) facing North (rotY = PI) ---
    // Colorful 2x2 Open-Air Market Plaza (`feira_livre`, ~16.4m x 16.4m)!
    { file: 'feira_livre.glb', x: 28.0, z: 56.8, rotY: Math.PI, pad: -0.6 },
    { file: 'loja_esquina.glb', x: 56.2, z: 52.8, rotY: Math.PI },
    { file: 'loja_simples.glb', x: 64.8, z: 52.8, rotY: Math.PI },
    { file: 'restaurante.glb', x: 73.4, z: 52.8, rotY: Math.PI },

    // --- Second South Row (z = 61.8) — Cozy Neighborhood ---
    { file: 'casa_simples_b.glb', x: 56.2, z: 61.8, rotY: Math.PI },
    { file: 'casa_media.glb', x: 64.8, z: 61.8, rotY: Math.PI },
    { file: 'casa_terraco.glb', x: 73.4, z: 61.8, rotY: Math.PI },
    { file: 'predio_apartamentos.glb', x: 16.0, z: 54.0, rotY: Math.PI * 0.5 },

    // --- Standout extra corner shop on West Avenue entry ---
    { file: 'predio_misto.glb', x: 15.0, z: 42.0, rotY: Math.PI * 0.5 },

    // --- The Player's Own Home (scenic coastal terrace overlooking Tideglass Beach!) ---
    {
      file: 'casa_sobrado.glb',
      x: SOLTERRA_POIS.playerHome.x,
      z: SOLTERRA_POIS.playerHome.z,
      rotY: 0,
      scale: CITY_SCALE * 1.12,
    },
  ];

  // Street furniture, kiosks & parked vehicles
  const props: Placement[] = [
    // Market kiosks
    { file: 'quiosque.glb', x: 40.2, z: 49.0, rotY: Math.PI, scale: 3.2 },
    { file: 'quiosque.glb', x: 17.5, z: 49.0, rotY: Math.PI * 0.5, scale: 3.2 },
    // Benches along Main Avenue sidewalks
    { file: 'banco_praca.glb', x: 24.0, z: 36.8, rotY: 0, scale: PROP_SCALE },
    { file: 'banco_praca.glb', x: 33.5, z: 36.8, rotY: 0, scale: PROP_SCALE },
    { file: 'banco_praca.glb', x: 60.0, z: 36.8, rotY: 0, scale: PROP_SCALE },
    { file: 'banco_praca.glb', x: 60.0, z: 47.2, rotY: Math.PI, scale: PROP_SCALE },
    { file: 'banco_praca.glb', x: SOLTERRA_POIS.playerHome.x - 3.6, z: SOLTERRA_POIS.playerHome.z + 7.2, rotY: 0.4, scale: PROP_SCALE },
    // Planters
    { file: 'vaso_planta.glb', x: 20.0, z: 36.8, rotY: 0, scale: PROP_SCALE },
    { file: 'vaso_planta.glb', x: 39.2, z: 36.8, rotY: 0, scale: PROP_SCALE },
    { file: 'vaso_planta.glb', x: 52.8, z: 36.8, rotY: 0, scale: PROP_SCALE },
    { file: 'vaso_planta.glb', x: 52.8, z: 47.2, rotY: 0, scale: PROP_SCALE },
    { file: 'vaso_planta.glb', x: SOLTERRA_POIS.playerHome.x + 3.4, z: SOLTERRA_POIS.playerHome.z + 5.8, rotY: 0, scale: PROP_SCALE },
    { file: 'vaso_planta.glb', x: SOLTERRA_POIS.playerHome.x - 3.4, z: SOLTERRA_POIS.playerHome.z + 5.8, rotY: 0, scale: PROP_SCALE },
    // Parked city vehicles
    { file: 'carro.glb', x: 24.5, z: 40.0, rotY: Math.PI * 0.5, scale: CITY_SCALE },
    { file: 'carro_eletrico.glb', x: 36.5, z: 44.0, rotY: -Math.PI * 0.5, scale: CITY_SCALE },
    { file: 'onibus.glb', x: 63.0, z: 40.0, rotY: Math.PI * 0.5, scale: CITY_SCALE },
    { file: 'carro_eletrico.glb', x: SOLTERRA_POIS.playerHome.x + 7.2, z: SOLTERRA_POIS.playerHome.z + 2.5, rotY: 0.15, scale: CITY_SCALE },
  ];

  // Street lamps along Main Avenue & Cross Street (with warm glow material synced to Day-Night!)
  const lampCoords: Array<[number, number, number]> = [
    [21.0, 36.2, 0],
    [35.0, 36.2, 0],
    [54.0, 36.2, 0],
    [68.0, 36.2, 0],
    [21.0, 47.8, Math.PI],
    [38.0, 47.8, Math.PI],
    [54.0, 47.8, Math.PI],
    [68.0, 47.8, Math.PI],
    [41.5, 25.0, Math.PI * 0.5],
    [50.5, 59.0, -Math.PI * 0.5],
    [SOLTERRA_POIS.playerHome.x - 5.2, SOLTERRA_POIS.playerHome.z + 6.8, 0.3],
  ];

  const spawnItem = (p: Placement, isLamp = false): void => {
    const anchor = new THREE.Group();
    const y = getSolterraHeight(p.x, p.z);
    const ry = p.rotY ?? 0;
    const sc = p.scale ?? CITY_SCALE;
    anchor.position.set(p.x, y, p.z);
    anchor.rotation.y = ry;
    parent.add(anchor);

    loadGlbModel(`${CITY_MODEL_BASE}${p.file}`)
      .then((model) => {
        if (!anchor.parent) return;
        model.scale.setScalar(sc);
        anchor.add(model);
        groundObjectToY(model, y, 0.04);
        collectMeshTargets(model, solidTargets);
        if (p.collider !== false) {
          addBoxColliderFromObject(anchor, ry, colliders, p.pad ?? 0.06);
        }
        if (isLamp) {
          // Warm emissive bulb inside scaled street lamp head (model already has scale = sc!)
          const bulbMat = new THREE.MeshStandardMaterial({
            color: 0xffe8a3,
            emissive: 0xffb84d,
            emissiveIntensity: 0.35,
            roughness: 0.25,
          });
          lampMats.push(bulbMat);
          const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11 / sc, 8, 8), bulbMat);
          bulb.position.set(0, 1.56, 0.22);
          model.add(bulb);
        }
      })
      .catch((err) => console.error(`[SolterraCity] Failed to load ${p.file}:`, err));
  };

  for (const b of buildings) spawnItem(b, false);
  for (const p of props) spawnItem(p, false);
  for (const [lx, lz, lry] of lampCoords) {
    spawnItem({ file: 'poste_luz.glb', x: lx, z: lz, rotY: lry, scale: LAMP_SCALE, pad: -0.18 }, true);
  }

  // Player's Home front yard patio, "Home Sweet Home" sign & glowing doorstep heal ring
  const hx = SOLTERRA_POIS.playerHome.x;
  const hz = SOLTERRA_POIS.playerHome.z;
  const hy = getSolterraHeight(hx, hz);

  const yardPad = new THREE.Mesh(
    new THREE.CylinderGeometry(8.8, 9.2, 0.28, 32),
    new THREE.MeshStandardMaterial({ color: 0xe9e1cf, roughness: 0.85 })
  );
  yardPad.position.set(hx, hy - 0.1, hz + 1.0);
  yardPad.receiveShadow = true;
  parent.add(yardPad);

  // Welcome sign post right by the Player's front walkway
  const signPostMat = new THREE.MeshStandardMaterial({ color: 0x5d4632, roughness: 0.85 });
  const signPost = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 2.2, 8), signPostMat);
  signPost.position.set(hx + 2.8, hy + 1.1, hz + 6.4);
  signPost.castShadow = true;
  parent.add(signPost);

  const signBoard = new THREE.Mesh(
    new THREE.BoxGeometry(2.5, 0.65, 0.12),
    new THREE.MeshStandardMaterial({
      map: makeHomeSignTexture(),
      roughness: 0.55,
      emissive: 0x3b2a10,
      emissiveIntensity: 0.35,
    })
  );
  signBoard.position.set(hx + 2.8, hy + 2.1, hz + 6.4);
  parent.add(signBoard);

  // Glowing doorstep rest marker ring (interactable with E)
  const homeBeaconMat = new THREE.MeshStandardMaterial({
    color: 0xffd166,
    emissive: 0xffb347,
    emissiveIntensity: 1.35,
    roughness: 0.25,
    transparent: true,
    opacity: 0.88,
  });
  const doorRing = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.08, 8, 28), homeBeaconMat);
  doorRing.rotation.x = Math.PI * 0.5;
  doorRing.position.set(PLAYER_HOME_DOOR.x, hy + 0.09, PLAYER_HOME_DOOR.z);
  parent.add(doorRing);

  return {
    lampMats,
    homeBeaconMat,
    buildingCount: buildings.length,
  };
}
