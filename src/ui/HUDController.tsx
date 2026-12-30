import { useEffect, useRef, useState } from 'react';
import {
  Compass,
  Crosshair,
  Moon,
  Pause,
  Star,
  Sun,
  Sunrise,
  Sunset,
  Sword,
} from 'lucide-react';
import { EventBus } from '../core/EventBus';
import type { LevelDefinition, NpcActionDef } from '../core/types';
import type { InputDeviceKind } from '../controls/InputController';
import type { PlayerStance } from '../controls/ControllerConfig';
import { PLANET_REGISTRY } from '../game/planets/planet-registry';
import { useGameStore } from '../state/useGameStore';
import { NpcDialogue } from './NpcDialogue';
import { PlanetMap } from './PlanetMap';
import { CrosshairOverlay } from './hud/CrosshairOverlay';
import { EmotePill } from './hud/EmotePill';
import { HostEndedModal } from './hud/HostEndedModal';
import { LevelCompleteModal, LoreTabletModal } from './hud/LoreTabletModal';
import { PauseOverlay } from './hud/PauseOverlay';
import { buildInviteUrl } from '../network/CoopProtocol';
import { useIsTouchLayout } from './useIsTouchLayout';

interface ActiveNpcDialogue {
  id: string;
  name: string;
  role: string;
  lines: string[];
  actions?: NpcActionDef[];
}

interface HUDControllerProps {
  getCurrentLevelDef?: () => LevelDefinition | null;
  isTouchLayout?: boolean;
  onRestart: () => void;
  onContinueNext?: () => void;
  onReturnToLobby: () => void;
  onProfileChanged: () => void;
}

const MAP_CELL_SIZE = 7.0;

function computeExploredPercent(level: LevelDefinition | null, explored: Set<string>): number {
  if (!level) return 0;
  if (level.fullyExplored) return 100;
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

function renderTimeIcon(label: string) {
  const lower = label.toLowerCase();
  if (lower.includes('night') || lower.includes('moon')) return <Moon size={14} />;
  if (lower.includes('sunset') || lower.includes('dusk')) return <Sunset size={14} />;
  if (lower.includes('sunrise') || lower.includes('dawn')) return <Sunrise size={14} />;
  return <Sun size={14} />;
}

/**
 * Decoupled, stylized game HUD controller:
 * - Top-Left: Explorer cluster (Planet title, subtitle, 5-segment health bar)
 * - Top-Right: Badges counter, Time-of-Day chip, Map & Pause icon buttons
 * - Bottom-Right: Weapon Switcher (Sword/Gun) & sleek Vertical Jetpack Fuel Gauge
 * - Bottom-Center: Contextual interact prompt & 5s fade-out controls hint
 */
export function HUDController({
  getCurrentLevelDef,
  isTouchLayout: isTouchLayoutProp,
  onRestart,
  onReturnToLobby,
  onProfileChanged,
}: HUDControllerProps) {
  const detectedTouchLayout = useIsTouchLayout();
  const isTouchLayout = isTouchLayoutProp ?? detectedTouchLayout;
  const levelName = useGameStore((s) => s.levelName);
  const levelSubtitle = useGameStore((s) => s.levelSubtitle);
  const hp = useGameStore((s) => s.hp);
  const maxHp = useGameStore((s) => s.maxHp);
  const shardsCollected = useGameStore((s) => s.shardsCollected);
  const shardsTotal = useGameStore((s) => s.shardsTotal);
  const sunbits = useGameStore((s) => s.sunbits);
  const activeTablet = useGameStore((s) => s.activeTablet);
  const nearbyInteractLabel = useGameStore((s) => s.nearbyInteractLabel);
  const levelCompleted = useGameStore((s) => s.levelCompleted);
  const profile = useGameStore((s) => s.profile);
  const updateProfile = useGameStore((s) => s.updateProfile);
  const fps = useGameStore((s) => s.fps);
  const setActiveTablet = useGameStore((s) => s.setActiveTablet);
  const activeJourney = useGameStore((s) => s.activeJourney);
  const coopStatus = useGameStore((s) => s.coopStatus);
  const coopPeers = useGameStore((s) => s.coopPeers);
  const hostEndedModal = useGameStore((s) => s.hostEndedModal);
  const roomVisible = coopStatus === 'open' || coopStatus === 'connected' || coopStatus === 'reconnecting';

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
  const captionTimerRef = useRef<number | null>(null);
  const [toastText, setToastText] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const [jetpackFuel, setJetpackFuel] = useState(1);
  const [jetpackActive, setJetpackActive] = useState(false);
  const [timeLabel, setTimeLabel] = useState('Morning');
  const [showControlsHint, setShowControlsHint] = useState(true);
  const [screenFade, setScreenFade] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setShowControlsHint(false), 5200);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const store = useGameStore.getState();
    const unsubs = [
      EventBus.on('LEVEL_STATS', (stats) => {
        store.setLevelStats(stats);
        setCaptionText(null);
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
      EventBus.on('TOAST_SHOW', ({ text, durationMs = 2000 }) => {
        setToastText(text);
        if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = window.setTimeout(() => { setToastText(null); toastTimerRef.current = null; }, durationMs);
      }),
      EventBus.on('LEVEL_COMPLETE', ({ levelId, levelName: name }) => { void store.completeCurrentLevel(levelId, name); }),
      EventBus.on('INPUT_DEVICE_CHANGED', ({ device }) => setInputDevice(device)),
      EventBus.on('GAME_PAUSED', ({ paused: nextPaused }) => { setPaused(nextPaused); if (!nextPaused) setPauseSettingsOpen(false); }),
      EventBus.on('CAMERA_MODE_CHANGED', ({ mode }) => setCameraMode(mode)),
      EventBus.on('STANCE_CHANGED', ({ stance: nextStance }) => setStance(nextStance)),
      EventBus.on('WEAPON_CHANGED', ({ weapon: next }) => setWeapon(next)),
      EventBus.on('JETPACK_UPDATE', ({ fuel, active }) => {
        setJetpackFuel(fuel);
        setJetpackActive(active);
      }),
      EventBus.on('TIME_OF_DAY_UPDATE', ({ label }) => setTimeLabel(label)),
      EventBus.on('SCREEN_FADE', ({ active }) => setScreenFade(active)),
      EventBus.on('OPEN_CUSTOMIZER', () => {
        document.exitPointerLock?.();
        EventBus.emit('GAME_PAUSED', { paused: true });
        useGameStore.getState().setCharacterStudioOpen(true);
      }),
    ];
    const onPointerLockChange = () => setPointerLocked(Boolean(document.pointerLockElement));
    document.addEventListener('pointerlockchange', onPointerLockChange);
    return () => {
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      if (captionTimerRef.current !== null) window.clearTimeout(captionTimerRef.current);
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      for (const unsub of unsubs) unsub();
    };
  }, []);

  useEffect(() => {
    if (activeTablet || levelCompleted) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.code === 'Escape' || e.key === '?') && !e.repeat) {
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

  const isLowHp = hp <= 2;
  const jetLow = jetpackFuel < 0.25;
  const jetIdleFull = !jetpackActive && jetpackFuel >= 0.99;

  return (
    <>
      <div className="hud-top">
        {/* Top-Left: Storybook Cream Explorer Cluster + Sunbits Coin Pill */}
        <div className="hud-top-left">
          <div className="hud-explorer-cluster">
            <div className="hud-title-row">
              <span className="hud-title">{levelName}</span>
              {levelSubtitle && <span className="hud-subtitle">{levelSubtitle}</span>}
            </div>
            <div
              className={`hud-health-bar ${isLowHp ? 'low-hp' : ''}`}
              aria-label={`Health ${hp} of ${maxHp}`}
            >
              {Array.from({ length: maxHp }).map((_, i) => (
                <span key={i} className={`hud-hp-segment ${i < hp ? 'active' : ''}`} />
              ))}
            </div>
          </div>

          <div className="hud-pill hud-sunbits-pill" title="Sunbits">
            <span className="hud-sunbit-coin" aria-hidden="true">
              <Sun size={11} strokeWidth={2.8} />
            </span>
            <span>{sunbits.toLocaleString()}</span>
          </div>
        </div>

        {/* Top-Right: Minimal Single-Row Utility Cluster */}
        <div className="hud-counters-cluster">
          {shardsTotal > 0 && (
            <div className="hud-pill hud-badges-pill" title="Badges Collected">
              <Star size={14} className="hud-star-icon" />
              <span>{shardsCollected}/{shardsTotal}</span>
            </div>
          )}

          {roomVisible && activeJourney && (
            <button
              type="button"
              className="hud-pill hud-coop-pill"
              onClick={(e) => {
                e.currentTarget.blur();
                void navigator.clipboard?.writeText(buildInviteUrl(activeJourney.id));
                EventBus.emit('TOAST_SHOW', { text: 'Invite link copied!', durationMs: 1600 });
              }}
              title="Click to copy invite link"
              aria-label={`${1 + coopPeers.length} online — copy invite link`}
            >
              <span className={`hud-coop-dot ${coopStatus === 'reconnecting' ? 'reconnecting' : ''}`} />
              <span>{coopStatus === 'reconnecting' ? 'Reconnecting to Host…' : `${1 + coopPeers.length} Online`}</span>
            </button>
          )}

          <EmotePill />

          <button
            type="button"
            className="hud-pill hud-tod-pill"
            onClick={(e) => { e.currentTarget.blur(); EventBus.emit('TIME_OF_DAY_CYCLE'); }}
            title={`Cycle Time of Day (${timeLabel})`}
            aria-label={`Cycle Time of Day: ${timeLabel}`}
          >
            <span className="hud-tod-icon">{renderTimeIcon(timeLabel)}</span>
            <span className="hud-tod-label">{timeLabel}</span>
          </button>

          <div className="hud-icon-pair">
            <button
              type="button"
              className="hud-circle-btn"
              onClick={(e) => { e.currentTarget.blur(); EventBus.emit('MAP_TOGGLE'); }}
              title="Planet Map (M)"
              aria-label="Open Map"
            >
              <Compass size={16} />
            </button>
            <button
              type="button"
              className="hud-circle-btn"
              onClick={(e) => { e.currentTarget.blur(); togglePause(!paused); }}
              title="Pause (Esc)"
              aria-label="Pause Game"
            >
              <Pause size={16} />
            </button>
          </div>
        </div>
      </div>

      {!paused && !activeTablet && !activeNpc && !mapOpen && !levelCompleted && (
        <CrosshairOverlay stance={stance} inputDevice={inputDevice} pointerLocked={pointerLocked} />
      )}

      {/* Desktop-Only Bottom-Right: Compact Weapon Switcher & Vertical Jetpack Fuel Gauge */}
      {!isTouchLayout && !paused && !activeTablet && !activeNpc && !mapOpen && !levelCompleted && (
        <div className="hud-bottom-right">
          <div
            className={`hud-jetpack-dock ${jetpackActive ? 'active' : ''} ${jetLow ? 'low' : ''} ${jetIdleFull ? 'idle-full' : ''}`}
            aria-label={`Jetpack Fuel ${Math.round(jetpackFuel * 100)}%`}
          >
            <div className="hud-jetpack-track">
              <div
                className="hud-jetpack-fill"
                style={{ height: `${Math.round(jetpackFuel * 100)}%` }}
              />
            </div>
            <span className="hud-jetpack-label">JET</span>
          </div>

          <div className="hud-weapon-dock" role="group" aria-label="Weapon Switcher">
            <button
              type="button"
              className={`hud-weapon-slot ${weapon === 'gun' ? 'active' : ''}`}
              onClick={(e) => { e.currentTarget.blur(); EventBus.emit('WEAPON_SET', { weapon: 'gun' }); }}
              title="Space Gun (1)"
              aria-label="Equip Space Gun"
            >
              <Crosshair size={18} />
              <span className="hud-weapon-key">1</span>
            </button>
            <button
              type="button"
              className={`hud-weapon-slot ${weapon === 'sword' ? 'active' : ''}`}
              onClick={(e) => { e.currentTarget.blur(); EventBus.emit('WEAPON_SET', { weapon: 'sword' }); }}
              title="Sword (2)"
              aria-label="Equip Sword"
            >
              <Sword size={18} />
              <span className="hud-weapon-key">2</span>
            </button>
          </div>
        </div>
      )}

      {/* Desktop-Only Bottom-Center: Clean Contextual Interact Prompt Only */}
      {nearbyInteractLabel && !activeTablet && !isTouchLayout && !paused && !activeNpc && !mapOpen && (
        <div className="interact-prompt">
          {inputDevice === 'gamepad'
            ? nearbyInteractLabel.replace('[E]', '[Y]')
            : nearbyInteractLabel}
        </div>
      )}

      {/* First-5s subtle fade-out controls hint (desktop only) */}
      {showControlsHint && !paused && !activeTablet && !activeNpc && !mapOpen && !isTouchLayout && (
        <div className="hud-controls-hint">
          Press <kbd>?</kbd> or <kbd>Esc</kbd> for Controls
        </div>
      )}

      {captionText && !activeTablet && <div className="story-caption">{captionText}</div>}
      {toastText && !activeTablet && <div className="hud-toast">{toastText}</div>}
      {activeTablet && <LoreTabletModal tablet={activeTablet} onClose={() => setActiveTablet(null)} />}

      {paused && !levelCompleted && (
        <PauseOverlay
          fps={fps}
          cameraMode={cameraMode}
          audioVolume={profile.audioVolume ?? 0.7}
          audioMuted={Boolean(profile.audioMuted)}
          settingsOpen={pauseSettingsOpen}
          onResume={() => togglePause(false)}
          onToggleSettings={() => setPauseSettingsOpen((v) => !v)}
          onCloseSettings={() => setPauseSettingsOpen(false)}
          onToggleCamera={() => EventBus.emit('CAMERA_MODE_TOGGLE')}
          onRestart={() => { togglePause(false); onRestart(); }}
          onReturnToLobby={() => { togglePause(false); onReturnToLobby(); }}
          onToggleMute={() => void updateProfile({ audioMuted: !profile.audioMuted }).then(() => onProfileChanged())}
          onVolumeChange={(nextVol) => {
            void updateProfile({ audioVolume: nextVol, audioMuted: nextVol === 0 }).then(() => onProfileChanged());
          }}
          onProfileChanged={onProfileChanged}
        />
      )}

      {hostEndedModal && (
        <HostEndedModal onReturnToJourneys={onReturnToLobby} />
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
      {screenFade && (
        <div
          aria-hidden="true"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            background: 'linear-gradient(135deg, #1b283c 0%, #2c3e55 100%)',
            opacity: screenFade ? 1 : 0,
            transition: 'opacity 220ms ease',
            pointerEvents: 'none',
          }}
        />
      )}
    </>
  );
}
