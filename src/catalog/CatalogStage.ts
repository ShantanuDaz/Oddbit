import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { AssetDisposal } from '../core/AssetDisposal';
import {
  COOP_CLOAK_ACCENTS,
  REGION_PALETTES,
  RESONANCE_PALETTE,
} from '../core/Palette';
import { CharacterFactory } from '../entities/CharacterFactory';
import { MaterialLibrary } from '../graphics/MaterialLibrary';
import { loadGlbModel } from '../graphics/ModelLoader';
import {
  getAssetById,
  type AssetInstance,
  type CatalogAssetDef,
} from './AssetRegistry';

export interface AssetMetrics {
  width: number;
  height: number;
  depth: number;
  triangles: number;
}

export type BackdropMode = 'studio' | 'daylight';

const STUDIO_BG = 0x1c2026;
const DAYLIGHT_BG = 0xdbe5ec;

export class CatalogStage {
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly controls: OrbitControls;

  private readonly turntableDisc: THREE.Mesh;
  private readonly turntableRim: THREE.Mesh;
  private readonly assetPivot: THREE.Group;
  private readonly heroRefGroup: THREE.Group;
  private readonly windUniform = { value: 0 };

  private readonly wireframeMat: THREE.MeshBasicMaterial;
  private wireframeEnabled = false;
  private spinEnabled = false;

  private currentInstance: AssetInstance | null = null;
  private currentAssetDef: CatalogAssetDef | null = null;
  private currentBounds = new THREE.Box3();
  private loadToken = 0;
  private rafId: number | null = null;
  private lastTime = 0;
  private elapsed = 0;

  constructor(canvas: HTMLCanvasElement) {
    MaterialLibrary.applyRegionPalette(REGION_PALETTES['01_europe']);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(STUDIO_BG);

    const width = canvas.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || window.innerHeight;

    this.camera = new THREE.PerspectiveCamera(34, width / Math.max(1, height), 0.1, 120);
    this.camera.position.set(4.2, 3.1, 4.2);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height, false);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.94;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    // Exact same cached Procedural PMREM Environment & Golden-Hour Rig as Engine.ts
    this.scene.environment = MaterialLibrary.getStudioEnvironment(this.renderer);
    this.scene.environmentIntensity = 0.26;

    const hemi = new THREE.HemisphereLight(0xb8dcf5, 0x2b324c, 0.45);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xffd48a, 2.35);
    sun.position.set(14, 6.5, 7);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 40;
    const bound = 5.5;
    sun.shadow.camera.left = -bound;
    sun.shadow.camera.right = bound;
    sun.shadow.camera.top = bound;
    sun.shadow.camera.bottom = -bound;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.025;
    this.scene.add(sun);

    // Subtle Studio Turntable Disc
    const discGeo = new THREE.CylinderGeometry(2.4, 2.48, 0.08, 48);
    const discMat = new THREE.MeshStandardMaterial({
      color: 0x252a33,
      roughness: 0.9,
      metalness: 0.05,
    });
    this.turntableDisc = new THREE.Mesh(discGeo, discMat);
    this.turntableDisc.position.y = -0.04;
    this.turntableDisc.receiveShadow = true;
    this.scene.add(this.turntableDisc);

    const rimGeo = new THREE.RingGeometry(2.38, 2.41, 64);
    rimGeo.rotateX(-Math.PI / 2);
    const rimMat = new THREE.MeshBasicMaterial({
      color: 0x3b424e,
      side: THREE.DoubleSide,
    });
    this.turntableRim = new THREE.Mesh(rimGeo, rimMat);
    this.turntableRim.position.y = 0.002;
    this.scene.add(this.turntableRim);

    const contactGeo = new THREE.PlaneGeometry(2.1, 2.1);
    contactGeo.rotateX(-Math.PI / 2);
    const contactShadow = new THREE.Mesh(contactGeo, MaterialLibrary.getContactShadowMaterial(0.28));
    contactShadow.position.y = 0.004;
    contactShadow.renderOrder = 1;
    this.scene.add(contactShadow);

    this.assetPivot = new THREE.Group();
    this.scene.add(this.assetPivot);

    // Semi-transparent Hero Scale Reference
    this.heroRefGroup = this.buildHeroScaleReference();
    this.heroRefGroup.visible = false;
    this.scene.add(this.heroRefGroup);

    this.wireframeMat = new THREE.MeshBasicMaterial({
      color: 0xe09f5a,
      wireframe: true,
      transparent: true,
      opacity: 0.38,
      depthTest: true,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 1.1;
    this.controls.maxDistance = 24;
    this.controls.maxPolarAngle = Math.PI * 0.49;

    this.startLoop();
  }

  private buildHeroScaleReference(): THREE.Group {
    const hero = CharacterFactory.createHero({
      id: 'scale-ref',
      name: 'Scale Ref',
      playerIndex: 0,
      cloakColor: COOP_CLOAK_ACCENTS[0],
      resonanceColor: RESONANCE_PALETTE[0],
      outfitType: 'Poncho',
      headStyle: 'Hood',
      weaponConduit: 'Staff',
    });
    const ghostMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.7,
      metalness: 0.0,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    hero.root.traverse((obj) => {
      if (obj === hero.shadowDisc) {
        obj.visible = false;
        return;
      }
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.material = ghostMat;
        mesh.castShadow = false;
        mesh.receiveShadow = false;
      }
    });
    return hero.root;
  }

  public loadAsset(assetId: string, state?: string): Promise<AssetMetrics> {
    const def = getAssetById(assetId);
    if (!def) {
      return Promise.resolve({ width: 0, height: 0, depth: 0, triangles: 0 });
    }

    const token = ++this.loadToken;
    this.clearCurrentAsset();
    this.currentAssetDef = def;
    this.assetPivot.rotation.set(0, 0, 0);

    if (def.glbUrl) {
      const url = def.glbUrl;
      return loadGlbModel(url)
        .then((group) => {
          if (token !== this.loadToken) {
            return { width: 0, height: 0, depth: 0, triangles: 0 };
          }
          const metrics = this.mountInstance({ group });
          this.renderNow();
          return metrics;
        })
        .catch((err) => {
          if (token === this.loadToken) {
            console.error(`[CatalogStage] Failed to load GLB "${url}" for "${def.id}":`, err);
          }
          return { width: 0, height: 0, depth: 0, triangles: 0 };
        });
    }

    const instance = def.create({
      windUniform: this.windUniform,
      state: state ?? def.defaultState,
    });
    const metrics = this.mountInstance(instance);
    this.renderNow();
    return Promise.resolve(metrics);
  }

  private mountInstance(instance: AssetInstance): AssetMetrics {
    this.currentInstance = instance;
    this.assetPivot.add(instance.group);
    this.assetPivot.updateMatrixWorld(true);

    // Measure bounds before adding wireframe overlays
    this.currentBounds.setFromObject(instance.group);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    this.currentBounds.getSize(size);
    this.currentBounds.getCenter(center);

    // Center asset horizontally and rest base at y = 0
    instance.group.position.x -= center.x;
    instance.group.position.z -= center.z;
    instance.group.position.y -= this.currentBounds.min.y;
    this.assetPivot.updateMatrixWorld(true);
    this.currentBounds.setFromObject(instance.group);

    // Scale turntable disc cleanly if asset is wider than default
    const footprint = Math.max(size.x, size.z);
    const discScale = Math.max(1, footprint / 3.4);
    this.turntableDisc.scale.set(discScale, 1, discScale);
    this.turntableRim.scale.set(discScale, 1, discScale);

    // Position Hero Scale Reference cleanly beside the asset
    this.heroRefGroup.position.set(size.x * 0.5 + 0.72, 0, 0);

    // Count triangles
    const triangles = this.countTriangles(instance.group);

    // Apply wireframe overlay if active
    if (this.wireframeEnabled) {
      this.attachWireframeOverlays(instance.group);
    }

    this.resetCamera();

    return {
      width: Number(size.x.toFixed(2)),
      height: Number(size.y.toFixed(2)),
      depth: Number(size.z.toFixed(2)),
      triangles,
    };
  }

  private countTriangles(root: THREE.Object3D): number {
    let tris = 0;
    root.traverse((obj) => {
      if (obj.userData?.isWireframeOverlay) return;
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || !mesh.geometry) return;
      const geo = mesh.geometry;
      const count = geo.index ? geo.index.count / 3 : (geo.getAttribute('position')?.count ?? 0) / 3;
      const mult = (mesh as THREE.InstancedMesh).isInstancedMesh
        ? (mesh as THREE.InstancedMesh).count
        : 1;
      tris += Math.round(count * mult);
    });
    return tris;
  }

  private attachWireframeOverlays(root: THREE.Object3D): void {
    const targets: THREE.Mesh[] = [];
    root.traverse((obj) => {
      if (obj.userData?.isWireframeOverlay) return;
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh && !(mesh as THREE.InstancedMesh).isInstancedMesh && mesh.geometry) {
        targets.push(mesh);
      }
    });
    for (const mesh of targets) {
      const overlay = new THREE.Mesh(mesh.geometry, this.wireframeMat);
      overlay.userData.isWireframeOverlay = true;
      overlay.userData.sharedResource = true;
      overlay.renderOrder = 10;
      mesh.add(overlay);
    }
  }

  private detachWireframeOverlays(root: THREE.Object3D): void {
    const toRemove: THREE.Object3D[] = [];
    root.traverse((obj) => {
      if (obj.userData?.isWireframeOverlay) {
        toRemove.push(obj);
      }
    });
    for (const obj of toRemove) {
      obj.parent?.remove(obj);
    }
  }

  public setWireframe(enabled: boolean): void {
    this.wireframeEnabled = enabled;
    if (!this.currentInstance) return;
    if (enabled) {
      this.attachWireframeOverlays(this.currentInstance.group);
    } else {
      this.detachWireframeOverlays(this.currentInstance.group);
    }
  }

  public setTurntableSpin(enabled: boolean): void {
    this.spinEnabled = enabled;
  }

  public setHeroRef(enabled: boolean): void {
    this.heroRefGroup.visible = enabled;
  }

  public setBackdrop(mode: BackdropMode): void {
    const isDay = mode === 'daylight';
    this.scene.background = new THREE.Color(isDay ? DAYLIGHT_BG : STUDIO_BG);
    const discMat = this.turntableDisc.material as THREE.MeshStandardMaterial;
    discMat.color.setHex(isDay ? 0xc8d2da : 0x252a33);
    const rimMat = this.turntableRim.material as THREE.MeshBasicMaterial;
    rimMat.color.setHex(isDay ? 0x9aa8b4 : 0x3b424e);
  }

  public resetCamera(): void {
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    if (this.currentInstance) {
      this.currentBounds.getSize(size);
      this.currentBounds.getCenter(center);
    } else {
      size.set(2, 2, 2);
      center.set(0, 1, 0);
    }

    const radius = Math.max(0.85, size.length() * 0.55);
    const fovRad = THREE.MathUtils.degToRad(this.camera.fov);
    const dist = (radius / Math.sin(fovRad * 0.5)) * 0.92;
    const dir = new THREE.Vector3(1, 0.72, 1).normalize();

    this.controls.target.set(0, center.y, 0);
    this.camera.position.copy(this.controls.target).addScaledVector(dir, dist);
    this.controls.update();
  }

  public resize(width: number, height: number): void {
    if (width <= 0 || height <= 0) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  private clearCurrentAsset(): void {
    if (this.currentInstance) {
      this.detachWireframeOverlays(this.currentInstance.group);
    }
    AssetDisposal.disposeGroup(this.assetPivot);
    this.currentInstance = null;
  }

  private startLoop(): void {
    this.lastTime = performance.now();
    const tick = (now: number) => {
      this.rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - this.lastTime) / 1000);
      this.lastTime = now;
      this.elapsed += dt;
      this.windUniform.value = this.elapsed;
      MaterialLibrary.setWaterTime(this.elapsed);

      if (this.spinEnabled) {
        this.assetPivot.rotation.y += dt * 0.45;
      }

      if (this.currentInstance?.update) {
        this.currentInstance.update(dt, this.elapsed);
      }

      this.controls.update();
      this.renderer.render(this.scene, this.camera);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public dispose(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.clearCurrentAsset();
    this.controls.dispose();
    this.wireframeMat.dispose();
    this.turntableDisc.geometry.dispose();
    (this.turntableDisc.material as THREE.Material).dispose();
    this.turntableRim.geometry.dispose();
    (this.turntableRim.material as THREE.Material).dispose();
    this.renderer.dispose();
  }

  public getCanvas(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  public renderNow(): void {
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  public captureJpegBytes(quality = 0.9): Uint8Array {
    this.renderNow();
    const dataUrl = this.renderer.domElement.toDataURL('image/jpeg', quality);
    const base64 = dataUrl.split(',')[1] ?? '';
    const bin = atob(base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return bytes;
  }

  public getCurrentAssetDef(): CatalogAssetDef | null {
    return this.currentAssetDef;
  }
}
