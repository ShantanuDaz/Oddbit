import { useState } from 'react';
import {
  Check,
  Dices,
  Eye,
  RotateCcw,
  Scissors,
  Shirt,
  Sparkles,
  User,
} from 'lucide-react';
import { SoundSynth } from '../audio/SoundSynth';
import {
  ACCENT_SWATCHES,
  ACCESSORY_OPTIONS,
  BODY_STYLES,
  DEFAULT_HERO_APPEARANCE,
  EYE_STYLES,
  EYE_SWATCHES,
  HAIR_STYLES,
  HAIR_SWATCHES,
  LEATHER_SWATCHES,
  OUTFIT_STYLES,
  SKIN_SWATCHES,
  TUNIC_SWATCHES,
  randomizeAppearance,
  type HeroAppearance,
} from '../entities/hero/HeroAppearance';
import { useGameStore } from '../state/useGameStore';
import { BackButton } from './common/BackButton';
import {
  CharacterPreviewCanvas,
  type PreviewPose,
  type PreviewZoom,
} from './CharacterPreviewCanvas';
import '../styles/studio.css';

type StudioTab = 'body' | 'hair' | 'face' | 'outfit' | 'gear';

interface CharacterStudioModalProps {
  onClose: () => void;
  onSaved?: () => void;
}

const STUDIO_CHIME = new SoundSynth();

export function CharacterStudioModal({ onClose, onSaved }: CharacterStudioModalProps) {
  const storedAppearance = useGameStore((s) => s.heroAppearance);
  const setHeroAppearance = useGameStore((s) => s.setHeroAppearance);

  const [draft, setDraft] = useState<HeroAppearance>(() => ({ ...storedAppearance }));
  const [tab, setTab] = useState<StudioTab>('body');
  const [pose, setPose] = useState<PreviewPose>('idle');
  const [zoom, setZoom] = useState<PreviewZoom>('full');

  const update = (patch: Partial<HeroAppearance>) => {
    setDraft((prev) => ({ ...prev, ...patch }));
  };

  const handleSave = () => {
    setHeroAppearance(draft);
    STUDIO_CHIME.unlock();
    STUDIO_CHIME.playOnboardingChime(4);
    onSaved?.();
    onClose();
  };

  return (
    <div className="studio-backdrop" role="dialog" aria-modal="true" aria-label="Character Studio">
      <div className="studio-modal">
        {/* Header */}
        <header className="studio-header">
          <div className="studio-title-wrap" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <BackButton onClick={onClose} />
            <h2 className="studio-title">Character Studio</h2>
          </div>
          <div className="studio-header-actions">
            <input
              type="text"
              className="studio-name-input"
              maxLength={18}
              value={draft.displayName}
              placeholder="Hero Name"
              aria-label="Hero Name"
              onChange={(e) => update({ displayName: e.target.value })}
            />
            <button
              type="button"
              className="studio-chip-btn"
              onClick={() => setDraft(randomizeAppearance(draft.displayName))}
            >
              <Dices size={15} />
              Randomize
            </button>
            <button
              type="button"
              className="studio-chip-btn"
              onClick={() => setDraft({ ...DEFAULT_HERO_APPEARANCE })}
            >
              <RotateCcw size={14} />
              Reset
            </button>
          </div>
        </header>

        {/* Responsive Split Body */}
        <div className="studio-body">
          {/* Left: 3D Turntable Preview */}
          <div className="studio-preview-pane">
            <span className="studio-name-badge">{draft.displayName || 'Traveler'}</span>
            <div className="studio-zoom-toggle" role="group" aria-label="Camera Zoom">
              <button
                type="button"
                className={`studio-zoom-btn ${zoom === 'full' ? 'active' : ''}`}
                onClick={() => setZoom('full')}
              >
                Full
              </button>
              <button
                type="button"
                className={`studio-zoom-btn ${zoom === 'face' ? 'active' : ''}`}
                onClick={() => setZoom('face')}
              >
                Face
              </button>
            </div>

            <CharacterPreviewCanvas appearance={draft} pose={pose} zoom={zoom} />

            <div className="studio-preview-controls" role="group" aria-label="Preview Pose">
              {(['idle', 'run', 'wave', 'jetpack'] as PreviewPose[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  className={`studio-pose-btn ${pose === p ? 'active' : ''}`}
                  onClick={() => setPose(p)}
                >
                  {p === 'idle' ? 'Idle' : p === 'run' ? 'Run' : p === 'wave' ? 'Wave' : 'Jetpack'}
                </button>
              ))}
            </div>
          </div>

          {/* Right: Customization Panel */}
          <div className="studio-editor-pane">
            <nav className="studio-tabs" aria-label="Customization Categories">
              <button
                type="button"
                className={`studio-tab ${tab === 'body' ? 'active' : ''}`}
                onClick={() => { setTab('body'); setZoom('full'); }}
              >
                <User size={15} /> Body
              </button>
              <button
                type="button"
                className={`studio-tab ${tab === 'hair' ? 'active' : ''}`}
                onClick={() => { setTab('hair'); setZoom('face'); }}
              >
                <Scissors size={15} /> Hair
              </button>
              <button
                type="button"
                className={`studio-tab ${tab === 'face' ? 'active' : ''}`}
                onClick={() => { setTab('face'); setZoom('face'); }}
              >
                <Eye size={15} /> Face
              </button>
              <button
                type="button"
                className={`studio-tab ${tab === 'outfit' ? 'active' : ''}`}
                onClick={() => { setTab('outfit'); setZoom('full'); }}
              >
                <Shirt size={15} /> Outfit
              </button>
              <button
                type="button"
                className={`studio-tab ${tab === 'gear' ? 'active' : ''}`}
                onClick={() => { setTab('gear'); setZoom('full'); }}
              >
                <Sparkles size={15} /> Gear
              </button>
            </nav>

            {tab === 'body' && (
              <>
                <div className="studio-section">
                  <span className="studio-label">Body Frame</span>
                  <div className="studio-card-grid">
                    {BODY_STYLES.map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        className={`studio-option-card ${draft.bodyStyle === b.id ? 'active' : ''}`}
                        onClick={() => update({ bodyStyle: b.id })}
                      >
                        <strong>{b.label}</strong>
                        <span>{b.desc}</span>
                      </button>
                    ))}
                  </div>
                </div>
                <div className="studio-section">
                  <span className="studio-label">Skin Tone</span>
                  <div className="studio-swatch-row">
                    {SKIN_SWATCHES.map((c) => (
                      <button
                        key={c}
                        type="button"
                        className={`studio-swatch ${draft.skinColor === c ? 'active' : ''}`}
                        style={{ backgroundColor: c }}
                        aria-label={`Skin tone ${c}`}
                        onClick={() => update({ skinColor: c })}
                      />
                    ))}
                  </div>
                </div>
              </>
            )}

            {tab === 'hair' && (
              <>
                <div className="studio-section">
                  <span className="studio-label">Hair Style</span>
                  <div className="studio-card-grid">
                    {HAIR_STYLES.map((h) => (
                      <button
                        key={h.id}
                        type="button"
                        className={`studio-option-card ${draft.hairStyle === h.id ? 'active' : ''}`}
                        onClick={() => update({ hairStyle: h.id })}
                      >
                        <strong>{h.label}</strong>
                      </button>
                    ))}
                  </div>
                </div>
                <div className="studio-section">
                  <span className="studio-label">Hair Color</span>
                  <div className="studio-swatch-row">
                    {HAIR_SWATCHES.map((c) => (
                      <button
                        key={c}
                        type="button"
                        className={`studio-swatch ${draft.hairColor === c ? 'active' : ''}`}
                        style={{ backgroundColor: c }}
                        aria-label={`Hair color ${c}`}
                        onClick={() => update({ hairColor: c })}
                      />
                    ))}
                  </div>
                </div>
              </>
            )}

            {tab === 'face' && (
              <>
                <div className="studio-section">
                  <span className="studio-label">Eye Style</span>
                  <div className="studio-card-grid">
                    {EYE_STYLES.map((e) => (
                      <button
                        key={e.id}
                        type="button"
                        className={`studio-option-card ${draft.eyeStyle === e.id ? 'active' : ''}`}
                        onClick={() => update({ eyeStyle: e.id })}
                      >
                        <strong>{e.label}</strong>
                        <span>{e.desc}</span>
                      </button>
                    ))}
                  </div>
                </div>
                <div className="studio-section">
                  <span className="studio-label">Eye Color</span>
                  <div className="studio-swatch-row">
                    {EYE_SWATCHES.map((c) => (
                      <button
                        key={c}
                        type="button"
                        className={`studio-swatch ${draft.eyeColor === c ? 'active' : ''}`}
                        style={{ backgroundColor: c }}
                        aria-label={`Eye color ${c}`}
                        onClick={() => update({ eyeColor: c })}
                      />
                    ))}
                  </div>
                </div>
                <div className="studio-section">
                  <span className="studio-label">Expression Accents</span>
                  <div className="studio-toggle-row">
                    <button
                      type="button"
                      className={`studio-toggle-chip ${draft.blush ? 'active' : ''}`}
                      onClick={() => update({ blush: !draft.blush })}
                    >
                      Rosy Blush {draft.blush ? '✓' : ''}
                    </button>
                    <button
                      type="button"
                      className={`studio-toggle-chip ${draft.freckles ? 'active' : ''}`}
                      onClick={() => update({ freckles: !draft.freckles })}
                    >
                      Freckles {draft.freckles ? '✓' : ''}
                    </button>
                  </div>
                </div>
              </>
            )}

            {tab === 'outfit' && (
              <>
                <div className="studio-section">
                  <span className="studio-label">Outfit Style</span>
                  <div className="studio-card-grid">
                    {OUTFIT_STYLES.map((o) => (
                      <button
                        key={o.id}
                        type="button"
                        className={`studio-option-card ${draft.outfitStyle === o.id ? 'active' : ''}`}
                        onClick={() => update({ outfitStyle: o.id })}
                      >
                        <strong>{o.label}</strong>
                        <span>{o.desc}</span>
                      </button>
                    ))}
                  </div>
                </div>
                <div className="studio-section">
                  <span className="studio-label">Tunic Color</span>
                  <div className="studio-swatch-row">
                    {TUNIC_SWATCHES.map((c) => (
                      <button
                        key={c}
                        type="button"
                        className={`studio-swatch ${draft.tunicColor === c ? 'active' : ''}`}
                        style={{ backgroundColor: c }}
                        aria-label={`Tunic color ${c}`}
                        onClick={() => update({ tunicColor: c })}
                      />
                    ))}
                  </div>
                </div>
                <div className="studio-section">
                  <span className="studio-label">Accent Trim</span>
                  <div className="studio-swatch-row">
                    {ACCENT_SWATCHES.map((c) => (
                      <button
                        key={c}
                        type="button"
                        className={`studio-swatch ${draft.accentColor === c ? 'active' : ''}`}
                        style={{ backgroundColor: c }}
                        aria-label={`Accent color ${c}`}
                        onClick={() => update({ accentColor: c })}
                      />
                    ))}
                  </div>
                </div>
                <div className="studio-section">
                  <span className="studio-label">Pants Color</span>
                  <div className="studio-swatch-row">
                    {LEATHER_SWATCHES.map((c) => (
                      <button
                        key={c}
                        type="button"
                        className={`studio-swatch ${draft.pantsColor === c ? 'active' : ''}`}
                        style={{ backgroundColor: c }}
                        aria-label={`Pants color ${c}`}
                        onClick={() => update({ pantsColor: c })}
                      />
                    ))}
                  </div>
                </div>
                <div className="studio-section">
                  <span className="studio-label">Boot Leather</span>
                  <div className="studio-swatch-row">
                    {LEATHER_SWATCHES.map((c) => (
                      <button
                        key={c}
                        type="button"
                        className={`studio-swatch ${draft.bootColor === c ? 'active' : ''}`}
                        style={{ backgroundColor: c }}
                        aria-label={`Boot color ${c}`}
                        onClick={() => update({ bootColor: c })}
                      />
                    ))}
                  </div>
                </div>
              </>
            )}

            {tab === 'gear' && (
              <div className="studio-section">
                <span className="studio-label">Accessories</span>
                <div className="studio-card-grid">
                  {ACCESSORY_OPTIONS.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      className={`studio-option-card ${draft.accessory === a.id ? 'active' : ''}`}
                      onClick={() => update({ accessory: a.id })}
                    >
                      <strong>{a.label}</strong>
                      <span>{a.desc}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer CTA */}
        <footer className="studio-footer">
          <button type="button" className="studio-btn-cancel" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="studio-btn-save" onClick={handleSave}>
            <Check size={16} strokeWidth={3} />
            Save Hero
          </button>
        </footer>
      </div>
    </div>
  );
}
