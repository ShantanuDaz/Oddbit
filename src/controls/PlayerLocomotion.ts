import * as THREE from 'three';
import { CONTROLLER_CONFIG, type PlayerStance } from './ControllerConfig';
import type { CameraRig } from './CameraRig';

const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();

function shortestAngleDiff(from: number, to: number): number {
  let diff = to - from;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

export interface LocomotionResult {
  moveX: number;
  moveZ: number;
  targetYaw: number;
  turnSpeed: number;
  snapYaw: boolean;
  speed: number;
  accel: number;
  decel: number;
}

/**
 * PlayerLocomotion:
 * - Camera-relative WASD: computes horizontal forward/right from CameraRig's yaw.
 *   W always moves away from the camera; D always moves right relative to the camera.
 * - Stance-based facing:
 *   - EXPLORE_MELEE: hero smoothly rotates toward WASD travel direction (free camera orbit).
 *   - RANGED_AIM / FIRST_PERSON: hero locks Y-rotation to camera forward (8-directional strafing).
 * - Crisp exponential acceleration/deceleration constants (no floaty ice-skating).
 */
export class PlayerLocomotion {
  private readonly result: LocomotionResult = {
    moveX: 0,
    moveZ: 0,
    targetYaw: 0,
    turnSpeed: CONTROLLER_CONFIG.locomotion.exploreTurnSpeed,
    snapYaw: false,
    speed: CONTROLLER_CONFIG.locomotion.moveSpeed,
    accel: CONTROLLER_CONFIG.locomotion.groundAccel,
    decel: CONTROLLER_CONFIG.locomotion.groundDecel,
  };

  public compute(
    moveInputX: number,
    moveInputY: number,
    grounded: boolean,
    heroYaw: number,
    stance: PlayerStance,
    cameraRig: CameraRig,
    sprinting = false
  ): LocomotionResult {
    cameraRig.getForwardXZ(_fwd);
    cameraRig.getRightXZ(_right);

    const moveFwd = -moveInputY;
    const moveRight = moveInputX;

    let mx = _fwd.x * moveFwd + _right.x * moveRight;
    let mz = _fwd.z * moveFwd + _right.z * moveRight;
    const mag = Math.hypot(mx, mz);
    if (mag > 1) {
      mx /= mag;
      mz /= mag;
    }

    const cfg = CONTROLLER_CONFIG.locomotion;
    const isAiming = stance === 'RANGED_AIM' || stance === 'FIRST_PERSON';

    this.result.moveX = mx;
    this.result.moveZ = mz;
    const baseSpeed = isAiming ? cfg.aimMoveSpeed : cfg.moveSpeed;
    this.result.speed = sprinting && !isAiming ? baseSpeed * 1.28 : baseSpeed;
    this.result.accel = grounded ? cfg.groundAccel : cfg.airAccel;
    this.result.decel = grounded ? cfg.groundDecel : cfg.airDecel;

    if (isAiming) {
      // Face exact camera horizontal forward direction for crisp 8-way strafing
      this.result.targetYaw = Math.atan2(_fwd.x, _fwd.z);
      this.result.turnSpeed = cfg.aimTurnSpeed;
      this.result.snapYaw = stance === 'FIRST_PERSON';
    } else if (mag > 0.08) {
      // EXPLORE_MELEE: freely face WASD travel direction independent of camera orbit
      this.result.targetYaw = Math.atan2(mx, mz);
      this.result.turnSpeed = cfg.exploreTurnSpeed;
      this.result.snapYaw = false;
    } else {
      this.result.targetYaw = heroYaw;
      this.result.turnSpeed = 0;
      this.result.snapYaw = false;
    }

    return this.result;
  }

  public static dampYaw(currentYaw: number, targetYaw: number, speed: number, dt: number): number {
    if (speed <= 0) return currentYaw;
    const diff = shortestAngleDiff(currentYaw, targetYaw);
    return currentYaw + diff * (1 - Math.exp(-speed * dt));
  }
}
