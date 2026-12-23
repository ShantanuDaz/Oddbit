import { useEffect, useRef, useState } from 'react';
import { Compass, Eye, Home, Pause, RotateCcw, Sparkles, Volume2, VolumeX } from 'lucide-react';
import { EventBus } from '../core/EventBus';
import type { LevelDefinition, NpcActionDef } from '../core/types';
import type { InputDeviceKind } from '../controls/InputController';
import type { PlayerStance } from '../controls/ControllerConfig';
import { PLANET_REGISTRY } from '../game/planets/planet-registry';
import { useGameStore } from '../state/useGameStore';
import { NpcDialogue } from './NpcDialogue';
import { PlanetMap } from './PlanetMap';
import { CrosshairOverlay } from './hud/CrosshairOverlay';
import { LevelCompleteModal, LoreTabletModal } from './hud/LoreTabletModal';
import { PauseOverlay } from './hud/PauseOverlay';

interface ActiveNpcDialogue {
  id: string;
  name: string;
  role: string;
  lines: string[];
  actions?: NpcActionDef[];
}

interface HUDControllerProps {
  getCurrentLevelDef?: () => LevelDefinition | null;
  onRestart: () => void;
  onContinueNext?: () => void;
  onReturnToLobby: () => void;
  onProfileChanged: () => void;
}

const MAP_CELL_SIZE = 7.0;

function computeExploredPercent(level: LevelDefinition | null, explored: Set<string>): number {
  if (!level) return 0;
  let totalCells = 0;
  let seenCells = 0;
  const playRadius = PLANET_REGISTRY[level.id]?.terrain?.playRadius;
  if (playRadius && playRadius > 0) {
    const r = Math.ceil(playRadius / MAP_CELL_SIZE);
    for (let cx = -r; cx <= r; cx++) {
      for (let cz = -r; cz <= r; cz++) {
        if (cx * cx + cz * cz <= r * r) {
          totalCells += 1;
          if (explored.has(`${cx},${cz}`)) seenCells += 1;
        }
      }
    }
    return totalCells === 0 ? 0 : Math.min(100, Math.round((seenCells / totalCells) * 100));
  }
  for (const p of level.platforms ?? []) {
    const x0 = Math.floor((p.x - p.width * 0.5) / MAP_CELL_SIZE);
    const x1 = Math.ceil((p.x + p.width * 0.5) / MAP_CELL_SIZE);
    const z0 = Math.floor((p.z - p.depth * 0.5) / MAP_CELL_SIZE);
    const z1 = Math.ceil((p.z + p.depth * 0.5) / MAP_CELL_SIZE);
    for (let cx = x0; cx <= x1; cx++) {
      for (let cz = z0; cz <= z1; cz++) {
        totalCells += 1;
        if (explored.has(`${cx},${cz}`)) seenCells += 1;
      }
    }
  }
  return totalCells === 0 ? 0 : Math.min(100, Math.round((seenCells / totalCells) * 100));
}

/**
 * Decoupled HUD controller: listens to EventBus events from gameplay systems
 * and coordinates top bar, interact prompt, map toggle, NPC dialogue, and extracted overlays.
 */
export function HUDController({
  getCurrentLevelDef,
  onRestart,
  onReturnToLobby,
  onProfileChanged,
}: HUDControllerProps) {
  const levelName = useGameStore((s) => s.levelName);
  const levelSubtitle = useGameStore((s) => s.levelSubtitle);
  const hp = useGameStore((s) => s.hp);
  const maxHp = useGameStore((s) => s.maxHp);
  const shardsCollected = useGameStore((s) => s.shardsCollected);
  const shardsTotal = useGameStore((s) => s.shardsTotal);
  const activeTablet = useGameStore((s) => s.activeTablet);
  const nearbyInteractLabel = useGameStore((s) => s.nearbyInteractLabel);
  const levelCompleted = useGameStore((s) => s.levelCompleted);
  const isTouchDevice = useGameStore((s) => s.isTouchDevice);
  const profile = useGameStore((s) => s.profile);
  const updateProfile = useGameStore((s) => s.updateProfile);
  const fps = useGameStore((s) => s.fps);
  const setActiveTablet = useGameStore((s) => s.setActiveTablet);

  const [paused, setPaused] = useState(false);
  const [pauseSettingsOpen, setPauseSettingsOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [activeNpc, setActiveNpc] = useState<ActiveNpcDialogue | null>(null);
  const [playerPos, setPlayerPos] = useState({ x: 0, z: 0, yaw: 0 });
  const exploredByPlanetRef = useRef<Map<string, Set<string>>>(new Map());
  const [exploredSnapshot, setExploredSnapshot] = useState<string[]>([]);
  const [cameraMode, setCameraMode] = useState<'third_person' | 'first_person'>('third_person');
  const [stance, setStance] = useState<PlayerStance>('EXPLORE_MELEE');
  const [weapon, setWeapon] = useState<'gun' | 'sword'>('sword');
  const [pointerLocked, setPointerLocked] = useState(false);
  const [inputDevice, setInputDevice] = useState<InputDeviceKind>('keyboard_mouse');
  const [captionText, setCaptionText] = useState<string | null>(null);
  const [tutorialPrompt, setTutorialPrompt] = useState<string | null>(null);
  const captionTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const store = useGameStore.getState();
    const unsubs = [
      EventBus.on('LEVEL_STATS', (stats) => {
        store.setLevelStats(stats);
        setCaptionText(null);
        setTutorialPrompt(null);
        setPaused(false);
        setPauseSettingsOpen(false);
        let saved = exploredByPlanetRef.current.get(stats.levelId);
        if (!saved) {
          try {
            const raw = localStorage.getItem(`game:map:${stats.levelId}`);
            saved = raw ? new Set<string>(JSON.parse(raw) as string[]) : new Set<string>();
          } catch {
            saved = new Set<string>();
          }
          exploredByPlanetRef.current.set(stats.levelId, saved);
        }
        setExploredSnapshot(Array.from(saved));
      }),
      EventBus.on('FPS_UPDATE', ({ fps: nextFps }) => store.setFps(nextFps)),
      EventBus.on('HERO_DAMAGED', ({ hp: nextHp }) => store.setHp(nextHp)),
      EventBus.on('SHARD_COLLECTED', () => store.incrementShards()),
      EventBus.on('TABLET_OPEN', ({ title, lines }) => store.setActiveTablet({ title, lines })),
      EventBus.on('TABLET_CLOSE', () => store.setActiveTablet(null)),
      EventBus.on('NPC_DIALOGUE_OPEN', (payload) => {
        setActiveNpc(payload);
        setMapOpen(false);
        EventBus.emit('PLAYER_INPUT_LOCKED', { locked: true });
      }),
      EventBus.on('NPC_DIALOGUE_CLOSE', () => {
        setActiveNpc(null);
        EventBus.emit('PLAYER_INPUT_LOCKED', { locked: false });
      }),
      EventBus.on('MAP_TOGGLE', () => {
        setMapOpen((prev) => {
          const next = !prev;
          if (next) document.exitPointerLock?.();
          EventBus.emit('PLAYER_INPUT_LOCKED', { locked: next });
          return next;
        });
      }),
      EventBus.on('PLAYER_POS_UPDATE', ({ x, z, yaw }) => {
        const currentLevelId = useGameStore.getState().levelId;
        let set = exploredByPlanetRef.current.get(currentLevelId);
        if (!set) {
          set = new Set<string>();
          exploredByPlanetRef.current.set(currentLevelId, set);
        }
        const cx = Math.round(x / MAP_CELL_SIZE);
        const cz = Math.round(z / MAP_CELL_SIZE);
        let added = false;
        for (let dx = -1; dx <= 1; dx++) {
          for (let dz = -1; dz <= 1; dz++) {
            const key = `${cx + dx},${cz + dz}`;
            if (!set.has(key)) { set.add(key); added = true; }
          }
        }
        if (added) {
          const list = Array.from(set);
          setExploredSnapshot(list);
          try { localStorage.setItem(`game:map:${currentLevelId}`, JSON.stringify(list)); } catch { /* ignore */ }
        }
        setPlayerPos({ x, z, yaw });
      }),
      EventBus.on('INTERACT_PROMPT', ({ label }) => store.setNearbyInteractLabel(label)),
      EventBus.on('CAPTION_SHOW', ({ text, durationMs = 5200 }) => {
        setCaptionText(text);
        if (captionTimerRef.current !== null) window.clearTimeout(captionTimerRef.current);
        captionTimerRef.current = window.setTimeout(() => { setCaptionText(null); captionTimerRef.current = null; }, durationMs);
      }),
      EventBus.on('TUTORIAL_PROMPT', ({ label }) => setTutorialPrompt(label)),
      EventBus.on('LEVEL_COMPLETE', ({ levelId, levelName: name }) => { void store.completeCurrentLevel(levelId, name); }),
      EventBus.on('INPUT_DEVICE_CHANGED', ({ device }) => setInputDevice(device)),
      EventBus.on('GAME_PAUSED', ({ paused: nextPaused }) => { setPaused(nextPaused); if (!nextPaused) setPauseSettingsOpen(false); }),
      EventBus.on('CAMERA_MODE_CHANGED', ({ mode }) => setCameraMode(mode)),
      EventBus.on('STANCE_CHANGED', ({ stance: nextStance }) => setStance(nextStance)),
      EventBus.on('WEAPON_CHANGED', ({ weapon: next }) => setWeapon(next)),
    ];
    const onPointerLockChange = () => setPointerLocked(Boolean(document.pointerLockElement));
    document.addEventListener('pointerlockchange', onPointerLockChange);
    return () => {
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      if (captionTimerRef.current !== null) window.clearTimeout(captionTimerRef.current);
      for (const unsub of unsubs) unsub();
    };
  }, []);

  useEffect(() => {
    if (activeTablet || levelCompleted) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape' && !e.repeat) {
        setPaused((prev) => {
          const next = !prev;
          if (!next) setPauseSettingsOpen(false);
          EventBus.emit('GAME_PAUSED', { paused: next });
          return next;
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTablet, levelCompleted]);

  const togglePause = (next: boolean) => {
    setPaused(next);
    if (!next) setPauseSettingsOpen(false);
    EventBus.emit('GAME_PAUSED', { paused: next });
  };

  return (
    <>
      <div className="hud-top">
        <div className="hud-panel">
          <div className="hud-title">{levelName}</div>
          <div className="hud-subtitle">{levelSubtitle}</div>
          <div className="hud-hearts" aria-label="Resonance Health">
            {Array.from({ length: maxHp }).map((_, i) => (
              <span key={i} className={`hud-pip ${i < hp ? 'active' : ''}`} />
            ))}
          </div>
        </div>
        <div className="hud-panel hud-stats">
          <span className="stat-chip"><Sparkles size={14} color="#ffe066" />Badges {shardsCollected}/{shardsTotal}</span>
          <div className="hud-sound-bar" title="Adjust Volume">
            <button
              type="button"
              className="hud-sound-btn"
              onClick={() => void updateProfile({ audioMuted: !profile.audioMuted }).then(() => onProfileChanged())}
              aria-label={profile.audioMuted ? 'Unmute Audio' : 'Mute Audio'}
            >
              {profile.audioMuted || (profile.audioVolume ?? 0.7) === 0 ? <VolumeX size={14} /> : <Volume2 size={14} />}
            </button>
            <input
              type="range"
              min={0}
              max={100}
              value={profile.audioMuted ? 0 : Math.round((profile.audioVolume ?? 0.7) * 100)}
              className="volume-slider hud-volume-slider"
              aria-label="Volume"
              onChange={(e) => {
                const nextVol = Number(e.target.value) / 100;
                void updateProfile({ audioVolume: nextVol, audioMuted: nextVol === 0 }).then(() => onProfileChanged());
              }}
            />
          </div>
          <button type="button" className="hud-btn" onClick={(e) => { e.currentTarget.blur(); EventBus.emit('WEAPON_SET', { weapon: weapon === 'gun' ? 'sword' : 'gun' }); }} title="Switch Weapon (1 Gun / 2 Sword)">
            {weapon === 'gun' ? 'Gun (1)' : 'Sword (2)'}
          </button>
          <button type="button" className="hud-btn" onClick={(e) => { e.currentTarget.blur(); EventBus.emit('MAP_TOGGLE'); }} title="Planet Map (M)"><Compass size={14} />Map</button>
          <button type="button" className="hud-btn" onClick={(e) => { e.currentTarget.blur(); EventBus.emit('CAMERA_MODE_TOGGLE'); }} title="Switch Camera (V)"><Eye size={14} />{cameraMode === 'first_person' ? '1st' : '3rd'}</button>
          <button type="button" className="hud-btn" onClick={(e) => { e.currentTarget.blur(); onRestart(); }} title="Restart Level"><RotateCcw size={14} />Reset</button>
          <button type="button" className="hud-btn" onClick={(e) => { e.currentTarget.blur(); togglePause(!paused); }} title="Pause (Esc)"><Pause size={14} /></button>
          <button type="button" className="hud-btn" onClick={(e) => { e.currentTarget.blur(); onReturnToLobby(); }} title="Return to Lobby"><Home size={14} />Lobby</button>
        </div>
      </div>

      {!paused && !activeTablet && !activeNpc && !mapOpen && !levelCompleted && (
        <CrosshairOverlay stance={stance} inputDevice={inputDevice} pointerLocked={pointerLocked} />
      )}

      {nearbyInteractLabel && !activeTablet && !isTouchDevice && (
        <div className="interact-prompt">
          {inputDevice === 'gamepad' ? nearbyInteractLabel.replace('[E]', '[Y]') : inputDevice === 'touch' ? nearbyInteractLabel.replace('[E]', 'Tap') : nearbyInteractLabel}
        </div>
      )}
      {tutorialPrompt && !activeTablet && !nearbyInteractLabel && !isTouchDevice && <div className="tutorial-prompt">{tutorialPrompt}</div>}
      {captionText && !activeTablet && <div className="story-caption">{captionText}</div>}
      {activeTablet && <LoreTabletModal tablet={activeTablet} onClose={() => setActiveTablet(null)} />}
      {paused && !levelCompleted && (
        <PauseOverlay
          fps={fps}
          settingsOpen={pauseSettingsOpen}
          onResume={() => togglePause(false)}
          onToggleSettings={() => setPauseSettingsOpen((v) => !v)}
          onCloseSettings={() => setPauseSettingsOpen(false)}
          onProfileChanged={onProfileChanged}
        />
      )}
      {levelCompleted && (
        <LevelCompleteModal
          levelName={levelName}
          shardsCollected={shardsCollected}
          shardsTotal={shardsTotal}
          onReplay={() => { useGameStore.setState({ levelCompleted: false }); onRestart(); }}
          onReturnToLobby={onReturnToLobby}
        />
      )}
      {activeNpc && (
        <NpcDialogue
          name={activeNpc.name}
          role={activeNpc.role}
          lines={activeNpc.lines}
          actions={activeNpc.actions}
          onClose={() => { setActiveNpc(null); EventBus.emit('PLAYER_INPUT_LOCKED', { locked: false }); }}
          onAction={(action) => {
            setActiveNpc(null);
            EventBus.emit('PLAYER_INPUT_LOCKED', { locked: false });
            if (action.targetPlanetId) EventBus.emit('TRAVEL_TO_PLANET', { planetId: action.targetPlanetId });
          }}
        />
      )}
      {mapOpen && getCurrentLevelDef?.() && (() => {
        const currentDef = getCurrentLevelDef();
        if (!currentDef) return null;
        const explored = new Set(exploredSnapshot);
        return (
          <PlanetMap
            level={currentDef}
            playerX={playerPos.x}
            playerZ={playerPos.z}
            playerYaw={playerPos.yaw}
            exploredSet={explored}
            exploredPercent={computeExploredPercent(currentDef, explored)}
            onClose={() => { setMapOpen(false); EventBus.emit('PLAYER_INPUT_LOCKED', { locked: false }); }}
          />
        );
      })()}
    </>
  );
}
