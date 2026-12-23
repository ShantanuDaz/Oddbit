import { useEffect, useRef, useState } from 'react';
import { EventBus } from '../../core/EventBus';
import type { PlayerStance } from '../../controls/ControllerConfig';
import type { InputDeviceKind } from '../../controls/InputController';

interface CrosshairOverlayProps {
  stance: PlayerStance;
  inputDevice: InputDeviceKind;
  pointerLocked: boolean;
}

/**
 * Center crosshair with dynamic bloom, hit-confirm X marker, and SVG blaster heat arc.
 */
export function CrosshairOverlay({
  stance,
  inputDevice,
  pointerLocked,
}: CrosshairOverlayProps) {
  const [hitConfirm, setHitConfirm] = useState<'none' | 'hit' | 'kill'>('none');
  const [blooming, setBlooming] = useState(false);
  const [gunHeat, setGunHeat] = useState(0);
  const [gunOverheated, setGunOverheated] = useState(false);
  const hitConfirmTimerRef = useRef<number | null>(null);
  const bloomTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const unsubs = [
      EventBus.on('HIT_CONFIRM', ({ kill }) => {
        setHitConfirm(kill ? 'kill' : 'hit');
        if (hitConfirmTimerRef.current !== null) {
          window.clearTimeout(hitConfirmTimerRef.current);
        }
        hitConfirmTimerRef.current = window.setTimeout(() => {
          setHitConfirm('none');
          hitConfirmTimerRef.current = null;
        }, kill ? 190 : 120);
      }),
      EventBus.on('CROSSHAIR_BLOOM', () => {
        setBlooming(true);
        if (bloomTimerRef.current !== null) {
          window.clearTimeout(bloomTimerRef.current);
        }
        bloomTimerRef.current = window.setTimeout(() => {
          setBlooming(false);
          bloomTimerRef.current = null;
        }, 120);
      }),
      EventBus.on('GUN_HEAT_UPDATE', ({ heat, overheated }) => {
        setGunHeat(heat);
        setGunOverheated(overheated);
      }),
    ];
    return () => {
      if (hitConfirmTimerRef.current !== null) {
        window.clearTimeout(hitConfirmTimerRef.current);
      }
      if (bloomTimerRef.current !== null) {
        window.clearTimeout(bloomTimerRef.current);
      }
      for (const unsub of unsubs) unsub();
    };
  }, []);

  return (
    <div
      className={`center-crosshair ${
        stance === 'RANGED_AIM' || stance === 'FIRST_PERSON' ? 'aiming' : 'explore'
      } ${blooming ? 'bloom' : ''} ${hitConfirm !== 'none' ? `hit-${hitConfirm}` : ''} ${
        !pointerLocked && inputDevice === 'keyboard_mouse' ? 'unlocked' : ''
      }`}
      aria-hidden="true"
    >
      <span className="crosshair-dot" />
      <span className="crosshair-tick tick-top" />
      <span className="crosshair-tick tick-bottom" />
      <span className="crosshair-tick tick-left" />
      <span className="crosshair-tick tick-right" />
      <span className="crosshair-x x-a" />
      <span className="crosshair-x x-b" />
      {(gunHeat > 0.02 || stance === 'RANGED_AIM' || stance === 'FIRST_PERSON') && (
        <svg className="crosshair-heat-arc" viewBox="0 0 48 48">
          <circle
            cx="24"
            cy="24"
            r="20"
            fill="none"
            stroke="rgba(255,255,255,0.16)"
            strokeWidth="2.4"
            strokeDasharray="34 100"
            strokeDashoffset="-12"
            strokeLinecap="round"
          />
          <circle
            cx="24"
            cy="24"
            r="20"
            fill="none"
            stroke={gunOverheated || gunHeat > 0.65 ? '#ff6b2b' : '#00e5ff'}
            strokeWidth="2.6"
            strokeDasharray={`${(Math.min(1, gunHeat) * 34).toFixed(1)} 100`}
            strokeDashoffset="-12"
            strokeLinecap="round"
          />
        </svg>
      )}
    </div>
  );
}
