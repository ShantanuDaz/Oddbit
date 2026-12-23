import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PALETTE } from '../core/Palette';
import type { LevelDefinition, PlatformDef } from '../core/types';
import { GeometryCache } from '../graphics/GeometryCache';
import { MaterialLibrary } from '../graphics/MaterialLibrary';

interface PlacementGridLike {
  addRect(minX: number, maxX: number, minZ: number, maxZ: number, priority?: number): void;
  canPlaceCircle(x: number, z: number, radius: number): boolean;
  tryPlaceCircle(x: number, z: number, radius: number, priority?: number): boolean;
}

function hash01(seed: number): number {
  const s = Math.sin(seed) * 43758.5453;
  return s - Math.floor(s);
}

export type OakColorKind = 'teal' | 'amber' | 'coral' | 'sage';

export type TreePaletteKind =
  | OakColorKind
  | 'pine'
  | 'forestDeep'
  | 'forestPine';

export const TREE_CANOPY_PALETTES: Record<TreePaletteKind, { base: number; top: number }> = {
  teal: { base: 0x1b5246, top: 0x2b7a69 },
  amber: { base: 0xa36b1e, top: 0xd99636 },
  coral: { base: 0x9e4738, top: 0xd46854 },
  sage: { base: 0x336339, top: 0x4c8a52 },
  pine: { base: 0x16382b, top: 0x22523f },
  forestDeep: { base: 0x102921, top: 0x1a3e32 },
  forestPine: { base: 0x16382b, top: 0x22523f },
};

const BUSH_PALETTE = { base: 0x6bbf4e, top: 0x9be068 };

export interface ContactShadowEntry {
  x: number;
  y: number;
  z: number;
  radius: number;
}

function applyVerticalGradient(
  geo: THREE.BufferGeometry,
  minY: number,
  maxY: number,
  baseHex: number,
  topHex: number
): THREE.BufferGeometry {
  const posAttr = geo.getAttribute('position');
  const colors = new Float32Array(posAttr.count * 3);
  const deep = new THREE.Color(baseHex);
  const light = new THREE.Color(topHex);
  const tmp = new THREE.Color();
  const span = Math.max(0.01, maxY - minY);
  for (let i = 0; i < posAttr.count; i++) {
    const y = posAttr.getY(i);
    const t = Math.max(0, Math.min(1, (y - minY) / span));
    tmp.copy(deep).lerp(light, t);
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

function paintFloraPart(
  source: THREE.BufferGeometry,
  hex: number,
  matrix?: THREE.Matrix4
): THREE.BufferGeometry {
  const g = source.index ? source.toNonIndexed() : source.clone();
  if (g.hasAttribute('uv')) g.deleteAttribute('uv');
  if (matrix) g.applyMatrix4(matrix);
  const posAttr = g.getAttribute('position');
  const colors = new Float32Array(posAttr.count * 3);
  const col = new THREE.Color(hex);
  for (let i = 0; i < posAttr.count; i++) {
    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

function createChevronPairGeo(span: number, depth: number, drop: number): THREE.BufferGeometry {
  // 2 angled low-poly leaflet blades (4 triangles total) forming a chevron pair
  const positions = new Float32Array([
    // Left leaflet (2 tris)
    0, 0, 0,
    -span, 0.015, depth * 0.45,
    -span * 0.55, -drop, depth,
    0, 0, 0,
    -span * 0.55, -drop, depth,
    0, 0, depth * 0.55,
    // Right leaflet (2 tris)
    0, 0, 0,
    span * 0.55, -drop, depth,
    span, 0.015, depth * 0.45,
    0, 0, 0,
    0, 0, depth * 0.55,
    span * 0.55, -drop, depth,
  ]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  g.computeVertexNormals();
  return g;
}

function getWildflowerMeadowGeometry(): THREE.BufferGeometry {
  return GeometryCache.getOrCreate('flora:meadow-merged-v3', () => {
    const parts: THREE.BufferGeometry[] = [];
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const pos = new THREE.Vector3();
    const scl = new THREE.Vector3();

    const petalBase = new THREE.OctahedronGeometry(0.028, 0);
    petalBase.scale(0.85, 0.28, 1.45);
    petalBase.translate(0, 0, 0.036);

    const centerBase = new THREE.OctahedronGeometry(0.02, 0);
    centerBase.scale(1.0, 0.55, 1.0);

    const leafBase = new THREE.OctahedronGeometry(0.04, 0);
    leafBase.scale(0.75, 0.22, 1.5);
    leafBase.translate(0, 0, 0.04);

    const flowers = [
      { x: 0.0, z: 0.0, h: 0.34, dx: 0.04, dz: 0.03, color: 0xfffdf7 },
      { x: -0.15, z: 0.1, h: 0.27, dx: -0.05, dz: 0.04, color: PALETTE.FLOWER_CORAL },
      { x: 0.16, z: 0.07, h: 0.3, dx: 0.05, dz: 0.02, color: PALETTE.FLOWER_BUTTERCUP },
    ];

    for (let i = 0; i < flowers.length; i++) {
      const f = flowers[i];
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(f.x, 0, f.z),
        new THREE.Vector3(f.x + f.dx * 0.4, f.h * 0.55, f.z + f.dz * 0.4),
        new THREE.Vector3(f.x + f.dx, f.h, f.z + f.dz),
      ]);
      const stem = new THREE.TubeGeometry(curve, 3, 0.011, 3, false);
      parts.push(paintFloraPart(stem, 0x4c8a52));

      // Basal leaf
      pos.set(f.x, 0.015, f.z);
      e.set(-0.22, i * 2.1, 0);
      q.setFromEuler(e);
      scl.set(1, 1, 1);
      m.compose(pos, q, scl);
      parts.push(paintFloraPart(leafBase, 0x5b9e4d, m));

      // Flower head: 5 distinct oval petals + yellow center
      const hx = f.x + f.dx;
      const hy = f.h;
      const hz = f.z + f.dz;
      const tiltX = f.dz * 4.5;
      const tiltZ = -f.dx * 4.5;

      pos.set(hx, hy, hz);
      e.set(tiltX, 0, tiltZ);
      q.setFromEuler(e);
      m.compose(pos, q, scl);
      parts.push(paintFloraPart(centerBase, 0xf4d03f, m));

      for (let p = 0; p < 5; p++) {
        const yaw = (p / 5) * Math.PI * 2 + i * 0.4;
        e.set(tiltX, yaw, tiltZ);
        q.setFromEuler(e);
        m.compose(pos, q, scl);
        parts.push(paintFloraPart(petalBase, f.color, m));
      }
    }

    return mergeGeometries(parts, false);
  });
}

function getLavenderSprigsGeometry(): THREE.BufferGeometry {
  return GeometryCache.getOrCreate('flora:lavender-merged-v3', () => {
    const parts: THREE.BufferGeometry[] = [];
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const pos = new THREE.Vector3();
    const scl = new THREE.Vector3();

    const budBase = new THREE.OctahedronGeometry(0.028, 0);
    budBase.scale(0.95, 1.35, 0.95);

    const leafBase = new THREE.OctahedronGeometry(0.036, 0);
    leafBase.scale(0.65, 0.2, 1.5);
    leafBase.translate(0, 0, 0.04);

    const sprigs = [
      { x: 0.0, z: 0.0, h: 0.38, dx: 0.02, dz: 0.02 },
      { x: -0.11, z: 0.08, h: 0.32, dx: -0.04, dz: 0.03 },
      { x: 0.11, z: 0.06, h: 0.34, dx: 0.04, dz: 0.02 },
      { x: -0.03, z: -0.1, h: 0.3, dx: -0.02, dz: -0.03 },
    ];

    for (let i = 0; i < sprigs.length; i++) {
      const sp = sprigs[i];
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sp.x, 0, sp.z),
        new THREE.Vector3(sp.x + sp.dx * 0.45, sp.h * 0.55, sp.z + sp.dz * 0.45),
        new THREE.Vector3(sp.x + sp.dx, sp.h, sp.z + sp.dz),
      ]);
      const stem = new THREE.TubeGeometry(curve, 3, 0.01, 3, false);
      parts.push(paintFloraPart(stem, 0x4c8a52));

      // 4 stacked, rotated violet octahedron buds tapering toward the tip
      for (let b = 0; b < 4; b++) {
        const t = 0.62 + b * 0.13;
        const pt = curve.getPoint(Math.min(1, t));
        const budScale = 1.05 - b * 0.2;
        pos.copy(pt);
        e.set(sp.dz * 2.5, b * 0.78 + i, -sp.dx * 2.5);
        q.setFromEuler(e);
        scl.setScalar(budScale);
        m.compose(pos, q, scl);
        parts.push(paintFloraPart(budBase, b % 2 === 0 ? 0x8e7ce6 : 0x7a66d4, m));
      }

      if (i < 2) {
        pos.set(sp.x, 0.015, sp.z);
        e.set(-0.25, i * 2.6 + 0.5, 0);
        q.setFromEuler(e);
        scl.set(1, 1, 1);
        m.compose(pos, q, scl);
        parts.push(paintFloraPart(leafBase, 0x5b9e4d, m));
      }
    }

    return mergeGeometries(parts, false);
  });
}

function getForestFernGeometry(): THREE.BufferGeometry {
  return GeometryCache.getOrCreate('flora:fern-merged-v3', () => {
    const parts: THREE.BufferGeometry[] = [];
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const pos = new THREE.Vector3();
    const scl = new THREE.Vector3();

    const chevronGeo = createChevronPairGeo(0.085, 0.065, 0.014);
    const frondCount = 5;

    for (let i = 0; i < frondCount; i++) {
      const yaw = (i / frondCount) * Math.PI * 2 + (i % 2) * 0.22;
      const h = 0.58 + (i % 2) * 0.04;
      const reach = 0.26 + (i % 2) * 0.03;

      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, h * 0.62, reach * 0.35),
        new THREE.Vector3(0, h, reach),
      ]);

      const stem = new THREE.TubeGeometry(curve, 3, 0.01, 3, false);
      pos.set(0, 0, 0);
      e.set(0, yaw, 0);
      q.setFromEuler(e);
      scl.set(1, 1, 1);
      m.compose(pos, q, scl);
      parts.push(paintFloraPart(stem, 0x3b7344, m));

      // 6 angled chevron leaf pairs along the upper 70% of each upright arching stem
      for (let p = 0; p < 6; p++) {
        const t = 0.28 + (p / 5) * 0.68;
        const pt = curve.getPoint(t);
        const tangent = curve.getTangent(t);
        const pairScale = 1.05 - p * 0.13;

        // Rotate local Z along tangent, then apply frond yaw around Y
        const localPos = pt.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
        const pitch = -Math.atan2(tangent.y, tangent.z) + 0.15;
        e.set(pitch, yaw, 0, 'YXZ');
        q.setFromEuler(e);
        scl.set(pairScale, pairScale, pairScale);
        m.compose(localPos, q, scl);
        parts.push(paintFloraPart(chevronGeo, p % 2 === 0 ? 0x4c8a52 : 0x5b9e4d, m));
      }
    }

    return mergeGeometries(parts, false);
  });
}

export function createRootFlaredTrunkGeometry(
  topR: number,
  midR: number,
  rootR: number,
  height: number
): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(rootR, 0.0),
    new THREE.Vector2(midR * 1.15, height * 0.14),
    new THREE.Vector2(midR, height * 0.45),
    new THREE.Vector2(topR, height),
    new THREE.Vector2(0.0, height),
  ];
  return new THREE.LatheGeometry(pts, 10);
}

export function createPillowedCanopyGeometry(
  rx: number,
  ry: number,
  rz: number,
  baseHex: number,
  topHex: number
): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 8, 6);
  geo.scale(rx, ry, rz);
  return applyVerticalGradient(geo, -ry, ry, baseHex, topHex);
}

export function createBellSkirtPineGeometry(
  radius: number,
  height: number,
  baseHex: number,
  topHex: number
): THREE.BufferGeometry {
  const halfH = height * 0.5;
  const pts = [
    new THREE.Vector2(0.0, -halfH + 0.04),
    new THREE.Vector2(radius * 0.72, -halfH + 0.04),
    new THREE.Vector2(radius, -halfH),
    new THREE.Vector2(radius * 0.82, -halfH + height * 0.22),
    new THREE.Vector2(radius * 0.52, -halfH + height * 0.55),
    new THREE.Vector2(radius * 0.24, -halfH + height * 0.82),
    new THREE.Vector2(0.0, halfH),
  ];
  const geo = new THREE.LatheGeometry(pts, 10);
  return applyVerticalGradient(geo, -halfH, halfH, baseHex, topHex);
}

function distanceToWalkable(x: number, z: number, platforms: PlatformDef[]): number {
  let minDist = Infinity;
  for (const p of platforms) {
    const dx = Math.max(0, Math.abs(x - p.x) - p.width * 0.5);
    const dz = Math.max(0, Math.abs(z - p.z) - p.depth * 0.5);
    const d = Math.hypot(dx, dz);
    if (d < minDist) minDist = d;
  }
  return minDist;
}

export interface InstanceTransform {
  x: number;
  y: number;
  z: number;
  scale: number;
  ry: number;
}

/**
 * Batches any Asset Library prototype Group into InstancedMesh draw calls
 * while preserving the exact geometry, materials, and local part transforms.
 */
export function buildInstancedFromPrototype(
  prototype: THREE.Group,
  transforms: readonly InstanceTransform[],
  parent: THREE.Group,
  options?: { castShadow?: boolean; receiveShadow?: boolean }
): THREE.InstancedMesh[] {
  if (transforms.length === 0) return [];
  prototype.updateMatrixWorld(true);
  const invRoot = prototype.matrixWorld.clone().invert();

  const partMeshes: Array<{
    geometry: THREE.BufferGeometry;
    material: THREE.Material | THREE.Material[];
    localMatrix: THREE.Matrix4;
    castShadow: boolean;
    receiveShadow: boolean;
  }> = [];

  prototype.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      partMeshes.push({
        geometry: obj.geometry,
        material: obj.material,
        localMatrix: new THREE.Matrix4().multiplyMatrices(invRoot, obj.matrixWorld),
        castShadow: options?.castShadow ?? obj.castShadow,
        receiveShadow: options?.receiveShadow ?? obj.receiveShadow,
      });
    }
  });

  const dummy = new THREE.Object3D();
  const finalMatrix = new THREE.Matrix4();
  const created: THREE.InstancedMesh[] = [];

  for (const part of partMeshes) {
    const inst = new THREE.InstancedMesh(part.geometry, part.material, transforms.length);
    for (let i = 0; i < transforms.length; i++) {
      const t = transforms[i];
      dummy.position.set(t.x, t.y, t.z);
      dummy.rotation.set(0, t.ry, 0);
      dummy.scale.setScalar(t.scale);
      dummy.updateMatrix();
      finalMatrix.multiplyMatrices(dummy.matrix, part.localMatrix);
      inst.setMatrixAt(i, finalMatrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.castShadow = part.castShadow;
    inst.receiveShadow = part.receiveShadow;
    parent.add(inst);
    created.push(inst);
  }

  return created;
}

type LibraryTreeSlot =
  | 'oak_broad_teal'
  | 'oak_broad_amber'
  | 'oak_broad_coral'
  | 'oak_broad_sage'
  | 'oak_tall_amber'
  | 'oak_tall_teal'
  | 'oak_twin_coral'
  | 'oak_twin_sage'
  | 'pine_classic'
  | 'pine_spire'
  | 'pine_windswept';

interface TreeEntry extends InstanceTransform {
  variant: LibraryTreeSlot;
  castShadow: boolean;
}

/**
 * Decluttered Soft-Geometric Foliage:
 * - Wide calm grass planes (no spiky grass-blade carpets or pebble noise)
 * - Sparse tiny wildflower clusters (InstancedMesh)
 * - Occasional rounded bush blocks near stone edges and trees (InstancedMesh with wind sway)
 * - 3-Ring Progressive Forest-to-Canopy Border Fade (Inner multi-color -> Middle deep woods -> Outer Canopy Sea)
 * - Single batched InstancedMesh for all static grounded contact shadows
 */
export const FoliageScatter = {
  scatterGroundCover(
    def: LevelDefinition,
    parent: THREE.Group,
    windUniform: { value: number },
    _heroPosUniform: { value: THREE.Vector3 },
    shadowEntries: ContactShadowEntry[] = [],
    placement?: PlacementGridLike
  ): void {
    const platforms = def.platforms ?? [];
    const flowerPositions: Array<{ x: number; y: number; z: number; s: number; color: number }> = [];
    const bushPositions: Array<{
      x: number;
      y: number;
      z: number;
      sx: number;
      sy: number;
      sz: number;
      rot: number;
    }> = [];

    const flowerColors = [
      PALETTE.FLOWER_BUTTERCUP,
      PALETTE.FLOWER_CORAL,
      PALETTE.FLOWER_LAVENDER,
      0xfffdf7,
    ];

    // Register all ochre path tile corridors in PlacementGrid before scattering trees/bushes
    if (placement) {
      for (const p of platforms) {
        if (p.width >= 10 && p.depth >= 8) {
          const mainCount = Math.max(4, Math.floor((p.depth * 0.66) / 1.02));
          const startZ = p.depth * 0.38;
          placement.addRect(
            p.x - 1.05,
            p.x + 1.05,
            p.z + startZ - (mainCount - 1) * 1.02 - 0.55,
            p.z + startZ + 0.55,
            0.7
          );
          const eastCount = Math.max(2, Math.floor((p.width * 0.44) / 1.02));
          placement.addRect(
            p.x + 0.95,
            p.x + 0.5 + eastCount * 1.02 + 0.55,
            p.z - 0.9,
            p.z + 1.2,
            0.7
          );
        }
      }
    }

    // Sparse, intentional wildflower clusters & occasional rounded bush blocks near edges
    for (let pIdx = 0; pIdx < platforms.length; pIdx++) {
      const p = platforms[pIdx];
      const area = p.width * p.depth;
      const clusterCount = area >= 80 ? 8 : area >= 30 ? 4 : 2;

      for (let i = 0; i < clusterCount; i++) {
        const r1 = hash01((i + 1) * 17.3 + p.x * 31.7 + pIdx * 13.1);
        const r2 = hash01((i + 5) * 43.9 + p.z * 23.1 + pIdx * 29.3);
        const gx = p.x + (r1 - 0.5) * (p.width - 1.8);
        const gz = p.z + (r2 - 0.5) * (p.depth - 1.8);

        if (Math.hypot(gx - def.spawn.x, gz - def.spawn.z) < 2.1) continue;
        if (p.width >= 10 && Math.abs(gx - p.x) < 1.35) continue;
        if (placement && !placement.canPlaceCircle(gx, gz, 0.45)) continue;

        const baseColor = flowerColors[i % 3];
        const dots = 2 + (i % 2);
        for (let c = 0; c < dots; c++) {
          const offX = (hash01(i * 7.1 + c * 11.3) - 0.5) * 0.32;
          const offZ = (hash01(i * 9.7 + c * 17.9) - 0.5) * 0.32;
          flowerPositions.push({
            x: gx + offX,
            y: p.y + 0.035,
            z: gz + offZ,
            s: 0.85 + hash01(i + c * 5) * 0.35,
            color: c === 0 ? 0xfffdf7 : baseColor,
          });
        }
      }

      // Occasional rounded bush blocks neatly tucked near stone edges
      const bushCount = area >= 100 ? 5 : area >= 40 ? 3 : 1;
      for (let b = 0; b < bushCount; b++) {
        const rb1 = hash01(b * 23.1 + pIdx * 41.7 + p.x);
        const rb2 = hash01(b * 37.9 + pIdx * 13.3 + p.z);
        const edgeSide = b % 4;
        let bx = p.x + (rb1 - 0.5) * (p.width - 2.2);
        let bz = p.z + (rb2 - 0.5) * (p.depth - 2.2);
        if (edgeSide === 0) bx = p.x + p.width * 0.42;
        else if (edgeSide === 1) bx = p.x - p.width * 0.42;
        else if (edgeSide === 2) bz = p.z + p.depth * 0.42;
        else bz = p.z - p.depth * 0.42;

        if (Math.hypot(bx - def.spawn.x, bz - def.spawn.z) < 2.4) continue;
        const scale = 0.72 + rb1 * 0.4;
        if (placement && !placement.tryPlaceCircle(bx, bz, 0.45 * scale, 0.6)) continue;
        bushPositions.push({
          x: bx,
          y: p.y + 0.18 * scale,
          z: bz,
          sx: scale * 1.15,
          sy: scale * 0.82,
          sz: scale * 1.05,
          rot: Math.round(rb2 * 2) * 0.12,
        });
        shadowEntries.push({ x: bx, y: p.y, z: bz, radius: 0.52 * scale });
      }
    }

    // Small wildflower & bush accents near trees and arches
    for (let k = 0; k < def.props.length; k++) {
      const prop = def.props[k];
      if (prop.type !== 'tree' && prop.type !== 'arch') continue;

      if (prop.type === 'tree' && k % 2 === 0) {
        const bx = prop.x + 0.78;
        const bz = prop.z + 0.52;
        if (!placement || placement.tryPlaceCircle(bx, bz, 0.38, 0.45)) {
          bushPositions.push({
            x: bx,
            y: prop.y + 0.16,
            z: bz,
            sx: 0.72,
            sy: 0.62,
            sz: 0.72,
            rot: 0.15,
          });
          shadowEntries.push({ x: bx, y: prop.y, z: bz, radius: 0.38 });
        }
      }

      for (let j = 0; j < 3; j++) {
        const angle = (j / 3) * Math.PI * 2 + k * 0.9;
        const dist = 0.68 + hash01(k * 17 + j * 3.1) * 0.25;
        flowerPositions.push({
          x: prop.x + Math.cos(angle) * dist,
          y: prop.y + 0.035,
          z: prop.z + Math.sin(angle) * dist,
          s: 0.9,
          color: flowerColors[(j + k) % 3],
        });
      }
    }

    if (flowerPositions.length > 0) {
      // Instanced Geometric Flora Kit (castShadow = false, GPU wind sway) for 60 FPS draw-call budget
      const dummyFlora = new THREE.Object3D();
      const floraMat = MaterialLibrary.getFoliageMaterial('flora:wind-vinyl', windUniform, 0.045);

      const meadowGeo = getWildflowerMeadowGeometry();
      const lavenderGeo = getLavenderSprigsGeometry();
      const fernGeo = getForestFernGeometry();

      const meadowPts: typeof flowerPositions = [];
      const lavenderPts: typeof flowerPositions = [];
      const fernPts: typeof flowerPositions = [];

      for (let i = 0; i < flowerPositions.length; i += 2) {
        const mod = (i / 2) % 3;
        if (mod === 0) meadowPts.push(flowerPositions[i]);
        else if (mod === 1) lavenderPts.push(flowerPositions[i]);
        else fernPts.push(flowerPositions[i]);
      }

      const addFloraBatch = (geo: THREE.BufferGeometry, pts: typeof flowerPositions) => {
        if (pts.length === 0) return;
        const inst = new THREE.InstancedMesh(geo, floraMat, pts.length);
        inst.castShadow = false;
        inst.receiveShadow = true;
        for (let i = 0; i < pts.length; i++) {
          const f = pts[i];
          const yaw = hash01(i * 19.7 + f.x) * Math.PI * 2;
          const sc = 0.85 + (f.s - 0.85) * 0.5;
          dummyFlora.position.set(f.x, f.y - 0.035, f.z);
          dummyFlora.rotation.set(0, yaw, 0);
          dummyFlora.scale.setScalar(sc);
          dummyFlora.updateMatrix();
          inst.setMatrixAt(i, dummyFlora.matrix);
        }
        inst.instanceMatrix.needsUpdate = true;
        parent.add(inst);
      };

      addFloraBatch(meadowGeo, meadowPts);
      addFloraBatch(lavenderGeo, lavenderPts);
      addFloraBatch(fernGeo, fernPts);
    }

    // 3-Ring Progressive Forest-to-Canopy Border Fade
    this.scatterForestPerimeter(
      def,
      parent,
      windUniform,
      bushPositions,
      shadowEntries,
      placement
    );

    if (bushPositions.length > 0) {
      const bushGeo = GeometryCache.getOrCreate('foliage:bush-rounded', () =>
        applyVerticalGradient(
          new RoundedBoxGeometry(0.64, 0.46, 0.64, 2, 0.14),
          -0.23,
          0.23,
          BUSH_PALETTE.base,
          BUSH_PALETTE.top
        )
      );
      const bushMat = MaterialLibrary.getFoliageMaterial('foliage:bush', windUniform, 0.022);
      const bushInst = new THREE.InstancedMesh(bushGeo, bushMat, bushPositions.length);
      const dummy = new THREE.Object3D();
      for (let i = 0; i < bushPositions.length; i++) {
        const b = bushPositions[i];
        dummy.position.set(b.x, b.y, b.z);
        dummy.rotation.set(0, b.rot, 0);
        dummy.scale.set(b.sx, b.sy, b.sz);
        dummy.updateMatrix();
        bushInst.setMatrixAt(i, dummy.matrix);
      }
      bushInst.instanceMatrix.needsUpdate = true;
      bushInst.castShadow = false;
      bushInst.receiveShadow = true;
      parent.add(bushInst);
    }
  },

  /**
   * 3-Ring Progressive Forest-to-Canopy Border Fade:
   * - Inner Ring (1.35..5.0): Distinct multi-color trees with visible trunks, bushes & ridges
   * - Middle Ring (5.0..11.5): Tighter, taller overlapping forest-green trees (#2D6A4F, #1B4332)
   * - Outer Horizon Ring (11.5..26): Continuous undulating canopy sea mounds & cone crowns (#1B4332 -> #143628)
   */
  scatterForestPerimeter(
    def: LevelDefinition,
    parent: THREE.Group,
    windUniform: { value: number },
    bushPositions: Array<{
      x: number;
      y: number;
      z: number;
      sx: number;
      sy: number;
      sz: number;
      rot: number;
    }>,
    shadowEntries: ContactShadowEntry[],
    placement?: PlacementGridLike
  ): void {
    const platforms = def.platforms ?? [];
    if (platforms.length === 0) return;

    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const p of platforms) {
      minX = Math.min(minX, p.x - p.width * 0.5);
      maxX = Math.max(maxX, p.x + p.width * 0.5);
      minZ = Math.min(minZ, p.z - p.depth * 0.5);
      maxZ = Math.max(maxZ, p.z + p.depth * 0.5);
    }

    const treeEntries: TreeEntry[] = [];
    const ridgeEntries: Array<{
      x: number;
      y: number;
      z: number;
      sx: number;
      sy: number;
      sz: number;
      ry: number;
    }> = [];

    const innerVariants: LibraryTreeSlot[] = [
      'oak_broad_teal',
      'oak_tall_amber',
      'oak_twin_coral',
      'pine_classic',
      'oak_broad_sage',
      'pine_windswept',
    ];
    const middleVariants: LibraryTreeSlot[] = [
      'pine_classic',
      'pine_spire',
      'pine_windswept',
      'oak_broad_teal',
      'oak_tall_teal',
      'pine_spire',
    ];
    const outerVariants: LibraryTreeSlot[] = [
      'pine_spire',
      'pine_classic',
      'oak_broad_teal',
      'pine_windswept',
      'oak_twin_sage',
    ];

    const outerMinX = minX - 26;
    const outerMaxX = maxX + 26;
    const outerMinZ = minZ - 26;
    const outerMaxZ = maxZ + 20;
    const step = 3.1;

    let idx = 0;
    for (let gx = outerMinX; gx <= outerMaxX; gx += step) {
      for (let gz = outerMinZ; gz <= outerMaxZ; gz += step) {
        idx++;
        const jx = (hash01(idx * 13.7 + gx) - 0.5) * 1.45;
        const jz = (hash01(idx * 29.3 + gz) - 0.5) * 1.45;
        const tx = gx + jx;
        const tz = gz + jz;

        const dist = distanceToWalkable(tx, tz, platforms);
        if (dist < 1.85) continue;

        // Keep foreground camera sightline near spawn and exit corridor open
        if (tz > maxZ + 1.2 && Math.abs(tx - def.spawn.x) < 5.5) continue;
        if (tz < minZ - 0.5 && Math.abs(tx) < 3.0) continue;

        if (dist < 5.0) {
          // Inner Ring: Distinct spaced Asset Library trees + small bushes + ridges
          const roll = hash01(idx * 11.3 + gx * 0.7);
          if (roll > 0.52) {
            const scale = 0.92 + hash01(idx * 7.1) * 0.3;
            if (placement && !placement.tryPlaceCircle(tx, tz, 0.85 * scale, 0.6)) continue;
            treeEntries.push({
              x: tx,
              y: -0.35,
              z: tz,
              scale,
              ry: hash01(idx * 19.3) * Math.PI * 2,
              variant: innerVariants[idx % innerVariants.length],
              castShadow: true,
            });
            shadowEntries.push({ x: tx, y: -0.35, z: tz, radius: 0.72 * scale });

            if (idx % 2 === 0) {
              const bx = tx + (hash01(idx * 3.7) - 0.5) * 1.1;
              const bz = tz + (hash01(idx * 5.9) - 0.5) * 1.1;
              const bScale = 0.75 + hash01(idx * 8.3) * 0.3;
              if (!placement || placement.tryPlaceCircle(bx, bz, 0.42 * bScale, 0.45)) {
                bushPositions.push({
                  x: bx,
                  y: -0.35 + 0.16 * bScale,
                  z: bz,
                  sx: bScale * 1.1,
                  sy: bScale * 0.85,
                  sz: bScale * 1.05,
                  rot: hash01(idx * 2.1) * 1.2,
                });
                shadowEntries.push({ x: bx, y: -0.35, z: bz, radius: 0.45 * bScale });
              }
            }
          } else if (roll < 0.24) {
            const sx = 1.35 + hash01(idx * 3.1) * 0.65;
            const sy = 0.65 + hash01(idx * 5.7) * 0.45;
            const sz = 1.2 + hash01(idx * 8.9) * 0.55;
            if (placement && !placement.tryPlaceCircle(tx, tz, 0.9 * sx, 0.6)) continue;
            ridgeEntries.push({
              x: tx,
              y: -0.15,
              z: tz,
              sx,
              sy,
              sz,
              ry: (idx % 4) * 0.25,
            });
            shadowEntries.push({ x: tx, y: -0.35, z: tz, radius: 0.95 * sx });
          }
        } else if (dist < 11.5) {
          // Middle Ring: Tighter, taller Asset Library trees
          if (hash01(idx * 5.3 + gz * 0.5) > 0.16) {
            const scale = 1.15 + hash01(idx * 7.9) * 0.38;
            treeEntries.push({
              x: tx,
              y: -0.45,
              z: tz,
              scale,
              ry: hash01(idx * 17.7) * Math.PI * 2,
              variant: middleVariants[idx % middleVariants.length],
              castShadow: false,
            });
          }
        } else {
          // Outer Horizon Ring: Instanced Asset Library trees forming the forest horizon
          if (idx % 2 === 0 || hash01(idx * 9.3) > 0.35) {
            const wave = Math.sin(tx * 0.17) * 0.25 + Math.cos(tz * 0.19) * 0.25;
            treeEntries.push({
              x: tx,
              y: -0.45 + wave,
              z: tz,
              scale: 1.4 + hash01(idx * 12.7) * 0.55,
              ry: hash01(idx * 19.1) * Math.PI * 2,
              variant: outerVariants[idx % outerVariants.length],
              castShadow: false,
            });
          }
        }
      }
    }

    const dummy = new THREE.Object3D();

    if (ridgeEntries.length > 0) {
      const ridgeGeo = GeometryCache.getOrCreate(
        'forest:ridge-block',
        () => new RoundedBoxGeometry(1.6, 0.8, 1.4, 2, 0.14)
      );
      const ridgeMat = MaterialLibrary.getLimestoneCliffMaterial(-0.6, 0.8);
      const ridgeInst = new THREE.InstancedMesh(ridgeGeo, ridgeMat, ridgeEntries.length);
      for (let i = 0; i < ridgeEntries.length; i++) {
        const r = ridgeEntries[i];
        dummy.position.set(r.x, r.y, r.z);
        dummy.rotation.set(0, r.ry, 0);
        dummy.scale.set(r.sx, r.sy, r.sz);
        dummy.updateMatrix();
        ridgeInst.setMatrixAt(i, dummy.matrix);
      }
      ridgeInst.instanceMatrix.needsUpdate = true;
      ridgeInst.castShadow = false;
      ridgeInst.receiveShadow = true;
      parent.add(ridgeInst);
    }

    if (treeEntries.length === 0) return;

    const buildVariant = (variant: LibraryTreeSlot): THREE.Group => {
      switch (variant) {
        case 'oak_broad_teal':
          return this.createOakBroad(windUniform, 'teal');
        case 'oak_broad_amber':
          return this.createOakBroad(windUniform, 'amber');
        case 'oak_broad_coral':
          return this.createOakBroad(windUniform, 'coral');
        case 'oak_broad_sage':
          return this.createOakBroad(windUniform, 'sage');
        case 'oak_tall_amber':
          return this.createOakTall(windUniform, 'amber');
        case 'oak_tall_teal':
          return this.createOakTall(windUniform, 'teal');
        case 'oak_twin_coral':
          return this.createOakTwin(windUniform, 'coral');
        case 'oak_twin_sage':
          return this.createOakTwin(windUniform, 'sage');
        case 'pine_classic':
          return this.createPineClassic(windUniform);
        case 'pine_spire':
          return this.createPineSpire(windUniform);
        case 'pine_windswept':
          return this.createPineWindswept(windUniform);
      }
    };

    const grouped = new Map<string, { variant: LibraryTreeSlot; castShadow: boolean; items: TreeEntry[] }>();
    for (const entry of treeEntries) {
      const key = `${entry.variant}:${entry.castShadow ? 's' : 'n'}`;
      let bucket = grouped.get(key);
      if (!bucket) {
        bucket = { variant: entry.variant, castShadow: entry.castShadow, items: [] };
        grouped.set(key, bucket);
      }
      bucket.items.push(entry);
    }

    for (const bucket of grouped.values()) {
      const prototype = buildVariant(bucket.variant);
      buildInstancedFromPrototype(prototype, bucket.items, parent, {
        castShadow: bucket.castShadow,
        receiveShadow: true,
      });
    }
  },

  /**
   * Builds a single batched InstancedMesh for all static grounded contact shadows.
   */
  buildContactShadowBatch(entries: ContactShadowEntry[]): THREE.InstancedMesh | null {
    if (entries.length === 0) return null;
    const geo = GeometryCache.getOrCreate('shadow:radial-disc', () => {
      const g = new THREE.PlaneGeometry(2, 2);
      g.rotateX(-Math.PI / 2);
      return g;
    });
    const mat = MaterialLibrary.getContactShadowMaterial(0.32);
    const inst = new THREE.InstancedMesh(geo, mat, entries.length);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      dummy.position.set(e.x, e.y + 0.015, e.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(e.radius);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.renderOrder = 1;
    inst.castShadow = false;
    inst.receiveShadow = false;
    return inst;
  },

  /**
   * Cycles through all 6 v1.0 Temperate Forest tree silhouettes (3 Oak + 3 Pine).
   */
  createTree(windUniform: { value: number }, variantSeed = 0): THREE.Group {
    const idx = Math.abs(Math.round(variantSeed));
    const oakColors: OakColorKind[] = ['teal', 'amber', 'coral', 'sage'];
    const color = oakColors[idx % oakColors.length];
    switch (idx % 6) {
      case 0:
        return this.createOakBroad(windUniform, color);
      case 1:
        return this.createOakTall(windUniform, color);
      case 2:
        return this.createOakTwin(windUniform, color);
      case 3:
        return this.createPineClassic(windUniform);
      case 4:
        return this.createPineSpire(windUniform);
      default:
        return this.createPineWindswept(windUniform);
    }
  },

  /**
   * Sculpted Bush Cluster (foliage_bush_cluster, <= 360 tris):
   * 3 smooth rounded-pillow foliage mounds with 2 tiny warm berry/blossom accents.
   */
  createRoundedBushCluster(windUniform: { value: number }): THREE.Group {
    const group = new THREE.Group();
    const bushGeo = GeometryCache.getOrCreate('foliage:bush-pillow', () =>
      createPillowedCanopyGeometry(0.32, 0.24, 0.32, 0x367532, 0x6bbf4e)
    );
    const bushMat = MaterialLibrary.getFoliageMaterial('foliage:bush', windUniform, 0.05);
    const specs = [
      { x: 0, y: 0.21, z: 0, sx: 1.15, sy: 0.95, sz: 1.05, ry: 0.08 },
      { x: -0.32, y: 0.16, z: 0.15, sx: 0.82, sy: 0.72, sz: 0.78, ry: -0.18 },
      { x: 0.3, y: 0.15, z: -0.13, sx: 0.74, sy: 0.66, sz: 0.74, ry: 0.24 },
    ];
    for (const s of specs) {
      const m = new THREE.Mesh(bushGeo, bushMat);
      m.position.set(s.x, s.y, s.z);
      m.scale.set(s.sx, s.sy, s.sz);
      m.rotation.y = s.ry;
      m.castShadow = true;
      m.receiveShadow = true;
      group.add(m);
    }

    const berryGeo = GeometryCache.getOrCreate(
      'foliage:bush-berry',
      () => new THREE.SphereGeometry(0.045, 6, 5)
    );
    const berryMat = MaterialLibrary.getVinylMaterial('bush-berry', PALETTE.FLOWER_CORAL, 0.45);
    const berryPositions: Array<[number, number, number]> = [
      [-0.14, 0.34, 0.24],
      [0.2, 0.27, 0.16],
    ];
    for (const [bx, by, bz] of berryPositions) {
      const berry = new THREE.Mesh(berryGeo, berryMat);
      berry.position.set(bx, by, bz);
      group.add(berry);
    }
    return group;
  },

  /**
   * Cuboid Oak — Broad Crown (tree_oak_broad, <= 780 tris):
   * Tapered LatheGeometry root-flared trunk splitting into curved TubeGeometry boughs,
   * topped with 4 smooth pillowed resin-vinyl canopy lobes.
   */
  createOakBroad(windUniform: { value: number }, colorKind: OakColorKind = 'teal'): THREE.Group {
    const tree = new THREE.Group();
    const pal = TREE_CANOPY_PALETTES[colorKind];
    const trunkMat = MaterialLibrary.getDarkWoodMaterial();
    const canopyMat = MaterialLibrary.getFoliageMaterial('foliage:tree-canopy', windUniform, 0.09);

    const mainTrunkGeo = GeometryCache.getOrCreate('tree:oak-broad-trunk-v2', () =>
      createRootFlaredTrunkGeometry(0.11, 0.13, 0.22, 1.15)
    );
    const boughLGeo = GeometryCache.getOrCreate('tree:oak-broad-bough-l', () => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.98, 0),
        new THREE.Vector3(-0.22, 1.24, 0.06),
        new THREE.Vector3(-0.46, 1.44, 0.14),
      ]);
      return new THREE.TubeGeometry(curve, 6, 0.065, 6, false);
    });
    const boughRGeo = GeometryCache.getOrCreate('tree:oak-broad-bough-r', () => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.98, 0),
        new THREE.Vector3(0.22, 1.26, -0.05),
        new THREE.Vector3(0.45, 1.46, -0.12),
      ]);
      return new THREE.TubeGeometry(curve, 6, 0.06, 6, false);
    });

    const mainTrunk = new THREE.Mesh(mainTrunkGeo, trunkMat);
    mainTrunk.castShadow = mainTrunk.receiveShadow = true;
    const boughL = new THREE.Mesh(boughLGeo, trunkMat);
    boughL.castShadow = true;
    const boughR = new THREE.Mesh(boughRGeo, trunkMat);
    boughR.castShadow = true;
    tree.add(mainTrunk, boughL, boughR);

    const blocks = [
      { key: `oak:broad-cuboid:${colorKind}:c`, w: 1.44, h: 0.72, d: 1.38, r: 0.14, x: 0, y: 1.84, z: 0, ry: 0.05 },
      { key: `oak:broad-cuboid:${colorKind}:s1`, w: 0.88, h: 0.54, d: 0.86, r: 0.12, x: -0.54, y: 1.5, z: 0.16, ry: 0.2 },
      { key: `oak:broad-cuboid:${colorKind}:s2`, w: 0.84, h: 0.52, d: 0.82, r: 0.12, x: 0.52, y: 1.54, z: -0.14, ry: -0.15 },
      { key: `oak:broad-cuboid:${colorKind}:s3`, w: 0.76, h: 0.48, d: 0.76, r: 0.11, x: 0.05, y: 1.48, z: 0.52, ry: 0.1 },
    ];
    for (const b of blocks) {
      const geo = GeometryCache.getOrCreate(b.key, () =>
        applyVerticalGradient(
          new RoundedBoxGeometry(b.w, b.h, b.d, 2, b.r),
          -b.h * 0.5,
          b.h * 0.5,
          pal.base,
          pal.top
        )
      );
      const mesh = new THREE.Mesh(geo, canopyMat);
      mesh.position.set(b.x, b.y, b.z);
      mesh.rotation.y = b.ry;
      mesh.castShadow = mesh.receiveShadow = true;
      tree.add(mesh);
    }
    return tree;
  },

  /**
   * Cuboid Oak — Tall Asymmetric (tree_oak_tall):
   * Slender curved trunk with 4 staggered asymmetric RoundedBoxGeometry canopy blocks.
   */
  createOakTall(windUniform: { value: number }, colorKind: OakColorKind = 'amber'): THREE.Group {
    const tree = new THREE.Group();
    const pal = TREE_CANOPY_PALETTES[colorKind];
    const trunkMat = MaterialLibrary.getDarkWoodMaterial();
    const canopyMat = MaterialLibrary.getFoliageMaterial('foliage:tree-canopy', windUniform, 0.11);

    const trunkGeo = GeometryCache.getOrCreate('tree:oak-tall-trunk-v2', () =>
      createRootFlaredTrunkGeometry(0.08, 0.11, 0.19, 1.8)
    );
    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.rotation.z = -0.05;
    trunk.castShadow = trunk.receiveShadow = true;
    tree.add(trunk);

    const blocks = [
      { key: `oak:tall-cuboid:${colorKind}:1`, w: 0.96, h: 0.56, d: 0.92, r: 0.12, x: -0.12, y: 1.56, z: 0.08, ry: 0.1 },
      { key: `oak:tall-cuboid:${colorKind}:2`, w: 1.06, h: 0.62, d: 1.02, r: 0.13, x: 0.16, y: 2.02, z: -0.06, ry: -0.08 },
      { key: `oak:tall-cuboid:${colorKind}:3`, w: 0.84, h: 0.52, d: 0.82, r: 0.11, x: 0.02, y: 2.48, z: 0.12, ry: 0.16 },
      { key: `oak:tall-cuboid:${colorKind}:4`, w: 0.6, h: 0.42, d: 0.6, r: 0.09, x: 0.14, y: 2.86, z: 0.02, ry: -0.12 },
    ];
    for (const b of blocks) {
      const geo = GeometryCache.getOrCreate(b.key, () =>
        applyVerticalGradient(
          new RoundedBoxGeometry(b.w, b.h, b.d, 2, b.r),
          -b.h * 0.5,
          b.h * 0.5,
          pal.base,
          pal.top
        )
      );
      const mesh = new THREE.Mesh(geo, canopyMat);
      mesh.position.set(b.x, b.y, b.z);
      mesh.rotation.y = b.ry;
      mesh.castShadow = mesh.receiveShadow = true;
      tree.add(mesh);
    }
    return tree;
  },

  /**
   * Cuboid Oak — Twin Bough (tree_oak_twin):
   * Graceful Y-forked trunk carrying two offset sculptural RoundedBoxGeometry canopy crowns.
   */
  createOakTwin(windUniform: { value: number }, colorKind: OakColorKind = 'coral'): THREE.Group {
    const tree = new THREE.Group();
    const pal = TREE_CANOPY_PALETTES[colorKind];
    const trunkMat = MaterialLibrary.getDarkWoodMaterial();
    const canopyMat = MaterialLibrary.getFoliageMaterial('foliage:tree-canopy', windUniform, 0.1);

    const baseGeo = GeometryCache.getOrCreate('tree:oak-twin-base-v2', () =>
      createRootFlaredTrunkGeometry(0.11, 0.13, 0.21, 0.75)
    );
    const boughLGeo = GeometryCache.getOrCreate('tree:oak-twin-bough-l', () => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.65, 0),
        new THREE.Vector3(-0.24, 1.12, 0.05),
        new THREE.Vector3(-0.46, 1.56, 0.08),
      ]);
      return new THREE.TubeGeometry(curve, 6, 0.068, 6, false);
    });
    const boughRGeo = GeometryCache.getOrCreate('tree:oak-twin-bough-r', () => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.65, 0),
        new THREE.Vector3(0.22, 1.16, -0.05),
        new THREE.Vector3(0.44, 1.66, -0.08),
      ]);
      return new THREE.TubeGeometry(curve, 6, 0.068, 6, false);
    });

    const base = new THREE.Mesh(baseGeo, trunkMat);
    base.castShadow = base.receiveShadow = true;
    const boughL = new THREE.Mesh(boughLGeo, trunkMat);
    boughL.castShadow = true;
    const boughR = new THREE.Mesh(boughRGeo, trunkMat);
    boughR.castShadow = true;
    tree.add(base, boughL, boughR);

    const blocks = [
      { key: `oak:twin-cuboid:${colorKind}:l1`, w: 0.94, h: 0.56, d: 0.9, r: 0.12, x: -0.48, y: 1.62, z: 0.08, ry: 0.12 },
      { key: `oak:twin-cuboid:${colorKind}:l2`, w: 0.66, h: 0.44, d: 0.64, r: 0.1, x: -0.54, y: 2.0, z: 0.04, ry: -0.1 },
      { key: `oak:twin-cuboid:${colorKind}:r1`, w: 1.04, h: 0.6, d: 0.98, r: 0.13, x: 0.44, y: 1.72, z: -0.1, ry: -0.14 },
      { key: `oak:twin-cuboid:${colorKind}:r2`, w: 0.72, h: 0.48, d: 0.7, r: 0.1, x: 0.48, y: 2.14, z: -0.08, ry: 0.08 },
    ];
    for (const b of blocks) {
      const geo = GeometryCache.getOrCreate(b.key, () =>
        applyVerticalGradient(
          new RoundedBoxGeometry(b.w, b.h, b.d, 2, b.r),
          -b.h * 0.5,
          b.h * 0.5,
          pal.base,
          pal.top
        )
      );
      const mesh = new THREE.Mesh(geo, canopyMat);
      mesh.position.set(b.x, b.y, b.z);
      mesh.rotation.y = b.ry;
      mesh.castShadow = mesh.receiveShadow = true;
      tree.add(mesh);
    }
    return tree;
  },

  /**
   * Cone Pine — Classic 3-Tier (tree_pine_classic, <= 420 tris):
   * Tapered LatheGeometry trunk with 3 softly scalloped bell-skirt pine tiers.
   */
  createPineClassic(windUniform: { value: number }): THREE.Group {
    const tree = new THREE.Group();
    const pal = TREE_CANOPY_PALETTES.pine;
    const trunkGeo = GeometryCache.getOrCreate('tree:trunk-lathe', () =>
      createRootFlaredTrunkGeometry(0.11, 0.14, 0.22, 1.35)
    );
    const trunk = new THREE.Mesh(trunkGeo, MaterialLibrary.getWoodMaterial());
    trunk.castShadow = trunk.receiveShadow = true;
    tree.add(trunk);

    const canopyMat = MaterialLibrary.getFoliageMaterial('foliage:tree-canopy', windUniform, 0.08);
    const specs = [
      { key: 'tree:pine-classic:bell1', r: 0.92, h: 1.05, y: 1.5 },
      { key: 'tree:pine-classic:bell2', r: 0.72, h: 0.9, y: 2.1 },
      { key: 'tree:pine-classic:bell3', r: 0.48, h: 0.75, y: 2.62 },
    ];
    for (const spec of specs) {
      const geo = GeometryCache.getOrCreate(spec.key, () =>
        createBellSkirtPineGeometry(spec.r, spec.h, pal.base, pal.top)
      );
      const cone = new THREE.Mesh(geo, canopyMat);
      cone.position.y = spec.y;
      cone.castShadow = cone.receiveShadow = true;
      tree.add(cone);
    }
    return tree;
  },

  /**
   * Cone Pine — Slender Spire (tree_pine_spire, <= 520 tris):
   * Tall 4-tier sculpted bell-skirt spruce (height: 3.6, #1E4E3D).
   */
  createPineSpire(windUniform: { value: number }): THREE.Group {
    const tree = new THREE.Group();
    const pal = TREE_CANOPY_PALETTES.forestDeep;
    const trunkGeo = GeometryCache.getOrCreate('tree:pine-spire-trunk-v2', () =>
      createRootFlaredTrunkGeometry(0.09, 0.12, 0.2, 1.45)
    );
    const trunk = new THREE.Mesh(trunkGeo, MaterialLibrary.getDarkWoodMaterial());
    trunk.castShadow = trunk.receiveShadow = true;
    tree.add(trunk);

    const canopyMat = MaterialLibrary.getFoliageMaterial('foliage:tree-canopy', windUniform, 0.1);
    const specs = [
      { key: 'tree:pine-spire:bell1', r: 0.75, h: 1.0, y: 1.45 },
      { key: 'tree:pine-spire:bell2', r: 0.6, h: 0.92, y: 2.04 },
      { key: 'tree:pine-spire:bell3', r: 0.46, h: 0.84, y: 2.6 },
      { key: 'tree:pine-spire:bell4', r: 0.3, h: 0.72, y: 3.16 },
    ];
    for (const spec of specs) {
      const geo = GeometryCache.getOrCreate(spec.key, () =>
        createBellSkirtPineGeometry(spec.r, spec.h, pal.base, pal.top)
      );
      const cone = new THREE.Mesh(geo, canopyMat);
      cone.position.y = spec.y;
      cone.castShadow = cone.receiveShadow = true;
      tree.add(cone);
    }
    return tree;
  },

  /**
   * Cone Pine — Weathered / Windswept (tree_pine_windswept, <= 450 tris):
   * Gently leaning TubeGeometry trunk with 3 subtly tilted bell-skirt pine tiers.
   */
  createPineWindswept(windUniform: { value: number }): THREE.Group {
    const tree = new THREE.Group();
    const pal = TREE_CANOPY_PALETTES.forestPine;
    const trunkGeo = GeometryCache.getOrCreate('tree:pine-wind-tube', () => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0.04, 0.85, 0),
        new THREE.Vector3(0.16, 1.75, 0),
      ]);
      return new THREE.TubeGeometry(curve, 8, 0.11, 8, false);
    });
    const trunk = new THREE.Mesh(trunkGeo, MaterialLibrary.getWoodMaterial());
    trunk.castShadow = trunk.receiveShadow = true;
    tree.add(trunk);

    const canopyMat = MaterialLibrary.getFoliageMaterial('foliage:tree-canopy', windUniform, 0.09);
    const specs = [
      { key: 'tree:pine-wind:bell1', r: 0.82, h: 0.88, x: 0.08, y: 1.72, z: 0.02, rz: -0.06 },
      { key: 'tree:pine-wind:bell2', r: 0.62, h: 0.78, x: 0.14, y: 2.24, z: -0.03, rz: -0.08 },
      { key: 'tree:pine-wind:bell3', r: 0.42, h: 0.68, x: 0.2, y: 2.7, z: 0.02, rz: -0.1 },
    ];
    for (const spec of specs) {
      const geo = GeometryCache.getOrCreate(spec.key, () =>
        createBellSkirtPineGeometry(spec.r, spec.h, pal.base, pal.top)
      );
      const cone = new THREE.Mesh(geo, canopyMat);
      cone.position.set(spec.x, spec.y, spec.z);
      cone.rotation.z = spec.rz;
      cone.castShadow = cone.receiveShadow = true;
      tree.add(cone);
    }
    return tree;
  },

  /**
   * Meadow 5-Petal Blossoms (flora_wildflower_meadow, <= 240 tris):
   * 3 curved green stems topped with 5 distinct oval petals around yellow centers + basal leaves.
   */
  createWildflowerMeadow(windUniform: { value: number }): THREE.Group {
    const group = new THREE.Group();
    const mat = MaterialLibrary.getFoliageMaterial('flora:wind-vinyl', windUniform, 0.045);
    const mesh = new THREE.Mesh(getWildflowerMeadowGeometry(), mat);
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    group.add(mesh);
    return group;
  },

  /**
   * Wild Lavender Sprigs (flora_lavender_sprigs, <= 240 tris):
   * 4 slender stems topped with stacked, rotated violet octahedron/diamond buds (#8E7CE6).
   */
  createLavenderSprigs(windUniform: { value: number }): THREE.Group {
    const group = new THREE.Group();
    const mat = MaterialLibrary.getFoliageMaterial('flora:wind-vinyl', windUniform, 0.045);
    const mesh = new THREE.Mesh(getLavenderSprigsGeometry(), mat);
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    group.add(mesh);
    return group;
  },

  /**
   * Arching Forest Fern (flora_forest_fern, <= 240 tris):
   * 5 upright arching stems (height ~0.6) lined with angled low-poly chevron leaf pairs.
   */
  createForestFern(windUniform: { value: number }): THREE.Group {
    const group = new THREE.Group();
    const mat = MaterialLibrary.getFoliageMaterial('flora:wind-vinyl', windUniform, 0.045);
    const mesh = new THREE.Mesh(getForestFernGeometry(), mat);
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    group.add(mesh);
    return group;
  },

  /**
   * Backwards-compatible alias for Meadow 5-Petal Blossoms.
   */
  createWildflowerCluster(windUniform: { value: number } = { value: 0 }): THREE.Group {
    return this.createWildflowerMeadow(windUniform);
  },
};
