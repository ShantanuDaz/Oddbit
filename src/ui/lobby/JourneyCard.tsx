import { useState } from 'react';
import { Clock, Crown, Trash2, Users } from 'lucide-react';
import type { JourneyRecord } from '../../storage/OddbitDB';

interface JourneyCardProps {
  journey: JourneyRecord;
  localPlayerId: string;
  onOpen: (journey: JourneyRecord) => void;
  onDelete: (journeyId: string) => void;
}

function formatRelativeTime(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(ts).toLocaleDateString();
}

export function JourneyCard({ journey, localPlayerId, onOpen, onDelete }: JourneyCardProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const isHost = journey.hostPlayerId === localPlayerId;
  const crewCount = Math.max(1, journey.crewMembers.length);

  return (
    <div
      className="journey-card"
      role="button"
      tabIndex={0}
      onClick={() => {
        if (!confirmDelete) onOpen(journey);
      }}
      onKeyDown={(e) => {
        if ((e.key === 'Enter' || e.key === ' ') && !confirmDelete) {
          e.preventDefault();
          onOpen(journey);
        }
      }}
    >
      <div className="journey-card-main">
        <div className="journey-card-title-row">
          <strong className="journey-card-name">{journey.name}</strong>
          <span className={`journey-badge ${isHost ? 'host' : 'crew'}`}>
            {isHost && <Crown size={11} />}
            {isHost ? 'HOST' : 'CREW'}
          </span>
        </div>
        <div className="journey-card-meta">
          <span>
            <Users size={12} /> {crewCount} {crewCount === 1 ? 'Explorer' : 'Crew'}
          </span>
          <span>
            <Clock size={12} /> {formatRelativeTime(journey.lastPlayedAt)}
          </span>
          {journey.privateOffline && <span className="journey-offline-tag">Offline</span>}
        </div>
      </div>

      <div
        className="journey-card-actions"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
      >
        {confirmDelete ? (
          <div className="journey-confirm-row">
            <button
              type="button"
              className="journey-confirm-btn danger"
              onClick={() => onDelete(journey.id)}
            >
              Remove
            </button>
            <button
              type="button"
              className="journey-confirm-btn"
              onClick={() => setConfirmDelete(false)}
            >
              Keep
            </button>
          </div>
        ) : (
          <button
            type="button"
            className="journey-trash-btn"
            aria-label={`Remove ${journey.name}`}
            title={isHost ? 'Delete Journey' : 'Leave Journey'}
            onClick={() => setConfirmDelete(true)}
          >
            <Trash2 size={14} />
          </button>
        )}
      </div>
    </div>
  );
}
