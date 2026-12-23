import * as THREE from 'three';

/** Shared Solterra (Beacon Bay) material palette — bright ceramic white, warm gold, cyan holo, sunset orange. */
export const SOL = {
  ceramic: 0xf4f5f0,
  ceramicWarm: 0xeae5d8,
  slate: 0x3b4958,
  slateLight: 0x627385,
  gold: 0xdcb155,
  orange: 0xf07c3e,
  cyan: 0x2de6e2,
  cyanDeep: 0x168ea8,
  glass: 0x9cdff5,
  lawn: 0x4ca66d,
  wood: 0x9e714c,
  red: 0xd9433b,
  velvet: 0x722f52,
  yellow: 0xf2c144,
};

export function makeMat(
  color: number,
  roughness = 0.65,
  metalness = 0.08,
  extra?: THREE.MeshStandardMaterialParameters
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
}

export function makeGlowMat(
  color: number,
  intensity = 1.15,
  opacity = 1
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: intensity,
    roughness: 0.2,
    metalness: 0.05,
    transparent: opacity < 1,
    opacity,
  });
}

export function makeGlassMat(color = SOL.glass, opacity = 0.36): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.12,
    metalness: 0.25,
    transparent: true,
    opacity,
  });
}
