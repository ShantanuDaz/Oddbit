import type {
  BridgeDef,
  ContinentDef,
  EntityKind,
  MappedEntity,
  PlanetBlueprint,
  SectorBlueprint,
  Vec2,
} from '../../game/world/BlueprintTypes';
import type { ActiveWaypoint } from '../../state/useGameStore';
import { drawAtlasDoodle } from './AtlasIcons';
import { drawCompassRose, drawScaleBar, drawWaypointPin } from './AtlasDecor';

export type AtlasLayerFilter =
  | 'all'
  | 'enterable'
  | 'static'
  | 'toys-landmarks'
  | 'under-dev';

export interface AtlasCamera {
  x: number;
  z: number;
  zoom: number;
}

export type AtlasSelection =
  | { type: 'continent'; data: ContinentDef }
  | { type: 'sector'; data: SectorBlueprint; continent: ContinentDef }
  | { type: 'entity'; data: MappedEntity; sector: SectorBlueprint; continent: ContinentDef };

export interface AtlasRenderState {
  blueprint: PlanetBlueprint;
  camera: AtlasCamera;
  time: number;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  filter: AtlasLayerFilter;
  hoveredId: string | null;
  selectedId: string | null;
  activeWaypoint: ActiveWaypoint | null;
}

const CLOUDS = [
  { x: -1150, z: -920, s: 1.25, speed: 12 },
  { x: -320, z: -220, s: 1.0, speed: 9 },
  { x: 540, z: -990, s: 1.2, speed: 11 },
  { x: 1080, z: 60, s: 1.05, speed: 14 },
  { x: -960, z: 810, s: 1.15, speed: 10 },
  { x: 260, z: 690, s: 0.95, speed: 13 },
];

export const ENTITY_COLORS: Record<EntityKind, { roof: string; wall: string; label: string }> = {
  'enterable-interior': { roof: '#48BFE3', wall: '#2E86AB', label: 'Enterable' },
  'static-building': { roof: '#F4A261', wall: '#C97B40', label: 'Static Building' },
  'interactive-toy': { roof: '#FFD166', wall: '#D49A2A', label: 'Interactive Toy' },
  landmark: { roof: '#FF7D85', wall: '#C9545D', label: 'Landmark' },
  'npc-hub': { roof: '#72D6B8', wall: '#3FA184', label: 'NPC Hub' },
  'vehicle-spawn': { roof: '#A0C4FF', wall: '#5D87CC', label: 'Vehicle Pad' },
};

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const ramp = (val: number, start: number, end: number) => clamp01((val - start) / (end - start));

export function getBaseScale(blueprint: PlanetBlueprint, w: number, h: number): number {
  return Math.min((w * 0.92) / blueprint.worldSize, (h * 0.9) / blueprint.worldSize);
}

export function worldToScreen(
  wx: number, wz: number, cam: AtlasCamera, w: number, h: number, baseScale: number,
): { x: number; y: number } {
  const s = baseScale * cam.zoom;
  return { x: w * 0.5 + (wx - cam.x) * s, y: h * 0.5 + (wz - cam.z) * s };
}

export function screenToWorld(
  sx: number, sy: number, cam: AtlasCamera, w: number, h: number, baseScale: number,
): Vec2 {
  const s = baseScale * cam.zoom;
  return { x: cam.x + (sx - w * 0.5) / s, z: cam.z + (sy - h * 0.5) / s };
}

function tracePoly(ctx: CanvasRenderingContext2D, pts: { x: number; y: number }[]): void {
  if (pts.length < 3) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
}

function matchesFilter(entity: MappedEntity, filter: AtlasLayerFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'enterable') return entity.kind === 'enterable-interior';
  if (filter === 'static') return entity.kind === 'static-building';
  if (filter === 'toys-landmarks') {
    return entity.kind === 'interactive-toy' || entity.kind === 'landmark' || entity.kind === 'vehicle-spawn';
  }
  return entity.buildStatus === 'under-development';
}

function pointInPolygon(x: number, z: number, poly: Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x, zi = poly[i].z, xj = poly[j].x, zj = poly[j].z;
    const hit = zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-9) + xi;
    if (hit) inside = !inside;
  }
  return inside;
}

/** Hit-tests entities (street zoom), sectors (sector zoom), and continents. */
export function pickAtlasTarget(
  state: AtlasRenderState, sx: number, sy: number, w: number, h: number,
): AtlasSelection | null {
  const { blueprint, camera, filter } = state;
  const world = screenToWorld(sx, sy, camera, w, h, getBaseScale(blueprint, w, h));
  const contMap = new Map(blueprint.continents.map((c) => [c.id, c]));

  if (camera.zoom >= 2.6) {
    for (const sector of blueprint.sectors) {
      const continent = contMap.get(sector.continentId);
      if (!continent) continue;
      for (let i = sector.entities.length - 1; i >= 0; i--) {
        const ent = sector.entities[i];
        if (!matchesFilter(ent, filter)) continue;
        if (Math.abs(world.x - ent.x) <= Math.max(ent.width * 0.5, 10) && Math.abs(world.z - ent.z) <= Math.max(ent.depth * 0.5, 10)) {
          return { type: 'entity', data: ent, sector, continent };
        }
      }
    }
  }
  if (camera.zoom >= 1.35) {
    for (const sector of blueprint.sectors) {
      if (filter === 'under-dev' && sector.buildStatus !== 'under-development') continue;
      const continent = contMap.get(sector.continentId);
      if (!continent) continue;
      if (Math.hypot(world.x - sector.center.x, world.z - sector.center.z) <= sector.radius * 0.85) {
        return { type: 'sector', data: sector, continent };
      }
    }
  }
  for (const cont of blueprint.continents) {
    if (pointInPolygon(world.x, world.z, cont.polygon)) return { type: 'continent', data: cont };
  }
  return null;
}

/** Smooth 60 FPS 2.5D Atlas renderer with zero-overlap semantic cross-fading. */
export function renderAtlas(ctx: CanvasRenderingContext2D, w: number, h: number, state: AtlasRenderState): void {
  const { blueprint, camera, time } = state;
  const baseScale = getBaseScale(blueprint, w, h);
  const s = baseScale * camera.zoom;
  const extrudeY = Math.min(24, Math.max(9, 13 * Math.pow(camera.zoom, 0.35)));
  const toScr = (wx: number, wz: number) => worldToScreen(wx, wz, camera, w, h, baseScale);

  // Cross-fade alpha ramps so labels never collide
  const continentLabelAlpha = 1 - ramp(camera.zoom, 1.35, 1.95);
  const doodleAlpha = 1 - ramp(camera.zoom, 1.35, 1.95) * 0.65 - ramp(camera.zoom, 2.35, 3.0) * 0.35;
  const sectorAlpha = ramp(camera.zoom, 1.35, 1.95);
  const sectorBadgeSoft = 1 - ramp(camera.zoom, 2.6, 3.4) * 0.72;
  const streetAlpha = ramp(camera.zoom, 2.6, 3.4);

  // 1. Sunlit turquoise ocean + gentle wave sparkles
  const ocean = ctx.createRadialGradient(w * 0.42, h * 0.36, 30, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
  ocean.addColorStop(0, '#4CC9F0');
  ocean.addColorStop(0.55, '#1E96C8');
  ocean.addColorStop(1, '#0F6B99');
  ctx.fillStyle = ocean;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  for (let i = 0; i < 20; i++) {
    const p = toScr(((i * 251) % 2600) - 1300 + Math.sin(time * 0.6 + i) * 18, ((i * 389) % 2600) - 1300 + Math.cos(time * 0.5 + i) * 8);
    if (p.x < -30 || p.x > w + 30 || p.y < -30 || p.y > h + 30) continue;
    const r = 10 + Math.sin(time * 1.4 + i) * 3;
    ctx.beginPath();
    ctx.moveTo(p.x - r, p.y);
    ctx.quadraticCurveTo(p.x - r * 0.4, p.y - 4, p.x, p.y);
    ctx.quadraticCurveTo(p.x + r * 0.4, p.y - 4, p.x + r, p.y);
    ctx.stroke();
  }

  // 2. Bridges & tactile 2.5D continents
  drawBridges(ctx, blueprint.bridges, toScr, s, camera.zoom);
  for (const cont of blueprint.continents) {
    drawContinent(ctx, cont, toScr, s, extrudeY, time, state.hoveredId === cont.id || state.selectedId === cont.id);
  }

  // 3. Subtle sector dots at overview zoom (< 1.35)
  if (camera.zoom < 1.35) {
    ctx.save();
    ctx.globalAlpha = 0.55;
    for (const sec of blueprint.sectors) {
      if (state.filter === 'under-dev' && sec.buildStatus !== 'under-development') continue;
      const p = toScr(sec.center.x, sec.center.z);
      ctx.fillStyle = sec.buildStatus === 'live' ? '#2EC4B6' : '#FF8A4C';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 4. Sector zones & highway loops (1.35+ fade-in)
  if (sectorAlpha > 0.02) drawSectors(ctx, blueprint, toScr, s, sectorAlpha, sectorBadgeSoft, state);

  // 5. Streets & 2.5D extruded buildings (2.6+ fade-in)
  if (streetAlpha > 0.02) drawStreetsAndBuildings(ctx, blueprint.sectors, toScr, s, streetAlpha, state);

  // 6. Biome doodles (soften smoothly with zoom)
  if (doodleAlpha > 0.03) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, doodleAlpha);
    for (const cont of blueprint.continents) {
      for (const d of cont.doodles) {
        const p = toScr(d.x, d.z);
        drawAtlasDoodle(ctx, d.kind, p.x, p.y, (d.scale ?? 1) * Math.min(1.35, Math.max(0.75, camera.zoom * 0.9)), time);
      }
    }
    ctx.restore();
  }

  // 7. Continent title ribbons (fade OUT cleanly 1.35 → 1.95)
  if (continentLabelAlpha > 0.02) {
    ctx.save();
    ctx.globalAlpha = continentLabelAlpha;
    for (const cont of blueprint.continents) {
      const p = toScr(cont.labelPos.x, cont.labelPos.z);
      drawRibbonLabel(ctx, cont.name, cont.subtitle, p.x, p.y, cont.accentColor);
    }
    ctx.restore();
  }

  // 8. Waypoint Flag Pin & Player marker
  if (state.activeWaypoint) {
    const wp = toScr(state.activeWaypoint.x, state.activeWaypoint.z);
    drawWaypointPin(ctx, wp.x, wp.y, state.activeWaypoint.label, time);
  }

  const pl = toScr(state.playerX, state.playerZ);
  const pulse = 1 + Math.sin(time * 4.5) * 0.28;
  ctx.save();
  ctx.translate(pl.x, pl.y);
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(0, 0, 10.5 * pulse, 0, Math.PI * 2);
  ctx.stroke();
  ctx.rotate(-state.playerYaw);
  ctx.fillStyle = '#FF6B57';
  ctx.strokeStyle = '#FFFDF7';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(0, 9.5);
  ctx.lineTo(-6.5, -5.5);
  ctx.lineTo(0, -2.5);
  ctx.lineTo(6.5, -5.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // 9. Drifting fluffy clouds (fade out cleanly past 2.0×)
  if (camera.zoom < 2.2) {
    const cloudAlpha = Math.max(0, 1 - Math.max(0, camera.zoom - 1.25) / 0.95);
    ctx.save();
    for (const c of CLOUDS) {
      const p = toScr(((c.x + time * c.speed + 1500) % 3000) - 1500, c.z);
      drawCloud(ctx, p.x, p.y, c.s * Math.min(1.15, camera.zoom * 0.9), cloudAlpha);
    }
    ctx.restore();
  }

  // 10. Golden Compass Rose & Dynamic Scale Bar
  drawCompassRose(ctx, 42, 42);
  drawScaleBar(ctx, 76, 46, s);
}

function drawContinent(
  ctx: CanvasRenderingContext2D, cont: ContinentDef,
  toScr: (wx: number, wz: number) => { x: number; y: number },
  s: number, extrudeY: number, time: number, highlighted: boolean,
): void {
  const pts = cont.polygon.map((pt) => toScr(pt.x, pt.z));
  if (cont.islets) {
    for (const isl of cont.islets) {
      const p = toScr(isl.x, isl.z);
      const rx = Math.max(7, isl.rx * s);
      const rz = Math.max(4.5, isl.rz * s);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(isl.rot);
      ctx.fillStyle = 'rgba(255,255,255,0.42)';
      ctx.beginPath(); ctx.ellipse(0, 2, rx + 5, rz + 5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = cont.cliffColor;
      ctx.beginPath(); ctx.ellipse(0, extrudeY * 0.55, rx, rz, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = cont.topColor;
      ctx.beginPath(); ctx.ellipse(0, 0, rx, rz, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }
  const wave = Math.sin(time * 2 + cont.index * 1.1) * 3;
  ctx.save();
  ctx.translate(0, extrudeY * 0.48);
  tracePoly(ctx, pts);
  ctx.strokeStyle = 'rgba(180,244,255,0.34)';
  ctx.lineWidth = 22 + wave;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.62)';
  ctx.lineWidth = 10 + wave * 0.5;
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.translate(6, extrudeY + 12);
  tracePoly(ctx, pts);
  ctx.fillStyle = 'rgba(9,54,84,0.32)';
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(0, extrudeY);
  tracePoly(ctx, pts);
  ctx.fillStyle = cont.cliffColor;
  ctx.fill();
  ctx.restore();

  ctx.save();
  tracePoly(ctx, pts);
  ctx.fillStyle = cont.topColor;
  ctx.fill();
  ctx.strokeStyle = highlighted ? '#FFE27A' : 'rgba(255,252,240,0.72)';
  ctx.lineWidth = highlighted ? 4.5 : 2.5;
  ctx.stroke();
  ctx.restore();
}

function drawBridges(
  ctx: CanvasRenderingContext2D, bridges: BridgeDef[],
  toScr: (wx: number, wz: number) => { x: number; y: number }, s: number, zoom: number,
): void {
  for (const b of bridges) {
    const a = toScr(b.from.x, b.from.z), c = toScr(b.to.x, b.to.z);
    const w = Math.max(5, Math.min(20, b.width * s * 0.75));
    ctx.strokeStyle = 'rgba(10,52,78,0.28)';
    ctx.lineWidth = w + 3;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(a.x + 3, a.y + 8); ctx.lineTo(c.x + 3, c.y + 8); ctx.stroke();
    ctx.strokeStyle = b.style === 'polar-span' ? '#D6EEFF' : '#E8C58E';
    ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(c.x, c.y); ctx.stroke();
    ctx.strokeStyle = b.style === 'sky-bridge' ? '#FF9F68' : '#FFF7E8';
    ctx.lineWidth = Math.max(1.5, w * 0.2);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(c.x, c.y); ctx.stroke();
    if (zoom >= 1.35 && zoom < 2.6) {
      const mx = (a.x + c.x) * 0.5, my = (a.y + c.y) * 0.5 - 10;
      ctx.font = '700 10px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      const tw = ctx.measureText(b.name).width + 10;
      ctx.fillStyle = 'rgba(255,250,238,0.92)';
      ctx.beginPath(); ctx.roundRect(mx - tw * 0.5, my - 9, tw, 15, 7); ctx.fill();
      ctx.fillStyle = '#2B4C5E'; ctx.fillText(b.name, mx, my + 2);
    }
  }
}

function drawSectors(
  ctx: CanvasRenderingContext2D, blueprint: PlanetBlueprint,
  toScr: (wx: number, wz: number) => { x: number; y: number },
  s: number, alpha: number, badgeSoft: number, state: AtlasRenderState,
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.setLineDash([7, 7]);
  ctx.strokeStyle = 'rgba(255,250,236,0.62)';
  ctx.lineWidth = 2.2;
  for (const cont of blueprint.continents) {
    if (cont.highwayLoop.length < 2) continue;
    ctx.beginPath();
    const st = toScr(cont.highwayLoop[0].x, cont.highwayLoop[0].z);
    ctx.moveTo(st.x, st.y);
    for (let i = 1; i < cont.highwayLoop.length; i++) {
      const p = toScr(cont.highwayLoop[i].x, cont.highwayLoop[i].z);
      ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
  }
  ctx.setLineDash([]);

  for (const sector of blueprint.sectors) {
    if (state.filter === 'under-dev' && sector.buildStatus !== 'under-development') continue;
    const c = toScr(sector.center.x, sector.center.z);
    const r = Math.max(16, sector.radius * s * 0.72);
    const isLive = sector.buildStatus === 'live';
    const hovered = state.hoveredId === sector.id;
    const active = hovered || state.selectedId === sector.id;

    ctx.beginPath();
    ctx.arc(c.x, c.y, r * (hovered ? 1.04 : 1), 0, Math.PI * 2);
    ctx.fillStyle = isLive ? 'rgba(255,250,234,0.22)' : 'rgba(255,198,130,0.2)';
    ctx.fill();
    ctx.strokeStyle = active ? '#FFE26A' : isLive ? 'rgba(255,255,255,0.85)' : 'rgba(255,138,76,0.72)';
    ctx.lineWidth = active ? 3.5 : 1.8;
    ctx.setLineDash(isLive ? [] : [5, 4]);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.save();
    ctx.globalAlpha = alpha * badgeSoft;
    ctx.translate(c.x, c.y);
    if (hovered) ctx.scale(1.08, 1.08);
    ctx.fillStyle = isLive ? '#2EC4B6' : '#FF8A4C';
    ctx.strokeStyle = active ? '#FFE26A' : '#FFFDF7';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(-16, -10, 32, 20, 10); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 10px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(sector.code, 0, 3.5);
    const label = isLive ? sector.name : `${sector.name} · Dev`;
    ctx.font = '700 10px Inter, system-ui, sans-serif';
    const tw = ctx.measureText(label).width + 10;
    ctx.fillStyle = 'rgba(255,252,244,0.92)';
    ctx.beginPath(); ctx.roundRect(-tw * 0.5, 13, tw, 15, 7); ctx.fill();
    ctx.fillStyle = isLive ? '#1F3B4D' : '#B8541A';
    ctx.fillText(label, 0, 24);
    ctx.restore();
  }
  ctx.restore();
}

function drawStreetsAndBuildings(
  ctx: CanvasRenderingContext2D, sectors: SectorBlueprint[],
  toScr: (wx: number, wz: number) => { x: number; y: number },
  s: number, alpha: number, state: AtlasRenderState,
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  for (const sector of sectors) {
    if (sector.streets.length === 0 && sector.entities.length === 0) continue;
    for (const st of sector.streets) {
      if (st.points.length < 2) continue;
      const w = Math.max(8, st.width * s);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(255,252,240,0.88)'; ctx.lineWidth = w + 4;
      ctx.beginPath();
      const first = toScr(st.points[0].x, st.points[0].z);
      ctx.moveTo(first.x, first.y);
      for (let i = 1; i < st.points.length; i++) {
        const p = toScr(st.points[i].x, st.points[i].z); ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
      ctx.strokeStyle = st.kind === 'boardwalk' ? '#D6B083' : '#738A9E';
      ctx.lineWidth = w; ctx.stroke();

      const mid = st.points[Math.floor(st.points.length / 2)];
      const mp = toScr(mid.x, mid.z);
      ctx.font = '700 10px Inter, system-ui, sans-serif'; ctx.textAlign = 'center';
      const tw = ctx.measureText(st.name).width + 10;
      ctx.fillStyle = 'rgba(255,252,245,0.92)';
      ctx.beginPath(); ctx.roundRect(mp.x - tw * 0.5, mp.y - 7, tw, 14, 7); ctx.fill();
      ctx.fillStyle = '#2B4257'; ctx.fillText(st.name, mp.x, mp.y + 3.5);
    }

    for (const ent of sector.entities) {
      if (!matchesFilter(ent, state.filter)) continue;
      const p = toScr(ent.x, ent.z);
      const hovered = state.hoveredId === ent.id;
      const active = hovered || state.selectedId === ent.id;
      const scalePop = hovered ? 1.08 : 1;
      const bw = Math.max(12, ent.width * s) * scalePop;
      const bd = Math.max(10, ent.depth * s) * scalePop;
      const bh = Math.min(20, Math.max(4, ent.height * s * 0.7));
      const pal = ENTITY_COLORS[ent.kind];
      ctx.fillStyle = 'rgba(18,42,60,0.25)';
      ctx.beginPath(); ctx.roundRect(p.x - bw * 0.5 + 4, p.y - bd * 0.5 + 6, bw, bd, 4); ctx.fill();
      ctx.fillStyle = ent.wallColor ?? pal.wall;
      ctx.beginPath(); ctx.roundRect(p.x - bw * 0.5, p.y - bd * 0.5, bw, bd, 4); ctx.fill();
      ctx.fillStyle = ent.roofColor ?? pal.roof;
      ctx.strokeStyle = active ? '#FFE26A' : 'rgba(255,255,255,0.88)';
      ctx.lineWidth = active ? 3.5 : 1.5;
      ctx.beginPath(); ctx.roundRect(p.x - bw * 0.5, p.y - bd * 0.5 - bh, bw, bd, 4); ctx.fill(); ctx.stroke();
      if (ent.kind === 'enterable-interior') {
        ctx.fillStyle = '#FFD166'; ctx.strokeStyle = '#6B4200'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.roundRect(p.x - 3.5, p.y + bd * 0.5 - 6, 7, 6, 2); ctx.fill(); ctx.stroke();
      }
      if (state.camera.zoom >= 3.0) {
        ctx.font = '700 10px Inter, system-ui, sans-serif'; ctx.textAlign = 'center';
        ctx.fillStyle = '#1D3347'; ctx.fillText(ent.name, p.x, p.y - bd * 0.5 - bh - 5);
      }
    }
  }
  ctx.restore();
}

function drawRibbonLabel(
  ctx: CanvasRenderingContext2D, name: string, subtitle: string, x: number, y: number, accent: string,
): void {
  ctx.font = '800 13px Inter, system-ui, sans-serif';
  const w = Math.max(96, ctx.measureText(name).width + 26);
  ctx.fillStyle = 'rgba(255,251,242,0.95)';
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.roundRect(x - w * 0.5, y - 17, w, 34, 12); ctx.fill(); ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#20384A'; ctx.fillText(name, x, y - 2);
  ctx.font = '600 9.5px Inter, system-ui, sans-serif';
  ctx.fillStyle = '#536D7E'; ctx.fillText(subtitle, x, y + 11);
}

function drawCloud(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, alpha: number): void {
  ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);
  ctx.globalAlpha = alpha * 0.14; ctx.fillStyle = '#0B3E5E';
  ctx.beginPath(); ctx.ellipse(8, 22, 42, 16, 0, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = alpha * 0.72; ctx.fillStyle = '#FFFFFF';
  ctx.beginPath(); ctx.arc(-20, 4, 18, 0, Math.PI * 2); ctx.arc(0, -6, 24, 0, Math.PI * 2); ctx.arc(22, 4, 17, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
