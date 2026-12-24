import * as THREE from 'three';
import type { SoundSynth } from '../../audio/SoundSynth';
import { EventBus } from '../../core/EventBus';
import type { SolidCollider } from '../../core/Physics';
import type { Hero } from '../../entities/Hero';
import type { ParticleSystem } from '../../graphics/ParticleSystem';

export interface JumpPadToy {
  position: THREE.Vector3;
  radius: number;
  launchVy: number;
  forwardDir?: THREE.Vector3;
  forwardBoost?: number;
  mesh?: THREE.Object3D;
  cooldown: number;
  pulseTimer?: number;
}

export interface MagBoostToy {
  position: THREE.Vector3;
  halfW: number;
  halfD: number;
  rotY: number;
  boostMultiplier: number;
  duration: number;
  mesh?: THREE.Object3D;
  cooldown: number;
}

export interface PhysicsBallToy {
  mesh: THREE.Object3D;
  spinMesh?: THREE.Object3D;
  radius: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  spawnPos: THREE.Vector3;
  respawnTimer: number;
  bounceCooldown: number;
  kickCooldown: number;
}

export interface GoalZoneToy {
  position: THREE.Vector3;
  rotY: number;
  halfWidth: number;
  height: number;
  halfDepth: number;
}

const GRAVITY = -22;
const RESTITUTION = 0.62;
const GROUND_FRICTION = 2.4;
const AIR_DRAG = 0.25;
const RESPAWN_DELAY = 1.8;

const _tmpDir = new THREE.Vector3();
const _tmpSpinAxis = new THREE.Vector3();
const _tmpQuat = new THREE.Quaternion();

/** Reusable, planet-agnostic interactive world toys system (zero per-frame allocations). */
export class InteractiveToysSystem {
  public readonly jumpPads: JumpPadToy[] = [];
  public readonly magBoosts: MagBoostToy[] = [];
  public readonly balls: PhysicsBallToy[] = [];
  public readonly goals: GoalZoneToy[] = [];
  public goalsScored = 0;

  private readonly waterY?: number;
  private readonly maxPlayRadius?: number;

  constructor(options?: { waterY?: number; maxPlayRadius?: number }) {
    this.waterY = options?.waterY;
    this.maxPlayRadius = options?.maxPlayRadius;
  }

  public addJumpPad(pad: JumpPadToy): void {
    pad.pulseTimer = 0;
    this.jumpPads.push(pad);
  }
  public addMagBoost(strip: MagBoostToy): void { this.magBoosts.push(strip); }
  public addBall(ball: PhysicsBallToy): void { this.balls.push(ball); }
  public addGoal(goal: GoalZoneToy): void { this.goals.push(goal); }

  public update(
    dt: number, hero: Hero, particles: ParticleSystem, sound: SoundSynth,
    terrainHeightFn?: (x: number, z: number) => number,
    colliders: readonly SolidCollider[] = []
  ): void {
    for (let i = 0; i < this.jumpPads.length; i++) {
      const pad = this.jumpPads[i];
      if (pad.cooldown > 0) pad.cooldown = Math.max(0, pad.cooldown - dt);
      if (pad.pulseTimer && pad.pulseTimer > 0) {
        pad.pulseTimer = Math.max(0, pad.pulseTimer - dt);
        if (pad.mesh) {
          const bump = Math.sin((1 - pad.pulseTimer / 0.28) * Math.PI) * 0.18;
          pad.mesh.scale.set(1 + bump, 1 + bump * 0.5, 1 + bump);
        }
      } else if (pad.mesh && pad.mesh.scale.x !== 1) pad.mesh.scale.setScalar(1);
      if (pad.cooldown > 0) continue;
      const dx = hero.pos.x - pad.position.x;
      const dz = hero.pos.z - pad.position.z;
      if (dx * dx + dz * dz <= pad.radius * pad.radius && Math.abs(hero.pos.y - pad.position.y) < 1.8) {
        const fx = pad.forwardDir ? pad.forwardDir.x * (pad.forwardBoost ?? 0) : 0;
        const fz = pad.forwardDir ? pad.forwardDir.z * (pad.forwardBoost ?? 0) : 0;
        hero.launchUpward(pad.launchVy, fx, fz);
        pad.cooldown = 0.45;
        pad.pulseTimer = 0.28;
        particles.spawnShockwave(pad.position.x, pad.position.y + 0.18, pad.position.z, 0x2de6e2);
        particles.spawnSeverSparks(pad.position.x, pad.position.y + 0.4, pad.position.z, 10);
        sound.unlock();
        sound.playJumpPad();
      }
    }

    for (let i = 0; i < this.magBoosts.length; i++) {
      const s = this.magBoosts[i];
      if (s.cooldown > 0) s.cooldown = Math.max(0, s.cooldown - dt);
      if (s.cooldown > 0 || Math.abs(hero.pos.y - s.position.y) > 1.6) continue;
      const cos = Math.cos(-s.rotY);
      const sin = Math.sin(-s.rotY);
      const wx = hero.pos.x - s.position.x;
      const wz = hero.pos.z - s.position.z;
      if (Math.abs(wx * cos - wz * sin) <= s.halfW && Math.abs(wx * sin + wz * cos) <= s.halfD) {
        hero.applySpeedBoost(s.boostMultiplier, s.duration);
        s.cooldown = 0.45;
        particles.spawnSeverSparks(hero.pos.x, hero.pos.y + 0.25, hero.pos.z, 6);
        sound.unlock();
        sound.playMagBoost();
      }
    }

    for (let i = 0; i < this.balls.length; i++) {
      this.stepBall(this.balls[i], dt, hero, particles, sound, terrainHeightFn, colliders);
    }
  }

  private stepBall(
    b: PhysicsBallToy, dt: number, hero: Hero, particles: ParticleSystem, sound: SoundSynth,
    terrainHeightFn?: (x: number, z: number) => number,
    colliders: readonly SolidCollider[] = []
  ): void {
    if (b.bounceCooldown > 0) b.bounceCooldown = Math.max(0, b.bounceCooldown - dt);
    if (b.kickCooldown > 0) b.kickCooldown = Math.max(0, b.kickCooldown - dt);
    if (b.respawnTimer > 0) {
      b.respawnTimer -= dt;
      if (b.respawnTimer <= 0) this.respawnBall(b, particles);
      return;
    }

    b.vel.y += GRAVITY * dt;
    const airDamp = Math.max(0, 1 - AIR_DRAG * dt);
    b.vel.x *= airDamp;
    b.vel.z *= airDamp;
    b.pos.addScaledVector(b.vel, dt);

    const groundY = terrainHeightFn ? terrainHeightFn(b.pos.x, b.pos.z) : 0;
    if (b.pos.y <= groundY) {
      b.pos.y = groundY;
      if (b.vel.y < -2.2) {
        b.vel.y = -b.vel.y * RESTITUTION;
        if (b.bounceCooldown <= 0) { b.bounceCooldown = 0.14; sound.playBallBounce(); }
      } else {
        b.vel.y = 0;
        const fric = Math.max(0, 1 - GROUND_FRICTION * dt);
        b.vel.x *= fric;
        b.vel.z *= fric;
      }
    }

    if (colliders.length > 0) this.bounceColliders(b, colliders);

    const outOfBounds = this.maxPlayRadius !== undefined &&
      b.pos.x * b.pos.x + b.pos.z * b.pos.z > this.maxPlayRadius * this.maxPlayRadius;
    const deepWater = this.waterY !== undefined && groundY < this.waterY - 1.1 && b.pos.y <= this.waterY;
    if (outOfBounds || deepWater) { this.respawnBall(b, particles); return; }

    if (b.kickCooldown <= 0) {
      const dx = b.pos.x - hero.pos.x;
      const dz = b.pos.z - hero.pos.z;
      const minDist = hero.radius + b.radius + 0.15;
      const dSq = dx * dx + dz * dz;
      if (dSq < minDist * minDist && Math.abs(b.pos.y - hero.pos.y) < b.radius * 2 + 0.6) {
        const dist = Math.sqrt(dSq) || 0.001;
        const heroSpeed = Math.hypot(hero.vel.x, hero.vel.z);
        const kickPower = Math.max(7.5, heroSpeed * 1.45 + 4.5);
        b.vel.x = (dx / dist) * kickPower + hero.vel.x * 0.4;
        b.vel.z = (dz / dist) * kickPower + hero.vel.z * 0.4;
        b.vel.y = Math.max(b.vel.y, 4.8 + heroSpeed * 0.2);
        b.kickCooldown = 0.2;
        particles.spawnSeverSparks(b.pos.x, b.pos.y + b.radius * 0.5, b.pos.z, 6);
        sound.unlock();
        sound.playBallBounce();
      }
    }

    b.mesh.position.copy(b.pos);
    const speedXZ = Math.hypot(b.vel.x, b.vel.z);
    if (speedXZ > 0.05) {
      _tmpSpinAxis.set(b.vel.z / speedXZ, 0, -b.vel.x / speedXZ);
      _tmpQuat.setFromAxisAngle(_tmpSpinAxis, (speedXZ / b.radius) * dt);
      (b.spinMesh ?? b.mesh).quaternion.premultiply(_tmpQuat);
    }

    const centerY = b.pos.y + b.radius;
    for (let i = 0; i < this.goals.length; i++) {
      const g = this.goals[i];
      const cos = Math.cos(-g.rotY);
      const sin = Math.sin(-g.rotY);
      const wx = b.pos.x - g.position.x;
      const wz = b.pos.z - g.position.z;
      const ly = centerY - g.position.y;
      if (Math.abs(wx * cos - wz * sin) <= g.halfWidth && Math.abs(wx * sin + wz * cos) <= g.halfDepth && ly >= 0 && ly <= g.height) {
        this.goalsScored += 1;
        particles.spawnShockwave(g.position.x, g.position.y + 1.8, g.position.z, 0xf2c144);
        particles.spawnShockwave(g.position.x, g.position.y + 2.8, g.position.z, 0x2de6e2);
        particles.spawnSeverSparks(g.position.x, g.position.y + 2.2, g.position.z, 18);
        sound.unlock();
        sound.playGoalFanfare();
        EventBus.emit('TOAST_SHOW', { text: 'GOAL! ★', durationMs: 2000 });
        b.respawnTimer = RESPAWN_DELAY;
        break;
      }
    }
  }

  private bounceColliders(b: PhysicsBallToy, colliders: readonly SolidCollider[]): void {
    const r = b.radius;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if ((c.minY !== undefined && b.pos.y + r * 2 <= c.minY) || (c.maxY !== undefined && b.pos.y >= c.maxY - 0.1)) continue;
      let nx = 0; let nz = 0; let pen = 0;
      if (c.kind === 'cylinder') {
        const dx = b.pos.x - c.x; const dz = b.pos.z - c.z;
        const dSq = dx * dx + dz * dz; const minD = r + c.radius;
        if (dSq >= minD * minD || dSq < 0.0001) continue;
        const d = Math.sqrt(dSq);
        nx = dx / d; nz = dz / d; pen = minD - d;
      } else {
        const rot = c.rotY ?? 0; const cos = Math.cos(-rot); const sin = Math.sin(-rot);
        const wx = b.pos.x - c.x; const wz = b.pos.z - c.z;
        const lx = wx * cos - wz * sin; const lz = wx * sin + wz * cos;
        const dx = lx - Math.max(-c.halfW, Math.min(lx, c.halfW));
        const dz = lz - Math.max(-c.halfD, Math.min(lz, c.halfD));
        const dSq = dx * dx + dz * dz;
        if (dSq >= r * r || dSq < 0.0001) continue;
        const d = Math.sqrt(dSq);
        const rcos = Math.cos(rot); const rsin = Math.sin(rot);
        nx = (dx / d) * rcos - (dz / d) * rsin;
        nz = (dx / d) * rsin + (dz / d) * rcos;
        pen = r - d;
      }
      b.pos.x += nx * pen; b.pos.z += nz * pen;
      const vn = b.vel.x * nx + b.vel.z * nz;
      if (vn < 0) { b.vel.x -= (1 + RESTITUTION) * vn * nx; b.vel.z -= (1 + RESTITUTION) * vn * nz; }
    }
  }

  private respawnBall(b: PhysicsBallToy, particles: ParticleSystem): void {
    b.pos.copy(b.spawnPos); b.vel.set(0, 2.2, 0); b.mesh.position.copy(b.pos); b.respawnTimer = 0;
    particles.spawnShockwave(b.spawnPos.x, b.spawnPos.y + 0.25, b.spawnPos.z, 0x2de6e2);
    particles.spawnSeverSparks(b.spawnPos.x, b.spawnPos.y + b.radius, b.spawnPos.z, 10);
  }

  public hitBallByWeapon(
    b: PhysicsBallToy, dir: THREE.Vector3, power: number,
    particles: ParticleSystem, sound: SoundSynth, kind: 'gun' | 'sword'
  ): void {
    if (b.respawnTimer > 0) return;
    _tmpDir.copy(dir).normalize();
    b.vel.x = _tmpDir.x * power; b.vel.z = _tmpDir.z * power;
    b.vel.y = Math.max(b.vel.y + 2.5, Math.max(4.5, _tmpDir.y * power + 5.5));
    b.kickCooldown = 0.16;
    particles.spawnSeverSparks(b.pos.x, b.pos.y + b.radius, b.pos.z, 10);
    particles.spawnShockwave(b.pos.x, b.pos.y + b.radius * 0.5, b.pos.z, 0x2de6e2);
    EventBus.emit('HIT_CONFIRM', { kind, kill: false });
    sound.unlock(); sound.playBallBounce();
  }

  public tryHitBallWithRay(
    origin: THREE.Vector3, dir: THREE.Vector3, maxDist: number,
    power: number, particles: ParticleSystem, sound: SoundSynth
  ): boolean {
    for (let i = 0; i < this.balls.length; i++) {
      const b = this.balls[i];
      if (b.respawnTimer > 0) continue;
      const proj = (b.pos.x - origin.x) * dir.x + (b.pos.y + b.radius - origin.y) * dir.y + (b.pos.z - origin.z) * dir.z;
      if (proj < 0 || proj > maxDist) continue;
      const dx = origin.x + dir.x * proj - b.pos.x;
      const dy = origin.y + dir.y * proj - (b.pos.y + b.radius);
      const dz = origin.z + dir.z * proj - b.pos.z;
      const hitR = b.radius + 0.35;
      if (dx * dx + dy * dy + dz * dz <= hitR * hitR) {
        this.hitBallByWeapon(b, dir, power, particles, sound, 'gun');
        return true;
      }
    }
    return false;
  }

  public tryHitBallWithSword(
    hitX: number, hitY: number, hitZ: number, hitRadius: number,
    dirX: number, dirZ: number, power: number, particles: ParticleSystem, sound: SoundSynth
  ): boolean {
    for (let i = 0; i < this.balls.length; i++) {
      const b = this.balls[i];
      if (b.respawnTimer > 0) continue;
      const dx = b.pos.x - hitX; const dz = b.pos.z - hitZ;
      const r = hitRadius + b.radius + 0.25;
      if (dx * dx + dz * dz <= r * r && Math.abs(b.pos.y + b.radius - hitY) < b.radius + 2.0) {
        _tmpDir.set(dirX, 0.28, dirZ);
        this.hitBallByWeapon(b, _tmpDir, power, particles, sound, 'sword');
        return true;
      }
    }
    return false;
  }
}
