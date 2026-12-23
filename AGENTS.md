# Woven — Project Rules

## Absolute Rule: Asset Library First

Every 3D visual asset used in the game **MUST** follow this strict workflow:

1. **Create and register the asset in the Asset Library first** (`src/catalog/AssetRegistry.ts` and its canonical builder module, e.g. `src/world/FoliageScatter.ts`, `src/world/IslandBuilder.ts`, `src/entities/CharacterFactory.ts`, etc.).
2. **Use only the registered Asset Library builders/assets in the game.**
   - Never write ad-hoc, duplicated, or alternate inline 3D geometry in level loaders, planet builders (`src/game/world/OpenPlanetBuilder.ts`), scatter functions (`scatterForestPerimeter`), or entity spawners.
   - When performance requires instancing (`THREE.InstancedMesh`), batch **the exact prototype geometry/materials produced by the Asset Library builder** (e.g. via `buildInstancedFromPrototype`), never custom simplified approximations or hand-copied dimensions/colors.
3. **One source of truth.** Changing an asset in the library must automatically update every place it appears in the game.
4. **No dead or mismatched variants.** When an asset is replaced or standardized, delete all obsolete/duplicate builder code immediately.

## Trees & Foliage (Specific Check)

The only valid trees in Woven are the **6 canonical Asset Library trees** registered in `src/catalog/AssetRegistry.ts`:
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
