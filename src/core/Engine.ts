import * as THREE from 'three';
import { AssetDisposal } from './AssetDisposal';
import { PALETTE } from './Palette';
import { CameraRig } from '../controls/CameraRig';
import { GeometryCache } from '../graphics/GeometryCache';
import { MaterialLibrary } from '../graphics/MaterialLibrary';
import type { LevelBiome } from './types';

const _tempFogColor = new THREE.Color();
const GOLDEN_HORIZON_HEX = 0xdbe6ea;

export type CameraMode = 'third_person' | 'first_person';

export class Engine {
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly cameraRig: CameraRig;
  public readonly renderer: THREE.WebGLRenderer;
  public readonly levelGroup: THREE.Group;

  private readonly skyDome: THREE.Mesh;
  private readonly lobbyTarget = new THREE.Vector3();
  private readonly sunLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private lastShadowX = Infinity;
  private lastShadowZ = Infinity;
  private shadowCooldown = 0;

  constructor(canvas: HTMLCanvasElement) {
    const skyZenith = PALETTE.SKY_ZENITH;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(GOLDEN_HORIZON_HEX);
    this.scene.fog = new THREE.Fog(GOLDEN_HORIZON_HEX, 24, 72);

    const width = canvas.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || window.innerHeight;
    const aspect = width / Math.max(1, height);

    // Dual-mode 3D PerspectiveCamera driven by CameraRig spring-arm
    this.camera = new THREE.PerspectiveCamera(54, aspect, 0.12, 180);
    this.camera.position.set(12, 10, 12);
    this.camera.lookAt(0, 0, 0);
    this.cameraRig = new CameraRig(this.camera);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
    this.renderer.setSize(width, height, false);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.94;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;

    // Cached Procedural PMREM Environment (low global intensity so stone/grass stay rich; eyes/water override to 1.6)
    this.scene.environment = MaterialLibrary.getStudioEnvironment(this.renderer);
    this.scene.environmentIntensity = 0.26;

    // Golden-Hour Lighting Rig: Cool-bounce HemisphereLight + Warm low-angle DirectionalLight
    this.hemiLight = new THREE.HemisphereLight(0xb8dcf5, 0x2b324c, 0.45);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffd48a, 2.35);
    this.sunLight.position.set(28, 13, 14);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 72;
    const shadowBound = 20;
    this.sunLight.shadow.camera.left = -shadowBound;
    this.sunLight.shadow.camera.right = shadowBound;
    this.sunLight.shadow.camera.top = shadowBound;
    this.sunLight.shadow.camera.bottom = -shadowBound;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.levelGroup = new THREE.Group();
    this.scene.add(this.levelGroup);

    // Screen-space cerulean-to-cream sky gradient above the treeline
    this.skyDome = createSkyDome(skyZenith, GOLDEN_HORIZON_HEX, 0x1b4332);
    this.scene.add(this.skyDome);
  }

  public applyBiome(biome: LevelBiome): void {
    const tintedFog = _tempFogColor
      .setHex(biome.fogColor)
      .lerp(new THREE.Color(GOLDEN_HORIZON_HEX), 0.45)
      .getHex();
    this.scene.background = new THREE.Color(tintedFog);
    this.scene.fog = new THREE.Fog(tintedFog, 24, 72);
    this.sunLight.color.setHex(biome.sunColor);
    this.hemiLight.color.setHex(biome.hemiSky === 0xcfefff ? 0xb8dcf5 : biome.hemiSky);
    this.hemiLight.groundColor.setHex(biome.hemiGround);

    const skyMat = this.skyDome.material as THREE.ShaderMaterial;
    skyMat.uniforms.uZenithColor.value.setHex(biome.skyColor || PALETTE.SKY_ZENITH);
    skyMat.uniforms.uHorizonColor.value.setHex(tintedFog);
    skyMat.uniforms.uNadirColor.value.setHex(0x1b4332);
  }

  public clearLevel(): void {
    this.cameraRig.clearOccluders();
    this.lastShadowX = Infinity;
    this.lastShadowZ = Infinity;
    this.renderer.shadowMap.needsUpdate = true;
    AssetDisposal.disposeGroup(this.levelGroup);
  }

  /**
   * Registers solid architectural meshes (and optional terrain height fn) for CameraRig anti-clipping.
   */
  public setCameraOccluders(
    objs: THREE.Object3D[],
    terrainHeightFn?: (x: number, z: number) => number
  ): void {
    this.cameraRig.setOccluders(objs, terrainHeightFn);
  }

  public snapLobbyCamera(x: number, y: number, z: number): void {
    this.camera.fov = 40;
    this.camera.updateProjectionMatrix();
    this.lobbyTarget.set(x - 0.8, y + 1.0, z - 8.5);
    this.camera.position.set(x + 12.5, y + 8.5, z + 14.5);
    this.camera.lookAt(this.lobbyTarget);
    this.skyDome.position.copy(this.camera.position);
    this.sunLight.position.set(x + 28, y + 13, z + 14);
    this.sunLight.target.position.set(x, y, z);
  }

  public updateLobbyCamera(elapsed: number, x: number, y: number, z: number): void {
    const swayX = Math.sin(elapsed * 0.35) * 0.8;
    const swayY = Math.cos(elapsed * 0.28) * 0.25;
    this.lobbyTarget.set(x - 0.8 + swayX * 0.2, y + 1.0, z - 8.5);
    this.camera.position.set(x + 12.5 + swayX, y + 8.5 + swayY, z + 14.5);
    this.camera.lookAt(this.lobbyTarget);
    this.skyDome.position.copy(this.camera.position);
  }

  public syncAtmosphere(targetX: number, targetY: number, targetZ: number, dt: number): void {
    this.skyDome.position.copy(this.camera.position);

    // Throttle shadow-map re-renders (~15Hz or when hero moves)
    this.shadowCooldown -= dt;
    const movedSq =
      (targetX - this.lastShadowX) * (targetX - this.lastShadowX) +
      (targetZ - this.lastShadowZ) * (targetZ - this.lastShadowZ);
    if (this.shadowCooldown <= 0 || movedSq > 0.16) {
      this.sunLight.position.set(targetX + 28, targetY + 13, targetZ + 14);
      this.sunLight.target.position.set(targetX, targetY, targetZ);
      this.lastShadowX = targetX;
      this.lastShadowZ = targetZ;
      this.shadowCooldown = 0.066;
      this.renderer.shadowMap.needsUpdate = true;
    }
  }

  public resize(width: number, height: number): void {
    if (width <= 0 || height <= 0) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  public render(): void {
    this.renderer.render(this.scene, this.camera);
  }

  public dispose(): void {
    this.clearLevel();
    this.renderer.dispose();
  }
}

export function createBlobShadow(radius = 0.55, opacity = 0.28): THREE.Mesh {
  const geo = GeometryCache.getOrCreate(`shadow:radial:${radius.toFixed(2)}`, () => {
    const g = new THREE.PlaneGeometry(radius * 2, radius * 2);
    g.rotateX(-Math.PI / 2);
    return g;
  });
  const mat = MaterialLibrary.getContactShadowMaterial(opacity);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 1;
  return mesh;
}

export function createAdditiveHalo(color: number, radius = 0.6, opacity = 0.35): THREE.Mesh {
  const geo = GeometryCache.getOrCreate(
    `halo:${radius.toFixed(2)}`,
    () => new THREE.SphereGeometry(radius, 12, 12)
  );
  const mat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  return new THREE.Mesh(geo, mat);
}

/**
 * Screen-space sky gradient (#7EC0E8 cerulean top -> #F5EFE0 warm cream horizon).
 */
export function createSkyDome(
  zenithHex: number = PALETTE.SKY_ZENITH,
  horizonHex: number = PALETTE.SKY_HORIZON,
  nadirHex: number = PALETTE.SKY_HORIZON
): THREE.Mesh {
  const geo = new THREE.SphereGeometry(120, 24, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    toneMapped: true,
    uniforms: {
      uZenithColor: { value: new THREE.Color(zenithHex) },
      uHorizonColor: { value: new THREE.Color(horizonHex) },
      uNadirColor: { value: new THREE.Color(nadirHex) },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = wp.xyz - cameraPosition;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uZenithColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uNadirColor;
      varying vec3 vWorldDir;
      void main() {
        float h = normalize(vWorldDir).y;
        // Blend smoothly from exact fog color at/below the horizon up to cerulean zenith
        // so high-angle lobby cameras and low gameplay cameras never show a hard seam.
        float upT = smoothstep(0.02, 0.58, h);
        float glowBand = exp(-max(h, 0.0) * 6.5) * 0.14;
        vec3 col = mix(uHorizonColor, uZenithColor, upT);
        col += vec3(1.0, 0.96, 0.88) * glowBand;
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  return new THREE.Mesh(geo, mat);
}
