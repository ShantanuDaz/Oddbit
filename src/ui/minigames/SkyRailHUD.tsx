import { useEffect, useRef, useState } from 'react';
import { Award, Coins, Heart, Pause, Play, Shield, Timer, Trophy, Zap } from 'lucide-react';
import { JetpackIcon, MagnetIcon, Multiplier2xIcon, SpringBootsIcon } from './SkyRailIcons';
import { SkyRailCoop } from '../../game/minigames/skyrail/SkyRailCoop';
import { getActiveMission } from '../../game/minigames/skyrail/SkyRailPerks';
import {
  SkyRailRunner,
  type SkyRailFinishSummary,
  type SkyRailHudSnapshot,
  type SkyRailMode,
} from '../../game/minigames/skyrail/SkyRailRunner';
import { useGameStore } from '../../state/useGameStore';
import { BackButton } from '../common/BackButton';
import { useIsTouchLayout } from '../useIsTouchLayout';
import { SkyRailPerksTab } from './SkyRailPerksTab';
import '../../styles/minigames.css';

interface SkyRailHUDProps {
  onExit: () => void;
}

type ArcadePhase = 'lounge' | 'countdown' | 'running' | 'results';
type LoungeTab = 'run' | 'perks' | 'leaderboard';

const ARCADE_KEY = 'sky-rail-rush';

export function SkyRailHUD({ onExit }: SkyRailHUDProps) {
  const isTouch = useIsTouchLayout();
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const runnerRef = useRef<SkyRailRunner | null>(null);
  const coopRef = useRef<SkyRailCoop | null>(null);
  const countdownTimerRef = useRef<number | null>(null);

  const activeJourney = useGameStore((s) => s.activeJourney);
  const saveActiveJourney = useGameStore((s) => s.saveActiveJourney);
  const heroName = useGameStore((s) => s.heroAppearance.displayName);
  const sunbits = useGameStore((s) => s.sunbits);
  const coopPeers = useGameStore((s) => s.coopPeers);

  const [phase, setPhase] = useState<ArcadePhase>('lounge');
  const [tab, setTab] = useState<LoungeTab>('run');
  const [paused, setPaused] = useState(false);
  const [initError, setInitError] = useState<string | null>(null);
  const [missionIdx, setMissionIdx] = useState(0);
  const [countdown, setCountdown] = useState(3);
  const [isNewBest, setIsNewBest] = useState(false);
  const [summary, setSummary] = useState<SkyRailFinishSummary | null>(null);
  const [crewTick, setCrewTick] = useState(0);
  const [hud, setHud] = useState<SkyRailHudSnapshot>({
    mode: 'solo', distance: 0, score: 0, coins: 0, hearts: 3, maxHearts: 3,
    timeLeft: 60, rank: 1, totalPlayers: 1, combo: 0, speed: 13.5, speedFactor: 0,
    multiplier: 1, skyBoardsLeft: 2, boardTimer: 0, magnetTimer: 0,
    jetpackTimer: 0, bootsTimer: 0, multTimer: 0, callout: null,
    missionLabel: '', missionProgress: 0, missionTarget: 40, missionDone: false,
  });

  const leaderboard = activeJourney?.worldState.arcadeHighScores?.[ARCADE_KEY] ?? [];
  const activeMission = getActiveMission(missionIdx);

  const clearCountdown = () => {
    if (countdownTimerRef.current !== null) {
      window.clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
  };

  const launchWithCountdown = (mode: SkyRailMode, seed: number) => {
    clearCountdown();
    setPaused(false);
    setIsNewBest(false);
    setSummary(null);
    runnerRef.current?.prepareCountdown();
    setPhase('countdown');
    setCountdown(3);
    let n = 3;
    countdownTimerRef.current = window.setInterval(() => {
      n -= 1;
      if (n <= 0) {
        clearCountdown();
        setPhase('running');
        runnerRef.current?.start(mode, seed, missionIdx);
      } else {
        setCountdown(n);
      }
    }, 620);
  };

  useEffect(() => {
    if (document.pointerLockElement) {
      document.exitPointerLock?.();
    }
    const host = canvasHostRef.current;
    if (!host) return;
    let coop: SkyRailCoop | null = null;
    let runner: SkyRailRunner | null = null;
    try {
      coop = new SkyRailCoop({
        onStart: (seed) => launchWithCountdown('coop', seed),
        onStateChange: () => setCrewTick((t) => t + 1),
      });
      coopRef.current = coop;

      runner = new SkyRailRunner(
        host,
        coop,
        (snap) => setHud(snap),
        (res) => {
          setSummary(res);
          setPhase('results');
          if (res.missionBonus > 0) setMissionIdx((i) => i + 1);
          const journey = useGameStore.getState().activeJourney;
          if (journey) {
            const prev = journey.worldState.arcadeHighScores?.[ARCADE_KEY] ?? [];
            setIsNewBest(res.score > (prev[0]?.score ?? 0));
            const nextList = [
              ...prev,
              { score: res.score, holder: useGameStore.getState().heroAppearance.displayName, date: Date.now() },
            ].sort((a, b) => b.score - a.score).slice(0, 5);
            void saveActiveJourney({
              ...journey,
              lastPlayedAt: Date.now(),
              worldState: {
                ...journey.worldState,
                arcadeHighScores: {
                  ...(journey.worldState.arcadeHighScores ?? {}),
                  [ARCADE_KEY]: nextList,
                },
              },
            });
          }
        },
      );
      runnerRef.current = runner;
    } catch (err) {
      console.error('[SkyRailRush] Failed to initialize:', err);
      const msg = err instanceof Error ? err.message : String(err);
      queueMicrotask(() => setInitError(msg));
    }
    return () => {
      clearCountdown();
      runner?.dispose();
      coop?.dispose();
      runnerRef.current = null;
      coopRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (phase !== 'running') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyP' || e.code === 'Escape') {
        e.preventDefault();
        setPaused((prev) => {
          const next = !prev;
          runnerRef.current?.setPaused(next);
          return next;
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase]);

  const togglePause = () => {
    setPaused((prev) => {
      const next = !prev;
      runnerRef.current?.setPaused(next);
      return next;
    });
  };

  const handleStartSolo = () => launchWithCountdown('solo', Math.floor(Math.random() * 1_000_000));
  const handleStartCoop = () => {
    const seed = Math.floor(Math.random() * 1_000_000);
    coopRef.current?.sendStart(seed, Date.now() + 2000);
    launchWithCountdown('coop', seed);
  };
  const handleExit = () => {
    clearCountdown();
    runnerRef.current?.stop();
    onExit();
  };

  const hasCrew = coopPeers.length > 0;
  void crewTick;

  return (
    <div className="skyrail-root" role="dialog" aria-label="Sky-Rail Rush">
      <div className="skyrail-canvas-host" ref={canvasHostRef} />

      {phase === 'running' && (
        <>
          <div
            className="skyrail-speedlines"
            style={{ opacity: hud.jetpackTimer > 0 ? 0.55 : Math.max(0, (hud.speedFactor - 0.35) * 0.5) }}
          />
          <div className="skyrail-hud-bar">
            <div className="skyrail-hud-left">
              <BackButton label="Exit" onClick={handleExit} />
              {hud.mode === 'solo' ? (
                <div className="skyrail-pill">
                  <span className="skyrail-hearts">
                    {Array.from({ length: hud.maxHearts }).map((_, i) => (
                      <Heart
                        key={i}
                        size={16}
                        fill={i < hud.hearts ? '#ef4444' : 'transparent'}
                        color={i < hud.hearts ? '#b91c1c' : '#94a3b8'}
                      />
                    ))}
                  </span>
                </div>
              ) : (
                <>
                  <div className="skyrail-pill teal"><Timer size={15} /> {hud.timeLeft}s</div>
                  <div className="skyrail-pill gold">#{hud.rank} / {hud.totalPlayers}</div>
                </>
              )}
            </div>

            <div className="skyrail-hud-right">
              <div className="skyrail-pill teal">
                <Zap size={15} /> {hud.score}
                {hud.multiplier > 1 && <span className="skyrail-mult-badge">×{hud.multiplier}</span>}
              </div>
              <div className="skyrail-pill gold"><Coins size={15} /> +{hud.coins}</div>
              <button
                type="button"
                className="skyrail-pill"
                style={{ cursor: 'pointer', padding: '0 11px' }}
                onClick={togglePause}
                aria-label={paused ? 'Resume game' : 'Pause game'}
                title="Pause (P / Esc)"
              >
                {paused ? <Play size={15} /> : <Pause size={15} />}
              </button>
            </div>
          </div>

          <div className="skyrail-power-stack">
            {hud.boardTimer > 0 && (
              <div className="skyrail-pw-chip teal"><Shield size={13} /> {Math.ceil(hud.boardTimer)}s</div>
            )}
            {hud.magnetTimer > 0 && (
              <div className="skyrail-pw-chip gold"><MagnetIcon size={15} /> {Math.ceil(hud.magnetTimer)}s</div>
            )}
            {hud.jetpackTimer > 0 && (
              <div className="skyrail-pw-chip coral"><JetpackIcon size={15} /> {Math.ceil(hud.jetpackTimer)}s</div>
            )}
            {hud.bootsTimer > 0 && (
              <div className="skyrail-pw-chip green"><SpringBootsIcon size={15} /> {Math.ceil(hud.bootsTimer)}s</div>
            )}
            {hud.multTimer > 0 && (
              <div className="skyrail-pw-chip teal"><Multiplier2xIcon size={15} /> {Math.ceil(hud.multTimer)}s</div>
            )}
          </div>

          {hud.callout && (
            <div key={hud.callout.id} className={`skyrail-callout ${hud.callout.tone}`}>
              {hud.callout.text}
            </div>
          )}

          <button
            type="button"
            className={`skyrail-board-fab ${hud.boardTimer > 0 ? 'riding' : hud.skyBoardsLeft > 0 ? 'ready' : ''}`}
            disabled={hud.boardTimer > 0 || hud.skyBoardsLeft <= 0}
            onClick={() => runnerRef.current?.triggerAction('board')}
            aria-label="Activate Sky-Board"
          >
            <Shield size={20} />
            <strong>×{hud.skyBoardsLeft}</strong>
            <small>{hud.boardTimer > 0 ? `${Math.ceil(hud.boardTimer)}s` : 'BOARD'}</small>
            {!isTouch && hud.boardTimer <= 0 && <span className="skyrail-key-chip">E</span>}
          </button>

          <div className="skyrail-hint">
            {isTouch ? 'Swipe to Dodge · Jump · Slide · Double-Tap for Board' : 'A/D Lane · W/Space Jump · S/Shift Slide · E Board · P Pause'}
          </div>

          {paused && (
            <div className="skyrail-overlay">
              <div className="skyrail-card" style={{ width: 'min(420px, 100%)', textAlign: 'center' }}>
                <div className="skyrail-card-header">
                  <BackButton label="Exit Arcade" onClick={handleExit} />
                  <h2 className="skyrail-card-title">Paused</h2>
                  <span style={{ width: 88 }} aria-hidden="true" />
                </div>
                <div className="skyrail-results-actions" style={{ marginTop: 8 }}>
                  <button
                    type="button"
                    className="skyrail-secondary-btn"
                    onClick={() => (hud.mode === 'coop' ? handleStartCoop() : handleStartSolo())}
                  >
                    Restart
                  </button>
                  <button
                    type="button"
                    className="skyrail-play-again"
                    onClick={togglePause}
                  >
                    Resume →
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {phase === 'countdown' && <div className="skyrail-countdown">{countdown}</div>}

      {phase === 'lounge' && initError && (
        <div className="skyrail-overlay">
          <div className="skyrail-card" style={{ textAlign: 'center' }}>
            <div className="skyrail-card-header">
              <BackButton label="Exit Arcade" onClick={handleExit} />
              <h2 className="skyrail-card-title">Sky-Rail Rush</h2>
              <span style={{ width: 88 }} aria-hidden="true" />
            </div>
            <p style={{ fontWeight: 700, color: '#b91c1c', margin: '10px 0 6px' }}>
              Could not start the arcade renderer:
            </p>
            <code style={{ fontSize: 12, color: '#334155', wordBreak: 'break-word' }}>{initError}</code>
          </div>
        </div>
      )}

      {phase === 'lounge' && !initError && (
        <div className="skyrail-overlay">
          <div className="skyrail-card">
            <div className="skyrail-card-header">
              <BackButton label="Exit Arcade" onClick={handleExit} />
              <h2 className="skyrail-card-title">Sky-Rail Rush</h2>
              <div className="skyrail-pill gold"><Coins size={14} /> {sunbits}</div>
            </div>

            <div className="skyrail-tabs" role="tablist">
              <button type="button" className={`skyrail-tab ${tab === 'run' ? 'active' : ''}`} onClick={() => setTab('run')}>
                Run
              </button>
              <button type="button" className={`skyrail-tab ${tab === 'perks' ? 'active' : ''}`} onClick={() => setTab('perks')}>
                Perks & Boards
              </button>
              <button type="button" className={`skyrail-tab ${tab === 'leaderboard' ? 'active' : ''}`} onClick={() => setTab('leaderboard')}>
                Leaderboard
              </button>
            </div>

            {tab === 'run' && (
              <>
                <div className="skyrail-modes-row">
                  <button type="button" className="skyrail-mode-btn solo" onClick={handleStartSolo}>
                    <div>
                      <strong>Solo Endless</strong>
                      <span>3 Hearts · Sky-Trains & Rooftops!</span>
                    </div>
                    <span className="skyrail-cta-chip">Start Run</span>
                  </button>
                  <button type="button" className="skyrail-mode-btn coop" onClick={handleStartCoop}>
                    <div>
                      <strong>Crew Party Dash (60s)</strong>
                      <span>{hasCrew ? `Race ${coopPeers.length + 1} live!` : 'Solo 60s dash · Invite crew anytime'}</span>
                    </div>
                    <span className="skyrail-cta-chip">{hasCrew ? 'Start Race' : 'Dash Now'}</span>
                  </button>
                </div>
                <div className="skyrail-mission-strip">
                  <span><strong>Mission:</strong> {activeMission.label}</span>
                  <span className="skyrail-mission-reward">+{activeMission.reward} SB</span>
                </div>
              </>
            )}

            {tab === 'perks' && <SkyRailPerksTab />}

            {tab === 'leaderboard' && (
              <div className="skyrail-leaderboard">
                <h3 className="skyrail-lb-title"><Trophy size={14} /> Top 5 Records</h3>
                {leaderboard.length === 0 ? (
                  <div style={{ fontSize: 13, color: '#64748b', fontWeight: 700 }}>
                    No records yet — set the first high score, {heroName}!
                  </div>
                ) : (
                  leaderboard.map((entry, idx) => (
                    <div key={`${entry.date}-${idx}`} className="skyrail-lb-row">
                      <span>#{idx + 1} {entry.holder}</span>
                      <strong>{entry.score}</strong>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {phase === 'results' && summary && (
        <div className="skyrail-overlay">
          <div className="skyrail-card" style={{ textAlign: 'center' }}>
            <div className="skyrail-card-header">
              <BackButton label="Exit Arcade" onClick={handleExit} />
              <h2 className="skyrail-card-title">
                {summary.mode === 'coop' ? `Finished #${summary.rank} / ${summary.totalPlayers}` : 'Run Complete!'}
              </h2>
              <span className={`skyrail-medal ${summary.medal}`}>
                <Award size={15} /> {summary.medal.toUpperCase()}
              </span>
            </div>

            {isNewBest && <div className="skyrail-best-badge">★ NEW BEST!</div>}

            <div className="skyrail-tally">
              <div className="skyrail-tally-box"><small>Distance</small><strong>{summary.distance}m</strong></div>
              <div className="skyrail-tally-box"><small>Score</small><strong>{summary.score}</strong></div>
              <div className="skyrail-tally-box"><small>Sunbits</small><strong style={{ color: '#d97706' }}>+{summary.totalSunbits}</strong></div>
            </div>

            <div style={{ fontSize: 12.5, fontWeight: 700, color: '#475569', marginBottom: 12 }}>
              Coins ({summary.coins}) + Bonus ({summary.bonusSunbits})
              {summary.missionBonus > 0 ? ` + Mission (${summary.missionBonus})` : ''} ={' '}
              <strong style={{ color: '#b45309' }}>+{summary.totalSunbits} Sunbits</strong>
            </div>

            <div className="skyrail-results-actions">
              <button
                type="button"
                className="skyrail-secondary-btn"
                onClick={() => { setTab('perks'); setPhase('lounge'); }}
              >
                Perks & Boards
              </button>
              <button
                type="button"
                className="skyrail-play-again"
                onClick={() => (summary.mode === 'coop' ? handleStartCoop() : handleStartSolo())}
              >
                Play Again →
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
