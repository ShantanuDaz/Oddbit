import * as THREE from 'three';

const cache = new Map<string, THREE.BufferGeometry>();

/**
 * Shared base geometry cache so repeated props and entities reuse GPU buffers.
 */
export const GeometryCache = {
  getOrCreate(key: string, factory: () => THREE.BufferGeometry): THREE.BufferGeometry {
    const existing = cache.get(key);
    if (existing) return existing;
    const geo = factory();
    geo.userData.sharedResource = true;
    cache.set(key, geo);
    return geo;
  },

  disposeAll(): void {
    for (const geo of cache.values()) {
      geo.dispose();
    }
    cache.clear();
  },
};
