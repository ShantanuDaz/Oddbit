import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createAdditiveHalo } from '../core/Engine';
import { PALETTE } from '../core/Palette';
import { GeometryCache } from '../graphics/GeometryCache';
import { MaterialLibrary } from '../graphics/MaterialLibrary';

/**
 * Procedural zero-asset architectural pieces for the Home Planet village:
 * - Toy-like Spaceship on a circular landing pad
 * - Cozy cottages with warm terracotta roofs and glowing amber windows
 * - Warm path lanterns
 * - Scenic overlook stargazer telescope
 */
export const VillageBuilder = {
  createLandingPad(): THREE.Group {
    const group = new THREE.Group();
    const stoneMat = MaterialLibrary.getRuinsStoneMaterial();
    const trimMat = MaterialLibrary.getBrushedMetalMaterial('pad-trim', 0x4b5563);
    const glowMat = MaterialLibrary.getFrostedAcrylicMaterial(
      'pad-ring-glow',
      PALETTE.RESONANCE_CYAN,
      PALETTE.RESONANCE_CYAN,
      0.85
    );

    const baseGeo = GeometryCache.getOrCreate(
      'village:pad-base',
      () => new THREE.CylinderGeometry(3.4, 3.65, 0.24, 24)
    );
    const base = new THREE.Mesh(baseGeo, stoneMat);
    base.position.y = 0.12;
    base.receiveShadow = true;
    group.add(base);

    const trimGeo = GeometryCache.getOrCreate(
      'village:pad-trim',
      () => new THREE.TorusGeometry(3.15, 0.08, 6, 28)
    );
    const trim = new THREE.Mesh(trimGeo, trimMat);
    trim.rotation.x = Math.PI * 0.5;
    trim.position.y = 0.25;
    group.add(trim);

    const ringGeo = GeometryCache.getOrCreate(
      'village:pad-ring',
      () => new THREE.RingGeometry(2.35, 2.55, 28)
    );
    ringGeo.rotateX(-Math.PI * 0.5);
    const ring = new THREE.Mesh(ringGeo, glowMat);
    ring.position.y = 0.26;
    group.add(ring);

    return group;
  },

  createSpaceship(): THREE.Group {
    const group = new THREE.Group();
    group.name = 'Spaceship';

    const hullMat = MaterialLibrary.getVinylMaterial('ship-ivory-hull', 0xf2ede4, 0.34);
    const accentMat = MaterialLibrary.getVinylMaterial('ship-terracotta', 0xd96b52, 0.42);
    const metalMat = MaterialLibrary.getBrushedMetalMaterial('ship-metal', 0x3b4454);
    const glassMat = MaterialLibrary.getVisorGlassMaterial('#3ce8dc');
    const thrusterMat = MaterialLibrary.getFrostedAcrylicMaterial(
      'ship-thruster',
      PALETTE.RESONANCE_CYAN,
      PALETTE.RESONANCE_CYAN,
      1.35
    );

    // Rounded toy-like shuttle/saucer hull
    const hullGeo = GeometryCache.getOrCreate('village:ship-hull', () => {
      const g = new THREE.SphereGeometry(1.75, 20, 14);
      g.scale(1.05, 0.46, 1.32);
      return g;
    });
    const hull = new THREE.Mesh(hullGeo, hullMat);
    hull.position.y = 1.15;
    hull.castShadow = true;
    hull.receiveShadow = true;
    group.add(hull);

    // Terracotta equatorial trim band
    const bandGeo = GeometryCache.getOrCreate(
      'village:ship-band',
      () => new THREE.TorusGeometry(1.72, 0.14, 8, 24)
    );
    const band = new THREE.Mesh(bandGeo, accentMat);
    band.rotation.x = Math.PI * 0.5;
    band.scale.set(1.05, 1.3, 0.9);
    band.position.y = 1.12;
    group.add(band);

    // Glass cockpit canopy dome
    const domeGeo = GeometryCache.getOrCreate(
      'village:ship-dome',
      () => new THREE.SphereGeometry(0.92, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55)
    );
    const dome = new THREE.Mesh(domeGeo, glassMat);
    dome.position.set(0, 1.56, 0.28);
    dome.scale.set(0.92, 0.78, 1.1);
    group.add(dome);

    // Dorsal tail fin
    const finGeo = GeometryCache.getOrCreate(
      'village:ship-fin',
      () => new RoundedBoxGeometry(0.18, 0.85, 1.05, 1, 0.05)
    );
    const fin = new THREE.Mesh(finGeo, accentMat);
    fin.position.set(0, 1.82, -1.35);
    fin.rotation.x = -0.3;
    fin.castShadow = true;
    group.add(fin);

    // Side wing stubs + twin rear thruster pods
    const wingGeo = GeometryCache.getOrCreate(
      'village:ship-wing',
      () => new RoundedBoxGeometry(1.4, 0.16, 1.1, 1, 0.06)
    );
    const podGeo = GeometryCache.getOrCreate(
      'village:ship-pod',
      () => new THREE.CylinderGeometry(0.28, 0.34, 0.95, 10)
    );
    const coreGeo = GeometryCache.getOrCreate(
      'village:ship-thruster-core',
      () => new THREE.CylinderGeometry(0.2, 0.2, 0.1, 10)
    );
    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(wingGeo, hullMat);
      wing.position.set(side * 1.65, 0.98, -0.38);
      wing.rotation.z = side * -0.18;
      wing.castShadow = true;
      group.add(wing);

      const pod = new THREE.Mesh(podGeo, metalMat);
      pod.rotation.x = Math.PI * 0.5;
      pod.position.set(side * 1.25, 1.02, -1.62);
      group.add(pod);

      const core = new THREE.Mesh(coreGeo, thrusterMat);
      core.rotation.x = Math.PI * 0.5;
      core.position.set(side * 1.25, 1.02, -2.1);
      group.add(core);
    }

    // 3 landing struts angled down to the pad
    const strutGeo = GeometryCache.getOrCreate(
      'village:ship-strut',
      () => new THREE.CylinderGeometry(0.08, 0.11, 0.92, 6)
    );
    const footGeo = GeometryCache.getOrCreate(
      'village:ship-foot',
      () => new THREE.CylinderGeometry(0.22, 0.26, 0.08, 8)
    );
    const strutCoords: Array<[number, number, number]> = [
      [0, 0.92, 1.45],
      [-1.35, -0.78, -0.9],
      [1.35, -0.78, -0.9],
    ];
    for (const [sx, _unused, sz] of strutCoords) {
      const strut = new THREE.Mesh(strutGeo, metalMat);
      strut.position.set(sx * 0.85, 0.56, sz * 0.85);
      strut.rotation.z = sx * -0.2;
      strut.rotation.x = sz * 0.2;
      group.add(strut);

      const foot = new THREE.Mesh(footGeo, metalMat);
      foot.position.set(sx, 0.26, sz);
      group.add(foot);
    }

    // Soft additive under-glow halo
    const halo = createAdditiveHalo(PALETTE.RESONANCE_CYAN, 0.95, 0.22);
    halo.position.set(0, 0.6, 0);
    halo.scale.set(1.4, 0.35, 1.4);
    group.add(halo);

    return group;
  },

  createCottage(roofColor = 0xc9694f): THREE.Group {
    const group = new THREE.Group();
    const wallMat = MaterialLibrary.getVinylMaterial('cottage-wall', 0xf0e8da, 0.62);
    const roofMat = MaterialLibrary.createVinylMaterial(roofColor, 0.56);
    const woodMat = MaterialLibrary.getWoodMaterial();
    const stoneMat = MaterialLibrary.getRuinsStoneMaterial();
    const windowMat = MaterialLibrary.getFrostedAcrylicMaterial(
      'cottage-window',
      0xffd98a,
      0xffb84d,
      0.85
    );

    const wallGeo = GeometryCache.getOrCreate(
      'village:cottage-wall',
      () => new RoundedBoxGeometry(2.6, 1.75, 2.2, 1, 0.08)
    );
    const wall = new THREE.Mesh(wallGeo, wallMat);
    wall.position.y = 0.87;
    wall.castShadow = true;
    wall.receiveShadow = true;
    group.add(wall);

    const roofGeo = GeometryCache.getOrCreate('village:cottage-roof', () => {
      const g = new THREE.ConeGeometry(2.2, 1.35, 4);
      g.rotateY(Math.PI * 0.25);
      return g;
    });
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.position.y = 2.38;
    roof.scale.set(1.06, 0.92, 0.94);
    roof.castShadow = true;
    group.add(roof);

    // Chimney
    const chimGeo = GeometryCache.getOrCreate(
      'village:cottage-chimney',
      () => new RoundedBoxGeometry(0.42, 0.9, 0.42, 1, 0.04)
    );
    const chimney = new THREE.Mesh(chimGeo, stoneMat);
    chimney.position.set(0.75, 2.52, -0.38);
    chimney.castShadow = true;
    group.add(chimney);

    // Door
    const doorGeo = GeometryCache.getOrCreate(
      'village:cottage-door',
      () => new RoundedBoxGeometry(0.62, 1.05, 0.14, 1, 0.04)
    );
    const door = new THREE.Mesh(doorGeo, woodMat);
    door.position.set(0, 0.52, 1.08);
    group.add(door);

    // Warm glowing front windows
    const winGeo = GeometryCache.getOrCreate(
      'village:cottage-window',
      () => new RoundedBoxGeometry(0.44, 0.44, 0.12, 1, 0.04)
    );
    for (const side of [-1, 1]) {
      const win = new THREE.Mesh(winGeo, windowMat);
      win.position.set(side * 0.82, 1.02, 1.08);
      group.add(win);
    }

    return group;
  },

  createLantern(): THREE.Group {
    const group = new THREE.Group();
    const postMat = MaterialLibrary.getWoodMaterial();
    const glowMat = MaterialLibrary.getFrostedAcrylicMaterial(
      'lantern-glow',
      0xffebb0,
      0xffc65c,
      1.15
    );

    const postGeo = GeometryCache.getOrCreate(
      'village:lantern-post',
      () => new THREE.CylinderGeometry(0.06, 0.09, 1.55, 6)
    );
    const post = new THREE.Mesh(postGeo, postMat);
    post.position.y = 0.77;
    post.castShadow = true;
    group.add(post);

    const armGeo = GeometryCache.getOrCreate(
      'village:lantern-arm',
      () => new THREE.BoxGeometry(0.42, 0.07, 0.07)
    );
    const arm = new THREE.Mesh(armGeo, postMat);
    arm.position.set(0.18, 1.48, 0);
    group.add(arm);

    const lampGeo = GeometryCache.getOrCreate(
      'village:lantern-lamp',
      () => new THREE.OctahedronGeometry(0.14, 0)
    );
    const lamp = new THREE.Mesh(lampGeo, glowMat);
    lamp.position.set(0.36, 1.32, 0);
    group.add(lamp);

    return group;
  },

  createTelescope(): THREE.Group {
    const group = new THREE.Group();
    const brassMat = MaterialLibrary.getBrassMaterial();
    const woodMat = MaterialLibrary.getWoodMaterial();
    const lensMat = MaterialLibrary.getVisorGlassMaterial('#2ee6d6');

    const legGeo = GeometryCache.getOrCreate(
      'village:tele-leg',
      () => new THREE.CylinderGeometry(0.04, 0.05, 1.15, 6)
    );
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const leg = new THREE.Mesh(legGeo, woodMat);
      leg.position.set(Math.cos(a) * 0.24, 0.52, Math.sin(a) * 0.24);
      leg.rotation.z = -Math.cos(a) * 0.28;
      leg.rotation.x = Math.sin(a) * 0.28;
      group.add(leg);
    }

    const tubeGeo = GeometryCache.getOrCreate(
      'village:tele-tube',
      () => new THREE.CylinderGeometry(0.11, 0.075, 1.05, 10)
    );
    const tube = new THREE.Mesh(tubeGeo, brassMat);
    tube.position.set(0, 1.15, 0);
    tube.rotation.x = 1.18;
    tube.castShadow = true;
    group.add(tube);

    const lensGeo = GeometryCache.getOrCreate(
      'village:tele-lens',
      () => new THREE.CylinderGeometry(0.1, 0.1, 0.06, 10)
    );
    const lens = new THREE.Mesh(lensGeo, lensMat);
    lens.position.set(0, 1.36, 0.48);
    lens.rotation.x = 1.18;
    group.add(lens);

    return group;
  },
};
