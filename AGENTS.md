# Oddbit — Project Rules

## Game Identity

**Oddbit** is a 1–5 player co-op planet-hopping exploration game built with Three.js, TypeScript, React, Zustand, and PeerJS — with **zero external 3D or audio assets**.

- **Home planet:** **Solterra** (`00_home_planet`, landing district: **Beacon Bay**).
- **Never reintroduce legacy concepts:** Stasis Pods, Echo, Psychic Tether, Sentry Bots, floating-island platform loader (`IslandBuilder` / `LevelLoader`), or Earth-region campaign IDs (`02_asia`–`08_act5_core_finale`).

## Modularity Rule

- Keep new files focused and under ~300 lines.
- Do **not** add new planet-specific mechanics directly into `src/core/Game.ts`. Place planet logic inside `src/game/planets/<planet-id>/` or shared reusable modules under `src/game/`.

## Performance Rule

- Reuse `MaterialLibrary` and `GeometryCache` instead of allocating duplicate materials/geometries.
- Avoid per-frame allocations inside `update()` / `fixedUpdate()` loops.
- Pool VFX (e.g., `CombatVFXPool`, `ParticleSystem`) and always dispose non-shared Three.js resources on planet unload.

## Verification Rule

- Every task **must** pass `npm run build` and `npm run lint` before finishing.

## Absolute Rule: Asset Library First

Every 3D visual asset used in the game **MUST** follow this strict workflow:

1. **Create and register the asset in the Asset Library first** (`src/catalog/AssetRegistry.ts` and its canonical builder module, e.g. `src/world/FoliageScatter.ts`, `src/entities/CharacterFactory.ts`, or `src/game/planets/<slug>/assets/`).
2. **Use only the registered Asset Library builders/assets in the game.**
   - Never write ad-hoc, duplicated, or alternate inline 3D geometry in planet builders, scatter functions, or entity spawners.
   - When performance requires instancing (`THREE.InstancedMesh`), batch **the exact prototype geometry/materials produced by the Asset Library builder** (e.g. via `buildInstancedFromPrototype`), never custom simplified approximations or hand-copied dimensions/colors.
3. **One source of truth.** Changing an asset in the library must automatically update every place it appears in the game.
4. **No dead or mismatched variants.** When an asset is replaced or standardized, delete all obsolete/duplicate builder code immediately.
5. **Static `.glb` assets (Sculta).** When adding Sculta-generated static `.glb` props or landmarks, follow [`ASSETS_CONTRACT.md`](ASSETS_CONTRACT.md) and load them exclusively via `src/graphics/ModelLoader.ts` (`loadGlbModel`, `groundObjectToY`, `collectMeshTargets`). Store runtime models in `public/models/<planet>/<asset-name>.glb` and register them in `src/catalog/AssetRegistry.ts` with `glbUrl` for `?catalog=1` previewing.

## Trees & Foliage (Specific Check)

The only valid shared trees in Oddbit are the **6 canonical Asset Library trees** registered in `src/catalog/AssetRegistry.ts`:
- `tree_oak_broad` (`FoliageScatter.createOakBroad`)
- `tree_oak_tall` (`FoliageScatter.createOakTall`)
- `tree_oak_twin` (`FoliageScatter.createOakTwin`)
- `tree_pine_classic` (`FoliageScatter.createPineClassic`)
- `tree_pine_spire` (`FoliageScatter.createPineSpire`)
- `tree_pine_windswept` (`FoliageScatter.createPineWindswept`)

For bushes, use `foliage_bush_cluster` (`FoliageScatter.createRoundedBushCluster`).

## Self-Contained Planet Creation Process (Oddbit)

Whenever planning, creating, expanding, or refactoring a planet under `src/game/planets/`, **MUST** read and follow [`.agents/skills/oddbit-planet-creation/SKILL.md`](.agents/skills/oddbit-planet-creation/SKILL.md).

Summary of the 5-step self-contained build order:
1. **Story & World Bible (`planetdesc.md`)** — full country/state description (size, culture, markets, fruits, animals, specialties, districts) + focused In-Game Slice.
2. **Planet-Local Asset Library (`src/game/planets/<slug>/assets/`)** — reuse shared Core assets first; build bespoke planet-only assets inside the planet folder and register them in `src/catalog/AssetRegistry.ts` with a planet prefix.
3. **Terrain & Biome (`planet.terrain.ts`)** — continuous single-source-of-truth heightmap (`240×240` to `400×400` sweet spot) feeding mesh, physics, spawns, and `PlanetMap.tsx`.
4. **People, Places & Living World (`planet.config.ts`)** — districts, landing pad/spaceship, bridges, NPCs, wildlife, birds, landmarks.
5. **Adventure Layer (`planet.hooks.ts`)** — lore, treasures, encounters, surprises, and registration in `src/game/planets/planet-registry.ts` (never hardcode planet IDs in `Game.ts` or `PlanetMap.tsx`).

## Absolute Rule: Solid World & Physics (No Ghost Worlds)

Every planet MUST be physically solid—never ship decorative meshes that players can walk straight through or walk across deep water:
- Register a matching `SolidCollider` (`cylinder` or rotated `box` in `src/core/Physics.ts`) in `LoadedLevel.colliders` for every building, tower, dome, pedestal, spaceship, crate, tree trunk, boulder, lantern, pier/bridge guardrail, tablet, and NPC.
- Keep arch/doorway/gazebo centers open and walkable (collide only pillars/posts).
- Always set `LoadedLevel.waterY` + `maxWadeDepth` on planets with water/liquid so `resolveWaterBoundary` stops players cleanly at the shoreline.
- Use `resolveSlopeLimit` for steep cliffs/rims and a second `resolveSolidColliders` pass after dashing to prevent corner tunneling.

## Blueprint-First Planet & Sector Architecture

- **Single source of truth (`src/game/world/BlueprintTypes.ts`):** Both the 2.5D Interactive World Atlas (`src/ui/PlanetMap.tsx` + `src/ui/map/`) and future 3D sector builders share the exact same `PlanetBlueprint`, `ContinentDef`, `BridgeDef`, `SectorBlueprint`, `StreetDef`, and `MappedEntity` types.
- **3-Stage Planet Pipeline:**
  1. **Stage 1 — Macro Map (`src/game/planets/<slug>/macro-map.ts`):** Define continents, offshore islets, highway loops, bridges, biome doodles, and sector stubs.
  2. **Stage 2 — Sector Story (`sectors/<id>/story.md`):** Author sectors in focused batches of 3 before building 3D geometry.
  3. **Stage 3 — Street & Building Metadata (`sectors/<id>/blueprint.ts`):** Specify named streets, building coordinates, dimensions (`width`/`depth`/`height`), `assetLane` (`sculta` | `cc0-pack` | `procedural`), `collision`, and `interiorId` (for enterable pocket interiors via `InteriorLoader.ts`).
  4. **3D Sector Build:** Stream sectors with `SectorStreamer.ts` and read exact coordinates, dimensions, and metadata from `sectors/<id>/blueprint.ts`—**never** hardcode building/street positions in 3D builders.
- **Unbuilt Sectors:** Leave unbuilt sectors marked `buildStatus: 'under-development'` so `SectorStreamer.buildUnderDevelopmentPlaceholder()` displays stylized striped road barriers and a floating `"UNDER DEVELOPMENT"` holo-sign.

## UI/UX & Mobile Navigation Rule

- **Global Mobile Back Navigation Rule:** Every modal, drawer, overlay, mini-game menu, shop, and sub-screen MUST include the shared `<BackButton />` (`← Back`) in its top-left header so mobile players can always navigate backward cleanly without relying on `Esc` or tiny `×` icons. Never use multi-column SaaS forms—prefer playful 2-step game mode tiles.
