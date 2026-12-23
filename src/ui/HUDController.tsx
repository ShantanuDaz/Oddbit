import { useEffect, useRef, useState } from 'react';
import { Bot, Compass, Eye, Home, Pause, Play, RotateCcw, Settings, Sparkles, Volume2, VolumeX } from 'lucide-react';
import { EventBus } from '../core/EventBus';
import type { LevelDefinition, NpcActionDef } from '../core/types';
import type { InputDeviceKind } from '../controls/InputController';
import type { PlayerStance } from '../controls/ControllerConfig';
import { useGameStore } from '../state/useGameStore';
import { NpcDialogue } from './NpcDialogue';
import { PlanetMap } from './PlanetMap';
import { SettingsDrawer } from './SettingsDrawer';

interface StoryBannerState {
  active: boolean;
  text: string;
  step: number;
  total: number;
}

interface TaskCardState {
  active: boolean;
  taskIndex: number;
  totalTasks: number;
  title: string;
  subtitle: string;
  keys: Array<{ id: string; label: string; done: boolean }>;
  readyCount: number;
  partySize: number;
}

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
  for (const p of level.platforms) {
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
 * and renders HUD, Pause overlay, Lore Tablet modal, Planet Map, NPC dialogue, and Level Complete overlay.
 */
export function HUDController({
  getCurrentLevelDef,
  onRestart,
  onContinueNext,
  onReturnToLobby,
  onProfileChanged,
}: HUDControllerProps) {
  const levelId = useGameStore((s) => s.levelId);
  const levelName = useGameStore((s) => s.levelName);
  const levelSubtitle = useGameStore((s) => s.levelSubtitle);
  const hp = useGameStore((s) => s.hp);
  const maxHp = useGameStore((s) => s.maxHp);
  const shardsCollected = useGameStore((s) => s.shardsCollected);
  const shardsTotal = useGameStore((s) => s.shardsTotal);
  const botsCalmed = useGameStore((s) => s.botsCalmed);
  const botsTotal = useGameStore((s) => s.botsTotal);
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
  const [hitConfirm, setHitConfirm] = useState<'none' | 'hit' | 'kill'>('none');
  const [blooming, setBlooming] = useState(false);
  const [gunHeat, setGunHeat] = useState(0);
  const [gunOverheated, setGunOverheated] = useState(false);
  const [weapon, setWeapon] = useState<'gun' | 'sword'>('sword');
  const [pointerLocked, setPointerLocked] = useState(false);
  const hitConfirmTimerRef = useRef<number | null>(null);
  const bloomTimerRef = useRef<number | null>(null);
  const [inputDevice, setInputDevice] = useState<InputDeviceKind>('keyboard_mouse');
  const [captionText, setCaptionText] = useState<string | null>(null);
  const [tutorialPrompt, setTutorialPrompt] = useState<string | null>(null);
  const [storyBanner, setStoryBanner] = useState<StoryBannerState>({
    active: false,
    text: '',
    step: 0,
    total: 3,
  });
  const [taskCard, setTaskCard] = useState<TaskCardState>({
    active: false,
    taskIndex: 0,
    totalTasks: 6,
    title: '',
    subtitle: '',
    keys: [],
    readyCount: 0,
    partySize: 1,
  });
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
        setStoryBanner((prev) => (prev.active ? { ...prev, active: false } : prev));
        setTaskCard((prev) => (prev.active ? { ...prev, active: false } : prev));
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
      EventBus.on('ENTITY_SEVERED', ({ kind }) => {
        if (kind === 'bot') store.incrementBotsCalmed();
        else store.incrementAnimalsFreed();
      }),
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
            if (!set.has(key)) {
              set.add(key);
              added = true;
            }
          }
        }
        if (added) {
          const list = Array.from(set);
          setExploredSnapshot(list);
          try {
            localStorage.setItem(`game:map:${currentLevelId}`, JSON.stringify(list));
          } catch {
            // ignore storage quota errors
          }
        }
        setPlayerPos({ x, z, yaw });
      }),
      EventBus.on('INTERACT_PROMPT', ({ label }) => store.setNearbyInteractLabel(label)),
      EventBus.on('CAPTION_SHOW', ({ text, durationMs = 5200 }) => {
        setCaptionText(text);
        if (captionTimerRef.current !== null) {
          window.clearTimeout(captionTimerRef.current);
        }
        captionTimerRef.current = window.setTimeout(() => {
          setCaptionText(null);
          captionTimerRef.current = null;
        }, durationMs);
      }),
      EventBus.on('TUTORIAL_PROMPT', ({ label }) => setTutorialPrompt(label)),
      EventBus.on('STORY_BANNER_SHOW', ({ active, text = '', step = 0, total = 3 }) => {
        setStoryBanner({ active, text, step, total });
      }),
      EventBus.on('TUTORIAL_TASK_UPDATE', (payload) => {
        setTaskCard(payload);
      }),
      EventBus.on('TUTORIAL_COMPLETE', () => {
        setTaskCard((prev) => ({ ...prev, active: false }));
      }),
      EventBus.on('LEVEL_COMPLETE', ({ levelId, levelName: name }) => {
        void store.completeCurrentLevel(levelId, name);
      }),
      EventBus.on('INPUT_DEVICE_CHANGED', ({ device }) => {
        setInputDevice(device);
      }),
      EventBus.on('GAME_PAUSED', ({ paused: nextPaused }) => {
        setPaused(nextPaused);
        if (!nextPaused) setPauseSettingsOpen(false);
      }),
      EventBus.on('CAMERA_MODE_CHANGED', ({ mode }) => setCameraMode(mode)),
      EventBus.on('STANCE_CHANGED', ({ stance: nextStance }) => setStance(nextStance)),
      EventBus.on('HIT_CONFIRM', ({ kill }) => {
        setHitConfirm(kill ? 'kill' : 'hit');
        if (hitConfirmTimerRef.current !== null) {
          window.clearTimeout(hitConfirmTimerRef.current);
        }
        hitConfirmTimerRef.current = window.setTimeout(() => {
          setHitConfirm('none');
          hitConfirmTimerRef.current = null;
        }, kill ? 190 : 120);
      }),
      EventBus.on('CROSSHAIR_BLOOM', () => {
        setBlooming(true);
        if (bloomTimerRef.current !== null) {
          window.clearTimeout(bloomTimerRef.current);
        }
        bloomTimerRef.current = window.setTimeout(() => {
          setBlooming(false);
          bloomTimerRef.current = null;
        }, 120);
      }),
      EventBus.on('GUN_HEAT_UPDATE', ({ heat, overheated }) => {
        setGunHeat(heat);
        setGunOverheated(overheated);
      }),
      EventBus.on('WEAPON_CHANGED', ({ weapon: next }) => setWeapon(next)),
    ];
    const onPointerLockChange = () => {
      setPointerLocked(Boolean(document.pointerLockElement));
    };
    document.addEventListener('pointerlockchange', onPointerLockChange);
    return () => {
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      if (captionTimerRef.current !== null) {
        window.clearTimeout(captionTimerRef.current);
      }
      if (hitConfirmTimerRef.current !== null) {
        window.clearTimeout(hitConfirmTimerRef.current);
      }
      if (bloomTimerRef.current !== null) {
        window.clearTimeout(bloomTimerRef.current);
      }
      for (const unsub of unsubs) unsub();
    };
  }, []);

  useEffect(() => {
    if (!storyBanner.active) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        EventBus.emit('STORY_BANNER_ADVANCE');
      } else if (e.code === 'Escape') {
        EventBus.emit('STORY_BANNER_SKIP');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [storyBanner.active]);

  useEffect(() => {
    if (storyBanner.active || activeTablet || levelCompleted) return;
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
  }, [storyBanner.active, activeTablet, levelCompleted]);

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
          <span className="stat-chip">
            <Sparkles size={14} color="#ffe066" />
            Shards {shardsCollected}/{shardsTotal}
          </span>
          <span className="stat-chip">
            <Bot size={14} color="#5ef2ff" />
            Bots {botsCalmed}/{botsTotal}
          </span>
          <div className="hud-sound-bar" title="Adjust Volume">
            <button
              type="button"
              className="hud-sound-btn"
              onClick={() => {
                void updateProfile({ audioMuted: !profile.audioMuted }).then(() =>
                  onProfileChanged()
                );
              }}
              aria-label={profile.audioMuted ? 'Unmute Audio' : 'Mute Audio'}
            >
              {profile.audioMuted || (profile.audioVolume ?? 0.7) === 0 ? (
                <VolumeX size={14} />
              ) : (
                <Volume2 size={14} />
              )}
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
                void updateProfile({
                  audioVolume: nextVol,
                  audioMuted: nextVol === 0,
                }).then(() => onProfileChanged());
              }}
            />
          </div>
          <button
            type="button"
            className="hud-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              EventBus.emit('WEAPON_SET', { weapon: weapon === 'gun' ? 'sword' : 'gun' });
            }}
            title="Switch Weapon (1 Gun / 2 Sword)"
          >
            {weapon === 'gun' ? 'Gun (1)' : 'Sword (2)'}
          </button>
          <button
            type="button"
            className="hud-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              EventBus.emit('MAP_TOGGLE');
            }}
            title="Planet Map (M)"
          >
            <Compass size={14} />
            Map
          </button>
          <button
            type="button"
            className="hud-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              EventBus.emit('CAMERA_MODE_TOGGLE');
            }}
            title="Switch Camera (V)"
          >
            <Eye size={14} />
            {cameraMode === 'first_person' ? '1st' : '3rd'}
          </button>
          <button
            type="button"
            className="hud-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onRestart();
            }}
            title="Restart Level"
          >
            <RotateCcw size={14} />
            Reset
          </button>
          <button
            type="button"
            className="hud-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              togglePause(!paused);
            }}
            title="Pause (Esc)"
          >
            <Pause size={14} />
          </button>
          <button
            type="button"
            className="hud-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onReturnToLobby();
            }}
            title="Return to Lobby"
          >
            <Home size={14} />
            Lobby
          </button>
        </div>
      </div>

      {!paused &&
        !activeTablet &&
        !activeNpc &&
        !mapOpen &&
        !storyBanner.active &&
        !levelCompleted && (
        <div
          className={`center-crosshair ${
            stance === 'RANGED_AIM' || stance === 'FIRST_PERSON' ? 'aiming' : 'explore'
          } ${blooming ? 'bloom' : ''} ${hitConfirm !== 'none' ? `hit-${hitConfirm}` : ''} ${
            !pointerLocked && inputDevice === 'keyboard_mouse' ? 'unlocked' : ''
          }`}
          aria-hidden="true"
        >
          <span className="crosshair-dot" />
          <span className="crosshair-tick tick-top" />
          <span className="crosshair-tick tick-bottom" />
          <span className="crosshair-tick tick-left" />
          <span className="crosshair-tick tick-right" />
          <span className="crosshair-x x-a" />
          <span className="crosshair-x x-b" />
          {(gunHeat > 0.02 || stance === 'RANGED_AIM' || stance === 'FIRST_PERSON') && (
            <svg className="crosshair-heat-arc" viewBox="0 0 48 48">
              <circle
                cx="24"
                cy="24"
                r="20"
                fill="none"
                stroke="rgba(255,255,255,0.16)"
                strokeWidth="2.4"
                strokeDasharray="34 100"
                strokeDashoffset="-12"
                strokeLinecap="round"
              />
              <circle
                cx="24"
                cy="24"
                r="20"
                fill="none"
                stroke={gunOverheated || gunHeat > 0.65 ? '#ff6b2b' : '#00e5ff'}
                strokeWidth="2.6"
                strokeDasharray={`${(Math.min(1, gunHeat) * 34).toFixed(1)} 100`}
                strokeDashoffset="-12"
                strokeLinecap="round"
              />
            </svg>
          )}
        </div>
      )}

      {nearbyInteractLabel && !activeTablet && !isTouchDevice && (
        <div className="interact-prompt">
          {inputDevice === 'gamepad'
            ? nearbyInteractLabel.replace('[E]', '[Y]')
            : inputDevice === 'touch'
              ? nearbyInteractLabel.replace('[E]', 'Tap')
              : nearbyInteractLabel}
        </div>
      )}

      {tutorialPrompt && !activeTablet && !nearbyInteractLabel && !isTouchDevice && (
        <div className="tutorial-prompt">{tutorialPrompt}</div>
      )}

      {captionText && !activeTablet && !storyBanner.active && (
        <div className="story-caption">{captionText}</div>
      )}

      {storyBanner.active && !activeTablet && (
        <div
          className="onboarding-story-banner"
          role="button"
          tabIndex={0}
          onClick={() => EventBus.emit('STORY_BANNER_ADVANCE')}
        >
          <div className="onboarding-story-step">
            Prologue · {storyBanner.step + 1} / {storyBanner.total}
          </div>
          <div className="onboarding-story-text">{storyBanner.text}</div>
          <div className="onboarding-story-actions">
            <span className="onboarding-continue-hint">
              {isTouchDevice || inputDevice === 'touch'
                ? 'Tap to Continue'
                : inputDevice === 'gamepad'
                  ? '[A] Continue'
                  : '[Space / Click] Continue'}
            </span>
            <button
              type="button"
              className="onboarding-skip-btn"
              onClick={(e) => {
                e.stopPropagation();
                EventBus.emit('STORY_BANNER_SKIP');
              }}
            >
              Skip
            </button>
          </div>
        </div>
      )}

      {taskCard.active && !storyBanner.active && !activeTablet && (
        <div className="onboarding-task-card">
          <div className="onboarding-task-header">
            <span className="onboarding-task-badge">
              Step {taskCard.taskIndex + 1}/{taskCard.totalTasks}
            </span>
            <span className="onboarding-task-title">{taskCard.title}</span>
            {taskCard.partySize > 1 && (
              <span className="onboarding-party-counter">
                {taskCard.readyCount}/{taskCard.partySize} Ready
              </span>
            )}
          </div>
          <div className="onboarding-task-subtitle">{taskCard.subtitle}</div>
          <div className="onboarding-keycaps">
            {taskCard.keys.map((k) => (
              <span key={k.id} className={`onboarding-keycap ${k.done ? 'done' : ''}`}>
                {k.label}
              </span>
            ))}
          </div>
        </div>
      )}

      {activeTablet && (
        <div className="tablet-modal-backdrop" onClick={() => setActiveTablet(null)}>
          <div className="tablet-modal" onClick={(e) => e.stopPropagation()}>
            <h2>{activeTablet.title}</h2>
            {activeTablet.lines.map((line, idx) => (
              <p key={idx}>{line}</p>
            ))}
            <button type="button" className="tablet-close" onClick={() => setActiveTablet(null)}>
              Continue (E / Space)
            </button>
          </div>
        </div>
      )}

      {paused && !levelCompleted && (
        <div className="lobby-overlay pause-overlay">
          <div className="lobby-sky-header">
            <h2 className="lobby-title" style={{ fontSize: 'clamp(28px, 4vw, 40px)' }}>
              PAUSED
            </h2>
            <div className="lobby-actions">
              <button
                type="button"
                className="lobby-pill-btn primary"
                onClick={() => togglePause(false)}
              >
                <Play size={15} />
                Continue
              </button>
              <button
                type="button"
                className="lobby-pill-btn"
                onClick={() => setPauseSettingsOpen((v) => !v)}
              >
                <Settings size={15} />
                Settings
              </button>
              {import.meta.env.DEV && (
                <>
                  <span className="stat-chip" style={{ color: '#94a3b8' }}>
                    {fps} FPS
                  </span>
                  <button
                    type="button"
                    className="lobby-pill-btn"
                    title="Open 3D Asset Catalog"
                    onClick={() => {
                      const url = new URL(window.location.href);
                      url.searchParams.set('catalog', '1');
                      window.location.href = url.toString();
                    }}
                  >
                    Catalog
                  </button>
                </>
              )}
            </div>
          </div>

          {pauseSettingsOpen && (
            <SettingsDrawer
              onClose={() => setPauseSettingsOpen(false)}
              onProfileChanged={onProfileChanged}
            />
          )}
        </div>
      )}

      {levelCompleted && (
        <div className="tablet-modal-backdrop">
          <div className="tablet-modal">
            <h2>{levelName} Restored</h2>
            <p>
              Treasures gathered ({shardsCollected}/{shardsTotal}) and Sentry Bots cleared (
              {botsCalmed}/{botsTotal}).
            </p>
            <p style={{ color: '#94e2d5' }}>Your Journey timeline has been saved.</p>
            <div className="chip-row" style={{ marginTop: 14, justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  useGameStore.setState({ levelCompleted: false });
                  onRestart();
                }}
              >
                Replay Level
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={onReturnToLobby}
              >
                Return to Lobby
              </button>
            </div>
          </div>
        </div>
      )}

      {activeNpc && (
        <NpcDialogue
          name={activeNpc.name}
          role={activeNpc.role}
          lines={activeNpc.lines}
          actions={activeNpc.actions}
          onClose={() => {
            setActiveNpc(null);
            EventBus.emit('PLAYER_INPUT_LOCKED', { locked: false });
          }}
          onAction={(action) => {
            setActiveNpc(null);
            EventBus.emit('PLAYER_INPUT_LOCKED', { locked: false });
            if (action.targetPlanetId) {
              EventBus.emit('TRAVEL_TO_PLANET', { planetId: action.targetPlanetId });
            }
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
            onClose={() => {
              setMapOpen(false);
              EventBus.emit('PLAYER_INPUT_LOCKED', { locked: false });
            }}
          />
        );
      })()}
    </>
  );
}
