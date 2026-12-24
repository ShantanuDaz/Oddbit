import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { makeGlassMat, makeGlowMat, makeMat, SOL } from './shared';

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

/** 10. Sleek low-profile glowing cyan Mag-Boost Lane Strip with 0.35m grounding skirt. */
export function createMagBoostStrip(width = 2.6, length = 12): THREE.Group {
  const g = new THREE.Group();
  const skirt = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.08, 0.35, length + 0.08),
    makeMat(SOL.slate, 0.6, 0.18)
  );
  skirt.position.y = -0.175;
  skirt.receiveShadow = true;
  g.add(skirt);

  const base = new THREE.Mesh(
    new RoundedBoxGeometry(width, 0.05, length, 1, 0.02),
    makeMat(SOL.slate, 0.45, 0.28)
  );
  base.position.y = 0.025;
  base.receiveShadow = true;
  g.add(base);

  const glow = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.78, 0.028, length * 0.94),
    makeGlowMat(SOL.cyan, 1.05, 0.9)
  );
  glow.position.y = 0.058;
  g.add(glow);

  return g;
}

/** 11. Circular brass-and-glass Zero-G Jump Pad with 0.35m grounding skirt. */
export function createJumpPad(): THREE.Group {
  const g = new THREE.Group();
  const skirt = new THREE.Mesh(
    new THREE.CylinderGeometry(1.85, 1.98, 0.35, 16),
    makeMat(SOL.slate, 0.6, 0.2)
  );
  skirt.position.y = -0.175;
  skirt.receiveShadow = true;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.85, 0.24, 16), makeMat(SOL.gold, 0.3, 0.72));
  base.position.y = 0.12;
  base.receiveShadow = true;
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 0.08, 16), makeGlowMat(SOL.cyan, 1.15, 0.88));
  pad.position.y = 0.26;
  const halo = new THREE.Mesh(new THREE.TorusGeometry(1.42, 0.06, 6, 24), makeGlowMat(0x88f5ff, 0.95, 0.75));
  halo.rotation.x = Math.PI / 2;
  halo.position.y = 0.62;
  g.add(skirt, base, pad, halo);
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
