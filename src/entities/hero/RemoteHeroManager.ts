import * as THREE from 'three';
import type { SoundSynth } from '../../audio/SoundSynth';
import type { CombatVFXPool } from '../../combat/CombatVFXPool';
import { combatVisualConfig } from '../../combat/combatVisualConfig';
import type { ParticleSystem } from '../../graphics/ParticleSystem';
import {
  codeToInteriorId,
  type DecodedMove,
  type DecodedShot,
  type DecodedSword,
} from '../../network/BinaryProtocol';
import type { PeerMeta } from '../../network/CoopProtocol';
import type { EmoteKind } from '../../state/useGameStore';
import type { HeroAppearance } from './HeroAppearance';
import { buildJetpackGroup, type JetpackRig } from './HeroJetpack';
import { buildHeroRig, type SculptedHeroRig } from './HeroRig';
import { buildSharedRemoteWeapons, type RemoteWeaponRig } from './HeroWeapons';

interface RemotePeerActor {
  slot: number;
  playerId: string;
  displayName: string;
  isHost: boolean;
  appearance: HeroAppearance;
  root: THREE.Group;
  rig: SculptedHeroRig;
  jetpack: JetpackRig;
  weapons: RemoteWeaponRig;
  nameplate: THREE.Sprite;
  nameplateTex: THREE.CanvasTexture;
  nameplateMat: THREE.SpriteMaterial;
  x: number;
  y: number;
  z: number;
  yaw: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  targetYaw: number;
  speed: number;
  grounded: boolean;
  isJetpacking: boolean;
  weapon: 'gun' | 'sword';
  interiorId: string | null;
  dropInTimer: number;
  dropInStartY: number;
  dropInTargetY: number;
  walkPhase: number;
  idlePhase: number;
  emote: EmoteKind | null;
  emoteTimer: number;
  attackTimer: number;
  attackKind: 'none' | 'sword' | 'gun';
  swordCombo: number;
  focusedTimer: number;
}

const DROP_IN_DURATION = 1.2;
const DROP_IN_HEIGHT = 18;
const DROP_IN_OFFSET = 4;
const MAX_REMOTE_RAY_DIST = 85;

function buildNameplateSprite(
  displayName: string,
  isHost: boolean,
): { sprite: THREE.Sprite; texture: THREE.CanvasTexture; material: THREE.SpriteMaterial } {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 256, 64);
    ctx.font = '700 26px system-ui, -apple-system, sans-serif';
    const label = isHost ? `👑 ${displayName}` : displayName;
    const textW = Math.min(220, ctx.measureText(label).width);
    const pillW = Math.max(92, textW + 34);
    const pillH = 44;
    const x = (256 - pillW) * 0.5;
    const y = 10;
    ctx.fillStyle = 'rgba(255, 250, 240, 0.94)';
    ctx.strokeStyle = isHost ? 'rgba(229, 169, 59, 0.9)' : 'rgba(56, 72, 92, 0.25)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(x, y, pillW, pillH, 22);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#2c3540';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 128, y + pillH * 0.5 + 1, 210);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: true,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(2.1, 0.525, 1);
  sprite.position.set(0, 1.98, 0);
  return { sprite, texture, material };
}

function lerpAngle(current: number, target: number, alpha: number): number {
  let diff = (target - current) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * alpha;
}

/**
 * Renders live customized remote `HeroRig`s with equipped weapons, 3-hit sword slash VFX,
 * raycasted Space Gun bolts/sparks, distance-attenuated SFX, Jetpack drop-ins & emotes.
 */
export class RemoteHeroManager {
  public readonly group = new THREE.Group();
  private readonly actorsById = new Map<string, RemotePeerActor>();
  private readonly actorsBySlot = new Map<number, RemotePeerActor>();
  private readonly raycaster = new THREE.Raycaster();
  private readonly scratchOrigin = new THREE.Vector3();
  private readonly scratchDir = new THREE.Vector3();
  private readonly scratchNormal = new THREE.Vector3(0, 1, 0);

  constructor() {
    this.group.name = 'remote_heroes_group';
    this.raycaster.far = MAX_REMOTE_RAY_DIST;
  }

  public addOrUpdatePeer(peer: PeerMeta, hostX: number, hostY: number, hostZ: number, isDropIn: boolean): void {
    const existing = this.actorsById.get(peer.playerId);
    if (existing) {
      this.actorsBySlot.delete(existing.slot);
      existing.slot = peer.slot;
      this.actorsBySlot.set(peer.slot, existing);
      this.rebuildAppearance(peer.playerId, peer.displayName, peer.heroAppearance);
      return;
    }

    const rig = buildHeroRig(peer.heroAppearance);
    const jetpack = buildJetpackGroup();
    const weapons = buildSharedRemoteWeapons();
    rig.torso.add(jetpack.group);
    rig.rightArmPivot.add(weapons.gun);
    rig.rightArmPivot.add(weapons.sword);
    jetpack.leftFlame.visible = false;
    jetpack.rightFlame.visible = false;

    const { sprite, texture, material } = buildNameplateSprite(peer.displayName, peer.isHost);
    const root = new THREE.Group();
    root.name = `remote_peer_${peer.playerId}`;
    root.add(rig.root, sprite);

    const slotAngle = (this.actorsById.size * 1.45 + 0.65) % (Math.PI * 2);
    const landX = hostX + Math.cos(slotAngle) * DROP_IN_OFFSET;
    const landZ = hostZ + Math.sin(slotAngle) * DROP_IN_OFFSET;
    const startY = isDropIn ? hostY + DROP_IN_HEIGHT : hostY;
    root.position.set(landX, startY, landZ);
    this.group.add(root);

    const actor: RemotePeerActor = {
      slot: peer.slot, playerId: peer.playerId, displayName: peer.displayName, isHost: peer.isHost,
      appearance: peer.heroAppearance, root, rig, jetpack, weapons,
      nameplate: sprite, nameplateTex: texture, nameplateMat: material,
      x: landX, y: startY, z: landZ, yaw: 0,
      targetX: landX, targetY: hostY, targetZ: landZ, targetYaw: 0,
      speed: 0, grounded: !isDropIn, isJetpacking: isDropIn, weapon: 'sword',
      interiorId: peer.interiorId, dropInTimer: isDropIn ? DROP_IN_DURATION : 0,
      dropInStartY: startY, dropInTargetY: hostY, walkPhase: 0,
      idlePhase: Math.random() * Math.PI * 2, emote: null, emoteTimer: 0,
      attackTimer: 0, attackKind: 'none', swordCombo: 0, focusedTimer: 0,
    };
    this.actorsById.set(peer.playerId, actor);
    this.actorsBySlot.set(peer.slot, actor);
  }

  public removePeer(playerId: string): void {
    const actor = this.actorsById.get(playerId);
    if (!actor) return;
    this.group.remove(actor.root);
    actor.jetpack.dispose();
    actor.rig.dispose();
    actor.nameplateTex.dispose();
    actor.nameplateMat.dispose();
    this.actorsById.delete(playerId);
    this.actorsBySlot.delete(actor.slot);
  }

  public rebuildAppearance(playerId: string, displayName: string, appearance: HeroAppearance): void {
    const actor = this.actorsById.get(playerId);
    if (!actor) return;
    actor.root.remove(actor.rig.root);
    actor.jetpack.dispose();
    actor.rig.dispose();
    const rig = buildHeroRig(appearance);
    const jetpack = buildJetpackGroup();
    const weapons = buildSharedRemoteWeapons();
    rig.torso.add(jetpack.group);
    rig.rightArmPivot.add(weapons.gun);
    rig.rightArmPivot.add(weapons.sword);
    jetpack.leftFlame.visible = false;
    jetpack.rightFlame.visible = false;
    actor.root.add(rig.root);
    actor.rig = rig;
    actor.jetpack = jetpack;
    actor.weapons = weapons;
    actor.appearance = appearance;

    if (displayName !== actor.displayName) {
      actor.displayName = displayName;
      actor.root.remove(actor.nameplate);
      actor.nameplateTex.dispose();
      actor.nameplateMat.dispose();
      const np = buildNameplateSprite(displayName, actor.isHost);
      actor.nameplate = np.sprite;
      actor.nameplateTex = np.texture;
      actor.nameplateMat = np.material;
      actor.root.add(np.sprite);
    }
  }

  public applyMove(move: DecodedMove): void {
    const actor = this.actorsBySlot.get(move.slot);
    if (!actor) return;
    actor.targetX = move.x;
    actor.targetY = move.y;
    actor.targetZ = move.z;
    actor.targetYaw = move.yaw;
    actor.speed = move.speed;
    actor.grounded = move.grounded;
    actor.isJetpacking = move.isJetpacking;
    actor.weapon = move.weapon;
    actor.interiorId = codeToInteriorId(move.interiorCode);
    if (move.emote && actor.emote !== move.emote) {
      actor.emote = move.emote;
      actor.emoteTimer = 1.1;
    }
  }

  public applySword(
    sword: DecodedSword,
    vfx: CombatVFXPool,
    audio: SoundSynth,
    listenerPos: { x: number; y: number; z: number },
    localInteriorId: string | null,
  ): void {
    const actor = this.actorsBySlot.get(sword.slot);
    if (!actor || actor.interiorId !== localInteriorId) return;
    actor.targetYaw = sword.yaw;
    actor.yaw = sword.yaw;
    actor.weapon = 'sword';
    actor.attackKind = 'sword';
    actor.swordCombo = sword.comboStep;
    actor.attackTimer = 0.28;
    actor.focusedTimer = 0.45;
    vfx.spawnSlashRibbon(actor.x, actor.y, actor.z, sword.yaw, sword.comboStep);
    const dx = listenerPos.x - actor.x;
    const dy = listenerPos.y - actor.y;
    const dz = listenerPos.z - actor.z;
    if (dx * dx + dy * dy + dz * dz < 900) {
      audio.playDodge();
    }
  }

  public applyShot(
    shot: DecodedShot,
    vfx: CombatVFXPool,
    audio: SoundSynth,
    listenerPos: { x: number; y: number; z: number },
    platformMeshes: THREE.Object3D[],
    localInteriorId: string | null,
  ): void {
    const actor = this.actorsBySlot.get(shot.slot);
    if (!actor || actor.interiorId !== localInteriorId) return;
    actor.weapon = 'gun';
    actor.attackKind = 'gun';
    actor.attackTimer = 0.16;
    actor.focusedTimer = 0.4;

    this.scratchOrigin.set(shot.ox, shot.oy, shot.oz);
    this.scratchDir.set(shot.dx, shot.dy, shot.dz).normalize();
    this.raycaster.set(this.scratchOrigin, this.scratchDir);
    this.raycaster.far = MAX_REMOTE_RAY_DIST;
    const hits = platformMeshes.length > 0 ? this.raycaster.intersectObjects(platformMeshes, true) : [];
    const didHit = hits.length > 0;
    const dist = didHit ? hits[0].distance : MAX_REMOTE_RAY_DIST;
    const ex = this.scratchOrigin.x + this.scratchDir.x * dist;
    const ey = this.scratchOrigin.y + this.scratchDir.y * dist;
    const ez = this.scratchOrigin.z + this.scratchDir.z * dist;
    if (didHit && hits[0].face) {
      this.scratchNormal.copy(hits[0].face.normal);
    } else {
      this.scratchNormal.set(-this.scratchDir.x, -this.scratchDir.y, -this.scratchDir.z);
    }
    const color = combatVisualConfig.laser.haloColor;
    vfx.spawnMuzzleFlash(this.scratchOrigin, this.scratchDir, color);
    vfx.spawnBolt(
      this.scratchOrigin.x, this.scratchOrigin.y, this.scratchOrigin.z,
      ex, ey, ez, this.scratchNormal, didHit, color,
      (impactPos, impactNormal, _dx, _dy, cHex, hitSurface) => {
        if (hitSurface) vfx.spawnImpactRingAndScorch(impactPos, impactNormal, cHex);
      },
    );
    const ldx = listenerPos.x - actor.x;
    const ldy = listenerPos.y - actor.y;
    const ldz = listenerPos.z - actor.z;
    if (ldx * ldx + ldy * ldy + ldz * ldz < 1600) {
      audio.playBlasterShot();
    }
  }

  public update(dt: number, localInteriorId: string | null, particles: ParticleSystem): void {
    const lerpAlpha = 1 - Math.exp(-14 * dt);
    for (const actor of this.actorsById.values()) {
      const sameRoom = actor.interiorId === localInteriorId;
      actor.root.visible = sameRoom;
      if (!sameRoom) continue;

      if (actor.dropInTimer > 0) {
        actor.dropInTimer = Math.max(0, actor.dropInTimer - dt);
        const progress = 1 - actor.dropInTimer / DROP_IN_DURATION;
        const eased = 1 - Math.pow(1 - progress, 3);
        actor.x += (actor.targetX - actor.x) * lerpAlpha;
        actor.z += (actor.targetZ - actor.z) * lerpAlpha;
        actor.y = actor.dropInStartY + (actor.dropInTargetY - actor.dropInStartY) * eased;
        actor.jetpack.leftFlame.visible = true;
        actor.jetpack.rightFlame.visible = true;
        if (actor.dropInTimer === 0) {
          particles.spawnSeverSparks(actor.x, actor.y + 0.25, actor.z, 10);
          particles.spawnDustPuff(actor.x, actor.y, actor.z, 6);
        }
      } else {
        actor.x += (actor.targetX - actor.x) * lerpAlpha;
        actor.y += (actor.targetY - actor.y) * lerpAlpha;
        actor.z += (actor.targetZ - actor.z) * lerpAlpha;
        actor.jetpack.leftFlame.visible = actor.isJetpacking;
        actor.jetpack.rightFlame.visible = actor.isJetpacking;
      }

      actor.yaw = lerpAngle(actor.yaw, actor.targetYaw, lerpAlpha);
      actor.root.position.set(actor.x, actor.y, actor.z);
      actor.root.rotation.y = actor.yaw;

      const indoorsHome = actor.interiorId !== null && actor.interiorId.includes('home');
      actor.weapons.gun.visible = !indoorsHome && actor.weapon === 'gun';
      actor.weapons.sword.visible = !indoorsHome && actor.weapon === 'sword';

      const moving = actor.speed > 0.25 && actor.grounded;
      actor.idlePhase += dt * 2.2;
      if (moving) actor.walkPhase += dt * Math.min(14, 5.5 + actor.speed * 0.9);
      const rig = actor.rig;
      const swing = moving ? Math.sin(actor.walkPhase) * 0.65 : 0;
      rig.leftLegPivot.rotation.x = swing;
      rig.rightLegPivot.rotation.x = -swing;
      rig.leftArmPivot.rotation.x = -swing * 0.8;
      rig.rightArmPivot.rotation.x = actor.weapon === 'gun' ? -1.1 : swing * 0.8;
      rig.rightArmPivot.rotation.z = 0;
      rig.bodyPivot.rotation.y = 0;
      rig.bodyPivot.position.y = 0.38 + (moving ? Math.abs(Math.sin(actor.walkPhase)) * 0.045 : Math.sin(actor.idlePhase) * 0.015);
      rig.bodyPivot.rotation.x = actor.isJetpacking || actor.dropInTimer > 0 ? 0.22 : 0;

      if (actor.attackTimer > 0) {
        actor.attackTimer = Math.max(0, actor.attackTimer - dt);
        const t = actor.attackTimer / (actor.attackKind === 'sword' ? 0.28 : 0.16);
        if (actor.attackKind === 'sword') {
          const dir = actor.swordCombo === 1 ? -1 : 1;
          rig.rightArmPivot.rotation.x = -1.75;
          rig.rightArmPivot.rotation.z = dir * (0.9 - t * 2.1);
          rig.bodyPivot.rotation.y = dir * (0.25 - t * 0.5);
        } else if (actor.attackKind === 'gun') {
          rig.rightArmPivot.rotation.x = -1.35 - t * 0.28;
        }
        if (actor.attackTimer === 0) actor.attackKind = 'none';
      }

      if (actor.emoteTimer > 0 && actor.emote) {
        actor.emoteTimer = Math.max(0, actor.emoteTimer - dt);
        const phase = actor.emoteTimer * 10;
        if (actor.emote === 'wave') {
          rig.rightArmPivot.rotation.x = -2.4;
          rig.rightArmPivot.rotation.z = -0.35 + Math.sin(phase * 1.4) * 0.45;
        } else if (actor.emote === 'cheer') {
          rig.leftArmPivot.rotation.x = -2.6;
          rig.rightArmPivot.rotation.x = -2.6;
          rig.bodyPivot.position.y += Math.abs(Math.sin(phase * 1.1)) * 0.18;
        } else if (actor.emote === 'spin') {
          rig.bodyPivot.rotation.y = (1 - actor.emoteTimer / 1.1) * Math.PI * 4;
        }
        if (actor.emoteTimer === 0) actor.emote = null;
      }

      if (actor.isJetpacking || actor.dropInTimer > 0) {
        const flicker = 0.85 + Math.sin(actor.idlePhase * 12) * 0.25;
        actor.jetpack.leftFlame.scale.set(1, flicker, 1);
        actor.jetpack.rightFlame.scale.set(1, flicker, 1);
      }

      if (actor.focusedTimer > 0) actor.focusedTimer = Math.max(0, actor.focusedTimer - dt);
      rig.updateExpression(dt, actor.focusedTimer > 0 ? 'focused' : undefined);
    }
  }

  public clear(): void {
    for (const id of [...this.actorsById.keys()]) this.removePeer(id);
  }
  public dispose(): void { this.clear(); }
}
