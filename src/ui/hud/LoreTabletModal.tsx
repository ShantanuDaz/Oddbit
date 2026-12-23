import type { ActiveTablet } from '../../state/useGameStore';

interface LoreTabletModalProps {
  tablet: ActiveTablet;
  onClose: () => void;
}

export function LoreTabletModal({ tablet, onClose }: LoreTabletModalProps) {
  return (
    <div className="tablet-modal-backdrop" onClick={onClose}>
      <div className="tablet-modal" onClick={(e) => e.stopPropagation()}>
        <h2>{tablet.title}</h2>
        {tablet.lines.map((line, idx) => (
          <p key={idx}>{line}</p>
        ))}
        <button type="button" className="tablet-close" onClick={onClose}>
          Continue (E / Space)
        </button>
      </div>
    </div>
  );
}

interface LevelCompleteModalProps {
  levelName: string;
  shardsCollected: number;
  shardsTotal: number;
  onReplay: () => void;
  onReturnToLobby: () => void;
}

export function LevelCompleteModal({
  levelName,
  shardsCollected,
  shardsTotal,
  onReplay,
  onReturnToLobby,
}: LevelCompleteModalProps) {
  return (
    <div className="tablet-modal-backdrop">
      <div className="tablet-modal">
        <h2>{levelName} Restored</h2>
        <p>
          Treasures gathered ({shardsCollected}/{shardsTotal}).
        </p>
        <p style={{ color: '#94e2d5' }}>Your Journey timeline has been saved.</p>
        <div className="chip-row" style={{ marginTop: 14, justifyContent: 'flex-end' }}>
          <button type="button" className="btn-secondary" onClick={onReplay}>
            Replay Level
          </button>
          <button type="button" className="btn-secondary" onClick={onReturnToLobby}>
            Return to Lobby
          </button>
        </div>
      </div>
    </div>
  );
}
