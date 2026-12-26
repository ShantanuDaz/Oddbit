import * as THREE from 'three';
import type { SolidCollider } from '../../../../../core/Physics';
import {
  addBoxColliderFromObject,
  collectMeshTargets,
  groundObjectToY,
  loadGlbModel,
} from '../../../../../graphics/ModelLoader';
import { ProceduralTextures } from '../../../../../graphics/ProceduralTextures';
import { E1_WATER_Y, getE1Height } from './terrain';

export interface E1DressingRefs {
  lampHaloMats: THREE.SpriteMaterial[];
  grassMesh: THREE.InstancedMesh;
  grassUniform: { value: number };
  curbCarCount: number;
  planterCount: number;
  awningCount: number;
  grassCount: number;
}

function makeStripedAwningTexture(colorA: string, colorB: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const stripes = 8;
    const sw = 128 / stripes;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? colorA : colorB;
      ctx.fillRect(i * sw, 0, sw, 64);
    }
    // Soft bottom hem shadow
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.fillRect(0, 56, 128, 8);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Adds a colorful slanted striped café/bakery awning mounted on the front facade of key storefronts.
 */
function addShopAwning(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  width: number,
  rotY: number,
  colorA: string,
  colorB: string,
): void {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.rotation.y = rotY;

  const tex = makeStripedAwningTexture(colorA, colorB);
  const clothMat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.78,
    side: THREE.DoubleSide,
  });
  const canopy = new THREE.Mesh(new THREE.PlaneGeometry(width, 2.5), clothMat);
  canopy.position.set(0, 3.65, 1.1);
  canopy.rotation.x = -Math.PI * 0.34;
  canopy.castShadow = true;
  group.add(canopy);

  const valance = new THREE.Mesh(new THREE.PlaneGeometry(width, 0.42), clothMat);
  valance.position.set(0, 3.04, 2.18);
  group.add(valance);

  const poleMat = new THREE.MeshStandardMaterial({ color: 0x3b4958, roughness: 0.55, metalness: 0.3 });
  const poleGeo = new THREE.CylinderGeometry(0.06, 0.06, 3.1, 6);
  for (const px of [-width * 0.46, width * 0.46]) {
    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.position.set(px, 1.55, 2.14);
    group.add(pole);
  }
  parent.add(group);
}

/**
 * Returns true if (x, z) is on any road, sidewalk, roundabout, alley, or building footprint.
 */
function isBlockedForGrass(x: number, z: number): boolean {
  // Fountain Square roundabout
  if (x * x + z * z < 24.5 * 24.5) return true;
  // Sunbeam Boulevard (road + sidewalks)
  if (Math.abs(x) < 120 && Math.abs(z) < 14.5) return true;
  // Clockwork Avenue (road + sidewalks)
  if (Math.abs(x) < 14.5 && Math.abs(z) < 98) return true;
  // Lantern Alley
  if (Math.abs(x - 54) < 7.2 && Math.abs(z) < 88) return true;
  // Terrace Lane
  if (x > -100 && x < -12 && Math.abs(z + 44) < 7.8) return true;
  // Vehicle Bay
  if (x > 82 && x < 110 && z > 40 && z < 64) return true;
  // Approximate building block interiors (avoid grass poking inside buildings)
  if (x > -110 && x < -18 && z > -31 && z < -14) return true; // NW blvd row
  if (x > -92 && x < -34 && z > -73 && z < -54) return true; // Terrace Home row
  if (x > -34 && x < -16 && z > -78 && z < -37) return true; // NW Clockwork row
  if (x > 19 && x < 38 && z > -76 && z < -14) return true; // NE Clockwork row
  if (x > 64 && x < 82 && z > -74 && z < -14) return true; // NE Lantern row
  if (x > -78 && x < -19 && z > 14 && z < 31) return true; // SW blvd row
  if (x > -38 && x < -19 && z > 36 && z < 75) return true; // SW Clockwork row
  if (x > 19 && x < 38 && z > 14 && z < 75) return true; // SE Clockwork row
  if (x > 64 && x < 82 && z > 14 && z < 75) return true; // SE Lantern row
  if (x > 84 && x < 104 && z > -55 && z < -14) return true; // NE far row
  return false;
}

/**
 * Single draw-call InstancedMesh scattering ~900 swaying stylized grass tufts & pastel wildflowers
 * across open lawn borders, Terrace Rise slopes, and around trees.
 */
function buildInstancedGrassAndFlowers(
  parent: THREE.Group,
): { mesh: THREE.InstancedMesh; uniform: { value: number }; count: number } {
  const TARGET_COUNT = 920;
  // Simple crossed-blade stylized tuft geometry (1 draw call)
  const positions: number[] = [];
  const uvs: number[] = [];
  const addBlade = (ox: number, oz: number, h: number, w: number, rotY: number) => {
    const c = Math.cos(rotY);
    const s = Math.sin(rotY);
    const hw = w * 0.5;
    positions.push(
      ox - c * hw, 0, oz - s * hw,
      ox + c * hw, 0, oz + s * hw,
      ox, h, oz,
    );
    uvs.push(0, 0, 1, 0, 0.5, 1);
  };
  addBlade(0, 0, 0.58, 0.24, 0.0);
  addBlade(0.08, -0.05, 0.46, 0.2, 1.05);
  addBlade(-0.08, 0.06, 0.5, 0.22, 2.15);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();

  const uniform = { value: 0 };
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.88,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniform;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float swayPhase = instanceMatrix[3][0] * 0.25 + instanceMatrix[3][2] * 0.19;
        float sway = sin(uTime * 1.9 + swayPhase) * 0.09 * position.y;
        transformed.x += sway;`,
      );
  };

  const mesh = new THREE.InstancedMesh(geo, mat, TARGET_COUNT);
  mesh.name = 'e1_grass_and_wildflowers';
  mesh.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const palette = [0x6bb85c, 0x7bc969, 0x5ea852, 0x8ad176, 0xffe07a, 0xffa6b8, 0xfff5e4];

  let placed = 0;
  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let attempt = 0; attempt < 6000 && placed < TARGET_COUNT; attempt++) {
    const x = (rand() - 0.5) * 236;
    const z = (rand() - 0.5) * 196;
    if (Math.hypot(x / 122, z / 102) > 1.0) continue;
    const y = getE1Height(x, z);
    if (y < E1_WATER_Y + 0.55) continue;
    if (isBlockedForGrass(x, z)) continue;

    const isFlower = rand() < 0.18;
    const s = isFlower ? 0.65 + rand() * 0.45 : 0.72 + rand() * 0.85;
    dummy.position.set(x, y - 0.02, z);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(s, isFlower ? s * 0.95 : s, s);
    dummy.updateMatrix();
    mesh.setMatrixAt(placed, dummy.matrix);

    if (isFlower) {
      color.setHex(palette[4 + Math.floor(rand() * 3)]);
    } else {
      color.setHex(palette[Math.floor(rand() * 4)]);
    }
    mesh.setColorAt(placed, color);
    placed++;
  }

  mesh.count = placed;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  parent.add(mesh);
  return { mesh, uniform, count: placed };
}

/**
 * Populates E1 Sol Downtown with warm streetlamp halos, ceramic flower planters,
 * parked curb cars, striped café/bakery awnings, and 1-draw-call grass & wildflowers.
 */
export function buildE1StreetDressing(
  parent: THREE.Group,
  colliders: SolidCollider[],
  solidTargets: THREE.Object3D[],
  lampMats: THREE.MeshStandardMaterial[],
): E1DressingRefs {
  // 1. Warm emissive streetlamp lantern globes + soft additive amber halos
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xffdf99,
    emissive: 0xffb14a,
    emissiveIntensity: 1.25,
    roughness: 0.3,
  });
  lampMats.push(bulbMat);
  const haloMat = new THREE.SpriteMaterial({
    map: ProceduralTextures.getWarmHaloTexture(),
    color: 0xffc66e,
    transparent: true,
    opacity: 0.35,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const lampHaloMats = [haloMat];
  const bulbGeo = new THREE.SphereGeometry(0.24, 8, 8);

  const lampSpots: Array<[number, number]> = [
    [-12.5, -18], [12.5, -18], [-12.5, 18], [12.5, 18],
    [-38, -12.2], [-66, -12.2], [38, -12.2], [68, -12.2],
    [-38, 12.2], [38, 12.2], [68, 12.2],
    [-12.2, -52], [12.2, -52], [-12.2, 52], [12.2, 52],
    [-50, -39], [-74, -39], // Terrace Lane warm lamps
  ];
  for (const [lx, lz] of lampSpots) {
    const y = getE1Height(lx, lz);
    const bulb = new THREE.Mesh(bulbGeo, bulbMat);
    bulb.position.set(lx, y + 4.35, lz);
    parent.add(bulb);
    const halo = new THREE.Sprite(haloMat);
    halo.position.set(lx, y + 4.35, lz);
    halo.scale.set(2.9, 2.9, 1);
    parent.add(halo);
  }

  // 2. Ceramic flower planters framing Fountain Square & storefronts
  const planterSpots: Array<[number, number]> = [
    [-10.2, -12.5], [10.2, -12.5], [-10.2, 12.5], [10.2, 12.5],
    [-22, -14.2], [-30, -14.2], [-24, 14.2], [-32, 14.2],
    [20, -14.2], [20, 14.2], [-56, -54], [-68, -54],
  ];
  for (const [px, pz] of planterSpots) {
    loadGlbModel('/models/solterra/city/vaso_planta.glb')
      .then((pot) => {
        const py = getE1Height(px, pz);
        pot.scale.setScalar(1.15);
        pot.position.set(px, py, pz);
        groundObjectToY(pot, py);
        parent.add(pot);
        solidTargets.push(pot);
      })
      .catch(() => { /* optional */ });
  }

  // 3. Parked CC0 City Cars cleanly along side curbs (with solid colliders)
  const curbCars: Array<{ file: string; x: number; z: number; ry: number; len: number }> = [
    { file: 'carro.glb', x: -42, z: -6.2, ry: Math.PI / 2, len: 4.2 },
    { file: 'carro_eletrico.glb', x: -64, z: 6.2, ry: -Math.PI / 2, len: 4.1 },
    { file: 'carro_eletrico.glb', x: 38, z: -6.2, ry: Math.PI / 2, len: 4.1 },
    { file: 'carro.glb', x: 6.2, z: -48, ry: 0, len: 4.2 },
  ];
  for (const car of curbCars) {
    loadGlbModel(`/models/solterra/city/${car.file}`)
      .then((model) => {
        const box = new THREE.Box3().setFromObject(model);
        const size = new THREE.Vector3();
        box.getSize(size);
        model.scale.setScalar(car.len / Math.max(size.x, size.z, 0.1));
        const y = getE1Height(car.x, car.z) + 0.08;
        model.position.set(car.x, y, car.z);
        model.rotation.y = car.ry;
        groundObjectToY(model, y);
        parent.add(model);
        collectMeshTargets(model, solidTargets);
        addBoxColliderFromObject(model, car.ry, colliders, 0.08);
      })
      .catch(() => { /* optional */ });
  }

  // 4. Colorful striped shop awnings on Corner Bakery & Sunbeam Cafe Patio
  addShopAwning(parent, -26, getE1Height(-26, -15.5), -15.5, 9.2, 0, '#f28b73', '#fff6e8');
  addShopAwning(parent, -28, getE1Height(-28, 15.5), 15.5, 10.2, Math.PI, '#45b7c4', '#fff6e8');

  // 5. Single InstancedMesh swaying grass tufts & pastel wildflowers
  const grass = buildInstancedGrassAndFlowers(parent);

  return {
    lampHaloMats,
    grassMesh: grass.mesh,
    grassUniform: grass.uniform,
    curbCarCount: curbCars.length,
    planterCount: planterSpots.length,
    awningCount: 2,
    grassCount: grass.count,
  };
}
