import { Coins, Sparkles, Zap } from 'lucide-react';
import {
  BOARD_SKINS,
  MAX_UPGRADE_LEVEL,
  SKYBOARD_PACK_COST,
  SKYBOARD_PACK_QTY,
  SKYBOARD_SINGLE_COST,
  UPGRADE_LIST,
  getUpgradeCost,
  type UpgradeKey,
} from '../../game/minigames/skyrail/SkyRailPerks';
import { useGameStore } from '../../state/useGameStore';
import type { BoardSkinId } from '../../storage/OddbitDB';
import { JetpackIcon, MagnetIcon, Multiplier2xIcon, SpringBootsIcon } from './SkyRailIcons';

function renderUpgradeIcon(key: UpgradeKey) {
  if (key === 'magnet') return <MagnetIcon size={18} />;
  if (key === 'jetpack') return <JetpackIcon size={18} />;
  if (key === 'boots') return <SpringBootsIcon size={18} />;
  return <Multiplier2xIcon size={18} />;
}

export function SkyRailPerksTab() {
  const sunbits = useGameStore((s) => s.sunbits);
  const perks = useGameStore((s) => s.personalProfile?.arcadePerks) ?? {
    skyBoards: 2,
    selectedBoardSkin: 'sunbeam' as const,
    ownedBoardSkins: ['sunbeam' as const],
    upgrades: { magnet: 1, jetpack: 1, boots: 1, multiplier: 1 },
  };
  const addSunbits = useGameStore((s) => s.addSunbits);
  const updateArcadePerks = useGameStore((s) => s.updateArcadePerks);

  const buyBoards = (qty: number, cost: number) => {
    if (sunbits < cost) return;
    addSunbits(-cost);
    updateArcadePerks({ skyBoards: perks.skyBoards + qty });
  };

  const selectOrBuySkin = (skinId: BoardSkinId, cost: number) => {
    if (perks.ownedBoardSkins.includes(skinId)) {
      updateArcadePerks({ selectedBoardSkin: skinId });
      return;
    }
    if (sunbits < cost) return;
    addSunbits(-cost);
    updateArcadePerks({
      ownedBoardSkins: [...perks.ownedBoardSkins, skinId],
      selectedBoardSkin: skinId,
    });
  };

  const buyUpgrade = (key: UpgradeKey) => {
    const level = perks.upgrades[key];
    const cost = getUpgradeCost(level);
    if (cost === null || sunbits < cost) return;
    addSunbits(-cost);
    updateArcadePerks({
      upgrades: {
        ...perks.upgrades,
        [key]: Math.min(MAX_UPGRADE_LEVEL, level + 1),
      },
    });
  };

  return (
    <div className="skyrail-perks-grid">
      <div className="skyrail-perks-section">
        <div className="skyrail-sec-head">
          <strong>Sky-Boards</strong>
          <span className="skyrail-stock-badge">Owned: ×{perks.skyBoards}</span>
        </div>

        <div className="skyrail-board-buys">
          <button
            type="button"
            className="skyrail-buy-btn"
            disabled={sunbits < SKYBOARD_SINGLE_COST}
            onClick={() => buyBoards(1, SKYBOARD_SINGLE_COST)}
          >
            <span>+1 Board</span>
            <strong><Coins size={12} /> {SKYBOARD_SINGLE_COST}</strong>
          </button>
          <button
            type="button"
            className="skyrail-buy-btn gold"
            disabled={sunbits < SKYBOARD_PACK_COST}
            onClick={() => buyBoards(SKYBOARD_PACK_QTY, SKYBOARD_PACK_COST)}
          >
            <span>+{SKYBOARD_PACK_QTY} Pack</span>
            <strong><Coins size={12} /> {SKYBOARD_PACK_COST}</strong>
          </button>
        </div>

        <div className="skyrail-sec-head" style={{ marginTop: 10 }}>
          <strong>Board Skins</strong>
        </div>
        <div className="skyrail-skin-row">
          {BOARD_SKINS.map((skin) => {
            const owned = perks.ownedBoardSkins.includes(skin.id);
            const active = perks.selectedBoardSkin === skin.id;
            return (
              <button
                key={skin.id}
                type="button"
                className={`skyrail-skin-chip ${active ? 'active' : ''}`}
                disabled={!owned && sunbits < skin.cost}
                onClick={() => selectOrBuySkin(skin.id, skin.cost)}
              >
                <span className="skyrail-skin-swatch" style={{ background: skin.cssSwatch }} />
                <span className="skyrail-skin-name">{skin.name}</span>
                <small>{active ? 'Equipped' : owned ? 'Equip' : `${skin.cost} SB`}</small>
              </button>
            );
          })}
        </div>
      </div>

      <div className="skyrail-perks-section">
        <div className="skyrail-sec-head">
          <strong><Zap size={13} /> Power-Up Upgrades</strong>
          <span className="skyrail-stock-badge"><Sparkles size={11} /> Lv 1–5</span>
        </div>
        <div className="skyrail-upgrade-list">
          {UPGRADE_LIST.map((u) => {
            const level = perks.upgrades[u.key];
            const cost = getUpgradeCost(level);
            return (
              <div key={u.key} className="skyrail-upgrade-row">
                <span style={{ display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}>
                  {renderUpgradeIcon(u.key)}
                </span>
                <div className="skyrail-upgrade-info" style={{ flex: 1 }}>
                  <strong>{u.label}</strong>
                  <div className="skyrail-pips">
                    {Array.from({ length: MAX_UPGRADE_LEVEL }).map((_, i) => (
                      <span
                        key={i}
                        className={`skyrail-pip ${i < level ? 'filled' : ''}`}
                        style={i < level ? { background: u.accent } : undefined}
                      />
                    ))}
                    <small>{u.durations[level - 1]}s</small>
                  </div>
                </div>
                <button
                  type="button"
                  className="skyrail-upg-btn"
                  disabled={cost === null || sunbits < cost}
                  onClick={() => buyUpgrade(u.key)}
                >
                  {cost === null ? 'MAX' : `${cost} SB`}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
