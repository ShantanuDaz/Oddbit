import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { SoundSynth } from '../../../audio/SoundSynth';
import { EventBus } from '../../../core/EventBus';
import type { SolidCollider } from '../../../core/Physics';
import type { CombatTarget } from '../../../core/types';
import type { ParticleSystem } from '../../../graphics/ParticleSystem';
import type { InteractiveToysSystem, PhysicsBallToy } from '../../world/InteractiveToys';
import { getSolterraHeight, SOLTERRA_POIS } from './planet.terrain';

const HIGH_SCORE_KEY = 'oddbit:funhouse:highScore';

interface GalleryTargetRuntime extends CombatTarget {
  group: THREE.Group;
  trackBaseX: number;
  trackY: number;
  trackZ: number;
  rangeX: number;
  speed: number;
  phase: number;
  points: number;
  respawnTimer: number;
  flipAngle: number;
  _calmed: boolean;
  _x: number;
  _y: number;
  _z: number;
}

interface RingHoop {
  x: number;
  y: number;
  z: number;
  radius: number;
  points: number;
  label: string;
  cooldown: number;
  mat: THREE.MeshStandardMaterial;
}

function makeArcadeSignTexture(text: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#1b263b';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#ff6b6b';
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, 496, 112);
    ctx.fillStyle = '#ffe066';
    ctx.font = 'bold 42px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 66);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Self-contained Fun House Arcade pavilion (Neon Shooting Gallery + Hoop Ball Toss).
 * Zero per-frame heap allocations inside `update()`.
 */
export class FunHouseSystem {
  public readonly targets: CombatTarget[] = [];
  public readonly startPedestalPos: { x: number; y: number; z: number };

  private readonly galleryTargets: GalleryTargetRuntime[] = [];
  private readonly hoops: RingHoop[] = [];
  private tossBall: PhysicsBallToy | null = null;
  private tossSpawn = new THREE.Vector3();

  private active = false;
  private timer = 0;
  private score = 0;
  private highScore = 0;
  private lastCountdownSec = 30;
  private pendingHitEvent = false;
  private pendingHitPts = 0;
  private pendingHitPos = new THREE.Vector3();

  constructor(
    parent: THREE.Group,
    colliders: SolidCollider[],
    solidTargets: THREE.Object3D[],
    toys: InteractiveToysSystem
  ) {
    try {
      this.highScore = Number(localStorage.getItem(HIGH_SCORE_KEY) ?? 0) || 0;
    } catch {
      this.highScore = 0;
    }

    const cx = SOLTERRA_POIS.funHouse.x;
    const cz = SOLTERRA_POIS.funHouse.z;
    const cy = getSolterraHeight(cx, cz);

    // 1. Broad wooden boardwalk deck
    const deck = new THREE.Mesh(
      new RoundedBoxGeometry(24, 0.34, 15, 1, 0.06),
      new THREE.MeshStandardMaterial({ color: 0xb08963, roughness: 0.82 })
    );
    deck.position.set(cx, cy - 0.12, cz);
    deck.receiveShadow = true;
    parent.add(deck);

    // 2. Covered Neon Shooting Gallery Booth (left half of deck)
    const bx = cx - 5.2;
    const bz = cz + 2.8;
    const creamMat = new THREE.MeshStandardMaterial({ color: 0xfaf3e3, roughness: 0.65 });
    const coralMat = new THREE.MeshStandardMaterial({ color: 0xff6b6b, roughness: 0.55 });
    const navyMat = new THREE.MeshStandardMaterial({ color: 0x1e2c3e, roughness: 0.6 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xffd166, roughness: 0.38, metalness: 0.35 });

    // Back wall & side pillars (front open so Space Gun shots enter cleanly)
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(10.8, 4.4, 0.45), navyMat);
    backWall.position.set(bx, cy + 2.2, bz + 2.2);
    backWall.castShadow = backWall.receiveShadow = true;
    parent.add(backWall);
    solidTargets.push(backWall);
    colliders.push({ kind: 'box', x: bx, z: bz + 2.2, halfW: 5.5, halfD: 0.32, minY: cy - 2, maxY: cy + 5 });

    // Striped canopy roof
    const canopyGroup = new THREE.Group();
    canopyGroup.position.set(bx, cy + 4.4, bz + 0.2);
    for (let i = 0; i < 6; i++) {
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(1.85, 0.36, 5.2),
        i % 2 === 0 ? coralMat : creamMat
      );
      stripe.position.x = -4.62 + i * 1.85;
      stripe.castShadow = true;
      canopyGroup.add(stripe);
    }
    parent.add(canopyGroup);

    // Four slender corner pillars
    const pillarGeo = new THREE.CylinderGeometry(0.16, 0.18, 4.4, 8);
    for (const px of [bx - 5.1, bx + 5.1]) {
      for (const pz of [bz - 2.0, bz + 2.0]) {
        const pil = new THREE.Mesh(pillarGeo, goldMat);
        pil.position.set(px, cy + 2.2, pz);
        pil.castShadow = true;
        parent.add(pil);
        colliders.push({ kind: 'cylinder', x: px, z: pz, radius: 0.24, minY: cy - 2, maxY: cy + 4.8 });
      }
    }

    // Marquee sign
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(6.8, 1.35, 0.22),
      new THREE.MeshStandardMaterial({
        map: makeArcadeSignTexture('FUN HOUSE ARCADE'),
        roughness: 0.4,
        emissive: 0x3a2618,
        emissiveIntensity: 0.45,
      })
    );
    sign.position.set(bx, cy + 5.25, bz - 2.15);
    parent.add(sign);

    // Low shooting gallery counter
    const counter = new THREE.Mesh(new RoundedBoxGeometry(10.2, 0.9, 0.8, 1, 0.06), coralMat);
    counter.position.set(bx, cy + 0.45, bz - 1.9);
    counter.castShadow = counter.receiveShadow = true;
    parent.add(counter);
    colliders.push({ kind: 'box', x: bx, z: bz - 1.9, halfW: 5.15, halfD: 0.48, minY: cy - 2, maxY: cy + 1.1 });

    // Start Pedestal right in front of the gallery counter
    this.startPedestalPos = { x: bx, y: cy, z: bz - 4.4 };
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.62, 1.1, 12), navyMat);
    ped.position.set(this.startPedestalPos.x, cy + 0.55, this.startPedestalPos.z);
    ped.castShadow = true;
    parent.add(ped);
    const orb = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.26, 0),
      new THREE.MeshStandardMaterial({ color: 0x2ee6d6, emissive: 0x2ee6d6, emissiveIntensity: 1.5 })
    );
    orb.position.set(this.startPedestalPos.x, cy + 1.4, this.startPedestalPos.z);
    parent.add(orb);
    colliders.push({ kind: 'cylinder', x: this.startPedestalPos.x, z: this.startPedestalPos.z, radius: 0.62, minY: cy - 2, maxY: cy + 1.5 });

    // 3 Horizontal Tracks × 3 Sliding Bullseye Targets = 9 Targets
    const trackSpecs = [
      { y: cy + 1.35, z: bz + 0.6, color: 0x2ee6d6, points: 10, speed: 1.35, range: 3.4 },
      { y: cy + 2.35, z: bz + 1.0, color: 0xffd166, points: 25, speed: 2.1, range: 3.6 },
      { y: cy + 3.35, z: bz + 1.4, color: 0xff6b6b, points: 50, speed: 3.05, range: 3.8 },
    ];
    const railGeo = new THREE.BoxGeometry(9.6, 0.12, 0.14);
    const railMat = new THREE.MeshStandardMaterial({ color: 0x566478, metalness: 0.6, roughness: 0.35 });
    const discGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.12, 16);
    discGeo.rotateX(Math.PI * 0.5);
    const innerGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.15, 12);
    innerGeo.rotateX(Math.PI * 0.5);

    trackSpecs.forEach((tr, ti) => {
      const rail = new THREE.Mesh(railGeo, railMat);
      rail.position.set(bx, tr.y - 0.38, tr.z);
      parent.add(rail);

      for (let i = 0; i < 3; i++) {
        const g = new THREE.Group();
        const outerMat = new THREE.MeshStandardMaterial({
          color: tr.color,
          emissive: tr.color,
          emissiveIntensity: 0.55,
          roughness: 0.3,
        });
        const outer = new THREE.Mesh(discGeo, outerMat);
        const inner = new THREE.Mesh(innerGeo, creamMat);
        g.add(outer, inner);
        const phase = (i / 3) * Math.PI * 2 + ti * 0.7;
        const startX = bx + Math.sin(phase) * tr.range;
        g.position.set(startX, tr.y, tr.z);
        parent.add(g);

        const self: GalleryTargetRuntime = {
          id: `fh-target-${ti}-${i}`,
          get x() { return self._x; },
          get y() { return self._y; },
          get z() { return self._z; },
          get calmed() { return self._calmed; },
          _x: startX,
          _y: tr.y,
          _z: tr.z,
          _calmed: false,
          group: g,
          trackBaseX: bx,
          trackY: tr.y,
          trackZ: tr.z,
          rangeX: tr.range,
          speed: tr.speed,
          phase,
          points: tr.points,
          respawnTimer: 0,
          flipAngle: 0,
          applyHitReaction: () => {},
          hitBySever: () => {
            if (self._calmed) return false;
            self._calmed = true;
            self.respawnTimer = 2.4;
            this.pendingHitEvent = true;
            this.pendingHitPts = self.points;
            this.pendingHitPos.set(self._x, self._y, self._z);
            if (this.active) {
              this.score += self.points;
              EventBus.emit('TOAST_SHOW', {
                text: `+${self.points}! Score: ${this.score} (${Math.ceil(this.timer)}s)`,
                durationMs: 1100,
              });
            } else {
              EventBus.emit('TOAST_SHOW', {
                text: `Practice Hit! +${self.points} pts`,
                durationMs: 950,
              });
            }
            return true;
          },
        };
        this.galleryTargets.push(self);
        this.targets.push(self);
      }
    });

    // 3. Mini-Game B — Glowing Hoop / Ring Ball Toss (right half of deck)
    const rx = cx + 6.4;
    this.tossSpawn.set(rx, cy + 0.05, cz - 4.2);
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 0.2, 14), goldMat);
    stand.position.set(this.tossSpawn.x, cy + 0.1, this.tossSpawn.z);
    parent.add(stand);

    const ballGroup = new THREE.Group();
    const ballMesh = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.58, 1),
      new THREE.MeshStandardMaterial({ color: 0xff7b54, emissive: 0xff5a36, emissiveIntensity: 0.4, roughness: 0.35 })
    );
    ballMesh.position.y = 0.58;
    ballMesh.castShadow = true;
    ballGroup.add(ballMesh);
    ballGroup.position.copy(this.tossSpawn);
    parent.add(ballGroup);
    this.tossBall = {
      mesh: ballGroup,
      spinMesh: ballMesh,
      radius: 0.58,
      pos: this.tossSpawn.clone(),
      vel: new THREE.Vector3(),
      spawnPos: this.tossSpawn.clone(),
      respawnTimer: 0,
      bounceCooldown: 0,
      kickCooldown: 0,
    };
    toys.addBall(this.tossBall);

    const hoopSpecs = [
      { dx: -2.4, dz: 1.5, y: cy + 2.1, r: 1.15, pts: 25, label: 'SWISH! +25', color: 0x2ee6d6 },
      { dx: 0.2, dz: 3.4, y: cy + 2.8, r: 1.1, pts: 35, label: 'NICE ARC! +35', color: 0xffd166 },
      { dx: 2.8, dz: 5.0, y: cy + 3.4, r: 1.05, pts: 50, label: 'LONG SHOT! +50', color: 0xff6b6b },
    ];
    for (const hs of hoopSpecs) {
      const hx = rx + hs.dx;
      const hz = cz + hs.dz;
      const mat = new THREE.MeshStandardMaterial({
        color: hs.color,
        emissive: hs.color,
        emissiveIntensity: 1.15,
        roughness: 0.25,
      });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(hs.r, 0.11, 10, 26), mat);
      ring.rotation.x = Math.PI * 0.5;
      ring.position.set(hx, hs.y, hz);
      parent.add(ring);

      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, hs.y - cy, 8), navyMat);
      post.position.set(hx, cy + (hs.y - cy) * 0.5, hz + hs.r + 0.1);
      post.castShadow = true;
      parent.add(post);
      colliders.push({ kind: 'cylinder', x: hx, z: hz + hs.r + 0.1, radius: 0.2, minY: cy - 2, maxY: hs.y + 0.3 });

      this.hoops.push({ x: hx, y: hs.y, z: hz, radius: hs.r + 0.25, points: hs.pts, label: hs.label, cooldown: 0, mat });
    }
  }

  public startGallery(audio: SoundSynth): void {
    this.active = true;
    this.timer = 30.0;
    this.score = 0;
    this.lastCountdownSec = 30;
    for (let i = 0; i < this.galleryTargets.length; i++) {
      const t = this.galleryTargets[i];
      t._calmed = false;
      t.respawnTimer = 0;
      t.flipAngle = 0;
    }
    audio.playGoalFanfare();
    EventBus.emit('TOAST_SHOW', {
      text: `Shooting Gallery GO! (30s • Best: ${this.highScore})`,
      durationMs: 2200,
    });
  }

  public update(dt: number, elapsed: number, particles: ParticleSystem, audio: SoundSynth): void {
    if (this.pendingHitEvent) {
      this.pendingHitEvent = false;
      particles.spawnSeverSparks(this.pendingHitPos.x, this.pendingHitPos.y, this.pendingHitPos.z, 10);
      audio.playMedallionTone(this.pendingHitPts >= 50 ? 4 : this.pendingHitPts >= 25 ? 2 : 1);
    }

    if (this.active) {
      this.timer -= dt;
      const whole = Math.ceil(this.timer);
      if (whole <= 5 && whole > 0 && whole < this.lastCountdownSec) {
        this.lastCountdownSec = whole;
        audio.playTypeTick();
      }
      if (this.timer <= 0) {
        this.active = false;
        const isRecord = this.score > this.highScore;
        if (isRecord) {
          this.highScore = this.score;
          try {
            localStorage.setItem(HIGH_SCORE_KEY, String(this.highScore));
          } catch {
            // ignore
          }
          audio.playGoalFanfare();
          particles.spawnShockwave(this.startPedestalPos.x, this.startPedestalPos.y + 1.4, this.startPedestalPos.z, 0xffd166);
          particles.spawnSeverSparks(this.startPedestalPos.x, this.startPedestalPos.y + 1.6, this.startPedestalPos.z, 20);
        } else {
          audio.playBotCalmed();
        }
        EventBus.emit('TOAST_SHOW', {
          text: isRecord ? `NEW HIGH SCORE: ${this.score}! ★` : `Time! Score: ${this.score} (Best: ${this.highScore})`,
          durationMs: 3200,
        });
      }
    }

    // Slide & flip bullseye targets smoothly
    for (let i = 0; i < this.galleryTargets.length; i++) {
      const t = this.galleryTargets[i];
      if (t._calmed) {
        t.respawnTimer -= dt;
        t.flipAngle = Math.min(Math.PI * 0.5, t.flipAngle + dt * 9.5);
        if (t.respawnTimer <= 0) {
          t._calmed = false;
        }
      } else {
        t.flipAngle = Math.max(0, t.flipAngle - dt * 8.0);
        const spd = this.active ? t.speed : t.speed * 0.45;
        t._x = t.trackBaseX + Math.sin(elapsed * spd + t.phase) * t.rangeX;
      }
      t.group.position.set(t._x, t.trackY, t.trackZ);
      t.group.rotation.x = t.flipAngle;
    }

    // Check Toss-Ball passing cleanly through any glowing carnival hoop
    const ball = this.tossBall;
    for (let i = 0; i < this.hoops.length; i++) {
      const h = this.hoops[i];
      if (h.cooldown > 0) h.cooldown = Math.max(0, h.cooldown - dt);
      h.mat.emissiveIntensity = 0.9 + 0.35 * Math.sin(elapsed * 3.5 + i);
      if (!ball || ball.respawnTimer > 0 || h.cooldown > 0) continue;
      const dx = ball.pos.x - h.x;
      const dz = ball.pos.z - h.z;
      const dy = Math.abs(ball.pos.y + ball.radius - h.y);
      if (dx * dx + dz * dz <= h.radius * h.radius && dy < 0.72) {
        h.cooldown = 1.6;
        particles.spawnShockwave(h.x, h.y, h.z, 0xffd166);
        particles.spawnSeverSparks(h.x, h.y + 0.3, h.z, 16);
        audio.playGoalFanfare();
        EventBus.emit('TOAST_SHOW', { text: h.label, durationMs: 2000 });
        ball.respawnTimer = 1.2;
      }
    }
  }
}
