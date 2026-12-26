import * as THREE from 'three';
import { PALETTE, REGION_PALETTES, type RegionPalette } from '../core/Palette';

const materialCache = new Map<string, THREE.Material>();
const envMapCache = new WeakMap<THREE.WebGLRenderer, THREE.Texture>();
let sharedContactShadowTexture: THREE.CanvasTexture | null = null;
const waterTimeUniform = { value: 0 };

// Mutable uniform colors updated by MaterialLibrary.applyRegionPalette()
const activePalette = {
  grassTop: new THREE.Color(REGION_PALETTES['01_europe'].grassTop),
  grassBase: new THREE.Color(REGION_PALETTES['01_europe'].grassBase),
  grassWarmPatch: new THREE.Color(0x6fad4f),
  grassCoolPatch: new THREE.Color(0x467f41),
  stoneTop: new THREE.Color(REGION_PALETTES['01_europe'].stoneTop),
  stoneUnderside: new THREE.Color(REGION_PALETTES['01_europe'].stoneUnderside),
  water: new THREE.Color(REGION_PALETTES['01_europe'].water),
};

interface ClayShaderOptions {
  gradient?: { top: THREE.Color; bottom: THREE.Color; minY: number; maxY: number };
  mottleGrass?: boolean;
  windUniform?: { value: number };
  windStrength?: number;
  fresnelIntensity?: number;
  clayTone?: boolean;
}

/**
 * Applies the tactile shader via onBeforeCompile:
 * - Optional 3-tone directional separation + micro-grain for Matte Sculpted Clay
 * - Lightweight warm Fresnel edge-rim (0.28 for Satin Vinyl, 0.10 for Matte Clay)
 * - Optional vertical color gradient, mottled clearing grass, and world-XZ phased wind sway
 */
function applyPaintedClayShader(
  mat: THREE.MeshStandardMaterial,
  cacheKey: string,
  options: ClayShaderOptions = {}
): void {
  const {
    gradient,
    mottleGrass = false,
    windUniform,
    windStrength = 0,
    fresnelIntensity = 0.1,
    clayTone = true,
  } = options;
  const hasGradient = gradient !== undefined;
  const hasWind = windUniform !== undefined && windStrength > 0;
  const hasFresnel = fresnelIntensity > 0;

  mat.onBeforeCompile = (shader) => {
    if (gradient) {
      shader.uniforms.uTopColor = { value: gradient.top };
      shader.uniforms.uBottomColor = { value: gradient.bottom };
      shader.uniforms.uMinY = { value: gradient.minY };
      shader.uniforms.uMaxY = { value: gradient.maxY };
    }
    if (mottleGrass) {
      shader.uniforms.uWarmPatchColor = { value: activePalette.grassWarmPatch };
      shader.uniforms.uCoolPatchColor = { value: activePalette.grassCoolPatch };
    }
    if (hasWind && windUniform) {
      shader.uniforms.uTime = windUniform;
      shader.uniforms.uWindStrength = { value: windStrength };
    }
    if (hasFresnel) {
      shader.uniforms.uFresnelIntensity = { value: fresnelIntensity };
    }

    const vertCommon = `
      varying vec3 vClayWorldPos;
      varying vec3 vClayWorldNormal;
      ${hasWind ? 'uniform float uTime;\nuniform float uWindStrength;' : ''}
    `;

    const windSnippet = hasWind
      ? `
        vec4 swayWp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          swayWp = instanceMatrix * swayWp;
        #endif
        swayWp = modelMatrix * swayWp;
        float swayPhase = swayWp.x * 0.45 + swayWp.z * 0.38;
        float swayWeight = max(0.0, transformed.y + 0.25);
        transformed.x += sin(uTime * 1.35 + swayPhase) * uWindStrength * swayWeight;
        transformed.z += cos(uTime * 1.05 + swayPhase * 1.3) * (uWindStrength * 0.6) * swayWeight;
      `
      : '';

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${vertCommon}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${windSnippet}`)
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 clayWp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          clayWp = instanceMatrix * clayWp;
        #endif
        clayWp = modelMatrix * clayWp;
        vClayWorldPos = clayWp.xyz;

        vec3 clayN = objectNormal;
        #ifdef USE_INSTANCING
          clayN = mat3(instanceMatrix) * clayN;
        #endif
        vClayWorldNormal = normalize(mat3(modelMatrix) * clayN);`
      );

    const fragCommon = `
      varying vec3 vClayWorldPos;
      varying vec3 vClayWorldNormal;
      ${hasGradient ? 'uniform vec3 uTopColor;\nuniform vec3 uBottomColor;\nuniform float uMinY;\nuniform float uMaxY;' : ''}
      ${mottleGrass ? 'uniform vec3 uWarmPatchColor;\nuniform vec3 uCoolPatchColor;' : ''}
      ${hasFresnel ? 'uniform float uFresnelIntensity;' : ''}
    `;

    const gradSnippet = hasGradient
      ? `
        float h = smoothstep(uMinY, uMaxY, vClayWorldPos.y);
        vec3 topCol = uTopColor;
        ${
          mottleGrass
            ? `
          float patchWave = sin(vClayWorldPos.x * 0.24 + sin(vClayWorldPos.z * 0.19) * 1.4)
                          * cos(vClayWorldPos.z * 0.22 + cos(vClayWorldPos.x * 0.17) * 1.2);
          float mottle = smoothstep(-0.45, 0.45, patchWave);
          vec3 mottled = mix(uCoolPatchColor, uWarmPatchColor, mottle);
          topCol = mix(topCol, mottled, 0.68);
        `
            : ''
        }
        diffuseColor.rgb = mix(uBottomColor, topCol, h);
      `
      : '';

    const clayToneSnippet = clayTone
      ? `
      vec3 clayNorm = normalize(vClayWorldNormal);
      float upFace = smoothstep(0.35, 0.9, clamp(clayNorm.y, 0.0, 1.0));
      float sunDot = dot(clayNorm, normalize(vec3(0.80, 0.40, 0.43)));
      float shadowFace = smoothstep(0.18, -0.7, sunDot) * 0.68;

      // 3-tone separation: warm golden top, mid-tone side, cool muted indigo-slate shadow
      vec3 sunlitTop = diffuseColor.rgb * vec3(1.07, 1.04, 0.94) + vec3(0.02, 0.015, 0.0);
      diffuseColor.rgb = mix(diffuseColor.rgb, sunlitTop, upFace * 0.72);
      vec3 coolShadow = diffuseColor.rgb * vec3(0.72, 0.72, 0.88) + vec3(0.01, 0.01, 0.035);
      diffuseColor.rgb = mix(diffuseColor.rgb, coolShadow, shadowFace);

      // Painted clay micro-grain (±0.02)
      float clayRand = fract(sin(dot(vClayWorldPos, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
      diffuseColor.rgb += (clayRand - 0.5) * 0.04;
    `
      : '';

    const fresnelSnippet = hasFresnel
      ? `
        float fresnelDot = clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0);
        float fresnelRim = pow(1.0 - fresnelDot, 2.8) * uFresnelIntensity;
        totalEmissiveRadiance += vec3(1.0, 0.92, 0.76) * fresnelRim * diffuseColor.rgb;
      `
      : '';

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${fragCommon}`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        ${gradSnippet}
        ${clayToneSnippet}`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        ${fresnelSnippet}`
      );
  };

  mat.customProgramCacheKey = () => cacheKey;
}

function buildGradientMaterial(
  key: string,
  top: THREE.Color,
  bottom: THREE.Color,
  minY: number,
  maxY: number,
  roughness = 0.9,
  flatShading = false,
  mottleGrass = false
): THREE.MeshStandardMaterial {
  const cached = materialCache.get(key);
  if (cached) return cached as THREE.MeshStandardMaterial;

  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness,
    metalness: 0.0,
    flatShading,
  });

  const programKey = mottleGrass ? 'clay:grad:grass' : 'clay:grad';
  applyPaintedClayShader(mat, programKey, {
    gradient: { top, bottom, minY, maxY },
    mottleGrass,
  });
  mat.userData.sharedResource = true;
  materialCache.set(key, mat);
  return mat;
}

function buildStandardClayMaterial(
  key: string,
  colorHex: number,
  roughness = 0.9
): THREE.MeshStandardMaterial {
  const cached = materialCache.get(key);
  if (cached) return cached as THREE.MeshStandardMaterial;

  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness,
    metalness: 0.0,
    flatShading: false,
  });
  applyPaintedClayShader(mat, 'clay:std');
  mat.userData.sharedResource = true;
  materialCache.set(key, mat);
  return mat;
}

export function createGradientMaterial(
  topHex: number,
  bottomHex: number,
  minY: number,
  maxY: number,
  roughness = 0.85,
  flatShading = false
): THREE.MeshStandardMaterial {
  const key = `grad:${topHex}:${bottomHex}:${minY.toFixed(2)}:${maxY.toFixed(2)}:${roughness}:${flatShading}`;
  return buildGradientMaterial(
    key,
    new THREE.Color(topHex),
    new THREE.Color(bottomHex),
    minY,
    maxY,
    roughness,
    flatShading,
    false
  );
}

export const MaterialLibrary = {
  createGradientMaterial,

  applyRegionPalette(palette: RegionPalette): void {
    activePalette.grassTop.setHex(palette.grassTop);
    activePalette.grassBase.setHex(palette.grassBase);
    activePalette.grassWarmPatch.setHex(palette.grassTop);
    activePalette.grassCoolPatch.setHex(palette.grassTop).offsetHSL(0.02, -0.04, -0.05);
    activePalette.stoneTop.setHex(palette.stoneTop);
    activePalette.stoneUnderside.setHex(palette.stoneUnderside);
    activePalette.water.setHex(palette.water);

    const waterMat = materialCache.get('std:aether-water') as
      | THREE.MeshStandardMaterial
      | undefined;
    if (waterMat) {
      waterMat.color.setHex(palette.water);
      waterMat.emissive.setHex(palette.water);
    }

    for (const [key, mat] of materialCache.entries()) {
      if (key.startsWith('region:cliff:')) {
        (mat as THREE.MeshStandardMaterial).emissive.setHex(palette.stoneUnderside);
      }
    }
  },

  getGrassMaterial(minY = -0.35, maxY = 0.2): THREE.MeshStandardMaterial {
    const key = `region:grass:${minY.toFixed(2)}:${maxY.toFixed(2)}`;
    return buildGradientMaterial(
      key,
      activePalette.grassTop,
      activePalette.grassBase,
      minY,
      maxY,
      0.85,
      false,
      true
    );
  },

  getLimestoneCliffMaterial(minY = -3.4, maxY = 0.1): THREE.MeshStandardMaterial {
    const key = `region:cliff:${minY.toFixed(2)}:${maxY.toFixed(2)}`;
    const mat = buildGradientMaterial(
      key,
      activePalette.stoneTop,
      activePalette.stoneUnderside,
      minY,
      maxY,
      0.85,
      false,
      false
    );
    mat.emissive.copy(activePalette.stoneUnderside);
    mat.emissiveIntensity = 0.14;
    return mat;
  },

  getRuinsStoneMaterial(): THREE.MeshStandardMaterial {
    return buildGradientMaterial(
      'region:ruins-stone',
      activePalette.stoneTop,
      activePalette.stoneUnderside,
      -0.6,
      2.6,
      0.85,
      false,
      false
    );
  },

  getFoliageMaterial(
    key: string,
    windUniform?: { value: number },
    windStrength = 0
  ): THREE.MeshStandardMaterial {
    const cached = materialCache.get(key);
    if (cached && (!windUniform || cached.userData.windUniform === windUniform)) {
      return cached as THREE.MeshStandardMaterial;
    }

    // Soft Chunky Matte Clay canopy finish
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.86,
      metalness: 0.0,
      flatShading: false,
    });
    const programKey = windUniform && windStrength > 0 ? 'clay:foliage:wind' : 'clay:foliage';
    applyPaintedClayShader(mat, programKey, {
      windUniform,
      windStrength,
      fresnelIntensity: 0.12,
      clayTone: true,
    });
    mat.userData.sharedResource = true;
    mat.userData.windUniform = windUniform;
    materialCache.set(key, mat);
    return mat;
  },

  /**
   * 1. Satin Designer Vinyl / Resin (roughness 0.48-0.56, metalness 0, warm Fresnel rim 0.28).
   */
  getVinylMaterial(
    key: string,
    colorHex: number | string,
    roughness = 0.78
  ): THREE.MeshStandardMaterial {
    const cacheKey = `clay-soft:${key}`;
    const cached = materialCache.get(cacheKey);
    if (cached) return cached as THREE.MeshStandardMaterial;

    const mat = new THREE.MeshStandardMaterial({
      color: colorHex,
      roughness: Math.max(0.72, roughness),
      metalness: 0.0,
      flatShading: false,
    });
    applyPaintedClayShader(mat, 'clay:soft', {
      fresnelIntensity: 0.14,
      clayTone: true,
    });
    mat.userData.sharedResource = true;
    materialCache.set(cacheKey, mat);
    return mat;
  },

  /**
   * Uncached soft matte clay material for per-instance/mutable color characters.
   */
  createVinylMaterial(
    colorHex: number | string,
    roughness = 0.78
  ): THREE.MeshStandardMaterial {
    const mat = new THREE.MeshStandardMaterial({
      color: colorHex,
      roughness: Math.max(0.72, roughness),
      metalness: 0.0,
      flatShading: false,
    });
    applyPaintedClayShader(mat, 'clay:soft', {
      fresnelIntensity: 0.14,
      clayTone: true,
    });
    return mat;
  },

  /**
   * 3a. High-Gloss Piano Black (roughness 0.04, envMapIntensity 1.6) for catchlight eyes & visors.
   */
  getPianoBlackMaterial(): THREE.MeshStandardMaterial {
    const key = 'std:piano-black';
    const cached = materialCache.get(key);
    if (cached) return cached as THREE.MeshStandardMaterial;

    const mat = new THREE.MeshStandardMaterial({
      color: 0x0b0d12,
      roughness: 0.04,
      metalness: 0.05,
      envMapIntensity: 1.6,
    });
    mat.userData.sharedResource = true;
    materialCache.set(key, mat);
    return mat;
  },

  /**
   * 3b. Clear AR Visor Lens (translucent cyan glass, roughness 0.06, eyes 100% visible).
   */
  getVisorGlassMaterial(colorHex: number | string = 0x2ee6d6): THREE.MeshStandardMaterial {
    const key = `std:visor-glass:${colorHex}`;
    const cached = materialCache.get(key);
    if (cached) return cached as THREE.MeshStandardMaterial;

    const mat = new THREE.MeshStandardMaterial({
      color: colorHex,
      emissive: colorHex,
      emissiveIntensity: 0.12,
      roughness: 0.06,
      metalness: 0.05,
      envMapIntensity: 1.4,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    mat.userData.sharedResource = true;
    materialCache.set(key, mat);
    return mat;
  },

  /**
   * 4a. Brushed Satin Metal (metalness 0.72, roughness 0.28).
   */
  getBrushedMetalMaterial(
    key = 'titanium',
    colorHex: number | string = 0xcfd6de
  ): THREE.MeshStandardMaterial {
    const cacheKey = `metal:${key}`;
    const cached = materialCache.get(cacheKey);
    if (cached) return cached as THREE.MeshStandardMaterial;

    const mat = new THREE.MeshStandardMaterial({
      color: colorHex,
      metalness: 0.72,
      roughness: 0.28,
      envMapIntensity: 1.1,
    });
    mat.userData.sharedResource = true;
    materialCache.set(cacheKey, mat);
    return mat;
  },

  /**
   * 4b. Frosted Emissive Acrylic (roughness 0.32, soft emissive 0.55, NO bloom).
   */
  getFrostedAcrylicMaterial(
    key: string,
    colorHex: number | string = 0x2ee6d6,
    emissiveHex: number | string = colorHex,
    emissiveIntensity = 0.55
  ): THREE.MeshStandardMaterial {
    const cacheKey = `acrylic:${key}`;
    const cached = materialCache.get(cacheKey);
    if (cached) return cached as THREE.MeshStandardMaterial;

    const mat = new THREE.MeshStandardMaterial({
      color: colorHex,
      emissive: emissiveHex,
      emissiveIntensity,
      roughness: 0.32,
      metalness: 0.0,
    });
    mat.userData.sharedResource = true;
    materialCache.set(cacheKey, mat);
    return mat;
  },

  createFrostedAcrylicMaterial(
    colorHex: number | string = 0x2ee6d6,
    emissiveHex: number | string = colorHex,
    emissiveIntensity = 0.55
  ): THREE.MeshStandardMaterial {
    return new THREE.MeshStandardMaterial({
      color: colorHex,
      emissive: emissiveHex,
      emissiveIntensity,
      roughness: 0.32,
      metalness: 0.0,
    });
  },

  /**
   * Generates and caches a lightweight procedural studio-sky PMREM environment cubemap
   * once per WebGLRenderer so glossy eyes get crisp white catchlights and metals/water gleam.
   */
  getStudioEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
    const cached = envMapCache.get(renderer);
    if (cached) return cached;

    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();

    const envScene = new THREE.Scene();

    // Procedural golden-hour sky dome
    const skyGeo = new THREE.SphereGeometry(20, 24, 16);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec3 vDir;
        void main() {
          float y = vDir.y;
          vec3 zenith = vec3(0.55, 0.78, 0.94);
          vec3 horizon = vec3(0.98, 0.90, 0.76);
          vec3 ground = vec3(0.21, 0.23, 0.34);
          vec3 col = y >= 0.0
            ? mix(horizon, zenith, pow(y, 0.65))
            : mix(horizon, ground, pow(-y, 0.55));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const skyMesh = new THREE.Mesh(skyGeo, skyMat);
    envScene.add(skyMesh);

    // Crisp studio softbox key highlight (aligned with golden-hour sun [28, 13, 14] + camera catchlight)
    const keyBoxGeo = new THREE.CircleGeometry(3.2, 20);
    const keyBoxMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(4.5, 4.3, 3.9) });
    const keyBox = new THREE.Mesh(keyBoxGeo, keyBoxMat);
    keyBox.position.set(11, 10, 9);
    keyBox.lookAt(0, 0, 0);
    envScene.add(keyBox);

    // Secondary soft cool-white catchlight softbox for front-left eye sparkle
    const fillBoxGeo = new THREE.CircleGeometry(2.0, 16);
    const fillBoxMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 2.8, 3.1) });
    const fillBox = new THREE.Mesh(fillBoxGeo, fillBoxMat);
    fillBox.position.set(-7, 9, 12);
    fillBox.lookAt(0, 0, 0);
    envScene.add(fillBox);

    const envRT = pmrem.fromScene(envScene, 0.03);
    envMapCache.set(renderer, envRT.texture);

    skyGeo.dispose();
    skyMat.dispose();
    keyBoxGeo.dispose();
    keyBoxMat.dispose();
    fillBoxGeo.dispose();
    fillBoxMat.dispose();
    pmrem.dispose();

    return envRT.texture;
  },

  getSharedTimeUniform(): { value: number } {
    return waterTimeUniform;
  },

  getContactShadowTexture(): THREE.CanvasTexture {
    if (sharedContactShadowTexture) return sharedContactShadowTexture;
    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const half = size * 0.5;
      const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
      grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
      grad.addColorStop(0.45, 'rgba(255, 255, 255, 0.72)');
      grad.addColorStop(0.8, 'rgba(255, 255, 255, 0.18)');
      grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    sharedContactShadowTexture = tex;
    return tex;
  },

  getContactShadowMaterial(opacity = 0.28): THREE.MeshBasicMaterial {
    const key = `std:contact-shadow:${opacity.toFixed(2)}`;
    const cached = materialCache.get(key);
    if (cached) return cached as THREE.MeshBasicMaterial;

    const mat = new THREE.MeshBasicMaterial({
      map: this.getContactShadowTexture(),
      color: 0x1b2038,
      transparent: true,
      opacity,
      depthWrite: false,
    });
    mat.userData.sharedResource = true;
    materialCache.set(key, mat);
    return mat;
  },

  getBrassMaterial(): THREE.MeshStandardMaterial {
    const key = 'std:warm-brass';
    const cached = materialCache.get(key);
    if (cached) return cached as THREE.MeshStandardMaterial;

    const mat = new THREE.MeshStandardMaterial({
      color: PALETTE.WARM_BRASS,
      roughness: 0.28,
      metalness: 0.72,
      envMapIntensity: 1.1,
    });
    mat.userData.sharedResource = true;
    materialCache.set(key, mat);
    return mat;
  },

  getTerracottaMaterial(): THREE.MeshStandardMaterial {
    return buildStandardClayMaterial('std:terracotta', PALETTE.TERRACOTTA);
  },

  setWaterTime(elapsed: number): void {
    waterTimeUniform.value = elapsed;
  },

  getWaterTimeUniform(): { value: number } {
    return waterTimeUniform;
  },

  getAetherWaterMaterial(): THREE.MeshStandardMaterial {
    const key = 'std:aether-water';
    const cached = materialCache.get(key);
    if (cached) return cached as THREE.MeshStandardMaterial;

    const mat = new THREE.MeshStandardMaterial({
      color: 0x22b8cf,
      emissive: 0x0e7c9e,
      emissiveIntensity: 0.22,
      roughness: 0.16,
      metalness: 0.04,
      envMapIntensity: 1.35,
      transparent: true,
      opacity: 0.9,
    });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uWaterTime = waterTimeUniform;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWaterWp;\nvarying vec2 vWaterUv;')
        .replace(
          '#include <project_vertex>',
          '#include <project_vertex>\nvWaterWp = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWaterUv = uv;'
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nuniform float uWaterTime;\nvarying vec3 vWaterWp;\nvarying vec2 vWaterUv;'
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          float bankDist = abs(vWaterUv.x - 0.5) * 2.0;
          float ripple = sin(vWaterWp.z * 0.42 + uWaterTime * 1.9 + sin(vWaterWp.x * 0.35) * 1.8) * 0.5 + 0.5;
          vec3 deepCol = vec3(0.055, 0.486, 0.620); // #0E7C9E deep bay
          vec3 shallowCol = vec3(0.133, 0.722, 0.812); // #22B8CF shallow turquoise
          diffuseColor.rgb = mix(deepCol, shallowCol, smoothstep(0.15, 0.92, bankDist * 0.75 + ripple * 0.28));
          float foam = smoothstep(0.84, 0.97, bankDist + ripple * 0.08);
          float shimmer = pow(ripple, 6.0) * 0.22;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.95, 0.99, 1.0), foam * 0.68);
          diffuseColor.rgb += vec3(0.95, 0.97, 0.88) * shimmer;`
        );
    };
    mat.customProgramCacheKey = () => 'water:clay-two-tone';
    mat.userData.sharedResource = true;
    materialCache.set(key, mat);
    return mat;
  },

  getStasisGlassMaterial(): THREE.MeshStandardMaterial {
    const key = 'std:stasis-glass';
    const cached = materialCache.get(key);
    if (cached) return cached as THREE.MeshStandardMaterial;

    // Avoid transmission > 0 so Three.js never triggers a second full-scene render pass
    const mat = new THREE.MeshStandardMaterial({
      color: PALETTE.AETHER_WATER,
      emissive: 0x7ef9e5,
      emissiveIntensity: 0.1,
      transparent: true,
      opacity: 0.26,
      roughness: 0.28,
      metalness: 0.05,
      envMapIntensity: 1.0,
      depthWrite: false,
    });
    mat.userData.sharedResource = true;
    materialCache.set(key, mat);
    return mat;
  },

  getRootGlowMaterial(): THREE.MeshStandardMaterial {
    const key = 'std:root-glow';
    const cached = materialCache.get(key);
    if (cached) return cached as THREE.MeshStandardMaterial;

    const mat = new THREE.MeshStandardMaterial({
      color: PALETTE.RESONANCE_CYAN,
      emissive: PALETTE.RESONANCE_CYAN,
      emissiveIntensity: 0.55,
      roughness: 0.32,
      metalness: 0.0,
    });
    mat.userData.sharedResource = true;
    materialCache.set(key, mat);
    return mat;
  },

  getWoodMaterial(): THREE.MeshStandardMaterial {
    return buildStandardClayMaterial('std:wood-warm', PALETTE.WOOD_WARM);
  },

  getDarkWoodMaterial(): THREE.MeshStandardMaterial {
    return buildStandardClayMaterial('std:wood-dark', PALETTE.WOOD_DARK);
  },

  getSandyOchreMaterial(): THREE.MeshStandardMaterial {
    return buildStandardClayMaterial('std:sandy-ochre', PALETTE.SANDY_OCHRE);
  },

  getFlagstoneMaterial(): THREE.MeshStandardMaterial {
    return buildStandardClayMaterial('std:flagstone-sunlit', PALETTE.FLAGSTONE_SUNLIT);
  },

  getRopeMaterial(): THREE.MeshStandardMaterial {
    return buildStandardClayMaterial('std:rope-tan', PALETTE.ROPE_TAN);
  },

  getClayColorMaterial(key: string, colorHex: number): THREE.MeshStandardMaterial {
    return buildStandardClayMaterial(`clay:${key}`, colorHex, 0.84);
  },
};
