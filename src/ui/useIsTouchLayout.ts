import { useEffect, useState } from 'react';

function checkTouchLayout(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const touchPoints = typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0;
  return coarse || touchPoints;
}

/**
 * Reliable touch layout detection hook.
 * Returns true when pointer is coarse OR navigator.maxTouchPoints > 0,
 * and updates immediately on media query or resize changes (including DevTools mobile emulation).
 */
export function useIsTouchLayout(): boolean {
  const [isTouch, setIsTouch] = useState<boolean>(checkTouchLayout);

  useEffect(() => {
    const update = () => {
      const next = checkTouchLayout();
      setIsTouch((prev) => (prev === next ? prev : next));
    };

    const mql = window.matchMedia?.('(pointer: coarse)');
    update();

    mql?.addEventListener?.('change', update);
    window.addEventListener('resize', update);

    return () => {
      mql?.removeEventListener?.('change', update);
      window.removeEventListener('resize', update);
    };
  }, []);

  return isTouch;
}
