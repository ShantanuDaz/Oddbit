import { BackButton } from '../common/BackButton';

interface HostEndedModalProps {
  onReturnToJourneys: () => void;
}

export function HostEndedModal({ onReturnToJourneys }: HostEndedModalProps) {
  return (
    <div className="journey-modal-backdrop host-ended-backdrop">
      <div className="journey-modal-card host-ended-card">
        <div style={{ display: 'flex', alignItems: 'center', marginBottom: 8 }}>
          <BackButton onClick={onReturnToJourneys} label="Back" />
        </div>
        <h3>Session Ended</h3>
        <p className="journey-modal-sub">
          Host ended the session — your Hero &amp; Sunbits are safely saved!
        </p>
        <button
          type="button"
          className="journey-primary-btn full-w"
          onClick={onReturnToJourneys}
        >
          Return to Journeys
        </button>
      </div>
    </div>
  );
}
