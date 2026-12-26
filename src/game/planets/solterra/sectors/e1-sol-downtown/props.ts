import * as THREE from 'three';
import type { SolidCollider } from '../../../../../core/Physics';
import { SectorStreamer } from '../../../../world/SectorStreamer';
import { ProceduralTextures } from '../../../../../graphics/ProceduralTextures';
import { groundObjectToY, loadGlbModel } from '../../../../../graphics/ModelLoader';
import { getE1Height } from './terrain';

export interface FountainAnimRefs {
  mistParticles: THREE.Mesh[];
  waterMat: THREE.MeshStandardMaterial;
}

/**
 * Builds the centerpiece Sunbeam Fountain in Fountain Square roundabout.
 */
export function buildSunbeamFountain(
  parent: THREE.Group,
  colliders: SolidCollider[],
  solidTargets: THREE.Object3D[],
): FountainAnimRefs {
  const g = new THREE.Group();
  g.name = 'sunbeam_fountain';
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0xf4ecde,
    roughness: 0.72,
    bumpMap: ProceduralTextures.getPlasterGrainTexture(),
    bumpScale: 0.03,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xd9b26a,
    roughness: 0.36,
    metalness: 0.45,
  });
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x22b8cf,
    emissive: 0x0e7c9e,
    emissiveIntensity: 0.28,
    roughness: 0.14,
    transparent: true,
    opacity: 0.9,
  });

  // 10.5m center plaza island base
  const island = new THREE.Mesh(new THREE.CylinderGeometry(10.5, 10.8, 0.32, 36), stoneMat);
  island.position.y = 0.14;
  island.receiveShadow = true;
  g.add(island);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(10.4, 0.18, 8, 42), trimMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.32;
  g.add(rim);

  // Outer basin wall + turquoise water
  const outerWall = new THREE.Mesh(new THREE.CylinderGeometry(4.9, 5.2, 0.92, 28), stoneMat);
  outerWall.position.y = 0.72;
  outerWall.castShadow = true;
  outerWall.receiveShadow = true;
  g.add(outerWall);

  const poolWater = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.4, 0.18, 28), waterMat);
  poolWater.position.y = 1.08;
  g.add(poolWater);

  // Tiered center column
  const tier1 = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 1.5, 1.4, 18), stoneMat);
  tier1.position.y = 1.6;
  tier1.castShadow = true;
  g.add(tier1);

  const basin2 = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 1.9, 0.45, 22), stoneMat);
  basin2.position.y = 2.4;
  basin2.castShadow = true;
  g.add(basin2);

  const water2 = new THREE.Mesh(new THREE.CylinderGeometry(2.25, 2.25, 0.12, 20), waterMat);
  water2.position.y = 2.62;
  g.add(water2);

  const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.75, 1.8, 12), stoneMat);
  finial.position.y = 3.4;
  finial.castShadow = true;
  g.add(finial);

  const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 1), trimMat);
  orb.position.y = 4.65;
  g.add(orb);

  // Gentle upward sparkle mist sprites (animated without allocations)
  const mistMat = new THREE.MeshBasicMaterial({
    color: 0xdffbff,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const mistGeo = new THREE.SphereGeometry(0.16, 6, 6);
  const mistParticles: THREE.Mesh[] = [];
  for (let i = 0; i < 12; i++) {
    const m = new THREE.Mesh(mistGeo, mistMat);
    m.userData.angle = (i / 12) * Math.PI * 2;
    m.userData.phase = i * 0.55;
    m.position.set(0, 4.4, 0);
    g.add(m);
    mistParticles.push(m);
  }

  parent.add(g);
  solidTargets.push(outerWall, tier1, basin2);
  colliders.push({ kind: 'cylinder', x: 0, z: 0, radius: 5.1, minY: -2, maxY: 6.0 });

  return { mistParticles, waterMat };
}

/**
 * Adds overhead catenary cables with glowing warm-amber paper lanterns and soft
 * additive halo sprites along Lantern Alley (zero expensive PointLights!).
 */
export function buildLanternAlleyStrings(
  parent: THREE.Group,
  alleyX: number,
  startZ: number,
  endZ: number,
  lampMats: THREE.MeshStandardMaterial[],
): void {
  const cableMat = new THREE.MeshBasicMaterial({ color: 0x2c3440 });
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xffd27a,
    emissive: 0xffa73b,
    emissiveIntensity: 1.55,
    roughness: 0.35,
  });
  lampMats.push(bulbMat);

  const haloMat = new THREE.SpriteMaterial({
    map: ProceduralTextures.getWarmHaloTexture(),
    color: 0xffbe5c,
    transparent: true,
    opacity: 0.52,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const bulbGeo = new THREE.SphereGeometry(0.28, 8, 8);
  const postGeo = new THREE.CylinderGeometry(0.12, 0.16, 7.6, 8);
  const postMat = new THREE.MeshStandardMaterial({ color: 0x3a4654, roughness: 0.65 });

  const span = 12;
  for (let z = startZ; z <= endZ; z += span) {
    if (Math.abs(z) < 12) continue; // Keep Sunbeam Boulevard intersection clear
    const halfW = 6.2;
    const baseY = getE1Height(alleyX, z);

    // Side anchor posts
    for (const sx of [-halfW, halfW]) {
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(alleyX + sx, baseY + 3.8, z);
      parent.add(post);
    }

    // Gentle catenary curve across Lantern Alley
    const pts: THREE.Vector3[] = [];
    const sag = 1.25;
    for (let i = 0; i <= 6; i++) {
      const t = i / 6;
      const x = alleyX - halfW + t * halfW * 2;
      const y = baseY + 7.2 - Math.sin(t * Math.PI) * sag;
      pts.push(new THREE.Vector3(x, y, z));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const cable = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.035, 4, false), cableMat);
    parent.add(cable);

    // 5 glowing amber lantern bulbs + warm additive halos
    for (let i = 1; i <= 5; i++) {
      const p = curve.getPoint(i / 6);
      const bulb = new THREE.Mesh(bulbGeo, bulbMat);
      bulb.position.set(p.x, p.y - 0.25, p.z);
      parent.add(bulb);

      const halo = new THREE.Sprite(haloMat);
      halo.position.set(p.x, p.y - 0.25, p.z);
      halo.scale.set(2.3, 2.3, 1);
      parent.add(halo);
    }
  }
}

/**
 * Adds baked-style soft AO shadow skirt under a building footprint.
 */
export function addBuildingAOSkirt(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  width: number,
  depth: number,
  rotY: number,
  aoMat: THREE.MeshBasicMaterial,
): void {
  const geo = new THREE.PlaneGeometry(width * 1.24, depth * 1.24);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, aoMat);
  mesh.position.set(x, y + 0.04, z);
  mesh.rotation.y = rotY;
  mesh.renderOrder = 1;
  parent.add(mesh);
}

/**
 * Populates the City Vehicle Bay with parked CC0 vehicles and solid colliders.
 */
export function populateVehicleBay(
  parent: THREE.Group,
  bayX: number,
  bayZ: number,
  colliders: SolidCollider[],
  solidTargets: THREE.Object3D[],
): void {
  const padY = getE1Height(bayX, bayZ);
  const asphalt = new THREE.Mesh(
    new THREE.BoxGeometry(22, 0.16, 18),
    new THREE.MeshStandardMaterial({
      color: 0x3b4450,
      roughness: 0.9,
      bumpMap: ProceduralTextures.getPlasterGrainTexture(),
      bumpScale: 0.02,
    }),
  );
  asphalt.position.set(bayX, padY + 0.04, bayZ);
  asphalt.receiveShadow = true;
  parent.add(asphalt);

  const lineMat = new THREE.MeshBasicMaterial({ color: 0xf4c95d });
  for (const dx of [-7, -2, 3, 8]) {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 6.2), lineMat);
    line.rotation.x = -Math.PI / 2;
    line.position.set(bayX + dx, padY + 0.13, bayZ - 3.6);
    parent.add(line);
  }

  const vehicles: Array<{ file: string; dx: number; dz: number; ry: number; targetLen: number }> = [
    { file: 'carro_eletrico.glb', dx: -4.5, dz: -3.5, ry: 0, targetLen: 4.1 },
    { file: 'carro.glb', dx: 0.5, dz: -3.5, ry: Math.PI, targetLen: 4.2 },
    { file: 'onibus.glb', dx: 2.5, dz: 4.2, ry: Math.PI / 2, targetLen: 8.6 },
  ];

  for (const v of vehicles) {
    loadGlbModel(`/models/solterra/city/${v.file}`)
      .then((model) => {
        const box = new THREE.Box3().setFromObject(model);
        const size = new THREE.Vector3();
        box.getSize(size);
        const maxH = Math.max(size.x, size.z, 0.1);
        model.scale.setScalar(v.targetLen / maxH);
        model.position.set(bayX + v.dx, padY + 0.12, bayZ + v.dz);
        model.rotation.y = v.ry;
        groundObjectToY(model, padY + 0.12);
        parent.add(model);
        solidTargets.push(model);
        colliders.push({
          kind: 'box',
          x: bayX + v.dx,
          z: bayZ + v.dz,
          halfW: v.file === 'onibus.glb' ? 4.2 : 1.15,
          halfD: v.file === 'onibus.glb' ? 1.4 : 2.1,
          rotY: 0,
          minY: padY - 1,
          maxY: padY + 3.2,
        });
      })
      .catch(() => { /* optional prop */ });
  }
}

/**
 * Places stylized striped road barriers & floating holo-sign at unbuilt avenue exits.
 */
export function buildExitDevGate(
  parent: THREE.Group,
  colliders: SolidCollider[],
  label: string,
  sublabel: string,
  x: number,
  z: number,
  rotY: number,
): void {
  const streamer = new SectorStreamer(parent, []);
  const placeholder = streamer.buildUnderDevelopmentPlaceholder({
    id: label.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    code: 'DEV',
    continentId: 'aurelia',
    name: sublabel,
    subtitle: 'Under Development',
    buildStatus: 'under-development',
    center: { x: 0, z: 0 },
    radius: 10,
    storySummary: '',
    themeTags: [],
    streets: [],
    entities: [],
  });
  // Keep only the floating sign from the placeholder and add a tight road-width barrier row
  const sign = placeholder.children[placeholder.children.length - 1];
  const gateGroup = new THREE.Group();
  const baseY = getE1Height(x, z);
  gateGroup.position.set(x, baseY, z);
  gateGroup.rotation.y = rotY;

  const stripeCanvas = document.createElement('canvas');
  stripeCanvas.width = 128;
  stripeCanvas.height = 32;
  const ctx = stripeCanvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#fff6e6';
    ctx.fillRect(0, 0, 128, 32);
    ctx.fillStyle = '#ff8b4a';
    for (let sx = -32; sx < 160; sx += 32) {
      ctx.beginPath();
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx + 16, 0);
      ctx.lineTo(sx + 32, 32);
      ctx.lineTo(sx + 16, 32);
      ctx.closePath();
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(stripeCanvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const barrierMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55 });
  const postMat = new THREE.MeshStandardMaterial({ color: 0x3b4958, roughness: 0.6 });

  const board = new THREE.Mesh(new THREE.BoxGeometry(16.2, 1.0, 0.35), barrierMat);
  board.position.y = 1.25;
  board.castShadow = true;
  gateGroup.add(board);

  for (const px of [-7.2, -2.4, 2.4, 7.2]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 1.75, 8), postMat);
    post.position.set(px, 0.85, 0);
    gateGroup.add(post);
  }

  if (sign) {
    sign.position.set(0, 4.9, 0);
    sign.scale.set(13, 4.8, 1);
    gateGroup.add(sign);
  }

  parent.add(gateGroup);
  colliders.push({
    kind: 'box',
    x,
    z,
    halfW: 8.2,
    halfD: 0.6,
    rotY,
    minY: baseY - 2,
    maxY: baseY + 3.5,
  });
}
