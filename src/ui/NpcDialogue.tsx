import { useState } from 'react';
import { Rocket } from 'lucide-react';
import type { NpcActionDef } from '../core/types';
import { BackButton } from './common/BackButton';

interface NpcDialogueProps {
  name: string;
  role: string;
  lines: string[];
  actions?: NpcActionDef[];
  onAction: (action: NpcActionDef) => void;
  onClose: () => void;
}

/**
 * Clean glassmorphic dialogue card when talking to an NPC (press E near them).
 */
export function NpcDialogue({ name, role, lines, actions, onAction, onClose }: NpcDialogueProps) {
  const [lineIndex, setLineIndex] = useState(0);
  const isLast = lineIndex >= lines.length - 1;

  return (
    <div
      style={{
        position: 'fixed',
        left: '50%',
        bottom: 'max(16px, env(safe-area-inset-bottom))',
        transform: 'translateX(-50%)',
        zIndex: 70,
        width: 'min(94vw, 560px)',
        maxHeight: 'calc(100dvh - 76px)',
        overflowY: 'auto',
        borderRadius: 18,
        padding: '14px 16px',
        background: 'rgba(18, 26, 34, 0.92)',
        border: '1px solid rgba(46, 230, 214, 0.35)',
        boxShadow: '0 16px 40px rgba(0, 0, 0, 0.42)',
        backdropFilter: 'blur(10px)',
        color: '#f5efe6',
        pointerEvents: 'auto',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          marginBottom: 8,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <BackButton onClick={onClose} ariaLabel="Close dialogue" />
          <div>
            <span style={{ fontWeight: 700, fontSize: 15, color: '#f5b963' }}>{name}</span>
            <span style={{ fontSize: 12, opacity: 0.7, marginLeft: 8 }}>{role}</span>
          </div>
        </div>
      </div>

      <p style={{ fontSize: 14, lineHeight: 1.55, margin: '0 0 14px', color: '#eef3f5' }}>
        {lines[lineIndex]}
      </p>

      <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
        {isLast && actions && actions.length > 0 ? (
          actions.map((act) => (
            <button
              key={act.id}
              type="button"
              className="hud-btn"
              style={{
                background: 'rgba(46, 230, 214, 0.22)',
                borderColor: 'rgba(46, 230, 214, 0.55)',
              }}
              onClick={() => onAction(act)}
            >
              <Rocket size={13} />
              {act.label}
            </button>
          ))
        ) : (
          <button
            type="button"
            className="hud-btn"
            style={{
              background: 'rgba(46, 230, 214, 0.18)',
              borderColor: 'rgba(46, 230, 214, 0.45)',
            }}
            onClick={() => (isLast ? onClose() : setLineIndex((i) => i + 1))}
          >
            {isLast ? 'Close' : 'Next'}
          </button>
        )}
      </div>
    </div>
  );
}
