import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { SoundSynth } from '../../../audio/SoundSynth';
import { EventBus } from '../../../core/EventBus';
import type { SolidCollider } from '../../../core/Physics';
import type { CombatTarget } from '../../../core/types';
import type { Hero } from '../../../entities/Hero';
import type { ParticleSystem } from '../../../graphics/ParticleSystem';
import { getSolterraHeight, SOLTERRA_POIS } from './planet.terrain';

type CritterKind = 'hop' | 'stride' | 'glint';

interface RoboCritter extends CombatTarget {
  kind: CritterKind;
  name: string;
  points: number;
  maxHp: number;
  hp: number;
  hoverHeight: number;
  group: THREE.Group;
  coreMat: THREE.MeshStandardMaterial;
  homeX: number;
  homeZ: number;
  vx: number;
  vz: number;
  yaw: number;
  wanderTimer: number;
  respawnTimer: number;
  trophyTimer: number;
  flashTimer: number;
  phase: number;
  _x: number;
  _y: number;
  _z: number;
  _calmed: boolean;
}

const BEST_SCORE_KEY = 'oddbit:hunting:bestScore';

function makeGateSignTexture(text: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#2d4a3a';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#9be068';
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, 496, 112);
    ctx.fillStyle = '#f8f3e3';
    ctx.font = 'bold 38px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 66);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildCritterMesh(kind: CritterKind): { group: THREE.Group; coreMat: THREE.MeshStandardMaterial } {
  const g = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({
    color: kind === 'hop' ? 0xf2f4f8 : kind === 'stride' ? 0xcfd9e3 : 0xf4c95d,
    roughness: 0.34,
    metalness: 0.55,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: kind === 'hop' ? 0xff7b89 : kind === 'stride' ? 0x3a6b82 : 0x263242,
    roughness: 0.45,
    metalness: 0.3,
  });
  const coreHex = kind === 'hop' ? 0x2ee6d6 : kind === 'stride' ? 0x7ef29a : 0xffd166;
  const coreMat = new THREE.MeshStandardMaterial({
    color: coreHex,
    emissive: coreHex,
    emissiveIntensity: 1.25,
    roughness: 0.2,
  });

  if (kind === 'hop') {
    // Hop-Bot (expressive cute Robo-Rabbit)
    const body = new THREE.Mesh(new RoundedBoxGeometry(0.62, 0.52, 0.78, 1, 0.14), metalMat);
    body.position.y = 0.42;
    body.castShadow = true;
    const earGeo = new THREE.BoxGeometry(0.12, 0.46, 0.12);
    const earL = new THREE.Mesh(earGeo, accentMat);
    earL.position.set(-0.16, 0.88, 0.2);
    earL.rotation.x = -0.2;
    const earR = earL.clone();
    earR.position.x = 0.16;
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), coreMat);
    core.position.set(0, 0.46, -0.42);
    const eyeGeo = new THREE.SphereGeometry(0.06, 6, 6);
    const eyeL = new THREE.Mesh(eyeGeo, coreMat);
    eyeL.position.set(-0.14, 0.52, 0.4);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.14;
    g.add(body, earL, earR, core, eyeL, eyeR);
  } else if (kind === 'stride') {
    // Stride-Bot (sleek metallic Robo-Stag)
    const body = new THREE.Mesh(new RoundedBoxGeometry(0.74, 0.62, 1.38, 1, 0.14), metalMat);
    body.position.y = 1.05;
    body.castShadow = true;
    const neck = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.72, 0.3), metalMat);
    neck.position.set(0, 1.56, 0.54);
    neck.rotation.x = 0.28;
    const head = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.28, 0.52, 1, 0.08), accentMat);
    head.position.set(0, 1.92, 0.78);
    const antlerGeo = new THREE.CylinderGeometry(0.035, 0.045, 0.65, 6);
    const antL = new THREE.Mesh(antlerGeo, coreMat);
    antL.position.set(-0.18, 2.28, 0.68);
    antL.rotation.z = 0.42;
    const antR = antL.clone();
    antR.position.x = 0.18;
    antR.rotation.z = -0.42;
    const legGeo = new THREE.CylinderGeometry(0.075, 0.065, 0.9, 6);
    for (const [lx, lz] of [[-0.24, -0.45], [0.24, -0.45], [-0.24, 0.45], [0.24, 0.45]]) {
      const leg = new THREE.Mesh(legGeo, accentMat);
      leg.position.set(lx, 0.45, lz);
      leg.castShadow = true;
      g.add(leg);
    }
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), coreMat);
    core.position.set(0, 1.05, 0);
    g.add(body, neck, head, antL, antR, core);
  } else {
    // Glint-Drone (golden hovering beetle bot)
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.46, 12, 10), metalMat);
    shell.scale.set(1.0, 0.72, 1.25);
    shell.castShadow = true;
    const wingGeo = new THREE.BoxGeometry(0.75, 0.05, 0.3);
    const wingL = new THREE.Mesh(wingGeo, accentMat);
    wingL.position.set(-0.56, 0.12, 0);
    const wingR = wingL.clone();
    wingR.position.x = 0.56;
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), coreMat);
    core.position.set(0, -0.22, 0);
    g.add(shell, wingL, wingR, core);
  }

  return { group: g, coreMat };
}

/**
 * Playful non-cruel Robot Hunting Preserve in Solterra's northeast/east valley.
 * Tagging bots triggers happy blue holographic trophy mode + confetti sparks, then respawns after 20s.
 */
export class RobotHuntingSystem {
  public readonly targets: CombatTarget[] = [];
  public readonly rangerBoardPos: { x: number; y: number; z: number };

  private readonly critters: RoboCritter[] = [];
  private totalTagged = 0;
  private score = 0;
  private bestScore = 0;
  private challengeActive = false;
  private challengeTimer = 0;
  private pendingCatch: { x: number; y: number; z: number; color: number } | null = null;

  constructor(parent: THREE.Group, colliders: SolidCollider[]) {
    try {
      this.bestScore = Number(localStorage.getItem(BEST_SCORE_KEY) ?? 0) || 0;
    } catch {
      this.bestScore = 0;
    }

    const gx = 68;
    const gz = -28;
    const gy = getSolterraHeight(gx, gz);
    this.rangerBoardPos = { x: gx - 3.6, y: gy, z: gz + 1.5 };

    // Wooden/tech entrance arch sign
    const postMat = new THREE.MeshStandardMaterial({ color: 0x5c4632, roughness: 0.85 });
    for (const dx of [-3.4, 3.4]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 4.4, 8), postMat);
      post.position.set(gx + dx, gy + 2.2, gz);
      post.castShadow = true;
      parent.add(post);
      colliders.push({ kind: 'cylinder', x: gx + dx, z: gz, radius: 0.3, minY: gy - 2, maxY: gy + 4.8 });
    }
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(7.6, 1.4, 0.22),
      new THREE.MeshStandardMaterial({ map: makeGateSignTexture('ROBO HUNTING PRESERVE'), roughness: 0.5 })
    );
    board.position.set(gx, gy + 4.1, gz);
    parent.add(board);

    // Ranger Board kiosk (`E` for stats / 60s challenge)
    const kiosk = new THREE.Mesh(
      new RoundedBoxGeometry(1.3, 1.65, 0.45, 1, 0.06),
      new THREE.MeshStandardMaterial({ color: 0x2f4d3b, roughness: 0.65 })
    );
    kiosk.position.set(this.rangerBoardPos.x, gy + 0.82, this.rangerBoardPos.z);
    kiosk.castShadow = true;
    parent.add(kiosk);
    colliders.push({ kind: 'box', x: this.rangerBoardPos.x, z: this.rangerBoardPos.z, halfW: 0.72, halfD: 0.32, minY: gy - 2, maxY: gy + 2 });

    // Spawn 12 Robo-Critters across the northeast/east valley hills
    const specs: Array<{ kind: CritterKind; x: number; z: number }> = [
      // 5 Hop-Bots (1 HP, 10 pts)
      { kind: 'hop', x: 76, z: -40 },
      { kind: 'hop', x: 88, z: -56 },
      { kind: 'hop', x: 64, z: -64 },
      { kind: 'hop', x: 102, z: -42 },
      { kind: 'hop', x: 82, z: -76 },
      // 4 Stride-Bots (2 HP, 25 pts)
      { kind: 'stride', x: 96, z: -66 },
      { kind: 'stride', x: 112, z: -54 },
      { kind: 'stride', x: 76, z: -86 },
      { kind: 'stride', x: 106, z: -82 },
      // 3 Glint-Drones (2 HP, 40 pts, hovering 3–5m above hills!)
      { kind: 'glint', x: 86, z: -52 },
      { kind: 'glint', x: 108, z: -68 },
      { kind: 'glint', x: 72, z: -74 },
    ];

    specs.forEach((sp, idx) => {
      const { group, coreMat } = buildCritterMesh(sp.kind);
      const hoverH = sp.kind === 'glint' ? 3.8 + (idx % 3) * 0.65 : 0;
      const baseY = getSolterraHeight(sp.x, sp.z) + hoverH;
      group.position.set(sp.x, baseY, sp.z);
      parent.add(group);

      const meta =
        sp.kind === 'hop'
          ? { name: 'Hop-Bot', hp: 1, pts: 10, col: 0x2ee6d6 }
          : sp.kind === 'stride'
            ? { name: 'Stride-Bot', hp: 2, pts: 25, col: 0x7ef29a }
            : { name: 'Glint-Drone', hp: 2, pts: 40, col: 0xffd166 };

      const bot: RoboCritter = {
        id: `hunt-${sp.kind}-${idx}`,
        kind: sp.kind,
        name: meta.name,
        points: meta.pts,
        maxHp: meta.hp,
        hp: meta.hp,
        hoverHeight: hoverH,
        group,
        coreMat,
        homeX: sp.x,
        homeZ: sp.z,
        vx: 0,
        vz: 0,
        yaw: (idx * 1.7) % (Math.PI * 2),
        wanderTimer: 0.5 + (idx % 4) * 0.6,
        respawnTimer: 0,
        trophyTimer: 0,
        flashTimer: 0,
        phase: idx * 1.1,
        _x: sp.x,
        _y: baseY,
        _z: sp.z,
        _calmed: false,
        get x() { return bot._x; },
        get y() { return bot._y; },
        get z() { return bot._z; },
        get calmed() { return bot._calmed; },
        applyHitReaction: (dirX, dirZ, strength) => {
          bot.vx += dirX * Math.max(6, strength * 1.5);
          bot.vz += dirZ * Math.max(6, strength * 1.5);
          bot.flashTimer = 0.2;
        },
        hitBySever: () => {
          if (bot._calmed) return false;
          bot.hp -= 1;
          bot.flashTimer = 0.2;
          if (bot.hp <= 0) {
            bot._calmed = true;
            bot.trophyTimer = 3.0;
            bot.respawnTimer = 20.0;
            bot.coreMat.color.setHex(0x45d9ff);
            bot.coreMat.emissive.setHex(0x45d9ff);
            bot.coreMat.emissiveIntensity = 1.8;
            this.totalTagged += 1;
            this.score += bot.points;
            this.pendingCatch = { x: bot._x, y: bot._y + 0.8, z: bot._z, color: meta.col };
            const activeCount = this.critters.filter((c) => c._calmed).length;
            EventBus.emit('TOAST_SHOW', {
              text: `Tagged ${bot.name}! (+${bot.points} • ${activeCount}/${this.critters.length})`,
              durationMs: 2200,
            });
            return true;
          }
          return false;
        },
      };
      this.critters.push(bot);
      this.targets.push(bot);
    });
  }

  public interactRangerBoard(audio: SoundSynth): void {
    this.challengeActive = true;
    this.challengeTimer = 60.0;
    this.score = 0;
    audio.playGoalFanfare();
    EventBus.emit('TOAST_SHOW', {
      text: `60s Hunting Challenge! Tagged: ${this.totalTagged} • Best: ${this.bestScore}`,
      durationMs: 2600,
    });
  }

  public update(dt: number, elapsed: number, hero: Hero, particles: ParticleSystem, audio: SoundSynth): void {
    if (this.pendingCatch) {
      particles.spawnShockwave(this.pendingCatch.x, this.pendingCatch.y, this.pendingCatch.z, this.pendingCatch.color);
      particles.spawnSeverSparks(this.pendingCatch.x, this.pendingCatch.y, this.pendingCatch.z, 16);
      audio.playAnimalFreed();
      this.pendingCatch = null;
    }

    if (this.challengeActive) {
      this.challengeTimer -= dt;
      if (this.challengeTimer <= 0) {
        this.challengeActive = false;
        const isBest = this.score > this.bestScore;
        if (isBest) {
          this.bestScore = this.score;
          try {
            localStorage.setItem(BEST_SCORE_KEY, String(this.bestScore));
          } catch {
            // ignore
          }
          audio.playGoalFanfare();
        } else {
          audio.playBotCalmed();
        }
        EventBus.emit('TOAST_SHOW', {
          text: isBest ? `NEW HUNT RECORD: ${this.score} pts! ★` : `Hunt Complete! ${this.score} pts (Best: ${this.bestScore})`,
          durationMs: 3200,
        });
      }
    }

    const pCenterX = SOLTERRA_POIS.huntingGrounds.x;
    const pCenterZ = SOLTERRA_POIS.huntingGrounds.z;

    for (let i = 0; i < this.critters.length; i++) {
      const c = this.critters[i];
      if (c._calmed) {
        if (c.trophyTimer > 0) {
          c.trophyTimer -= dt;
          c.group.visible = true;
          c.group.rotation.y += dt * 3.5;
          c.group.position.y = c._y + 0.35 + Math.sin(elapsed * 5 + c.phase) * 0.14;
        } else {
          c.group.visible = false;
        }
        c.respawnTimer -= dt;
        if (c.respawnTimer <= 0) {
          c._calmed = false;
          c.hp = c.maxHp;
          c.group.visible = true;
          c._x = c.homeX + Math.sin(elapsed + i) * 6;
          c._z = c.homeZ + Math.cos(elapsed + i) * 6;
          const col = c.kind === 'hop' ? 0x2ee6d6 : c.kind === 'stride' ? 0x7ef29a : 0xffd166;
          c.coreMat.color.setHex(col);
          c.coreMat.emissive.setHex(col);
          c.coreMat.emissiveIntensity = 1.25;
        }
        continue;
      }

      if (c.flashTimer > 0) {
        c.flashTimer -= dt;
        c.coreMat.emissiveIntensity = 3.0;
      } else {
        c.coreMat.emissiveIntensity = 1.25;
      }

      // Gentle flee from player + playful preserve wander
      const dxH = c._x - hero.pos.x;
      const dzH = c._z - hero.pos.z;
      const distSqH = dxH * dxH + dzH * dzH;
      const spookR = c.kind === 'hop' ? 11 : c.kind === 'stride' ? 14 : 10;

      if (distSqH < spookR * spookR && distSqH > 0.01) {
        const d = Math.sqrt(distSqH);
        const speed = c.kind === 'hop' ? 6.8 : c.kind === 'stride' ? 8.2 : 5.4;
        c.vx += ((dxH / d) * speed - c.vx) * Math.min(1, 5 * dt);
        c.vz += ((dzH / d) * speed - c.vz) * Math.min(1, 5 * dt);
      } else {
        c.wanderTimer -= dt;
        if (c.wanderTimer <= 0) {
          c.wanderTimer = 1.8 + ((i * 7 + elapsed) % 2.4);
          const toHomeX = c.homeX - c._x;
          const toHomeZ = c.homeZ - c._z;
          const angle = Math.hypot(toHomeX, toHomeZ) > 18
            ? Math.atan2(toHomeX, toHomeZ)
            : c.yaw + Math.sin(elapsed * 1.9 + c.phase) * 1.5;
          const wSpd = c.kind === 'stride' ? 2.8 : 2.2;
          c.vx = Math.sin(angle) * wSpd;
          c.vz = Math.cos(angle) * wSpd;
        }
      }

      c._x += c.vx * dt;
      c._z += c.vz * dt;
      // Soft tether to preserve hills
      const px = c._x - pCenterX;
      const pz = c._z - pCenterZ;
      if (px * px + pz * pz > 42 * 42) {
        c.vx -= px * 0.12 * dt;
        c.vz -= pz * 0.12 * dt;
      }

      const damp = Math.max(0, 1 - 1.4 * dt);
      c.vx *= damp;
      c.vz *= damp;
      if (Math.hypot(c.vx, c.vz) > 0.15) {
        c.yaw = Math.atan2(c.vx, c.vz);
      }

      const groundY = getSolterraHeight(c._x, c._z);
      const bob =
        c.kind === 'hop'
          ? Math.abs(Math.sin(elapsed * 6.5 + c.phase)) * 0.42
          : c.kind === 'glint'
            ? Math.sin(elapsed * 2.8 + c.phase) * 0.65
            : 0;
      c._y = groundY + c.hoverHeight + bob;
      c.group.position.set(c._x, c._y, c._z);
      c.group.rotation.y = c.yaw;
    }
  }
}
