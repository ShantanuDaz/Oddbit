import * as THREE from 'three';

function disposeMaterial(mat: THREE.Material): void {
  if (mat.userData?.sharedResource) return;

  // Dispose any textures attached to standard/basic/shader materials
  const record = mat as unknown as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    const val = record[key];
    if (val && typeof val === 'object' && (val as THREE.Texture).isTexture) {
      const tex = val as THREE.Texture;
      if (!tex.userData?.sharedResource) {
        tex.dispose();
      }
    }
  }
  mat.dispose();
}

/**
 * Recursively removes and disposes all geometries, materials, and textures
 * under a Three.js Group while preserving shared cached resources.
 */
export const AssetDisposal = {
  disposeGroup(group: THREE.Group): void {
    while (group.children.length > 0) {
      const child = group.children[0];
      group.remove(child);
      child.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry && !mesh.geometry.userData?.sharedResource) {
          mesh.geometry.dispose();
        }
        const mat = mesh.material;
        if (Array.isArray(mat)) {
          for (let i = 0; i < mat.length; i++) {
            disposeMaterial(mat[i]);
          }
        } else if (mat) {
          disposeMaterial(mat);
        }
      });
    }
  },
};
