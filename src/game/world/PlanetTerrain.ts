import * as THREE from 'three';
import { MaterialLibrary } from '../../graphics/MaterialLibrary';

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
 * with animated sunlit ripples and true shoreline foam from any `PlanetTerrainSpec`.
 * Total cost: 1–2 draw calls for the entire planet surface!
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
    const waterSegs = Math.min(96, Math.max(48, Math.floor(segments * 0.5)));
    const waterGeo = new THREE.PlaneGeometry(spec.size, spec.size, waterSegs, waterSegs);
    waterGeo.rotateX(-Math.PI / 2);

    const wPos = waterGeo.attributes.position as THREE.BufferAttribute;
    const depths = new Float32Array(wPos.count);
    for (let i = 0; i < wPos.count; i++) {
      const wx = wPos.getX(i);
      const wz = wPos.getZ(i);
      depths[i] = spec.water.y - spec.getHeight(wx, wz);
    }
    waterGeo.setAttribute('aWaterDepth', new THREE.BufferAttribute(depths, 1));

    const waterMat = new THREE.MeshStandardMaterial({
      color: spec.water.color,
      roughness: spec.water.roughness ?? 0.14,
      metalness: spec.water.metalness ?? 0.22,
      envMapIntensity: 1.35,
      transparent: true,
      opacity: spec.water.opacity,
      depthWrite: false,
    });
    const waterTime = MaterialLibrary.getWaterTimeUniform();
    waterMat.onBeforeCompile = (shader) => {
      shader.uniforms.uWaterTime = waterTime;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nattribute float aWaterDepth;\nvarying float vWaterDepth;\nvarying vec3 vWaterWp;'
        )
        .replace(
          '#include <project_vertex>',
          '#include <project_vertex>\nvWaterDepth = aWaterDepth;\nvWaterWp = (modelMatrix * vec4(transformed, 1.0)).xyz;'
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nuniform float uWaterTime;\nvarying float vWaterDepth;\nvarying vec3 vWaterWp;'
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          float d = max(vWaterDepth, 0.0);
          float wA = sin(vWaterWp.x * 0.22 + uWaterTime * 1.35 + cos(vWaterWp.z * 0.18) * 1.6);
          float wB = cos(vWaterWp.z * 0.27 - uWaterTime * 1.05 + sin(vWaterWp.x * 0.15) * 1.4);
          float ripple = (wA + wB) * 0.25 + 0.5;
          vec3 shallowCol = vec3(0.24, 0.84, 0.89);
          vec3 deepCol = diffuseColor.rgb * 0.78;
          diffuseColor.rgb = mix(shallowCol, deepCol, smoothstep(0.0, 2.2, d));
          diffuseColor.rgb += vec3(0.08, 0.12, 0.14) * ripple * 0.55;
          // Crisp animated shoreline foam band where shallow water meets sand/cliffs
          float shoreBand = 1.0 - smoothstep(0.02, 0.72 + ripple * 0.28, d);
          float crest = smoothstep(0.45, 0.85, sin(d * 6.5 - uWaterTime * 2.1 + wA * 1.2) * 0.5 + 0.5);
          float foam = max(shoreBand * 0.78, (1.0 - smoothstep(0.0, 1.35, d)) * crest * 0.42);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.95, 0.99, 1.0), foam * 0.82);`
        );
    };
    waterMat.customProgramCacheKey = () => 'water:planet-coastal-foam';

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
