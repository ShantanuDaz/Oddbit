import type { SoundSynth } from '../audio/SoundSynth';
import type { InputController } from '../controls/InputController';
import type { Hero } from '../entities/Hero';
import type { LevelHooks, LoadedLevel } from '../game/world/LoreTablet';
import { useGameStore } from '../state/useGameStore';
import { EventBus } from './EventBus';
import { PALETTE } from './Palette';
import { distSqXZ } from './Physics';
import type { LevelDefinition } from './types';

export interface InteractablesContext {
  hero: Hero;
  level: LoadedLevel;
  def: LevelDefinition | null;
  hooks?: LevelHooks;
  audio: SoundSynth;
  inputManager: InputController;
  elapsed: number;
  interactPressed: boolean;
  inputLocked: boolean;
  hasActiveTablet: boolean;
  onLevelComplete: () => void;
}

/**
 * Handles proximity checks and updates for collectibles (badges), lore tablets,
 * NPC dialogue triggers, and exit portals.
 */
export class InteractablesSystem {
  public updateInteractables(ctx: InteractablesContext, dt: number): void {
    const {
      hero,
      level,
      audio,
      inputManager,
      elapsed,
      interactPressed,
      inputLocked,
      hasActiveTablet,
    } = ctx;
    const store = useGameStore.getState();

    for (const item of level.collectibles) {
      if (item.collected) continue;
      item.mesh.rotation.y += 2.2 * dt;
      item.mesh.position.y = item.baseY + Math.sin(elapsed * 3 + item.x) * 0.14;
      if (
        Math.abs(hero.pos.y + 0.6 - item.baseY) < 1.4 &&
        distSqXZ(hero.pos.x, hero.pos.z, item.x, item.z) < 0.9
      ) {
        item.collected = true;
        item.mesh.visible = false;
        audio.unlock();
        audio.playShardPickup();
        EventBus.emit('SHARD_COLLECTED', {
          id: item.id,
          collected: store.shardsCollected + 1,
          total: store.shardsTotal,
        });
      }
    }

    let nearbyLabel: string | null = null;
    for (const tab of level.tablets) {
      const near =
        Math.abs(hero.pos.y - tab.y) < 1.5 &&
        distSqXZ(hero.pos.x, hero.pos.z, tab.x, tab.z) < 3.0 * 3.0;
      tab.promptBadge.visible = near && !hasActiveTablet;
      if (near) {
        tab.promptBadge.rotation.y += 2.6 * dt;
        tab.promptBadge.position.y = 2.05 + Math.sin(elapsed * 4) * 0.08;
        nearbyLabel = 'Read Archive (E)';
        if (interactPressed && !hasActiveTablet) {
          audio.unlock();
          audio.playShardPickup();
          EventBus.emit('TABLET_OPEN', { id: tab.id, title: tab.title, lines: tab.lines });
          inputManager.exitPointerLock();
        }
        break;
      }
    }

    for (let i = 0; i < level.npcs.length; i++) {
      const npc = level.npcs[i];
      const near = npc.update(dt, elapsed, hero.pos.x, hero.pos.z);
      if (near && !inputLocked && !hasActiveTablet) {
        nearbyLabel = `Talk to ${npc.def.name} (E)`;
        if (interactPressed) {
          audio.unlock();
          audio.playShardPickup();
          inputManager.exitPointerLock();
          EventBus.emit('NPC_DIALOGUE_OPEN', {
            id: npc.def.id,
            name: npc.def.name,
            role: npc.def.role,
            lines: npc.def.lines,
            actions: npc.def.actions,
          });
        }
      }
    }

    if (level.restPoint && !inputLocked && !hasActiveTablet) {
      const rp = level.restPoint;
      const nearHome =
        Math.abs(hero.pos.y - rp.y) < 2.0 &&
        distSqXZ(hero.pos.x, hero.pos.z, rp.x, rp.z) < 2.8 * 2.8;
      if (nearHome) {
        nearbyLabel = rp.label;
        if (interactPressed) {
          hero.hp = hero.maxHp;
          EventBus.emit('HERO_DAMAGED', { hp: hero.hp, maxHp: hero.maxHp });
          audio.unlock();
          audio.playAnimalFreed();
          EventBus.emit('TOAST_SHOW', { text: rp.toast, durationMs: 2600 });
        }
      }
    }

    if (level.interactPoints && !inputLocked && !hasActiveTablet) {
      for (let i = 0; i < level.interactPoints.length; i++) {
        const pt = level.interactPoints[i];
        const r = pt.radius ?? 2.8;
        if (
          Math.abs(hero.pos.y - pt.y) < 2.2 &&
          distSqXZ(hero.pos.x, hero.pos.z, pt.x, pt.z) < r * r
        ) {
          nearbyLabel = pt.label;
          if (interactPressed) {
            audio.unlock();
            pt.onInteract(audio);
          }
          break;
        }
      }
    }

    if (store.nearbyInteractLabel !== nearbyLabel) {
      EventBus.emit('INTERACT_PROMPT', { label: nearbyLabel });
    }
  }

  public updateExitPortal(
    ctx: Pick<InteractablesContext, 'hero' | 'level' | 'def' | 'hooks' | 'audio' | 'inputManager' | 'onLevelComplete'>,
    shardsCollected: number,
    shardsTotal: number,
    dt: number
  ): void {
    const { hero, level, def, hooks, audio, inputManager, onLevelComplete } = ctx;
    const portal = level.exitPortal;
    const plates = level.symmetryPlates;
    const anyPlateActive =
      plates.length > 0 &&
      plates.some((p) => {
        if (distSqXZ(hero.pos.x, hero.pos.z, p.x, p.z) < 1.25 * 1.25) {
          p.active = true;
        }
        return p.active;
      });
    const shouldUnlock =
      (shardsTotal > 0 && shardsCollected >= shardsTotal) ||
      (shardsTotal === 0 && anyPlateActive);

    if (!portal.unlocked && shouldUnlock) {
      portal.unlocked = true;
      portal.ringMat.color.setHex(PALETTE.HERO1_CORE);
      portal.ringMat.emissiveIntensity = 1.8;
      portal.coreMesh.visible = true;
      audio.playBotCalmed();
      if (def) {
        EventBus.emit('KEY_UNLOCKED', { levelId: def.id });
      }
    }
    if (portal.unlocked) {
      portal.coreMesh.rotation.y += 2.0 * dt;
      if (
        Math.abs(hero.pos.y - portal.y) < 1.4 &&
        distSqXZ(hero.pos.x, hero.pos.z, portal.x, portal.z) < 1.35 * 1.35
      ) {
        if (def) {
          const completedId = def.id;
          onLevelComplete();
          hooks?.onComplete?.(level);
          EventBus.emit('LEVEL_COMPLETE', {
            levelId: completedId,
            levelName: def.name,
          });
          inputManager.setPointerLockEnabled(false);
        }
      }
    }
  }
}
