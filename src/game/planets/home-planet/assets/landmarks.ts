import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { makeGlassMat, makeGlowMat, makeMat, SOL } from './shared';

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
