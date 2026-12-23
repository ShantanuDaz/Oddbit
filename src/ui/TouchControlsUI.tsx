import { useEffect, useRef, useState } from 'react';
import { ArrowUp, BookOpen, Crosshair, Eye, Flame, Sword, Wind } from 'lucide-react';
import { CONTROLLER_CONFIG } from '../controls/ControllerConfig';
import type { InputController } from '../controls/InputController';
import { EventBus } from '../core/EventBus';
import { useGameStore } from '../state/useGameStore';

interface TouchControlsUIProps {
  inputManager: InputController | null;
}

const STICK_MAX_RADIUS = 56;

export function TouchControlsUI({ inputManager }: TouchControlsUIProps) {
  const nearbyInteract = useGameStore((s) => s.nearbyInteractLabel);
  const activeTablet = useGameStore((s) => s.activeTablet);

  const [stickOrigin, setStickOrigin] = useState<{ x: number; y: number } | null>(null);
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const [aimActive, setAimActive] = useState(false);
  const [fireHeld, setFireHeld] = useState(false);

  // Independent pointerId tracking so simultaneous left/right/button gestures never fight.
  const stickPointerIdRef = useRef<number | null>(null);
  const stickCenterRef = useRef({ x: 0, y: 0 });
  const lookPointerIdRef = useRef<number | null>(null);
  const lastLookRef = useRef({ x: 0, y: 0 });
  const firePointerIdRef = useRef<number | null>(null);
  const lastFirePosRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    setAimActive(inputManager?.isTouchAimToggled() ?? false);
    return EventBus.on('TOUCH_AIM_CHANGED', ({ active }) => setAimActive(active));
  }, [inputManager]);

  if (activeTablet) {
    return null;
  }

  /* Left Half: Floating Virtual Joystick (~10% inner deadzone) */
  const updateStick = (clientX: number, clientY: number) => {
    const dx = clientX - stickCenterRef.current.x;
    const dy = clientY - stickCenterRef.current.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, STICK_MAX_RADIUS);
    const rawMag = clamped / STICK_MAX_RADIUS;
    const deadzone = CONTROLLER_CONFIG.mouse.touchJoystickDeadzone;

    if (dist <= 0.001 || rawMag < deadzone) {
      setKnobOffset({ x: 0, y: 0 });
      inputManager?.setTouchMove(0, 0);
      return;
    }

    const dirX = dx / dist;
    const dirY = dy / dist;
    const scaled = Math.min(1, (rawMag - deadzone) / (1 - deadzone));
    setKnobOffset({ x: dirX * clamped, y: dirY * clamped });
    inputManager?.setTouchMove(dirX * scaled, dirY * scaled);
  };

  const handleStickDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!inputManager || stickPointerIdRef.current !== null) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    stickPointerIdRef.current = e.pointerId;
    stickCenterRef.current = { x: e.clientX, y: e.clientY };
    setStickOrigin({ x: e.clientX, y: e.clientY });
    setKnobOffset({ x: 0, y: 0 });
    inputManager.setTouchMove(0, 0);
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
    inputManager?.setTouchMove(0, 0);
  };

  /* Right Half: Open Touch-Drag Camera Look */
  const handleLookDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!inputManager || lookPointerIdRef.current !== null) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    lookPointerIdRef.current = e.pointerId;
    lastLookRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    const dx = e.clientX - lastLookRef.current.x;
    const dy = e.clientY - lastLookRef.current.y;
    lastLookRef.current = { x: e.clientX, y: e.clientY };
    inputManager?.addTouchLookDelta(dx, dy);
  };

  const handleLookUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerIdRef.current !== e.pointerId) return;
    lookPointerIdRef.current = null;
  };

  /* Fire Button (Drag-to-Aim Capable): fires AND drags lookDelta while tracking moving targets */
  const handleFireDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!inputManager || firePointerIdRef.current !== null) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    firePointerIdRef.current = e.pointerId;
    lastFirePosRef.current = { x: e.clientX, y: e.clientY };
    setFireHeld(true);
    inputManager.setTouchFire(true);
  };

  const handleFireMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (firePointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    const dx = e.clientX - lastFirePosRef.current.x;
    const dy = e.clientY - lastFirePosRef.current.y;
    lastFirePosRef.current = { x: e.clientX, y: e.clientY };
    if (Math.abs(dx) > 0 || Math.abs(dy) > 0) {
      inputManager?.addTouchLookDelta(dx, dy);
    }
  };

  const handleFireUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (firePointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    firePointerIdRef.current = null;
    setFireHeld(false);
    inputManager?.setTouchFire(false);
  };

  return (
    <div className="mobile-overlay">
      {/* Right Half: Touch Camera Look Drag Zone */}
      <div
        className="touch-zone-right"
        onPointerDown={handleLookDown}
        onPointerMove={handleLookMove}
        onPointerUp={handleLookUp}
        onPointerCancel={handleLookUp}
      />

      {/* Left Half: Floating Virtual Joystick */}
      <div
        className="touch-zone-left"
        onPointerDown={handleStickDown}
        onPointerMove={handleStickMove}
        onPointerUp={handleStickUp}
        onPointerCancel={handleStickUp}
      >
        <div
          className={`touch-stick ${stickOrigin ? 'active' : ''}`}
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

      {/* Small Top-Corner View Toggle Button (3rd / 1st Person) */}
      <button
        type="button"
        className="touch-view-toggle"
        aria-label="Toggle 1st or 3rd person view"
        onPointerDown={(e) => {
          e.preventDefault();
          e.stopPropagation();
          inputManager?.queueTouchToggleCamera();
        }}
      >
        <Eye size={16} />
        <span>VIEW</span>
      </button>

      {/* Right-Side Ergonomic Combat & Movement Cluster */}
      <div className="touch-arc">
        {nearbyInteract && (
          <button
            type="button"
            className="touch-btn read"
            onPointerDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              inputManager?.queueTouchInteract();
            }}
          >
            <BookOpen size={17} />
            <span>READ</span>
          </button>
        )}

        <button
          type="button"
          className={`touch-btn aim-toggle ${aimActive ? 'active' : ''}`}
          aria-pressed={aimActive}
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            inputManager?.toggleTouchAim();
          }}
        >
          <Crosshair size={18} />
          <span>AIM</span>
        </button>

        <button
          type="button"
          className={`touch-btn fire-drag ${fireHeld ? 'active' : ''}`}
          onPointerDown={handleFireDown}
          onPointerMove={handleFireMove}
          onPointerUp={handleFireUp}
          onPointerCancel={handleFireUp}
        >
          <Flame size={20} />
          <span>FIRE</span>
        </button>

        <button
          type="button"
          className="touch-btn dodge"
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            inputManager?.queueTouchDodge();
          }}
        >
          <Wind size={17} />
          <span>DASH</span>
        </button>

        <button
          type="button"
          className="touch-btn jump"
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            inputManager?.setTouchAction('jump', true);
          }}
          onPointerUp={(e) => {
            e.preventDefault();
            inputManager?.setTouchAction('jump', false);
          }}
          onPointerCancel={() => inputManager?.setTouchAction('jump', false)}
        >
          <ArrowUp size={20} />
          <span>JUMP</span>
        </button>

        <button
          type="button"
          className="touch-btn sword-primary"
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            inputManager?.queueTouchSword();
          }}
        >
          <Sword size={24} />
          <span>SLASH</span>
        </button>
      </div>
    </div>
  );
}
