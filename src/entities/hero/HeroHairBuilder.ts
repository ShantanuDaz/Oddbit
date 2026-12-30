import * as THREE from 'three';
import type { HairStyle } from './HeroAppearance';

export interface BuiltHair {
  group: THREE.Group;
  swayPivot: THREE.Group;
  material: THREE.MeshStandardMaterial;
  dispose: () => void;
}

/**
 * Generates a smooth lofted tapered hair ribbon/strand along a 3D CatmullRomCurve3.
 * Wide and rounded at the scalp root, hugging the head along its arc, tapering to a crisp tip.
 */
export function createHairLockGeometry(
  points: THREE.Vector3[],
  baseWidth: number,
  baseThickness: number,
  tipTaper = 0.08,
  tubularSegments = 14,
  radialSegments = 8,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  const pt = new THREE.Vector3();
  const side = new THREE.Vector3();
  const norm = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    curve.getPointAt(t, pt);
    const tangent = frames.tangents[i];

    // Keep cross-section orientation steady relative to scalp outward normal
    side.crossVectors(tangent, pt).normalize();
    if (side.lengthSq() < 0.001) {
      side.crossVectors(tangent, up).normalize();
    }
    norm.crossVectors(side, tangent).normalize();

    // Smooth swelling at root->mid, then crisp taper to tip
    const profile = t < 0.25 ? 0.88 + (t / 0.25) * 0.14 : Math.max(tipTaper, Math.pow(1 - (t - 0.25) / 0.75, 0.78));
    const w = baseWidth * profile;
    const h = baseThickness * profile;

    for (let j = 0; j <= radialSegments; j++) {
      const a = (j / radialSegments) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      // Slight sculpted crest on outer face
      const ridge = sa > 0 ? sa * 1.12 : sa * 0.75;
      const vx = pt.x + side.x * ca * w + norm.x * ridge * h;
      const vy = pt.y + side.y * ca * w + norm.y * ridge * h;
      const vz = pt.z + side.z * ca * w + norm.z * ridge * h;
      positions.push(vx, vy, vz);
      uvs.push(j / radialSegments, t);
    }
  }

  const stride = radialSegments + 1;
  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * stride + j;
      const b = a + stride;
      const c = b + 1;
      const d = a + 1;
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds sculpted, cap-free stylized vinyl-diorama hair for all 8 styles.
 * Uses a full contoured base hair cap (no bald temples or Z-fighting) plus tapered spline-lofted ribbons.
 */
export function buildHairMesh(style: HairStyle, colorHex: string, headRadius = 0.28): BuiltHair {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(res: T): T => {
    disposables.push(res);
    return res;
  };

  const group = new THREE.Group();
  group.name = `hero_hair_${style}`;
  const swayPivot = new THREE.Group();
  swayPivot.position.set(0, 0.04, -headRadius * 0.96);
  group.add(swayPivot);

  const mat = track(
    new THREE.MeshStandardMaterial({
      color: colorHex,
      roughness: 0.52,
      metalness: 0.04,
    }),
  );
  const tieMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xe8b94f,
      roughness: 0.36,
      metalness: 0.55,
    }),
  );

  // Full contoured inner hair cap covering top, back, nape, and sides cleanly (zero bald temples)
  const capR = headRadius * 1.045;
  const crownGeo = track(new THREE.SphereGeometry(capR, 30, 22, 0, Math.PI * 2, 0, Math.PI * 0.54));
  const crown = new THREE.Mesh(crownGeo, mat);
  crown.position.set(0, 0.025, -0.025);
  crown.rotation.x = -0.28;
  crown.scale.set(1.03, 0.98, 1.03);
  crown.castShadow = true;
  group.add(crown);

  // Back lower nape cup wrapping behind ears cleanly down to neck
  const napeGeo = track(
    new THREE.SphereGeometry(capR * 0.98, 24, 16, Math.PI * 0.16, Math.PI * 0.68, Math.PI * 0.3, Math.PI * 0.46),
  );
  const nape = new THREE.Mesh(napeGeo, mat);
  nape.rotation.y = Math.PI * 0.5;
  nape.position.set(0, 0.0, -0.032);
  nape.scale.set(1.01, 0.98, 1.02);
  nape.castShadow = true;
  group.add(nape);

  const addLock = (
    parent: THREE.Object3D,
    pts: Array<[number, number, number]>,
    w: number,
    h: number,
    tip = 0.08,
  ) => {
    const geo = track(
      createHairLockGeometry(
        pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])),
        w,
        h,
        tip,
      ),
    );
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    parent.add(mesh);
  };

  // Sculpted sideburns hugging cleanly in front of each ear
  const addSideburns = (drop = -0.08) => {
    for (const s of [-1, 1]) {
      addLock(
        group,
        [
          [s * 0.245, 0.14, 0.09],
          [s * 0.275, 0.04, 0.105],
          [s * 0.248, drop, 0.12],
        ],
        0.044,
        0.028,
        0.12,
      );
    }
  };

  // Sweeping Link's Awakening / Tunic parted bangs hovering cleanly above the brows
  const addSweptBangs = (count: 5 | 7 = 5, lift = 0.0) => {
    // Part slightly off-center (+0.035) for natural charm
    addLock(
      group,
      [
        [0.03, 0.265 + lift, 0.09],
        [-0.04, 0.22 + lift, 0.235],
        [-0.14, 0.125 + lift, 0.248],
      ],
      0.068,
      0.036,
      0.08,
    );
    addLock(
      group,
      [
        [0.04, 0.26 + lift, 0.1],
        [0.02, 0.2 + lift, 0.255],
        [-0.03, 0.13 + lift, 0.272],
      ],
      0.056,
      0.032,
      0.09,
    );
    addLock(
      group,
      [
        [0.06, 0.26 + lift, 0.09],
        [0.14, 0.21 + lift, 0.235],
        [0.215, 0.115 + lift, 0.21],
      ],
      0.068,
      0.036,
      0.08,
    );
    addLock(
      group,
      [
        [-0.04, 0.24 + lift, 0.12],
        [-0.16, 0.19 + lift, 0.215],
        [-0.245, 0.085 + lift, 0.165],
      ],
      0.058,
      0.032,
      0.1,
    );
    addLock(
      group,
      [
        [0.09, 0.245 + lift, 0.1],
        [0.2, 0.175 + lift, 0.195],
        [0.262, 0.075 + lift, 0.145],
      ],
      0.056,
      0.03,
      0.1,
    );
    if (count === 7) {
      addLock(
        group,
        [
          [0.03, 0.275 + lift, 0.06],
          [0.1, 0.24 + lift, 0.22],
          [0.155, 0.155 + lift, 0.252],
        ],
        0.046,
        0.026,
        0.07,
      );
      addLock(
        group,
        [
          [-0.01, 0.27 + lift, 0.07],
          [-0.09, 0.23 + lift, 0.228],
          [-0.11, 0.145 + lift, 0.264],
        ],
        0.044,
        0.025,
        0.07,
      );
    }
  };

  if (style === 'tousled') {
    addSweptBangs(7, 0.004);
    addSideburns(-0.085);
    // Layered sweeping crown-to-nape locks (no upward sausage spikes!)
    addLock(group, [[0.0, 0.305, -0.02], [-0.1, 0.27, -0.18], [-0.18, 0.08, -0.29]], 0.075, 0.038, 0.1);
    addLock(group, [[0.02, 0.305, -0.01], [0.11, 0.26, -0.19], [0.19, 0.07, -0.285]], 0.075, 0.038, 0.1);
    addLock(group, [[0.0, 0.295, -0.06], [0.0, 0.18, -0.28], [0.01, -0.05, -0.32]], 0.082, 0.042, 0.12);
    addLock(group, [[0.14, 0.21, -0.16], [0.22, 0.08, -0.24], [0.21, -0.09, -0.24]], 0.06, 0.032, 0.12);
    addLock(group, [[-0.14, 0.21, -0.16], [-0.22, 0.08, -0.24], [-0.21, -0.09, -0.24]], 0.06, 0.032, 0.12);
  } else if (style === 'bob') {
    addSweptBangs(5, 0.008);
    // Smooth curved chin-length bob locks hugging both cheeks cleanly
    for (const s of [-1, 1]) {
      addLock(group, [[s * 0.16, 0.22, 0.08], [s * 0.29, 0.04, 0.08], [s * 0.245, -0.16, 0.07]], 0.095, 0.046, 0.32);
      addLock(group, [[s * 0.18, 0.21, -0.04], [s * 0.3, 0.02, -0.06], [s * 0.255, -0.17, -0.06]], 0.1, 0.048, 0.34);
      addLock(group, [[s * 0.12, 0.19, -0.18], [s * 0.19, 0.01, -0.25], [s * 0.15, -0.17, -0.22]], 0.098, 0.046, 0.38);
    }
    addLock(group, [[0, 0.22, -0.2], [0, 0.02, -0.29], [0, -0.17, -0.25]], 0.115, 0.052, 0.42);
  } else if (style === 'ponytail') {
    addSweptBangs(5, 0.008);
    addSideburns(-0.075);
    const band = new THREE.Mesh(track(new THREE.TorusGeometry(0.064, 0.022, 8, 16)), tieMat);
    band.position.set(0, 0.04, 0);
    swayPivot.add(band);
    addLock(swayPivot, [[0, 0.05, 0], [0, 0.03, -0.14], [0, -0.14, -0.23], [0, -0.35, -0.2]], 0.095, 0.068, 0.1);
    addLock(swayPivot, [[-0.04, 0.04, -0.02], [-0.08, -0.02, -0.15], [-0.07, -0.2, -0.22], [-0.03, -0.32, -0.2]], 0.06, 0.042, 0.1);
    addLock(swayPivot, [[0.04, 0.04, -0.02], [0.08, -0.02, -0.15], [0.07, -0.2, -0.22], [0.03, -0.32, -0.2]], 0.06, 0.042, 0.1);
  } else if (style === 'twin-buns') {
    addSweptBangs(5, 0.01);
    addSideburns(-0.07);
    const bunGeo = track(new THREE.SphereGeometry(0.125, 16, 12));
    for (const s of [-1, 1]) {
      const bun = new THREE.Mesh(bunGeo, mat);
      bun.position.set(s * 0.255, 0.255, -0.07);
      bun.castShadow = true;
      group.add(bun);
      const ring = new THREE.Mesh(track(new THREE.TorusGeometry(0.082, 0.02, 8, 14)), tieMat);
      ring.position.set(s * 0.21, 0.215, -0.055);
      ring.rotation.y = s * 0.8;
      group.add(ring);
    }
  } else if (style === 'long-wave') {
    addSweptBangs(5, 0.008);
    addSideburns(-0.14);
    for (const ox of [-0.15, -0.06, 0.06, 0.15]) {
      addLock(
        swayPivot,
        [
          [ox, 0.08, 0.04 - Math.abs(ox) * 0.1],
          [ox * 1.15, -0.12, -0.04],
          [ox * 0.92, -0.32, 0.02],
          [ox * 1.08, -0.5, -0.06],
        ],
        0.076,
        0.04,
        0.18,
      );
    }
  } else if (style === 'curly') {
    const puffGeo = track(new THREE.SphereGeometry(0.095, 12, 10));
    const coords = [
      [0, 0.285, 0.09], [-0.12, 0.26, 0.13], [0.12, 0.26, 0.13],
      [-0.22, 0.185, 0.08], [0.22, 0.185, 0.08], [-0.26, 0.08, 0.02], [0.26, 0.08, 0.02],
      [0, 0.305, -0.05], [-0.16, 0.25, -0.12], [0.16, 0.25, -0.12],
      [0, 0.2, -0.22], [-0.17, 0.12, -0.21], [0.17, 0.12, -0.21],
      [0, 0.06, -0.26], [-0.15, -0.03, -0.24], [0.15, -0.03, -0.24],
    ];
    for (let i = 0; i < coords.length; i++) {
      const c = coords[i];
      const puff = new THREE.Mesh(puffGeo, mat);
      puff.position.set(c[0], c[1], c[2]);
      puff.scale.setScalar(0.9 + (i % 3) * 0.1);
      puff.castShadow = true;
      group.add(puff);
    }
  } else if (style === 'short-crop') {
    addSweptBangs(5, 0.015);
    addSideburns(-0.045);
    addLock(group, [[0.0, 0.295, 0.02], [0.06, 0.265, 0.16], [0.12, 0.21, 0.24]], 0.064, 0.03, 0.2);
    addLock(group, [[-0.08, 0.28, 0.0], [-0.02, 0.27, 0.15], [0.04, 0.22, 0.25]], 0.062, 0.03, 0.2);
  } else if (style === 'braid') {
    addSweptBangs(5, 0.008);
    addSideburns(-0.075);
    const linkGeo = track(new THREE.SphereGeometry(0.072, 12, 10));
    for (let i = 0; i < 4; i++) {
      const link = new THREE.Mesh(linkGeo, mat);
      link.position.set(Math.sin(i * 1.1) * 0.016, -0.02 - i * 0.105, -0.04 - i * 0.03);
      link.scale.set(1.08 - i * 0.1, 0.9, 0.88);
      link.castShadow = true;
      swayPivot.add(link);
    }
    const clasp = new THREE.Mesh(track(new THREE.TorusGeometry(0.044, 0.014, 6, 12)), tieMat);
    clasp.rotation.x = Math.PI * 0.5;
    clasp.position.set(0, -0.4, -0.15);
    swayPivot.add(clasp);
  }

  return {
    group,
    swayPivot,
    material: mat,
    dispose: () => {
      for (let i = 0; i < disposables.length; i++) disposables[i].dispose();
    },
  };
}
