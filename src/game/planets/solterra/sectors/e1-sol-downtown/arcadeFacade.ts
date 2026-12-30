import * as THREE from 'three';
import type { SunbitSpawn } from '../../../../world/SunbitsSystem';
import { getE1Height } from './terrain';

/**
 * Dresses the Sky-Rail Rush Arcade building on SE Fountain Square with bright
 * turquoise-and-gold neon trim, a glowing arched overhead sign, and a striped awning.
 */
export function buildSkyRailArcadeFacade(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  width: number,
  depth: number,
  lampMats: THREE.MeshStandardMaterial[],
): THREE.MeshStandardMaterial {
  const facade = new THREE.Group();
  facade.name = 'sky_rail_arcade_facade';
  facade.position.set(x, y, z);

  // Face north toward Fountain Square & Sunbeam Boulevard (-Z direction)
  const frontZ = -depth * 0.5 - 0.15;

  const neonTeal = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x06b6d4,
    emissiveIntensity: 1.45,
    roughness: 0.2,
  });
  const neonGold = new THREE.MeshStandardMaterial({
    color: 0xfde047,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.3,
    roughness: 0.22,
  });
  lampMats.push(neonTeal, neonGold);

  // Left & right vertical neon corner rails
  const pillarGeo = new THREE.BoxGeometry(0.28, 9.2, 0.28);
  for (const sx of [-width * 0.5 + 0.1, width * 0.5 - 0.1]) {
    const p = new THREE.Mesh(pillarGeo, neonTeal);
    p.position.set(sx, 4.6, frontZ);
    facade.add(p);
  }

  // Horizontal golden roofline trim
  const roofTrim = new THREE.Mesh(new THREE.BoxGeometry(width + 0.6, 0.36, 0.45), neonGold);
  roofTrim.position.set(0, 9.4, frontZ);
  facade.add(roofTrim);

  // Striped arcade awning above entrance
  const awningW = 7.4;
  const stripeCount = 7;
  const stripeW = awningW / stripeCount;
  const tealAwning = new THREE.MeshStandardMaterial({ color: 0x0e84b0, roughness: 0.6 });
  const creamAwning = new THREE.MeshStandardMaterial({ color: 0xfff8e7, roughness: 0.65 });
  const stripeGeo = new THREE.BoxGeometry(stripeW, 0.18, 2.2);
  for (let i = 0; i < stripeCount; i++) {
    const sx = -awningW * 0.5 + stripeW * (i + 0.5);
    const s = new THREE.Mesh(stripeGeo, i % 2 === 0 ? tealAwning : creamAwning);
    s.position.set(sx, 3.65, frontZ - 1.05);
    s.rotation.x = 0.26;
    facade.add(s);
  }

  // Glowing overhead arched sign board ("SKY-RAIL RUSH")
  const arch = new THREE.Mesh(new THREE.TorusGeometry(3.8, 0.22, 8, 28, Math.PI), neonGold);
  arch.position.set(0, 5.2, frontZ - 0.28);
  facade.add(arch);

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 144;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#094D78';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#FDE047';
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);
    ctx.fillStyle = '#67E8F9';
    ctx.font = '900 50px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SKY-RAIL RUSH', 256, 56);
    ctx.fillStyle = '#FDE047';
    ctx.font = '800 28px system-ui, -apple-system, sans-serif';
    ctx.fillText('★ ARCADE ★', 256, 108);
  }
  const signTex = new THREE.CanvasTexture(canvas);
  signTex.colorSpace = THREE.SRGBColorSpace;
  const signMat = new THREE.MeshBasicMaterial({ map: signTex });
  const signBoard = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 2.0), signMat);
  signBoard.position.set(0, 6.2, frontZ - 0.36);
  signBoard.rotation.y = Math.PI;
  facade.add(signBoard);

  parent.add(facade);
  return neonTeal;
}

/** Curated ~26 Sunbit coin placements across E1 rooftops, Fountain Square & Lantern Alley. */
export function getE1SunbitSpawns(): SunbitSpawn[] {
  const g = (x: number, z: number, lift = 1.15, value = 5): SunbitSpawn => ({
    x,
    y: getE1Height(x, z) + lift,
    z,
    value,
  });

  return [
    // Fountain Square rim (4 starter coins right along the plaza walk)
    g(-8.5, -2.5, 1.1, 5),
    g(8.5, -2.5, 1.1, 5),
    g(0, 8.8, 1.1, 5),
    g(16, 14, 1.1, 5), // breadcrumb toward Sky-Rail Rush Arcade!

    // Lantern Alley Jump Pad vertical arc (6 curving coins)
    { x: 54, y: getE1Height(54, 18) + 2.8, z: 18, value: 5 },
    { x: 54, y: getE1Height(54, 15) + 6.2, z: 15, value: 5 },
    { x: 54, y: getE1Height(54, 12) + 9.8, z: 12, value: 5 },
    { x: 54, y: getE1Height(54, 9) + 12.6, z: 9, value: 5 },
    { x: 54, y: getE1Height(54, 6) + 14.0, z: 6, value: 10 },
    { x: 54, y: getE1Height(54, 3) + 12.4, z: 3, value: 5 },

    // Rooftop Sunbits for Jetpack exploration (12 high-reward rooftop medallions)
    g(28, 22, 15.6, 15),   // Sky-Rail Rush Arcade roof
    g(28, -22, 12.6, 10),  // Patch-9's Gear Workshop roof
    g(-26, -22, 11.6, 10), // Corner Bakery roof
    g(-28, 22, 11.6, 10),  // Sunbeam Cafe Patio roof
    g(-44, -22, 11.2, 10), // Meadow House roof
    g(-62, -22, 12.6, 10), // Apricot Cottage roof
    g(-62, -64, 13.6, 15), // Hero's Terrace Home roof
    g(72, -22, 11.6, 10),  // Lantern Tea House roof
    g(72, 22, 11.6, 10),   // Lantern Nook roof
    g(72, 44, 14.6, 10),   // Copper Roofs roof
    g(28, 44, 18.6, 15),   // Honeycomb Flats roof
    g(-25, -46, 17.6, 15), // Clockwork Lofts roof

    // Terrace Lane & scenic alley ledges (4 coins)
    g(-32, -44, 1.2, 5),
    g(-48, -44, 1.2, 5),
    g(54, -8, 1.2, 5),
    g(54, 34, 1.2, 5),
  ];
}
