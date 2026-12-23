import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { CatalogAssetDef } from '../../../../catalog/AssetRegistry';

/** Shared Solterra (Beacon Bay) material palette — bright ceramic white, warm gold, cyan holo, sunset orange. */
const SOL = {
  ceramic: 0xf4f5f0,
  ceramicWarm: 0xeae5d8,
  slate: 0x3b4958,
  slateLight: 0x627385,
  gold: 0xdcb155,
  orange: 0xf07c3e,
  cyan: 0x2de6e2,
  cyanDeep: 0x168ea8,
  glass: 0x9cdff5,
  lawn: 0x4ca66d,
  wood: 0x9e714c,
  red: 0xd9433b,
  velvet: 0x722f52,
  yellow: 0xf2c144,
};

function makeMat(color: number, roughness = 0.65, metalness = 0.08, extra?: THREE.MeshStandardMaterialParameters) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
}

function makeGlowMat(color: number, intensity = 1.15, opacity = 1) {
  return new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: intensity,
    roughness: 0.2,
    metalness: 0.05,
    transparent: opacity < 1,
    opacity,
  });
}

function makeGlassMat(color = SOL.glass, opacity = 0.36) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.12,
    metalness: 0.25,
    transparent: true,
    opacity,
  });
}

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

/** 4. Rotating Holographic Earth Globe above Horizon Promenade fountain. */
export function createHoloEarthGlobe(): { group: THREE.Group; globe: THREE.Mesh } {
  const g = new THREE.Group();
  const ceramic = makeMat(SOL.ceramic, 0.5, 0.1);
  const gold = makeMat(SOL.gold, 0.32, 0.7);
  const holoBlue = makeGlowMat(0x27b5f5, 0.9, 0.72);
  const holoGreen = makeGlowMat(0x4be096, 0.75, 0.85);

  const base = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.6, 0.55, 16), ceramic);
  base.position.y = 0.275;
  base.receiveShadow = true;
  g.add(base);

  const water = new THREE.Mesh(new THREE.CylinderGeometry(2.75, 2.75, 0.12, 16), makeGlassMat(SOL.cyan, 0.65));
  water.position.y = 0.52;
  g.add(water);

  const globe = new THREE.Mesh(new THREE.IcosahedronGeometry(1.75, 1), holoBlue);
  globe.position.y = 3.55;
  g.add(globe);

  // Stylized land facets attached to globe so rotation reads clearly
  const landA = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), holoGreen);
  landA.scale.set(1.3, 0.9, 0.4);
  landA.position.set(0.6, 0.45, 1.45);
  const landB = new THREE.Mesh(new THREE.OctahedronGeometry(0.5, 0), holoGreen);
  landB.scale.set(1.1, 1.2, 0.35);
  landB.position.set(-1.1, -0.25, -1.05);
  globe.add(landA, landB);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(2.45, 0.08, 8, 32), gold);
  ring.rotation.set(Math.PI / 2 - 0.35, 0.25, 0);
  ring.position.y = 3.55;
  g.add(ring);

  return { group: g, globe };
}

/** 5. Open-air Café Pod with solar-petal umbrella. */
export function createCafePod(accentColor = SOL.orange): THREE.Group {
  const g = new THREE.Group();
  const ceramic = makeMat(SOL.ceramic, 0.52, 0.08);
  const wood = makeMat(SOL.wood, 0.78, 0.02);
  const accent = makeMat(accentColor, 0.5, 0.1);
  const cyan = makeGlowMat(SOL.cyan, 0.85, 0.9);

  const pod = new THREE.Mesh(new RoundedBoxGeometry(3.8, 2.2, 2.8, 2, 0.35), ceramic);
  pod.position.y = 1.1;
  pod.castShadow = pod.receiveShadow = true;
  g.add(pod);

  const counter = new THREE.Mesh(new RoundedBoxGeometry(2.9, 0.95, 0.7, 1, 0.08), wood);
  counter.position.set(0, 0.55, 1.45);
  counter.castShadow = counter.receiveShadow = true;
  g.add(counter);

  const awning = new THREE.Mesh(new RoundedBoxGeometry(3.6, 0.18, 1.5, 1, 0.06), accent);
  awning.position.set(0, 2.15, 1.45);
  awning.rotation.x = 0.16;
  awning.castShadow = true;
  g.add(awning);

  const sign = new THREE.Mesh(new RoundedBoxGeometry(1.8, 0.45, 0.1, 1, 0.04), cyan);
  sign.position.set(0, 2.65, 1.1);
  g.add(sign);

  // Solar-petal umbrella beside the pod
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.3, 6), makeMat(SOL.gold, 0.35, 0.6));
  pole.position.set(2.8, 1.15, 1.2);
  const canopy = new THREE.Mesh(new THREE.ConeGeometry(1.45, 0.45, 8), accent);
  canopy.position.set(2.8, 2.35, 1.2);
  canopy.castShadow = true;
  g.add(pole, canopy);

  return g;
}

export type RelicKind = 'cone' | 'keyboard' | 'duck' | 'earbuds';

/** 6. Old-Earth Relic Museum Pedestal ("Ancient 21st-Century Artifacts"). */
export function createRelicPedestal(kind: RelicKind): THREE.Group {
  const g = new THREE.Group();
  const ceramic = makeMat(SOL.ceramic, 0.48, 0.1);
  const gold = makeMat(SOL.gold, 0.3, 0.65);
  const glass = makeGlassMat(0xc8f4ff, 0.28);

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.9, 1.05, 8), ceramic);
  base.position.y = 0.525;
  base.castShadow = base.receiveShadow = true;
  g.add(base);

  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.82, 0.1, 8), gold);
  rim.position.y = 1.06;
  g.add(rim);

  const caseMesh = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.15, 1.05), glass);
  caseMesh.position.y = 1.68;
  g.add(caseMesh);

  const relicGroup = new THREE.Group();
  relicGroup.position.y = 1.22;

  if (kind === 'cone') {
    const orange = makeMat(0xff6b22, 0.55, 0.05);
    const white = makeMat(0xffffff, 0.6, 0.0);
    const cBase = new THREE.Mesh(new RoundedBoxGeometry(0.62, 0.08, 0.62, 1, 0.02), orange);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.68, 10), orange);
    cone.position.y = 0.36;
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.165, 0.14, 10), white);
    stripe.position.y = 0.38;
    relicGroup.add(cBase, cone, stripe);
  } else if (kind === 'keyboard') {
    const board = new THREE.Mesh(new RoundedBoxGeometry(0.82, 0.08, 0.38, 1, 0.02), makeMat(0x2e3540, 0.5, 0.2));
    board.position.y = 0.22;
    board.rotation.x = 0.48;
    const keys = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.05, 0.24), makeMat(0xeef1f5, 0.5, 0.05));
    keys.position.y = 0.045;
    board.add(keys);
    relicGroup.add(board);
  } else if (kind === 'duck') {
    const yellow = makeMat(0xffd233, 0.4, 0.02);
    const billMat = makeMat(0xf07a24, 0.45, 0.02);
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), yellow);
    body.scale.set(1.2, 0.85, 0.95);
    body.position.y = 0.2;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), yellow);
    head.position.set(0.18, 0.42, 0);
    const bill = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.16, 6), billMat);
    bill.rotation.z = -Math.PI / 2;
    bill.position.set(0.36, 0.39, 0);
    relicGroup.add(body, head, bill);
  } else {
    // Tangled wired earbuds knot ("Ancient Ritual Knot — Never Successfully Untied")
    const wire = makeMat(0xf5f5f5, 0.4, 0.05);
    const knot = new THREE.Mesh(new THREE.TorusKnotGeometry(0.2, 0.032, 32, 6, 3, 5), wire);
    knot.position.y = 0.34;
    relicGroup.add(knot);
  }

  g.add(relicGroup);
  return g;
}

/** 7. Glass Gazebo sheltering the rotating Vintage Red Bicycle. */
export function createRelicGazebo(): { group: THREE.Group; turntable: THREE.Group } {
  const g = new THREE.Group();
  const ceramic = makeMat(SOL.ceramic, 0.5, 0.08);
  const gold = makeMat(SOL.gold, 0.3, 0.72);
  const glass = makeGlassMat(0xc5f0ff, 0.26);
  const velvet = makeMat(SOL.velvet, 0.9, 0.0);
  const red = makeMat(SOL.red, 0.32, 0.35);
  const dark = makeMat(0x282f3a, 0.6, 0.2);

  const floor = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.5, 0.4, 16), ceramic);
  floor.position.y = 0.2;
  floor.receiveShadow = true;
  g.add(floor);

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 4.2, 8), gold);
    col.position.set(Math.cos(a) * 3.6, 2.3, Math.sin(a) * 3.6);
    col.castShadow = true;
    g.add(col);
  }

  const roof = new THREE.Mesh(new THREE.SphereGeometry(3.8, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.48), glass);
  roof.position.y = 4.25;
  g.add(roof);

  const roofRim = new THREE.Mesh(new THREE.TorusGeometry(3.75, 0.16, 8, 28), gold);
  roofRim.rotation.x = Math.PI / 2;
  roofRim.position.y = 4.28;
  g.add(roofRim);

  // Rotating velvet turntable with vintage red bicycle
  const turntable = new THREE.Group();
  turntable.position.y = 0.42;

  const pad = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.85, 0.38, 16), velvet);
  pad.position.y = 0.19;
  turntable.add(pad);

  const bike = new THREE.Group();
  bike.position.y = 0.92;
  const wheelGeo = new THREE.TorusGeometry(0.5, 0.06, 8, 20);
  const wL = new THREE.Mesh(wheelGeo, dark);
  wL.position.set(-0.72, 0, 0);
  const wR = new THREE.Mesh(wheelGeo, dark);
  wR.position.set(0.72, 0, 0);
  const frameBar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.35, 6), red);
  frameBar.rotation.z = Math.PI / 2;
  frameBar.position.set(0, 0.35, 0);
  const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.95, 6), red);
  fork.rotation.z = -0.25;
  fork.position.set(0.6, 0.42, 0);
  const seatPost = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.72, 6), red);
  seatPost.position.set(-0.22, 0.36, 0);
  const seat = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.09, 0.18, 1, 0.03), dark);
  seat.position.set(-0.26, 0.75, 0);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.65, 6), gold);
  handle.rotation.x = Math.PI / 2;
  handle.position.set(0.48, 0.92, 0);

  bike.add(wL, wR, frameBar, fork, seatPost, seat, handle);
  turntable.add(bike);
  g.add(turntable);

  return { group: g, turntable };
}

/** 8. Skyglass Observatory Dome with twin golden light beams pointing toward the Orbital Ring. */
export function createObservatoryDome(): { group: THREE.Group; ringGroup: THREE.Group } {
  const g = new THREE.Group();
  const ceramic = makeMat(SOL.ceramic, 0.45, 0.1);
  const gold = makeMat(SOL.gold, 0.3, 0.72);
  const glass = makeGlassMat(0x88e4ff, 0.48);

  const drum = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 7.6, 5.2, 20), ceramic);
  drum.position.y = 2.6;
  drum.castShadow = drum.receiveShadow = true;
  g.add(drum);

  const terrace = new THREE.Mesh(new THREE.CylinderGeometry(8.6, 9.0, 0.6, 20), makeMat(SOL.ceramicWarm, 0.65, 0.05));
  terrace.position.y = 0.3;
  terrace.receiveShadow = true;
  g.add(terrace);

  const dome = new THREE.Mesh(new THREE.SphereGeometry(6.6, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.52), glass);
  dome.position.y = 5.15;
  g.add(dome);

  const goldRib = new THREE.Mesh(new THREE.TorusGeometry(6.7, 0.25, 8, 28), gold);
  goldRib.rotation.x = Math.PI / 2;
  goldRib.position.y = 5.2;
  g.add(goldRib);

  const ringGroup = new THREE.Group();
  ringGroup.position.y = 8.4;
  const crownRing = new THREE.Mesh(new THREE.TorusGeometry(7.9, 0.18, 8, 36), gold);
  crownRing.rotation.set(Math.PI / 2 - 0.18, 0.12, 0);
  ringGroup.add(crownRing);
  g.add(ringGroup);

  // Twin soft golden sky beams
  const beamMat = makeGlowMat(0xffe18a, 0.9, 0.14);
  for (const sx of [-1.8, 1.8]) {
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 1.25, 34, 10, 1, true), beamMat);
    beam.position.set(sx, 24, -1.5);
    beam.rotation.set(0.18, 0, sx < 0 ? 0.12 : -0.12);
    g.add(beam);
  }

  return { group: g, ringGroup };
}

/** 9. Bot-Dock yellow-and-white articulated robotic crane hoisting a practice satellite. */
export function createDockCrane(): THREE.Group {
  const g = new THREE.Group();
  const yellow = makeMat(SOL.yellow, 0.45, 0.18);
  const ceramic = makeMat(SOL.ceramic, 0.5, 0.1);
  const cyan = makeGlowMat(SOL.cyan, 1.0);

  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.9, 1.4, 8), ceramic);
  base.position.y = 0.7;
  base.castShadow = base.receiveShadow = true;
  g.add(base);

  const arm1 = new THREE.Mesh(new RoundedBoxGeometry(1.0, 7.6, 1.0, 1, 0.1), yellow);
  arm1.position.set(0, 4.6, 0);
  arm1.rotation.z = -0.15;
  arm1.castShadow = true;
  g.add(arm1);

  const arm2 = new THREE.Mesh(new RoundedBoxGeometry(6.8, 0.85, 0.85, 1, 0.1), yellow);
  arm2.position.set(3.4, 8.2, 0);
  arm2.castShadow = true;
  g.add(arm2);

  // Miniature practice satellite hanging from cable
  const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.8, 6), makeMat(SOL.slate, 0.5, 0.5));
  cable.position.set(6.2, 6.6, 0);
  const satBody = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 0.9), ceramic);
  satBody.position.set(6.2, 5.1, 0);
  const panelL = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.06, 0.7), cyan);
  panelL.position.set(5.0, 5.1, 0);
  const panelR = panelL.clone();
  panelR.position.set(7.4, 5.1, 0);
  g.add(cable, satBody, panelL, panelR);

  return g;
}

/** 10. Glowing cyan Mag-Boost Lane Strip. */
export function createMagBoostStrip(width = 2.6, length = 12): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new RoundedBoxGeometry(width, 0.08, length, 1, 0.03), makeMat(SOL.slate, 0.5, 0.25));
  base.position.y = 0.04;
  base.receiveShadow = true;
  g.add(base);

  const glow = new THREE.Mesh(new THREE.BoxGeometry(width * 0.76, 0.04, length * 0.94), makeGlowMat(SOL.cyan, 1.05, 0.9));
  glow.position.y = 0.08;
  g.add(glow);

  return g;
}

/** 11. Circular brass-and-glass Zero-G Jump Pad. */
export function createJumpPad(): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.85, 0.28, 16), makeMat(SOL.gold, 0.3, 0.72));
  base.position.y = 0.14;
  base.receiveShadow = true;
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 0.1, 16), makeGlowMat(SOL.cyan, 1.15, 0.88));
  pad.position.y = 0.29;
  const halo = new THREE.Mesh(new THREE.TorusGeometry(1.42, 0.07, 6, 24), makeGlowMat(0x88f5ff, 0.95, 0.75));
  halo.rotation.x = Math.PI / 2;
  halo.position.y = 0.65;
  g.add(base, pad, halo);
  return g;
}

/** 12. Towering glowing cyan Holo-Ring (Gear-Yard Arena & Sky-Dash checkpoints). */
export function createHoloRing(radius = 5.2, color = SOL.cyan): THREE.Group {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.22, 8, 36), makeGlowMat(color, 1.05, 0.86));
  ring.position.y = radius + 0.6;
  g.add(ring);
  return g;
}

/** 13. Golden Horizon Badge collectible. */
export function createGoldenBadge(): THREE.Group {
  const g = new THREE.Group();
  const gold = makeGlowMat(0xffcf45, 0.85, 1);
  const rim = makeMat(SOL.orange, 0.35, 0.55);
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), gold);
  gem.scale.set(1, 1.15, 0.45);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.08, 6, 18), rim);
  g.add(gem, ring);
  return g;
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

/** 16. Giant bouncy Holo-Ball for Horizon Promenade kickabout. */
export function createHoloBall(radius = 1.25): THREE.Group {
  const g = new THREE.Group();
  const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(radius, 1), makeGlowMat(0x2ee6d6, 0.85, 0.82));
  const stripe = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.98, 0.08, 6, 20), makeGlowMat(SOL.orange, 0.9));
  ball.add(stripe);
  ball.position.y = radius;
  g.add(ball);
  return g;
}

/** 17. Glowing pop-up Goal Post for Holo-Ball kickabout. */
export function createGoalPost(): THREE.Group {
  const g = new THREE.Group();
  const postMat = makeGlowMat(SOL.orange, 0.9, 0.92);
  const netMat = makeGlassMat(SOL.cyan, 0.22);
  for (const sx of [-2.4, 2.4]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 2.8, 8), postMat);
    post.position.set(sx, 1.4, 0);
    g.add(post);
  }
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 4.9, 8), postMat);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, 2.8, 0);
  const net = new THREE.Mesh(new THREE.BoxGeometry(4.7, 2.7, 0.15), netMat);
  net.position.set(0, 1.4, -0.4);
  g.add(bar, net);
  return g;
}

/** 18. Clean stacked thruster crate for Bot-Dock. */
export function createThrusterCrate(color = SOL.orange): THREE.Group {
  const g = new THREE.Group();
  const box = new THREE.Mesh(new RoundedBoxGeometry(1.5, 1.15, 1.2, 1, 0.08), makeMat(SOL.ceramic, 0.55, 0.1));
  box.position.y = 0.575;
  box.castShadow = box.receiveShadow = true;
  const band = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.22, 1.24), makeMat(color, 0.45, 0.2));
  band.position.y = 0.6;
  g.add(box, band);
  return g;
}

/** 19. Faceted coastal slate boulder (instancing-ready Asset Library rock). */
export function createCoastalBoulder(): THREE.Group {
  const g = new THREE.Group();
  const rock = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.75, 0),
    makeMat(0x7c8b96, 0.88, 0.04, { flatShading: true })
  );
  rock.scale.set(1.2, 0.72, 1.0);
  rock.position.y = 0.28;
  rock.castShadow = false;
  rock.receiveShadow = true;
  g.add(rock);
  return g;
}

/** Planet-local asset registrations appended into `src/catalog/AssetRegistry.ts`. */
export const SOLTERRA_ASSET_DEFS: readonly CatalogAssetDef[] = [
  {
    id: 'solterra:arcology_building',
    name: 'Solterra Arcology Tower',
    category: 'architecture',
    biome: 'temperate_forest',
    sourceFile: 'src/game/planets/home-planet/assets/index.ts',
    aliases: ['solterra', 'tower', 'dome', 'skyline'],
    tags: ['solterra', 'scifi', 'architecture'],
    footprint: { shape: 'circle', radius: 4.5, clearance: 1.0 },
    placement: { surface: 'any', walkable: false, blocksMovement: true, supportsInstancing: false, randomYaw: true, scaleRange: [0.8, 1.6] },
    wind: { enabled: false, swayAmplitude: 0, trunkAnchorY: 0 },
    useCase: 'Background skyline domes and terraced white-and-gold city towers.',
    create: () => ({ group: createArcologyBuilding() }),
  },
  {
    id: 'solterra:welcome_arch',
    name: 'Launchpad Welcome Arch',
    category: 'architecture',
    biome: 'temperate_forest',
    sourceFile: 'src/game/planets/home-planet/assets/index.ts',
    aliases: ['arch', 'launchpad', 'welcome'],
    tags: ['solterra', 'landmark'],
    footprint: { shape: 'box', width: 10.5, depth: 2.0, clearance: 0.5 },
    placement: { surface: 'any', walkable: true, blocksMovement: false, supportsInstancing: false, randomYaw: false, scaleRange: [1, 1] },
    wind: { enabled: false, swayAmplitude: 0, trunkAnchorY: 0 },
    useCase: 'Welcoming glowing archway in front of Launchpad Zero.',
    create: () => ({ group: createWelcomeArch() }),
  },
  {
    id: 'solterra:star_map_orrery',
    name: 'Star-Map Orrery',
    category: 'architecture',
    biome: 'temperate_forest',
    sourceFile: 'src/game/planets/home-planet/assets/index.ts',
    aliases: ['orrery', 'starmap', 'holo'],
    tags: ['solterra', 'hologram', 'landmark'],
    footprint: { shape: 'circle', radius: 2.2, clearance: 0.8 },
    placement: { surface: 'any', walkable: false, blocksMovement: true, supportsInstancing: false, randomYaw: false, scaleRange: [1, 1] },
    wind: { enabled: false, swayAmplitude: 0, trunkAnchorY: 0 },
    useCase: 'Spinning holographic planetary map beside Launchpad Zero.',
    create: () => {
      const { group, spinGroup } = createStarMapOrrery();
      return { group, update: (dt) => { spinGroup.rotation.y += dt * 0.45; } };
    },
  },
  {
    id: 'solterra:holo_earth_globe',
    name: 'Holo-Earth Fountain Globe',
    category: 'architecture',
    biome: 'temperate_forest',
    sourceFile: 'src/game/planets/home-planet/assets/index.ts',
    aliases: ['globe', 'earth', 'fountain'],
    tags: ['solterra', 'hologram', 'plaza'],
    footprint: { shape: 'circle', radius: 3.6, clearance: 1.0 },
    placement: { surface: 'any', walkable: false, blocksMovement: true, supportsInstancing: false, randomYaw: false, scaleRange: [1, 1] },
    wind: { enabled: false, swayAmplitude: 0, trunkAnchorY: 0 },
    useCase: 'Centerpiece rotating holographic Earth above the Horizon Promenade fountain.',
    create: () => {
      const { group, globe } = createHoloEarthGlobe();
      return { group, update: (dt) => { globe.rotation.y += dt * 0.35; } };
    },
  },
  {
    id: 'solterra:cafe_pod',
    name: 'Horizon Café Pod',
    category: 'architecture',
    biome: 'temperate_forest',
    sourceFile: 'src/game/planets/home-planet/assets/index.ts',
    aliases: ['cafe', 'pod', 'shop', 'umbrella'],
    tags: ['solterra', 'plaza'],
    footprint: { shape: 'box', width: 5.2, depth: 3.8, clearance: 0.8 },
    placement: { surface: 'any', walkable: false, blocksMovement: true, supportsInstancing: false, randomYaw: true, scaleRange: [1, 1.1] },
    wind: { enabled: false, swayAmplitude: 0, trunkAnchorY: 0 },
    useCase: 'Open-air café kiosk along the Horizon Promenade.',
    create: () => ({ group: createCafePod() }),
  },
  {
    id: 'solterra:relic_pedestal',
    name: 'Old-Earth Relic Pedestal',
    category: 'architecture',
    biome: 'temperate_forest',
    sourceFile: 'src/game/planets/home-planet/assets/index.ts',
    aliases: ['relic', 'museum', 'cone', 'duck', 'keyboard'],
    tags: ['solterra', 'lore', 'garden'],
    footprint: { shape: 'circle', radius: 1.0, clearance: 0.6 },
    placement: { surface: 'any', walkable: false, blocksMovement: true, supportsInstancing: false, randomYaw: true, scaleRange: [1, 1] },
    wind: { enabled: false, swayAmplitude: 0, trunkAnchorY: 0 },
    useCase: 'Glass pedestal displaying hilarious 21st-century artifacts.',
    states: ['cone', 'keyboard', 'duck', 'earbuds'],
    defaultState: 'cone',
    create: ({ state }) => ({
      group: createRelicPedestal((state as RelicKind) || 'cone'),
    }),
  },
  {
    id: 'solterra:relic_gazebo',
    name: 'Vintage Bicycle Gazebo',
    category: 'architecture',
    biome: 'temperate_forest',
    sourceFile: 'src/game/planets/home-planet/assets/index.ts',
    aliases: ['gazebo', 'bicycle', 'bike'],
    tags: ['solterra', 'landmark', 'garden'],
    footprint: { shape: 'circle', radius: 4.5, clearance: 1.0 },
    placement: { surface: 'any', walkable: true, blocksMovement: false, supportsInstancing: false, randomYaw: false, scaleRange: [1, 1] },
    wind: { enabled: false, swayAmplitude: 0, trunkAnchorY: 0 },
    useCase: 'Grand glass gazebo displaying a rotating vintage red bicycle.',
    create: () => {
      const { group, turntable } = createRelicGazebo();
      return { group, update: (dt) => { turntable.rotation.y += dt * 0.4; } };
    },
  },
  {
    id: 'solterra:observatory_dome',
    name: 'Skyglass Observatory Dome',
    category: 'architecture',
    biome: 'temperate_forest',
    sourceFile: 'src/game/planets/home-planet/assets/index.ts',
    aliases: ['observatory', 'skyglass', 'dome'],
    tags: ['solterra', 'landmark'],
    footprint: { shape: 'circle', radius: 9.0, clearance: 1.5 },
    placement: { surface: 'any', walkable: false, blocksMovement: true, supportsInstancing: false, randomYaw: false, scaleRange: [1, 1] },
    wind: { enabled: false, swayAmplitude: 0, trunkAnchorY: 0 },
    useCase: 'Cliffside observatory dome crowned with rotating light-rings and sky beams.',
    create: () => {
      const { group, ringGroup } = createObservatoryDome();
      return { group, update: (dt) => { ringGroup.rotation.y += dt * 0.25; } };
    },
  },
  {
    id: 'solterra:dock_crane',
    name: 'Bot-Dock Robotic Crane',
    category: 'architecture',
    biome: 'temperate_forest',
    sourceFile: 'src/game/planets/home-planet/assets/index.ts',
    aliases: ['crane', 'dock', 'satellite'],
    tags: ['solterra', 'landmark', 'pier'],
    footprint: { shape: 'circle', radius: 2.2, clearance: 0.8 },
    placement: { surface: 'any', walkable: false, blocksMovement: true, supportsInstancing: false, randomYaw: true, scaleRange: [1, 1] },
    wind: { enabled: false, swayAmplitude: 0, trunkAnchorY: 0 },
    useCase: 'Yellow-and-white crane hoisting a practice satellite over the Bot-Dock.',
    create: () => ({ group: createDockCrane() }),
  },
  {
    id: 'solterra:golden_badge',
    name: 'Golden Horizon Badge',
    category: 'architecture',
    biome: 'temperate_forest',
    sourceFile: 'src/game/planets/home-planet/assets/index.ts',
    aliases: ['badge', 'collectible', 'treasure'],
    tags: ['solterra', 'collectible'],
    footprint: { shape: 'circle', radius: 0.6, clearance: 0.2 },
    placement: { surface: 'any', walkable: true, blocksMovement: false, supportsInstancing: false, randomYaw: false, scaleRange: [1, 1] },
    wind: { enabled: false, swayAmplitude: 0, trunkAnchorY: 0 },
    useCase: 'Collectible Horizon Badge hidden across Beacon Bay.',
    create: () => ({ group: createGoldenBadge() }),
  },
  {
    id: 'solterra:boulder_coastal',
    name: 'Coastal Slate Boulder',
    category: 'terrain',
    biome: 'temperate_forest',
    sourceFile: 'src/game/planets/home-planet/assets/index.ts',
    aliases: ['rock', 'boulder', 'stone'],
    tags: ['solterra', 'scatter', 'rock'],
    footprint: { shape: 'circle', radius: 0.8, clearance: 0.3 },
    placement: { surface: 'any', walkable: false, blocksMovement: false, supportsInstancing: true, randomYaw: true, scaleRange: [0.6, 1.5] },
    wind: { enabled: false, swayAmplitude: 0, trunkAnchorY: 0 },
    useCase: 'Instanced weathered boulders along Beacon Bay cliffs and shores.',
    create: () => ({ group: createCoastalBoulder() }),
  },
];
