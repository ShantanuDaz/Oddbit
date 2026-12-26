import * as THREE from 'three';
import type { SolidCollider } from '../../../../core/Physics';
import { ProceduralTextures } from '../../../../graphics/ProceduralTextures';
import type { BuiltInteriorRoom, InteriorDefinition } from '../../../world/InteriorLoader';

export interface HeroHomeActions {
  onRestAndCycleTime: () => void;
  onOpenCustomizer: () => void;
  onInspectSouvenirs: () => void;
  onExitHome: () => void;
}

/**
 * Builds the cozy, sunlit 14m × 11m studio-loft pocket interior for Hero's Terrace Home.
 * Includes warm teak flooring, cream textured plaster walls, panoramic morning window
 * with diagonal sunbeams, woven pastel rug, bed, wardrobe mirror, trophy shelf, and front door.
 */
export function createHeroHomeInteriorDefinition(
  exitPosition: { x: number; y: number; z: number; yaw?: number },
  actions: HeroHomeActions,
): InteriorDefinition {
  return {
    id: 'hero-home',
    name: "Hero's Terrace Home",
    exitPosition,
    spawnPosition: { x: 0, y: 0.05, z: 3.4, yaw: Math.PI },
    floorY: 0,
    buildRoom: (): BuiltInteriorRoom => {
      const group = new THREE.Group();
      group.name = 'interior_hero_home';

      const W = 14;
      const D = 11;
      const H = 5.0;
      const halfW = W * 0.5;
      const halfD = D * 0.5;

      const plasterBump = ProceduralTextures.getPlasterGrainTexture();
      const floorMat = new THREE.MeshStandardMaterial({
        map: ProceduralTextures.getWoodPlankTexture(),
        roughness: 0.68,
        metalness: 0.04,
      });
      const wallMat = new THREE.MeshStandardMaterial({
        color: 0xfbf3e4,
        roughness: 0.88,
        bumpMap: plasterBump,
        bumpScale: 0.025,
      });
      const trimMat = new THREE.MeshStandardMaterial({ color: 0x8c623d, roughness: 0.7 });
      const tealMat = new THREE.MeshStandardMaterial({ color: 0x45b7c4, roughness: 0.75 });
      const coralMat = new THREE.MeshStandardMaterial({ color: 0xf28b73, roughness: 0.82 });
      const creamFabric = new THREE.MeshStandardMaterial({ color: 0xfff8ed, roughness: 0.92 });
      const brassMat = new THREE.MeshStandardMaterial({ color: 0xe3b85d, metalness: 0.65, roughness: 0.28 });

      // Floor + ceiling
      const floor = new THREE.Mesh(new THREE.BoxGeometry(W, 0.25, D), floorMat);
      floor.position.y = -0.125;
      floor.receiveShadow = true;
      group.add(floor);

      // 4 perimeter walls
      const backWall = new THREE.Mesh(new THREE.BoxGeometry(W + 0.4, H, 0.3), wallMat);
      backWall.position.set(0, H * 0.5, -halfD);
      backWall.receiveShadow = true;
      group.add(backWall);

      const frontWall = new THREE.Mesh(new THREE.BoxGeometry(W + 0.4, H, 0.3), wallMat);
      frontWall.position.set(0, H * 0.5, halfD);
      group.add(frontWall);

      const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.3, H, D), wallMat);
      leftWall.position.set(-halfW, H * 0.5, 0);
      leftWall.receiveShadow = true;
      group.add(leftWall);

      const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.3, H, D), wallMat);
      rightWall.position.set(halfW, H * 0.5, 0);
      rightWall.receiveShadow = true;
      group.add(rightWall);

      // Large panoramic window on back wall with sunlit sky backing
      const winSky = new THREE.Mesh(
        new THREE.PlaneGeometry(5.6, 2.7),
        new THREE.MeshBasicMaterial({ color: 0x9be2ff }),
      );
      winSky.position.set(0, 2.75, -halfD + 0.17);
      group.add(winSky);

      const winFrame = new THREE.Mesh(new THREE.BoxGeometry(5.9, 0.18, 0.24), trimMat);
      winFrame.position.set(0, 1.38, -halfD + 0.18);
      group.add(winFrame);
      const winTop = winFrame.clone();
      winTop.position.y = 4.12;
      group.add(winTop);

      // Diagonal morning sunbeam pouring from window across the rug
      const beamMat = new THREE.MeshBasicMaterial({
        map: ProceduralTextures.getSunbeamTexture(),
        color: 0xffe8b0,
        transparent: true,
        opacity: 0.26,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const beam = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 7.2), beamMat);
      beam.position.set(0, 2.1, -2.6);
      beam.rotation.x = 0.62;
      group.add(beam);

      // Woven pastel rug
      const rug = new THREE.Mesh(
        new THREE.BoxGeometry(6.2, 0.04, 4.2),
        new THREE.MeshStandardMaterial({ color: 0xf4d8b5, roughness: 0.95 }),
      );
      rug.position.set(0, 0.02, -0.3);
      rug.receiveShadow = true;
      group.add(rug);
      const rugStripe = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.045, 0.6), tealMat);
      rugStripe.position.set(0, 0.022, -0.3);
      group.add(rugStripe);

      // === Station 1: Cozy Bed (West side) ===
      const bedX = -4.5;
      const bedZ = -2.8;
      const bedFrame = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.45, 3.6), trimMat);
      bedFrame.position.set(bedX, 0.225, bedZ);
      bedFrame.castShadow = true;
      group.add(bedFrame);

      const mattress = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.32, 3.35), creamFabric);
      mattress.position.set(bedX, 0.56, bedZ);
      group.add(mattress);

      const blanket = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.36, 2.1), coralMat);
      blanket.position.set(bedX, 0.58, bedZ + 0.62);
      group.add(blanket);

      const pillow = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.22, 0.65), creamFabric);
      pillow.position.set(bedX, 0.8, bedZ - 1.15);
      group.add(pillow);

      // Glowing desk lamp on nightstand
      const lampStand = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.72, 10), trimMat);
      lampStand.position.set(-2.35, 0.36, -4.35);
      group.add(lampStand);
      const lampShade = new THREE.Mesh(
        new THREE.ConeGeometry(0.32, 0.36, 12),
        new THREE.MeshStandardMaterial({
          color: 0xffe29a,
          emissive: 0xffc15e,
          emissiveIntensity: 1.2,
        }),
      );
      lampShade.position.set(-2.35, 0.92, -4.35);
      group.add(lampShade);

      // === Station 2: Wardrobe Mirror (East wall) ===
      const mirrorX = 5.9;
      const mirrorZ = 1.6;
      const wardrobeFrame = new THREE.Mesh(new THREE.BoxGeometry(0.7, 2.9, 2.2), trimMat);
      wardrobeFrame.position.set(mirrorX, 1.45, mirrorZ);
      wardrobeFrame.castShadow = true;
      group.add(wardrobeFrame);

      const mirrorGlass = new THREE.Mesh(
        new THREE.PlaneGeometry(1.7, 2.3),
        new THREE.MeshStandardMaterial({
          color: 0xcff4ff,
          emissive: 0x5ab9d4,
          emissiveIntensity: 0.25,
          metalness: 0.75,
          roughness: 0.08,
        }),
      );
      mirrorGlass.rotation.y = -Math.PI / 2;
      mirrorGlass.position.set(mirrorX - 0.37, 1.5, mirrorZ);
      group.add(mirrorGlass);

      // === Station 3: Souvenir Trophy Shelf (East-North corner) ===
      const shelfX = 4.6;
      const shelfZ = -4.25;
      const shelfBase = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.15, 0.9), trimMat);
      shelfBase.position.set(shelfX, 0.575, shelfZ);
      shelfBase.castShadow = true;
      group.add(shelfBase);

      // 5 glowing souvenir pedestals (center = spinning miniature Solterra Anchor-Globe!)
      const globeGroup = new THREE.Group();
      globeGroup.position.set(shelfX, 1.72, shelfZ);
      const globe = new THREE.Mesh(
        new THREE.SphereGeometry(0.34, 16, 14),
        new THREE.MeshStandardMaterial({
          color: 0x22b8cf,
          emissive: 0x168ea8,
          emissiveIntensity: 0.45,
          roughness: 0.25,
        }),
      );
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.03, 6, 24), brassMat);
      ring.rotation.x = 1.1;
      globeGroup.add(globe, ring);
      group.add(globeGroup);

      const slotMat = new THREE.MeshStandardMaterial({
        color: 0x72efdd,
        emissive: 0x22b8cf,
        emissiveIntensity: 0.55,
        roughness: 0.3,
      });
      for (const ox of [-1.4, -0.7, 0.7, 1.4]) {
        const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.14, 12), slotMat);
        ped.position.set(shelfX + ox, 1.24, shelfZ);
        group.add(ped);
      }

      // Potted plant & framed wall art for cozy warmth
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.24, 0.58, 10), coralMat);
      pot.position.set(-5.8, 0.29, 3.8);
      group.add(pot);
      const foliage = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.52, 0),
        new THREE.MeshStandardMaterial({ color: 0x5ca96c, roughness: 0.85 }),
      );
      foliage.position.set(-5.8, 0.96, 3.8);
      group.add(foliage);

      const artFrame = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.3, 1.8), brassMat);
      artFrame.position.set(-halfW + 0.18, 2.7, 0.4);
      group.add(artFrame);
      const artCanvas = new THREE.Mesh(
        new THREE.PlaneGeometry(1.58, 1.08),
        new THREE.MeshBasicMaterial({ color: 0xffc07a }),
      );
      artCanvas.rotation.y = Math.PI / 2;
      artCanvas.position.set(-halfW + 0.24, 2.7, 0.4);
      group.add(artCanvas);

      // === Glowing Front Door (South wall) ===
      const door = new THREE.Mesh(
        new THREE.BoxGeometry(1.7, 2.7, 0.18),
        new THREE.MeshStandardMaterial({
          color: 0xffd27a,
          emissive: 0xffb347,
          emissiveIntensity: 0.45,
          roughness: 0.45,
        }),
      );
      door.position.set(0, 1.35, halfD - 0.18);
      group.add(door);

      // Perimeter solid wall colliders
      const colliders: SolidCollider[] = [
        { kind: 'box', x: 0, z: -halfD, halfW: halfW + 0.5, halfD: 0.4, rotY: 0, minY: -1, maxY: H },
        { kind: 'box', x: 0, z: halfD, halfW: halfW + 0.5, halfD: 0.4, rotY: 0, minY: -1, maxY: H },
        { kind: 'box', x: -halfW, z: 0, halfW: 0.4, halfD: halfD + 0.5, rotY: 0, minY: -1, maxY: H },
        { kind: 'box', x: halfW, z: 0, halfW: 0.4, halfD: halfD + 0.5, rotY: 0, minY: -1, maxY: H },
        // Furniture colliders
        { kind: 'box', x: bedX, z: bedZ, halfW: 1.45, halfD: 1.85, rotY: 0, minY: -1, maxY: 1.8 },
        { kind: 'box', x: shelfX, z: shelfZ, halfW: 1.95, halfD: 0.55, rotY: 0, minY: -1, maxY: 2.0 },
      ];

      return {
        group,
        colliders,
        interactPoints: [
          {
            x: bedX,
            y: 0,
            z: bedZ + 2.3,
            radius: 2.6,
            label: 'Rest & Change Time of Day (E)',
            onInteract: () => actions.onRestAndCycleTime(),
          },
          {
            x: mirrorX - 1.5,
            y: 0,
            z: mirrorZ,
            radius: 2.5,
            label: 'Customize Outfit (E)',
            onInteract: () => actions.onOpenCustomizer(),
          },
          {
            x: shelfX,
            y: 0,
            z: shelfZ + 1.4,
            radius: 2.5,
            label: 'Inspect Souvenirs (E)',
            onInteract: () => actions.onInspectSouvenirs(),
          },
          {
            x: 0,
            y: 0,
            z: halfD - 1.2,
            radius: 2.6,
            label: 'Step Outside to Terrace Lane (E)',
            onInteract: () => actions.onExitHome(),
          },
        ],
        onUpdate: (dt: number) => {
          globeGroup.rotation.y += dt * 0.9;
        },
      };
    },
  };
}
