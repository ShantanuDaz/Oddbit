import { useEffect, useRef, useState } from 'react';
import { Play, Settings, Sparkles } from 'lucide-react';
import { parseRoomInput } from '../network/CoopProtocol';
import { CoopService } from '../network/CoopService';
import { useGameStore } from '../state/useGameStore';
import type { JourneyRecord } from '../storage/OddbitDB';
import { SettingsDrawer } from './SettingsDrawer';
import { BackButton } from './common/BackButton';
import { CrewReadyModal } from './lobby/CrewReadyModal';
import { LobbyGlobe } from './lobby/LobbyGlobe';
import { StartJourneyModal } from './lobby/StartJourneyModal';

interface LobbyUIProps {
  onBeginJourney: (continueFromSave: boolean) => void;
  onProfileChanged: () => void;
}

export function LobbyUI({ onBeginJourney, onProfileChanged }: LobbyUIProps) {
  const personalProfile = useGameStore((s) => s.personalProfile);
  const heroAppearance = useGameStore((s) => s.heroAppearance);
  const journeys = useGameStore((s) => s.journeys);
  const createJourney = useGameStore((s) => s.createJourney);
  const touchJourneyPlayed = useGameStore((s) => s.touchJourneyPlayed);
  const removeJourney = useGameStore((s) => s.removeJourney);
  const setCharacterStudioOpen = useGameStore((s) => s.setCharacterStudioOpen);

  const [startModalOpen, setStartModalOpen] = useState(false);
  const globeHostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const host = globeHostRef.current;
    if (!host) return;
    const globe = new LobbyGlobe(host);
    const onResize = () => globe.resize();
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      globe.dispose();
    };
  }, []);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [readyCheckJourney, setReadyCheckJourney] = useState<JourneyRecord | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [inviteRoomId, setInviteRoomId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const room = new URLSearchParams(window.location.search).get('room');
    return room && room.trim() ? room.trim() : null;
  });

  const clearRoomQueryParam = () => {
    const url = new URL(window.location.href);
    if (url.searchParams.has('room')) {
      url.searchParams.delete('room');
      window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
    }
  };

  const connectAsGuest = async (rawRoomId: string) => {
    const roomId = parseRoomInput(rawRoomId);
    if (!roomId) {
      setStatusMessage('Please paste a valid invite link or Journey ID.');
      return;
    }
    setBusy(true);
    setStatusMessage('Connecting to Host…');
    try {
      await CoopService.joinJourney(roomId);
      setInviteRoomId(null);
      setStartModalOpen(false);
      clearRoomQueryParam();
      onBeginJourney(true);
    } catch (err) {
      setStatusMessage(
        err instanceof Error
          ? err.message
          : "Host isn't online right now — ask them to open this Journey first!",
      );
    } finally {
      setBusy(false);
    }
  };

  const handlePlaySolo = async (name: string, privateOffline: boolean) => {
    setBusy(true);
    setStatusMessage(null);
    try {
      const created = await createJourney({ name, mode: 'solo', privateOffline });
      setStartModalOpen(false);
      void CoopService.hostJourney(created);
      onBeginJourney(false);
    } finally {
      setBusy(false);
    }
  };

  const handleCreateCrew = async (name: string) => {
    setBusy(true);
    setStatusMessage(null);
    try {
      const created = await createJourney({ name, mode: 'crew', privateOffline: false });
      setStartModalOpen(false);
      void CoopService.hostJourney(created);
      setReadyCheckJourney(created);
    } finally {
      setBusy(false);
    }
  };

  const handleOpenJourney = async (journey: JourneyRecord) => {
    setStatusMessage(null);
    const isHost = journey.hostPlayerId === personalProfile.playerId;
    if (isHost) {
      const updated = (await touchJourneyPlayed(journey.id)) ?? journey;
      void CoopService.hostJourney(updated);
      setStartModalOpen(false);
      if (updated.mode === 'crew' && updated.crewMembers.length > 1) {
        setReadyCheckJourney(updated);
        return;
      }
      onBeginJourney(true);
      return;
    }
    await connectAsGuest(journey.id);
  };

  return (
    <div className="lobby-overlay minimal-title-overlay">
      {/* Top-Right ONLY: Hero Badge + Settings */}
      <div className="title-top-right">
        <div className="storybook-hero-pill">
          <span
            className="storybook-hero-swatch"
            style={{ background: heroAppearance.tunicColor }}
          />
          <span>{heroAppearance.displayName}</span>
        </div>
        <button
          type="button"
          className="lobby-icon-btn title-settings-btn"
          title="Settings"
          aria-label="Settings"
          onClick={() => {
            setStartModalOpen(false);
            setSettingsOpen(true);
          }}
        >
          <Settings size={17} />
        </button>
      </div>

      {/* Pure Floating Center Stack (No boxy white card!) */}
      <div className="title-center-stack">
        <div className="lobby-brand-lockup">
          <div className="lobby-globe-container" ref={globeHostRef} />
          <h1 className="lobby-title title-logo-clean">ODDBIT</h1>
        </div>
        <div className="title-primary-buttons">
          <button
            type="button"
            className="lobby-pill-btn primary title-cta-btn"
            onClick={() => {
              setStatusMessage(null);
              setSettingsOpen(false);
              setStartModalOpen(true);
            }}
          >
            <Play size={16} />
            Start a Journey
          </button>
          <button
            type="button"
            className="lobby-pill-btn title-secondary-btn"
            onClick={() => {
              setStartModalOpen(false);
              setSettingsOpen(false);
              setCharacterStudioOpen(true);
            }}
          >
            <Sparkles size={15} />
            Customize Hero
          </button>
        </div>
      </div>

      {startModalOpen && (
        <StartJourneyModal
          journeys={journeys}
          localPlayerId={personalProfile.playerId}
          defaultHeroName={heroAppearance.displayName}
          busy={busy}
          statusMessage={statusMessage}
          onClose={() => setStartModalOpen(false)}
          onPlaySolo={(name, offline) => void handlePlaySolo(name, offline)}
          onCreateCrew={(name) => void handleCreateCrew(name)}
          onJoinCrew={(code) => void connectAsGuest(code)}
          onOpenJourney={(j) => void handleOpenJourney(j)}
          onDeleteJourney={(id) => void removeJourney(id)}
        />
      )}

      {inviteRoomId && !readyCheckJourney && (
        <div className="journey-modal-backdrop">
          <div className="journey-modal-card invite-card">
            <div className="storybook-mode-topbar">
              <BackButton
                onClick={() => {
                  setInviteRoomId(null);
                  clearRoomQueryParam();
                }}
              />
              <h3 className="storybook-mode-title">You&apos;re Invited!</h3>
              <span className="storybook-topbar-spacer" aria-hidden="true" />
            </div>
            <p className="journey-modal-sub">
              Joining as <strong>{heroAppearance.displayName}</strong> ·{' '}
              <button
                type="button"
                className="invite-link-inline"
                onClick={() => setCharacterStudioOpen(true)}
              >
                Customize Hero
              </button>
            </p>
            {statusMessage && <div className="journey-status-banner">{statusMessage}</div>}
            <button
              type="button"
              className="journey-emerald-btn full-w"
              disabled={busy}
              onClick={() => void connectAsGuest(inviteRoomId)}
            >
              {busy ? 'Connecting…' : 'Join Journey'}
            </button>
          </div>
        </div>
      )}

      {readyCheckJourney && (
        <CrewReadyModal
          journey={readyCheckJourney}
          onStart={() => {
            setReadyCheckJourney(null);
            onBeginJourney(true);
          }}
          onCancel={() => {
            CoopService.disconnect();
            setReadyCheckJourney(null);
            setStartModalOpen(true);
          }}
        />
      )}

      {settingsOpen && (
        <SettingsDrawer
          onClose={() => setSettingsOpen(false)}
          onProfileChanged={onProfileChanged}
        />
      )}
    </div>
  );
}
