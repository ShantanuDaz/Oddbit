import { Play, Settings } from 'lucide-react';
import { SettingsDrawer } from '../SettingsDrawer';

interface PauseOverlayProps {
  fps: number;
  settingsOpen: boolean;
  onResume: () => void;
  onToggleSettings: () => void;
  onCloseSettings: () => void;
  onProfileChanged: () => void;
}

/**
 * Pause modal overlay with resume, settings drawer, and dev FPS / Asset Catalog shortcuts.
 */
export function PauseOverlay({
  fps,
  settingsOpen,
  onResume,
  onToggleSettings,
  onCloseSettings,
  onProfileChanged,
}: PauseOverlayProps) {
  return (
    <div className="lobby-overlay pause-overlay">
      <div className="lobby-sky-header">
        <h2 className="lobby-title" style={{ fontSize: 'clamp(28px, 4vw, 40px)' }}>
          PAUSED
        </h2>
        <div className="lobby-actions">
          <button
            type="button"
            className="lobby-pill-btn primary"
            onClick={onResume}
          >
            <Play size={15} />
            Continue
          </button>
          <button
            type="button"
            className="lobby-pill-btn"
            onClick={onToggleSettings}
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

      {settingsOpen && (
        <SettingsDrawer
          onClose={onCloseSettings}
          onProfileChanged={onProfileChanged}
        />
      )}
    </div>
  );
}
