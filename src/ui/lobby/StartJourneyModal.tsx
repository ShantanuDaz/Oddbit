import { useState } from 'react';
import { ChevronDown, ChevronUp, ClipboardPaste, Compass, Crown, QrCode, X } from 'lucide-react';
import type { JourneyRecord } from '../../storage/OddbitDB';
import { BackButton } from '../common/BackButton';
import { QrScannerView } from '../common/QrScannerView';

interface StartJourneyModalProps {
  journeys: JourneyRecord[];
  localPlayerId: string;
  defaultHeroName: string;
  busy: boolean;
  statusMessage: string | null;
  onClose: () => void;
  onPlaySolo: (name: string, privateOffline: boolean) => void;
  onCreateCrew: (name: string) => void;
  onJoinCrew: (inviteOrId: string) => void;
  onOpenJourney: (journey: JourneyRecord) => void;
  onDeleteJourney: (journeyId: string) => void;
}

type ModeStep = 'pick' | 'solo' | 'crew' | 'join' | 'scan';
const MAX_PILLS = 5;

function SoloEmblem() {
  return (
    <svg width="48" height="48" viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <circle cx="24" cy="24" r="21" fill="#FDE68A" stroke="#D97706" strokeWidth="3" />
      <circle cx="24" cy="24" r="16.5" fill="#F59E0B" />
      {/* Tiny golden star accent */}
      <path d="M35.5 11.5L36.8 14.2L39.6 14.6L37.5 16.6L38 19.4L35.5 18L33 19.4L33.5 16.6L31.4 14.6L34.2 14.2L35.5 11.5Z" fill="#FFFBEB" stroke="#B45309" strokeWidth="1" strokeLinejoin="round" />
      {/* Adventurer shoulders & collar */}
      <path d="M12.5 36.5C13.8 29.8 18.2 26.8 24 26.8C29.8 26.8 34.2 29.8 35.5 36.5C32.4 39.2 28.4 40.5 24 40.5C19.6 40.5 15.6 39.2 12.5 36.5Z" fill="#FFF8E1" stroke="#92400E" strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M18 28L24 33L30 28" fill="#D97706" stroke="#92400E" strokeWidth="1.8" strokeLinejoin="round" />
      {/* Cute big rounded hero head */}
      <circle cx="24" cy="20.5" r="7.6" fill="#FFFBEB" stroke="#92400E" strokeWidth="2.4" />
      {/* Happy eyes */}
      <circle cx="21.5" cy="20.5" r="1.35" fill="#78350F" />
      <circle cx="26.5" cy="20.5" r="1.35" fill="#78350F" />
    </svg>
  );
}

function CrewEmblem() {
  return (
    <svg width="48" height="48" viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <circle cx="24" cy="24" r="21" fill="#A7F3D0" stroke="#059669" strokeWidth="3" />
      <circle cx="24" cy="24" r="16.5" fill="#10B981" />
      {/* Left hero */}
      <path d="M9.5 35C10.2 30.8 12.6 29 15.5 29C18.4 29 20.5 30.8 21.2 35" fill="#D1FAE5" stroke="#065F46" strokeWidth="2" strokeLinecap="round" />
      <circle cx="15.5" cy="24.2" r="4.6" fill="#ECFDF5" stroke="#065F46" strokeWidth="2" />
      {/* Right hero */}
      <path d="M26.8 35C27.5 30.8 29.6 29 32.5 29C35.4 29 37.8 30.8 38.5 35" fill="#D1FAE5" stroke="#065F46" strokeWidth="2" strokeLinecap="round" />
      <circle cx="32.5" cy="24.2" r="4.6" fill="#ECFDF5" stroke="#065F46" strokeWidth="2" />
      {/* Center host hero */}
      <path d="M16.5 38.2C17.4 32.4 20.1 29.6 24 29.6C27.9 29.6 30.6 32.4 31.5 38.2C29.3 39.7 26.8 40.5 24 40.5C21.2 40.5 18.7 39.7 16.5 38.2Z" fill="#FFFBEB" stroke="#065F46" strokeWidth="2.3" strokeLinejoin="round" />
      <circle cx="24" cy="23.5" r="6" fill="#FFFBEB" stroke="#065F46" strokeWidth="2.3" />
      {/* Golden Host Crown hovering above center hero */}
      <path d="M18.2 15.4L19.4 10.6L22.5 13.2L24 9.5L25.5 13.2L28.6 10.6L29.8 15.4H18.2Z" fill="#FDE047" stroke="#B45309" strokeWidth="1.9" strokeLinejoin="round" />
    </svg>
  );
}

function JoinEmblem() {
  return (
    <svg width="48" height="48" viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <circle cx="24" cy="24" r="21" fill="#BAE6FD" stroke="#0284C7" strokeWidth="3" />
      <circle cx="24" cy="24" r="16.5" fill="#0EA5E9" />
      {/* Glowing Warp Portal outer arch */}
      <ellipse cx="26.5" cy="24.5" rx="9.8" ry="12.2" fill="#E0F2FE" stroke="#0369A1" strokeWidth="2.5" />
      <ellipse cx="26.5" cy="24.5" rx="6.2" ry="8.4" fill="#38BDF8" stroke="#075985" strokeWidth="1.6" />
      <ellipse cx="26.5" cy="24.5" rx="3" ry="4.5" fill="#FFFBEB" />
      {/* Incoming golden spark + swift trail */}
      <path d="M9.5 24.5H19" stroke="#FDE68A" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M16.2 19.5L21.8 24.5L16.2 29.5" stroke="#FFFBEB" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M11.5 16L12.7 18.7L15.4 19.9L12.7 21.1L11.5 23.8L10.3 21.1L7.6 19.9L10.3 18.7L11.5 16Z" fill="#FDE047" stroke="#B45309" strokeWidth="1.2" strokeLinejoin="round" />
    </svg>
  );
}

export function StartJourneyModal({
  journeys,
  localPlayerId,
  defaultHeroName,
  busy,
  statusMessage,
  onClose,
  onPlaySolo,
  onCreateCrew,
  onJoinCrew,
  onOpenJourney,
  onDeleteJourney,
}: StartJourneyModalProps) {
  const [step, setStep] = useState<ModeStep>('pick');
  const [soloName, setSoloName] = useState('My Journey');
  const [privateOffline, setPrivateOffline] = useState(false);
  const [crewName, setCrewName] = useState(`${defaultHeroName}'s Crew`);
  const [joinInput, setJoinInput] = useState('');
  const [managing, setManaging] = useState(false);
  const [showAll, setShowAll] = useState(false);

  const visible = showAll ? journeys : journeys.slice(0, MAX_PILLS);
  const hiddenCount = Math.max(0, journeys.length - MAX_PILLS);

  const handleBack = () => {
    if (step === 'scan') setStep('join');
    else if (step === 'pick') onClose();
    else setStep('pick');
  };

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text && text.trim()) setJoinInput(text.trim());
    } catch {
      // Clipboard permission denied — user can paste manually
    }
  };

  const modalTitle =
    step === 'pick'
      ? 'Start a Journey'
      : step === 'solo'
        ? 'Play Solo'
        : step === 'crew'
          ? 'Start a Crew'
          : step === 'scan'
            ? 'Scan Crew QR'
            : 'Join a Crew';

  return (
    <div
      className="journey-modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="storybook-mode-modal" role="dialog" aria-modal="true" aria-label={modalTitle}>
        <div className="storybook-mode-topbar">
          <BackButton onClick={handleBack} />
          <h3 className="storybook-mode-title">{modalTitle}</h3>
          <span className="storybook-topbar-spacer" aria-hidden="true" />
        </div>

        {step === 'pick' ? (
          <>
            <div className="adventure-tile-row">
              <button
                type="button"
                className="adventure-tile tile-solo"
                onClick={() => setStep('solo')}
              >
                <SoloEmblem />
                <strong className="adventure-tile-title">Play Solo</strong>
                <span className="adventure-tile-tag">Explore solo</span>
              </button>

              <button
                type="button"
                className="adventure-tile tile-crew"
                onClick={() => setStep('crew')}
              >
                <CrewEmblem />
                <strong className="adventure-tile-title">Start a Crew</strong>
                <span className="adventure-tile-tag">Host 2–5 friends</span>
              </button>

              <button
                type="button"
                className="adventure-tile tile-join"
                onClick={() => setStep('join')}
              >
                <JoinEmblem />
                <strong className="adventure-tile-title">Join a Crew</strong>
                <span className="adventure-tile-tag">Enter friend&apos;s link</span>
              </button>
            </div>

            {statusMessage && <div className="journey-status-banner">{statusMessage}</div>}

            {journeys.length > 0 && (
              <div className="saved-pills-section">
                <div className="saved-pills-head">
                  <span className="saved-pills-label">Continue</span>
                  <button
                    type="button"
                    className="saved-pills-edit"
                    onClick={() => setManaging((v) => !v)}
                  >
                    {managing ? 'Done' : 'Manage'}
                  </button>
                </div>
                <div className="saved-pills-wrap">
                  {visible.map((j) => {
                    const isHost = j.hostPlayerId === localPlayerId;
                    return (
                      <div key={j.id} className="saved-journey-pill">
                        <button
                          type="button"
                          className="saved-journey-pill-btn"
                          onClick={() => {
                            if (!managing) onOpenJourney(j);
                          }}
                        >
                          {isHost ? (
                            <Crown size={12} className="pill-host-icon" />
                          ) : (
                            <Compass size={12} className="pill-crew-icon" />
                          )}
                          <span className="saved-journey-pill-name">{j.name}</span>
                        </button>
                        {managing && (
                          <button
                            type="button"
                            className="saved-journey-pill-del"
                            aria-label={`Delete ${j.name}`}
                            onClick={() => onDeleteJourney(j.id)}
                          >
                            <X size={11} />
                          </button>
                        )}
                      </div>
                    );
                  })}
                  {hiddenCount > 0 && (
                    <button
                      type="button"
                      className="saved-more-pill"
                      onClick={() => setShowAll((v) => !v)}
                    >
                      {showAll ? (
                        <>Less <ChevronUp size={12} /></>
                      ) : (
                        <>More ({hiddenCount}) <ChevronDown size={12} /></>
                      )}
                    </button>
                  )}
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="step2-focus-panel">
            {step === 'solo' && (
              <>
                <SoloEmblem />
                <div className="step2-heading">Name Your Adventure</div>
                <input
                  className="step2-chunky-input"
                  maxLength={32}
                  value={soloName}
                  placeholder="My Journey"
                  onChange={(e) => setSoloName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') onPlaySolo(soloName.trim() || 'My Journey', privateOffline);
                  }}
                />
                <div className="step2-pill-switch" role="group" aria-label="Room Visibility">
                  <button
                    type="button"
                    className={`step2-switch-opt ${!privateOffline ? 'active' : ''}`}
                    onClick={() => setPrivateOffline(false)}
                  >
                    Open for invite
                  </button>
                  <button
                    type="button"
                    className={`step2-switch-opt ${privateOffline ? 'active' : ''}`}
                    onClick={() => setPrivateOffline(true)}
                  >
                    Private offline
                  </button>
                </div>
                <button
                  type="button"
                  className="step2-cta-btn gold"
                  disabled={busy}
                  onClick={() => onPlaySolo(soloName.trim() || 'My Journey', privateOffline)}
                >
                  Launch Adventure →
                </button>
              </>
            )}

            {step === 'crew' && (
              <>
                <CrewEmblem />
                <div className="step2-heading">Name Your Crew World</div>
                <input
                  className="step2-chunky-input"
                  maxLength={32}
                  value={crewName}
                  placeholder="Solterra Crew"
                  onChange={(e) => setCrewName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') onCreateCrew(crewName.trim() || `${defaultHeroName}'s Crew`);
                  }}
                />
                <button
                  type="button"
                  className="step2-cta-btn emerald"
                  disabled={busy}
                  onClick={() => onCreateCrew(crewName.trim() || `${defaultHeroName}'s Crew`)}
                >
                  Open Crew Room →
                </button>
              </>
            )}

            {step === 'join' && (
              <>
                <JoinEmblem />
                <div className="step2-heading">Join a Friend&apos;s World</div>
                <div className="step2-paste-row">
                  <input
                    className="step2-chunky-input"
                    value={joinInput}
                    placeholder="Paste ?room=... link or code"
                    onChange={(e) => setJoinInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') onJoinCrew(joinInput);
                    }}
                  />
                  <button
                    type="button"
                    className="step2-paste-btn"
                    onClick={() => void handlePaste()}
                  >
                    <ClipboardPaste size={15} />
                    <span>Paste</span>
                  </button>
                </div>
                <div className="step2-join-actions">
                  <button
                    type="button"
                    className="step2-scan-btn"
                    disabled={busy}
                    onClick={() => setStep('scan')}
                  >
                    <QrCode size={16} />
                    <span>Scan QR</span>
                  </button>
                  <button
                    type="button"
                    className="step2-cta-btn sky"
                    disabled={busy}
                    onClick={() => onJoinCrew(joinInput)}
                  >
                    {busy ? 'Hopping In…' : 'Hop In →'}
                  </button>
                </div>
              </>
            )}

            {step === 'scan' && (
              <QrScannerView
                onCancel={() => setStep('join')}
                onScan={(raw) => {
                  setJoinInput(raw);
                  setStep('join');
                  onJoinCrew(raw);
                }}
              />
            )}

            {statusMessage && <div className="journey-status-banner">{statusMessage}</div>}
          </div>
        )}
      </div>
    </div>
  );
}
