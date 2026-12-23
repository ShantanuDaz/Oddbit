---
name: oddbit-planet-creation
description: Standardized, repeatable process for designing and building self-contained planets in Oddbit. Load whenever planning, creating, expanding, or refactoring any planet under `src/game/planets/`.
---

# Oddbit — Self-Contained Planet Creation Process

Every planet in **Oddbit** is a unique, surprising, self-contained world (no single fixed theme). Treat every planet like **a miniature game inside its own folder**, plugging into a tiny shared Core Contract.

## 1. Self-Contained Folder Structure

Every planet lives in `src/game/planets/<slug>/`:

```text
src/game/planets/<slug>/
├── planetdesc.md        # Step 1: World Bible (story, culture, regions, food, wildlife) + In-Game Slice
├── assets/              # Step 2: Planet-local 3D assets (auto-registered into AssetRegistry.ts)
│   └── index.ts
├── planet.terrain.ts    # Step 3: Size, heightmap, liquid/water, roads, vertex & map colors
├── planet.config.ts     # Step 4: Biome, spawn, districts, NPCs, wildlife, enemies, treasure
└── planet.hooks.ts      # Step 5: Adventure logic — lore, surprises, events, mini-games
```

### Shared Core Contract (What a Planet Reuses — Never Fork)
A planet owns its story, assets, terrain, layout, people, and adventure hooks, and **only** imports shared engine primitives:
- `src/catalog/AssetRegistry.ts` (one source of truth for all assets & Catalog UI)
- `src/world/FoliageScatter.ts` (`buildInstancedFromPrototype` for instanced scatter)
- `src/graphics/MaterialLibrary.ts` & `src/graphics/GeometryCache.ts`
- `src/game/world/OpenPlanetBuilder.ts` & `src/game/world/PlanetTerrain.ts` (generic builders)
- Base entity classes (`NPC`, `Wildlife`, `EnemyBot`, `Bird`)
- `src/ui/PlanetMap.tsx` (top-down fog-of-war map fed by the planet's terrain spec)
- `src/core/Game.ts`, `src/controls/InputController.ts`, PeerJS co-op sync, HUD/UI chrome, weapons (`Space Gun` / `Energy Sword`)

**Rule:** Never add `if (level.id === '<planet_id>')` branches in core/UI files (`Game.ts`, `PlanetMap.tsx`, etc.). Register planets cleanly in `src/game/planets/planet-registry.ts`.

---

## 2. The 5-Step Build Order

Always follow this order so every planet has soul, cohesion, and clean architecture:

### Step 1 — Story & World Bible (`planetdesc.md`)
Write the planet like you are describing a real country or state—*before* writing any 3D code. Split it into two clear sections so big ideas don't stall execution:
1. **World Bible** (rich, imaginative context)
   - **ID, Name & Pitch:** e.g. `01_pizza_moon` / `Crustopia` — what makes this world unforgettable?
   - **Size & Geography:** target scale (sweet spot: `240×240` to `400×400` on a single continuous mesh; outer rim mountains/cliffs so there are no floating edges), regions/districts, climate, sky, liquid (water, river, lava, sauce, none).
   - **Who Lives Here & How:** inhabitants, culture, daily life, architecture style, quirky customs.
   - **Markets, Food & Specialties:** local fruits, signature dishes, stalls, crafts, trade goods.
   - **Flora & Fauna:** native trees/plants, free-roaming ambient wildlife, birds, optional hazards/enemies.
   - **Notable Places:** 3–6 districts or landmarks spaced ~30–50 units apart so exploration on foot always feels rewarding.
2. **In-Game Slice** (what gets built right now)
   - Exact playable size & spawn point (with Spaceship landing pad).
   - POIs & rough `(x, z)` coordinates.
   - NPCs to place (name, role, dialogue/actions).
   - New planet-local assets to build in Step 2 (vs. shared assets reused).
   - Adventure layer to add in Step 5 (lore, treasures, encounters, surprises).

### Step 2 — Planet-Local Asset Library (`assets/`) — *Asset Library First*
Obey `AGENTS.md` strictly:
1. Check `src/catalog/AssetRegistry.ts` first—reuse shared assets whenever they fit (Spaceship, landing pad, canonical trees/bushes, lanterns, generic pickups).
2. Build bespoke themed props/structures/foliage/rocks/foods/pickups in `src/game/planets/<slug>/assets/` and **register them into `AssetRegistry.ts`** using a planet prefix (e.g. `pizza:oven_arch`, `home:cottage`).
3. If two planets end up needing the same asset, **promote it to the Shared Core Library** instead of duplicating it.
4. Never write inline ad-hoc Three.js geometry inside `planet.config.ts`, `OpenPlanetBuilder`, or scatter loops. When instancing, always use `buildInstancedFromPrototype(...)` with the registered prototype geometry/materials.

### Step 3 — Terrain & Biome (`planet.terrain.ts` + `biomes.ts`)
Build the continuous open planet surface with a **single source of truth** height function:
- **Scale & Streaming:**
  - Standard single-mesh sweet spot: `240×240` to `400×400` (`playRadius` inside outer mountain/cliff rim).
  - For **huge worlds (`> 400×400`)**, use **chunked terrain & distance culling** around the player (render/collide only chunks within a fog-matched radius, slightly expanded when riding fast vehicles/mounts) so FPS and collision cost stay flat—and pair huge worlds with **vehicles/mounts** (cars, hover-bikes, riding animals, dragons, boats) so exploration stays exciting!
- Define:
  - `getHeight(x, z): number` — used identically by terrain mesh, hero/NPC/wildlife/enemy physics, props, and map.
  - Optional water/liquid plane (`y`, `color`, `opacity`).
  - Optional `getRoadFactor(x, z)` — smooth paths kept clear during scatter.
  - Vertex color blending (lowlands, paths, banks, hills, peaks).
  - Top-down map color function for `PlanetMap.tsx`.
  - Scatter clear zones (spawn, landing pad, roads, water, POI plazas).
- **Lean 3D budget:** 1 vertex-colored terrain mesh + 0 or 1 water plane (1–2 draw calls total for the whole ground), instanced scatter, throttled `1024×1024` shadows (`autoUpdate = false`), DPR capped at `1.25`, no `UnrealBloomPass`, no ambient glitter/dust motes.

### Step 4 — People, Places & Living World (`planet.config.ts`)
Populate the world so it feels alive *even without quests*:
- Landing pad & parked Spaceship on a flattened clearing.
- Districts, cottages/structures, markets, bridges (with walkable deck heights blended into `terrainHeightFn`), props, and instanced foliage/rocks.
- NPCs with distinct personalities, roles, colors, and short memorable dialogue.
- Free-roaming ambient wildlife (never spawned in water/lava) and sky flocks/birds.
- `landmarks` array so `PlanetMap.tsx` (`M`) lights them up as the player explores.

### Step 5 — Adventure Layer (`planet.hooks.ts` + Registration)
Once the living world works cleanly, layer on the fun:
- Lore tablets/discoveries, hidden treasures/collectibles, optional enemy encounters (testing `1` Space Gun / `2` Energy Sword), interactive surprises, mini-games, or onboarding hints (Home Planet hosts the optional basic control guide).
- Implement `onEnter`, `onUpdate`, and `onComplete` in `planet.hooks.ts`.
- Register the planet in `src/game/planets/planet-registry.ts` so `Game.ts`, `PlanetMap.tsx`, and the Spaceship Star Chart pick it up automatically.

---

## 3. QA & Verification Checklist (Before Finishing Any Planet)

- [ ] `npx tsc --noEmit` passes with zero errors.
- [ ] **Asset Library First:** zero inline ad-hoc geometry in builders/scatter; all bespoke assets registered in `AssetRegistry.ts` with planet prefix; canonical trees/bushes respected where used.
- [ ] **Solid World & Physics (CRITICAL — No Ghost Worlds!):**
  - Every solid building, tower, dome, pedestal, spaceship, crate, boulder, tree trunk, lantern, pier/bridge guardrail, tablet, and NPC registers a matching `SolidCollider` (`cylinder` or rotated `box`) in `LoadedLevel.colliders`.
  - Arches, rings, doorways, and gazebos leave clear walkable openings (collide only pillars/posts/turntables).
  - Planets with water/oceans/rivers/lava set `LoadedLevel.waterY` and `maxWadeDepth` (e.g. `0.25`) so players can wade shallow edges but can **never** walk out into deep liquid.
  - Steep cliffs/rims are blocked cleanly by `resolveSlopeLimit` (`maxRisePerMeter`); bridges/piers provide continuous walkable heights in `terrainHeightFn` + side guardrails over deep liquid.
  - Fast dashes run a second `resolveSolidColliders` pass to prevent corner tunneling.
- [ ] **Lean 3D:** single terrain mesh (+ optional water plane), instanced scatter via `buildInstancedFromPrototype`, throttled `1024×1024` shadows, DPR cap `1.25`, no `UnrealBloomPass`, no glitter/dust motes.
- [ ] **Grounding & Spawns:** spawn, landing pad, structures, bridges, NPCs, treasures, and wildlife sit cleanly on terrain (no floating/sinking, no wildlife in water).
- [ ] **Map & Fog-of-War:** `PlanetMap.tsx` (`M`) shows the full map terrain with explored areas brighter than unexplored areas, reading directly from `PLANET_REGISTRY` (zero planet-ID hardcoding).
- [ ] **Co-op Safe:** host/client transition cleanly via `LEVEL_TRANSITION` using the planet `id`.
- [ ] **Doc Sync:** `planetdesc.md` matches the actual implemented planet (size, NPCs, landmarks).

---

## 4. Master Planet Design Template (For Technical Story Writers)

The full, standalone copy-pasteable template for story writers lives in [PLANET_DESIGN_TEMPLATE.md](./PLANET_DESIGN_TEMPLATE.md).

Hand that file directly to the writer; once it comes back filled in, save it as `src/game/planets/<slug>/planetdesc.md` and follow Steps 2–5 above.
