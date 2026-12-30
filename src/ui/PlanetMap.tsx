import { useCallback, useEffect, useRef, useState } from 'react';
import { Compass, Minus, Plus, RotateCcw, X } from 'lucide-react';
import type { LevelDefinition } from '../core/types';
import { SOLTERRA_BLUEPRINT } from '../game/planets/solterra/macro-map';
import type { ContinentDef } from '../game/world/BlueprintTypes';
import { useGameStore, type ActiveWaypoint } from '../state/useGameStore';
import { BackButton } from './common/BackButton';
import {
  getBaseScale,
  pickAtlasTarget,
  renderAtlas,
  screenToWorld,
  type AtlasCamera,
  type AtlasLayerFilter,
  type AtlasSelection,
} from './map/AtlasRenderer';
import { AtlasInspector } from './map/AtlasInspector';

interface PlanetMapProps {
  level: LevelDefinition;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  exploredSet: Set<string>;
  exploredPercent: number;
  onClose: () => void;
}

interface FlyToAnim {
  sx: number;
  sz: number;
  szoom: number;
  tx: number;
  tz: number;
  tzoom: number;
  start: number;
  duration: number;
}

const DEFAULT_CAM: AtlasCamera = { x: 0, z: 0, zoom: 0.92 };
const MIN_ZOOM = 0.45;
const MAX_ZOOM = 10.0;

const FILTERS: { id: AtlasLayerFilter; label: string; dot: string }[] = [
  { id: 'all', label: 'All', dot: '#FFB703' },
  { id: 'enterable', label: 'Enterable', dot: '#48BFE3' },
  { id: 'static', label: 'Static', dot: '#F4A261' },
  { id: 'toys-landmarks', label: 'Toys & Landmarks', dot: '#FF7D85' },
  { id: 'under-dev', label: 'Under Dev', dot: '#FF8A4C' },
];

/**
 * Cute, sunlit 2.5D Interactive World Atlas (toggled with M).
 */
export function PlanetMap({
  level,
  playerX,
  playerZ,
  playerYaw,
  exploredPercent,
  onClose,
}: PlanetMapProps) {
  const blueprint = SOLTERRA_BLUEPRINT;
  const activeWaypoint = useGameStore((s) => s.activeWaypoint);
  const setActiveWaypoint = useGameStore((s) => s.setActiveWaypoint);

  const backdropRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const camRef = useRef<AtlasCamera>({ ...DEFAULT_CAM });
  const flyRef = useRef<FlyToAnim | null>(null);
  const velRef = useRef<{ vx: number; vz: number }>({ vx: 0, vz: 0 });
  const dragRef = useRef<{ active: boolean; moved: boolean; lx: number; ly: number }>({
    active: false,
    moved: false,
    lx: 0,
    ly: 0,
  });
  const pinchDistRef = useRef<number | null>(null);
  const hoveredIdRef = useRef<string | null>(null);

  const [filter, setFilter] = useState<AtlasLayerFilter>('all');
  const [selection, setSelection] = useState<AtlasSelection | null>(null);
  const [zoomReadout, setZoomReadout] = useState<number>(DEFAULT_CAM.zoom);

  const clampCam = useCallback((c: AtlasCamera): AtlasCamera => {
    const bound = blueprint.halfSize * 0.92;
    return {
      x: Math.max(-bound, Math.min(bound, c.x)),
      z: Math.max(-bound, Math.min(bound, c.z)),
      zoom: Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, c.zoom)),
    };
  }, [blueprint.halfSize]);

  const startFlyTo = useCallback((x: number, z: number, zoom: number, duration = 420) => {
    const target = clampCam({ x, z, zoom });
    velRef.current = { vx: 0, vz: 0 };
    flyRef.current = {
      sx: camRef.current.x,
      sz: camRef.current.z,
      szoom: camRef.current.zoom,
      tx: target.x,
      tz: target.z,
      tzoom: target.zoom,
      start: performance.now(),
      duration,
    };
  }, [clampCam]);

  const jumpToContinent = useCallback((cont: ContinentDef) => {
    startFlyTo(cont.labelPos.x, cont.labelPos.z, 1.55);
    setSelection({ type: 'continent', data: cont });
  }, [startFlyTo]);

  const zoomBy = useCallback((factor: number) => {
    const cur = flyRef.current ? { x: flyRef.current.tx, z: flyRef.current.tz, zoom: flyRef.current.tzoom } : camRef.current;
    startFlyTo(cur.x, cur.z, cur.zoom * factor, 240);
  }, [startFlyTo]);

  const resetView = useCallback(() => {
    startFlyTo(DEFAULT_CAM.x, DEFAULT_CAM.z, DEFAULT_CAM.zoom);
  }, [startFlyTo]);

  const handleToggleWaypoint = useCallback((wp: ActiveWaypoint) => {
    const isSame = activeWaypoint && Math.abs(activeWaypoint.x - wp.x) < 1 && Math.abs(activeWaypoint.z - wp.z) < 1;
    setActiveWaypoint(isSame ? null : wp);
  }, [activeWaypoint, setActiveWaypoint]);

  const handleDevTeleport = useCallback((x: number, z: number) => {
    const dev = (window as unknown as { __oddbitDev?: { teleport?: (x: number, z: number) => void } }).__oddbitDev;
    if (dev?.teleport) {
      const safeX = Math.max(-220, Math.min(220, x));
      const safeZ = Math.max(-220, Math.min(220, z));
      dev.teleport(safeX, safeZ);
      onClose();
    }
  }, [onClose]);

  const currentSelectionId = selection ? selection.data.id : null;

  useEffect(() => {
    const backdrop = backdropRef.current;
    const canvas = canvasRef.current;
    if (!backdrop || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const handleNativeWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (!canvas.contains(e.target as Node)) return;
      flyRef.current = null;
      velRef.current = { vx: 0, vz: 0 };

      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const cur = camRef.current;
      const baseScale = getBaseScale(blueprint, rect.width, rect.height);
      const oldS = baseScale * cur.zoom;
      const wx = cur.x + (sx - rect.width * 0.5) / oldS;
      const wz = cur.z + (sy - rect.height * 0.5) / oldS;
      const zoomFactor = e.ctrlKey ? Math.exp(-e.deltaY * 0.01) : e.deltaY < 0 ? 1.15 : 0.87;
      const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, cur.zoom * zoomFactor));
      const newS = baseScale * nextZoom;
      camRef.current = clampCam({
        x: wx - (sx - rect.width * 0.5) / newS,
        z: wz - (sy - rect.height * 0.5) / newS,
        zoom: nextZoom,
      });
    };

    const blockZoom = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
    };
    const handleTouchPrevent = (e: TouchEvent) => {
      if (e.touches.length >= 2) e.preventDefault();
    };

    backdrop.addEventListener('wheel', handleNativeWheel, { passive: false });
    backdrop.addEventListener('touchmove', handleTouchPrevent, { passive: false });
    backdrop.addEventListener('gesturestart', blockZoom, { passive: false });
    backdrop.addEventListener('gesturechange', blockZoom, { passive: false });

    let raf = 0;
    let lastZoomUi = 0;
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const nw = Math.max(1, Math.round(rect.width * dpr));
      const nh = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== nw || canvas.height !== nh) {
        canvas.width = nw;
        canvas.height = nh;
      }
    };
    resize();
    window.addEventListener('resize', resize);

    const frame = (now: number) => {
      const fly = flyRef.current;
      if (fly) {
        const t = Math.min(1, (now - fly.start) / fly.duration);
        const ease = 1 - Math.pow(1 - t, 3); // cubic ease-out
        camRef.current = {
          x: fly.sx + (fly.tx - fly.sx) * ease,
          z: fly.sz + (fly.tz - fly.sz) * ease,
          zoom: fly.szoom + (fly.tzoom - fly.szoom) * ease,
        };
        if (t >= 1) flyRef.current = null;
      } else if (!dragRef.current.active) {
        const v = velRef.current;
        if (Math.abs(v.vx) > 0.08 || Math.abs(v.vz) > 0.08) {
          camRef.current = clampCam({
            x: camRef.current.x + v.vx,
            z: camRef.current.z + v.vz,
            zoom: camRef.current.zoom,
          });
          v.vx *= 0.88;
          v.vz *= 0.88;
        }
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.width / dpr;
      const h = canvas.height / dpr;
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderAtlas(ctx, w, h, {
        blueprint,
        camera: camRef.current,
        time: now * 0.001,
        playerX,
        playerZ,
        playerYaw,
        filter,
        hoveredId: hoveredIdRef.current,
        selectedId: currentSelectionId,
        activeWaypoint,
      });
      ctx.restore();

      if (now - lastZoomUi > 110) {
        lastZoomUi = now;
        setZoomReadout(camRef.current.zoom);
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      backdrop.removeEventListener('wheel', handleNativeWheel);
      backdrop.removeEventListener('touchmove', handleTouchPrevent);
      backdrop.removeEventListener('gesturestart', blockZoom);
      backdrop.removeEventListener('gesturechange', blockZoom);
    };
  }, [blueprint, clampCam, playerX, playerZ, playerYaw, filter, currentSelectionId, activeWaypoint]);

  const getLocalPos = (clientX: number, clientY: number) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return { sx: 0, sy: 0, w: 1, h: 1 };
    return { sx: clientX - rect.left, sy: clientY - rect.top, w: rect.width, h: rect.height };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    flyRef.current = null;
    velRef.current = { vx: 0, vz: 0 };
    dragRef.current = { active: true, moved: false, lx: e.clientX, ly: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { sx, sy, w, h } = getLocalPos(e.clientX, e.clientY);
    if (dragRef.current.active) {
      const dx = e.clientX - dragRef.current.lx;
      const dy = e.clientY - dragRef.current.ly;
      if (Math.hypot(dx, dy) > 5) dragRef.current.moved = true;
      dragRef.current.lx = e.clientX;
      dragRef.current.ly = e.clientY;
      const s = getBaseScale(blueprint, w, h) * camRef.current.zoom;
      const stepX = -dx / s;
      const stepZ = -dy / s;
      camRef.current = clampCam({
        x: camRef.current.x + stepX,
        z: camRef.current.z + stepZ,
        zoom: camRef.current.zoom,
      });
      velRef.current = { vx: stepX, vz: stepZ };
      return;
    }
    const hit = pickAtlasTarget(
      { blueprint, camera: camRef.current, time: 0, playerX, playerZ, playerYaw, filter, hoveredId: null, selectedId: null, activeWaypoint },
      sx, sy, w, h,
    );
    hoveredIdRef.current = hit ? hit.data.id : null;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const wasMoved = dragRef.current.moved;
    dragRef.current.active = false;
    if (!wasMoved) {
      const { sx, sy, w, h } = getLocalPos(e.clientX, e.clientY);
      const hit = pickAtlasTarget(
        { blueprint, camera: camRef.current, time: 0, playerX, playerZ, playerYaw, filter, hoveredId: null, selectedId: null, activeWaypoint },
        sx, sy, w, h,
      );
      setSelection(hit);
    }
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const { sx, sy, w, h } = getLocalPos(e.clientX, e.clientY);
    const world = screenToWorld(sx, sy, camRef.current, w, h, getBaseScale(blueprint, w, h));
    startFlyTo(world.x, world.z, Math.min(MAX_ZOOM, camRef.current.zoom * 1.75), 360);
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (e.touches.length === 2) {
      flyRef.current = null;
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY,
      );
      if (pinchDistRef.current) {
        camRef.current = clampCam({ ...camRef.current, zoom: camRef.current.zoom * (dist / pinchDistRef.current) });
      }
      pinchDistRef.current = dist;
    }
  };

  const tierLabel = zoomReadout >= 2.6 ? 'Street & Building View' : zoomReadout >= 1.35 ? 'Sector View' : 'World Overview';

  return (
    <div ref={backdropRef} className="atlas-backdrop" onClick={onClose}>
      <div className="atlas-shell" onClick={(e) => e.stopPropagation()}>
        <div className="atlas-topbar">
          <div className="atlas-title-group">
            <BackButton onClick={onClose} ariaLabel="Close Atlas" />
            <span className="atlas-compass-badge"><Compass size={18} /></span>
            <div>
              <h2>{blueprint.name} World Atlas</h2>
              <div className="atlas-subtitle">
                {level.name} · {exploredPercent}% Explored · {tierLabel} ({zoomReadout.toFixed(1)}×)
              </div>
            </div>
          </div>
          <div className="atlas-chip-row">
            {blueprint.continents.map((c) => (
              <button
                key={c.id}
                type="button"
                className={`atlas-chip ${selection?.data.id === c.id ? 'active' : ''}`}
                style={{ '--chip-accent': c.accentColor } as React.CSSProperties}
                onClick={() => jumpToContinent(c)}
              >
                {c.name}
              </button>
            ))}
          </div>
          <button type="button" className="atlas-close-btn" onClick={onClose} aria-label="Close Atlas">
            <X size={15} /> Close (M)
          </button>
        </div>

        <div className="atlas-stage">
          <canvas
            ref={canvasRef}
            className="atlas-canvas"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={() => { dragRef.current.active = false; }}
            onDoubleClick={handleDoubleClick}
            onTouchMove={handleTouchMove}
            onTouchEnd={() => { pinchDistRef.current = null; }}
          />

          <div className="atlas-zoom-controls">
            <button type="button" className="atlas-round-btn" onClick={() => zoomBy(1.35)} aria-label="Zoom in"><Plus size={16} /></button>
            <button type="button" className="atlas-round-btn" onClick={() => zoomBy(0.74)} aria-label="Zoom out"><Minus size={16} /></button>
            <button type="button" className="atlas-round-btn" onClick={resetView} aria-label="Reset view"><RotateCcw size={15} /></button>
          </div>

          <div className="atlas-legend">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                className={`atlas-filter-pill ${filter === f.id ? 'active' : ''}`}
                onClick={() => setFilter(f.id)}
              >
                <span className="atlas-dot" style={{ background: f.dot }} />
                {f.label}
              </button>
            ))}
          </div>

          {selection && (
            <AtlasInspector
              selection={selection}
              activeWaypoint={activeWaypoint}
              onClose={() => setSelection(null)}
              onFlyHere={(x, z, zoom) => startFlyTo(x, z, zoom)}
              onToggleWaypoint={handleToggleWaypoint}
              onDevTeleport={handleDevTeleport}
            />
          )}
        </div>
      </div>
    </div>
  );
}
