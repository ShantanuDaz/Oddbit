import * as THREE from 'three';
import { AssetDisposal } from './AssetDisposal';
import { PALETTE } from './Palette';
import { CameraRig } from '../controls/CameraRig';
import { GeometryCache } from '../graphics/GeometryCache';
import { MaterialLibrary } from '../graphics/MaterialLibrary';
import type { LevelBiome } from './types';

const _tempFogColor = new THREE.Color();
const _todZenith = new THREE.Color();
const _todMid = new THREE.Color();
const _todHorizon = new THREE.Color();
const _todSun = new THREE.Color();
const _todHemiSky = new THREE.Color();
const _todHemiGround = new THREE.Color();
const _cNightZ = new THREE.Color(0x0c142e);
const _cNightM = new THREE.Color(0x162242);
const _cNightH = new THREE.Color(0x1f2d4f);
const _cNightSun = new THREE.Color(0x8fa8e0);
const _cDawnZ = new THREE.Color(0x465b94);
const _cDawnM = new THREE.Color(0xc98a9a);
const _cDawnH = new THREE.Color(0xffb184);
const _cDawnSun = new THREE.Color(0xffa46e);
const _cDayZ = new THREE.Color(0x52a3e8);
const _cDayM = new THREE.Color(0x88cdf4);
const _cDayH = new THREE.Color(0xdff3fa);
const _cDaySun = new THREE.Color(0xffebd0);
const _cDuskZ = new THREE.Color(0x364a85);
const _cDuskM = new THREE.Color(0xd9736b);
const _cDuskH = new THREE.Color(0xff9261);
const _cDuskSun = new THREE.Color(0xff8e4f);
const GOLDEN_HORIZON_HEX = 0xdff3fa;
const DEFAULT_FOG_NEAR = 135;
const DEFAULT_FOG_FAR = 340;
const DAY_CYCLE_HOURS_PER_SEC = 24 / 360; // 1 full day every 6 minutes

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
  private highQuality = true;
  public timeOfDay = 9.5; // Warm crisp morning start
  public nightFactor = 0;
  private sunOffsetX = 42;
  private sunOffsetY = 26;
  private sunOffsetZ = 22;
  private indoorMode = false;

  public setIndoorAmbiance(active: boolean): void {
    this.indoorMode = active;
    if (active) {
      this.skyDome.visible = false;
      this.scene.background = new THREE.Color(0x283446);
      this.scene.fog = null;
      this.sunLight.color.setHex(0xffdfad);
      this.sunLight.intensity = 2.25;
      this.hemiLight.color.setHex(0xffe9cc);
      this.hemiLight.groundColor.setHex(0x6b5344);
      this.hemiLight.intensity = 0.85;
      this.sunLight.position.set(12, 16, 10);
      this.sunLight.target.position.set(0, 1, 0);
      this.renderer.shadowMap.needsUpdate = true;
    } else {
      this.skyDome.visible = true;
      this.scene.fog = new THREE.Fog(GOLDEN_HORIZON_HEX, DEFAULT_FOG_NEAR, DEFAULT_FOG_FAR);
      this.updateSkyForTimeOfDay();
      this.lastShadowX = Infinity;
      this.lastShadowZ = Infinity;
      this.renderer.shadowMap.needsUpdate = true;
    }
  }

  constructor(canvas: HTMLCanvasElement) {
    const skyZenith = PALETTE.SKY_ZENITH;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(GOLDEN_HORIZON_HEX);
    this.scene.fog = new THREE.Fog(GOLDEN_HORIZON_HEX, DEFAULT_FOG_NEAR, DEFAULT_FOG_FAR);

    const width = canvas.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || window.innerHeight;
    const aspect = width / Math.max(1, height);

    // Dual-mode 3D PerspectiveCamera driven by CameraRig spring-arm
    this.camera = new THREE.PerspectiveCamera(54, aspect, 0.12, 650);
    this.camera.position.set(12, 10, 12);
    this.camera.lookAt(0, 0, 0);
    this.cameraRig = new CameraRig(this.camera);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2.0));
    this.renderer.setSize(width, height, false);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.96;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;

    // Cached Procedural PMREM Environment (low global intensity so stone/grass stay rich; eyes/water override to 1.6)
    this.scene.environment = MaterialLibrary.getStudioEnvironment(this.renderer);
    this.scene.environmentIntensity = 0.28;

    // Storybook Sunbeam Lighting Rig: cool sky-blue shadow bounce vs warm golden sunlight
    this.hemiLight = new THREE.HemisphereLight(0x5482bd, 0x344d6a, 0.41);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffdca0, 3.22);
    this.sunLight.position.set(42, 26, 22);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1536, 1536);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 120;
    const shadowBound = 28;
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

  public setQuality(highQuality: boolean): void {
    if (this.highQuality === highQuality) return;
    this.highQuality = highQuality;
    const targetDpr = highQuality ? Math.min(window.devicePixelRatio || 1, 2.0) : 1.0;
    this.renderer.setPixelRatio(targetDpr);
    const size = this.renderer.getSize(new THREE.Vector2());
    this.renderer.setSize(size.x, size.y, false);

    const mapSize = highQuality ? 1536 : 1024;
    const bound = highQuality ? 28 : 20;
    this.sunLight.shadow.mapSize.set(mapSize, mapSize);
    this.sunLight.shadow.map?.dispose();
    this.sunLight.shadow.map = null;
    this.sunLight.shadow.camera.left = -bound;
    this.sunLight.shadow.camera.right = bound;
    this.sunLight.shadow.camera.top = bound;
    this.sunLight.shadow.camera.bottom = -bound;
    this.sunLight.shadow.camera.updateProjectionMatrix();
    this.renderer.shadowMap.needsUpdate = true;
  }

  public applyBiome(biome: LevelBiome): void {
    const tintedFog = _tempFogColor
      .setHex(biome.fogColor)
      .lerp(new THREE.Color(GOLDEN_HORIZON_HEX), 0.28)
      .getHex();
    const near = biome.fogNear ?? DEFAULT_FOG_NEAR;
    const far = biome.fogFar ?? DEFAULT_FOG_FAR;
    this.scene.background = new THREE.Color(tintedFog);
    this.scene.fog = new THREE.Fog(tintedFog, near, far);
    this.sunLight.color.setHex(biome.sunColor);
    this.hemiLight.color.setHex(biome.hemiSky);
    this.hemiLight.groundColor.setHex(biome.hemiGround);

    const skyMat = this.skyDome.material as THREE.ShaderMaterial;
    skyMat.uniforms.uZenithColor.value.setHex(biome.skyColor || PALETTE.SKY_ZENITH);
    skyMat.uniforms.uHorizonColor.value.setHex(tintedFog);
    skyMat.uniforms.uNadirColor.value.setHex(0x286b7a);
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
    this.camera.fov = 44;
    this.camera.updateProjectionMatrix();
    // Postcard framing over Fountain Square, Sunbeam Boulevard & Lantern Alley
    this.lobbyTarget.set(x + 8.0, y + 3.2, Math.min(z - 28.0, -4.0));
    this.camera.position.set(x - 16.0, y + 14.5, z + 18.0);
    this.camera.lookAt(this.lobbyTarget);
    this.skyDome.position.copy(this.camera.position);
    this.sunLight.position.set(x + 36, y + 22, z + 18);
    this.sunLight.target.position.set(x, y, z - 12);
  }

  public updateLobbyCamera(elapsed: number, x: number, y: number, z: number): void {
    const sweep = Math.sin(elapsed * 0.22);
    const bob = Math.cos(elapsed * 0.19) * 0.6;
    this.lobbyTarget.set(x + 8.0 + sweep * 12.0, y + 3.0, Math.min(z - 28.0, -4.0));
    this.camera.position.set(x - 14.0 + sweep * 16.0, y + 14.5 + bob, z + 18.0 - Math.abs(sweep) * 4.0);
    this.camera.lookAt(this.lobbyTarget);
    this.skyDome.position.copy(this.camera.position);
  }

  public getTimeOfDayLabel(): string {
    const h = this.timeOfDay;
    if (h >= 5.0 && h < 7.5) return 'Sunrise';
    if (h >= 7.5 && h < 16.5) return 'Morning';
    if (h >= 16.5 && h < 20.5) return 'Sunset';
    return 'Night';
  }

  public setTimeOfDay(hour: number): { hour: number; label: string } {
    this.timeOfDay = ((hour % 24) + 24) % 24;
    this.updateSkyForTimeOfDay();
    return { hour: this.timeOfDay, label: this.getTimeOfDayLabel() };
  }

  public cycleTimeOfDay(): { hour: number; label: string } {
    const h = this.timeOfDay;
    if (h >= 7.5 && h < 16.5) this.timeOfDay = 18.2; // Sunset
    else if (h >= 16.5 && h < 20.5) this.timeOfDay = 22.5; // Night
    else if (h >= 20.5 || h < 5.0) this.timeOfDay = 6.0; // Sunrise
    else this.timeOfDay = 9.5; // Morning
    this.updateSkyForTimeOfDay();
    return { hour: this.timeOfDay, label: this.getTimeOfDayLabel() };
  }

  private updateSkyForTimeOfDay(): void {
    const h = this.timeOfDay;
    let sunIntensity = 2.6;
    let hemiIntensity = 0.58;
    let nightF = 0;

    if (h < 5.0 || h >= 21.0) {
      _todZenith.copy(_cNightZ);
      _todMid.copy(_cNightM);
      _todHorizon.copy(_cNightH);
      _todSun.copy(_cNightSun);
      _todHemiSky.setHex(0x3a4d82);
      _todHemiGround.setHex(0x1f2838);
      sunIntensity = 0.65;
      hemiIntensity = 0.36;
      nightF = 1.0;
    } else if (h < 7.5) {
      const t = (h - 5.0) / 2.5;
      _todZenith.copy(_cNightZ).lerp(_cDawnZ, t);
      _todMid.copy(_cNightM).lerp(_cDawnM, t);
      _todHorizon.copy(_cNightH).lerp(_cDawnH, t);
      _todSun.copy(_cNightSun).lerp(_cDawnSun, t);
      _todHemiSky.setHex(0x7c86b8).lerp(_cDayM, t * 0.4);
      _todHemiGround.setHex(0x4a3d42);
      sunIntensity = 0.8 + t * 1.4;
      hemiIntensity = 0.38 + t * 0.16;
      nightF = 1.0 - t * 0.85;
    } else if (h < 10.0) {
      const t = (h - 7.5) / 2.5;
      _todZenith.copy(_cDawnZ).lerp(_cDayZ, t);
      _todMid.copy(_cDawnM).lerp(_cDayM, t);
      _todHorizon.copy(_cDawnH).lerp(_cDayH, t);
      _todSun.copy(_cDawnSun).lerp(_cDaySun, t);
      _todHemiSky.setHex(0x5482bd);
      _todHemiGround.setHex(0x344d6a);
      sunIntensity = 2.75 + t * 0.48;
      hemiIntensity = 0.39 + t * 0.04;
      nightF = Math.max(0, 0.15 * (1 - t));
    } else if (h < 16.5) {
      _todZenith.copy(_cDayZ);
      _todMid.copy(_cDayM);
      _todHorizon.copy(_cDayH);
      _todSun.copy(_cDaySun);
      _todHemiSky.setHex(0x5482bd);
      _todHemiGround.setHex(0x344d6a);
      sunIntensity = 3.22;
      hemiIntensity = 0.42;
      nightF = 0;
    } else if (h < 19.0) {
      const t = (h - 16.5) / 2.5;
      _todZenith.copy(_cDayZ).lerp(_cDuskZ, t);
      _todMid.copy(_cDayM).lerp(_cDuskM, t);
      _todHorizon.copy(_cDayH).lerp(_cDuskH, t);
      _todSun.copy(_cDaySun).lerp(_cDuskSun, t);
      _todHemiSky.setHex(0xaedfff).lerp(_cDuskM, t * 0.6);
      _todHemiGround.setHex(0x6f7f64).lerp(new THREE.Color(0x523e3a), t * 0.7);
      sunIntensity = 2.65 - t * 0.85;
      hemiIntensity = 0.58 - t * 0.12;
      nightF = t * 0.65;
    } else {
      const t = (h - 19.0) / 2.0;
      _todZenith.copy(_cDuskZ).lerp(_cNightZ, t);
      _todMid.copy(_cDuskM).lerp(_cNightM, t);
      _todHorizon.copy(_cDuskH).lerp(_cNightH, t);
      _todSun.copy(_cDuskSun).lerp(_cNightSun, t);
      _todHemiSky.setHex(0x4a5580);
      _todHemiGround.setHex(0x282b3b);
      sunIntensity = 1.8 - t * 1.15;
      hemiIntensity = 0.46 - t * 0.1;
      nightF = 0.65 + t * 0.35;
    }

    this.nightFactor = nightF;
    const skyMat = this.skyDome.material as THREE.ShaderMaterial;
    skyMat.uniforms.uZenithColor.value.copy(_todZenith);
    skyMat.uniforms.uMidColor.value.copy(_todMid);
    skyMat.uniforms.uHorizonColor.value.copy(_todHorizon);

    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.copy(_todHorizon);
    }
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.copy(_todHorizon);
    }

    this.sunLight.color.copy(_todSun);
    this.sunLight.intensity = sunIntensity;
    this.hemiLight.color.copy(_todHemiSky);
    this.hemiLight.groundColor.copy(_todHemiGround);
    this.hemiLight.intensity = hemiIntensity;

    // Smooth sun arc across the sky (East at sunrise -> overhead at noon -> West at sunset)
    const arc = ((h - 6.0) / 12.0) * Math.PI;
    this.sunOffsetX = Math.cos(arc) * 48;
    this.sunOffsetY = Math.max(10, Math.sin(arc) * 38 + 8);
    this.sunOffsetZ = 22;
  }

  public syncAtmosphere(targetX: number, targetY: number, targetZ: number, dt: number): void {
    if (this.indoorMode) return;
    this.skyDome.position.copy(this.camera.position);
    this.timeOfDay = (this.timeOfDay + dt * DAY_CYCLE_HOURS_PER_SEC) % 24;
    this.updateSkyForTimeOfDay();

    // Throttle shadow-map re-renders (~15Hz or when hero moves)
    this.shadowCooldown -= dt;
    const movedSq =
      (targetX - this.lastShadowX) * (targetX - this.lastShadowX) +
      (targetZ - this.lastShadowZ) * (targetZ - this.lastShadowZ);
    if (this.shadowCooldown <= 0 || movedSq > 0.16) {
      this.sunLight.position.set(
        targetX + this.sunOffsetX,
        targetY + this.sunOffsetY,
        targetZ + this.sunOffsetZ
      );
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
  nadirHex: number = 0x286b7a
): THREE.Mesh {
  const geo = new THREE.SphereGeometry(420, 28, 18);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    toneMapped: true,
    uniforms: {
      uZenithColor: { value: new THREE.Color(zenithHex) },
      uMidColor: { value: new THREE.Color(0x88cdf4) },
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
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uNadirColor;
      varying vec3 vWorldDir;
      void main() {
        float h = normalize(vWorldDir).y;
        float midT = smoothstep(-0.02, 0.22, h);
        float upT = smoothstep(0.18, 0.65, h);
        vec3 col = mix(uHorizonColor, uMidColor, midT);
        col = mix(col, uZenithColor, upT);
        float glowBand = exp(-abs(h) * 8.0) * 0.16;
        col += vec3(0.95, 0.99, 0.96) * glowBand;
        float downT = smoothstep(-0.04, -0.35, h);
        col = mix(col, uNadirColor, downT * 0.55);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  return new THREE.Mesh(geo, mat);
}
