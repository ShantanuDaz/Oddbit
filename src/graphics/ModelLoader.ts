import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { SolidCollider } from '../core/Physics';

const loader = new GLTFLoader();
const prototypeCache = new Map<string, Promise<THREE.Group>>();
const tmpBox = new THREE.Box3();
const tmpSize = new THREE.Vector3();
const tmpCenter = new THREE.Vector3();
const tmpNormal = new THREE.Vector3();
const tmpUp = new THREE.Vector3(0, 1, 0);
const tmpAlignQuat = new THREE.Quaternion();
const tmpYawQuat = new THREE.Quaternion();
const tmpSavedQuat = new THREE.Quaternion();

function markSharedMaterial(mat: THREE.Material): void {
  mat.userData.sharedResource = true;
  const record = mat as unknown as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    const val = record[key];
    if (val && typeof val === 'object' && (val as THREE.Texture).isTexture) {
      (val as THREE.Texture).userData.sharedResource = true;
    }
  }
}

function preparePrototype(root: THREE.Group): THREE.Group {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    if (mesh.geometry) {
      mesh.geometry.userData.sharedResource = true;
    }
    const mat = mesh.material;
    if (Array.isArray(mat)) {
      for (let i = 0; i < mat.length; i++) {
        markSharedMaterial(mat[i]);
      }
    } else if (mat) {
      markSharedMaterial(mat);
    }
  });
  return root;
}

/**
 * Loads and caches a static `.glb` prototype per URL.
 *
 * - Deduplicates concurrent requests via an in-flight Promise cache.
 * - Marks cached prototype geometries, materials, and textures with
 *   `userData.sharedResource = true` so `AssetDisposal.disposeGroup()` never
 *   disposes shared GPU resources when changing planets.
 * - Returns a fresh `.clone(true)` with `castShadow` and `receiveShadow` enabled.
 */
export async function loadGlbModel(url: string): Promise<THREE.Group> {
  let cachedPromise = prototypeCache.get(url);
  if (!cachedPromise) {
    cachedPromise = loader
      .loadAsync(url)
      .then((gltf) => preparePrototype(gltf.scene))
      .catch((err) => {
        prototypeCache.delete(url);
        throw err;
      });
    prototypeCache.set(url, cachedPromise);
  }
  const prototype = await cachedPromise;
  return prototype.clone(true);
}

/**
 * Shifts `obj.position.y` so the lowest point of its world-space bounding box
 * rests cleanly at `targetY - sinkOffset`.
 */
export function groundObjectToY(
  obj: THREE.Object3D,
  targetY: number,
  sinkOffset = 0
): void {
  obj.updateMatrixWorld(true);
  tmpBox.setFromObject(obj);
  if (tmpBox.isEmpty()) return;
  obj.position.y += targetY - sinkOffset - tmpBox.min.y;
  obj.updateMatrixWorld(true);
}

/**
 * Pushes every visible `THREE.Mesh` inside `root` into `out` for
 * `CameraRig` occlusion and `CombatController` Space Gun raycasts.
 */
export function collectMeshTargets(root: THREE.Object3D, out: THREE.Object3D[]): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh && mesh.visible) {
      out.push(mesh);
    }
  });
}

/**
 * Aligns a flat strip, pad, or prop flush with a continuous heightmap surface.
 * Samples `getHeight` at `(x ± 0.6, z)` and `(x, z ± 0.6)` to derive the terrain normal
 * and combines it with horizontal heading `yaw`.
 */
export function alignObjectToTerrain(
  obj: THREE.Object3D,
  x: number,
  z: number,
  yaw: number,
  getHeight: (x: number, z: number) => number,
  sinkOffset = 0.03
): void {
  const sample = 0.6;
  const hL = getHeight(x - sample, z);
  const hR = getHeight(x + sample, z);
  const hD = getHeight(x, z - sample);
  const hU = getHeight(x, z + sample);
  const hC = getHeight(x, z);

  tmpNormal.set(hL - hR, sample * 2, hD - hU).normalize();
  tmpAlignQuat.setFromUnitVectors(tmpUp, tmpNormal);
  tmpYawQuat.setFromAxisAngle(tmpUp, yaw);

  obj.position.set(x, hC - sinkOffset, z);
  obj.quaternion.copy(tmpAlignQuat).multiply(tmpYawQuat);
  obj.updateMatrixWorld(true);
}

/**
 * Computes a tight unrotated bounding box for `obj` (temporarily clearing yaw)
 * and registers a matching rotated `box` `SolidCollider` with generous bottom depth
 * (`minY - 2.0`) so players can never clip beneath a structure on uneven terrain.
 */
export function addBoxColliderFromObject(
  obj: THREE.Object3D,
  rotY: number,
  out: SolidCollider[],
  padding = 0.08
): SolidCollider {
  tmpSavedQuat.copy(obj.quaternion);
  obj.quaternion.identity();
  obj.updateMatrixWorld(true);

  tmpBox.setFromObject(obj);
  tmpBox.getSize(tmpSize);
  tmpBox.getCenter(tmpCenter);

  obj.quaternion.copy(tmpSavedQuat);
  obj.updateMatrixWorld(true);

  const localDx = tmpCenter.x - obj.position.x;
  const localDz = tmpCenter.z - obj.position.z;
  const cos = Math.cos(rotY);
  const sin = Math.sin(rotY);
  const worldX = obj.position.x + localDx * cos - localDz * sin;
  const worldZ = obj.position.z + localDx * sin + localDz * cos;

  const collider: SolidCollider = {
    kind: 'box',
    x: worldX,
    z: worldZ,
    halfW: Math.max(0.15, tmpSize.x * 0.5 + padding),
    halfD: Math.max(0.15, tmpSize.z * 0.5 + padding),
    rotY,
    minY: tmpBox.min.y - 2.0,
    maxY: tmpBox.max.y + 0.5,
  };
  out.push(collider);
  return collider;
}
