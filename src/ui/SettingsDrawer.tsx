import { useState } from 'react';
import { Box, Smartphone, Trash2, Volume2, VolumeX } from 'lucide-react';
import { COOP_CLOAK_ACCENTS } from '../core/Palette';
import type { HoodStyle, TouchControlMode } from '../storage/OddbitDB';
import { useGameStore } from '../state/useGameStore';
import { BackButton } from './common/BackButton';

const HOOD_STYLES: Array<{ id: HoodStyle; label: string }> = [
  { id: 'pointed', label: 'Pointed' },
  { id: 'crown', label: 'Sun Hat' },
  { id: 'cowl', label: 'Goggles' },
];

const TOUCH_OPTIONS: Array<{ id: TouchControlMode; label: string }> = [
  { id: 'auto', label: 'Auto' },
  { id: 'always', label: 'Mobile' },
  { id: 'desktop', label: 'Desktop' },
];

interface SettingsDrawerProps {
  onClose: () => void;
  onProfileChanged?: () => void;
}

/**
 * Compact scrollable in-world Settings & Traveler Customizer drawer
 * shared between the Live 3D Lobby and the in-game Pause overlay.
 */
export function SettingsDrawer({ onClose, onProfileChanged }: SettingsDrawerProps) {
  const profile = useGameStore((s) => s.profile);
  const updateProfile = useGameStore((s) => s.updateProfile);
  const wipeAllSaves = useGameStore((s) => s.wipeAllSaves);
  const [confirmWipe, setConfirmWipe] = useState(false);

  return (
    <div className="lobby-drawer">
      <div className="storybook-mode-topbar" style={{ marginBottom: 6 }}>
        <BackButton onClick={onClose} />
        <span className="storybook-mode-title" style={{ fontSize: 15 }}>Settings &amp; Traveler</span>
        <span className="storybook-topbar-spacer" aria-hidden="true" />
      </div>

      <div className="lobby-section-label">Traveler</div>
      <input
        className="lobby-input"
        value={profile.name}
        maxLength={18}
        placeholder="Traveler Name"
        onChange={(e) => {
          void updateProfile({ name: e.target.value }).then(() => onProfileChanged?.());
        }}
      />

      <div className="lobby-swatch-row">
        {COOP_CLOAK_ACCENTS.map((hex) => (
          <button
            key={hex}
            type="button"
            className={`lobby-swatch ${profile.cloakColor === hex ? 'active' : ''}`}
            style={{ backgroundColor: hex }}
            onClick={() => {
              void updateProfile({ cloakColor: hex }).then(() => onProfileChanged?.());
            }}
          />
        ))}
      </div>

      <div className="lobby-hood-row">
        {HOOD_STYLES.map((h) => (
          <button
            key={h.id}
            type="button"
            className={`lobby-pill-btn ${profile.hoodStyle === h.id ? 'primary' : ''}`}
            onClick={() => {
              void updateProfile({ hoodStyle: h.id }).then(() => onProfileChanged?.());
            }}
          >
            {h.label}
          </button>
        ))}
      </div>

      <div className="lobby-section-label" style={{ marginTop: 4 }}>
        Game Settings
      </div>

      <div className="lobby-setting-row">
        <span>Sound &amp; Ambience</span>
        <button
          type="button"
          className={`lobby-pill-btn ${!profile.audioMuted ? 'primary' : ''}`}
          onClick={() => {
            void updateProfile({ audioMuted: !profile.audioMuted }).then(() =>
              onProfileChanged?.()
            );
          }}
        >
          {profile.audioMuted ? <VolumeX size={14} /> : <Volume2 size={14} />}
          {profile.audioMuted ? 'Muted' : 'Enabled'}
        </button>
      </div>

      <div className="lobby-setting-row">
        <span>Volume ({Math.round((profile.audioVolume ?? 0.7) * 100)}%)</span>
        <input
          type="range"
          min={0}
          max={100}
          value={profile.audioMuted ? 0 : Math.round((profile.audioVolume ?? 0.7) * 100)}
          className="volume-slider"
          aria-label="Master Volume"
          onChange={(e) => {
            const nextVol = Number(e.target.value) / 100;
            void updateProfile({
              audioVolume: nextVol,
              audioMuted: nextVol === 0,
            }).then(() => onProfileChanged?.());
          }}
        />
      </div>

      <div className="lobby-setting-row">
        <span>
          <Smartphone size={13} style={{ display: 'inline', marginRight: 5 }} />
          Controls
        </span>
        <div className="lobby-setting-chips">
          {TOUCH_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              className={`lobby-pill-btn ${profile.touchMode === opt.id ? 'primary' : ''}`}
              onClick={() => void updateProfile({ touchMode: opt.id })}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="lobby-setting-row">
        <span>Resolution</span>
        <button
          type="button"
          className={`lobby-pill-btn ${profile.highQuality ? 'primary' : ''}`}
          onClick={() => void updateProfile({ highQuality: !profile.highQuality })}
        >
          {profile.highQuality ? 'Crisp' : 'Performance'}
        </button>
      </div>

      <div className="lobby-setting-row">
        <span>3D Asset Catalog</span>
        <button
          type="button"
          className="lobby-pill-btn"
          onClick={() => {
            const url = new URL(window.location.href);
            url.searchParams.set('catalog', '1');
            window.location.href = url.toString();
          }}
        >
          <Box size={13} />
          Assets
        </button>
      </div>

      <div className="lobby-setting-row">
        <span>Saved Progress</span>
        {!confirmWipe ? (
          <button
            type="button"
            className="lobby-pill-btn"
            onClick={() => setConfirmWipe(true)}
          >
            <Trash2 size={13} />
            Reset
          </button>
        ) : (
          <div className="lobby-setting-chips">
            <button
              type="button"
              className="lobby-pill-btn primary"
              onClick={() => {
                void wipeAllSaves().then(() => {
                  setConfirmWipe(false);
                  onProfileChanged?.();
                });
              }}
            >
              Confirm
            </button>
            <button
              type="button"
              className="lobby-pill-btn"
              onClick={() => setConfirmWipe(false)}
            >
              Cancel
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
