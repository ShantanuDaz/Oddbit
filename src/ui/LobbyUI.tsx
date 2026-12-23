import { useEffect, useRef, useState } from 'react';
import { Copy, Play, Settings, User, Users, X } from 'lucide-react';
import type { HeroConfig } from '../core/types';
import { PeerManager } from '../network/PeerManager';
import { CampaignState } from '../state/CampaignState';
import { useGameStore } from '../state/useGameStore';
import { SettingsDrawer } from './SettingsDrawer';

interface LobbyUIProps {
  onBeginJourney: (continueFromSave: boolean) => void;
  onProfileChanged: () => void;
  onGuestJoined: (peerId: string, config?: Partial<HeroConfig>) => void;
  onGuestLeft: (peerId: string) => void;
}

/**
 * Minimal Live 3D Title Overlay & Party Selection Drawer (2-5 Players via PeerJS).
 * Floats cleanly over the open sky of Level 0 without opaque SaaS boxes.
 */
export function LobbyUI({
  onBeginJourney,
  onProfileChanged,
  onGuestJoined,
  onGuestLeft,
}: LobbyUIProps) {
  const profile = useGameStore((s) => s.profile);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [partyMode, setPartyMode] = useState(false);

  const [roomCode, setRoomCode] = useState<string | null>(null);
  const [joinCode, setJoinCode] = useState('');
  const [netStatus, setNetStatus] = useState<string | null>(null);
  const [partyCount, setPartyCount] = useState(1);

  const peerRef = useRef<PeerManager | null>(null);
  const hasContinueSave = CampaignState.load().tutorialCompleted;

  useEffect(() => {
    return () => {
      peerRef.current?.dispose();
      peerRef.current = null;
    };
  }, []);

  const ensurePeer = () => {
    if (peerRef.current) return peerRef.current;
    const pm = new PeerManager({
      onPeerConnected: (peerId) => {
        setPartyCount(pm.getConnectedCount());
        onGuestJoined(peerId);
      },
      onPeerDisconnected: (peerId) => {
        setPartyCount(pm.getConnectedCount());
        onGuestLeft(peerId);
      },
      onReliableEvent: (ev, fromPeerId) => {
        if (ev.type === 'JOIN_CONFIG') {
          onGuestJoined(fromPeerId, ev.config);
        } else if (ev.type === 'LEVEL_TRANSITION') {
          onBeginJourney(false);
        }
      },
    });
    peerRef.current = pm;
    return pm;
  };

  const handleHostRoom = async () => {
    try {
      setNetStatus('Opening Resonance room...');
      const pm = ensurePeer();
      const shortCode = `ODDBIT-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
      const id = await pm.hostRoom(shortCode);
      setRoomCode(id);
      setNetStatus('Room open · Share code with up to 4 friends');
    } catch {
      setNetStatus('Could not open room. Check network.');
    }
  };

  const handleJoinRoom = async () => {
    const code = joinCode.trim();
    if (!code) return;
    try {
      setNetStatus('Connecting to host...');
      const pm = ensurePeer();
      await pm.joinRoom(code, {
        id: 'local-hero',
        name: profile.name,
        resonanceColor: profile.glowColor,
        cloakColor: profile.cloakColor,
        outfitType: 'Poncho',
        headStyle: profile.hoodStyle === 'crown' ? 'BotanistHat' : profile.hoodStyle === 'cowl' ? 'Goggles' : 'Hood',
        weaponConduit: 'Staff',
      });
      setNetStatus(`Joined ${code}`);
    } catch {
      setNetStatus('Could not reach host code.');
    }
  };

  const handleStart = (continueSave: boolean) => {
    if (peerRef.current && roomCode) {
      peerRef.current.sendReliableEvent({ type: 'LEVEL_TRANSITION', levelId: '00_home_planet' });
    }
    onBeginJourney(continueSave);
  };

  return (
    <div className="lobby-overlay">
      {/* Floating Title & Minimal Action Row over Open Sky */}
      <div className="lobby-sky-header">
        <h1 className="lobby-title">ODDBIT</h1>
        <div className="lobby-actions">
          <button
            type="button"
            className="lobby-pill-btn primary"
            onClick={() => {
              setSettingsOpen(false);
              setDrawerOpen((v) => !v);
            }}
          >
            <Play size={15} />
            Play
          </button>

          {hasContinueSave && (
            <button
              type="button"
              className="lobby-pill-btn"
              onClick={() => handleStart(true)}
            >
              Continue
            </button>
          )}

          <button
            type="button"
            className="lobby-icon-btn"
            title="Settings & Customize"
            aria-label="Settings"
            onClick={() => {
              setDrawerOpen(false);
              setSettingsOpen((v) => !v);
            }}
          >
            <Settings size={16} />
          </button>
        </div>
      </div>

      {/* Compact Party Selection Drawer */}
      {drawerOpen && (
        <div className="lobby-drawer">
          <div className="lobby-drawer-head">
            <span>Choose Your Path</span>
            <button
              type="button"
              className="lobby-close-x"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close"
            >
              <X size={15} />
            </button>
          </div>

          <div className="lobby-mode-row">
            <button
              type="button"
              className={`lobby-mode-btn ${!partyMode ? 'active' : ''}`}
              onClick={() => handleStart(false)}
            >
              <User size={16} />
              <div>
                <strong>Play Solo</strong>
                <span>Explore solo</span>
              </div>
            </button>

            <button
              type="button"
              className={`lobby-mode-btn ${partyMode ? 'active' : ''}`}
              onClick={() => setPartyMode(true)}
            >
              <Users size={16} />
              <div>
                <strong>Form a Party (2–5)</strong>
                <span>PeerJS Co-op</span>
              </div>
            </button>
          </div>

          {partyMode && (
            <div className="lobby-party-panel">
              <div className="lobby-party-row">
                <button type="button" className="lobby-pill-btn" onClick={() => void handleHostRoom()}>
                  Host Room
                </button>
                {roomCode && (
                  <button
                    type="button"
                    className="lobby-code-chip"
                    onClick={() => void navigator.clipboard?.writeText(roomCode)}
                    title="Copy Room Code"
                  >
                    {roomCode}
                    <Copy size={13} />
                  </button>
                )}
              </div>

              <div className="lobby-party-row">
                <input
                  className="lobby-input"
                  placeholder="Enter Host Code (e.g. ODDBIT-XXXX)"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value)}
                />
                <button type="button" className="lobby-pill-btn" onClick={() => void handleJoinRoom()}>
                  Join
                </button>
              </div>

              <div className="lobby-net-meta">
                <span>Travelers on Hilltop: {partyCount}/5</span>
                {netStatus && <span>{netStatus}</span>}
              </div>

              <button
                type="button"
                className="lobby-pill-btn primary"
                style={{ width: '100%', justifyContent: 'center', marginTop: 8 }}
                onClick={() => handleStart(false)}
              >
                Begin Journey
              </button>
            </div>
          )}
        </div>
      )}

      {/* Compact Scrollable In-World Settings & Traveler Customizer */}
      {settingsOpen && (
        <SettingsDrawer
          onClose={() => setSettingsOpen(false)}
          onProfileChanged={onProfileChanged}
        />
      )}
    </div>
  );
}
