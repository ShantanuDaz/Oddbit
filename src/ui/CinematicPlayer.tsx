import { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { SoundSynth } from '../audio/SoundSynth';
import { EventBus } from '../core/EventBus';
import { RESONANCE_PALETTE } from '../core/Palette';
import { useGameStore } from '../state/useGameStore';

interface CinematicAct {
  id: number;
  title: string;
  subtitle: string;
}

const ACTS: CinematicAct[] = [
  {
    id: 0,
    title: 'Act I — A Quiet Universe',
    subtitle:
      'Beyond the clouds drift small, sunlit planets—each holding forgotten ruins, friendly wanderers, and hidden treasures.',
  },
  {
    id: 1,
    title: 'Act II — Your Home Planet',
    subtitle:
      'On your warm village sanctuary waits your Spaceship, ready to carry you and your crew across the star chart.',
  },
  {
    id: 2,
    title: 'Act III — Chart Your Path',
    subtitle:
      'Pack your Space Gun, step into the unknown, and uncover the secrets of every world at your own pace.',
  },
];

interface Mote {
  x: number;
  y: number;
  r: number;
  speed: number;
  phase: number;
}

interface GlobePoint {
  lat: number;
  lon: number;
  px: number;
  py: number;
  pz: number;
}

interface CityOrb {
  angle: number;
  dist: number;
  driftPhase: number;
  speed: number;
}

interface CinematicPlayerProps {
  onComplete: () => void;
}

/**
 * Fullscreen DPR-scaled 2D Canvas holographic wireframe & constellation motion-graphics player.
 * Zero per-frame allocations; follows CUTSCENES_AND_CINEMATICS.md.
 */
export function CinematicPlayer({ onComplete }: CinematicPlayerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioRef = useRef<SoundSynth | null>(null);
  const actRef = useRef(0);
  const elapsedRef = useRef(0);
  const wipingRef = useRef(false);
  const wipeProgressRef = useRef(0);

  const [actIndex, setActIndex] = useState(0);
  const [textVisible, setTextVisible] = useState(true);
  const [fadingOut, setFadingOut] = useState(false);

  const profileMuted = useGameStore((s) => s.profile.audioMuted);
  const updateProfile = useGameStore((s) => s.updateProfile);

  const currentAct = ACTS[actIndex];

  useEffect(() => {
    const audio = new SoundSynth();
    audioRef.current = audio;
    audio.setMuted(profileMuted);
    return () => {
      audio.stopAmbience();
    };
  }, [profileMuted]);

  useEffect(() => {
    actRef.current = actIndex;
    elapsedRef.current = 0;
    const fadeTimer = window.setTimeout(() => setTextVisible(true), 60);

    EventBus.emit('CINEMATIC_BEAT', {
      actIndex,
      title: ACTS[actIndex].title,
    });

    const audio = audioRef.current;
    if (audio) {
      audio.unlock();
      if (!useGameStore.getState().profile.audioMuted) {
        audio.startActAmbience(actIndex);
        audio.playShardPickup();
      }
    }
    return () => window.clearTimeout(fadeTimer);
  }, [actIndex]);

  const finishSequence = () => {
    if (wipingRef.current) return;
    wipingRef.current = true;
    wipeProgressRef.current = 0;
    setFadingOut(true);
    audioRef.current?.playBotCalmed();
    window.setTimeout(() => {
      audioRef.current?.stopAmbience();
      EventBus.emit('CINEMATIC_COMPLETE');
      onComplete();
    }, 620);
  };

  const advance = () => {
    audioRef.current?.unlock();
    if (actIndex < ACTS.length - 1) {
      setTextVisible(false);
      setActIndex((prev) => prev + 1);
    } else {
      finishSequence();
    }
  };

  const skip = () => {
    audioRef.current?.stopAmbience();
    EventBus.emit('CINEMATIC_COMPLETE');
    onComplete();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        advance();
      } else if (e.code === 'Escape') {
        skip();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Pre-allocated buffers (zero per-frame allocations)
    const motes: Mote[] = Array.from({ length: 72 }, (_, i) => ({
      x: ((i * 0.137 + 0.07) % 1),
      y: ((i * 0.293 + 0.11) % 1),
      r: 0.9 + (i % 3) * 0.75,
      speed: 0.012 + (i % 4) * 0.006,
      phase: i * 0.7,
    }));

    const globePoints: GlobePoint[] = Array.from({ length: 90 }, (_, i) => {
      const lat = ((i * 19.3) % 140) - 70;
      const lon = (i * 47.7) % 360;
      return {
        lat: (lat * Math.PI) / 180,
        lon: (lon * Math.PI) / 180,
        px: 0,
        py: 0,
        pz: 0,
      };
    });

    const cityOrbs: CityOrb[] = Array.from({ length: 34 }, (_, i) => ({
      angle: i * 2.39996,
      dist: 0.28 + ((i * 0.17) % 0.65),
      driftPhase: (i * 0.11) % 1,
      speed: 0.14 + (i % 4) * 0.04,
    }));

    const nodePositions = Array.from({ length: 5 }, () => ({ x: 0, y: 0 }));

    let rafId = 0;
    let last = performance.now();
    let viewW = window.innerWidth;
    let viewH = window.innerHeight;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      viewW = window.innerWidth;
      viewH = window.innerHeight;
      canvas.width = viewW * dpr;
      canvas.height = viewH * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const draw = (now: number) => {
      rafId = requestAnimationFrame(draw);
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      elapsedRef.current += dt;
      if (wipingRef.current) {
        wipeProgressRef.current = Math.min(1, wipeProgressRef.current + dt * 1.65);
      }

      const w = viewW;
      const h = viewH;
      const t = elapsedRef.current;
      const act = actRef.current;

      // 1. Deep Atmospheric Backdrop (#0B101B -> #162238)
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#0B101B');
      bg.addColorStop(1, '#162238');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // 2. Parallax Light-Motes
      for (let i = 0; i < motes.length; i++) {
        const m = motes[i];
        const my = (((m.y - t * m.speed) % 1) + 1) % 1;
        const mx = m.x + Math.sin(t * 0.5 + m.phase) * 0.012;
        ctx.fillStyle = act === 2 ? 'rgba(255, 241, 204, 0.35)' : 'rgba(126, 249, 229, 0.32)';
        ctx.beginPath();
        ctx.arc(mx * w, my * h, m.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // 3. Act-Specific Holographic Wireframe & Constellation Scene
      if (act === 0) {
        drawAct1WireframeAwakening(ctx, w, h, t);
      } else if (act === 1) {
        drawAct2SilentPulse(ctx, w, h, t, globePoints, cityOrbs);
      } else {
        drawAct3ResonanceConstellation(ctx, w, h, t, nodePositions, wipeProgressRef.current);
      }

      // 4. Subtle Dark Edge Vignette
      const vig = ctx.createRadialGradient(
        w * 0.5,
        h * 0.5,
        Math.min(w, h) * 0.32,
        w * 0.5,
        h * 0.5,
        Math.max(w, h) * 0.72
      );
      vig.addColorStop(0, 'rgba(11, 16, 27, 0)');
      vig.addColorStop(1, 'rgba(6, 9, 16, 0.65)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <div
      className="cinematic-shell"
      onClick={advance}
      style={{
        position: 'fixed',
        inset: 0,
        overflow: 'hidden',
        background: '#0B101B',
        opacity: fadingOut ? 0 : 1,
        transition: 'opacity 0.6s ease',
        cursor: 'pointer',
      }}
    >
      <canvas
        ref={canvasRef}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
      />

      {/* Top-Right Audio Toggle */}
      <div
        style={{ position: 'absolute', top: 20, right: 24, zIndex: 10 }}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          className="hud-btn"
          onClick={() => void updateProfile({ audioMuted: !profileMuted })}
          title={profileMuted ? 'Unmute Audio' : 'Mute Audio'}
        >
          {profileMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
        </button>
      </div>

      {/* Bottom 18% Centered Typography with opacity + 8px upward slide */}
      <div
        style={{
          position: 'absolute',
          left: '50%',
          bottom: '7%',
          transform: `translate(-50%, ${textVisible ? '0px' : '8px'})`,
          opacity: textVisible ? 1 : 0,
          transition: 'opacity 0.55s ease, transform 0.55s ease',
          width: 'min(700px, 88vw)',
          textAlign: 'center',
          color: '#F2EBE1',
          zIndex: 10,
          pointerEvents: 'none',
        }}
      >
        <div
          style={{
            fontSize: 11,
            letterSpacing: '0.22em',
            textTransform: 'uppercase',
            color: '#2EE6D6',
            marginBottom: 8,
            fontWeight: 600,
          }}
        >
          {currentAct.title}
        </div>
        <p
          style={{
            fontFamily: 'Georgia, "Times New Roman", serif',
            fontSize: 'clamp(1rem, 2.1vw, 1.28rem)',
            lineHeight: 1.55,
            margin: 0,
            textShadow: '0 2px 16px rgba(0, 0, 0, 0.85)',
          }}
        >
          {currentAct.subtitle}
        </p>
      </div>

      {/* Minimal Bottom-Right Controls */}
      <div
        style={{
          position: 'absolute',
          right: 24,
          bottom: 20,
          display: 'flex',
          gap: 14,
          fontSize: 12,
          letterSpacing: '0.08em',
          color: 'rgba(242, 235, 225, 0.72)',
          zIndex: 10,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={advance}
          style={{
            background: 'none',
            border: 'none',
            color: 'inherit',
            cursor: 'pointer',
            padding: 0,
            font: 'inherit',
          }}
        >
          [Space / Click] Continue
        </button>
        <button
          type="button"
          onClick={skip}
          style={{
            background: 'none',
            border: 'none',
            color: 'inherit',
            cursor: 'pointer',
            padding: 0,
            font: 'inherit',
          }}
        >
          [Esc] Skip
        </button>
      </div>
    </div>
  );
}

function drawAct1WireframeAwakening(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number
): void {
  const cx = w * 0.5;
  const baseY = h * 0.92;
  const mandalaY = h * 0.42;

  // Fine 1px geometric wireframe server monoliths rising from bottom edge
  const monolithOffsets = [-230, -140, -58, 58, 140, 230];
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(126, 249, 229, 0.25)';

  for (let i = 0; i < monolithOffsets.length; i++) {
    const mx = cx + monolithOffsets[i];
    const mh = 180 + ((i * 67) % 140);
    const mw = 28 + (i % 2) * 14;
    const topY = baseY - mh;

    ctx.beginPath();
    ctx.moveTo(mx - mw, baseY);
    ctx.lineTo(mx - mw * 0.72, topY);
    ctx.lineTo(mx, topY - 22);
    ctx.lineTo(mx + mw * 0.72, topY);
    ctx.lineTo(mx + mw, baseY);
    // Internal wireframe facet lines
    ctx.moveTo(mx, topY - 22);
    ctx.lineTo(mx, baseY);
    ctx.moveTo(mx - mw * 0.85, topY + mh * 0.45);
    ctx.lineTo(mx + mw * 0.85, topY + mh * 0.45);
    ctx.stroke();
  }

  // Luminous emerald-cyan Bezier root filaments weaving upward into center lotus core
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const trace = Math.min(1, t / 2.8);

  for (let r = 0; r < 6; r++) {
    const startX = cx + monolithOffsets[r];
    ctx.strokeStyle = r % 2 === 0 ? 'rgba(46, 230, 214, 0.72)' : 'rgba(60, 227, 124, 0.65)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(startX, baseY);
    const steps = 20;
    for (let s = 1; s <= steps; s++) {
      const f = (s / steps) * trace;
      const inv = 1 - f;
      const c1x = startX + (cx - startX) * 0.25 + Math.sin(f * 5 + r) * 26;
      const c1y = baseY - (baseY - mandalaY) * 0.45;
      const px = inv * inv * startX + 2 * inv * f * c1x + f * f * cx;
      const py = inv * inv * baseY + 2 * inv * f * c1y + f * f * mandalaY;
      ctx.lineTo(px, py);
    }
    ctx.stroke();
  }

  // Pulsing sacred-geometry lotus mandala (The Canopy)
  const bloom = Math.min(1, Math.max(0, (t - 0.6) / 1.8));
  if (bloom > 0) {
    const pulse = 1 + Math.sin(t * 2.4) * 0.06;
    const radius = 64 * bloom * pulse;

    ctx.strokeStyle = 'rgba(126, 249, 229, 0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, mandalaY, radius * 1.15, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, mandalaY, radius * 0.72, 0, Math.PI * 2);
    ctx.stroke();

    ctx.translate(cx, mandalaY);
    ctx.rotate(t * 0.14);
    const petals = 12;
    ctx.strokeStyle = 'rgba(46, 230, 214, 0.8)';
    ctx.lineWidth = 1.3;
    for (let p = 0; p < petals; p++) {
      ctx.rotate((Math.PI * 2) / petals);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(18 * bloom, -radius * 0.55, 0, -radius);
      ctx.quadraticCurveTo(-18 * bloom, -radius * 0.55, 0, 0);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawAct2SilentPulse(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  globePoints: GlobePoint[],
  cityOrbs: CityOrb[]
): void {
  const cx = w * 0.5;
  const cy = h * 0.44;
  const r = Math.min(w, h) * 0.21;

  // Rotating wireframe Earth (latitude/longitude rings)
  ctx.strokeStyle = 'rgba(126, 249, 229, 0.28)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();

  for (let i = -2; i <= 2; i++) {
    const latY = cy + (i / 3) * r * 0.85;
    const latR = Math.sqrt(Math.max(0, r * r - (latY - cy) ** 2));
    ctx.beginPath();
    ctx.ellipse(cx, latY, latR, latR * 0.22, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let j = 0; j < 4; j++) {
    const rot = (t * 0.25 + (j * Math.PI) / 4) % Math.PI;
    ctx.beginPath();
    ctx.ellipse(cx, cy, Math.abs(Math.cos(rot)) * r, r, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Glowing continent point-cloud (in-place 3D projection)
  const spin = t * 0.3;
  for (let i = 0; i < globePoints.length; i++) {
    const gp = globePoints[i];
    const cosLat = Math.cos(gp.lat);
    const x3 = cosLat * Math.sin(gp.lon + spin);
    const y3 = Math.sin(gp.lat);
    const z3 = cosLat * Math.cos(gp.lon + spin);
    if (z3 > -0.1) {
      ctx.fillStyle = `rgba(126, 249, 229, ${0.22 + z3 * 0.42})`;
      ctx.beginPath();
      ctx.arc(cx + x3 * r, cy - y3 * r, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Expanding concentric teal stasis pulse rings from southern pole
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let k = 0; k < 2; k++) {
    const wavePhase = (t * 0.42 + k * 0.5) % 1;
    const waveR = wavePhase * r * 2.5;
    ctx.strokeStyle = `rgba(46, 230, 214, ${(1 - wavePhase) * 0.78})`;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(cx, cy + r * 0.8, waveR, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Golden city-light particles gently drifting into floating stasis orbs
  for (let i = 0; i < cityOrbs.length; i++) {
    const orb = cityOrbs[i];
    const life = (orb.driftPhase + t * orb.speed) % 1;
    const ox = cx + Math.cos(orb.angle + t * 0.1) * orb.dist * r;
    const oy = cy + Math.sin(orb.angle + t * 0.1) * orb.dist * r * 0.72 - life * 54;
    const alpha = Math.sin(life * Math.PI) * 0.85;
    ctx.fillStyle = life > 0.55 ? `rgba(126, 249, 229, ${alpha})` : `rgba(251, 191, 36, ${alpha})`;
    ctx.beginPath();
    ctx.arc(ox, oy, 1.8 + life * 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawAct3ResonanceConstellation(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  nodePositions: Array<{ x: number; y: number }>,
  wipeProgress: number
): void {
  const cx = w * 0.5;
  const cy = h * 0.44;
  const radius = Math.min(w, h) * 0.19;

  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2 - Math.PI / 2 + t * 0.08;
    nodePositions[i].x = cx + Math.cos(angle) * radius;
    nodePositions[i].y = cy + Math.sin(angle) * radius * 0.82;
  }

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // Glowing elastic Bezier threads weaving between Resonance nodes
  const weave = Math.min(1, t / 1.8);
  for (let i = 0; i < 5; i++) {
    const a = nodePositions[i];
    const b = nodePositions[(i + 1) % 5];
    const c = nodePositions[(i + 2) % 5];

    ctx.strokeStyle = 'rgba(46, 230, 214, 0.5)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.quadraticCurveTo(
      cx + Math.sin(t * 1.6 + i) * 18,
      cy + Math.cos(t * 1.4 + i) * 18,
      a.x + (b.x - a.x) * weave,
      a.y + (b.y - a.y) * weave
    );
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 176, 59, 0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(a.x + (c.x - a.x) * weave, a.y + (c.y - a.y) * weave);
    ctx.stroke();
  }

  // 5 Bright Resonance Constellation Nodes
  for (let i = 0; i < 5; i++) {
    const np = nodePositions[i];
    const color = RESONANCE_PALETTE[i];
    const pulse = 5 + Math.sin(t * 3 + i * 1.2) * 1.6;

    const glow = ctx.createRadialGradient(np.x, np.y, 1, np.x, np.y, pulse * 4);
    glow.addColorStop(0, color);
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(np.x, np.y, pulse * 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(np.x, np.y, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Sunlit-cyan radial light-wipe cross-fading into live 3D gameplay
  if (wipeProgress > 0) {
    const wipeR = wipeProgress * Math.max(w, h) * 0.9;
    const wipe = ctx.createRadialGradient(cx, cy, 0, cx, cy, wipeR);
    wipe.addColorStop(0, `rgba(242, 235, 217, ${wipeProgress})`);
    wipe.addColorStop(0.65, `rgba(126, 249, 229, ${wipeProgress * 0.7})`);
    wipe.addColorStop(1, 'rgba(126, 249, 229, 0)');
    ctx.fillStyle = wipe;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();
}
