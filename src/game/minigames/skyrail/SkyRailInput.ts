export type SkyRailAction = 'left' | 'right' | 'jump' | 'roll' | 'board';

const SWIPE_THRESHOLD_PX = 24;
const DOUBLE_TAP_MS = 280;

/**
 * Unified keyboard + low-latency mobile swipe controller for Sky-Rail Rush.
 * Supports double-tap anywhere / E key / double-Space to activate the Sky-Board.
 */
export class SkyRailInput {
  private readonly onAction: (action: SkyRailAction) => void;
  private readonly element: HTMLElement;
  private touchActive = false;
  private touchId: number | null = null;
  private startX = 0;
  private startY = 0;
  private triggered = false;
  private lastTapAt = 0;
  private lastSpaceAt = 0;
  private disposed = false;

  constructor(element: HTMLElement, onAction: (action: SkyRailAction) => void) {
    this.element = element;
    this.onAction = onAction;
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    this.element.addEventListener('touchstart', this.handleTouchStart, { passive: false });
    this.element.addEventListener('touchmove', this.handleTouchMove, { passive: false });
    this.element.addEventListener('touchend', this.handleTouchEnd, { passive: true });
    this.element.addEventListener('touchcancel', this.handleTouchEnd, { passive: true });
  }

  private readonly handleKeyDown = (e: KeyboardEvent): void => {
    if (this.disposed || e.repeat) return;
    switch (e.code) {
      case 'ArrowLeft':
      case 'KeyA':
        e.preventDefault();
        this.onAction('left');
        break;
      case 'ArrowRight':
      case 'KeyD':
        e.preventDefault();
        this.onAction('right');
        break;
      case 'ArrowUp':
      case 'KeyW':
        e.preventDefault();
        this.onAction('jump');
        break;
      case 'Space': {
        e.preventDefault();
        const now = performance.now();
        if (now - this.lastSpaceAt < DOUBLE_TAP_MS) {
          this.lastSpaceAt = 0;
          this.onAction('board');
        } else {
          this.lastSpaceAt = now;
          this.onAction('jump');
        }
        break;
      }
      case 'ArrowDown':
      case 'KeyS':
      case 'ShiftLeft':
      case 'ShiftRight':
        e.preventDefault();
        this.onAction('roll');
        break;
      case 'KeyE':
        e.preventDefault();
        this.onAction('board');
        break;
      default:
        break;
    }
  };

  private readonly handleTouchStart = (e: TouchEvent): void => {
    if (this.disposed || this.touchActive || e.changedTouches.length === 0) return;
    const t = e.changedTouches[0];
    this.touchActive = true;
    this.touchId = t.identifier;
    this.startX = t.clientX;
    this.startY = t.clientY;
    this.triggered = false;
  };

  private readonly handleTouchMove = (e: TouchEvent): void => {
    if (this.disposed || !this.touchActive) return;
    e.preventDefault();
    if (this.triggered) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier !== this.touchId) continue;
      const dx = t.clientX - this.startX;
      const dy = t.clientY - this.startY;
      const adx = Math.abs(dx);
      const ady = Math.abs(dy);
      if (adx < SWIPE_THRESHOLD_PX && ady < SWIPE_THRESHOLD_PX) return;
      this.triggered = true;
      if (adx >= ady) {
        this.onAction(dx < 0 ? 'left' : 'right');
      } else {
        this.onAction(dy < 0 ? 'jump' : 'roll');
      }
      return;
    }
  };

  private readonly handleTouchEnd = (e: TouchEvent): void => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === this.touchId) {
        if (!this.triggered) {
          const now = performance.now();
          if (now - this.lastTapAt < DOUBLE_TAP_MS) {
            this.lastTapAt = 0;
            this.onAction('board');
          } else {
            this.lastTapAt = now;
          }
        }
        this.touchActive = false;
        this.touchId = null;
        this.triggered = false;
        return;
      }
    }
  };

  public dispose(): void {
    this.disposed = true;
    window.removeEventListener('keydown', this.handleKeyDown);
    this.element.removeEventListener('touchstart', this.handleTouchStart);
    this.element.removeEventListener('touchmove', this.handleTouchMove);
    this.element.removeEventListener('touchend', this.handleTouchEnd);
    this.element.removeEventListener('touchcancel', this.handleTouchEnd);
  }
}
