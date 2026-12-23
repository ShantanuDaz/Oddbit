import { PALETTE } from '../../../core/Palette';
import type { LevelDefinition } from '../../../core/types';
import { SOLTERRA_BIOME } from '../biomes';
import { SOLTERRA_POIS } from './planet.terrain';

/**
 * Solterra (`00_home_planet`) — Landing District: Beacon Bay
 * Sun-drenched coastal techno-utopia (`240×240`) with Launchpad Zero, Horizon Promenade,
 * Gear-Yard & Holo-Arena, Old-Earth Relic Garden, Bot-Dock Pier, and Skyglass Observatory.
 */
export const homePlanetConfig: LevelDefinition = {
  id: '00_home_planet',
  regionId: '01_europe',
  name: 'Solterra',
  subtitle: 'Beacon Bay · 240×240',
  biome: SOLTERRA_BIOME,
  spawn: { x: -24.5, y: 0.05, z: 6.5 },
  weather: 'sunlit',
  platforms: [
    // Logical map bounds (rendered continuously via solterraTerrainSpec)
    {
      id: 'solterra-surface',
      x: 0,
      y: 0,
      z: 0,
      width: 196,
      height: 1,
      depth: 196,
      color: PALETTE.LIMESTONE_TOP,
      trimColor: PALETTE.GRASS_BASE,
    },
  ],
  bridges: [],
  walkableZones: [{ kind: 'circle', x: 0, z: 0, radius: 94 }],
  props: [],
  enemies: [
    // 2 Holo-Training Drones inside the Gear-Yard Arena
    { id: 'holo-drone-1', x: -29.5, y: -0.35, z: -26.0, patrolRadius: 4.5 },
    { id: 'holo-drone-2', x: -22.5, y: -0.35, z: -22.0, patrolRadius: 4.5 },
    // 3 Glitchy Sweeper-Bots down at the Bot-Dock Pier
    { id: 'sweeper-bot-1', x: -2.2, y: 0.25, z: 42.0, patrolRadius: 3.0 },
    { id: 'sweeper-bot-2', x: 2.2, y: 0.25, z: 46.5, patrolRadius: 3.0 },
    { id: 'sweeper-bot-3', x: 0.0, y: 0.25, z: 51.0, patrolRadius: 3.0 },
  ],
  wildlife: [
    // Playful Robo-Corgis & coastal critters roaming the lawns
    { id: 'sol-corgi-1', kind: 'fox', x: 8, y: 0, z: 6 },
    { id: 'sol-corgi-2', kind: 'fox', x: -12, y: 0, z: 2 },
    { id: 'sol-corgi-3', kind: 'fox', x: 26, y: 0, z: 12 },
    { id: 'sol-corgi-4', kind: 'fox', x: -14, y: 0, z: -18 },
    { id: 'sol-corgi-5', kind: 'fox', x: 18, y: 0, z: -16 },
    { id: 'sol-deer-1', kind: 'deer', x: 46, y: 0, z: -6 },
    { id: 'sol-deer-2', kind: 'deer', x: -46, y: 0, z: -18 },
    { id: 'sol-deer-3', kind: 'deer', x: 22, y: 0, z: -38 },
    { id: 'sol-deer-4', kind: 'deer', x: -40, y: 0, z: 16 },
  ],
  collectibles: [
    // 5 Golden Horizon Badges hidden across Beacon Bay
    { id: 'badge-bot-dock', kind: 'shard', x: 6.2, y: 2.0, z: 47.0 },
    { id: 'badge-promenade', kind: 'shard', x: 0.0, y: 1.5, z: -13.5 },
    { id: 'badge-relic-garden', kind: 'shard', x: 34.0, y: 1.6, z: 13.5 },
    { id: 'badge-observatory', kind: 'shard', x: 38.0, y: 10.6, z: -33.0 },
    { id: 'badge-gear-yard', kind: 'shard', x: -26.0, y: 1.4, z: -33.5 },
  ],
  tablets: [
    {
      id: 'plaque-cone',
      x: 29.0,
      y: 0.35,
      z: 3.0,
      title: 'Ancient Ceremonial Wizard Hat',
      lines: [
        'Circa 21st Century Earth. Recovered from a subterranean road-vault.',
        'Historians agree only the bravest traffic-mages wore this luminous orange crown.',
      ],
    },
    {
      id: 'plaque-keyboard',
      x: 39.0,
      y: 0.35,
      z: 3.0,
      title: 'Primitive Musical Piano',
      lines: [
        'A flat obsidian board covered in 104 tiny square tiles.',
        'Scholars believe the ancients tapped it rhythmically to summon cats through the ether.',
      ],
    },
    {
      id: 'plaque-earbuds',
      x: 29.0,
      y: 0.35,
      z: 13.0,
      title: 'Ancient Ritual Knot',
      lines: [
        'Two delicate white cords joined in a mathematically impossible tangle.',
        'Status: Never successfully untied in over 300 years of study.',
      ],
    },
    {
      id: 'zero-signal-terminal',
      x: 42.5,
      y: 8.6,
      z: -48.5,
      title: 'Zero-Signal Recording',
      lines: [
        'CLASSIFIED — SKYGLASS OBSERVATORY ROOFTOP ARCHIVE.',
        'The first Drift beacon wasn\'t cosmic noise. It was a handwritten message from a lone traveler:',
        '"Follow the weird ones — I saved you the best seats!"',
      ],
    },
  ],
  npcs: [
    {
      id: 'npc-rhea',
      name: 'Commander Rhea',
      role: 'Oddbit Launch Director',
      x: -27.5,
      y: 0.05,
      z: 11.2,
      rotationY: 0.9,
      cloakColor: '#F07C3E',
      accentColor: '#F4F5F0',
      lines: [
        'Clear skies, rookie! Your Hop-Ship is fueled and the weirdest planets in the galaxy aren\'t going to map themselves.',
        'Run a quick lap through the Gear-Yard northwest of the plaza before liftoff — test your Space Gun (1) and Energy Sword (2)!',
        'Whenever the galaxy gets too strange out there, Launchpad Zero always keeps the lights on for you.',
      ],
    },
    {
      id: 'npc-patch9',
      name: 'Patch-9',
      role: 'Chief Tinker & Gear-Yard Bot',
      x: -17.5,
      y: 0.0,
      z: -21.0,
      rotationY: -1.1,
      cloakColor: '#E57A35',
      accentColor: '#2DE6E2',
      lines: [
        'OH! Testing the Mark-IV Space Gun?! Wait — don\'t look into the pew-pew end! It\'s non-lethal, mostly tickles, STILL DON\'T DO IT!',
        'These Holo-Drones are safe sparring targets — blast \'em or slash \'em to dial in your aim.',
        'Oh, tiny favor? Three of my Sweeper-Bots down at the Bot-Dock Pier got overcharged and are aggressively waxing everyone\'s boots!',
      ],
    },
    {
      id: 'npc-mylo',
      name: 'Professor Mylo',
      role: 'Ancient Earth Historian',
      x: 34.0,
      y: 0.35,
      z: 2.2,
      rotationY: -0.4,
      cloakColor: '#3D5F75',
      accentColor: '#DCB155',
      lines: [
        'Fascinating, isn\'t it? Historians now agree the ancients wore these bright orange "Traffic Cones" to signal royalty!',
        'And that vintage red bicycle inside the gazebo? Clearly a ceremonial two-wheeled chariot.',
        'Go on — read the plaques around the Relic Garden. Pure 21st-century majesty!',
      ],
    },
    {
      id: 'npc-kip',
      name: 'Kip',
      role: 'Rival Rookie Explorer',
      x: 9.5,
      y: 0.0,
      z: -6.5,
      rotationY: -2.2,
      cloakColor: '#1BA8B8',
      accentColor: '#F2C144',
      lines: [
        'You\'re the crew taking Launchpad Zero? Bet you can\'t reach the top of the Skyglass Observatory before I finish my Zero-G Gelato!',
        'Pro tip: sprint across the glowing cyan Mag-Boost strips and hit the Zero-G Jump Pads up the cliff.',
        'See that shimmering Orbital Ring overhead? First one to spot a starship glint wins bragging rights!',
      ],
    },
  ],
  landmarks: [
    { id: 'lm-promenade', label: 'Horizon Promenade', kind: 'spawn', x: SOLTERRA_POIS.promenade.x, z: SOLTERRA_POIS.promenade.z },
    { id: 'lm-ship', label: 'Launchpad Zero', kind: 'ship', x: SOLTERRA_POIS.launchpad.x, z: SOLTERRA_POIS.launchpad.z },
    { id: 'lm-gear-yard', label: 'Gear-Yard Arena', kind: 'ruin', x: SOLTERRA_POIS.gearYard.x, z: SOLTERRA_POIS.gearYard.z },
    { id: 'lm-relics', label: 'Relic Garden', kind: 'house', x: SOLTERRA_POIS.relicGarden.x, z: SOLTERRA_POIS.relicGarden.z },
    { id: 'lm-bot-dock', label: 'Bot-Dock Pier', kind: 'gate', x: SOLTERRA_POIS.botDock.x, z: SOLTERRA_POIS.botDock.z },
    { id: 'lm-observatory', label: 'Skyglass Observatory', kind: 'overlook', x: SOLTERRA_POIS.observatory.x, z: SOLTERRA_POIS.observatory.z },
    { id: 'lm-rhea', label: 'Cmdr. Rhea', kind: 'npc', x: -27.5, z: 11.2 },
    { id: 'lm-patch9', label: 'Patch-9', kind: 'npc', x: -17.5, z: -21.0 },
    { id: 'lm-mylo', label: 'Prof. Mylo', kind: 'npc', x: 34.0, z: 2.2 },
    { id: 'lm-kip', label: 'Kip', kind: 'npc', x: 9.5, z: -6.5 },
  ],
};
