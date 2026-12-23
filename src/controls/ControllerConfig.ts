/**
 * Single centralized configuration object for the Hybrid 3rd-Person Action Controller.
 * All camera offsets, FOVs, turn speeds, damping rates, lunge forces, sensitivity,
 * and grace timers live here so gameplay feel can be tuned in one place.
 */
export const CONTROLLER_CONFIG = {
  /** Mouse, Touch & Gamepad Look */
  mouse: {
    sensitivity: 0.0026,
    invertY: false,
    touchLookSensitivityX: 0.0052,
    touchLookSensitivityY: 0.0042,
    touchJoystickDeadzone: 0.1,
    gamepadDeadzone: 0.15,
    gamepadLookSensitivity: 2.6,
    /** Vertical pitch limits in radians (-60° to +75°). */
    minPitchRad: (-60 * Math.PI) / 180,
    maxPitchRad: (75 * Math.PI) / 180,
  },

  /** Subtle touch aim assist (only active when activeInputMode === 'touch'). */
  touchAimAssist: {
    meleeMagnetismRange: 6.8,
    meleeMagnetismMinDot: 0.15, // Wider cone (~81° half-angle) on glass
    reticleFrictionScale: 0.52, // Slows look delta when crosshair passes over an enemy
    reticleFrictionAngleCos: 0.992, // ~7° cone around center reticle
  },

  /** Input buffering window (seconds) for crisp combo, dash, jump, and weapon feel. */
  inputBufferSeconds: 0.15,

  /** Camera Spring-Arm & Stance Offsets */
  camera: {
    pivotHeight: 1.38,
    firstPersonEyeHeight: 1.24,
    defaultDistance: 6.2,
    minDistance: 2.6,
    maxDistance: 10.5,
    zoomStep: 0.65,
    collisionPullInPadding: 0.32,
    collisionMinDistance: 1.15,
    /** How fast the camera eases back out after clearing a wall (instant snap in). */
    collisionRecoverSpeed: 10.0,
    /** Exponential damping speeds for camera offsets, FOV, and pivot follow. */
    followDamp: 18.0,
    offsetDamp: 12.0,
    fovDamp: 12.0,
    distanceDamp: 12.0,

    stances: {
      EXPLORE_MELEE: {
        fov: 54,
        rightOffset: 0.0,
        upOffset: 0.25,
        distanceOffset: 0.0,
      },
      RANGED_AIM: {
        fov: 46, // ~15% narrower zoom for Over-the-Shoulder ADS
        rightOffset: 0.88,
        upOffset: 0.16,
        distanceOffset: -2.4,
      },
      FIRST_PERSON: {
        fov: 68,
        rightOffset: 0.0,
        upOffset: 0.0,
        distanceOffset: 0.0,
      },
    },
  },

  /** Locomotion & Facing */
  locomotion: {
    moveSpeed: 6.4,
    aimMoveSpeed: 5.0,
    groundAccel: 22.0,
    groundDecel: 26.0,
    airAccel: 11.0,
    airDecel: 4.5,
    exploreTurnSpeed: 16.0,
    aimTurnSpeed: 28.0,
    jumpVelocity: 10.6,
    gravity: -26.0,
    coyoteSeconds: 0.12,
    dodgeSpeed: 14.2,
    dodgeDuration: 0.22,
    dodgeCooldown: 0.52,
    dodgeInvuln: 0.28,
  },

  /** Hybrid Sword & Gun Combat */
  combat: {
    /** Seconds to stay in RANGED_AIM after firing a hip-shot or last ADS shot. */
    aimGraceSeconds: 1.2,
    gunFireCooldown: 0.18,
    gunMaxRange: 100.0,
    /** Minimum dot product between camera forward and muzzle->target so player never shoots backward. */
    minMuzzleForwardDot: 0.25,
    gunRecoilDuration: 0.14,

    swordCooldown: 0.26,
    swordSwingDuration: 0.24,
    swordComboResetSeconds: 0.85,
    swordHitRadius: 2.35,
    swordHitReach: 1.15,
    swordLungeImpulse: 5.8,
    swordMagnetismRange: 5.5,
    swordMagnetismMinDot: 0.35, // ~70° forward cone half-angle
    swordHitStop: 0.048,
    gunHitStop: 0.032,
  },
} as const;

export type PlayerStance = 'EXPLORE_MELEE' | 'RANGED_AIM' | 'FIRST_PERSON';
export type WeaponKind = 'sword' | 'gun';
