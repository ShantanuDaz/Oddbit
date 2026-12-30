import * as THREE from 'three';

export interface JetpackRig {
  group: THREE.Group;
  leftFlame: THREE.Group;
  rightFlame: THREE.Group;
  leftNozzle: THREE.Object3D;
  rightNozzle: THREE.Object3D;
  nozzleMat: THREE.MeshStandardMaterial;
  outerFlameMat: THREE.MeshBasicMaterial;
  dispose: () => void;
}

/**
 * Compact pastel-ceramic & brass twin-thruster jetpack with sculpted additive flame cones.
 * Shared between playable Hero and Character Studio preview turntable.
 */
export function buildJetpackGroup(): JetpackRig {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(res: T): T => {
    disposables.push(res);
    return res;
  };

  const pack = new THREE.Group();
  pack.name = 'hero_jetpack';
  pack.position.set(0, 0.21, -0.2);

  const hullMat = track(
    new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 0.34, metalness: 0.16 }),
  );
  const trimMat = track(
    new THREE.MeshStandardMaterial({ color: 0xd9a84e, roughness: 0.32, metalness: 0.65 }),
  );
  const darkMat = track(
    new THREE.MeshStandardMaterial({ color: 0x354252, roughness: 0.44, metalness: 0.45 }),
  );
  const nozzleMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x2ee6d6,
      emissive: 0x2ee6d6,
      emissiveIntensity: 0.85,
      roughness: 0.2,
    }),
  );

  // Rounded pastel ceramic center housing
  const core = new THREE.Mesh(track(new THREE.BoxGeometry(0.22, 0.24, 0.1)), hullMat);
  core.castShadow = true;
  pack.add(core);
  const band = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 0.042, 0.11)), trimMat);
  band.position.y = 0.03;
  pack.add(band);

  const podGeo = track(new THREE.CylinderGeometry(0.056, 0.068, 0.27, 12));
  const capGeo = track(new THREE.SphereGeometry(0.056, 10, 8));
  const nozzleGeo = track(new THREE.CylinderGeometry(0.052, 0.042, 0.06, 12));

  // Bold layered flame cones anchored at y = 0 (nozzle tip) extending straight down along -Y
  const outerFlameGeo = track(new THREE.ConeGeometry(0.11, 0.68, 12));
  outerFlameGeo.rotateX(Math.PI);
  outerFlameGeo.translate(0, -0.34, 0);
  const outerFlameMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xff6b2b,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );

  const innerFlameGeo = track(new THREE.ConeGeometry(0.06, 0.44, 10));
  innerFlameGeo.rotateX(Math.PI);
  innerFlameGeo.translate(0, -0.22, 0);
  const innerFlameMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xfff3b0,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );

  let leftFlame!: THREE.Group;
  let rightFlame!: THREE.Group;
  let leftNozzle!: THREE.Object3D;
  let rightNozzle!: THREE.Object3D;

  for (const side of [-1, 1]) {
    const x = side * 0.125;
    const pod = new THREE.Mesh(podGeo, darkMat);
    pod.position.set(x, -0.01, -0.02);
    pod.castShadow = true;
    pack.add(pod);

    const cap = new THREE.Mesh(capGeo, hullMat);
    cap.position.set(x, 0.125, -0.02);
    pack.add(cap);

    const collar = new THREE.Mesh(track(new THREE.TorusGeometry(0.06, 0.012, 6, 14)), trimMat);
    collar.rotation.x = Math.PI * 0.5;
    collar.position.set(x, -0.08, -0.02);
    pack.add(collar);

    const nozzle = new THREE.Mesh(nozzleGeo, nozzleMat);
    nozzle.position.set(x, -0.165, -0.02);
    pack.add(nozzle);

    const nozzleTip = new THREE.Object3D();
    nozzleTip.position.set(x, -0.195, -0.02);
    pack.add(nozzleTip);

    const flameGroup = new THREE.Group();
    flameGroup.position.set(x, -0.195, -0.02);
    flameGroup.add(
      new THREE.Mesh(outerFlameGeo, outerFlameMat),
      new THREE.Mesh(innerFlameGeo, innerFlameMat),
    );
    flameGroup.scale.setScalar(0.001);
    flameGroup.visible = false;
    pack.add(flameGroup);

    if (side < 0) {
      leftFlame = flameGroup;
      leftNozzle = nozzleTip;
    } else {
      rightFlame = flameGroup;
      rightNozzle = nozzleTip;
    }
  }

  return {
    group: pack,
    leftFlame,
    rightFlame,
    leftNozzle,
    rightNozzle,
    nozzleMat,
    outerFlameMat,
    dispose: () => {
      for (let i = 0; i < disposables.length; i++) disposables[i].dispose();
    },
  };
}
