import * as THREE from 'three';
import { EventBus } from '../../../core/EventBus';
import type { LevelDefinition } from '../../../core/types';
import { Bird } from '../../../entities/Bird';
import { NPC } from '../../../entities/NPC';
import { SOLTERRA_BIOME } from '../biomes';
import type { LoadedLevel } from '../../world/LoreTablet';
import { createHeroHomeInteriorDefinition } from './interiors/heroHome.interior';
import { buildE1SolDowntown } from './sectors/e1-sol-downtown/builder';
import { E1_PLAY_RADIUS, E1_WATER_Y, getE1Height } from './sectors/e1-sol-downtown/terrain';

const HARBOR_GULL_PALETTE = [0xf4f6f8, 0xdbe6ef, 0x2de6e2, 0xf2c144];

/**
 * Active Solterra vertical slice (`Pass A`):
 * Boots directly into blueprint-driven Sector `E1: Sol Downtown` with
 * enterable `Hero's Terrace Home` pocket interior and 2.5D Atlas sync.
 */
export const solterraE1Config: LevelDefinition = {
  id: '00_home_planet',
  regionId: '01_europe',
  name: 'Solterra',
  subtitle: 'E1 · Sol Downtown',
  biome: {
    ...SOLTERRA_BIOME,
    fogNear: 135,
    fogFar: 340,
    sunColor: 0xffe1b0,
    hemiSky: 0x5c85b8,
    hemiGround: 0x3a556e,
  },
  // Spawn on Sunbeam Boulevard / Clockwork Ave looking North toward Fountain Square & Hero's Terrace Home
  spawn: { x: 0, y: 0.08, z: 34 },
  weather: 'sunlit',
  fullyExplored: true,
  platforms: [
    {
      id: 'e1-ground',
      x: 0,
      y: 0,
      z: 0,
      width: 280,
      height: 1,
      depth: 240,
      color: 0x7cb86e,
      trimColor: 0xeed9a6,
    },
  ],
  bridges: [],
  walkableZones: [{ kind: 'circle', x: 0, z: 0, radius: E1_PLAY_RADIUS }],
  props: [],
  wildlife: [],
  collectibles: [],
  tablets: [],
  npcs: [
    {
      id: 'npc-kip-e1',
      name: 'Kip',
      role: 'Downtown Guide',
      x: 11,
      y: 0.18,
      z: 16,
      rotationY: -2.4,
      cloakColor: '#1BA8B8',
      accentColor: '#F2C144',
      lines: [
        'Welcome to Sol Downtown! Fountain Square is right ahead, Lantern Alley glows to the east, and your Terrace Home sits up on the NW rise!',
        'Try the Turquoise Jump Pad in Lantern Alley to bounce onto the rooftops for sunset views.',
      ],
    },
    {
      id: 'npc-patch9-e1',
      name: 'Patch-9',
      role: 'Gear Workshop Tinker',
      x: 17,
      y: 0.18,
      z: -16,
      rotationY: -1.1,
      cloakColor: '#E57A35',
      accentColor: '#2DE6E2',
      lines: [
        'Hey neighbor! I’m calibrating the blueprint replicators inside the Gear Workshop right now — doors open soon!',
        'In the meantime, press E at your Terrace Home up on Terrace Lane to step inside your cozy loft!',
      ],
    },
  ],
  landmarks: [
    { id: 'lm-fountain', label: 'Fountain Square', kind: 'spawn', x: 0, z: 0 },
    { id: 'lm-market', label: 'Sunbeam Boulevard', kind: 'house', x: -16, z: 0 },
    { id: 'lm-city', label: 'Lantern Alley', kind: 'house', x: 54, z: 0 },
    { id: 'lm-home', label: "Hero's Terrace Home", kind: 'house', x: -62, z: -55 },
    { id: 'lm-workshop', label: "Patch-9's Gear Workshop", kind: 'house', x: 19, z: -22 },
    { id: 'lm-vehicle-bay', label: 'City Vehicle Bay', kind: 'ship', x: 96, z: 52 },
  ],
};

export function buildSolterraE1(def: LevelDefinition, parent: THREE.Group): LoadedLevel {
  const windUniform = { value: 0 };
  const heroPosUniform = { value: new THREE.Vector3() };

  const e1 = buildE1SolDowntown(parent, windUniform);

  // NPCs positioned cleanly on sidewalks
  const npcs = (def.npcs ?? []).map((n) => {
    const npc = new NPC({ ...n, y: getE1Height(n.x, n.z) });
    parent.add(npc.group, npc.shadow);
    e1.colliders.push({
      kind: 'cylinder',
      x: n.x,
      z: n.z,
      radius: 0.55,
      minY: getE1Height(n.x, n.z) - 1,
      maxY: getE1Height(n.x, n.z) + 2.2,
    });
    return npc;
  });

  // Grounded neighborhood flock perched around Fountain Square & nearby sidewalks
  const birdSpots: ReadonlyArray<{ x: number; z: number; y: number }> = [
    // Spawn sidewalks right in view of the player
    { x: -10.2, z: 29.5, y: 0.18 },
    { x: 10.2, z: 27.5, y: 0.18 },
    { x: -10.8, z: 24.5, y: 0.18 },
    { x: 10.8, z: 22.8, y: 0.18 },
    // Fountain Square plaza apron (clear of the 10.5m fountain basin)
    { x: -13.5, z: 7.5, y: 0.08 },
    { x: 13.8, z: 6.2, y: 0.08 },
    { x: -12.5, z: -10.0, y: 0.08 },
    { x: 12.8, z: -9.5, y: 0.08 },
    // Sunbeam Boulevard open sidewalks
    { x: -26.5, z: 10.5, y: 0.18 },
    { x: 26.5, z: -10.5, y: 0.18 },
  ];
  const birds: Bird[] = birdSpots.map((spot, i) => {
    const by = Math.max(spot.y, getE1Height(spot.x, spot.z));
    const bird = new Bird(
      spot.x,
      by,
      spot.z,
      HARBOR_GULL_PALETTE[i % HARBOR_GULL_PALETTE.length],
      false,
      i,
    );
    parent.add(bird.group, bird.shadow);
    return bird;
  });

  // Register Hero's Terrace Home pocket interior
  const heroHomeInterior = createHeroHomeInteriorDefinition(
    {
      x: e1.heroHomeDoorPos.x,
      y: e1.heroHomeDoorPos.y + 0.08,
      z: e1.heroHomeDoorPos.z + 1.4,
      yaw: 0,
    },
    {
      onRestAndCycleTime: () => {
        EventBus.emit('HERO_DAMAGED', { hp: 5, maxHp: 5 });
        EventBus.emit('TIME_OF_DAY_CYCLE');
        EventBus.emit('TOAST_SHOW', { text: 'Rested! Time of day shifted outside', durationMs: 2400 });
      },
      onOpenCustomizer: () => {
        EventBus.emit('OPEN_CUSTOMIZER');
      },
      onInspectSouvenirs: () => {
        EventBus.emit('TOAST_SHOW', {
          text: 'Solterra Anchor-Globe (1/5) · 4 Future Planet Souvenir slots empty',
          durationMs: 2800,
        });
      },
      onExitHome: () => {
        EventBus.emit('EXIT_INTERIOR');
      },
    },
  );

  // Dummy hidden exit portal
  const portalGroup = new THREE.Group();
  portalGroup.visible = false;
  const dummyMat = new THREE.MeshStandardMaterial({ color: 0x2de6e2 });
  const dummyCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.1), dummyMat);
  parent.add(portalGroup);

  return {
    platforms: [],
    platformMeshes: e1.solidTargets,
    walkableZones: [{ kind: 'circle', x: 0, z: 0, radius: E1_PLAY_RADIUS }],
    targets: [],
    wildlife: [],
    birds,
    npcs,
    collectibles: [],
    tablets: [],
    symmetryPlates: [],
    crystals: [],
    exitPortal: {
      x: 0,
      y: 0,
      z: -999,
      unlocked: false,
      group: portalGroup,
      ringMat: dummyMat,
      coreMesh: dummyCore,
    },
    windUniform,
    heroPosUniform,
    terrainHeightFn: getE1Height,
    openPlanetRadius: E1_PLAY_RADIUS,
    colliders: e1.colliders,
    waterY: E1_WATER_Y,
    maxWadeDepth: 0.25,
    toys: e1.toys,
    lampMats: e1.lampMats,
    worldOriginOffset: e1.worldOriginOffset,
    interiors: [heroHomeInterior],
    interactPoints: [
      {
        x: e1.heroHomeDoorPos.x,
        y: e1.heroHomeDoorPos.y,
        z: e1.heroHomeDoorPos.z,
        radius: 3.2,
        label: "Enter Hero's Terrace Home (E)",
        onInteract: (audio) => {
          audio.playShardPickup();
          EventBus.emit('ENTER_INTERIOR', { interiorId: 'hero-home' });
        },
      },
      {
        x: e1.gearWorkshopDoorPos.x,
        y: e1.gearWorkshopDoorPos.y,
        z: e1.gearWorkshopDoorPos.z,
        radius: 3.2,
        label: "Patch-9's Gear Workshop (E)",
        onInteract: (audio) => {
          audio.playShardPickup();
          EventBus.emit('TOAST_SHOW', {
            text: 'Patch-9 is tuning the workshop — opening soon!',
            durationMs: 2400,
          });
        },
      },
      {
        x: e1.skyRailArcadeDoorPos.x,
        y: e1.skyRailArcadeDoorPos.y,
        z: e1.skyRailArcadeDoorPos.z,
        radius: 3.6,
        label: 'Enter Sky-Rail Rush (E)',
        onInteract: (audio) => {
          audio.playSunbitChime(3);
          EventBus.emit('SKYRAIL_OPEN');
        },
      },
    ],
    onVisualUpdate: (_dt, elapsed, nightFactor) => {
      // Animate sunbeam shafts & grass tuft sway cleanly with time of day
      e1.sunbeams.update(elapsed, nightFactor);
      e1.dressing.grassUniform.value = elapsed;

      // Brighten streetlamp additive halos smoothly from Morning -> Sunset -> Night
      const haloOpacity = 0.24 + nightFactor * 0.52;
      for (let i = 0; i < e1.dressing.lampHaloMats.length; i++) {
        e1.dressing.lampHaloMats[i].opacity = haloOpacity;
      }

      // Animate Sunbeam Fountain mist sparkles (zero allocations)
      const mist = e1.fountain.mistParticles;
      for (let i = 0; i < mist.length; i++) {
        const m = mist[i];
        const cycle = (elapsed * 1.1 + (m.userData.phase as number)) % 1;
        const r = cycle * 2.2;
        const a = m.userData.angle as number;
        m.position.set(Math.cos(a) * r, 4.4 - cycle * cycle * 3.1 + Math.sin(cycle * Math.PI) * 0.85, Math.sin(a) * r);
        m.scale.setScalar(1.0 - cycle * 0.55);
      }

      // Update collectible Sunbit coins (zero allocations)
      e1.sunbits.update(elapsed, heroPosUniform.value);

      // Gentle pulse on doorway beacons
      e1.heroHomeBeaconMat.emissiveIntensity = 1.15 + Math.sin(elapsed * 2.8) * 0.35;
      e1.skyRailBeaconMat.emissiveIntensity = 1.25 + Math.sin(elapsed * 3.6) * 0.45;
    },
  };
}
