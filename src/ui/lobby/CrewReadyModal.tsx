import { useState } from 'react';
import { Check, Copy, Play, Users } from 'lucide-react';
import { buildInviteUrl } from '../../network/CoopProtocol';
import { useGameStore } from '../../state/useGameStore';
import type { JourneyRecord } from '../../storage/OddbitDB';
import { BackButton } from '../common/BackButton';
import { CrewQrCode } from '../common/CrewQrCode';

interface CrewReadyModalProps {
  journey: JourneyRecord;
  onStart: () => void;
  onCancel: () => void;
}

export function CrewReadyModal({ journey, onStart, onCancel }: CrewReadyModalProps) {
  const [copied, setCopied] = useState(false);
  const localPlayerId = useGameStore((s) => s.personalProfile.playerId);
  const coopPeers = useGameStore((s) => s.coopPeers);
  const coopStatus = useGameStore((s) => s.coopStatus);
  const coopMessage = useGameStore((s) => s.coopMessage);

  const onlineIds = new Set<string>([localPlayerId, ...coopPeers.map((p) => p.playerId)]);
  const allJoined = journey.crewMembers.length > 1 && journey.crewMembers.every((m) => onlineIds.has(m.playerId));
  const inviteUrl = buildInviteUrl(journey.id);

  const handleCopy = () => {
    void navigator.clipboard?.writeText(inviteUrl);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="journey-modal-backdrop">
      <div className="journey-modal-card crew-ready-card" role="dialog" aria-modal="true" aria-label={journey.name}>
        <div className="storybook-mode-topbar">
          <BackButton onClick={onCancel} />
          <div className="journey-modal-title-wrap">
            <Users size={16} />
            <h3 className="storybook-mode-title">{journey.name}</h3>
          </div>
          <span className="storybook-topbar-spacer" aria-hidden="true" />
        </div>

        <p className="journey-modal-sub crew-ready-sub">
          {coopStatus === 'open'
            ? 'Room is live! Share the QR code or link.'
            : coopMessage || 'Opening room…'}
        </p>

        <div className="crew-ready-layout">
          <div className="crew-ready-qr-col">
            <CrewQrCode value={inviteUrl} size={156} label={`QR code to join ${journey.name}`} />
            <span className="crew-qr-caption">Scan to join crew</span>
          </div>

          <div className="crew-ready-info-col">
            <div className="crew-ready-list">
              {journey.crewMembers.map((member) => {
                const joined = onlineIds.has(member.playerId);
                return (
                  <div key={member.playerId} className="crew-ready-row">
                    <span className="crew-ready-name">
                      {member.displayName}
                      {member.playerId === journey.hostPlayerId && (
                        <span className="journey-badge host">HOST</span>
                      )}
                    </span>
                    <span className={`crew-status-pill ${joined ? 'joined' : 'waiting'}`}>
                      {joined ? 'Joined' : 'Waiting…'}
                    </span>
                  </div>
                );
              })}
            </div>

            <button type="button" className="journey-secondary-btn full-w" onClick={handleCopy}>
              {copied ? <Check size={15} /> : <Copy size={15} />}
              {copied ? 'Link copied!' : 'Copy Invite Link'}
            </button>
          </div>
        </div>

        <div className="crew-ready-footer">
          <button
            type="button"
            className="journey-primary-btn"
            disabled={journey.crewMembers.length > 1 && !allJoined}
            onClick={onStart}
          >
            <Play size={15} />
            {journey.crewMembers.length > 1 ? 'Start Together' : 'Enter World'}
          </button>
          {journey.crewMembers.length > 1 && (
            <button type="button" className="journey-ghost-btn" onClick={onStart}>
              Launch Anyway
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
