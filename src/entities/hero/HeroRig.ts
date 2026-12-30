import * as THREE from 'three';
import type { HeroAppearance } from './HeroAppearance';
import { buildHairMesh } from './HeroHairBuilder';
import {
  buildHeadFeatures,
  createSculptedHeadGeometry,
  type FaceExpression,
} from './HeroHeadFeatures';

export interface SculptedHeroRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  torso: THREE.Group;
  headPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  hairSwayPivot: THREE.Group;
  scarfSegments: THREE.Mesh[];
  chestCrystal: THREE.Mesh;
  shadowDisc: THREE.Mesh;
  resonanceMat: THREE.MeshStandardMaterial;
  tunicMat: THREE.MeshStandardMaterial;
  updateExpression: (dt: number, override?: FaceExpression) => void;
  dispose: () => void;
}

/**
 * Builds a charming, cap-free Zelda (Link's Awakening) / Tunic-style stylized human (~1.55m tall).
 * Shared across the playable Hero, the Character Studio 3D turntable, and co-op remote travelers.
 */
export function buildHeroRig(appearance: HeroAppearance): SculptedHeroRig {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(res: T): T => {
    disposables.push(res);
    return res;
  };

  const root = new THREE.Group();
  root.name = `hero_rig_${appearance.displayName}`;

  const bodyPivot = new THREE.Group();
  bodyPivot.position.set(0, 0.38, 0);
  root.add(bodyPivot);

  const torso = new THREE.Group();
  torso.position.set(0, 0.04, 0);
  bodyPivot.add(torso);

  // Shared materials for this hero instance
  const skinMat = track(
    new THREE.MeshStandardMaterial({ color: appearance.skinColor, roughness: 0.62, metalness: 0.0 }),
  );
  const tunicMat = track(
    new THREE.MeshStandardMaterial({ color: appearance.tunicColor, roughness: 0.72, metalness: 0.03 }),
  );
  const accentMat = track(
    new THREE.MeshStandardMaterial({ color: appearance.accentColor, roughness: 0.78, metalness: 0.02 }),
  );
  const pantsMat = track(
    new THREE.MeshStandardMaterial({ color: appearance.pantsColor, roughness: 0.82, metalness: 0.02 }),
  );
  const bootMat = track(
    new THREE.MeshStandardMaterial({ color: appearance.bootColor, roughness: 0.62, metalness: 0.06 }),
  );
  const brassMat = track(
    new THREE.MeshStandardMaterial({ color: 0xe6b84c, roughness: 0.3, metalness: 0.72 }),
  );
  const beltMat = track(
    new THREE.MeshStandardMaterial({ color: 0x4b2f1c, roughness: 0.65, metalness: 0.08 }),
  );
  const resonanceMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x2ee6d6,
      emissive: 0x2ee6d6,
      emissiveIntensity: 1.0,
      roughness: 0.25,
    }),
  );

  // Subtle silhouette adaptation per bodyStyle
  const isFem = appearance.bodyStyle === 'feminine';
  const isMasc = appearance.bodyStyle === 'masculine';
  const shoulderW = isMasc ? 0.25 : isFem ? 0.205 : 0.225;
  const waistTopR = isMasc ? 0.195 : isFem ? 0.165 : 0.18;
  const waistBotR = isFem ? 0.23 : isMasc ? 0.188 : 0.205;
  const skirtBotR = isFem ? 0.285 : isMasc ? 0.22 : 0.248;

  // === Compact Belted Tunic Body (~0.44m tall) ===
  const chestGeo = track(new THREE.CylinderGeometry(waistTopR, waistBotR, 0.34, 18));
  const chest = new THREE.Mesh(chestGeo, tunicMat);
  chest.position.y = 0.21;
  chest.scale.set(1.06, 1, 0.84);
  chest.castShadow = true;
  chest.receiveShadow = true;
  torso.add(chest);

  // Rounded shoulder cap so neck-to-shoulder transition is soft
  const shoulderGeo = track(new THREE.SphereGeometry(waistTopR * 0.98, 16, 10));
  const shoulder = new THREE.Mesh(shoulderGeo, tunicMat);
  shoulder.position.y = 0.35;
  shoulder.scale.set(1.12, 0.48, 0.84);
  shoulder.castShadow = true;
  torso.add(shoulder);

  // Outfit-specific details
  if (appearance.outfitStyle === 'adventurer-tunic') {
    // Flared lower tunic hem (split Zelda / Tunic silhouette)
    const hemGeo = track(new THREE.CylinderGeometry(waistBotR * 0.99, skirtBotR, 0.2, 18));
    const hem = new THREE.Mesh(hemGeo, tunicMat);
    hem.position.y = -0.02;
    hem.scale.set(1.06, 1, 0.88);
    hem.castShadow = true;
    torso.add(hem);

    // Classic cream V-collar trim
    const collarGeo = track(new THREE.TorusGeometry(0.115, 0.028, 8, 16));
    const collar = new THREE.Mesh(collarGeo, accentMat);
    collar.rotation.x = Math.PI * 0.5;
    collar.position.set(0, 0.395, 0.01);
    torso.add(collar);

    const vPlacket = new THREE.Mesh(track(new THREE.BoxGeometry(0.065, 0.14, 0.04)), accentMat);
    vPlacket.position.set(0, 0.32, waistTopR * 0.78);
    torso.add(vPlacket);
  } else if (appearance.outfitStyle === 'explorer-vest') {
    // Cream undershirt peek at hem & collar
    const underShirt = new THREE.Mesh(
      track(new THREE.CylinderGeometry(waistBotR * 0.97, skirtBotR * 0.92, 0.16, 16)),
      accentMat,
    );
    underShirt.position.y = -0.01;
    underShirt.scale.set(1.04, 1, 0.84);
    torso.add(underShirt);

    // Front vest lapels
    const lapelGeo = track(new THREE.BoxGeometry(0.08, 0.32, 0.05));
    for (const s of [-1, 1]) {
      const lapel = new THREE.Mesh(lapelGeo, accentMat);
      lapel.position.set(s * 0.075, 0.22, waistTopR * 0.76);
      torso.add(lapel);
    }
  } else {
    // Street jacket: cropped waist hem + inner shirt stripe
    const shirtStrip = new THREE.Mesh(track(new THREE.BoxGeometry(0.1, 0.34, 0.045)), accentMat);
    shirtStrip.position.set(0, 0.2, waistTopR * 0.78);
    torso.add(shirtStrip);

    const jacketCollar = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.125, 0.032, 8, 16)),
      tunicMat,
    );
    jacketCollar.rotation.x = Math.PI * 0.5;
    jacketCollar.position.set(0, 0.4, 0);
    torso.add(jacketCollar);
  }

  // Wide leather waist belt + gleaming brass buckle (on all outfits for toy-hero polish)
  const belt = new THREE.Mesh(
    track(new THREE.CylinderGeometry(waistBotR * 1.03, waistBotR * 1.05, 0.072, 18)),
    beltMat,
  );
  belt.position.y = 0.09;
  belt.scale.set(1.07, 1, 0.86);
  belt.castShadow = true;
  torso.add(belt);

  const buckle = new THREE.Mesh(track(new THREE.BoxGeometry(0.085, 0.082, 0.04)), brassMat);
  buckle.position.set(0, 0.09, waistBotR * 0.88);
  torso.add(buckle);

  // Subtle glowing chest resonance pin (anchors existing Hero combat/energy reference)
  const chestCrystal = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.038, 0)), resonanceMat);
  chestCrystal.position.set(0, 0.26, waistTopR * 0.88);
  torso.add(chestCrystal);

  // === Integrated Neck & Sculpted Vinyl-Diorama Head (~0.56m diameter) ===
  const headRadius = 0.28;
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.43, 0);
  bodyPivot.add(headPivot);

  // Shorter, seamlessly seated neck merging cleanly into tunic collar & jaw
  const neck = new THREE.Mesh(track(new THREE.CylinderGeometry(0.072, 0.095, 0.14, 14)), skinMat);
  neck.position.y = -0.01;
  headPivot.add(neck);

  const headCenter = new THREE.Group();
  headCenter.position.set(0, 0.27, 0);
  headPivot.add(headCenter);

  const headGeo = track(createSculptedHeadGeometry(headRadius));
  const headMesh = new THREE.Mesh(headGeo, skinMat);
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  headCenter.add(headMesh);

  // Cute small sculpted side ears tucked neatly at cheek level
  const earGeo = track(new THREE.SphereGeometry(0.056, 12, 10));
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(earGeo, skinMat);
    ear.position.set(s * (headRadius * 1.0), -0.025, -0.018);
    ear.scale.set(0.5, 0.92, 0.72);
    headCenter.add(ear);
  }

  // Real 3D glossy PBR eyes, TubeGeometry eyebrows, tiny nose & minimalist mouth
  const faceCtrl = buildHeadFeatures(appearance, headRadius);
  headCenter.add(faceCtrl.group);

  // Sculpted spline-lofted hair with full contoured temple cap (NO caps/hats!)
  const builtHair = buildHairMesh(appearance.hairStyle, appearance.hairColor, headRadius);
  headCenter.add(builtHair.group);

  // === Articulated Smooth Capsule Arms & Mitten Hands ===
  const createArm = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * shoulderW, 0.36, 0);
    const sleeveMat = appearance.outfitStyle === 'explorer-vest' ? accentMat : tunicMat;
    const arm = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.056, 0.19, 6, 10)), sleeveMat);
    arm.position.set(0, -0.14, 0);
    arm.castShadow = true;
    pivot.add(arm);

    const cuff = new THREE.Mesh(track(new THREE.CylinderGeometry(0.06, 0.058, 0.05, 10)), bootMat);
    cuff.position.set(0, -0.24, 0);
    pivot.add(cuff);

    const hand = new THREE.Mesh(track(new THREE.SphereGeometry(0.056, 12, 10)), skinMat);
    hand.position.set(0, -0.29, 0.01);
    hand.scale.set(0.95, 1.0, 1.08);
    hand.castShadow = true;
    pivot.add(hand);

    bodyPivot.add(pivot);
    return pivot;
  };
  const leftArmPivot = createArm(-1);
  const rightArmPivot = createArm(1);

  // === Articulated Legs & Chunky Cuffed Adventure Boots ===
  const createLeg = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.1, 0.0, 0);

    const leg = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.068, 0.14, 6, 10)), pantsMat);
    leg.position.set(0, -0.14, 0);
    leg.castShadow = true;
    pivot.add(leg);

    // Boot cuff collar
    const cuff = new THREE.Mesh(track(new THREE.CylinderGeometry(0.088, 0.082, 0.075, 12)), bootMat);
    cuff.position.set(0, -0.23, 0);
    cuff.castShadow = true;
    pivot.add(cuff);

    // Chunky rounded adventure boot
    const bootShaft = new THREE.Mesh(track(new THREE.CylinderGeometry(0.076, 0.08, 0.11, 12)), bootMat);
    bootShaft.position.set(0, -0.29, 0);
    pivot.add(bootShaft);

    const foot = new THREE.Mesh(track(new THREE.SphereGeometry(0.088, 12, 10)), bootMat);
    foot.position.set(0, -0.34, 0.045);
    foot.scale.set(0.96, 0.62, 1.38);
    foot.castShadow = true;
    pivot.add(foot);

    bodyPivot.add(pivot);
    return pivot;
  };
  const leftLegPivot = createLeg(-1);
  const rightLegPivot = createLeg(1);

  // === Optional Accessories ===
  const scarfSegments: THREE.Mesh[] = [];
  if (appearance.accessory === 'scarf') {
    const neckLoop = new THREE.Mesh(
      track(new THREE.TorusGeometry(0.145, 0.048, 10, 18)),
      accentMat,
    );
    neckLoop.rotation.x = Math.PI * 0.5;
    neckLoop.position.set(0, 0.415, 0);
    neckLoop.castShadow = true;
    bodyPivot.add(neckLoop);

    const segGeo = track(new THREE.BoxGeometry(0.11, 0.036, 0.14));
    for (let i = 0; i < 3; i++) {
      const seg = new THREE.Mesh(segGeo, accentMat);
      seg.position.set(0.04, 0.36 - i * 0.045, -0.17 - i * 0.11);
      seg.castShadow = true;
      bodyPivot.add(seg);
      scarfSegments.push(seg);
    }
  } else if (appearance.accessory === 'glasses') {
    const frameGeo = track(new THREE.TorusGeometry(0.078, 0.011, 8, 20));
    for (const s of [-1, 1]) {
      const frame = new THREE.Mesh(frameGeo, brassMat);
      frame.position.set(s * 0.105, -0.01, 0.285);
      headCenter.add(frame);
    }
    const bridge = new THREE.Mesh(track(new THREE.BoxGeometry(0.055, 0.014, 0.014)), brassMat);
    bridge.position.set(0, -0.005, 0.292);
    headCenter.add(bridge);
  } else if (appearance.accessory === 'satchel') {
    const strap = new THREE.Mesh(track(new THREE.TorusGeometry(0.24, 0.022, 6, 20)), beltMat);
    strap.position.set(0, 0.18, 0);
    strap.rotation.z = -0.72;
    strap.rotation.y = Math.PI * 0.5;
    strap.scale.set(0.84, 1.05, 1.0);
    torso.add(strap);

    const pouch = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 0.15, 0.085)), bootMat);
    pouch.position.set(0.21, 0.02, 0.02);
    pouch.rotation.z = 0.18;
    pouch.castShadow = true;
    torso.add(pouch);

    const flap = new THREE.Mesh(track(new THREE.BoxGeometry(0.148, 0.06, 0.092)), brassMat);
    flap.position.set(0.21, 0.065, 0.02);
    flap.rotation.z = 0.18;
    torso.add(flap);
  }

  // Fallback shadow disc (Hero.ts replaces this with its dynamic ground-projected blob shadow)
  const shadowDisc = new THREE.Mesh(
    track(new THREE.CircleGeometry(0.45, 20)),
    track(new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22 })),
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.01;
  root.add(shadowDisc);

  return {
    root,
    bodyPivot,
    torso,
    headPivot,
    leftArmPivot,
    rightArmPivot,
    leftLegPivot,
    rightLegPivot,
    hairSwayPivot: builtHair.swayPivot,
    scarfSegments,
    chestCrystal,
    shadowDisc,
    resonanceMat,
    tunicMat,
    updateExpression: faceCtrl.updateExpression,
    dispose: () => {
      faceCtrl.dispose();
      builtHair.dispose();
      for (let i = 0; i < disposables.length; i++) {
        disposables[i].dispose();
      }
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry?.dispose();
        }
      });
    },
  };
}
