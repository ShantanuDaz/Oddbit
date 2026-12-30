import { useState } from 'react';
import { Hand, PartyPopper, RotateCw, Smile } from 'lucide-react';
import { EventBus } from '../../core/EventBus';
import type { EmoteKind } from '../../state/useGameStore';

export function EmotePill() {
  const [open, setOpen] = useState(false);

  const send = (emote: EmoteKind) => {
    EventBus.emit('EMOTE_TRIGGER', { emote });
    setOpen(false);
  };

  return (
    <div className={`hud-emote-wrap ${open ? 'open' : ''}`}>
      {open && (
        <div className="hud-emote-tray" role="group" aria-label="Quick Emotes">
          <button
            type="button"
            className="hud-emote-item"
            title="Wave (F1)"
            aria-label="Wave"
            onClick={(e) => { e.currentTarget.blur(); send('wave'); }}
          >
            <Hand size={14} />
          </button>
          <button
            type="button"
            className="hud-emote-item"
            title="Cheer (F2)"
            aria-label="Cheer"
            onClick={(e) => { e.currentTarget.blur(); send('cheer'); }}
          >
            <PartyPopper size={14} />
          </button>
          <button
            type="button"
            className="hud-emote-item"
            title="Spin (F3)"
            aria-label="Spin"
            onClick={(e) => { e.currentTarget.blur(); send('spin'); }}
          >
            <RotateCw size={14} />
          </button>
        </div>
      )}
      <button
        type="button"
        className="hud-circle-btn hud-emote-toggle"
        title="Emotes (F1–F3)"
        aria-label="Toggle Emotes"
        aria-expanded={open}
        onClick={(e) => { e.currentTarget.blur(); setOpen((v) => !v); }}
      >
        <Smile size={16} />
      </button>
    </div>
  );
}
