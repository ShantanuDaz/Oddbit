import { useState } from 'react';
import {
  Check,
  Copy,
  Crown,
  Eye,
  LogOut,
  Play,
  QrCode,
  RotateCcw,
  Settings,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { buildInviteUrl } from '../../network/CoopProtocol';
import { useGameStore } from '../../state/useGameStore';
import { SettingsDrawer } from '../SettingsDrawer';
import { BackButton } from '../common/BackButton';
import { CrewQrCode } from '../common/CrewQrCode';

interface PauseOverlayProps {
  fps: number;
  cameraMode: 'third_person' | 'first_person';
  audioVolume: number;
  audioMuted: boolean;
  settingsOpen: boolean;
  onResume: () => void;
  onToggleSettings: () => void;
  onCloseSettings: () => void;
  onToggleCamera: () => void;
  onRestart: () => void;
  onReturnToLobby: () => void;
  onToggleMute: () => void;
  onVolumeChange: (nextVolume: number) => void;
  onProfileChanged: () => void;
}

const CONTROL_ITEMS = [
  { key: 'WASD', label: 'Move' },
  { key: 'Space', label: 'Jump / Hold to Fly' },
  { key: 'Shift', label: 'Dash / Jet Surge' },
  { key: '1 / 2 / Q', label: 'Gun / Sword' },
  { key: 'F1–F3', label: 'Wave / Cheer / Spin' },
  { key: 'E', label: 'Interact' },
  { key: 'V', label: '1st / 3rd Camera' },
  { key: 'M', label: 'Planet Map' },
];

export function PauseOverlay({
  fps,
  cameraMode,
  audioVolume,
  audioMuted,
  settingsOpen,
  onResume,
  onToggleSettings,
  onCloseSettings,
  onToggleCamera,
  onRestart,
  onReturnToLobby,
  onToggleMute,
  onVolumeChange,
  onProfileChanged,
}: PauseOverlayProps) {
  const [copied, setCopied] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const activeJourney = useGameStore((s) => s.activeJourney);
  const coopPeers = useGameStore((s) => s.coopPeers);
  const coopIsHost = useGameStore((s) => s.coopIsHost);
  const heroDisplayName = useGameStore((s) => s.heroAppearance.displayName);

  const handleCopyInvite = () => {
    if (!activeJourney) return;
    void navigator.clipboard?.writeText(buildInviteUrl(activeJourney.id));
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="lobby-overlay pause-overlay">
      {settingsOpen ? (
        <SettingsDrawer
          onClose={onCloseSettings}
          onProfileChanged={onProfileChanged}
        />
      ) : (
      <div className="pause-card">
        <div className="storybook-mode-topbar" style={{ marginBottom: 6 }}>
          <BackButton onClick={onResume} ariaLabel="Resume Game" />
          <h2 className="pause-title" style={{ margin: 0 }}>PAUSED</h2>
          <span className="storybook-topbar-spacer" style={{ textAlign: 'right' }}>
            {import.meta.env.DEV && <span className="pause-fps-badge">{fps} FPS</span>}
          </span>
        </div>

        <div className="pause-primary-actions">
          <button type="button" className="lobby-pill-btn primary pause-big-btn" onClick={onResume}>
            <Play size={16} />
            Continue
          </button>
          <button type="button" className="lobby-pill-btn pause-big-btn" onClick={onToggleSettings}>
            <Settings size={16} />
            Settings
          </button>
        </div>

        {activeJourney && (
          <div className="pause-crew-card">
            <div className="pause-crew-head">
              <span className="pause-crew-title">
                <Users size={14} /> {activeJourney.name} ({1 + coopPeers.length}/5)
              </span>
              {!activeJourney.privateOffline && (
                <div className="pause-invite-actions">
                  <button
                    type="button"
                    className={`pause-invite-btn secondary ${showQr ? 'active' : ''}`}
                    onClick={() => setShowQr((v) => !v)}
                    aria-label="Toggle invite QR code"
                  >
                    <QrCode size={13} />
                    QR
                  </button>
                  <button type="button" className="pause-invite-btn" onClick={handleCopyInvite}>
                    {copied ? <Check size={13} /> : <Copy size={13} />}
                    {copied ? 'Copied!' : 'Copy Link'}
                  </button>
                </div>
              )}
            </div>
            {showQr && !activeJourney.privateOffline && (
              <div className="pause-qr-wrap">
                <CrewQrCode value={buildInviteUrl(activeJourney.id)} size={140} label={`QR code to join ${activeJourney.name}`} />
                <span className="crew-qr-caption">Friends can scan to drop in</span>
              </div>
            )}
            <div className="pause-crew-pills">
              <span className="pause-peer-chip">
                {coopIsHost && <Crown size={11} />} {heroDisplayName} (You)
              </span>
              {coopPeers.map((peer) => (
                <span key={peer.playerId} className="pause-peer-chip">
                  {peer.isHost && <Crown size={11} />} {peer.displayName}
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="pause-audio-row">
          <button
            type="button"
            className="pause-mute-btn"
            onClick={onToggleMute}
            aria-label={audioMuted ? 'Unmute Audio' : 'Mute Audio'}
          >
            {audioMuted || audioVolume === 0 ? <VolumeX size={16} /> : <Volume2 size={16} />}
            <span>{audioMuted || audioVolume === 0 ? 'Muted' : `${Math.round(audioVolume * 100)}%`}</span>
          </button>
          <input
            type="range"
            min={0}
            max={100}
            value={audioMuted ? 0 : Math.round(audioVolume * 100)}
            className="volume-slider pause-volume-slider"
            aria-label="Master Volume"
            onChange={(e) => onVolumeChange(Number(e.target.value) / 100)}
          />
        </div>

        <div className="pause-utility-grid pause-utility-two">
          <button type="button" className="pause-util-btn" onClick={onToggleCamera}>
            <Eye size={15} />
            <span>{cameraMode === 'first_person' ? '1st Person' : '3rd Person'}</span>
          </button>
          <button type="button" className="pause-util-btn" onClick={onRestart}>
            <RotateCcw size={15} />
            <span>Reset Pos</span>
          </button>
        </div>

        <div className="pause-controls-card">
          <div className="pause-controls-title">Controls</div>
          <div className="pause-controls-grid">
            {CONTROL_ITEMS.map((item) => (
              <div key={item.key} className="pause-control-item">
                <kbd>{item.key}</kbd>
                <span>{item.label}</span>
              </div>
            ))}
          </div>
        </div>

        <button type="button" className="pause-quit-btn" onClick={onReturnToLobby}>
          <LogOut size={15} />
          <span>Quit Game</span>
        </button>

        {import.meta.env.DEV && (
          <button
            type="button"
            className="pause-catalog-link"
            onClick={() => {
              const url = new URL(window.location.href);
              url.searchParams.set('catalog', '1');
              window.location.href = url.toString();
            }}
          >
            Open 3D Asset Catalog
          </button>
        )}
      </div>
      )}
    </div>
  );
}
