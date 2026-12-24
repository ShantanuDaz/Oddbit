import {
  Eye,
  Home,
  Play,
  RotateCcw,
  Settings,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { SettingsDrawer } from '../SettingsDrawer';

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
  { key: 'E', label: 'Interact' },
  { key: 'V', label: '1st / 3rd Camera' },
  { key: 'T', label: 'Time of Day' },
  { key: 'M', label: 'Planet Map' },
];

/**
 * Stylized Pause menu hosting all utility controls moved out of the gameplay HUD:
 * Volume/Mute, Camera Toggle, Reset Position, Return to Lobby, and Controls Card.
 */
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
  return (
    <div className="lobby-overlay pause-overlay">
      <div className="pause-card">
        <div className="pause-header">
          <h2 className="pause-title">PAUSED</h2>
          {import.meta.env.DEV && <span className="pause-fps-badge">{fps} FPS</span>}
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

        {/* Audio control moved out of top HUD */}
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

        {/* Utility actions moved out of top HUD */}
        <div className="pause-utility-grid">
          <button type="button" className="pause-util-btn" onClick={onToggleCamera}>
            <Eye size={15} />
            <span>{cameraMode === 'first_person' ? '1st Person' : '3rd Person'}</span>
          </button>
          <button type="button" className="pause-util-btn" onClick={onRestart}>
            <RotateCcw size={15} />
            <span>Reset Pos</span>
          </button>
          <button type="button" className="pause-util-btn" onClick={onReturnToLobby}>
            <Home size={15} />
            <span>Lobby</span>
          </button>
        </div>

        {/* Clean Controls Card */}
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

      {settingsOpen && (
        <SettingsDrawer
          onClose={onCloseSettings}
          onProfileChanged={onProfileChanged}
        />
      )}
    </div>
  );
}
