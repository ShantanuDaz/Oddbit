import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { makeGlowMat, makeMat, SOL } from './shared';

/** 1. Arcology Tower / Dome Building (for skyline & terraced city backdrop). */
export function createArcologyBuilding(height = 14, radius = 4.2): THREE.Group {
  const g = new THREE.Group();
  const ceramic = makeMat(SOL.ceramic, 0.55, 0.06);
  const gold = makeMat(SOL.gold, 0.35, 0.65);
  const cyan = makeGlowMat(SOL.cyan, 0.9, 0.92);
  const grass = makeMat(SOL.lawn, 0.85, 0.0);

  const base = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.88, radius, height * 0.68, 12), ceramic);
  base.position.y = height * 0.34;
  base.castShadow = base.receiveShadow = true;
  g.add(base);

  const ring1 = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.94, 0.22, 8, 24), gold);
  ring1.rotation.x = Math.PI / 2;
  ring1.position.y = height * 0.32;
  g.add(ring1);

  const gardenRing = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.98, radius * 0.92, 0.55, 12), grass);
  gardenRing.position.y = height * 0.66;
  g.add(gardenRing);

  const windowBand = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.91, radius * 0.92, 0.75, 12), cyan);
  windowBand.position.y = height * 0.48;
  g.add(windowBand);

  const dome = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.84, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52), ceramic);
  dome.position.y = height * 0.68;
  dome.castShadow = true;
  g.add(dome);

  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.28, height * 0.35, 8), gold);
  spire.position.y = height * 0.68 + radius * 0.84 + height * 0.12;
  g.add(spire);

  return g;
}

/** 2. Launchpad Zero Welcome Archway. */
export function createWelcomeArch(): THREE.Group {
  const g = new THREE.Group();
  const ceramic = makeMat(SOL.ceramic, 0.5, 0.1);
  const gold = makeMat(SOL.gold, 0.32, 0.68);
  const cyan = makeGlowMat(SOL.cyan, 1.1, 0.9);
  const orange = makeMat(SOL.orange, 0.55, 0.1);

  const arch = new THREE.Mesh(new THREE.TorusGeometry(4.8, 0.48, 10, 28, Math.PI), ceramic);
  arch.position.y = 0.2;
  arch.castShadow = true;
  g.add(arch);

  const trim = new THREE.Mesh(new THREE.TorusGeometry(4.8, 0.52, 8, 28, Math.PI), gold);
  trim.scale.set(1.01, 1.01, 0.35);
  trim.position.y = 0.2;
  g.add(trim);

  for (const sx of [-4.8, 4.8]) {
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.95, 0.9, 8), orange);
    foot.position.set(sx, 0.45, 0);
    foot.castShadow = foot.receiveShadow = true;
    g.add(foot);
  }

  const signBar = new THREE.Mesh(new RoundedBoxGeometry(5.6, 0.85, 0.22, 2, 0.08), cyan);
  signBar.position.set(0, 4.65, 0.1);
  g.add(signBar);

  return g;
}

/** 3. Spinning Holographic Star-Map Orrery beside Launchpad Zero. */
export function createStarMapOrrery(): { group: THREE.Group; spinGroup: THREE.Group } {
  const g = new THREE.Group();
  const ceramic = makeMat(SOL.ceramic, 0.48, 0.12);
  const gold = makeMat(SOL.gold, 0.3, 0.72);
  const cyan = makeGlowMat(SOL.cyan, 1.2, 0.85);
  const orange = makeGlowMat(SOL.orange, 1.05, 0.9);

  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.75, 1.1, 12), ceramic);
  pedestal.position.y = 0.55;
  pedestal.castShadow = pedestal.receiveShadow = true;
  g.add(pedestal);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(1.52, 0.12, 8, 24), gold);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 1.08;
  g.add(collar);

  const spinGroup = new THREE.Group();
  spinGroup.position.y = 2.65;

  const sun = new THREE.Mesh(new THREE.IcosahedronGeometry(0.45, 1), orange);
  spinGroup.add(sun);

  const orbitSpecs: Array<[number, number, number]> = [
    [1.05, 0.35, 0.2],
    [1.65, -0.45, 0.5],
    [2.2, 0.18, -0.35],
  ];
  for (const [r, rx, rz] of orbitSpecs) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.035, 6, 36), cyan);
    ring.rotation.set(Math.PI / 2 + rx, 0, rz);
    spinGroup.add(ring);

    const planet = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), makeGlowMat(SOL.yellow, 1.0));
    planet.position.set(r, Math.sin(rz) * 0.2, 0);
    spinGroup.add(planet);
  }

  g.add(spinGroup);
  return { group: g, spinGroup };
}

/** 14. Sweeping silver-gold Orbital Ring curving gracefully overhead in Solterra's sky. */
export function createOrbitalRing(): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: 0xe6eff5,
    emissive: 0xd9ecff,
    emissiveIntensity: 0.42,
    roughness: 0.3,
    metalness: 0.65,
  });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(195, 1.35, 8, 96), mat);
  ring.rotation.set(Math.PI * 0.42, 0.15, 0.32);
  ring.position.set(0, -18, -35);
  g.add(ring);
  return g;
}

/** 15. Souvenir Trophy Display Pedestal (empty, ready for future planets!). */
export function createSouvenirPedestal(): THREE.Group {
  const g = new THREE.Group();
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.62, 0.95, 8), makeMat(SOL.ceramic, 0.5, 0.1));
  ped.position.y = 0.475;
  ped.castShadow = ped.receiveShadow = true;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.05, 6, 18), makeGlowMat(SOL.cyan, 0.95, 0.85));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.98;
  g.add(ped, ring);
  return g;
}
