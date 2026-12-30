# Oddbit — Agent Rules Summary

See root [AGENTS.md](../AGENTS.md) for the authoritative workspace rules loaded automatically in every session.

Summary:
- **Game Identity:** Oddbit is a 1–5 player co-op planet-hopping exploration game (Three.js + TypeScript + React + Zustand + PeerJS, zero external 3D/audio assets). Home planet is **Solterra (Beacon Bay)**. Never reintroduce Stasis Pods, Echo, Psychic Tether, Sentry Bots, floating-island loaders, or Earth-region campaign IDs.
- **Asset Library First:** Create/update assets in `src/catalog/AssetRegistry.ts` first, then instantiate those exact library assets in-game (using `buildInstancedFromPrototype` when instancing). Delete obsolete variants immediately. For Sculta-generated static `.glb` assets, follow [`ASSETS_CONTRACT.md`](../ASSETS_CONTRACT.md) and load them via `src/graphics/ModelLoader.ts` (`public/models/<planet>/<asset-name>.glb`, optional `glbUrl` in `AssetRegistry`).
- **Modularity:** Keep new files focused and under ~300 lines. Put planet logic under `src/game/planets/<planet-id>/` or shared modules under `src/game/` — not directly inside `src/core/Game.ts`.
- **Performance:** Reuse `MaterialLibrary` and `GeometryCache`, avoid per-frame allocations in update loops, pool VFX, and dispose non-shared Three.js resources on planet unload.
- **Verification:** Always pass `npm run build` and `npm run lint` before finishing.
- **Blueprint-First Planet & Sector Architecture:** Use `src/game/world/BlueprintTypes.ts` as the single source of truth shared by the 2.5D World Atlas and 3D sector builders. Follow the 3-stage pipeline: `Stage 1: Macro Map` (`macro-map.ts`) → `Stage 2: Sector Story` (`sectors/<id>/story.md`, in batches of 3) → `Stage 3: Street & Building Metadata` (`sectors/<id>/blueprint.ts`) → `3D Sector Build`. Keep unbuilt sectors marked `under-development` (rendered with placeholder barriers via `SectorStreamer`), and read exact coordinates/dimensions/metadata from `sectors/<id>/blueprint.ts` instead of hardcoding positions.
- **Global Mobile Back Navigation Rule:** Every modal, drawer, overlay, mini-game menu, shop, and sub-screen MUST include the shared `<BackButton />` (`← Back`) in its top-left header so mobile players can always navigate backward cleanly without relying on `Esc` or tiny `×` icons. Never use multi-column SaaS forms—prefer playful 2-step game mode tiles.
