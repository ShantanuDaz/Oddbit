# Oddbit — Sculta `.glb` Assets Contract

All Sculta-generated static `.glb` props, vehicles, buildings, and landmarks in **Oddbit** must follow this contract before being wired into a planet or the Asset Catalog (`?catalog=1`).

## Coordinate System & Scale
- **Up axis:** Three.js right-handed **Y-up** (`--to-up y` when converting from Z-up Sculta scenes).
- **Units:** `1 unit = 1 meter`.
- **Hero reference height:** ≈ `1.5m`.

## Pivot & Origin
- Every exported `.glb` must have its **bottom-center resting cleanly at `(0, 0, 0)`** (`min.y === 0`, horizontally centered on X/Z).
- **Forward direction:** **`+Z`** forward.

## Triangle Budgets
| Asset Type | Target Budget |
| --- | --- |
| Small props | `200–1,200 tris` |
| Buildings / vehicles | `1,000–4,500 tris` |
| Hero landmarks | `2,000–7,000 tris` |

## Materials & Palette
- Author materials with Sculta PBR:
  ```python
  mat("name", color=(r, g, b), metallic=..., roughness=...)
  ```
- Match the target planet's canonical palette. For **Solterra** (`00_home_planet`), match `SOL` in [`src/game/planets/home-planet/assets/shared.ts`](src/game/planets/home-planet/assets/shared.ts).

## File Paths
- **Runtime `.glb` models:** `public/models/<planet>/<asset-name>.glb`
  - Example: `public/models/solterra/beacon_lamp.glb` → loaded as `/models/solterra/beacon_lamp.glb`.
- **Multi-view preview renders:** `assets-previews/<planet>/<asset-name>.png`
  - `assets-previews/` is listed in `.gitignore` so preview PNGs do not bloat git history.

## Runtime Loading Rules
- Load all static `.glb` assets through [`src/graphics/ModelLoader.ts`](src/graphics/ModelLoader.ts):
  - `loadGlbModel(url)` caches parsed prototypes, marks shared geometries/materials/textures with `userData.sharedResource = true`, and returns a fresh `.clone(true)` with shadows enabled.
  - `groundObjectToY(obj, targetY, sinkOffset)` grounds the lowest bounding-box point cleanly to terrain height.
  - `collectMeshTargets(root, out)` registers visible meshes for `CameraRig` occlusion and `CombatController` Space Gun raycasts.
- Register `.glb` assets in `src/catalog/AssetRegistry.ts` with `glbUrl` so they are previewable in `?catalog=1`.
- Keep world physics solid: every placed `.glb` asset must still register matching `SolidCollider` entries in `LoadedLevel.colliders`.

## Mandatory QA Before Wiring
1. **Strict evaluation:** Run Sculta scripts with `strict=true` so errors auto-roll back and lint issues are caught immediately.
2. **Bounds & triangle check:** Inspect bounding-box dimensions (`W × H × D`), origin (`min.y == 0`), and triangle count against the budget above.
3. **Visual preview inspection:** Render and visually inspect the multi-view preview PNG (`assets-previews/<planet>/<asset-name>.png`) before wiring the `.glb` into any planet or catalog entry.
