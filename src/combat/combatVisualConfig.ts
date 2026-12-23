/**
 * Single centralized configuration for all weapon visuals, VFX pools,
 * 3-hit combo phase timings, heat synergy, hitstop, and micro camera shake.
 */
export const combatVisualConfig = {
  /** Pool Sizes (pre-allocated once at startup, zero per-frame alloc/dispose). */
  pools: {
    beams: 14,
    muzzleFlashes: 8,
    impactRings: 14,
    scorchDecals: 16,
    sparks: 64,
    crossFlashes: 10,
    slashRibbons: 6,
  },

  /** Laser Gun Visuals & Rhythm */
  laser: {
    coreColor: 0xffffff,
    haloColor: 0x00e5ff,
    hotHaloColor: 0xff6b2b,
    boltSpeed: 64.0, // fast glowing projectile bolt (not a continuous torch beam)
    boltCoreRadius: 0.028,
    boltCoreLength: 1.35,
    boltHaloRadius: 0.075,
    boltHaloLength: 1.75,
    muzzleFlashDuration: 0.052,
    muzzleFlashScale: 0.34,
    impactRingDuration: 0.18,
    impactRingMaxScale: 0.85,
    scorchDuration: 0.4,
    impactSparkCount: 7,
    recoilDuration: 0.125,
    stanceBlendSpeed: 14.0, // ~120ms raise/holster
  },

  /** Energy / Heat Synergy Mechanic */
  heat: {
    perShot: 0.16,
    passiveCoolRate: 0.42, // per second when not firing
    overheatCoolRate: 0.55,
    swordHitCoolBonus: 0.4, // landing a sword hit rapidly cools the blaster
    overheatLockoutSeconds: 0.85,
  },

  /** 3-Hit Procedural Sword Combo Timings (seconds) */
  sword: {
    edgeColor: 0x2ee6d6,
    finisherEdgeColor: 0xff9f43,
    ribbonDuration: 0.165,
    hitSparkCount: 9,
    phases: [
      {
        // Hit 1: Fast right-to-left diagonal slash
        anticipation: 0.065,
        active: 0.11,
        recovery: 0.19,
        total: 0.365,
        arcRadius: 1.55,
        arcWidth: 0.48,
        ribbonRoll: -0.35,
        knockback: 3.4,
      },
      {
        // Hit 2: Snappy left-to-right reverse upward slash
        anticipation: 0.06,
        active: 0.11,
        recovery: 0.19,
        total: 0.36,
        arcRadius: 1.58,
        arcWidth: 0.5,
        ribbonRoll: 0.4,
        knockback: 3.8,
      },
      {
        // Hit 3 (Finisher): Heavier wide horizontal cleave
        anticipation: 0.08,
        active: 0.13,
        recovery: 0.24,
        total: 0.45,
        arcRadius: 1.92,
        arcWidth: 0.72,
        ribbonRoll: 0.0,
        knockback: 6.2,
      },
    ],
  },

  /** Shared Combat Juice & Feedback */
  feedback: {
    swordHitStopHit12: 0.042,
    swordHitStopHit3: 0.058,
    targetFlashDuration: 0.082,
    cameraShakeDecay: 3.8,
    cameraShakeMaxOffset: 0.14,
    trauma: {
      laserShot: 0.08,
      swordHit12: 0.2,
      swordHit3: 0.38,
    },
    crosshairBloomDuration: 0.14,
  },
} as const;
