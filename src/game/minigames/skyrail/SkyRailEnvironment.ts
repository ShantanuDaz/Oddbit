import * as THREE from 'three';
import { CHUNK_LENGTH } from './SkyRailPRNG';

export const TRACK_SEGMENT_COUNT = 10;
export const TRACK_SEGMENT_LEN = CHUNK_LENGTH;

let cachedWindowTex: THREE.CanvasTexture | null = null;
function getSkyscraperWindowTex(): THREE.CanvasTexture {
  if (cachedWindowTex) return cachedWindowTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, 128, 256);
    for (let r = 0; r < 12; r++) {
      for (let col = 0; col < 4; col++) {
        ctx.fillStyle = (r + col) % 3 === 0 ? '#FFE8A3' : '#7AD0E6';
        ctx.fillRect(10 + col * 28, 12 + r * 20, 18, 11);
      }
    }
  }
  cachedWindowTex = new THREE.CanvasTexture(c);
  cachedWindowTex.colorSpace = THREE.SRGBColorSpace;
  return cachedWindowTex;
}

/**
 * Detailed sunlit Solterra Sky-Rail viaduct segment:
 * - Soft slate/cream recessed sleepers (no harsh black moiré!)
 * - Grounded blue-and-gold viaduct arches seated solidly into parapet plinths (5.6m clearance)
 */
export function createTrackSegment(index: number): THREE.Group {
  const seg = new THREE.Group();
  const isAlt = index % 2 === 0;

  // Main deck
  const deck = new THREE.Mesh(
    new THREE.BoxGeometry(9.2, 0.72, TRACK_SEGMENT_LEN),
    new THREE.MeshStandardMaterial({ color: isAlt ? 0xf5efe0 : 0xede5d4, roughness: 0.74 }),
  );
  deck.position.set(0, -0.36, -TRACK_SEGMENT_LEN * 0.5);
  seg.add(deck);

  // Underside turquoise girder
  const girder = new THREE.Mesh(
    new THREE.BoxGeometry(7.6, 1.2, TRACK_SEGMENT_LEN),
    new THREE.MeshStandardMaterial({ color: 0x0e84b0, roughness: 0.58 }),
  );
  girder.position.set(0, -1.25, -TRACK_SEGMENT_LEN * 0.5);
  seg.add(girder);

  // Softened warm mid-slate/cream sleepers (kills distant black-bar moiré)
  const sleeperMat = new THREE.MeshStandardMaterial({
    color: isAlt ? 0xb8c4d0 : 0xcbd5e1,
    roughness: 0.85,
  });
  const sleeperGeo = new THREE.BoxGeometry(7.9, 0.04, 0.55);
  for (let z = -2.0; z > -TRACK_SEGMENT_LEN; z -= 4.0) {
    const sl = new THREE.Mesh(sleeperGeo, sleeperMat);
    sl.position.set(0, 0.015, z);
    seg.add(sl);
  }

  // Glowing sky-cyan magnetic lane guide rails
  const railMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
  const railGeo = new THREE.BoxGeometry(0.11, 0.07, TRACK_SEGMENT_LEN);
  for (const x of [-3.82, -1.28, 1.28, 3.82]) {
    const rail = new THREE.Mesh(railGeo, railMat);
    rail.position.set(x, 0.04, -TRACK_SEGMENT_LEN * 0.5);
    seg.add(rail);
  }

  // Chunky cream-and-amber safety parapets (outer rail x = ±4.52)
  const parapetMat = new THREE.MeshStandardMaterial({ color: 0xfff8e7, roughness: 0.52 });
  const capMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.36 });
  for (const sx of [-4.52, 4.52]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.78, TRACK_SEGMENT_LEN), parapetMat);
    wall.position.set(sx, 0.36, -TRACK_SEGMENT_LEN * 0.5);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.16, TRACK_SEGMENT_LEN), capMat);
    cap.position.set(sx, 0.78, -TRACK_SEGMENT_LEN * 0.5);
    seg.add(wall, cap);
  }

  // Grounded steel-and-gold viaduct arch seated directly on parapet plinths (inner clearance ~5.6m)
  const archMat = new THREE.MeshStandardMaterial({ color: 0x0e84b0, roughness: 0.42, metalness: 0.2 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.32, metalness: 0.35 });
  const plinthGeo = new THREE.BoxGeometry(0.72, 1.35, 0.9);
  for (const sx of [-4.52, 4.52]) {
    const plinth = new THREE.Mesh(plinthGeo, archMat);
    plinth.position.set(sx, 1.15, -14);
    seg.add(plinth);
  }
  const archRing = new THREE.Mesh(new THREE.TorusGeometry(4.52, 0.26, 6, 22, Math.PI), archMat);
  archRing.position.set(0, 1.25, -14);
  const archTrim = new THREE.Mesh(new THREE.TorusGeometry(4.28, 0.1, 6, 22, Math.PI), goldMat);
  archTrim.position.set(0, 1.25, -14);
  seg.add(archRing, archTrim);

  // Side streetlamp finials mounted on the arch plinths
  const lampGeo = new THREE.SphereGeometry(0.22, 8, 8);
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
  for (const sx of [-4.52, 4.52]) {
    const lamp = new THREE.Mesh(lampGeo, lampMat);
    lamp.position.set(sx, 1.98, -14);
    seg.add(lamp);
  }

  // Support pier dropping into the clouds
  const pier = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 28, 2.4),
    new THREE.MeshStandardMaterial({ color: 0x14a3c7, roughness: 0.65 }),
  );
  pier.position.set(0, -15.5, -14);
  seg.add(pier);

  return seg;
}

/** Charming stylized Solterra Sky-Station platform framing the start of every run. */
export function createSkyStation(): THREE.Group {
  const g = new THREE.Group();
  const awningMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.42 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x094d78, roughness: 0.45 });
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0xfff8e7, roughness: 0.5 });

  for (const sx of [-4.8, 4.8]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.65, 5.4, 6.4), pillarMat);
    p.position.set(sx, 2.7, 1.0);
    g.add(p);
  }
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.65, 7.6), roofMat);
  canopy.position.set(0, 5.55, 1.0);
  const trim = new THREE.Mesh(new THREE.BoxGeometry(11.8, 0.25, 7.8), awningMat);
  trim.position.set(0, 5.18, 1.0);
  g.add(canopy, trim);
  return g;
}

/** Living parallax skyline with textured skyscrapers, sun halo, scrolling clouds & sky-blimps. */
export function createSkyBackdrop(): {
  group: THREE.Group;
  blimps: THREE.Group[];
  clouds: THREE.Group[];
} {
  const group = new THREE.Group();
  const winTex = getSkyscraperWindowTex();

  const sun = new THREE.Mesh(
    new THREE.CircleGeometry(20, 28),
    new THREE.MeshBasicMaterial({ color: 0xfff7d6, fog: false }),
  );
  sun.position.set(28, 42, -195);
  group.add(sun);

  const halo = new THREE.Mesh(
    new THREE.CircleGeometry(36, 28),
    new THREE.MeshBasicMaterial({ color: 0xffe8a3, transparent: true, opacity: 0.26, fog: false }),
  );
  halo.position.set(28, 42, -197);
  group.add(halo);

  const palette = [0xffe8d6, 0x99e9f2, 0xb2f2bb, 0xffd8a8, 0xf3d9fa];
  for (let i = 0; i < 20; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const h = 24 + (i % 6) * 10;
    const w = 6.5 + (i % 3) * 3.0;
    const mat = new THREE.MeshStandardMaterial({
      color: palette[i % palette.length],
      map: winTex,
      roughness: 0.72,
    });
    const bld = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), mat);
    const x = side * (22 + (i % 4) * 12);
    const z = -22 - i * 9;
    bld.position.set(x, -26 + h * 0.5, z);
    group.add(bld);
    const top = new THREE.Mesh(new THREE.BoxGeometry(w * 0.62, 3.8, w * 0.62), mat);
    top.position.set(x, -26 + h + 1.9, z);
    group.add(top);
  }

  // Scrolling parallax low-poly clouds (world-space recycled at 0.35x track speed)
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xfffdf7, emissive: 0xdff5ff, emissiveIntensity: 0.25, roughness: 0.9,
  });
  const puffGeo = new THREE.IcosahedronGeometry(1, 0);
  const clouds: THREE.Group[] = [];
  const cloudSpots: Array<[number, number, number, number]> = [
    [-22, 4, -30, 3.6], [20, 12, -52, 4.2], [-30, 14, -78, 4.8],
    [28, 6, -104, 4.4], [-24, -4, -128, 5.2], [26, 10, -154, 4.6],
    [-16, 16, -180, 4.0], [18, -5, -206, 5.0],
  ];
  for (const [cx, cy, cz, sc] of cloudSpots) {
    const cg = new THREE.Group();
    const p1 = new THREE.Mesh(puffGeo, cloudMat);
    p1.scale.set(sc * 1.4, sc * 0.6, sc);
    const p2 = new THREE.Mesh(puffGeo, cloudMat);
    p2.position.set(-sc * 0.7, -sc * 0.1, 0);
    p2.scale.set(sc * 0.85, sc * 0.45, sc * 0.75);
    const p3 = new THREE.Mesh(puffGeo, cloudMat);
    p3.position.set(sc * 0.75, -sc * 0.08, 0.2);
    p3.scale.set(sc * 0.9, sc * 0.48, sc * 0.75);
    cg.add(p1, p2, p3);
    cg.position.set(cx, cy, cz);
    group.add(cg);
    clouds.push(cg);
  }

  const blimps: THREE.Group[] = [];
  const blimpColors = [0xff6b3d, 0x22d3ee];
  for (let i = 0; i < 2; i++) {
    const bl = new THREE.Group();
    const hull = new THREE.Mesh(
      new THREE.SphereGeometry(2.6, 12, 10),
      new THREE.MeshStandardMaterial({ color: blimpColors[i], roughness: 0.45 }),
    );
    hull.scale.set(1.9, 0.82, 0.82);
    const gondola = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 0.7, 0.7),
      new THREE.MeshStandardMaterial({ color: 0xfff8e7, roughness: 0.6 }),
    );
    gondola.position.y = -2.2;
    bl.add(hull, gondola);
    bl.position.set(i === 0 ? -42 : 44, 18 + i * 7, -92 - i * 38);
    group.add(bl);
    blimps.push(bl);
  }

  return { group, blimps, clouds };
}

export function createFinishArch(): THREE.Group {
  const g = new THREE.Group();
  const postMat = new THREE.MeshStandardMaterial({ color: 0xfde047, roughness: 0.25 });
  for (const sx of [-4.4, 4.4]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.7, 6.8, 0.7), postMat);
    p.position.set(sx, 3.4, 0);
    g.add(p);
  }
  const banner = new THREE.Mesh(
    new THREE.BoxGeometry(9.6, 1.5, 0.52),
    new THREE.MeshStandardMaterial({ color: 0x0e84b0, emissive: 0x22d3ee, emissiveIntensity: 0.65 }),
  );
  banner.position.set(0, 6.4, 0);
  g.add(banner);
  g.visible = false;
  return g;
}
