import { EventBus } from '../core/EventBus';
import { useGameStore } from '../state/useGameStore';
import { CONTROLLER_CONFIG } from './ControllerConfig';

export type InputDeviceKind = 'keyboard_mouse' | 'touch' | 'gamepad';

export type BufferedActionName =
  | 'swordAttack'
  | 'jump'
  | 'dash'
  | 'interact'
  | 'pause'
  | 'weaponToggle'
  | 'toggleFirstPerson';

export interface InputActionState {
  justPressed: boolean;
  isHeld: boolean;
  buffered: boolean;
}

/**
 * Unified frame-updated input snapshot consumed by CameraRig, PlayerLocomotion, and CombatController.
 * None of those systems read raw DOM keyboard, mouse, touch, or gamepad events directly.
 */
export interface InputState {
  /** Normalized horizontal movement vector (-1..1). */
  moveX: number;
  /** Normalized vertical movement vector (-1..1; -1 = forward / W, +1 = back / S). */
  moveY: number;
  /** Frame camera rotation deltas (already scaled consistently by sensitivity & invertY). */
  lookDeltaX: number;
  lookDeltaY: number;
  /** Edge-triggered sword swing (true when freshly pressed or inside ~150ms buffer). */
  swordAttack: boolean;
  /** True when the user pressed a dedicated sword button (Touch SLASH / Gamepad X). */
  explicitSword: boolean;
  /** True while ADS is active (held on desktop/gamepad, toggled on touch, or during touch fire). */
  aimActive: boolean;
  /** True while ranged fire is held or pressed. */
  fireHeld: boolean;
  /** True when mobile thumbstick is pushed onto its outer sprint rim (> 82%). */
  sprinting: boolean;
  /** Edge-triggered toggle for 1st-person / 3rd-person view. */
  toggleFirstPerson: boolean;
  /** Currently active input modality (auto-switches on interaction). */
  activeInputMode: InputDeviceKind;

  /** Scroll wheel zoom delta. */
  zoomDelta: number;
  /** Current pointer lock state (desktop only). */
  pointerLocked: boolean;
  /** Explicit weapon selection request (1 = gun, 2 = sword). */
  selectWeapon: 'gun' | 'sword' | null;
  /** Detailed buffered states for movement/utility actions. */
  actions: Record<BufferedActionName, InputActionState>;
}

function applyRadialDeadzone(
  rawX: number,
  rawY: number,
  deadzone: number,
  out: { x: number; y: number }
): number {
  const mag = Math.hypot(rawX, rawY);
  if (mag < deadzone) {
    out.x = 0;
    out.y = 0;
    return 0;
  }
  const scaled = Math.min(1, (mag - deadzone) / (1 - deadzone));
  out.x = (rawX / mag) * scaled;
  out.y = (rawY / mag) * scaled;
  return scaled;
}

/**
 * InputController:
 * Unifies three web input adapters behind one zero-allocation `InputState`:
 *  1. Desktop (Keyboard + Pointer Lock Mouse) with safe Promise/void requestPointerLock guards.
 *  2. Mobile / Tablet Touch (Multi-touch PointerEvent API with floating stick, look drag,
 *     dedicated sword button, aim toggle, and drag-to-aim fire).
 *  3. Gamepad (W3C Gamepad API with radial deadzones, LT ADS, RT fire/sword, X sword, R3/Select view).
 */
export class InputController {
  public mouseSensitivity: number = CONTROLLER_CONFIG.mouse.sensitivity;
  public invertY: boolean = CONTROLLER_CONFIG.mouse.invertY;

  private readonly canvas: HTMLCanvasElement;
  private readonly keys = new Set<string>();

  private leftMouseDown = false;
  private rightMouseDown = false;
  private pointerLockEnabled = false;
  private pendingLookDeltaX = 0;
  private pendingLookDeltaY = 0;
  private pendingZoomDelta = 0;
  private queuedSelectWeapon: 'gun' | 'sword' | null = null;

  // Touch adapter state
  private touchMoveX = 0;
  private touchMoveY = 0;
  private touchSprint = false;
  private touchAimToggled = false;
  private touchFireHeld = false;
  private touchSwordBuffered = false;
  private readonly touchHeld: Record<BufferedActionName, boolean> = {
    swordAttack: false,
    jump: false,
    dash: false,
    interact: false,
    pause: false,
    weaponToggle: false,
    toggleFirstPerson: false,
  };

  private readonly bufferTimers: Record<BufferedActionName, number> = {
    swordAttack: 0,
    jump: 0,
    dash: 0,
    interact: 0,
    pause: 0,
    weaponToggle: 0,
    toggleFirstPerson: 0,
  };
  private readonly prevHeld: Record<BufferedActionName, boolean> = {
    swordAttack: false,
    jump: false,
    dash: false,
    interact: false,
    pause: false,
    weaponToggle: false,
    toggleFirstPerson: false,
  };

  private activeInputMode: InputDeviceKind = 'keyboard_mouse';
  private readonly gpLeftScratch = { x: 0, y: 0 };
  private readonly gpRightScratch = { x: 0, y: 0 };
  private readonly pressedMoveScratch: Array<'W' | 'A' | 'S' | 'D'> = [];

  private readonly state: InputState = {
    moveX: 0,
    moveY: 0,
    lookDeltaX: 0,
    lookDeltaY: 0,
    swordAttack: false,
    explicitSword: false,
    aimActive: false,
    fireHeld: false,
    sprinting: false,
    toggleFirstPerson: false,
    activeInputMode: 'keyboard_mouse',
    zoomDelta: 0,
    pointerLocked: false,
    selectWeapon: null,
    actions: {
      swordAttack: { justPressed: false, isHeld: false, buffered: false },
      jump: { justPressed: false, isHeld: false, buffered: false },
      dash: { justPressed: false, isHeld: false, buffered: false },
      interact: { justPressed: false, isHeld: false, buffered: false },
      pause: { justPressed: false, isHeld: false, buffered: false },
      weaponToggle: { justPressed: false, isHeld: false, buffered: false },
      toggleFirstPerson: { justPressed: false, isHeld: false, buffered: false },
    },
  };

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.bindEvents();
  }

  public setSensitivity(sensitivity: number): void {
    this.mouseSensitivity = Math.max(0.0005, Math.min(0.012, sensitivity));
  }

  public setInvertY(invert: boolean): void {
    this.invertY = invert;
  }

  public setPointerLockEnabled(enabled: boolean): void {
    this.pointerLockEnabled = enabled;
    if (!enabled) {
      this.rightMouseDown = false;
      this.leftMouseDown = false;
      this.exitPointerLock();
    }
  }

  public isPointerLocked(): boolean {
    return typeof document !== 'undefined' && document.pointerLockElement === this.canvas;
  }

  /** Browser-safe pointer lock request (handles both Promise-returning and void implementations). */
  public requestPointerLock(): void {
    if (!this.pointerLockEnabled) return;
    if (this.activeInputMode === 'touch') return;
    if (
      typeof document === 'undefined' ||
      document.pointerLockElement === this.canvas ||
      typeof this.canvas.requestPointerLock !== 'function'
    ) {
      return;
    }
    try {
      const result = this.canvas.requestPointerLock() as unknown;
      if (result && typeof (result as Promise<void>).catch === 'function') {
        (result as Promise<void>).catch(() => {
          // Silently ignore rejections inside iframe sandboxes or unsupported browsers.
        });
      }
    } catch {
      // Silently ignore synchronous errors on mobile/sandboxed environments.
    }
  }

  public exitPointerLock(): void {
    if (typeof document !== 'undefined' && document.pointerLockElement === this.canvas) {
      try {
        document.exitPointerLock?.();
      } catch {
        // Ignore
      }
    }
  }

  public consumeBuffer(action: BufferedActionName): void {
    this.bufferTimers[action] = 0;
    this.state.actions[action].buffered = false;
    if (action === 'swordAttack') {
      this.state.swordAttack = false;
      this.state.explicitSword = false;
      this.touchSwordBuffered = false;
    }
    if (action === 'toggleFirstPerson') this.state.toggleFirstPerson = false;
  }

  public getActiveDevice(): InputDeviceKind {
    return this.activeInputMode;
  }

  public isTouchAimToggled(): boolean {
    return this.touchAimToggled;
  }

  private setActiveInputMode(next: InputDeviceKind): void {
    if (this.activeInputMode === next) return;
    this.activeInputMode = next;
    this.state.activeInputMode = next;
    useGameStore.getState().setIsTouchDevice(next === 'touch');
    EventBus.emit('INPUT_DEVICE_CHANGED', { device: next });
  }

  public bufferAction(action: BufferedActionName): void {
    this.bufferTimers[action] = CONTROLLER_CONFIG.inputBufferSeconds;
  }

  /* =========================================================
   * Touch Adapter API (called from TouchControlsUI)
   * ========================================================= */

  public setTouchMove(x: number, y: number, sprinting = false): void {
    this.touchMoveX = x;
    this.touchMoveY = y;
    this.touchSprint = sprinting;
    this.setActiveInputMode('touch');
  }

  public setTouchSprint(sprinting: boolean): void {
    this.touchSprint = sprinting;
  }

  public queueTouchSwapWeapon(): void {
    this.bufferAction('weaponToggle');
    this.setActiveInputMode('touch');
  }

  public addTouchLookDelta(dx: number, dy: number): void {
    const ySign = this.invertY ? -1 : 1;
    this.pendingLookDeltaX -= dx * CONTROLLER_CONFIG.mouse.touchLookSensitivityX;
    this.pendingLookDeltaY -= dy * CONTROLLER_CONFIG.mouse.touchLookSensitivityY * ySign;
    this.setActiveInputMode('touch');
  }

  public toggleTouchAim(): boolean {
    this.touchAimToggled = !this.touchAimToggled;
    this.setActiveInputMode('touch');
    EventBus.emit('TOUCH_AIM_CHANGED', { active: this.touchAimToggled });
    return this.touchAimToggled;
  }

  public setTouchAim(active: boolean): void {
    if (this.touchAimToggled === active) return;
    this.touchAimToggled = active;
    this.setActiveInputMode('touch');
    EventBus.emit('TOUCH_AIM_CHANGED', { active });
  }

  public setTouchFire(held: boolean): void {
    this.touchFireHeld = held;
    this.setActiveInputMode('touch');
  }

  public queueTouchSword(): void {
    this.touchAimToggled = false;
    this.touchSwordBuffered = true;
    EventBus.emit('TOUCH_AIM_CHANGED', { active: false });
    this.bufferAction('swordAttack');
    this.setActiveInputMode('touch');
  }

  public queueTouchToggleCamera(): void {
    this.bufferAction('toggleFirstPerson');
    this.setActiveInputMode('touch');
  }

  public setTouchAction(action: 'jump' | 'dash' | 'interact' | 'pause', held: boolean): void {
    this.touchHeld[action] = held;
    if (held) {
      this.bufferAction(action);
      this.setActiveInputMode('touch');
    }
  }

  public queueTouchJump(): void {
    this.bufferAction('jump');
    this.setActiveInputMode('touch');
  }

  public queueTouchDodge(): void {
    this.bufferAction('dash');
    this.setActiveInputMode('touch');
  }

  public queueTouchInteract(): void {
    this.bufferAction('interact');
    this.setActiveInputMode('touch');
  }

  public getPressedMoveKeys(): Array<'W' | 'A' | 'S' | 'D'> {
    this.pressedMoveScratch.length = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp') || this.state.moveY < -0.35) {
      this.pressedMoveScratch.push('W');
    }
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft') || this.state.moveX < -0.35) {
      this.pressedMoveScratch.push('A');
    }
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.state.moveY > 0.35) {
      this.pressedMoveScratch.push('S');
    }
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight') || this.state.moveX > 0.35) {
      this.pressedMoveScratch.push('D');
    }
    return this.pressedMoveScratch;
  }

  /* =========================================================
   * Frame Poll (produces single unified InputState)
   * ========================================================= */

  public poll(dt: number): InputState {
    let mx = this.touchMoveX;
    let my = this.touchMoveY;

    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) my -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) my += 1;

    // 3. Gamepad Adapter (Web Gamepad API)
    let gpJump = false;
    let gpDash = false;
    let gpSword = false;
    let gpAim = false;
    let gpTriggerFire = false;
    let gpInteract = false;
    let gpPause = false;
    let gpWeaponToggle = false;
    let gpToggleFirstPerson = false;

    const gamepads = typeof navigator !== 'undefined' ? navigator.getGamepads?.() : null;
    if (gamepads) {
      const dz = CONTROLLER_CONFIG.mouse.gamepadDeadzone;
      for (let i = 0; i < gamepads.length; i++) {
        const gp = gamepads[i];
        if (!gp || !gp.connected) continue;

        const leftMag = applyRadialDeadzone(
          gp.axes[0] ?? 0,
          gp.axes[1] ?? 0,
          dz,
          this.gpLeftScratch
        );
        if (leftMag > 0) {
          mx += this.gpLeftScratch.x;
          my += this.gpLeftScratch.y;
          this.setActiveInputMode('gamepad');
        }

        const rightMag = applyRadialDeadzone(
          gp.axes[2] ?? 0,
          gp.axes[3] ?? 0,
          dz,
          this.gpRightScratch
        );
        if (rightMag > 0) {
          const ySign = this.invertY ? -1 : 1;
          const lookSpeed = CONTROLLER_CONFIG.mouse.gamepadLookSensitivity;
          this.pendingLookDeltaX -= this.gpRightScratch.x * lookSpeed * dt;
          this.pendingLookDeltaY -= this.gpRightScratch.y * lookSpeed * 0.85 * dt * ySign;
          this.setActiveInputMode('gamepad');
        }

        gpJump = gp.buttons[0]?.pressed ?? false; // A / Cross
        gpDash = (gp.buttons[1]?.pressed ?? false) || (gp.buttons[4]?.pressed ?? false); // B / LB
        gpSword = gp.buttons[2]?.pressed ?? false; // X / Square (dedicated Sword)
        gpInteract = gp.buttons[3]?.pressed ?? false; // Y / Triangle
        gpWeaponToggle = gp.buttons[5]?.pressed ?? false; // RB / R1
        gpAim = (gp.buttons[6]?.value ?? 0) > 0.35; // LT / L2 (Hold ADS)
        gpTriggerFire = (gp.buttons[7]?.value ?? 0) > 0.35; // RT / R2 (Fire if aiming, else Sword)
        gpToggleFirstPerson =
          (gp.buttons[8]?.pressed ?? false) || (gp.buttons[11]?.pressed ?? false); // Select / R3
        gpPause = gp.buttons[9]?.pressed ?? false; // Start / Options

        if (
          gpJump ||
          gpDash ||
          gpSword ||
          gpInteract ||
          gpWeaponToggle ||
          gpAim ||
          gpTriggerFire ||
          gpToggleFirstPerson ||
          gpPause
        ) {
          this.setActiveInputMode('gamepad');
        }
        break;
      }
    }

    const moveMag = Math.hypot(mx, my);
    if (moveMag > 1) {
      this.state.moveX = mx / moveMag;
      this.state.moveY = my / moveMag;
    } else {
      this.state.moveX = mx;
      this.state.moveY = my;
    }

    // Unified aim & fire booleans
    const desktopAim = this.rightMouseDown;
    const aimActive = desktopAim || gpAim || this.touchAimToggled;
    const fireHeld =
      (aimActive && (this.leftMouseDown || gpTriggerFire)) || this.touchFireHeld;

    // Sword attack triggers on Left-Click / J / F / RT when NOT aiming, or dedicated X button
    const swordHeld =
      (!aimActive && (this.leftMouseDown || gpTriggerFire)) ||
      gpSword ||
      this.keys.has('KeyJ') ||
      this.keys.has('KeyF') ||
      this.touchHeld.swordAttack;

    const jumpHeld = this.keys.has('Space') || gpJump || this.touchHeld.jump;
    const dashHeld =
      this.keys.has('ShiftLeft') ||
      this.keys.has('ShiftRight') ||
      gpDash ||
      this.touchHeld.dash;
    const interactHeld = this.keys.has('KeyE') || gpInteract || this.touchHeld.interact;
    const pauseHeld = this.keys.has('Escape') || gpPause || this.touchHeld.pause;
    const weaponToggleHeld = this.keys.has('KeyQ') || gpWeaponToggle || this.touchHeld.weaponToggle;
    const toggleFirstPersonHeld =
      this.keys.has('KeyV') || gpToggleFirstPerson || this.touchHeld.toggleFirstPerson;

    this.updateActionState('swordAttack', swordHeld, dt);
    this.updateActionState('jump', jumpHeld, dt);
    this.updateActionState('dash', dashHeld, dt);
    this.updateActionState('interact', interactHeld, dt);
    this.updateActionState('pause', pauseHeld, dt);
    this.updateActionState('weaponToggle', weaponToggleHeld, dt);
    this.updateActionState('toggleFirstPerson', toggleFirstPersonHeld, dt);

    this.state.lookDeltaX = this.pendingLookDeltaX;
    this.state.lookDeltaY = this.pendingLookDeltaY;
    this.pendingLookDeltaX = 0;
    this.pendingLookDeltaY = 0;

    this.state.swordAttack = this.state.actions.swordAttack.buffered;
    this.state.explicitSword = gpSword || this.touchSwordBuffered;
    this.state.aimActive = aimActive || this.touchFireHeld;
    this.state.fireHeld = fireHeld;
    this.state.sprinting = this.touchSprint;
    this.state.toggleFirstPerson = this.state.actions.toggleFirstPerson.buffered;
    this.state.activeInputMode = this.activeInputMode;

    this.state.zoomDelta = this.pendingZoomDelta;
    this.pendingZoomDelta = 0;

    this.state.pointerLocked = this.isPointerLocked();
    this.state.selectWeapon = this.queuedSelectWeapon;
    this.queuedSelectWeapon = null;

    return this.state;
  }

  private updateActionState(name: BufferedActionName, held: boolean, dt: number): void {
    const justPressed = held && !this.prevHeld[name];
    this.prevHeld[name] = held;

    if (justPressed) {
      this.bufferTimers[name] = CONTROLLER_CONFIG.inputBufferSeconds;
    } else if (this.bufferTimers[name] > 0) {
      this.bufferTimers[name] = Math.max(0, this.bufferTimers[name] - dt);
    }

    const action = this.state.actions[name];
    action.justPressed = justPressed;
    action.isHeld = held;
    action.buffered = this.bufferTimers[name] > 0;
  }

  /* =========================================================
   * Desktop Event Handlers (Keyboard + Pointer Lock Mouse)
   * ========================================================= */

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    const isFresh = !e.repeat && !this.keys.has(e.code);
    this.keys.add(e.code);

    if (isFresh) {
      if (e.code === 'Space') this.bufferAction('jump');
      else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.bufferAction('dash');
      else if (e.code === 'KeyJ' || e.code === 'KeyF') this.bufferAction('swordAttack');
      else if (e.code === 'KeyE') this.bufferAction('interact');
      else if (e.code === 'Escape') this.bufferAction('pause');
      else if (e.code === 'KeyQ') this.bufferAction('weaponToggle');
      else if (e.code === 'KeyV') this.bufferAction('toggleFirstPerson');
      else if (e.code === 'KeyM') EventBus.emit('MAP_TOGGLE');
      else if (e.code === 'KeyT') EventBus.emit('TIME_OF_DAY_CYCLE');
      else if (e.code === 'Digit1') this.queuedSelectWeapon = 'gun';
      else if (e.code === 'Digit2') this.queuedSelectWeapon = 'sword';
    }

    this.setActiveInputMode('keyboard_mouse');
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private lastMouseX: number | null = null;
  private lastMouseY: number | null = null;

  private readonly onMouseMove = (e: MouseEvent): void => {
    if (this.activeInputMode === 'touch' && !this.isPointerLocked()) return;
    if (!this.pointerLockEnabled) {
      this.lastMouseX = null;
      this.lastMouseY = null;
      return;
    }

    const locked = this.isPointerLocked();
    const dragging = this.leftMouseDown || this.rightMouseDown;
    if (!locked && !dragging) {
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      return;
    }

    let rawDx = e.movementX;
    let rawDy = e.movementY;
    if (!locked && rawDx === 0 && rawDy === 0 && this.lastMouseX !== null && this.lastMouseY !== null) {
      rawDx = e.clientX - this.lastMouseX;
      rawDy = e.clientY - this.lastMouseY;
    }
    this.lastMouseX = e.clientX;
    this.lastMouseY = e.clientY;

    // Guard against occasional Chromium Linux pointer-lock jump spikes
    const dx = Math.max(-150, Math.min(150, rawDx));
    const dy = Math.max(-150, Math.min(150, rawDy));
    if (dx === 0 && dy === 0) return;

    const ySign = this.invertY ? -1 : 1;
    this.setActiveInputMode('keyboard_mouse');
    this.pendingLookDeltaX -= dx * this.mouseSensitivity;
    this.pendingLookDeltaY -= dy * this.mouseSensitivity * ySign;
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    if (e.pointerType === 'touch') {
      this.setActiveInputMode('touch');
    }
  };

  private readonly onPointerDown = (e: PointerEvent): void => {
    if (e.pointerType === 'touch') {
      this.setActiveInputMode('touch');
      return;
    }
    // Never fire weapons when clicking UI elements overlaid above the canvas.
    if (e.target !== this.canvas) return;
    if (!this.pointerLockEnabled) return;

    this.setActiveInputMode('keyboard_mouse');
    if (!this.isPointerLocked()) {
      this.requestPointerLock();
    }

    if (e.button === 2) {
      this.rightMouseDown = true;
      return;
    }
    if (e.button === 0) {
      this.leftMouseDown = true;
      if (!this.rightMouseDown) {
        this.bufferAction('swordAttack');
      }
    }
  };

  private readonly onPointerUp = (e: PointerEvent): void => {
    if (e.button === 0) this.leftMouseDown = false;
    if (e.button === 2) this.rightMouseDown = false;
  };

  private readonly onWheel = (e: WheelEvent): void => {
    if (!this.pointerLockEnabled) return;
    this.pendingZoomDelta += Math.sign(e.deltaY) * CONTROLLER_CONFIG.camera.zoomStep;
  };

  private readonly onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private readonly onBlur = (): void => {
    this.keys.clear();
    this.leftMouseDown = false;
    this.rightMouseDown = false;
    this.touchFireHeld = false;
    this.lastMouseX = null;
    this.lastMouseY = null;
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('mousemove', this.onMouseMove);
    this.canvas.addEventListener('pointermove', this.onPointerMove);
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    this.canvas.addEventListener('wheel', this.onWheel, { passive: true });
    this.canvas.addEventListener('contextmenu', this.onContextMenu);
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('mousemove', this.onMouseMove);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas.removeEventListener('wheel', this.onWheel);
    this.canvas.removeEventListener('contextmenu', this.onContextMenu);
  }
}
