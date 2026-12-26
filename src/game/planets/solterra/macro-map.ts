import type { PlanetBlueprint, SectorBlueprint } from '../../world/BlueprintTypes';
import { V1_LAUNCHPAD_ZERO } from './sectors/v1-launchpad-zero/blueprint';
import { E1_SOL_DOWNTOWN } from './sectors/e1-sol-downtown/blueprint';
import { E2_CANAL_MARKET } from './sectors/e2-canal-market/blueprint';

const stubSector = (
  id: string,
  code: string,
  continentId: string,
  name: string,
  subtitle: string,
  x: number,
  z: number,
  radius: number,
  storySummary: string,
  themeTags: string[],
): SectorBlueprint => ({
  id,
  code,
  continentId,
  name,
  subtitle,
  buildStatus: 'under-development',
  center: { x, z },
  radius,
  storySummary,
  themeTags,
  streets: [],
  entities: [],
});

/** Subdivides a base silhouette into a crisp organic coastline with bays & headlands. */
function sculptCoastline(
  points: { x: number; z: number }[],
  seed: number,
  roughness = 22,
): { x: number; z: number }[] {
  const out: { x: number; z: number }[] = [];
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const a = points[i];
    const b = points[(i + 1) % n];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz) || 1;
    const nx = dz / len;
    const nz = -dx / len;
    const hash = (k: number) => {
      const s = Math.sin(seed * 127.1 + i * 311.7 + k * 74.7) * 43758.5453;
      return (s - Math.floor(s)) * 2 - 1;
    };
    out.push({ x: Math.round(a.x), z: Math.round(a.z) });
    const d1 = (hash(1) * 0.75 + Math.sin(seed + i * 2.1) * 0.35) * roughness;
    out.push({
      x: Math.round(a.x + dx * 0.5 + nx * d1),
      z: Math.round(a.z + dz * 0.5 + nz * d1),
    });
  }
  return out;
}

/**
 * Solterra — Stage 1 Macro Blueprint (2,800m × 2,800m)
 * Asymmetric, organic 7-continent geography with 21 sectors & 8 bridges.
 */
export const SOLTERRA_BLUEPRINT: PlanetBlueprint = {
  planetId: '00_home_planet',
  name: 'Solterra',
  subtitle: 'Sunlit 7-Continent Homeworld',
  worldSize: 2800,
  halfSize: 1400,
  fullyExplored: true,
  continents: [
    // 1. Vespera (NW — diagonal sweep, sheltered southern spaceport bay, western boardwalk peninsula)
    {
      id: 'vespera',
      index: 1,
      name: 'Vespera',
      earthEcho: 'North America / Coastal Tech',
      subtitle: 'Spaceport & Fun Boardwalk',
      biome: 'coastal-tech',
      topColor: '#98DFB8',
      cliffColor: '#56A583',
      accentColor: '#FF8A5B',
      labelPos: { x: -790, z: -610 },
      polygon: sculptCoastline([
        { x: -1160, z: -640 },
        { x: -1020, z: -860 },
        { x: -790, z: -935 },
        { x: -585, z: -880 },
        { x: -455, z: -720 },
        { x: -425, z: -565 },
        { x: -475, z: -430 },
        { x: -575, z: -345 },
        { x: -690, z: -395 }, // sheltered southern bay indentation
        { x: -795, z: -270 },
        { x: -955, z: -290 },
        { x: -1165, z: -440 }, // western boardwalk peninsula
        { x: -1230, z: -535 },
      ], 1.7, 22),
      islets: [
        { x: -1260, z: -375, rx: 38, rz: 22, rot: -0.4 },
        { x: -555, z: -965, rx: 30, rz: 18, rot: 0.35 },
      ],
      highwayLoop: [
        { x: -610, z: -540 },
        { x: -770, z: -780 },
        { x: -1010, z: -495 },
        { x: -610, z: -540 },
      ],
      doodles: [
        { kind: 'rocket', x: -570, z: -610, scale: 1.05 },
        { kind: 'ferris', x: -1030, z: -480, scale: 1.0 },
        { kind: 'mountain', x: -805, z: -805, scale: 0.85 },
        { kind: 'sailboat', x: -665, z: -295, scale: 0.88 },
      ],
    },
    // 2. Verdaia (SW — tapering rainforest landmass with carved eastern river-mouth delta cove)
    {
      id: 'verdaia',
      index: 2,
      name: 'Verdaia',
      earthEcho: 'South America / Rainforest',
      subtitle: 'Rainy Forest & Canopy',
      biome: 'rainforest',
      topColor: '#6ED194',
      cliffColor: '#3B8F65',
      accentColor: '#2EC4B6',
      labelPos: { x: -815, z: 330 },
      polygon: sculptCoastline([
        { x: -1085, z: 140 },
        { x: -910, z: 15 },
        { x: -660, z: 5 },
        { x: -520, z: 110 },
        { x: -475, z: 235 },
        { x: -585, z: 305 }, // carved eastern delta cove
        { x: -470, z: 395 },
        { x: -565, z: 575 },
        { x: -700, z: 715 },
        { x: -840, z: 735 }, // tapered southern tip
        { x: -955, z: 605 },
        { x: -1085, z: 455 },
        { x: -1165, z: 280 },
      ], 2.9, 24),
      islets: [
        { x: -440, z: 305, rx: 28, rz: 16, rot: 0.25 },
        { x: -1175, z: 545, rx: 36, rz: 21, rot: -0.3 },
      ],
      highwayLoop: [
        { x: -955, z: 255 },
        { x: -675, z: 195 },
        { x: -810, z: 535 },
        { x: -955, z: 255 },
      ],
      doodles: [
        { kind: 'tree-cluster', x: -970, z: 235, scale: 1.05 },
        { kind: 'waterfall', x: -675, z: 365, scale: 1.0 },
        { kind: 'tree-cluster', x: -825, z: 560, scale: 0.9 },
        { kind: 'sailboat', x: -425, z: 470, scale: 0.85 },
      ],
    },
    // 3. Aurelia (North-Central — angled landmass with picturesque central harbor/canal inlet)
    {
      id: 'aurelia',
      index: 3,
      name: 'Aurelia',
      earthEcho: 'Europe / Grand Cities',
      subtitle: 'Bustling Grand Cities',
      biome: 'grand-city',
      topColor: '#C9E89C',
      cliffColor: '#81B05F',
      accentColor: '#FFB703',
      labelPos: { x: 15, z: -645 },
      polygon: sculptCoastline([
        { x: -295, z: -745 },
        { x: -165, z: -935 },
        { x: 35, z: -1010 },
        { x: 245, z: -910 },
        { x: 355, z: -735 },
        { x: 325, z: -530 },
        { x: 205, z: -380 },
        { x: 45, z: -325 },
        { x: -25, z: -415 }, // central harbor/canal inlet
        { x: -115, z: -305 },
        { x: -285, z: -355 },
        { x: -355, z: -515 },
      ], 3.8, 18),
      islets: [
        { x: 395, z: -875, rx: 30, rz: 18, rot: -0.4 },
        { x: -290, z: -945, rx: 24, rz: 16, rot: 0.45 },
      ],
      highwayLoop: [
        { x: 0, z: -600 },
        { x: 195, z: -745 },
        { x: -170, z: -460 },
        { x: 0, z: -600 },
      ],
      doodles: [
        { kind: 'townhouse', x: 5, z: -670, scale: 1.05 },
        { kind: 'townhouse', x: 195, z: -745, scale: 0.9 },
        { kind: 'tree-cluster', x: -185, z: -765, scale: 0.8 },
      ],
    },
    // 4. Savanna Prime (South-Central — rotated golden highland landmass with sweeping southern cliffs)
    {
      id: 'savanna-prime',
      index: 4,
      name: 'Savanna Prime',
      earthEcho: 'Africa / Golden Plains',
      subtitle: 'Robot Hunting Preserve',
      biome: 'savanna',
      topColor: '#F4D078',
      cliffColor: '#C48F41',
      accentColor: '#F26430',
      labelPos: { x: -30, z: 225 },
      polygon: sculptCoastline([
        { x: -285, z: 15 },
        { x: -115, z: -105 },
        { x: 110, z: -70 },
        { x: 280, z: 45 },
        { x: 335, z: 210 },
        { x: 270, z: 385 },
        { x: 145, z: 540 },
        { x: -20, z: 590 }, // sweeping southern bluff
        { x: -185, z: 540 },
        { x: -300, z: 400 },
        { x: -340, z: 205 },
      ], 4.6, 22),
      islets: [
        { x: 330, z: 495, rx: 30, rz: 19, rot: 0.35 },
        { x: -375, z: 500, rx: 24, rz: 15, rot: -0.25 },
      ],
      highwayLoop: [
        { x: -35, z: 210 },
        { x: 145, z: 345 },
        { x: -175, z: 375 },
        { x: -35, z: 210 },
      ],
      doodles: [
        { kind: 'acacia', x: -110, z: 170, scale: 1.05 },
        { kind: 'acacia', x: 165, z: 255, scale: 0.92 },
        { kind: 'mountain', x: -175, z: 400, scale: 0.85 },
      ],
    },
    // 5. Indoria (NE — largest boldest continent: southern sandstone peninsula, curved eastern arc, northern peaks)
    {
      id: 'indoria',
      index: 5,
      name: 'Indoria',
      earthEcho: 'Asia / India & Japan',
      subtitle: 'Golden Ghats & Tiered Pagodas',
      biome: 'ancient-future',
      topColor: '#ECE1A0',
      cliffColor: '#B39856',
      accentColor: '#E85D75',
      labelPos: { x: 805, z: -610 },
      polygon: sculptCoastline([
        { x: 465, z: -765 },
        { x: 645, z: -985 }, // high northern Himala ridge
        { x: 895, z: -1010 },
        { x: 1125, z: -875 },
        { x: 1225, z: -645 }, // curved eastern coastal arc
        { x: 1190, z: -415 },
        { x: 1055, z: -315 },
        { x: 915, z: -425 }, // bay separating Japan arc & India peninsula
        { x: 775, z: -270 },
        { x: 675, z: -135 }, // southern Swarna-Ghat sandstone peninsula tip
        { x: 565, z: -225 },
        { x: 465, z: -415 },
        { x: 425, z: -585 },
      ], 5.5, 24),
      islets: [
        { x: 1275, z: -545, rx: 32, rz: 66, rot: 0.38 }, // crescent sister island off eastern arc
        { x: 1190, z: -270, rx: 30, rz: 20, rot: -0.35 },
        { x: 785, z: -135, rx: 22, rz: 15, rot: 0.25 },
      ],
      highwayLoop: [
        { x: 655, z: -365 },
        { x: 815, z: -820 },
        { x: 1045, z: -565 },
        { x: 655, z: -365 },
      ],
      doodles: [
        { kind: 'ghat', x: 655, z: -345, scale: 1.08 },
        { kind: 'pagoda', x: 1065, z: -555, scale: 1.08 },
        { kind: 'mountain', x: 825, z: -835, scale: 1.0 },
      ],
    },
    // 6. Coralia (SE — true cute tropical archipelago with deep crescent bay + 5 sister islets)
    {
      id: 'coralia',
      index: 6,
      name: 'Coralia',
      earthEcho: 'Oceania / Tropical Archipelago',
      subtitle: 'Turquoise Lagoons & Docks',
      biome: 'coral-lagoon',
      topColor: '#F6E3BA',
      cliffColor: '#C4A066',
      accentColor: '#FF6B9D',
      labelPos: { x: 760, z: 335 },
      polygon: sculptCoastline([
        { x: 525, z: 165 },
        { x: 705, z: 75 },
        { x: 925, z: 125 },
        { x: 1035, z: 285 },
        { x: 955, z: 455 },
        { x: 795, z: 375 }, // deep crescent lagoon bay
        { x: 695, z: 485 },
        { x: 575, z: 545 },
        { x: 455, z: 430 },
        { x: 435, z: 265 },
      ], 6.7, 20),
      islets: [
        { x: 1085, z: 485, rx: 52, rz: 30, rot: -0.45 },
        { x: 1140, z: 160, rx: 40, rz: 24, rot: 0.4 },
        { x: 830, z: 555, rx: 48, rz: 28, rot: -0.15 },
        { x: 480, z: 625, rx: 32, rz: 20, rot: 0.35 },
        { x: 1195, z: 350, rx: 24, rz: 16, rot: -0.25 },
      ],
      highwayLoop: [
        { x: 595, z: 255 },
        { x: 855, z: 215 },
        { x: 645, z: 425 },
        { x: 595, z: 255 },
      ],
      doodles: [
        { kind: 'sailboat', x: 865, z: 445, scale: 0.95 },
        { kind: 'tree-cluster', x: 735, z: 215, scale: 0.85 },
        { kind: 'sailboat', x: 1075, z: 295, scale: 0.82 },
      ],
    },
    // 7. Cryosia (Far South — wider jagged polar crescent + 5 floating ice floes)
    {
      id: 'cryosia',
      index: 7,
      name: 'Cryosia',
      earthEcho: 'Antarctica / Alpine Peaks',
      subtitle: 'Snowy Peaks & Penguin Cove',
      biome: 'snow-polar',
      topColor: '#F2FAFF',
      cliffColor: '#86C3DF',
      accentColor: '#5B9BFF',
      labelPos: { x: 20, z: 1035 },
      polygon: sculptCoastline([
        { x: -655, z: 935 },
        { x: -455, z: 815 },
        { x: -165, z: 835 },
        { x: 55, z: 775 },
        { x: 295, z: 810 },
        { x: 545, z: 865 },
        { x: 705, z: 990 },
        { x: 585, z: 1165 },
        { x: 305, z: 1235 },
        { x: 25, z: 1185 }, // crescent underside cove
        { x: -255, z: 1245 },
        { x: -535, z: 1170 },
        { x: -705, z: 1055 },
      ], 7.4, 28),
      islets: [
        { x: -785, z: 965, rx: 46, rz: 24, rot: 0.3 },
        { x: -635, z: 1230, rx: 36, rz: 18, rot: -0.25 },
        { x: 790, z: 905, rx: 44, rz: 22, rot: -0.35 },
        { x: 725, z: 1185, rx: 38, rz: 20, rot: 0.2 },
        { x: 18, z: 1275, rx: 48, rz: 18, rot: 0.08 },
      ],
      highwayLoop: [
        { x: -345, z: 995 },
        { x: 35, z: 955 },
        { x: 405, z: 1015 },
        { x: -345, z: 995 },
      ],
      doodles: [
        { kind: 'penguin', x: -365, z: 1005, scale: 1.05 },
        { kind: 'mountain', x: 35, z: 935, scale: 1.15 },
        { kind: 'penguin', x: 420, z: 1020, scale: 0.9 },
      ],
    },
  ],
  bridges: [
    {
      id: 'west-sky-bridge',
      name: 'West Sky-Bridge',
      fromContinentId: 'vespera',
      toContinentId: 'aurelia',
      from: { x: -435, z: -575 },
      to: { x: -345, z: -565 },
      width: 24,
      style: 'sky-bridge',
    },
    {
      id: 'sun-viaduct',
      name: 'Sun-Viaduct',
      fromContinentId: 'aurelia',
      toContinentId: 'indoria',
      from: { x: 330, z: -580 },
      to: { x: 435, z: -565 },
      width: 24,
      style: 'viaduct',
    },
    {
      id: 'rain-causeway',
      name: 'Rain-Causeway',
      fromContinentId: 'vespera',
      toContinentId: 'verdaia',
      from: { x: -795, z: -275 },
      to: { x: -775, z: 18 },
      width: 22,
      style: 'causeway',
    },
    {
      id: 'arch-bridge',
      name: 'Arch Bridge',
      fromContinentId: 'aurelia',
      toContinentId: 'savanna-prime',
      from: { x: -105, z: -315 },
      to: { x: -95, z: -95 },
      width: 24,
      style: 'arch',
    },
    {
      id: 'coral-bridge',
      name: 'Coral Bridge',
      fromContinentId: 'indoria',
      toContinentId: 'coralia',
      from: { x: 675, z: -145 },
      to: { x: 685, z: 85 },
      width: 22,
      style: 'arch',
    },
    {
      id: 'drift-span',
      name: 'Drift Span',
      fromContinentId: 'verdaia',
      toContinentId: 'savanna-prime',
      from: { x: -480, z: 225 },
      to: { x: -335, z: 205 },
      width: 22,
      style: 'causeway',
    },
    {
      id: 'tide-viaduct',
      name: 'Tide Viaduct',
      fromContinentId: 'savanna-prime',
      toContinentId: 'coralia',
      from: { x: 325, z: 250 },
      to: { x: 440, z: 265 },
      width: 22,
      style: 'viaduct',
    },
    {
      id: 'polar-express',
      name: 'Polar Express',
      fromContinentId: 'savanna-prime',
      toContinentId: 'cryosia',
      from: { x: -15, z: 585 },
      to: { x: 35, z: 780 },
      width: 26,
      style: 'polar-span',
    },
  ],
  sectors: [
    // Vespera (V1 live + V2, V3 under development)
    V1_LAUNCHPAD_ZERO,
    stubSector(
      'v2-fun-house-pier', 'V2', 'vespera', 'Fun House Pier', 'Boardwalk Rides & Arcade',
      -1010, -495, 125,
      'Pastel ocean pier hosting a Ferris wheel, bumper boats, and the Fun House Arcade.',
      ['boardwalk', 'arcade', 'pier'],
    ),
    stubSector(
      'v3-red-rock-skyrail', 'V3', 'vespera', 'Red-Rock Skyrail', 'Mesa Overlook & Express Monorail',
      -770, -780, 120,
      'Sun-warmed coastal cliffs traced by a sleek elevated skyrail loop.',
      ['skyrail', 'cliffs', 'scenic'],
    ),
    // Verdaia
    stubSector(
      'r1-rainmist-canopy', 'R1', 'verdaia', 'Rainmist Canopy', 'Treetop Rope Walkways',
      -955, 255, 125,
      'Lush misty canopy laced with wooden suspension decks and glowing ferns.',
      ['rainforest', 'canopy', 'mist'],
    ),
    stubSector(
      'r2-emerald-river', 'R2', 'verdaia', 'Emerald River', 'Cascading Falls & Rafts',
      -675, 195, 120,
      'Sparkling turquoise river winding past miniature waterfalls and lily docks.',
      ['river', 'waterfall', 'boats'],
    ),
    stubSector(
      'r3-moss-temple', 'R3', 'verdaia', 'Moss Temple', 'Overgrown Sun Sanctuary',
      -810, 535, 120,
      'Ancient stone courtyard cushioned in emerald moss and singing wind chimes.',
      ['temple', 'ruins', 'mystery'],
    ),
    // Aurelia (E1, E2 live + E3 under development)
    E1_SOL_DOWNTOWN,
    E2_CANAL_MARKET,
    stubSector(
      'e3-clockwork-plaza', 'E3', 'aurelia', 'Clockwork Plaza', 'Grand Chime Tower & Square',
      195, -745, 125,
      'Sunny cobblestone square anchored by a brass musical clocktower and tram loop.',
      ['clocktower', 'plaza', 'tram'],
    ),
    // Savanna Prime
    stubSector(
      's1-robo-wilds-valley', 'S1', 'savanna-prime', 'Robo-Wilds Valley', 'Clockwork Critter Preserve',
      -35, 210, 135,
      'Golden acacia plains where friendly robot giraffes and bouncy drones roam.',
      ['savanna', 'wildlife', 'robots'],
    ),
    stubSector(
      's2-oasis-bazaar', 'S2', 'savanna-prime', 'Oasis Bazaar', 'Palm Springs Trading Post',
      145, 345, 115,
      'Shaded turquoise oasis ringed with woven sun tents and fruit traders.',
      ['oasis', 'market', 'rest'],
    ),
    stubSector(
      's3-sun-rift-cliffs', 'S3', 'savanna-prime', 'Sun-Rift Cliffs', 'Canyon Glider Launch',
      -175, 375, 115,
      'Layered amber ridges overlooking the southern sea toward Cryosia.',
      ['canyon', 'glider', 'overlook'],
    ),
    // Indoria
    stubSector(
      'a1-swarna-ghat', 'A1', 'indoria', 'Swarna-Ghat (India)', 'Golden Sandstone Steps',
      655, -365, 125,
      'Warm carved domes, marigold lantern steps, and floating tea-boat lanterns.',
      ['india', 'ghat', 'lanterns'],
    ),
    stubSector(
      'a2-kyo-tera', 'A2', 'indoria', 'Kyo-Tera (Japan)', 'Coral Pagoda & Sakura Lane',
      1045, -565, 130,
      'Tiered vermilion pagoda, serene bamboo gardens, and blossom-lined stone paths.',
      ['japan', 'pagoda', 'sakura'],
    ),
    stubSector(
      'a3-himala-overlook', 'A3', 'indoria', 'Himala Overlook', 'High Cloud Monastery',
      815, -820, 120,
      'Crisp sunlit ridge draped in colorful prayer flags and distant snow views.',
      ['mountain', 'prayer-flags', 'view'],
    ),
    // Coralia
    stubSector(
      'c1-bot-dock-harbor', 'C1', 'coralia', 'Bot-Dock Harbor', 'Boat Sheds & Tug Drones',
      595, 255, 120,
      'Bustling wooden quay where cheerful tug-bots ferry crates and sailboats.',
      ['harbor', 'docks', 'boats'],
    ),
    stubSector(
      'c2-tideglass-skim-bay', 'C2', 'coralia', 'Tideglass Skim-Bay', 'Shallow Reef & Sail Lanes',
      855, 215, 120,
      'Crystal-clear lagoon ideal for skimming across coral arches and sandbars.',
      ['lagoon', 'reef', 'sail'],
    ),
    stubSector(
      'c3-coral-atoll', 'C3', 'coralia', 'Coral Atoll', 'Pastel Reef Lighthouse',
      645, 425, 110,
      'Sun-kissed circular reef topped with a striped candy-coral beacon tower.',
      ['atoll', 'lighthouse', 'beach'],
    ),
    // Cryosia
    stubSector(
      'p1-penguin-cove', 'P1', 'cryosia', 'Penguin Cove', 'Waddle Beach & Ice Igloos',
      -345, 995, 130,
      'Friendly snowball cove bustling with waddling penguins and hot-cocoa huts.',
      ['penguins', 'cove', 'snow'],
    ),
    stubSector(
      'p2-aurora-summit', 'P2', 'cryosia', 'Aurora Summit', 'Crystal Observatory Peak',
      35, 955, 135,
      'Rounded alpine crest crowned with a pastel sky-observatory beneath shimmering light.',
      ['summit', 'aurora', 'observatory'],
    ),
    stubSector(
      'p3-glacier-slide', 'P3', 'cryosia', 'Glacier Slide', 'Sparkling Ice Ramp Park',
      405, 1015, 125,
      'Playful curved ice chutes and bouncy snowdrifts built for sledding races.',
      ['glacier', 'sled', 'fun'],
    ),
  ],
};
