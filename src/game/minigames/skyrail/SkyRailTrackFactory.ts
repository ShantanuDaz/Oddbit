import * as THREE from 'three';
import { BOARD_SKINS, type BoardSkinMeta } from './SkyRailPerks';
import { TRAIN_ROOF_Y, type SkyRailObstacleKind, type SkyRailPowerupKind } from './SkyRailPRNG';
import type { BoardSkinId } from '../../../storage/OddbitDB';

let cachedGantryTex: THREE.CanvasTexture | null = null;
function getGantrySignTex(): THREE.CanvasTexture {
  if (cachedGantryTex) return cachedGantryTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#094D78';
    ctx.fillRect(0, 0, 256, 96);
    ctx.strokeStyle = '#FDE047';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 248, 88);
    ctx.fillStyle = '#67E8F9';
    ctx.font = '900 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('▼ ▼ ▼', 128, 48);
  }
  cachedGantryTex = new THREE.CanvasTexture(c);
  cachedGantryTex.colorSpace = THREE.SRGBColorSpace;
  return cachedGantryTex;
}

function buildSolterraTrain(
  isOncoming: boolean,
  withRamp: boolean,
): THREE.Group {
  const g = new THREE.Group();
  const len = withRamp ? 10.6 : 11.2;

  const creamMat = new THREE.MeshStandardMaterial({ color: 0xfff6e3, roughness: 0.42 });
  const liveryMat = new THREE.MeshStandardMaterial({
    color: isOncoming ? 0xef4444 : 0x0e84b0,
    roughness: 0.36,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: isOncoming ? 0xfbbf24 : 0xf97316,
    roughness: 0.32,
  });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xe5dcc8, roughness: 0.55 });
  const winMat = new THREE.MeshStandardMaterial({
    color: 0x1e3a5f, emissive: 0x0ea5e9, emissiveIntensity: 0.18, roughness: 0.18,
  });
  const maglevMat = new THREE.MeshBasicMaterial({ color: isOncoming ? 0xfbbf24 : 0x22d3ee });
  const headlightMat = new THREE.MeshBasicMaterial({ color: isOncoming ? 0xffe066 : 0xfff8d6 });

  // Main carriage body (roof top rests at TRAIN_ROOF_Y = 2.45m!)
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.08, 1.98, len), creamMat);
  body.position.y = 1.24;
  g.add(body);

  // Lower colored livery skirt + bright accent stripe
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.62, len + 0.08), liveryMat);
  skirt.position.y = 0.58;
  g.add(skirt);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.14, len + 0.12), accentMat);
  stripe.position.y = 0.96;
  g.add(stripe);

  // Walkable flat rooftop deck at exact y = 2.45m
  const roof = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.24, len + 0.1), roofMat);
  roof.position.y = TRAIN_ROOF_Y - 0.12;
  g.add(roof);

  // Subtle rooftop AC vents & safety trim rails
  const ventGeo = new THREE.BoxGeometry(0.95, 0.09, 1.15);
  const ventMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.6 });
  for (const vz of [-2.8, 0.8, 3.6]) {
    const v = new THREE.Mesh(ventGeo, ventMat);
    v.position.set(0, TRAIN_ROOF_Y + 0.03, vz);
    g.add(v);
  }

  // Glowing cyan maglev runners underneath
  const runnerGeo = new THREE.BoxGeometry(0.24, 0.18, len - 0.6);
  for (const sx of [-0.72, 0.72]) {
    const r = new THREE.Mesh(runnerGeo, maglevMat);
    r.position.set(sx, 0.14, 0);
    g.add(r);
  }

  // Recessed side window bands
  const sideWinGeo = new THREE.BoxGeometry(2.12, 0.52, len - 1.4);
  const sideWins = new THREE.Mesh(sideWinGeo, winMat);
  sideWins.position.set(0, 1.56, 0);
  g.add(sideWins);

  // Beveled front locomotive nose (+Z faces player)
  const nose = new THREE.Mesh(new THREE.BoxGeometry(2.02, 1.42, 0.85), liveryMat);
  nose.position.set(0, 1.1, len * 0.5 + 0.2);
  nose.rotation.x = 0.16;
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.68, 0.24), winMat);
  windshield.position.set(0, 1.58, len * 0.5 + 0.44);
  g.add(nose, windshield);

  // Twin glowing headlights on front nose
  const hlGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.12, 10);
  hlGeo.rotateX(Math.PI / 2);
  for (const hx of [-0.58, 0.58]) {
    const hl = new THREE.Mesh(hlGeo, headlightMat);
    hl.position.set(hx, 0.92, len * 0.5 + 0.62);
    g.add(hl);
  }

  // Attached golden-chevron boarding ramp facing the player (+Z)
  if (withRamp) {
    const rampLen = 5.4;
    const rampMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.28, roughness: 0.35,
    });
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.28, rampLen), rampMat);
    ramp.position.set(0, TRAIN_ROOF_Y * 0.5 - 0.08, len * 0.5 + 2.45);
    ramp.rotation.x = Math.atan2(TRAIN_ROOF_Y, rampLen);
    g.add(ramp);

    // Bright chevron strips on ramp
    const chevMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    const chevGeo = new THREE.BoxGeometry(1.5, 0.08, 0.28);
    for (let i = 0; i < 4; i++) {
      const ch = new THREE.Mesh(chevGeo, chevMat);
      ch.position.set(0, 0.35 + i * 0.56, len * 0.5 + 4.35 - i * 1.15);
      ch.rotation.x = Math.atan2(TRAIN_ROOF_Y, rampLen);
      g.add(ch);
    }
  }

  // Pulsing warning rail strip ahead of oncoming moving express trains
  if (isOncoming) {
    const warn = new THREE.Mesh(
      new THREE.BoxGeometry(1.65, 0.05, 16.0),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.55 }),
    );
    warn.name = 'warn_strip';
    warn.position.set(0, 0.05, len * 0.5 + 8.5);
    g.add(warn);
  }

  return g;
}

export function createObstacleMesh(kind: SkyRailObstacleKind): THREE.Group {
  if (kind === 'train_parked') return buildSolterraTrain(false, false);
  if (kind === 'train_ramp') return buildSolterraTrain(false, true);
  if (kind === 'train_oncoming') return buildSolterraTrain(true, false);

  const g = new THREE.Group();
  if (kind === 'hurdle') {
    // Striped amber-and-cream holographic energy barricade (Jump Over!)
    const postMat = new THREE.MeshStandardMaterial({ color: 0x094d78, roughness: 0.4 });
    const postGeo = new THREE.BoxGeometry(0.28, 1.18, 0.28);
    for (const sx of [-1.02, 1.02]) {
      const p = new THREE.Mesh(postGeo, postMat);
      p.position.set(sx, 0.59, 0);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), new THREE.MeshBasicMaterial({ color: 0xfde047 }));
      cap.position.set(sx, 1.24, 0);
      g.add(p, cap);
    }
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(2.04, 0.34, 0.24),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.35, roughness: 0.3 }),
    );
    bar.position.y = 0.78;
    const beam = new THREE.Mesh(
      new THREE.BoxGeometry(1.96, 0.14, 0.28),
      new THREE.MeshBasicMaterial({ color: 0xfef08a }),
    );
    beam.position.y = 0.78;
    g.add(bar, beam);
  } else if (kind === 'gantry') {
    // Sleek turquoise-and-gold Solterra Metro Gantry Gate with "▼▼▼" sign (Slide Under!)
    const postMat = new THREE.MeshStandardMaterial({ color: 0x0e84b0, roughness: 0.4 });
    const postGeo = new THREE.BoxGeometry(0.28, 3.05, 0.32);
    for (const sx of [-1.08, 1.08]) {
      const p = new THREE.Mesh(postGeo, postMat);
      p.position.set(sx, 1.52, 0);
      g.add(p);
    }
    const header = new THREE.Mesh(
      new THREE.BoxGeometry(2.42, 1.15, 0.44),
      new THREE.MeshStandardMaterial({ color: 0x094d78, roughness: 0.32 }),
    );
    header.position.y = 2.15;
    const signFace = new THREE.Mesh(
      new THREE.PlaneGeometry(2.2, 0.86),
      new THREE.MeshBasicMaterial({ map: getGantrySignTex() }),
    );
    signFace.position.set(0, 2.15, 0.24);
    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(2.48, 0.14, 0.48),
      new THREE.MeshBasicMaterial({ color: 0xfde047 }),
    );
    trim.position.y = 1.55;
    g.add(header, signFace, trim);
  } else if (kind === 'boost') {
    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(1.85, 0.08, 4.6),
      new THREE.MeshBasicMaterial({ color: 0xfde047 }),
    );
    pad.position.y = 0.05;
    const core = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.1, 3.8),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee }),
    );
    core.position.y = 0.06;
    g.add(pad, core);
  } else {
    const ramp = new THREE.Mesh(
      new THREE.BoxGeometry(1.9, 0.26, 3.8),
      new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x0891b2, emissiveIntensity: 0.45 }),
    );
    ramp.position.y = 0.55;
    ramp.rotation.x = 0.28;
    g.add(ramp);
  }
  return g;
}

let cachedMultTex: THREE.CanvasTexture | null = null;
function getMultiplierTex(): THREE.CanvasTexture {
  if (cachedMultTex) return cachedMultTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#FBBF24';
    ctx.fillRect(0, 0, 256, 256);
    ctx.beginPath();
    ctx.arc(128, 128, 108, 0, Math.PI * 2);
    ctx.fillStyle = '#D97706';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(128, 128, 92, 0, Math.PI * 2);
    ctx.fillStyle = '#F59E0B';
    ctx.fill();
    ctx.font = '900 120px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 14;
    ctx.strokeStyle = '#0F2942';
    ctx.strokeText('2×', 128, 134);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('2×', 128, 134);
  }
  cachedMultTex = new THREE.CanvasTexture(c);
  cachedMultTex.colorSpace = THREE.SRGBColorSpace;
  return cachedMultTex;
}

function addBaseHalo(parent: THREE.Group, colorHex: number): void {
  const halo = new THREE.Mesh(
    new THREE.RingGeometry(0.46, 0.72, 24),
    new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.48,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = -0.58;
  parent.add(halo);
}

/**
 * Iconic chunky low-poly 3D power-up pickup models (~1.05m tall) so every power-up
 * reads unmistakably from 45m+ down the Sky-Rail viaduct.
 */
export function createPowerupMesh(kind: SkyRailPowerupKind): THREE.Group {
  const g = new THREE.Group();

  if (kind === 'magnet') {
    // 1. Coral-red 3D U-shaped Horseshoe Magnet with silver pole tips & golden spark bar
    const mag = new THREE.Group();
    const redMat = new THREE.MeshStandardMaterial({
      color: 0xef4444, emissive: 0x991b1b, emissiveIntensity: 0.25, roughness: 0.35,
    });
    const silverMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.5, roughness: 0.22 });
    const arch = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.11, 8, 16, Math.PI), redMat);
    arch.position.y = 0.08;
    const legGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.32, 10);
    const tipGeo = new THREE.CylinderGeometry(0.115, 0.115, 0.14, 10);
    for (const sx of [-0.32, 0.32]) {
      const leg = new THREE.Mesh(legGeo, redMat);
      leg.position.set(sx, -0.08, 0);
      const tip = new THREE.Mesh(tipGeo, silverMat);
      tip.position.set(sx, -0.28, 0);
      mag.add(leg, tip);
    }
    const spark = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.07, 0.07),
      new THREE.MeshBasicMaterial({ color: 0xfde047 }),
    );
    spark.position.y = -0.28;
    mag.add(arch, spark);
    mag.position.y = 0.08;
    mag.rotation.z = Math.PI; // open U pointing upward
    g.add(mag);
    addBaseHalo(g, 0xfca5a5);
    return g;
  }

  if (kind === 'jetpack') {
    // 2. Twin Sky-Teal 3D Jetpack with cream/gold straps & mini flickering flames
    const tealMat = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9, emissive: 0x0369a1, emissiveIntensity: 0.25, roughness: 0.35,
    });
    const creamMat = new THREE.MeshStandardMaterial({ color: 0xfff8ec, roughness: 0.45 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.32, metalness: 0.4 });
    const slateMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5 });
    const outerFlameMat = new THREE.MeshBasicMaterial({ color: 0xfb923c });
    const innerFlameMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });

    const tankGeo = new THREE.CylinderGeometry(0.15, 0.16, 0.62, 10);
    const capGeo = new THREE.SphereGeometry(0.15, 10, 8);
    const nozzleGeo = new THREE.CylinderGeometry(0.09, 0.12, 0.12, 8);
    const flameOutGeo = new THREE.ConeGeometry(0.1, 0.34, 8);
    const flameInGeo = new THREE.ConeGeometry(0.055, 0.2, 6);

    for (const sx of [-0.21, 0.21]) {
      const tank = new THREE.Mesh(tankGeo, tealMat);
      tank.position.set(sx, 0.08, 0);
      const cap = new THREE.Mesh(capGeo, creamMat);
      cap.position.set(sx, 0.39, 0);
      const noz = new THREE.Mesh(nozzleGeo, slateMat);
      noz.position.set(sx, -0.26, 0);
      const fOut = new THREE.Mesh(flameOutGeo, outerFlameMat);
      fOut.rotation.x = Math.PI;
      fOut.position.set(sx, -0.45, 0);
      const fIn = new THREE.Mesh(flameInGeo, innerFlameMat);
      fIn.rotation.x = Math.PI;
      fIn.position.set(sx, -0.39, 0);
      g.add(tank, cap, noz, fOut, fIn);
    }
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.12, 0.26), creamMat);
    strap.position.y = 0.16;
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.3), goldMat);
    buckle.position.y = 0.16;
    g.add(strap, buckle);
    addBaseHalo(g, 0x7dd3fc);
    return g;
  }

  if (kind === 'boots') {
    // 3. Emerald Low-Poly Sneaker atop a 3-ring Golden Coil Spring
    const bootGroup = new THREE.Group();
    const emMat = new THREE.MeshStandardMaterial({
      color: 0x10b981, emissive: 0x047857, emissiveIntensity: 0.22, roughness: 0.38,
    });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.26, 0.52), emMat);
    upper.position.set(0, 0.16, 0.04);
    const ankle = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.24, 0.26), emMat);
    ankle.position.set(0, 0.36, -0.09);
    const toe = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), whiteMat);
    toe.scale.set(1, 0.72, 0.9);
    toe.position.set(0, 0.12, 0.28);
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.09, 0.62), whiteMat);
    sole.position.set(0, 0.02, 0.06);
    bootGroup.add(upper, ankle, toe, sole);
    bootGroup.position.y = 0.04;
    bootGroup.rotation.z = 0.2; // playful 12° tilt
    g.add(bootGroup);

    const springMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.45, roughness: 0.25 });
    const ringGeo = new THREE.TorusGeometry(0.22, 0.045, 7, 16);
    for (let i = 0; i < 3; i++) {
      const r = new THREE.Mesh(ringGeo, springMat);
      r.rotation.x = Math.PI / 2;
      r.position.y = -0.1 - i * 0.14;
      g.add(r);
    }
    const plate = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.3, 0.06, 12),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.55, roughness: 0.25 }),
    );
    plate.position.y = -0.44;
    g.add(plate);
    addBaseHalo(g, 0x6ee7b7);
    return g;
  }

  // 4. Gleaming Gold 2× Starburst Medallion (readable from both front & back!)
  const tex = getMultiplierTex();
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xd97706, emissive: 0x92400e, emissiveIntensity: 0.22, metalness: 0.55, roughness: 0.25,
  });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.14, 10), rimMat);
  body.rotation.x = Math.PI / 2;
  const faceGeo = new THREE.CircleGeometry(0.4, 24);
  const faceMat = new THREE.MeshBasicMaterial({ map: tex });
  const frontFace = new THREE.Mesh(faceGeo, faceMat);
  frontFace.position.z = 0.075;
  const backFace = new THREE.Mesh(faceGeo, faceMat);
  backFace.position.z = -0.075;
  backFace.rotation.y = Math.PI;
  g.add(body, frontFace, backFace);
  addBaseHalo(g, 0xfde047);
  return g;
}

export function createSkyBoardMesh(skinId: BoardSkinId): {
  group: THREE.Group;
  deckMat: THREE.MeshStandardMaterial;
  trimMat: THREE.MeshBasicMaterial;
  trailMat: THREE.MeshBasicMaterial;
} {
  const skin: BoardSkinMeta = BOARD_SKINS.find((s) => s.id === skinId) ?? BOARD_SKINS[0];
  const group = new THREE.Group();
  const deckMat = new THREE.MeshStandardMaterial({
    color: skin.deckHex, emissive: skin.deckHex, emissiveIntensity: 0.25, roughness: 0.28, metalness: 0.35,
  });
  const trimMat = new THREE.MeshBasicMaterial({ color: skin.trimHex });
  const trailMat = new THREE.MeshBasicMaterial({ color: skin.trailHex, transparent: true, opacity: 0.72 });

  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.11, 1.85), deckMat);
  const trim = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.06, 1.94), trimMat);
  trim.position.y = -0.02;
  const tailGeo = new THREE.BoxGeometry(0.14, 0.06, 1.6);
  for (const sx of [-0.24, 0.24]) {
    const t = new THREE.Mesh(tailGeo, trailMat);
    t.position.set(sx, -0.04, 1.65);
    group.add(t);
  }
  group.add(deck, trim);
  group.visible = false;
  return { group, deckMat, trimMat, trailMat };
}
