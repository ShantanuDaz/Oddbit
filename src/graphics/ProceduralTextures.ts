import * as THREE from 'three';

function hash2D(x: number, y: number, seed = 1337): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function makeCanvas(size = 256): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return { canvas, ctx };
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  isColor = true,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.userData.sharedResource = true;
  tex.needsUpdate = true;
  return tex;
}

const cache = new Map<string, THREE.CanvasTexture>();

export const ProceduralTextures = {
  /**
   * Dark slate-charcoal asphalt with aggregate grain, subtle tire-wear edges,
   * and crisp dashed golden-yellow center line.
   */
  getAsphaltTexture(): THREE.CanvasTexture {
    const key = 'asphalt';
    const hit = cache.get(key);
    if (hit) return hit;

    const { canvas, ctx } = makeCanvas(256);
    ctx.fillStyle = '#333b46';
    ctx.fillRect(0, 0, 256, 256);

    // Subtle tire-wear bands
    const leftWear = ctx.createLinearGradient(36, 0, 96, 0);
    leftWear.addColorStop(0, 'rgba(20,25,32,0)');
    leftWear.addColorStop(0.5, 'rgba(18,22,28,0.22)');
    leftWear.addColorStop(1, 'rgba(20,25,32,0)');
    ctx.fillStyle = leftWear;
    ctx.fillRect(36, 0, 60, 256);

    const rightWear = ctx.createLinearGradient(160, 0, 220, 0);
    rightWear.addColorStop(0, 'rgba(20,25,32,0)');
    rightWear.addColorStop(0.5, 'rgba(18,22,28,0.22)');
    rightWear.addColorStop(1, 'rgba(20,25,32,0)');
    ctx.fillStyle = rightWear;
    ctx.fillRect(160, 0, 60, 256);

    // Fine aggregate mineral grain
    for (let i = 0; i < 4200; i++) {
      const gx = Math.floor(hash2D(i, 1, 17) * 256);
      const gy = Math.floor(hash2D(i, 2, 29) * 256);
      const v = hash2D(gx, gy, 41);
      const shade = v > 0.55 ? 'rgba(210,220,235,0.08)' : 'rgba(14,18,24,0.14)';
      ctx.fillStyle = shade;
      ctx.fillRect(gx, gy, 2, 2);
    }

    // Soft cream curb edge lines
    ctx.fillStyle = 'rgba(245,238,222,0.52)';
    ctx.fillRect(6, 0, 4, 256);
    ctx.fillRect(246, 0, 4, 256);

    // Crisp dashed golden-yellow center line
    ctx.fillStyle = '#f2c14e';
    for (let y = 12; y < 256; y += 64) {
      ctx.fillRect(123, y, 10, 34);
    }

    const tex = finalizeTexture(canvas, 1, 1, true);
    cache.set(key, tex);
    return tex;
  },

  /** Warm cream cobblestone / limestone paver texture with soft mortar lines. */
  getCobblestoneTexture(): THREE.CanvasTexture {
    const key = 'cobblestone';
    const hit = cache.get(key);
    if (hit) return hit;

    const { canvas, ctx } = makeCanvas(256);
    ctx.fillStyle = '#cbbba2'; // warm mortar base
    ctx.fillRect(0, 0, 256, 256);

    const rows = 8;
    const cols = 4;
    const cellH = 256 / rows;
    const cellW = 256 / cols;

    for (let r = 0; r < rows; r++) {
      const offset = r % 2 === 0 ? 0 : cellW * 0.5;
      for (let c = -1; c <= cols; c++) {
        const x = c * cellW + offset + 2.5;
        const y = r * cellH + 2.5;
        const w = cellW - 5;
        const h = cellH - 5;
        const tone = hash2D(c + 10, r + 10, 77);
        const rr = Math.round(236 + (tone - 0.5) * 18);
        const gg = Math.round(225 + (tone - 0.5) * 16);
        const bb = Math.round(202 + (tone - 0.5) * 18);
        ctx.fillStyle = `rgb(${rr},${gg},${bb})`;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 5);
        ctx.fill();

        // Subtle sunlit top bevel
        ctx.fillStyle = 'rgba(255,252,244,0.32)';
        ctx.fillRect(x + 3, y + 2, w - 6, 3);
      }
    }

    const tex = finalizeTexture(canvas, 1, 1, true);
    cache.set(key, tex);
    return tex;
  },

  /** Soft tiled plaster/stone noise roughness-bump detail map. */
  getPlasterGrainTexture(): THREE.CanvasTexture {
    const key = 'plaster-grain';
    const hit = cache.get(key);
    if (hit) return hit;

    const { canvas, ctx } = makeCanvas(256);
    ctx.fillStyle = '#c8c8c8';
    ctx.fillRect(0, 0, 256, 256);

    for (let i = 0; i < 3600; i++) {
      const x = Math.floor(hash2D(i, 3, 101) * 256);
      const y = Math.floor(hash2D(i, 7, 203) * 256);
      const sz = 2 + Math.floor(hash2D(x, y, 53) * 6);
      const a = 0.04 + hash2D(x, y, 91) * 0.07;
      ctx.fillStyle = hash2D(x, y, 12) > 0.5
        ? `rgba(255,255,255,${a.toFixed(3)})`
        : `rgba(80,86,98,${a.toFixed(3)})`;
      ctx.fillRect(x, y, sz, sz);
    }

    const tex = finalizeTexture(canvas, 2, 2, false);
    cache.set(key, tex);
    return tex;
  },

  /** Baked-style ground AO contact skirt texture (dark core fading smoothly to transparent edges). */
  getGroundAOTexture(): THREE.CanvasTexture {
    const key = 'ground-ao';
    const hit = cache.get(key);
    if (hit) return hit;

    const { canvas, ctx } = makeCanvas(256);
    ctx.clearRect(0, 0, 256, 256);

    // Rounded rectangular contact AO gradient fading out cleanly at edges
    const grad = ctx.createRadialGradient(128, 128, 56, 128, 128, 126);
    grad.addColorStop(0.0, 'rgba(20, 32, 48, 0.54)');
    grad.addColorStop(0.68, 'rgba(20, 32, 48, 0.34)');
    grad.addColorStop(0.88, 'rgba(20, 32, 48, 0.12)');
    grad.addColorStop(1.0, 'rgba(20, 32, 48, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.userData.sharedResource = true;
    tex.needsUpdate = true;
    cache.set(key, tex);
    return tex;
  },

  /** Soft vertical-feathered warm golden-white god-ray shaft texture. */
  getSunbeamTexture(): THREE.CanvasTexture {
    const key = 'sunbeam';
    const hit = cache.get(key);
    if (hit) return hit;

    const { canvas, ctx } = makeCanvas(256);
    ctx.clearRect(0, 0, 256, 256);

    const gradX = ctx.createLinearGradient(0, 0, 256, 0);
    gradX.addColorStop(0.0, 'rgba(255, 228, 165, 0.0)');
    gradX.addColorStop(0.28, 'rgba(255, 234, 178, 0.34)');
    gradX.addColorStop(0.5, 'rgba(255, 246, 212, 0.62)');
    gradX.addColorStop(0.72, 'rgba(255, 234, 178, 0.34)');
    gradX.addColorStop(1.0, 'rgba(255, 228, 165, 0.0)');
    ctx.fillStyle = gradX;
    ctx.fillRect(0, 0, 256, 256);

    // Soft vertical fade top & bottom
    ctx.globalCompositeOperation = 'destination-in';
    const gradY = ctx.createLinearGradient(0, 0, 0, 256);
    gradY.addColorStop(0.0, 'rgba(255,255,255,0.0)');
    gradY.addColorStop(0.22, 'rgba(255,255,255,0.85)');
    gradY.addColorStop(0.75, 'rgba(255,255,255,0.45)');
    gradY.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = gradY;
    ctx.fillRect(0, 0, 256, 256);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.userData.sharedResource = true;
    tex.needsUpdate = true;
    cache.set(key, tex);
    return tex;
  },

  /** Warm additive glow halo sprite texture for string lanterns & streetlamps. */
  getWarmHaloTexture(): THREE.CanvasTexture {
    const key = 'warm-halo';
    const hit = cache.get(key);
    if (hit) return hit;

    const { canvas, ctx } = makeCanvas(128);
    const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    grad.addColorStop(0.0, 'rgba(255, 236, 170, 0.92)');
    grad.addColorStop(0.35, 'rgba(255, 190, 92, 0.42)');
    grad.addColorStop(0.72, 'rgba(255, 150, 62, 0.12)');
    grad.addColorStop(1.0, 'rgba(255, 140, 50, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.userData.sharedResource = true;
    tex.needsUpdate = true;
    cache.set(key, tex);
    return tex;
  },

  /** Warm teak wood plank texture for cozy pocket interiors. */
  getWoodPlankTexture(): THREE.CanvasTexture {
    const key = 'wood-plank';
    const hit = cache.get(key);
    if (hit) return hit;

    const { canvas, ctx } = makeCanvas(256);
    ctx.fillStyle = '#9c6b43';
    ctx.fillRect(0, 0, 256, 256);

    const planks = 6;
    const h = 256 / planks;
    for (let i = 0; i < planks; i++) {
      const tone = hash2D(i, 4, 303);
      const r = Math.round(168 + (tone - 0.5) * 24);
      const g = Math.round(118 + (tone - 0.5) * 18);
      const b = Math.round(74 + (tone - 0.5) * 16);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(0, i * h + 1.5, 256, h - 3);
      ctx.fillStyle = 'rgba(72,42,20,0.32)';
      ctx.fillRect(0, i * h, 256, 1.5);
    }

    const tex = finalizeTexture(canvas, 3, 3, true);
    cache.set(key, tex);
    return tex;
  },
};

export interface SunbeamCluster {
  group: THREE.Group;
  material: THREE.MeshBasicMaterial;
  baseOpacity: number;
  update: (elapsed: number, nightFactor: number) => void;
}

/**
 * Creates a lightweight cluster of diagonal additive sunbeam shafts that gently
 * sway and fade cleanly with `Engine.nightFactor` (zero lights / zero post-FX).
 */
export function createSunbeamCluster(
  spots: Array<{ x: number; y: number; z: number; width?: number; height?: number; yaw?: number }>,
  baseOpacity = 0.22,
): SunbeamCluster {
  const group = new THREE.Group();
  group.name = 'storybook_sunbeams';
  const material = new THREE.MeshBasicMaterial({
    map: ProceduralTextures.getSunbeamTexture(),
    color: 0xffdf9e,
    transparent: true,
    opacity: baseOpacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const beams: THREE.Mesh[] = [];
  for (let i = 0; i < spots.length; i++) {
    const s = spots[i];
    const geo = new THREE.PlaneGeometry(s.width ?? 7.5, s.height ?? 28);
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(s.x, s.y + (s.height ?? 28) * 0.4, s.z);
    mesh.rotation.order = 'YXZ';
    mesh.rotation.y = s.yaw ?? 0.45;
    mesh.rotation.z = -0.34;
    mesh.renderOrder = 3;
    mesh.userData.baseRotZ = -0.34;
    mesh.userData.phase = i * 1.17;
    group.add(mesh);
    beams.push(mesh);
  }

  return {
    group,
    material,
    baseOpacity,
    update(elapsed: number, nightFactor: number) {
      const vis = Math.max(0, 1 - nightFactor * 1.35);
      material.opacity = baseOpacity * vis;
      group.visible = vis > 0.02;
      if (!group.visible) return;
      for (let i = 0; i < beams.length; i++) {
        const b = beams[i];
        b.rotation.z = (b.userData.baseRotZ as number) + Math.sin(elapsed * 0.42 + (b.userData.phase as number)) * 0.025;
      }
    },
  };
}
