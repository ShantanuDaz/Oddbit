import { useEffect, useRef, useState } from 'react';
import { ArrowUp, Crosshair, Flame, RotateCw, Sword } from 'lucide-react';
import { CONTROLLER_CONFIG } from '../controls/ControllerConfig';
import type { InputController } from '../controls/InputController';
import { EventBus } from '../core/EventBus';
import { useGameStore } from '../state/useGameStore';

interface TouchControlsUIProps {
  inputManager: InputController | null;
}

const STICK_RADIUS = 56;
const STICK_MAX_RADIUS = 56;
const SPRINT_THRESHOLD = 0.82;
const LOOK_DEADZONE_PX = 3;
const JUMP_DRAG_DEADZONE_PX = 5;
const FUEL_RING_RADIUS = 35;
const FUEL_RING_CIRCUMFERENCE = 2 * Math.PI * FUEL_RING_RADIUS;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function getViewportBounds(): { w: number; h: number } {
  if (typeof window === 'undefined') return { w: 852, h: 393 };
  return {
    w: window.visualViewport?.width ?? window.innerWidth,
    h: window.visualViewport?.height ?? window.innerHeight,
  };
}

function safeCapture(el: Element, pointerId: number): void {
  try {
    el.setPointerCapture(pointerId);
  } catch {
    // Ignore capture errors on synthetic or already-released pointers.
  }
}

function stripPromptPrefix(label: string): string {
  return label
    .replace(/^\[[^\]]+\]\s*/i, '')
    .replace(/^tap\s+/i, '')
    .trim();
}

export function TouchControlsUI({ inputManager }: TouchControlsUIProps) {
  const nearbyInteract = useGameStore((s) => s.nearbyInteractLabel);
  const heroAirborne = useGameStore((s) => s.heroAirborne);
  const activeTablet = useGameStore((s) => s.activeTablet);

  const [stickOrigin, setStickOrigin] = useState<{ x: number; y: number } | null>(null);
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const [isSprinting, setIsSprinting] = useState(false);
  const [weapon, setWeapon] = useState<'gun' | 'sword'>('sword');
  const [atkHeld, setAtkHeld] = useState(false);
  const [dragAimActive, setDragAimActive] = useState(false);
  const [jumpHeld, setJumpHeld] = useState(false);
  const [jumpDragSteering, setJumpDragSteering] = useState(false);
  const [jetpackFuel, setJetpackFuel] = useState(1);
  const [jetpackActive, setJetpackActive] = useState(false);
  const [showPortraitHint, setShowPortraitHint] = useState(false);
  const [portraitDismissed, setPortraitDismissed] = useState(false);

  // Live visualViewport dimensions (immune to mobile browser URL/gesture bar chrome).
  const viewportRef = useRef<{ w: number; h: number }>(getViewportBounds());

  // Independent pointerId tracking so left stick, right orbit, drag-aim fire & jump-look never fight.
  const stickPointerIdRef = useRef<number | null>(null);
  const stickCenterRef = useRef({ x: 0, y: 0 });
  const lookPointerIdRef = useRef<number | null>(null);
  const lastLookRef = useRef({ x: 0, y: 0 });
  const lookActivatedRef = useRef(false);
  const atkPointerIdRef = useRef<number | null>(null);
  const lastAtkPosRef = useRef({ x: 0, y: 0 });
  const jumpPointerIdRef = useRef<number | null>(null);
  const jumpStartPosRef = useRef({ x: 0, y: 0 });
  const lastJumpPosRef = useRef({ x: 0, y: 0 });
  const jumpDragActivatedRef = useRef(false);

  useEffect(() => {
    const unsubs = [
      EventBus.on('WEAPON_CHANGED', ({ weapon: next }) => setWeapon(next)),
      EventBus.on('JETPACK_UPDATE', ({ fuel, active }) => {
        setJetpackFuel(fuel);
        setJetpackActive(active);
      }),
    ];
    return () => {
      for (const unsub of unsubs) unsub();
    };
  }, []);

  useEffect(() => {
    const updateViewport = () => {
      const next = getViewportBounds();
      viewportRef.current = next;
      setShowPortraitHint(next.h > next.w && next.w < 600);
    };
    updateViewport();
    const vv = window.visualViewport;
    window.addEventListener('resize', updateViewport);
    window.addEventListener('orientationchange', updateViewport);
    vv?.addEventListener('resize', updateViewport);
    return () => {
      window.removeEventListener('resize', updateViewport);
      window.removeEventListener('orientationchange', updateViewport);
      vv?.removeEventListener('resize', updateViewport);
    };
  }, []);

  if (activeTablet) {
    return null;
  }

  /* Left Half (0%–50%): Appear-on-Touch Floating Move Stick with Outer-Rim Auto-Sprint */
  const updateStick = (clientX: number, clientY: number) => {
    const dx = clientX - stickCenterRef.current.x;
    const dy = clientY - stickCenterRef.current.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, STICK_MAX_RADIUS);
    const rawMag = clamped / STICK_MAX_RADIUS;
    const deadzone = CONTROLLER_CONFIG.mouse.touchJoystickDeadzone;

    if (dist <= 0.001 || rawMag < deadzone) {
      setKnobOffset({ x: 0, y: 0 });
      setIsSprinting(false);
      inputManager?.setTouchMove(0, 0, false);
      return;
    }

    const dirX = dx / dist;
    const dirY = dy / dist;
    const scaled = Math.min(1, (rawMag - deadzone) / (1 - deadzone));
    const sprint = rawMag >= SPRINT_THRESHOLD;
    setKnobOffset({ x: dirX * clamped, y: dirY * clamped });
    setIsSprinting(sprint);
    inputManager?.setTouchMove(dirX * scaled, dirY * scaled, sprint);
  };

  const handleStickDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!inputManager || stickPointerIdRef.current !== null) return;
    e.preventDefault();
    e.stopPropagation();
    safeCapture(e.currentTarget, e.pointerId);
    stickPointerIdRef.current = e.pointerId;
    const { w: viewW, h: viewH } = viewportRef.current;
    const cx = clamp(e.clientX, STICK_RADIUS + 20, Math.max(STICK_RADIUS + 20, viewW * 0.48 - STICK_RADIUS - 8));
    const cy = clamp(e.clientY, STICK_RADIUS + 68, Math.max(STICK_RADIUS + 68, viewH - STICK_RADIUS - 28));
    stickCenterRef.current = { x: cx, y: cy };
    setStickOrigin({ x: cx, y: cy });
    setKnobOffset({ x: 0, y: 0 });
    setIsSprinting(false);
    inputManager.setTouchMove(0, 0, false);
  };

  const handleStickMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stickPointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    updateStick(e.clientX, e.clientY);
  };

  const handleStickUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stickPointerIdRef.current !== e.pointerId) return;
    stickPointerIdRef.current = null;
    setStickOrigin(null);
    setKnobOffset({ x: 0, y: 0 });
    setIsSprinting(false);
    inputManager?.setTouchMove(0, 0, false);
  };

  /* Right Half (50%–100%): Pure Camera Orbit */
  const handleLookDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!inputManager || lookPointerIdRef.current !== null) return;
    e.preventDefault();
    safeCapture(e.currentTarget, e.pointerId);
    lookPointerIdRef.current = e.pointerId;
    lastLookRef.current = { x: e.clientX, y: e.clientY };
    lookActivatedRef.current = false;
  };

  const handleLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    const dx = e.clientX - lastLookRef.current.x;
    const dy = e.clientY - lastLookRef.current.y;
    if (!lookActivatedRef.current && Math.hypot(dx, dy) < LOOK_DEADZONE_PX) {
      return;
    }
    lookActivatedRef.current = true;
    lastLookRef.current = { x: e.clientX, y: e.clientY };
    inputManager?.addTouchLookDelta(dx, dy);
  };

  const handleLookUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerIdRef.current !== e.pointerId) return;
    lookPointerIdRef.current = null;
    lookActivatedRef.current = false;
  };

  /* Mode-Aware ATTACK / FIRE: Sword tap combo OR Space Gun 1:1 Drag-to-Aim Fire */
  const handleAtkDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!inputManager || atkPointerIdRef.current !== null) return;
    e.preventDefault();
    e.stopPropagation();
    safeCapture(e.currentTarget, e.pointerId);
    atkPointerIdRef.current = e.pointerId;
    lastAtkPosRef.current = { x: e.clientX, y: e.clientY };
    setAtkHeld(true);
    if (weapon === 'gun') {
      setDragAimActive(true);
      inputManager.setTouchFire(true);
    } else {
      inputManager.queueTouchSword();
    }
  };

  const handleAtkMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (atkPointerIdRef.current !== e.pointerId || weapon !== 'gun') return;
    e.preventDefault();
    e.stopPropagation();
    const dx = e.clientX - lastAtkPosRef.current.x;
    const dy = e.clientY - lastAtkPosRef.current.y;
    lastAtkPosRef.current = { x: e.clientX, y: e.clientY };
    if (dx !== 0 || dy !== 0) {
      inputManager?.addTouchLookDelta(dx, dy);
    }
  };

  const handleAtkUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (atkPointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    atkPointerIdRef.current = null;
    setAtkHeld(false);
    setDragAimActive(false);
    inputManager?.setTouchFire(false);
  };

  const handleJumpDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!inputManager || jumpPointerIdRef.current !== null) return;
    e.preventDefault();
    e.stopPropagation();
    safeCapture(e.currentTarget, e.pointerId);
    jumpPointerIdRef.current = e.pointerId;
    jumpStartPosRef.current = { x: e.clientX, y: e.clientY };
    lastJumpPosRef.current = { x: e.clientX, y: e.clientY };
    jumpDragActivatedRef.current = false;
    setJumpHeld(true);
    setJumpDragSteering(false);
    inputManager.setTouchAction('jump', true);
  };

  const handleJumpMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (jumpPointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    if (!jumpDragActivatedRef.current) {
      const totalDx = e.clientX - jumpStartPosRef.current.x;
      const totalDy = e.clientY - jumpStartPosRef.current.y;
      if (Math.hypot(totalDx, totalDy) < JUMP_DRAG_DEADZONE_PX) return;
      jumpDragActivatedRef.current = true;
      setJumpDragSteering(true);
    }
    const dx = e.clientX - lastJumpPosRef.current.x;
    const dy = e.clientY - lastJumpPosRef.current.y;
    lastJumpPosRef.current = { x: e.clientX, y: e.clientY };
    if (dx !== 0 || dy !== 0) {
      inputManager?.addTouchLookDelta(dx, dy);
    }
  };

  const handleJumpUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (jumpPointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    jumpPointerIdRef.current = null;
    jumpDragActivatedRef.current = false;
    setJumpHeld(false);
    setJumpDragSteering(false);
    inputManager?.setTouchAction('jump', false);
  };

  const selectWeapon = (next: 'sword' | 'gun') => {
    setWeapon(next);
    setDragAimActive(false);
    inputManager?.setTouchFire(false);
    EventBus.emit('WEAPON_SET', { weapon: next });
  };

  const clampedFuel = Math.max(0, Math.min(1, jetpackFuel));
  const fuelDashOffset = FUEL_RING_CIRCUMFERENCE * (1 - clampedFuel);
  const fuelLow = clampedFuel < 0.2;
  const fuelStateClass = fuelLow ? 'low' : jetpackActive ? 'active' : 'full';
  const showJetMorph = heroAirborne || jetpackActive;
  const cleanInteractLabel = nearbyInteract ? stripPromptPrefix(nearbyInteract) : '';

  return (
    <div className="mobile-overlay">
      {/* Top-Center Segmented Weapon Pill ([Sword | Gun]) */}
      <div className="touch-weapon-pill" role="group" aria-label="Weapon Selector">
        <button
          type="button"
          className={`touch-weapon-seg ${weapon === 'sword' ? 'active' : ''}`}
          aria-pressed={weapon === 'sword'}
          aria-label="Equip Sword"
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            selectWeapon('sword');
          }}
        >
          <Sword size={15} />
        </button>
        <button
          type="button"
          className={`touch-weapon-seg ${weapon === 'gun' ? 'active' : ''}`}
          aria-pressed={weapon === 'gun'}
          aria-label="Equip Space Gun"
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            selectWeapon('gun');
          }}
        >
          <Crosshair size={15} />
        </button>
      </div>

      {/* Gentle Portrait Orientation Hint */}
      {showPortraitHint && !portraitDismissed && (
        <div className="touch-portrait-banner" role="status">
          <RotateCw size={15} className="touch-portrait-icon" />
          <span>Rotate your phone for the best view</span>
          <button
            type="button"
            className="touch-portrait-dismiss"
            onPointerDown={(e) => {
              e.stopPropagation();
              setPortraitDismissed(true);
            }}
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Right Half (50%–100%): Pure Camera Orbit */}
      <div
        className="touch-zone-right"
        onPointerDown={handleLookDown}
        onPointerMove={handleLookMove}
        onPointerUp={handleLookUp}
        onPointerCancel={handleLookUp}
      />

      {/* Left Half (0%–50%): Appear-on-Touch Floating Move Stick */}
      <div
        className="touch-zone-left"
        onPointerDown={handleStickDown}
        onPointerMove={handleStickMove}
        onPointerUp={handleStickUp}
        onPointerCancel={handleStickUp}
      >
        <div
          className={`touch-stick ${stickOrigin ? 'active' : 'resting'} ${isSprinting ? 'sprinting' : ''}`}
          style={
            stickOrigin
              ? {
                  left: `${stickOrigin.x}px`,
                  top: `${stickOrigin.y}px`,
                }
              : undefined
          }
        >
          <div
            className="touch-knob"
            style={{ transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)` }}
          />
        </div>
      </div>

      {/* Contextual INTERACT Pill (left of vertical rail, bottom: 24px) */}
      {cleanInteractLabel && (
        <button
          type="button"
          className="touch-interact-pill"
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            inputManager?.queueTouchInteract();
          }}
        >
          {cleanInteractLabel}
        </button>
      )}

      {/* Vertical Right-Side Control Rail (2 buttons: ATTACK/FIRE over JUMP/JET) */}
      <div className="touch-rail">
        <button
          type="button"
          className={`touch-btn touch-atk-btn ${weapon === 'gun' ? 'gun' : 'sword'} ${atkHeld ? 'held' : ''} ${dragAimActive ? 'drag-aiming' : ''}`}
          aria-label={weapon === 'gun' ? 'Fire and drag to aim' : 'Sword Attack'}
          onPointerDown={handleAtkDown}
          onPointerMove={handleAtkMove}
          onPointerUp={handleAtkUp}
          onPointerCancel={handleAtkUp}
        >
          {weapon === 'gun' && (
            <span className="touch-aim-chevrons" aria-hidden="true">
              <i className="chev-n" />
              <i className="chev-s" />
              <i className="chev-w" />
              <i className="chev-e" />
            </span>
          )}
          {weapon === 'gun' ? <Crosshair size={24} /> : <Sword size={24} />}
          <span>{weapon === 'gun' ? 'FIRE' : 'ATK'}</span>
        </button>

        <button
          type="button"
          className={`touch-btn touch-jump-btn ${fuelStateClass} ${showJetMorph ? 'airborne' : ''} ${jumpHeld ? 'held' : ''} ${jumpDragSteering ? 'drag-steering' : ''}`}
          aria-label="Jump, hold for Jetpack, drag to look"
          onPointerDown={handleJumpDown}
          onPointerMove={handleJumpMove}
          onPointerUp={handleJumpUp}
          onPointerCancel={handleJumpUp}
        >
          {showJetMorph && (
            <span className="touch-aim-chevrons jet-chevrons" aria-hidden="true">
              <i className="chev-n" />
              <i className="chev-s" />
              <i className="chev-w" />
              <i className="chev-e" />
            </span>
          )}
          <svg
            className="touch-fuel-ring"
            viewBox="0 0 78 78"
            aria-hidden="true"
          >
            <circle
              className="touch-fuel-track"
              cx="39"
              cy="39"
              r={FUEL_RING_RADIUS}
            />
            <circle
              className="touch-fuel-progress"
              cx="39"
              cy="39"
              r={FUEL_RING_RADIUS}
              strokeDasharray={FUEL_RING_CIRCUMFERENCE}
              strokeDashoffset={fuelDashOffset}
            />
          </svg>
          {showJetMorph ? <Flame size={24} /> : <ArrowUp size={24} />}
          <span>{showJetMorph ? 'JET' : 'JUMP'}</span>
        </button>
      </div>
    </div>
  );
}
