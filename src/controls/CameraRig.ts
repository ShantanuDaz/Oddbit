import * as THREE from 'three';
import { combatVisualConfig } from '../combat/combatVisualConfig';
import { CONTROLLER_CONFIG, type PlayerStance } from './ControllerConfig';

const _centerNdc = new THREE.Vector2(0, 0);
const _worldUp = new THREE.Vector3(0, 1, 0);

/**
 * CameraRig:
 * - Orbit spring-arm camera anchored to a shoulder-height pivot above the hero.
 * - Unlimited 360° Yaw, Pitch clamped to [-60°, +75°] to prevent gimbal flip.
 * - Smooth exponential damping (`1 - Math.exp(-speed * dt)`) between EXPLORE_MELEE,
 *   RANGED_AIM (Over-the-Shoulder ADS), and FIRST_PERSON.
 * - Anti-clipping wall collision: pulls forward IMMEDIATELY on hit, eases back out when clear.
 */
export class CameraRig {
  public readonly camera: THREE.PerspectiveCamera;

  private yaw = 0;
  private pitch = 0.22; // Slight downward look (~12.6°) on spawn
  private baseDistance: number = CONTROLLER_CONFIG.camera.defaultDistance;

  private currentRightOffset = 0;
  private currentUpOffset: number = CONTROLLER_CONFIG.camera.stances.EXPLORE_MELEE.upOffset;
  private currentDistanceOffset = 0;
  private currentArmLength: number = CONTROLLER_CONFIG.camera.defaultDistance;
  private currentFov: number = CONTROLLER_CONFIG.camera.stances.EXPLORE_MELEE.fov;

  private readonly pivotPos = new THREE.Vector3();
  private readonly targetPivotPos = new THREE.Vector3();
  private readonly lookDir = new THREE.Vector3();
  private readonly forwardXZ = new THREE.Vector3(0, 0, -1);
  private readonly rightXZ = new THREE.Vector3(1, 0, 0);
  private readonly desiredPos = new THREE.Vector3();
  private readonly rayDir = new THREE.Vector3();
  private readonly lookTarget = new THREE.Vector3();

  private readonly raycaster = new THREE.Raycaster();
  private readonly hitsScratch: THREE.Intersection[] = [];
  private occluders: THREE.Object3D[] = [];
  private terrainHeightFn?: (x: number, z: number) => number;

  private diveProgress = 1;
  private trauma = 0;
  private shakeTime = 0;
  private readonly shakeOffset = new THREE.Vector3();

  constructor(camera: THREE.PerspectiveCamera) {
    this.camera = camera;
    this.camera.fov = this.currentFov;
    this.camera.updateProjectionMatrix();
  }

  public setOccluders(objs: THREE.Object3D[], terrainHeightFn?: (x: number, z: number) => number): void {
    this.occluders = objs;
    this.terrainHeightFn = terrainHeightFn;
  }

  public clearOccluders(): void {
    this.occluders = [];
    this.terrainHeightFn = undefined;
  }

  public getYaw(): number {
    return this.yaw;
  }

  public getPitch(): number {
    return this.pitch;
  }

  public getPivotPosition(out: THREE.Vector3): THREE.Vector3 {
    return out.copy(this.pivotPos);
  }

  /** Flattened horizontal forward direction (where W moves). */
  public getForwardXZ(out: THREE.Vector3): THREE.Vector3 {
    out.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).normalize();
    return out;
  }

  /** Flattened horizontal right direction (where D moves). */
  public getRightXZ(out: THREE.Vector3): THREE.Vector3 {
    out.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)).normalize();
    return out;
  }

  /** Full 3D look direction matching the exact center crosshair. */
  public getLookDirection(out: THREE.Vector3): THREE.Vector3 {
    const cosP = Math.cos(this.pitch);
    out.set(
      -Math.sin(this.yaw) * cosP,
      Math.sin(this.pitch),
      -Math.cos(this.yaw) * cosP
    ).normalize();
    return out;
  }

  /** Configures a raycaster from the exact center of the camera (crosshair). */
  public setCenterAimRay(raycaster: THREE.Raycaster): void {
    raycaster.setFromCamera(_centerNdc, this.camera);
  }

  public addTrauma(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  public setAngles(yaw: number, pitch: number): void {
    const { minPitchRad, maxPitchRad } = CONTROLLER_CONFIG.mouse;
    this.yaw = yaw;
    this.pitch = Math.max(minPitchRad, Math.min(maxPitchRad, pitch));
  }

  public addLookDelta(deltaYaw: number, deltaPitch: number): void {
    this.yaw += deltaYaw;
    const { minPitchRad, maxPitchRad } = CONTROLLER_CONFIG.mouse;
    this.pitch = Math.max(minPitchRad, Math.min(maxPitchRad, this.pitch + deltaPitch));
  }

  public addZoomDelta(delta: number, stance: PlayerStance): void {
    if (stance === 'FIRST_PERSON') return;
    const { minDistance, maxDistance } = CONTROLLER_CONFIG.camera;
    this.baseDistance = Math.max(minDistance, Math.min(maxDistance, this.baseDistance + delta));
  }

  public snapTo(x: number, y: number, z: number, stance: PlayerStance = 'EXPLORE_MELEE'): void {
    const cfg = CONTROLLER_CONFIG.camera;
    const stCfg = cfg.stances[stance];
    this.yaw = 0;
    this.pitch = -0.22; // Gentle downward tilt toward hero/arena
    this.baseDistance = cfg.defaultDistance;
    this.currentRightOffset = stCfg.rightOffset;
    this.currentUpOffset = stCfg.upOffset;
    this.currentDistanceOffset = stCfg.distanceOffset;
    this.currentArmLength = Math.max(cfg.minDistance, this.baseDistance + this.currentDistanceOffset);
    this.currentFov = stCfg.fov;
    this.diveProgress = 0;

    this.camera.fov = this.currentFov;
    this.camera.updateProjectionMatrix();

    this.pivotPos.set(x, y + cfg.pivotHeight, z);
    this.applyTransform(stance, 1);
  }

  public isDiveComplete(): boolean {
    return this.diveProgress >= 0.95;
  }

  public update(
    targetX: number,
    targetY: number,
    targetZ: number,
    stance: PlayerStance,
    dt: number
  ): void {
    const cfg = CONTROLLER_CONFIG.camera;
    const stCfg = cfg.stances[stance];

    this.diveProgress = Math.min(1, this.diveProgress + dt * 2.2);

    // Frame-rate independent exponential damping
    const followAlpha = 1 - Math.exp(-cfg.followDamp * dt);
    const offsetAlpha = 1 - Math.exp(-cfg.offsetDamp * dt);
    const fovAlpha = 1 - Math.exp(-cfg.fovDamp * dt);

    // Smoothly blend stance offsets & FOV
    this.currentRightOffset += (stCfg.rightOffset - this.currentRightOffset) * offsetAlpha;
    this.currentUpOffset += (stCfg.upOffset - this.currentUpOffset) * offsetAlpha;
    this.currentDistanceOffset += (stCfg.distanceOffset - this.currentDistanceOffset) * offsetAlpha;
    this.currentFov += (stCfg.fov - this.currentFov) * fovAlpha;

    if (Math.abs(this.camera.fov - this.currentFov) > 0.04) {
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    // Update horizontal basis from yaw
    this.forwardXZ.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).normalize();
    this.rightXZ.crossVectors(this.forwardXZ, _worldUp).normalize();

    const anchorHeight = stance === 'FIRST_PERSON' ? cfg.firstPersonEyeHeight : cfg.pivotHeight;
    this.targetPivotPos.set(
      targetX + this.rightXZ.x * this.currentRightOffset,
      targetY + anchorHeight + this.currentUpOffset,
      targetZ + this.rightXZ.z * this.currentRightOffset
    );

    if (stance === 'FIRST_PERSON') {
      // Snap cleanly to eye level in 1st-person so there is zero head-lag wobble
      this.pivotPos.lerp(this.targetPivotPos, 1 - Math.exp(-32 * dt));
    } else {
      this.pivotPos.lerp(this.targetPivotPos, followAlpha);
    }

    this.applyTransform(stance, dt);
  }

  private applyTransform(stance: PlayerStance, dt: number): void {
    const cfg = CONTROLLER_CONFIG.camera;
    this.getLookDirection(this.lookDir);

    if (stance === 'FIRST_PERSON') {
      this.camera.position.copy(this.pivotPos);
      this.lookTarget.copy(this.pivotPos).addScaledVector(this.lookDir, 20);
      this.camera.lookAt(this.lookTarget);
      return;
    }

    // Desired arm length before collision
    const desiredLen = Math.max(
      cfg.collisionMinDistance,
      this.baseDistance + this.currentDistanceOffset
    );

    // Camera sits behind pivot along -lookDir
    this.rayDir.copy(this.lookDir).negate();
    this.desiredPos.copy(this.pivotPos).addScaledVector(this.rayDir, desiredLen);

    // Anti-clipping collision check against solid architecture/platforms
    let clearLen = desiredLen;
    if (this.occluders.length > 0) {
      this.raycaster.near = 0.2;
      this.raycaster.far = desiredLen;
      this.raycaster.set(this.pivotPos, this.rayDir);
      this.hitsScratch.length = 0;
      this.raycaster.intersectObjects(this.occluders, false, this.hitsScratch);
      for (let i = 0; i < this.hitsScratch.length; i++) {
        const hit = this.hitsScratch[i];
        if (hit.distance < clearLen) {
          clearLen = Math.max(cfg.collisionMinDistance, hit.distance - cfg.collisionPullInPadding);
        }
      }
      this.hitsScratch.length = 0;
    }

    // Prevent camera from dipping underground on open terrain worlds
    if (this.terrainHeightFn) {
      const groundAtCam = this.terrainHeightFn(this.desiredPos.x, this.desiredPos.z);
      const minCamY = groundAtCam + 0.55;
      if (this.desiredPos.y < minCamY && this.rayDir.y < -0.01) {
        const t = (minCamY - this.pivotPos.y) / this.rayDir.y;
        if (t > 0 && t < clearLen) {
          clearLen = Math.max(cfg.collisionMinDistance, t);
        }
      }
    }

    // Instant pull-in when blocked; smooth ease-out once clear
    if (clearLen < this.currentArmLength) {
      this.currentArmLength = clearLen;
    } else {
      const recoverAlpha = 1 - Math.exp(-cfg.collisionRecoverSpeed * dt);
      this.currentArmLength += (clearLen - this.currentArmLength) * recoverAlpha;
    }

    this.camera.position.copy(this.pivotPos).addScaledVector(this.rayDir, this.currentArmLength);
    // Final floor guard in case terrain slopes right underneath the eased position
    if (this.terrainHeightFn) {
      const g = this.terrainHeightFn(this.camera.position.x, this.camera.position.z);
      if (this.camera.position.y < g + 0.5) {
        this.camera.position.y = g + 0.5;
      }
    }

    this.lookTarget.copy(this.pivotPos).addScaledVector(this.lookDir, 24);

    // Apply decaying trauma micro camera shake AFTER collision so it never clips into walls
    if (this.trauma > 0.001) {
      this.trauma = Math.max(0, this.trauma - combatVisualConfig.feedback.cameraShakeDecay * dt);
      this.shakeTime += dt * 42;
      const shakePower = this.trauma * this.trauma * combatVisualConfig.feedback.cameraShakeMaxOffset;
      const sx = Math.sin(this.shakeTime * 1.7) * shakePower;
      const sy = Math.cos(this.shakeTime * 2.3) * shakePower;
      this.shakeOffset.set(
        this.rightXZ.x * sx,
        sy,
        this.rightXZ.z * sx
      );
      this.camera.position.add(this.shakeOffset);
      this.lookTarget.addScaledVector(this.shakeOffset, 1.5);
    }

    this.camera.lookAt(this.lookTarget);
  }
}
