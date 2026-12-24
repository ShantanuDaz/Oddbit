import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ASSET_CATEGORIES,
  ASSET_CATEGORY_LABELS,
  ASSET_REGISTRY,
  getAssetById,
  type AssetCategoryId,
} from './AssetRegistry';
import {
  exportAllAssetsPdf,
  exportSingleAssetPdf,
  recordCatalogVideo,
} from './CatalogExport';
import { CatalogStage, type AssetMetrics, type BackdropMode } from './CatalogStage';
import './catalog.css';

export function CatalogUI() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<CatalogStage | null>(null);

  const [selectedId, setSelectedId] = useState<string>(ASSET_REGISTRY[0].id);
  const [activeState, setActiveState] = useState<string | undefined>(
    ASSET_REGISTRY[0].defaultState
  );
  const [search, setSearch] = useState('');
  const [collapsed, setCollapsed] = useState<Record<AssetCategoryId, boolean>>({
    terrain: false,
    foliage: false,
    architecture: false,
    characters: false,
    wildlife_bots: false,
  });

  const [spin, setSpin] = useState(false);
  const [wireframe, setWireframe] = useState(false);
  const [heroRef, setHeroRef] = useState(false);
  const [backdrop, setBackdrop] = useState<BackdropMode>('studio');
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [metrics, setMetrics] = useState<AssetMetrics>({
    width: 0,
    height: 0,
    depth: 0,
    triangles: 0,
  });

  const selectedAsset = useMemo(() => getAssetById(selectedId) ?? ASSET_REGISTRY[0], [selectedId]);

  const filteredByCategory = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ASSET_CATEGORIES.map((category) => {
      const items = ASSET_REGISTRY.filter((item) => {
        if (item.category !== category) return false;
        if (q.length === 0) return true;
        return (
          item.name.toLowerCase().includes(q) ||
          item.id.toLowerCase().includes(q) ||
          ASSET_CATEGORY_LABELS[category].toLowerCase().includes(q) ||
          item.aliases.some((a) => a.toLowerCase().includes(q)) ||
          item.tags.some((t) => t.toLowerCase().includes(q))
        );
      });
      return { category, label: ASSET_CATEGORY_LABELS[category], items };
    });
  }, [search]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const stage = new CatalogStage(canvas);
    stageRef.current = stage;

    const onResize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      stage.resize(parent.clientWidth, parent.clientHeight);
    };
    window.addEventListener('resize', onResize);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) {
        return;
      }
      if (e.key === 'r' || e.key === 'R') {
        stage.resetCamera();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
      stage.dispose();
      stageRef.current = null;
    };
  }, []);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    let cancelled = false;
    void stage.loadAsset(selectedAsset.id, activeState).then((nextMetrics) => {
      if (!cancelled) {
        setMetrics(nextMetrics);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [selectedAsset.id, activeState]);

  const handleSelectAsset = (id: string) => {
    const def = getAssetById(id);
    setSelectedId(id);
    setActiveState(def?.defaultState);
  };

  const toggleCategory = (cat: AssetCategoryId) => {
    setCollapsed((prev) => ({ ...prev, [cat]: !prev[cat] }));
  };

  const handleExitCatalog = () => {
    const url = new URL(window.location.href);
    url.searchParams.delete('catalog');
    window.location.href = url.toString();
  };

  const handleExportPdf = async (mode: 'single' | 'all') => {
    const stage = stageRef.current;
    if (!stage || exportStatus) return;
    try {
      if (mode === 'single') {
        setExportStatus(`Exporting ${selectedAsset.name} PDF...`);
        await exportSingleAssetPdf(stage, selectedAsset, activeState);
      } else {
        await exportAllAssetsPdf(stage, selectedAsset.id, activeState, (cur, total, name) => {
          setExportStatus(`PDF ${cur}/${total}: ${name}`);
        });
      }
    } finally {
      setExportStatus(null);
    }
  };

  const handleRecordVideo = async (mode: 'single' | 'all') => {
    const stage = stageRef.current;
    if (!stage || exportStatus) return;
    try {
      await recordCatalogVideo(
        stage,
        mode,
        selectedAsset.id,
        activeState,
        spin,
        (label) => setExportStatus(label)
      );
    } catch (err) {
      setExportStatus(err instanceof Error ? err.message : 'Video recording failed');
      window.setTimeout(() => setExportStatus(null), 2500);
      return;
    }
    setExportStatus(null);
  };

  return (
    <div className="catalog-shell">
      <aside className="catalog-sidebar">
        <div className="catalog-header">
          <span className="catalog-title">Oddbit Asset Catalog</span>
          <span className="catalog-count">{ASSET_REGISTRY.length}</span>
        </div>

        <div className="catalog-search-wrap">
          <input
            type="text"
            className="catalog-search"
            placeholder="Filter assets..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <nav className="catalog-list" aria-label="Asset Categories">
          {filteredByCategory.map(({ category, label, items }) => {
            if (items.length === 0) return null;
            const isCollapsed = search.trim().length === 0 && collapsed[category];
            return (
              <div key={category}>
                <button
                  type="button"
                  className="catalog-category-btn"
                  onClick={() => toggleCategory(category)}
                  aria-expanded={!isCollapsed}
                >
                  <span className="catalog-category-left">
                    <span className="catalog-chevron">{isCollapsed ? '+' : '-'}</span>
                    <span>{label}</span>
                  </span>
                  <span className="catalog-count">{items.length}</span>
                </button>

                {!isCollapsed && (
                  <div className="catalog-items">
                    {items.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        className={`catalog-item ${item.id === selectedAsset.id ? 'active' : ''}`}
                        onClick={() => handleSelectAsset(item.id)}
                      >
                        {item.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </nav>
      </aside>

      <main className="catalog-viewport">
        <canvas ref={canvasRef} className="catalog-canvas" />

        <div className="catalog-toolbar">
          {selectedAsset.states && selectedAsset.states.length > 0 && (
            <>
              <select
                className="catalog-state-select"
                aria-label="Asset State"
                value={activeState ?? selectedAsset.defaultState ?? selectedAsset.states[0]}
                onChange={(e) => setActiveState(e.target.value)}
              >
                {selectedAsset.states.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
              <span className="catalog-tool-divider" />
            </>
          )}

          <button
            type="button"
            className="catalog-tool-btn"
            onClick={() => stageRef.current?.resetCamera()}
            title="Reset Camera (R)"
          >
            Reset (R)
          </button>

          <button
            type="button"
            className={`catalog-tool-btn ${spin ? 'active' : ''}`}
            onClick={() => {
              const next = !spin;
              setSpin(next);
              stageRef.current?.setTurntableSpin(next);
            }}
          >
            Spin
          </button>

          <button
            type="button"
            className={`catalog-tool-btn ${wireframe ? 'active' : ''}`}
            onClick={() => {
              const next = !wireframe;
              setWireframe(next);
              stageRef.current?.setWireframe(next);
            }}
          >
            Wireframe
          </button>

          <button
            type="button"
            className={`catalog-tool-btn ${heroRef ? 'active' : ''}`}
            onClick={() => {
              const next = !heroRef;
              setHeroRef(next);
              stageRef.current?.setHeroRef(next);
            }}
          >
            Hero Scale
          </button>

          <button
            type="button"
            className={`catalog-tool-btn ${backdrop === 'daylight' ? 'active' : ''}`}
            onClick={() => {
              const next: BackdropMode = backdrop === 'studio' ? 'daylight' : 'studio';
              setBackdrop(next);
              stageRef.current?.setBackdrop(next);
            }}
          >
            {backdrop === 'studio' ? 'Daylight' : 'Studio'}
          </button>

          <span className="catalog-tool-divider" />

          <button
            type="button"
            className="catalog-tool-btn"
            disabled={exportStatus !== null}
            onClick={() => void handleExportPdf('single')}
            title="Download PDF spec sheet for current asset"
          >
            PDF
          </button>

          <button
            type="button"
            className="catalog-tool-btn"
            disabled={exportStatus !== null}
            onClick={() => void handleExportPdf('all')}
            title="Download multi-page PDF spec sheet for all assets"
          >
            PDF All
          </button>

          <button
            type="button"
            className="catalog-tool-btn"
            disabled={exportStatus !== null}
            onClick={() => void handleRecordVideo('single')}
            title="Record 3s turntable video of current asset"
          >
            Video
          </button>

          <button
            type="button"
            className="catalog-tool-btn"
            disabled={exportStatus !== null}
            onClick={() => void handleRecordVideo('all')}
            title="Record video cycling through all assets"
          >
            Video All
          </button>

          <span className="catalog-tool-divider" />

          <button
            type="button"
            className="catalog-tool-btn"
            onClick={handleExitCatalog}
            title="Return to Game"
          >
            Exit
          </button>
        </div>

        {exportStatus && <div className="catalog-export-status">{exportStatus}</div>}

        <div className="catalog-spec-strip">
          <div className="catalog-spec-row">
            <span className="catalog-spec-item">
              <span className="catalog-spec-label">ID</span>
              <span className="catalog-spec-value">{selectedAsset.id}</span>
            </span>
            <span className="catalog-spec-item">
              <span className="catalog-spec-label">Name</span>
              <span className="catalog-spec-value">{selectedAsset.name}</span>
            </span>
            <span className="catalog-spec-item">
              <span className="catalog-spec-label">Dim</span>
              <span className="catalog-spec-value">
                {metrics.width} x {metrics.height} x {metrics.depth}
              </span>
            </span>
            <span className="catalog-spec-item">
              <span className="catalog-spec-label">Tris</span>
              <span className="catalog-spec-value">{metrics.triangles.toLocaleString()}</span>
            </span>
          </div>

          <div className="catalog-spec-row">
            <span className="catalog-spec-item">
              <span className="catalog-spec-label">Footprint</span>
              <span className="catalog-spec-value">
                {selectedAsset.footprint.shape === 'circle'
                  ? `circle r=${selectedAsset.footprint.radius} (clr ${selectedAsset.footprint.clearance})`
                  : `box ${selectedAsset.footprint.width}x${selectedAsset.footprint.depth} (clr ${selectedAsset.footprint.clearance})`}
              </span>
            </span>
            <span className="catalog-spec-item">
              <span className="catalog-spec-label">Place</span>
              <span className="catalog-spec-value">
                {selectedAsset.placement.surface}
                {selectedAsset.placement.walkable ? ' · walkable' : ''}
                {selectedAsset.placement.blocksMovement ? ' · collider' : ''}
                {selectedAsset.placement.supportsInstancing ? ' · instanced' : ''}
              </span>
            </span>
            <span className="catalog-spec-item">
              <span className="catalog-spec-label">Wind</span>
              <span className="catalog-spec-value">
                {selectedAsset.wind.enabled ? `${selectedAsset.wind.swayAmplitude}` : 'off'}
              </span>
            </span>
          </div>

          <div className="catalog-spec-row">
            <span className="catalog-spec-item">
              <span className="catalog-spec-label">Aliases</span>
              <span className="catalog-spec-value">{selectedAsset.aliases.join(', ')}</span>
            </span>
            <span className="catalog-spec-item">
              <span className="catalog-spec-label">Tags</span>
              <span className="catalog-spec-value">{selectedAsset.tags.join(', ')}</span>
            </span>
          </div>

          <div className="catalog-spec-row">
            <span className="catalog-spec-item">
              <span className="catalog-spec-label">Use</span>
              <span className="catalog-spec-value">{selectedAsset.useCase}</span>
            </span>
          </div>
        </div>

        <div className="catalog-hint">LMB Orbit · RMB Pan · Scroll Zoom · R Reset</div>
      </main>
    </div>
  );
}
