import * as THREE from 'three';
import type { HeroAppearance } from './HeroAppearance';

export type FaceExpression = 'idle' | 'blink' | 'happy' | 'focused' | 'hurt';

/**
 * Smooth sculpted vinyl-diorama toy head geometry (Zelda: Link's Awakening / Tunic aesthetic).
 * Slightly fuller soft lower cheeks, gently tapered chin, and subtly flattened brow/eye plane.
 */
export function createSculptedHeadGeometry(radius = 0.28): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(radius, 32, 24);
  const pos = geo.attributes.position as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const ny = y / radius; // -1..+1
    const nx = x / radius;
    const nz = z / radius;

    // Fuller, softer lower cheeks
    if (ny > -0.55 && ny < 0.05) {
      const cheekW = Math.sin(((ny + 0.55) / 0.6) * Math.PI);
      x *= 1 + cheekW * 0.075;
      if (nz > 0) z += cheekW * 0.012 * radius * 2.2;
    }

    // Gently tapered soft chin
    if (ny < -0.35) {
      const chinT = Math.min(1, (-ny - 0.35) / 0.65);
      x *= 1 - chinT * 0.14;
      z *= 1 - chinT * 0.08;
      y -= chinT * 0.012;
    }

    // Slightly flattened brow/eye-socket plane on upper-front face so 3D eyes sit cleanly
    if (nz > 0.35 && ny > -0.2 && ny < 0.32 && Math.abs(nx) < 0.65) {
      const flat = (1 - Math.abs(nx) / 0.65) * Math.sin(((ny + 0.2) / 0.52) * Math.PI);
      z -= flat * 0.012;
    }

    pos.setXYZ(i, x, y, z);
  }

  geo.computeVertexNormals();
  return geo;
}

function createSoftBlushTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, 'rgba(235, 118, 112, 0.48)');
    grad.addColorStop(0.55, 'rgba(235, 118, 112, 0.18)');
    grad.addColorStop(1, 'rgba(235, 118, 112, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface HeadFaceController {
  group: THREE.Group;
  updateExpression: (dt: number, override?: FaceExpression) => void;
  dispose: () => void;
}

/**
 * Builds true 3D glossy PBR eyes, TubeGeometry eyebrows, tiny nose nub, minimalist 3D mouth,
 * and ultra-soft radial blush / tiny freckle specs. Zero 2D sticker decals.
 */
export function buildHeadFeatures(appearance: HeroAppearance, headRadius = 0.28): HeadFaceController {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(res: T): T => {
    disposables.push(res);
    return res;
  };

  const group = new THREE.Group();
  group.name = 'hero_3d_face';

  const skinMat = track(
    new THREE.MeshStandardMaterial({ color: appearance.skinColor, roughness: 0.62, metalness: 0.0 }),
  );
  const browColor = new THREE.Color(appearance.hairColor).multiplyScalar(0.68);
  const browMat = track(new THREE.MeshStandardMaterial({ color: browColor, roughness: 0.68 }));

  // Subtle dark core tinted slightly toward chosen eyeColor for unmistakable vinyl-toy gloss
  const eyeBase = new THREE.Color('#191513').lerp(new THREE.Color(appearance.eyeColor), 0.18);
  const eyeMat = track(
    new THREE.MeshPhysicalMaterial({
      color: eyeBase,
      roughness: 0.06,
      metalness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
    }),
  );
  const irisMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(appearance.eyeColor).lerp(new THREE.Color('#ffffff'), 0.18),
      roughness: 0.2,
      metalness: 0.05,
    }),
  );
  const glintMat = track(new THREE.MeshBasicMaterial({ color: 0xffffff }));
  const mouthMat = track(new THREE.MeshStandardMaterial({ color: 0xbf7868, roughness: 0.72 }));

  const isFem = appearance.bodyStyle === 'feminine';
  const eyeStyle = appearance.eyeStyle;
  const eyeScaleY = eyeStyle === 'determined' ? 0.88 : eyeStyle === 'gentle' ? 0.96 : 1.05;
  const eyeScaleX = eyeStyle === 'gentle' ? 1.04 : 1.0;

  const eyeGroups: THREE.Group[] = [];
  const browMeshes: THREE.Mesh[] = [];

  for (const side of [-1, 1] as const) {
    const eyePivot = new THREE.Group();
    eyePivot.position.set(side * 0.092, -0.01, headRadius * 0.94);
    eyePivot.rotation.y = side * 0.24;
    if (eyeStyle === 'determined') eyePivot.rotation.z = -side * 0.08;
    group.add(eyePivot);
    eyeGroups.push(eyePivot);

    // Sleek vertical-oval glossy bead lens
    const lens = new THREE.Mesh(track(new THREE.SphereGeometry(0.036, 18, 16)), eyeMat);
    lens.scale.set(0.96 * eyeScaleX, 1.44 * eyeScaleY, 0.56);
    eyePivot.add(lens);

    // Subtle lower iris crescent tint so eyeColor customization reads beautifully up close
    const iris = new THREE.Mesh(track(new THREE.SphereGeometry(0.024, 14, 10)), irisMat);
    iris.position.set(0, -0.018, 0.012);
    iris.scale.set(0.82, 0.58, 0.26);
    eyePivot.add(iris);

    // Ultra-tiny crisp 3D glint spec catching light alongside real PBR clearcoat highlight
    const glint = new THREE.Mesh(track(new THREE.SphereGeometry(0.008, 8, 8)), glintMat);
    glint.position.set(-0.011, 0.022, 0.021);
    eyePivot.add(glint);

    // Subtle curved lash tuck for feminine / gentle styles
    if (isFem || eyeStyle === 'gentle') {
      const lashCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-side * 0.02, 0.044 * eyeScaleY, 0.008),
        new THREE.Vector3(side * 0.014, 0.048 * eyeScaleY, 0.011),
        new THREE.Vector3(side * 0.038, 0.035 * eyeScaleY, 0.003),
      ]);
      const lash = new THREE.Mesh(track(new THREE.TubeGeometry(lashCurve, 8, 0.006, 6, false)), browMat);
      eyePivot.add(lash);
    }

    // 3D sculpted curved eyebrow hovering just above the eye
    const browCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.03, -0.003, 0),
      new THREE.Vector3(0, 0.008, 0.004),
      new THREE.Vector3(0.03, -0.004, 0),
    ]);
    const brow = new THREE.Mesh(track(new THREE.TubeGeometry(browCurve, 10, 0.0075, 7, false)), browMat);
    brow.position.set(side * 0.095, 0.068, headRadius * 0.94);
    brow.rotation.y = side * 0.22;
    if (eyeStyle === 'determined') brow.rotation.z = -side * 0.18;
    group.add(brow);
    browMeshes.push(brow);
  }

  // Cute tiny rounded 3D nose nub
  const nose = new THREE.Mesh(track(new THREE.SphereGeometry(0.021, 12, 10)), skinMat);
  nose.position.set(0, -0.056, headRadius * 1.0);
  nose.scale.set(0.95, 0.72, 0.9);
  group.add(nose);

  // Delicate minimalist 3D mouth (barely wider than the nose, soft warm rose-terracotta)
  const mouthCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.024, 0.004, 0),
    new THREE.Vector3(0, -0.005, 0.005),
    new THREE.Vector3(0.024, 0.004, 0),
  ]);
  const mouth = new THREE.Mesh(track(new THREE.TubeGeometry(mouthCurve, 10, 0.0055, 6, false)), mouthMat);
  mouth.position.set(0, -0.105, headRadius * 0.94);
  group.add(mouth);

  // Ultra-soft radial blush discs flush on the cheeks
  if (appearance.blush) {
    const blushTex = track(createSoftBlushTexture());
    const blushMat = track(
      new THREE.MeshBasicMaterial({ map: blushTex, transparent: true, depthWrite: false }),
    );
    const blushGeo = track(new THREE.PlaneGeometry(0.092, 0.056));
    for (const side of [-1, 1] as const) {
      const disc = new THREE.Mesh(blushGeo, blushMat);
      disc.position.set(side * 0.155, -0.055, headRadius * 0.875);
      disc.rotation.y = side * 0.48;
      disc.renderOrder = 2;
      group.add(disc);
    }
  }

  // Tiny soft freckle dot specs per cheek
  if (appearance.freckles) {
    const freckleMat = track(
      new THREE.MeshBasicMaterial({ color: 0x8a5236, transparent: true, opacity: 0.48 }),
    );
    const dotGeo = track(new THREE.SphereGeometry(0.0042, 6, 6));
    for (const side of [-1, 1] as const) {
      const offsets: Array<[number, number]> = [
        [0, 0],
        [0.014, -0.01],
        [-0.014, -0.008],
      ];
      for (const [ox, oy] of offsets) {
        const dot = new THREE.Mesh(dotGeo, freckleMat);
        dot.position.set(side * (0.145 + ox), -0.048 + oy, headRadius * 0.89);
        group.add(dot);
      }
    }
  }

  // Blinking & expression animation state (zero allocations per frame)
  let blinkTimer = 3.2;
  let blinkDuration = 0;

  const updateExpression = (dt: number, override: FaceExpression = 'idle') => {
    let isBlink = override === 'blink';
    if (!isBlink && override === 'idle') {
      if (blinkDuration > 0) {
        blinkDuration -= dt;
        isBlink = blinkDuration > 0;
        if (!isBlink) blinkTimer = 3.0 + Math.random() * 2.0;
      } else {
        blinkTimer -= dt;
        if (blinkTimer <= 0) {
          blinkDuration = 0.11;
          isBlink = true;
        }
      }
    }

    const isCheerful = override === 'happy' || (eyeStyle === 'cheerful' && override !== 'focused');
    const targetEyeY = isBlink ? 0.08 : isCheerful ? 0.36 : override === 'focused' ? 0.86 : 1.0;
    const damp = 1 - Math.exp(-26 * dt);
    for (let i = 0; i < eyeGroups.length; i++) {
      const eg = eyeGroups[i];
      eg.scale.y += (targetEyeY - eg.scale.y) * damp;
    }

    const browOffset = override === 'happy' ? 0.012 : override === 'focused' ? -0.01 : 0;
    for (let i = 0; i < browMeshes.length; i++) {
      const side = i === 0 ? -1 : 1;
      const b = browMeshes[i];
      b.position.y += (0.068 + browOffset - b.position.y) * damp;
      const targetRotZ =
        override === 'focused'
          ? -side * 0.24
          : override === 'hurt'
            ? side * 0.2
            : eyeStyle === 'determined'
              ? -side * 0.18
              : 0;
      b.rotation.z += (targetRotZ - b.rotation.z) * damp;
    }

    // Subtle mouth happiness / focus shift
    const targetMouthScaleY = override === 'happy' ? 1.8 : override === 'focused' ? 0.45 : 1.0;
    const targetMouthScaleX = override === 'happy' ? 1.32 : override === 'focused' ? 0.82 : 1.0;
    mouth.scale.x += (targetMouthScaleX - mouth.scale.x) * damp;
    mouth.scale.y += (targetMouthScaleY - mouth.scale.y) * damp;
  };

  return {
    group,
    updateExpression,
    dispose: () => {
      for (let i = 0; i < disposables.length; i++) disposables[i].dispose();
    },
  };
}
