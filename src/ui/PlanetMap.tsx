import { useEffect, useRef } from 'react';
import { Compass, X } from 'lucide-react';
import type { LevelDefinition } from '../core/types';
import { PLANET_REGISTRY } from '../game/planets/planet-registry';

interface PlanetMapProps {
  level: LevelDefinition;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  exploredSet: Set<string>;
  exploredPercent: number;
  onClose: () => void;
}

const CELL_SIZE = 7.0;

function toCellKey(x: number, z: number): string {
  return `${Math.round(x / CELL_SIZE)},${Math.round(z / CELL_SIZE)}`;
}

/**
 * Stylized top-down Planet Map overlay (toggled with M or the HUD map button).
 * Explored areas render warm and crisp with full landmark labels;
 * unexplored areas remain muted, low-contrast, and low-detail.
 */
export function PlanetMap({
  level,
  playerX,
  playerZ,
  playerYaw,
  exploredSet,
  exploredPercent,
  onClose,
}: PlanetMapProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const terrainSpec = PLANET_REGISTRY[level.id]?.terrain;

    // Compute world bounds from terrainSpec (preferred) or platforms
    let minX = -10;
    let maxX = 10;
    let minZ = -10;
    let maxZ = 10;
    if (terrainSpec) {
      const r = terrainSpec.playRadius + 10;
      minX = -r;
      maxX = r;
      minZ = -r;
      maxZ = r;
    } else {
      for (const p of (level.platforms ?? [])) {
        minX = Math.min(minX, p.x - p.width * 0.5);
        maxX = Math.max(maxX, p.x + p.width * 0.5);
        minZ = Math.min(minZ, p.z - p.depth * 0.5);
        maxZ = Math.max(maxZ, p.z + p.depth * 0.5);
      }
      const pad = 7;
      minX -= pad;
      maxX += pad;
      minZ -= pad;
      maxZ += pad;
    }

    const spanX = Math.max(1, maxX - minX);
    const spanZ = Math.max(1, maxZ - minZ);
    const scale = Math.min((w - 56) / spanX, (h - 56) / spanZ);
    const offsetX = w * 0.5 - (minX + spanX * 0.5) * scale;
    const offsetZ = h * 0.5 - (minZ + spanZ * 0.5) * scale;

    const wx = (x: number) => offsetX + x * scale;
    const wz = (z: number) => offsetZ + z * scale;

    // Soft ocean/sky slate backdrop
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.5, 20, w * 0.5, h * 0.5, w * 0.62);
    bg.addColorStop(0, '#1e2c36');
    bg.addColorStop(1, '#121b22');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle cartography grid
    ctx.strokeStyle = 'rgba(255, 248, 232, 0.045)';
    ctx.lineWidth = 1;
    const gridStep = 40;
    for (let gx = 0; gx < w; gx += gridStep) {
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, h);
      ctx.stroke();
    }
    for (let gz = 0; gz < h; gz += gridStep) {
      ctx.beginPath();
      ctx.moveTo(0, gz);
      ctx.lineTo(w, gz);
      ctx.stroke();
    }

    const fullyExplored = Boolean(level.fullyExplored);

    // Helper: check if a world point is inside an explored cell
    const isExplored = (x: number, z: number): boolean => {
      if (fullyExplored) return true;
      const cx = Math.round(x / CELL_SIZE);
      const cz = Math.round(z / CELL_SIZE);
      for (let dx = -1; dx <= 1; dx++) {
        for (let dz = -1; dz <= 1; dz++) {
          if (exploredSet.has(`${cx + dx},${cz + dz}`)) return true;
        }
      }
      return false;
    };

    // Helper: draw the full planet map (continuous terrain or discrete platforms)
    const drawFullTerrain = () => {
      if (terrainSpec) {
        const bound = Math.ceil(terrainSpec.playRadius + 8);
        const sampleStep = Math.max(4, Math.round(terrainSpec.playRadius / 32));
        for (let gx = -bound; gx <= bound; gx += sampleStep) {
          for (let gz = -bound; gz <= bound; gz += sampleStep) {
            const y = terrainSpec.getHeight(gx, gz);
            ctx.fillStyle = terrainSpec.getMapColor(gx, gz, y);
            const s = sampleStep * scale + 0.9;
            ctx.fillRect(wx(gx) - s * 0.5, wz(gz) - s * 0.5, s, s);
          }
        }
      } else {
        for (const p of (level.platforms ?? [])) {
          const x = wx(p.x - p.width * 0.5);
          const z = wz(p.z - p.depth * 0.5);
          const pw = p.width * scale;
          const pz = p.depth * scale;
          ctx.fillStyle = p.y > 0.7 ? '#7da672' : '#6c9966';
          ctx.strokeStyle = '#d9ccb2';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.roundRect(x, z, pw, pz, 8);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = 'rgba(218, 206, 182, 0.22)';
          ctx.beginPath();
          ctx.roundRect(x + 6, z + 6, Math.max(2, pw - 12), Math.max(2, pz - 12), 5);
          ctx.fill();
        }
      }
    };

    // 1. Draw the ENTIRE map, then gently dim it so unexplored areas stay visible but darker
    drawFullTerrain();
    if (level.bridges) {
      ctx.strokeStyle = 'rgba(140, 152, 158, 0.55)';
      ctx.lineWidth = Math.max(4, 1.5 * scale);
      ctx.lineCap = 'round';
      for (const b of level.bridges) {
        ctx.beginPath();
        ctx.moveTo(wx(b.from.x), wz(b.from.z));
        ctx.lineTo(wx(b.to.x), wz(b.to.z));
        ctx.stroke();
      }
    }
    if (!fullyExplored) {
      ctx.fillStyle = 'rgba(12, 20, 28, 0.54)';
      ctx.fillRect(0, 0, w, h);

      // 2. Clip to explored cells and paint the BRIGHT, crisp explored terrain on top!
      ctx.save();
      ctx.beginPath();
      for (const key of exploredSet) {
        const [cxStr, czStr] = key.split(',');
        const cx = Number(cxStr) * CELL_SIZE;
        const cz = Number(czStr) * CELL_SIZE;
        ctx.moveTo(wx(cx) + 14.5 * scale, wz(cz));
        ctx.arc(wx(cx), wz(cz), 14.5 * scale, 0, Math.PI * 2);
      }
      ctx.clip();
      drawFullTerrain();
      ctx.fillStyle = 'rgba(255, 250, 232, 0.08)';
      ctx.fillRect(0, 0, w, h);
    } else {
      ctx.save();
    }

    // Detailed wooden bridges
    if (level.bridges) {
      for (const b of level.bridges) {
        ctx.strokeStyle = '#a77b51';
        ctx.lineWidth = Math.max(6, (b.width ?? 2) * scale * 0.85);
        ctx.lineCap = 'butt';
        ctx.beginPath();
        ctx.moveTo(wx(b.from.x), wz(b.from.z));
        ctx.lineTo(wx(b.to.x), wz(b.to.z));
        ctx.stroke();

        ctx.strokeStyle = '#d4b48c';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(wx(b.from.x), wz(b.from.z));
        ctx.lineTo(wx(b.to.x), wz(b.to.z));
        ctx.stroke();
      }
    }

    // Subtle tree dots inside explored region
    for (const prop of level.props) {
      if (prop.type !== 'tree') continue;
      ctx.fillStyle = '#3f6e49';
      ctx.beginPath();
      ctx.arc(wx(prop.x), wz(prop.z), Math.max(3.5, 0.85 * scale), 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    // 3. Landmarks (full bright label when explored, subtle '?' marker when muted)
    const landmarks = level.landmarks ?? [];
    for (const lm of landmarks) {
      const lx = wx(lm.x);
      const lz = wz(lm.z);
      const seen = isExplored(lm.x, lm.z) || exploredSet.has(toCellKey(lm.x, lm.z));

      const color =
        lm.kind === 'ship'
          ? '#2ee6d6'
          : lm.kind === 'npc'
            ? '#f5b963'
            : lm.kind === 'overlook'
              ? '#e88a6f'
              : lm.kind === 'house'
                ? '#d9a760'
                : '#e8e4da';

      ctx.save();
      ctx.globalAlpha = seen ? 1.0 : 0.45;
      ctx.fillStyle = color;
      ctx.strokeStyle = '#121b22';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(lx, lz, lm.kind === 'ship' || lm.kind === 'npc' ? 6.5 : 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.font = '600 11px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(18, 27, 34, 0.82)';
      ctx.fillText(lm.label, lx + 1, lz - 10);
      ctx.fillStyle = '#f5efe6';
      ctx.fillText(lm.label, lx, lz - 11);
      ctx.restore();
    }

    // 4. Player position + facing arrow
    const px = wx(playerX);
    const pz = wz(playerZ);
    ctx.save();
    ctx.translate(px, pz);
    // Align arrow with Three.js yaw (0 = +Z down on map, Math.PI = -Z up on map)
    ctx.rotate(-playerYaw);
    ctx.fillStyle = '#2ee6d6';
    ctx.strokeStyle = '#0d1520';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 9);
    ctx.lineTo(-6, -6);
    ctx.lineTo(0, -2.5);
    ctx.lineTo(6, -6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }, [level, playerX, playerZ, playerYaw, exploredSet]);

  return (
    <div
      className="modal-backdrop"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 80,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'rgba(10, 16, 22, 0.62)',
        backdropFilter: 'blur(8px)',
        pointerEvents: 'auto',
      }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 'min(92vw, 680px)',
          borderRadius: 20,
          background: 'rgba(20, 29, 37, 0.94)',
          border: '1px solid rgba(255, 245, 226, 0.16)',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.45)',
          padding: 18,
          color: '#f5efe6',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Compass size={18} color="#2ee6d6" />
            <div>
              <div style={{ fontSize: 16, fontWeight: 700, letterSpacing: '0.02em' }}>
                {level.name} — Planet Map
              </div>
              <div style={{ fontSize: 12, opacity: 0.72 }}>
                {exploredPercent}% Explored · Explored areas appear brighter
              </div>
            </div>
          </div>
          <button
            type="button"
            className="hud-btn"
            onClick={onClose}
            aria-label="Close Map"
          >
            <X size={15} />
            Close (M)
          </button>
        </div>

        <canvas
          ref={canvasRef}
          width={640}
          height={420}
          style={{
            width: '100%',
            height: 'auto',
            display: 'block',
            borderRadius: 12,
            border: '1px solid rgba(255, 245, 226, 0.12)',
          }}
        />

        <div
          style={{
            display: 'flex',
            gap: 16,
            marginTop: 10,
            fontSize: 12,
            opacity: 0.8,
            flexWrap: 'wrap',
          }}
        >
          <span>
            <strong style={{ color: '#2ee6d6' }}>●</strong> Spaceship / You
          </span>
          <span>
            <strong style={{ color: '#f5b963' }}>●</strong> NPC
          </span>
          <span>
            <strong style={{ color: '#d9a760' }}>●</strong> Village
          </span>
          <span>
            <strong style={{ color: '#e88a6f' }}>●</strong> Overlook
          </span>
          <span style={{ opacity: 0.55 }}>● Unexplored</span>
        </div>
      </div>
    </div>
  );
}
