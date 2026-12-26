import { Flag, MapPin, Navigation, Sparkles, X } from 'lucide-react';
import type { ActiveWaypoint } from '../../state/useGameStore';
import type { AtlasSelection } from './AtlasRenderer';

interface AtlasInspectorProps {
  selection: AtlasSelection;
  activeWaypoint: ActiveWaypoint | null;
  onClose: () => void;
  onFlyHere: (x: number, z: number, zoom: number) => void;
  onToggleWaypoint: (wp: ActiveWaypoint) => void;
  onDevTeleport: (x: number, z: number) => void;
}

const STATUS_META = {
  live: { label: 'Live', cls: 'atlas-status-live' },
  'under-development': { label: 'Under Dev', cls: 'atlas-status-dev' },
  planned: { label: 'Planned', cls: 'atlas-status-planned' },
} as const;

const LANE_LABEL = {
  sculta: 'Sculta (.glb)',
  'cc0-pack': 'CC0 Pack',
  procedural: 'Procedural',
} as const;

/**
 * Actionable frosted-cream right-side Metadata Inspector card for the 2.5D Atlas.
 */
export function AtlasInspector({
  selection,
  activeWaypoint,
  onClose,
  onFlyHere,
  onToggleWaypoint,
  onDevTeleport,
}: AtlasInspectorProps) {
  const isDev = import.meta.env.DEV;

  const target =
    selection.type === 'continent'
      ? {
          label: selection.data.name,
          x: selection.data.labelPos.x,
          z: selection.data.labelPos.z,
          zoom: 1.55,
          isLive: false,
        }
      : selection.type === 'sector'
        ? {
            label: `${selection.data.code} ${selection.data.name}`,
            x: selection.data.center.x,
            z: selection.data.center.z,
            zoom: 2.65,
            isLive: selection.data.buildStatus === 'live',
          }
        : {
            label: selection.data.name,
            x: selection.data.x,
            z: selection.data.z,
            zoom: 5.5,
            isLive: selection.data.buildStatus === 'live',
          };

  const hasMatchingWaypoint =
    activeWaypoint !== null &&
    Math.abs(activeWaypoint.x - target.x) < 1 &&
    Math.abs(activeWaypoint.z - target.z) < 1;

  const actionFooter = (
    <div className="atlas-inspector-actions">
      <button
        type="button"
        className="atlas-action-btn primary"
        onClick={() => onFlyHere(target.x, target.z, target.zoom)}
      >
        <Navigation size={13} />
        Fly Here
      </button>
      <button
        type="button"
        className={`atlas-action-btn ${hasMatchingWaypoint ? 'active' : ''}`}
        onClick={() =>
          onToggleWaypoint({ label: target.label, x: target.x, z: target.z })
        }
      >
        <Flag size={13} />
        {hasMatchingWaypoint ? 'Clear Waypoint' : 'Set Waypoint'}
      </button>
      {isDev && target.isLive && (
        <button
          type="button"
          className="atlas-action-btn dev"
          onClick={() => onDevTeleport(target.x, target.z)}
        >
          <Sparkles size={13} />
          Dev Teleport
        </button>
      )}
    </div>
  );

  if (selection.type === 'continent') {
    const c = selection.data;
    return (
      <aside className="atlas-inspector" onClick={(e) => e.stopPropagation()}>
        <div className="atlas-inspector-head">
          <div>
            <span className="atlas-kicker">Continent {c.index} · {c.biome}</span>
            <h3>{c.name}</h3>
            <p className="atlas-sub">{c.subtitle}</p>
          </div>
          <button type="button" className="atlas-icon-btn" onClick={onClose} aria-label="Close inspector">
            <X size={15} />
          </button>
        </div>
        <div className="atlas-meta-grid">
          <MetaCell label="Earth Echo" value={c.earthEcho} />
          <MetaCell label="ID" value={c.id} />
          <MetaCell label="Doodles" value={`${c.doodles.length} landmarks`} />
          <MetaCell label="Islets" value={`${c.islets?.length ?? 0} offshore`} />
        </div>
        <p className="atlas-story">
          Zoom in past <strong>1.4×</strong> to reveal {c.name}’s sectors and highway loop.
        </p>
        {actionFooter}
      </aside>
    );
  }

  if (selection.type === 'sector') {
    const s = selection.data;
    const status = STATUS_META[s.buildStatus];
    return (
      <aside className="atlas-inspector" onClick={(e) => e.stopPropagation()}>
        <div className="atlas-inspector-head">
          <div>
            <span className="atlas-kicker">{selection.continent.name} · Sector {s.code}</span>
            <h3>{s.name}</h3>
            <p className="atlas-sub">{s.subtitle}</p>
          </div>
          <button type="button" className="atlas-icon-btn" onClick={onClose} aria-label="Close inspector">
            <X size={15} />
          </button>
        </div>
        <span className={`atlas-status-pill ${status.cls}`}>{status.label}</span>
        <div className="atlas-meta-grid">
          <MetaCell label="ID" value={s.id} />
          <MetaCell label="Center" value={`(${s.center.x}, ${s.center.z})`} />
          <MetaCell label="Radius" value={`${s.radius} m`} />
          <MetaCell label="Mapped" value={`${s.entities.length} entities`} />
        </div>
        <p className="atlas-story">{s.storySummary}</p>
        {s.themeTags.length > 0 && (
          <div className="atlas-tag-row">
            {s.themeTags.map((t) => (
              <span key={t} className="atlas-tag">#{t}</span>
            ))}
          </div>
        )}
        {actionFooter}
      </aside>
    );
  }

  const e = selection.data;
  const status = STATUS_META[e.buildStatus];
  return (
    <aside className="atlas-inspector" onClick={(e) => e.stopPropagation()}>
      <div className="atlas-inspector-head">
        <div>
          <span className="atlas-kicker">
            <MapPin size={11} /> {e.streetName ?? selection.sector.name}
          </span>
          <h3>{e.name}</h3>
          <p className="atlas-sub">{selection.sector.code} · {selection.continent.name}</p>
        </div>
        <button type="button" className="atlas-icon-btn" onClick={onClose} aria-label="Close inspector">
          <X size={15} />
        </button>
      </div>
      <span className={`atlas-status-pill ${status.cls}`}>{status.label}</span>
      <div className="atlas-meta-grid">
        <MetaCell label="ID" value={e.id} />
        <MetaCell label="Entity Kind" value={e.kind} />
        <MetaCell label="Asset Lane" value={LANE_LABEL[e.assetLane]} />
        <MetaCell label="Collision" value={e.collision} />
        <MetaCell label="World (X, Z)" value={`(${e.x}, ${e.z})`} />
        <MetaCell label="W × D × H" value={`${e.width} × ${e.depth} × ${e.height} m`} />
        {e.interiorId && <MetaCell label="Interior ID" value={e.interiorId} />}
        {e.assetRef && <MetaCell label="Asset Ref" value={e.assetRef.split('/').pop() ?? e.assetRef} />}
      </div>
      {e.description && <p className="atlas-story">{e.description}</p>}
      {e.tags && e.tags.length > 0 && (
        <div className="atlas-tag-row">
          {e.tags.map((t) => (
            <span key={t} className="atlas-tag">#{t}</span>
          ))}
        </div>
      )}
      {actionFooter}
    </aside>
  );
}

function MetaCell({ label, value }: { label: string; value: string }) {
  return (
    <div className="atlas-meta-cell">
      <span className="atlas-meta-label">{label}</span>
      <span className="atlas-meta-value">{value}</span>
    </div>
  );
}
