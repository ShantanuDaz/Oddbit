import * as THREE from 'three';
import { combatVisualConfig } from '../../combat/combatVisualConfig';

export interface RemoteWeaponRig {
  gun: THREE.Group;
  sword: THREE.Group;
  muzzleTip: THREE.Object3D;
}

let sharedMats: {
  gunBody: THREE.MeshStandardMaterial;
  gunTrim: THREE.MeshStandardMaterial;
  gunGlow: THREE.MeshStandardMaterial;
  swordEdge: THREE.MeshStandardMaterial;
} | null = null;

function getSharedWeaponMats() {
  if (!sharedMats) {
    sharedMats = {
      gunBody: new THREE.MeshStandardMaterial({ color: 0xede7db, roughness: 0.34, metalness: 0.22 }),
      gunTrim: new THREE.MeshStandardMaterial({ color: 0x262c38, roughness: 0.4, metalness: 0.65 }),
      gunGlow: new THREE.MeshStandardMaterial({
        color: combatVisualConfig.laser.haloColor,
        emissive: combatVisualConfig.laser.haloColor,
        emissiveIntensity: 1.4,
        roughness: 0.22,
      }),
      swordEdge: new THREE.MeshStandardMaterial({
        color: combatVisualConfig.sword.edgeColor,
        emissive: combatVisualConfig.sword.edgeColor,
        emissiveIntensity: 1.35,
        roughness: 0.2,
      }),
    };
  }
  return sharedMats;
}

/**
 * Builds the exact stylized Space Gun & Energy Sword used by the local Hero,
 * reusing shared cached materials across all remote peers.
 */
export function buildSharedRemoteWeapons(): RemoteWeaponRig {
  const m = getSharedWeaponMats();

  const gun = new THREE.Group();
  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.38, 0.105), m.gunBody);
  receiver.position.set(0, -0.39, 0.025);
  const shroud = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.18, 0.075), m.gunTrim);
  shroud.position.set(0, -0.46, 0.06);
  const coreVent = new THREE.Mesh(new THREE.BoxGeometry(0.112, 0.22, 0.032), m.gunGlow);
  coreVent.position.set(0, -0.42, 0.025);
  const muzzleCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.09, 8), m.gunTrim);
  muzzleCollar.position.set(0, -0.6, 0.025);
  const muzzleRing = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.04, 8), m.gunGlow);
  muzzleRing.position.set(0, -0.65, 0.025);
  const muzzleTip = new THREE.Object3D();
  muzzleTip.position.set(0, -0.69, 0.025);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.14), m.gunTrim);
  grip.position.set(0, -0.26, -0.05);
  grip.rotation.x = 0.22;
  gun.add(receiver, shroud, coreVent, muzzleCollar, muzzleRing, muzzleTip, grip);

  const sword = new THREE.Group();
  const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.2, 6), m.gunTrim);
  hilt.rotation.x = Math.PI * 0.5;
  hilt.position.set(0, -0.25, 0.08);
  const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.038, 0), m.gunGlow);
  pommel.position.set(0, -0.25, -0.02);
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 0.05), m.gunTrim);
  guard.position.set(0, -0.25, 0.18);
  const guardTrim = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.045, 0.02), m.gunGlow);
  guardTrim.position.set(0, -0.25, 0.2);
  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.024, 0.72), m.gunTrim);
  spine.position.set(-0.014, -0.25, 0.56);
  const edge = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.016, 0.78), m.swordEdge);
  edge.position.set(0.02, -0.25, 0.59);
  sword.add(hilt, pommel, guard, guardTrim, spine, edge);

  gun.visible = false;
  sword.visible = true;
  return { gun, sword, muzzleTip };
}
