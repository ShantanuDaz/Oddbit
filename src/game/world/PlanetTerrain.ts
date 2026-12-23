import * as THREE from 'three';

/**
 * Generic continuous planet terrain contract.
 * Each planet under `src/game/planets/<slug>/` supplies its own `PlanetTerrainSpec`
 * so `OpenPlanetBuilder` and `PlanetMap.tsx` never hardcode any planet ID.
 */
export interface PlanetWaterSpec {
  y: number;
  color: number;
  opacity: number;
  roughness?: number;
  metalness?: number;
}

export interface PlanetTerrainSpec {
  size: number;
  playRadius: number;
  segments?: number;
  getHeight: (x: number, z: number) => number;
  getVertexColor: (x: number, z: number, y: number, out: THREE.Color) => void;
  getMapColor: (x: number, z: number, y: number) => string;
  water?: PlanetWaterSpec;
  getRoadFactor?: (x: number, z: number) => number;
  isClearForScatter?: (x: number, z: number, y: number) => boolean;
}

/**
 * Builds the continuous vertex-colored terrain mesh + optional single translucent water plane
 * from any `PlanetTerrainSpec`. Total cost: 1–2 draw calls for the entire planet surface!
 */
export function buildPlanetTerrainMesh(spec: PlanetTerrainSpec): {
  terrain: THREE.Mesh;
  water: THREE.Mesh | null;
} {
  const segments = spec.segments ?? 128;
  const geo = new THREE.PlaneGeometry(spec.size, spec.size, segments, segments);
  geo.rotateX(-Math.PI / 2);

  const posAttr = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);
  const color = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const y = spec.getHeight(x, z);
    posAttr.setY(i, y);

    spec.getVertexColor(x, z, y, color);
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.88,
    metalness: 0.03,
    flatShading: true,
  });

  const terrain = new THREE.Mesh(geo, terrainMat);
  terrain.receiveShadow = true;
  terrain.castShadow = false;
  terrain.name = 'ContinuousPlanetTerrain';

  let water: THREE.Mesh | null = null;
  if (spec.water) {
    const waterGeo = new THREE.PlaneGeometry(spec.size, spec.size, 1, 1);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshStandardMaterial({
      color: spec.water.color,
      roughness: spec.water.roughness ?? 0.2,
      metalness: spec.water.metalness ?? 0.16,
      transparent: true,
      opacity: spec.water.opacity,
    });
    water = new THREE.Mesh(waterGeo, waterMat);
    water.position.y = spec.water.y;
    water.receiveShadow = true;
    water.name = 'PlanetWaterSurface';
  }

  return { terrain, water };
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
