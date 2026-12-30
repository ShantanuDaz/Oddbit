import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);
const OCEAN_RADIUS = 1.32;
const RING_RADIUS = 2.02;

function placeOnSphere(obj: THREE.Object3D, dir: THREE.Vector3, radius: number): void {
  const n = dir.clone().normalize();
  obj.position.copy(n).multiplyScalar(radius);
  obj.quaternion.setFromUnitVectors(UP, n);
}

function buildIslandPlateau(
  dir: THREE.Vector3,
  radius: number,
  topMat: THREE.Material,
  bevelMat: THREE.Material,
  lobeDefs: Array<[number, number, number, number]>,
): THREE.Group {
  const group = new THREE.Group();
  const baseGeo = new THREE.DodecahedronGeometry(1, 0);
  for (let i = 0; i < lobeDefs.length; i++) {
    const [ox, oz, sx, sz] = lobeDefs[i];
    const bevel = new THREE.Mesh(baseGeo, bevelMat);
    bevel.position.set(ox, 0.01, oz);
    bevel.scale.set(sx * 1.07, 0.16, sz * 1.07);
    const top = new THREE.Mesh(baseGeo, topMat);
    top.position.set(ox, 0.08, oz);
    top.scale.set(sx, 0.13, sz);
    group.add(bevel, top);
  }
  placeOnSphere(group, dir, radius);
  return group;
}

function buildToyCottage(
  wallMat: THREE.Material,
  roofMat: THREE.Material,
  windowMat: THREE.Material,
): THREE.Group {
  const g = new THREE.Group();
  const walls = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.28), wallMat);
  walls.position.y = 0.12;

  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.19, 4), roofMat);
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(1.18, 1.0, 1.0);
  roof.position.y = 0.31;

  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.13, 0.065), roofMat);
  chimney.position.set(0.09, 0.33, -0.05);

  const winGeo = new THREE.BoxGeometry(0.065, 0.065, 0.02);
  const wFront = new THREE.Mesh(winGeo, windowMat);
  wFront.position.set(0, 0.13, 0.145);
  const wBack = new THREE.Mesh(winGeo, windowMat);
  wBack.position.set(0, 0.13, -0.145);

  g.add(walls, roof, chimney, wFront, wBack);
  return g;
}

function buildLollipopTree(trunkMat: THREE.Material, leafMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.045, 0.22, 6), trunkMat);
  trunk.position.y = 0.11;
  const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(0.16, 1), leafMat);
  crown.position.y = 0.31;
  g.add(trunk, crown);
  return g;
}

function buildCloud(cloudMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const puffGeo = new THREE.IcosahedronGeometry(1, 0);
  const puffs: Array<[number, number, number, number, number, number]> = [
    [0, 0.02, 0, 0.28, 0.2, 0.22],
    [-0.22, -0.04, 0.02, 0.21, 0.15, 0.18],
    [0.23, -0.03, -0.02, 0.2, 0.14, 0.17],
    [-0.08, 0.11, -0.02, 0.17, 0.14, 0.16],
    [0.1, 0.09, 0.03, 0.16, 0.13, 0.15],
  ];
  for (const [x, y, z, sx, sy, sz] of puffs) {
    const m = new THREE.Mesh(puffGeo, cloudMat);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    g.add(m);
  }
  return g;
}

/**
 * Builds the chunky coral-orange toy rocket with strict local coordinates:
 * +Z = pointed nose tip, -Z = engine bell & flickering twin-layer flame.
 */
function buildToyRocket(): { group: THREE.Group; flameGroup: THREE.Group } {
  const group = new THREE.Group();
  const coralMat = new THREE.MeshStandardMaterial({ color: 0xf06e4b, roughness: 0.42, flatShading: true });
  const creamMat = new THREE.MeshStandardMaterial({ color: 0xf7e3b5, roughness: 0.5, flatShading: true });
  const portMat = new THREE.MeshStandardMaterial({
    color: 0x67d5eb, emissive: 0x1ea8c7, emissiveIntensity: 0.35, roughness: 0.22, flatShading: true,
  });
  const slateMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55, flatShading: true });

  // Main barrel centered around z = 0, oriented along +Z
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.155, 0.4, 8), coralMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.z = -0.02;

  // Pointed nose cone leading toward +Z (tip at z = +0.42)
  const noseBase = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.115, 0.14, 8), coralMat);
  noseBase.rotation.x = Math.PI / 2;
  noseBase.position.z = 0.25;
  const noseTip = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.12, 8), creamMat);
  noseTip.rotation.x = Math.PI / 2;
  noseTip.position.z = 0.38;

  // Raised circular sky-blue portholes on outward (+X and -X) sides
  const ringGeo = new THREE.CylinderGeometry(0.072, 0.072, 0.05, 8);
  ringGeo.rotateZ(Math.PI / 2);
  const glassGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.06, 8);
  glassGeo.rotateZ(Math.PI / 2);
  for (const side of [-1, 1]) {
    const r = new THREE.Mesh(ringGeo, creamMat);
    r.position.set(side * 0.125, 0.02, 0.06);
    const gl = new THREE.Mesh(glassGeo, portMat);
    gl.position.set(side * 0.132, 0.02, 0.06);
    group.add(r, gl);
  }

  // 3 chunky swept cream tail fins near -Z
  const finGeo = new THREE.BoxGeometry(0.036, 0.19, 0.22);
  for (let i = 0; i < 3; i++) {
    const finPivot = new THREE.Group();
    finPivot.rotation.z = (i * Math.PI * 2) / 3 + Math.PI / 2;
    const fin = new THREE.Mesh(finGeo, creamMat);
    fin.position.set(0, 0.155, -0.17);
    fin.rotation.x = -0.32;
    finPivot.add(fin);
    group.add(finPivot);
  }

  // Dark slate engine bell at -Z
  const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.08, 0.1, 8), slateMat);
  bell.rotation.x = Math.PI / 2;
  bell.position.z = -0.25;

  // Twin-layer flickering thruster flame extending strictly backward along -Z
  const flameGroup = new THREE.Group();
  flameGroup.position.z = -0.29;
  const outerFlame = new THREE.Mesh(
    new THREE.ConeGeometry(0.095, 0.34, 7),
    new THREE.MeshBasicMaterial({ color: 0xff6b2b }),
  );
  outerFlame.rotation.x = -Math.PI / 2;
  outerFlame.position.z = -0.17;
  const innerFlame = new THREE.Mesh(
    new THREE.ConeGeometry(0.055, 0.22, 6),
    new THREE.MeshBasicMaterial({ color: 0xffe566 }),
  );
  innerFlame.rotation.x = -Math.PI / 2;
  innerFlame.position.z = -0.11;
  flameGroup.add(outerFlame, innerFlame);

  // 3 tiny golden 4-point star sparkles trailing behind the flame
  const sparkGeo = new THREE.OctahedronGeometry(0.055, 0);
  const sparkMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
  const sparks: Array<[number, number, number, number]> = [
    [0.14, 0.1, -0.58, 1.0],
    [-0.12, -0.06, -0.68, 0.8],
    [0.06, -0.14, -0.8, 0.65],
  ];
  for (const [sx, sy, sz, sc] of sparks) {
    const s = new THREE.Mesh(sparkGeo, sparkMat);
    s.position.set(sx, sy, sz);
    s.scale.setScalar(sc);
    group.add(s);
  }

  group.add(barrel, noseBase, noseTip, bell, flameGroup);
  return { group, flameGroup };
}

/**
 * Lightweight, transparent-background live 3D low-poly Solterra Globe for the Title Screen.
 * Zero per-frame heap allocations; disposes all WebGL resources cleanly on unmount.
 */
export class LobbyGlobe {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
  private readonly container: HTMLElement;
  private readonly dioramaRoot = new THREE.Group();
  private readonly planetGroup = new THREE.Group();
  private readonly ringGroup = new THREE.Group();
  private readonly rocketGroup: THREE.Group;
  private readonly flameGroup: THREE.Group;
  private readonly cloudLeft: THREE.Group;
  private readonly cloudRight: THREE.Group;
  private orbitAngle = Math.PI * 0.48; // Starts near front-center swooping left-to-right!
  private rafId = 0;
  private lastTs = 0;
  private elapsed = 0;
  private disposed = false;

  constructor(container: HTMLElement) {
    this.container = container;
    const size = Math.max(48, container.clientWidth || 195);

    this.renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(size, size);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute('aria-label', 'Oddbit Solterra 3D Globe');
    container.appendChild(this.renderer.domElement);

    this.camera.position.set(0, 0.35, 7.6);
    this.camera.lookAt(0, 0, 0);

    // Bright matte-satin storybook lighting (no muddy dark shadows)
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x8ad8ea, 1.45));
    const key = new THREE.DirectionalLight(0xfff6e0, 1.65);
    key.position.set(4.5, 5.5, 6.0);
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0xffe6b3, 0.55);
    rim.position.set(-4.0, 2.0, -4.5);
    this.scene.add(rim);

    // Shared materials
    const oceanMat = new THREE.MeshStandardMaterial({
      color: 0x45c5db, roughness: 0.62, metalness: 0.04, flatShading: false,
    });
    const landGreen = new THREE.MeshStandardMaterial({ color: 0x8ad274, roughness: 0.78, flatShading: true });
    const landBevel = new THREE.MeshStandardMaterial({ color: 0x5ea84f, roughness: 0.8, flatShading: true });
    const landSand = new THREE.MeshStandardMaterial({ color: 0xdfb47a, roughness: 0.8, flatShading: true });
    const landSandBevel = new THREE.MeshStandardMaterial({ color: 0xc2955d, roughness: 0.82, flatShading: true });
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.72, flatShading: true });
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xf7e6b7, roughness: 0.72, flatShading: true });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0xe87452, roughness: 0.65, flatShading: true });
    const winMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5 });
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7a4f2b, roughness: 0.9, flatShading: true });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x5ab649, roughness: 0.76, flatShading: true });
    const cloudMat = new THREE.MeshStandardMaterial({ color: 0xfafbfd, roughness: 0.85, flatShading: true });
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0xe9c262, roughness: 0.42, metalness: 0.18, flatShading: true,
    });

    // 1. Smooth matte-satin turquoise ocean sphere
    this.planetGroup.add(new THREE.Mesh(new THREE.SphereGeometry(OCEAN_RADIUS, 32, 24), oceanMat));

    // 2. Four thick, chunky raised low-poly continent plateaus
    this.planetGroup.add(
      buildIslandPlateau(new THREE.Vector3(-0.62, 0.56, 0.56), OCEAN_RADIUS, landGreen, landBevel, [
        [0, 0, 0.42, 0.36], [-0.24, 0.14, 0.28, 0.24], [0.22, -0.1, 0.24, 0.22],
      ]),
      buildIslandPlateau(new THREE.Vector3(0.62, 0.48, 0.62), OCEAN_RADIUS, landGreen, landBevel, [
        [0, 0, 0.44, 0.38], [0.2, 0.16, 0.26, 0.25], [-0.18, -0.16, 0.26, 0.24],
      ]),
      buildIslandPlateau(new THREE.Vector3(0.68, 0.14, -0.72), OCEAN_RADIUS, landGreen, landBevel, [
        [0, 0, 0.46, 0.34], [0.24, -0.12, 0.28, 0.24],
      ]),
      buildIslandPlateau(new THREE.Vector3(-0.56, -0.44, 0.7), OCEAN_RADIUS, landSand, landSandBevel, [
        [0, 0, 0.38, 0.32], [0.18, 0.14, 0.24, 0.22], [-0.16, -0.12, 0.22, 0.2],
      ]),
    );

    // Polar snow caps sunk cleanly into north and south poles
    const capGeo = new THREE.CylinderGeometry(0.46, 0.68, 0.22, 7);
    const northCap = new THREE.Mesh(capGeo, snowMat);
    northCap.position.y = OCEAN_RADIUS - 0.12;
    const southCap = new THREE.Mesh(capGeo, snowMat);
    southCap.position.y = -OCEAN_RADIUS + 0.12;
    southCap.rotation.x = Math.PI;
    this.planetGroup.add(northCap, southCap);

    // 3. Oversized toy cottages & chunky lollipop trees along surface normals
    const cottageDirs: Array<[number, number, number]> = [
      [-0.56, 0.68, 0.48],
      [0.54, 0.62, 0.56],
    ];
    for (const d of cottageDirs) {
      const c = buildToyCottage(wallMat, roofMat, winMat);
      placeOnSphere(c, new THREE.Vector3(...d), OCEAN_RADIUS + 0.11);
      this.planetGroup.add(c);
    }

    const treeDirs: Array<[number, number, number]> = [
      [-0.84, 0.48, 0.34],
      [0.34, 0.72, 0.6],
      [0.78, 0.26, -0.58],
    ];
    for (const d of treeDirs) {
      const t = buildLollipopTree(trunkMat, leafMat);
      placeOnSphere(t, new THREE.Vector3(...d), OCEAN_RADIUS + 0.11);
      this.planetGroup.add(t);
    }

    // 4. Two fluffy low-poly white clouds
    this.cloudLeft = buildCloud(cloudMat);
    this.cloudLeft.position.set(-1.85, -0.15, 0.35);
    this.cloudRight = buildCloud(cloudMat);
    this.cloudRight.position.set(1.75, 1.05, -0.15);

    // 5. Thick matte-gold tilted ring + nose-first toy rocket
    this.ringGroup.rotation.set(0.30, 0, 0.42);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(RING_RADIUS, 0.095, 5, 28), ringMat);
    ring.rotation.x = Math.PI / 2;
    this.ringGroup.add(ring);

    const rocket = buildToyRocket();
    this.rocketGroup = rocket.group;
    this.flameGroup = rocket.flameGroup;
    this.updateRocketTransform();
    this.ringGroup.add(this.rocketGroup);

    this.dioramaRoot.add(this.planetGroup, this.ringGroup, this.cloudLeft, this.cloudRight);
    this.scene.add(this.dioramaRoot);

    this.lastTs = performance.now();
    this.renderer.render(this.scene, this.camera);
    this.rafId = requestAnimationFrame(this.loop);

    // Read-only motion sample helper for automated nose-first orientation checks
    (window as unknown as Record<string, unknown>).__oddbitGlobeSample = () => {
      const worldPos = new THREE.Vector3();
      const worldQuat = new THREE.Quaternion();
      this.rocketGroup.getWorldPosition(worldPos);
      this.rocketGroup.getWorldQuaternion(worldQuat);
      const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(worldQuat).normalize();
      return {
        pos: [worldPos.x, worldPos.y, worldPos.z],
        forward: [forward.x, forward.y, forward.z],
        angle: this.orbitAngle,
      };
    };
  }

  private updateRocketTransform(): void {
    // Decreasing angle sweeps left-to-right across the front face toward upper-right
    this.rocketGroup.position.set(
      Math.cos(this.orbitAngle) * RING_RADIUS,
      0,
      Math.sin(this.orbitAngle) * RING_RADIUS,
    );
    const dx = Math.sin(this.orbitAngle);
    const dz = -Math.cos(this.orbitAngle);
    this.rocketGroup.rotation.set(0, Math.atan2(dx, dz), 0);
  }

  public resize(): void {
    if (this.disposed) return;
    const size = Math.max(48, this.container.clientWidth || 195);
    this.renderer.setSize(size, size);
  }

  private readonly loop = (ts: number): void => {
    if (this.disposed) return;
    const dt = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000));
    this.lastTs = ts;
    this.elapsed += dt;

    this.planetGroup.rotation.y += 0.14 * dt;
    this.dioramaRoot.position.y = Math.sin(this.elapsed * 1.8) * 0.06;

    this.orbitAngle -= 0.75 * dt;
    this.updateRocketTransform();
    this.flameGroup.scale.z = 1.05 + Math.sin(this.elapsed * 26) * 0.2;

    this.cloudLeft.position.y = -0.15 + Math.sin(this.elapsed * 1.2) * 0.06;
    this.cloudRight.position.y = 1.05 + Math.sin(this.elapsed * 1.05 + 1.8) * 0.06;

    this.renderer.render(this.scene, this.camera);
    this.rafId = requestAnimationFrame(this.loop);
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    delete (window as unknown as Record<string, unknown>).__oddbitGlobeSample;
    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
