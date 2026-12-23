import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { COOP_CLOAK_ACCENTS } from '../core/Palette';
import type { HeadStyle, HeroConfig } from '../core/types';
import { GeometryCache } from '../graphics/GeometryCache';
import { MaterialLibrary } from '../graphics/MaterialLibrary';

export interface HeroRig {
  root: THREE.Group;
  shadowDisc: THREE.Mesh;
  bodyPivot: THREE.Group;
  torso: THREE.Group;
  scarfRoot: THREE.Group;
  scarfSegments: THREE.Mesh[];
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  chestCrystal: THREE.Mesh;
  headPivot: THREE.Group;
  headMesh: THREE.Mesh;
  hairOrHood: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  resonanceMat: THREE.MeshStandardMaterial;
  ponchoMat: THREE.MeshStandardMaterial;
  tunicMat: THREE.MeshStandardMaterial;
  config: HeroConfig;
}

/**
 * 2.5-Head Designer Toy head profile (height ~0.52, soft rounded cheeks + slight jaw taper).
 */
function getDesignerHeadGeometry(): THREE.BufferGeometry {
  return GeometryCache.getOrCreate('toy:head-lathe', () => {
    const pts = [
      new THREE.Vector2(0.0, -0.24),
      new THREE.Vector2(0.14, -0.22),
      new THREE.Vector2(0.22, -0.14),
      new THREE.Vector2(0.245, -0.02),
      new THREE.Vector2(0.235, 0.12),
      new THREE.Vector2(0.17, 0.23),
      new THREE.Vector2(0.0, 0.27),
    ];
    return new THREE.LatheGeometry(pts, 8);
  });
}

/**
 * Cropped tech jacket LatheGeometry torso (height ~0.34, tapered waist).
 */
function getJacketTorsoGeometry(): THREE.BufferGeometry {
  return GeometryCache.getOrCreate('toy:jacket-lathe', () => {
    const pts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.185, 0.01),
      new THREE.Vector2(0.2, 0.1),
      new THREE.Vector2(0.18, 0.24),
      new THREE.Vector2(0.14, 0.34),
      new THREE.Vector2(0.0, 0.35),
    ];
    return new THREE.LatheGeometry(pts, 8);
  });
}

function createBeveledHairLockGeo(
  key: string,
  tipX: number,
  tipY: number,
  width: number,
  depth: number
): THREE.BufferGeometry {
  return GeometryCache.getOrCreate(key, () => {
    const shape = new THREE.Shape();
    shape.moveTo(-width * 0.5, 0);
    shape.lineTo(width * 0.5, 0);
    shape.lineTo(tipX, tipY);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.01,
      bevelSegments: 1,
      curveSegments: 1,
    });
    geo.center();
    return geo;
  });
}

function buildSweptHairAndVisor(
  headStyle: HeadStyle,
  collarMat: THREE.MeshStandardMaterial,
  metalMat: THREE.MeshStandardMaterial,
  visorGlassMat: THREE.MeshStandardMaterial
): THREE.Group {
  const group = new THREE.Group();
  const hairMat = MaterialLibrary.getVinylMaterial('hair-espresso', 0x242834, 0.48);

  // Base hair cap (cleanly wraps crown & back with zero forehead clipping)
  const capGeo = GeometryCache.getOrCreate('toy:hair-cap-v4', () => {
    return new THREE.SphereGeometry(0.264, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.56);
  });
  const cap = new THREE.Mesh(capGeo, hairMat);
  cap.position.set(0, 0.038, -0.005);
  cap.rotation.x = -0.12;
  cap.castShadow = true;
  group.add(cap);

  // 5 overlapping beveled geometric locks & swept bangs for a stylized silhouette from every angle
  const lockSpecs: Array<{
    key: string;
    tipX: number;
    tipY: number;
    width: number;
    depth: number;
    pos: [number, number, number];
    rot: [number, number, number];
  }> = [
    // 1. Main swept front-right bang
    {
      key: 'toy:hair-lock-bang-r-v3',
      tipX: 0.08,
      tipY: -0.14,
      width: 0.16,
      depth: 0.045,
      pos: [0.045, 0.125, 0.225],
      rot: [-0.22, 0.18, 0.18],
    },
    // 2. Angled front-left bang
    {
      key: 'toy:hair-lock-bang-l-v3',
      tipX: -0.06,
      tipY: -0.12,
      width: 0.13,
      depth: 0.04,
      pos: [-0.115, 0.125, 0.195],
      rot: [-0.18, -0.45, -0.16],
    },
    // 3. Top-left crown spike
    {
      key: 'toy:hair-lock-crown-l-v3',
      tipX: -0.05,
      tipY: 0.14,
      width: 0.14,
      depth: 0.055,
      pos: [-0.075, 0.275, 0.02],
      rot: [-0.25, -0.2, 0.35],
    },
    // 4. Top-right crown spike
    {
      key: 'toy:hair-lock-crown-r-v3',
      tipX: 0.06,
      tipY: 0.13,
      width: 0.14,
      depth: 0.055,
      pos: [0.085, 0.265, -0.03],
      rot: [-0.35, 0.25, -0.42],
    },
    // 5. Back nape swept lock
    {
      key: 'toy:hair-lock-back-v3',
      tipX: 0.04,
      tipY: -0.16,
      width: 0.18,
      depth: 0.05,
      pos: [0.02, 0.13, -0.235],
      rot: [0.22, 0.08, 0.05],
    },
  ];

  for (const spec of lockSpecs) {
    const geo = createBeveledHairLockGeo(
      spec.key,
      spec.tipX,
      spec.tipY,
      spec.width,
      spec.depth
    );
    const lock = new THREE.Mesh(geo, hairMat);
    lock.position.set(...spec.pos);
    lock.rotation.set(...spec.rot);
    lock.castShadow = true;
    group.add(lock);
  }

  if (headStyle === 'BotanistHat') {
    const brimGeo = GeometryCache.getOrCreate(
      'toy:hat-brim',
      () => new THREE.CylinderGeometry(0.36, 0.38, 0.035, 14)
    );
    const domeGeo = GeometryCache.getOrCreate(
      'toy:hat-dome',
      () => new THREE.CylinderGeometry(0.19, 0.24, 0.15, 12)
    );
    const brim = new THREE.Mesh(brimGeo, hairMat);
    brim.position.y = 0.25;
    const dome = new THREE.Mesh(domeGeo, collarMat);
    dome.position.y = 0.32;
    group.add(brim, dome);
  }

  // Dual-lens cyan goggles perched on the forehead above the bangs (eyes 100% unobstructed)
  const gogglePivot = new THREE.Group();
  gogglePivot.position.set(0, 0.175, 0.215);
  gogglePivot.rotation.x = -0.26;

  const strapGeo = GeometryCache.getOrCreate(
    'toy:goggle-strap-v3',
    () => new THREE.CylinderGeometry(0.266, 0.266, 0.032, 10, 1, true)
  );
  const strap = new THREE.Mesh(strapGeo, metalMat);
  strap.position.set(0, -0.01, -0.215);
  strap.rotation.x = 0.14;
  gogglePivot.add(strap);

  const frameGeo = GeometryCache.getOrCreate('toy:goggle-frame-v4', () => {
    const g = new THREE.CylinderGeometry(0.056, 0.056, 0.036, 8);
    g.rotateX(Math.PI / 2);
    g.scale(1.15, 0.85, 1.0);
    return g;
  });
  const lensGeo = GeometryCache.getOrCreate('toy:goggle-lens-v4', () => {
    const g = new THREE.CylinderGeometry(0.042, 0.042, 0.042, 8);
    g.rotateX(Math.PI / 2);
    g.scale(1.15, 0.82, 1.0);
    return g;
  });
  const bridgeGeo = GeometryCache.getOrCreate(
    'toy:goggle-bridge-v3',
    () => new THREE.BoxGeometry(0.05, 0.022, 0.034)
  );

  const bridge = new THREE.Mesh(bridgeGeo, metalMat);
  gogglePivot.add(bridge);

  for (const side of [-1, 1]) {
    const frame = new THREE.Mesh(frameGeo, metalMat);
    frame.position.set(side * 0.088, 0, 0);
    frame.rotation.y = side * -0.14;
    const lens = new THREE.Mesh(lensGeo, visorGlassMat);
    lens.position.set(side * 0.088, 0, 0.002);
    lens.rotation.y = side * -0.14;
    gogglePivot.add(frame, lens);
  }

  group.add(gogglePivot);

  return group;
}

/**
 * 2.5-Head Designer Toy Characters & NPCs.
 */
export const CharacterFactory = {
  createHero(config: HeroConfig): HeroRig {
    const root = new THREE.Group();
    root.name = 'CharacterRoot';

    // 1. Grounded Contact Shadow Disc (y = 0.015, depthWrite: false)
    const shadowGeo = GeometryCache.getOrCreate('hero:shadow-disc', () => {
      const g = new THREE.PlaneGeometry(1.05, 1.05);
      g.rotateX(-Math.PI / 2);
      return g;
    });
    const shadowMat = MaterialLibrary.getContactShadowMaterial(0.28);
    const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
    shadowDisc.position.y = 0.015;
    shadowDisc.renderOrder = 1;
    shadowDisc.name = 'ShadowDisc';
    root.add(shadowDisc);

    const fallbackCloak =
      config.playerIndex !== undefined
        ? COOP_CLOAK_ACCENTS[config.playerIndex % COOP_CLOAK_ACCENTS.length]
        : COOP_CLOAK_ACCENTS[0];
    const collarHex = config.cloakColor || fallbackCloak;
    const resHex = config.resonanceColor || '#2EE6D6';

    const resonanceMat = MaterialLibrary.createFrostedAcrylicMaterial(resHex, resHex, 0.55);
    const ponchoMat = MaterialLibrary.createVinylMaterial(
      collarHex === '#E85D4A' ? '#E85B48' : collarHex,
      0.5
    );
    const jacketMat = MaterialLibrary.getVinylMaterial('hero-jacket-v2', 0x282e3a, 0.52);
    const tunicMat = MaterialLibrary.createVinylMaterial(0xf2efe9, 0.54);
    const pantsMat = MaterialLibrary.getVinylMaterial('hero-pants', 0x353b4a, 0.54);
    const bootUpperMat = MaterialLibrary.getVinylMaterial('hero-boot-upper', 0x222733, 0.5);
    const skinMat = MaterialLibrary.getVinylMaterial('hero-skin', 0xecc09e, 0.5);
    const eyeMat = MaterialLibrary.getPianoBlackMaterial();
    const metalMat = MaterialLibrary.getBrushedMetalMaterial('dark-trim', 0x3a4152);
    const visorGlassMat = MaterialLibrary.getVisorGlassMaterial(resHex);

    // 2. BodyPivot (total character height ~ 1.45)
    const bodyPivot = new THREE.Group();
    bodyPivot.position.y = 0.36;
    bodyPivot.name = 'BodyPivot';
    root.add(bodyPivot);

    // Cropped matte charcoal tech jacket + saffron-coral collar + brushed metal zipper seam
    const torso = new THREE.Group();
    torso.name = 'Torso';
    const jacket = new THREE.Mesh(getJacketTorsoGeometry(), jacketMat);
    jacket.castShadow = jacket.receiveShadow = true;

    const zipperGeo = GeometryCache.getOrCreate(
      'toy:jacket-zipper-v3',
      () => new THREE.BoxGeometry(0.022, 0.25, 0.02)
    );
    const zipper = new THREE.Mesh(zipperGeo, metalMat);
    zipper.position.set(0, 0.16, 0.185);

    // Compact rounded backpack + shoulder straps
    const packMat = MaterialLibrary.getVinylMaterial('hero-backpack', 0x6b4a35, 0.56);
    const packGeo = GeometryCache.getOrCreate(
      'toy:backpack-v3',
      () => new RoundedBoxGeometry(0.22, 0.24, 0.11, 1, 0.04)
    );
    const packFlapGeo = GeometryCache.getOrCreate(
      'toy:backpack-flap-v3',
      () => new THREE.BoxGeometry(0.18, 0.08, 0.035)
    );
    const strapGeo = GeometryCache.getOrCreate(
      'toy:backpack-strap-v3',
      () => new THREE.BoxGeometry(0.032, 0.16, 0.04)
    );
    const backpack = new THREE.Mesh(packGeo, packMat);
    backpack.position.set(0, 0.19, -0.185);
    backpack.castShadow = true;
    const packFlap = new THREE.Mesh(packFlapGeo, metalMat);
    packFlap.position.set(0, 0.12, -0.238);
    torso.add(jacket, zipper, backpack, packFlap);
    for (const side of [-1, 1]) {
      const strap = new THREE.Mesh(strapGeo, packMat);
      strap.position.set(side * 0.105, 0.25, -0.06);
      strap.rotation.x = 0.35;
      torso.add(strap);
    }
    bodyPivot.add(torso);

    // Glowing frosted-acrylic Resonance core on chest (anchored at zipper top)
    const coreGeo = GeometryCache.getOrCreate(
      'toy:chest-core-v3',
      () => new THREE.BoxGeometry(0.055, 0.055, 0.028)
    );
    const chestCrystal = new THREE.Mesh(coreGeo, resonanceMat);
    chestCrystal.position.set(0, 0.26, 0.185);
    chestCrystal.name = 'ResonanceLantern';
    bodyPivot.add(chestCrystal);

    // Wrapped Coral Collar Scarf + 2 Fluttering Cyan Ribbon Tails
    const scarfRoot = new THREE.Group();
    scarfRoot.position.set(0, 0.365, -0.02);
    scarfRoot.name = 'ScarfRoot';
    const neckRingGeo = GeometryCache.getOrCreate(
      'toy:scarf-coral-ring-v3',
      () => new THREE.TorusGeometry(0.165, 0.058, 5, 10)
    );
    const neckRing = new THREE.Mesh(neckRingGeo, ponchoMat);
    neckRing.rotation.x = Math.PI * 0.5;
    neckRing.position.set(0, 0.0, 0.02);
    neckRing.castShadow = true;
    scarfRoot.add(neckRing);

    const scarfSegments: THREE.Mesh[] = [];
    const tailConfigs = [
      { key: 'toy:scarf-tail-0-v3', w: 0.085, d: 0.22, rx: 0.12, ry: 0.42, x: 0.06, y: 0.01, z: -0.16 },
      { key: 'toy:scarf-tail-1-v3', w: 0.068, d: 0.18, rx: -0.1, ry: 0.24, x: 0.03, y: -0.04, z: -0.15 },
    ];
    for (const tc of tailConfigs) {
      const segGeo = GeometryCache.getOrCreate(
        tc.key,
        () => new THREE.BoxGeometry(tc.w, 0.022, tc.d)
      );
      const seg = new THREE.Mesh(segGeo, resonanceMat);
      seg.position.set(tc.x, tc.y, tc.z);
      seg.rotation.set(tc.rx, tc.ry, 0);
      scarfRoot.add(seg);
      scarfSegments.push(seg);
    }
    bodyPivot.add(scarfRoot);

    // 2-Segment Capsule Arms + Satin-Vinyl Rounded Hands
    const upperArmGeo = GeometryCache.getOrCreate(
      'toy:arm-upper-v3',
      () => new THREE.CapsuleGeometry(0.046, 0.1, 1, 5)
    );
    const foreArmGeo = GeometryCache.getOrCreate(
      'toy:arm-fore-v3',
      () => new THREE.CapsuleGeometry(0.042, 0.09, 1, 5)
    );
    const handGeo = GeometryCache.getOrCreate(
      'toy:hand-v3',
      () => new THREE.SphereGeometry(0.05, 6, 4)
    );

    const buildArm = (side: -1 | 1, name: string): THREE.Group => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.22, 0.3, 0);
      pivot.name = name;
      const upper = new THREE.Mesh(upperArmGeo, jacketMat);
      upper.position.y = -0.075;
      upper.castShadow = true;
      const fore = new THREE.Mesh(foreArmGeo, ponchoMat);
      fore.position.set(0, -0.18, 0.015);
      fore.castShadow = true;
      const hand = new THREE.Mesh(handGeo, skinMat);
      hand.position.set(0, -0.26, 0.025);
      pivot.add(upper, fore, hand);
      return pivot;
    };

    const leftArmPivot = buildArm(-1, 'LeftArmPivot');
    const rightArmPivot = buildArm(1, 'RightArmPivot');
    bodyPivot.add(leftArmPivot, rightArmPivot);

    // HeadPivot (~2.5 heads tall: head height ~0.56, world top ~1.45)
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.68, 0);
    headPivot.name = 'HeadPivot';
    bodyPivot.add(headPivot);

    const headMesh = new THREE.Mesh(getDesignerHeadGeometry(), skinMat);
    headMesh.castShadow = true;
    headMesh.name = 'FacePlate';
    headPivot.add(headMesh);

    // Wide-set Glossy Black Catchlight Eyes (roughness 0.04 -> crisp white PMREM catchlight)
    const eyeGeo = GeometryCache.getOrCreate(
      'toy:catchlight-eye-v3',
      () => new THREE.SphereGeometry(0.044, 6, 5)
    );
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(eyeGeo, eyeMat);
      eye.position.set(side * 0.105, -0.025, 0.215);
      eye.scale.set(0.95, 1.1, 0.72);
      headPivot.add(eye);
    }

    // Tiny sculpted rounded nose dot (no mouth)
    const noseGeo = GeometryCache.getOrCreate(
      'toy:nose-dot-v3',
      () => new THREE.SphereGeometry(0.02, 5, 4)
    );
    const nose = new THREE.Mesh(noseGeo, skinMat);
    nose.position.set(0, -0.065, 0.242);
    headPivot.add(nose);

    // Small rounded side ears
    const earGeo = GeometryCache.getOrCreate(
      'toy:ear-v3',
      () => new THREE.SphereGeometry(0.052, 6, 4)
    );
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(earGeo, skinMat);
      ear.position.set(side * 0.235, -0.02, -0.01);
      ear.scale.set(0.65, 1.0, 0.8);
      headPivot.add(ear);
    }

    const hairOrHood = buildSweptHairAndVisor(
      config.headStyle,
      ponchoMat,
      metalMat,
      visorGlassMat
    );
    hairOrHood.name = 'ExplorerHood';
    headPivot.add(hairOrHood);

    // Compact Legs + Chunky Two-Tone Designer Sneaker Boots with white sole & lace stripes
    const legGeo = GeometryCache.getOrCreate(
      'toy:leg-capsule-v3',
      () => new THREE.CapsuleGeometry(0.064, 0.2, 1, 5)
    );
    const bootUpperGeo = GeometryCache.getOrCreate('toy:boot-upper-v4', () => {
      const g = new THREE.CylinderGeometry(0.068, 0.078, 0.088, 6);
      g.scale(0.95, 1.0, 1.35);
      return g;
    });
    const bootSoleGeo = GeometryCache.getOrCreate(
      'toy:boot-sole-v3',
      () => new THREE.BoxGeometry(0.158, 0.042, 0.228)
    );
    const laceStripeGeo = GeometryCache.getOrCreate(
      'toy:boot-lace-v3',
      () => new THREE.BoxGeometry(0.075, 0.012, 0.022)
    );

    const buildLeg = (side: -1 | 1, name: string): THREE.Group => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.095, 0.4, 0);
      pivot.name = name;
      const leg = new THREE.Mesh(legGeo, pantsMat);
      leg.position.y = -0.14;
      leg.castShadow = true;
      const bootUpper = new THREE.Mesh(bootUpperGeo, bootUpperMat);
      bootUpper.position.set(0, -0.33, 0.025);
      bootUpper.castShadow = true;
      const sole = new THREE.Mesh(bootSoleGeo, tunicMat);
      sole.position.set(0, -0.378, 0.025);
      const lace1 = new THREE.Mesh(laceStripeGeo, tunicMat);
      lace1.position.set(0, -0.286, 0.055);
      const lace2 = new THREE.Mesh(laceStripeGeo, tunicMat);
      lace2.position.set(0, -0.292, 0.092);
      pivot.add(leg, bootUpper, sole, lace1, lace2);
      return pivot;
    };

    const leftLegPivot = buildLeg(-1, 'LeftLegPivot');
    const rightLegPivot = buildLeg(1, 'RightLegPivot');
    root.add(leftLegPivot, rightLegPivot);

    return {
      root,
      shadowDisc,
      bodyPivot,
      torso,
      scarfRoot,
      scarfSegments,
      leftArmPivot,
      rightArmPivot,
      chestCrystal,
      headPivot,
      headMesh,
      hairOrHood,
      leftLegPivot,
      rightLegPivot,
      resonanceMat,
      ponchoMat,
      tunicMat,
      config,
    };
  },
};
