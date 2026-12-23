# Oddbit (Woven) — Complete Technical & Design Audit

> **Audit Scope:** Read-only full repository inspection of `/home/shantanudas/Documents/GitHub/Woven` (`src/` total: **22,545 lines** across **67 files**).
> **Status Legend:** `WORKING` | `PARTIAL/STUBBED` | `BROKEN` | `UNUSED/DEAD CODE`

---

## 1. Tech Stack & Project Configuration

### Exact Contents of `package.json` (Verbatim)

```json
{
  "name": "oddbit",
  "private": true,
  "version": "0.0.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc -b && vite build",
    "lint": "oxlint",
    "preview": "vite preview"
  },
  "dependencies": {
    "idb": "^8.0.4",
    "lucide-react": "^1.86.0",
    "peerjs": "^1.5.5",
    "react": "^19.3.1",
    "react-dom": "^19.3.1",
    "three": "^0.187.0",
    "zustand": "^5.1.0"
  },
  "devDependencies": {
    "@babel/core": "^7.29.13",
    "@rolldown/plugin-babel": "^0.3.1",
    "@types/babel__core": "^7.20.5",
    "@types/node": "^26.6.6",
    "@types/react": "^19.3.0",
    "@types/react-dom": "^19.3.0",
    "@types/three": "^0.187.0",
    "@vitejs/plugin-react": "^6.3.0",
    "babel-plugin-react-compiler": "^1.0.0",
    "oxlint": "^1.94.0",
    "typescript": "~7.0.2",
    "vite": "^8.4.0",
    "vite-plugin-pwa": "^2.0.0"
  }
}
```

### Stack Summary

| Layer | Library / Approach | Notes |
|---|---|---|
| **Rendering Engine** | `three` `^0.187.0` (WebGLRenderer) | Procedural Three.js geometry only; **zero external GLB/GLTF/texture assets**. Uses `ACESFilmicToneMapping`, `PCFShadowMap` (1024×1024, throttled ~15Hz), procedural PMREM environment, and custom `onBeforeCompile` clay/wind/water shaders. No `EffectComposer` or bloom post-processing (uses additive geometry instead). |
| **Physics / Collision** | Custom pure-TS (`src/core/Physics.ts`) | No physics engine (no Rapier/Cannon/Ammo). Uses cylinder-vs-AABB, cylinder-vs-cylinder, rotated box pushout (`SolidCollider`), continuous heightmap sampling (`terrainHeightFn`), water boundary clamping (`resolveWaterBoundary`), slope limit (`resolveSlopeLimit`), and walkable zone clamping (`constrainToWalkableZones`). |
| **UI Framework** | `react` `^19.3.1` + `react-dom` `^19.3.1` + `lucide-react` `^1.86.0` | Compiled with `babel-plugin-react-compiler` `^1.0.0`. Plain CSS (`src/index.css`, `src/catalog/catalog.css`). No Tailwind or component library. |
| **State Management** | `zustand` `^5.1.0` + custom `EventBus` (`src/core/EventBus.ts`) | `useGameStore` holds UI/HUD/profile/journey state; `EventBus` bridges imperative Three.js engine ↔ React UI. Persistence via `idb` (`IndexedDB` db `'game-db'`) for profiles/journeys and `localStorage` for `CampaignState` and map fog-of-war cells. |
| **Audio** | Procedural Web Audio API (`src/audio/SoundSynth.ts`) | Zero audio files. Synthesizes stereo pink/brown noise wind bed with LFOs, distant birdsong, stream proximity, footsteps (`grass`/`stone`/`wood`), chimes, jump/dodge/hit/shot SFX, and ambient delay reverb. |
| **Networking / Multiplayer** | `peerjs` `^1.5.5` (WebRTC DataChannels) | Star topology host-authoritative skeleton (`PeerManager.ts`). **Lobby-only right now — connection is destroyed on entering gameplay.** See Section 7. |
| **Build / Deploy / Lint** | `vite` `^8.4.0` + `typescript` `~7.0.2` + `vite-plugin-pwa` `^2.0.0` + `oxlint` `^1.94.0` | Dev server on port `3000` (`host: true`). PWA configured with `display: fullscreen`, `orientation: landscape`, `autoUpdate`, Workbox caching up to 4 MB per asset. No CI/CD workflow or deploy config found in repo root. |

---

## 2. Complete Directory Tree & File Inventory

*(Excludes `node_modules`, `dist`, `.git`, lockfiles, and `.agents/skills` internals.)*

```text
.
├── .agents/skills/               # AI coding skill definitions (not runtime code)
├── .antigravity/RULES.md
├── AGENTS.md
├── index.html
├── .oxlintrc.json
├── package.json
├── public/
│   ├── favicon.svg
│   └── icons.svg
├── README.md
├── skills-lock.json
├── tsconfig.json
├── tsconfig.app.json
├── tsconfig.node.json
├── vite.config.ts
└── src/
    ├── App.tsx
    ├── main.tsx
    ├── index.css
    ├── assets/                   # EMPTY DIRECTORY
    ├── input/                    # EMPTY DIRECTORY
    ├── audio/
    │   ├── AudioController.ts
    │   └── SoundSynth.ts
    ├── catalog/
    │   ├── AssetRegistry.ts
    │   ├── catalog.css
    │   ├── CatalogExport.ts
    │   ├── CatalogStage.ts
    │   └── CatalogUI.tsx
    ├── combat/
    │   ├── CombatFeedback.ts
    │   ├── CombatVFXPool.ts
    │   ├── combatVisualConfig.ts
    │   ├── ProjectilePool.ts
    │   └── SkillRegistry.ts
    ├── controls/
    │   ├── CameraRig.ts
    │   ├── CombatController.ts
    │   ├── ControllerConfig.ts
    │   ├── InputController.ts
    │   └── PlayerLocomotion.ts
    ├── core/
    │   ├── AssetDisposal.ts
    │   ├── Engine.ts
    │   ├── EventBus.ts
    │   ├── Game.ts
    │   ├── GameLoop.ts
    │   ├── Palette.ts
    │   ├── Physics.ts
    │   └── types.ts
    ├── entities/
    │   ├── Bird.ts
    │   ├── CharacterFactory.ts
    │   ├── EnemyBot.ts
    │   ├── EntityManager.ts
    │   ├── Hero.ts
    │   ├── NPC.ts
    │   ├── TetherSystem.ts
    │   └── Wildlife.ts
    ├── game/
    │   ├── combat/
    │   │   └── LaserBeamPool.ts
    │   ├── planets/
    │   │   ├── biomes.ts
    │   │   ├── planet-registry.ts
    │   │   └── home-planet/
    │   │       ├── planet.builder.ts
    │   │       ├── planet.config.ts
    │   │       ├── planet.hooks.ts
    │   │       ├── planet.terrain.ts
    │   │       ├── planetdesc.md
    │   │       └── assets/
    │   │           └── index.ts
    │   └── world/
    │       └── PlanetTerrain.ts
    ├── graphics/
    │   ├── GeometryCache.ts
    │   ├── MaterialLibrary.ts
    │   └── ParticleSystem.ts
    ├── network/
    │   ├── PeerManager.ts
    │   └── StateSerializer.ts
    ├── state/
    │   ├── CampaignState.ts
    │   ├── journeyDb.ts
    │   └── useGameStore.ts
    ├── ui/
    │   ├── CinematicPlayer.tsx
    │   ├── HUDController.tsx
    │   ├── LobbyUI.tsx
    │   ├── MobileControls.tsx
    │   ├── NpcDialogue.tsx
    │   ├── PlanetMap.tsx
    │   ├── SettingsDrawer.tsx
    │   └── TouchControlsUI.tsx
    └── world/
        ├── FoliageScatter.ts
        ├── IslandBuilder.ts
        ├── LevelLoader.ts
        ├── PlacementGrid.ts
        └── VillageBuilder.ts
```

### Source File Inventory (`src/` — 67 files, 22,545 lines)

| File Path | Lines | Description | Flags |
|---|---:|---|---|
| `src/main.tsx` | 10 | React 19 root mount with `StrictMode` rendering `App`. | `WORKING` |
| `src/App.tsx` | 160 | Switches between `?catalog=1` (`CatalogUI`) and `GameApp`; mounts `<canvas>` + `Game`, handles `lobby`/`playing` transitions, resize, and touch controls visibility. | `WORKING` |
| `src/index.css` | 1826 | Global stylesheet for game shell, lobby, HUD, crosshair, touch controls, modals, and onboarding banners. | `MONOLITHIC (>400)` |
| `src/audio/AudioController.ts` | 84 | Schedules ambient wind swells, sparse birdsong, medallion tones, and stream proximity based on hero position. | `WORKING` |
| `src/audio/SoundSynth.ts` | 564 | Procedural Web Audio synthesizer (noise wind bed, birds, footsteps, chimes, hit/jump/dodge/shot SFX, delay reverb). | `MONOLITHIC (>400)` / `WORKING` |
| `src/catalog/AssetRegistry.ts` | 974 | Central metadata + builder registry for 43 cataloged procedural 3D assets (core + Solterra planet assets). | `MONOLITHIC (>400)` / `WORKING` |
| `src/catalog/catalog.css` | 281 | Stylesheet for the `?catalog=1` 3D Asset Catalog viewer. | `WORKING` |
| `src/catalog/CatalogExport.ts` | 424 | Exports single/all asset PDF spec sheets and records turntable video from `CatalogStage`. | `MONOLITHIC (>400)` / `WORKING` |
| `src/catalog/CatalogStage.ts` | 421 | Isolated Three.js preview stage for inspecting assets with wireframe, spin, hero scale ref, and backdrop modes. | `MONOLITHIC (>400)` / `WORKING` |
| `src/catalog/CatalogUI.tsx` | 420 | React UI for browsing, searching, toggling states, and exporting assets from `ASSET_REGISTRY`. | `MONOLITHIC (>400)` / `WORKING` |
| `src/combat/CombatFeedback.ts` | 77 | Coordinates hit flash, knockback, sparks, cross-flashes, trauma camera shake, and `HIT_CONFIRM` events. | `WORKING` |
| `src/combat/CombatVFXPool.ts` | 670 | Pre-allocated pooled additive VFX (traveling laser bolts, muzzle flashes, impact rings, scorches, sparks, cross-flashes, slash ribbons). | `MONOLITHIC (>400)` / `WORKING` |
| `src/combat/combatVisualConfig.ts` | 103 | Single config object for VFX pool sizes, laser bolt/heat tuning, 3-hit sword combo timings, and feedback juice. | `WORKING` |
| `src/combat/ProjectilePool.ts` | 116 | Fixed pool of 50 octahedron energy orbs (primarily used by EnemyBots firing at the hero). | `WORKING` |
| `src/combat/SkillRegistry.ts` | 47 | Static skill registry (`MindSever`, `Dash`, `TetherSlingshot`, `Shield`, `Burst`); runtime map is never read. | `UNUSED/DEAD CODE` (only `SkillId` type used in `CampaignState.ts`) |
| `src/controls/CameraRig.ts` | 280 | Spring-arm 3rd-person / ADS / 1st-person camera with exponential damping, raycast wall occlusion, terrain floor guard, and trauma shake. | `WORKING` |
| `src/controls/CombatController.ts` | 352 | Drives `EXPLORE_MELEE` / `RANGED_AIM` / `FIRST_PERSON` stance machine, sword magnetism/combo, and 3rd-person center-ray gun convergence. | `WORKING` |
| `src/controls/ControllerConfig.ts` | 115 | Centralized tuning constants for sensitivity, camera offsets/FOVs, locomotion, coyote time, dash, and combat. | `WORKING` |
| `src/controls/InputController.ts` | 653 | Unified zero-allocation input adapter for desktop (keyboard + pointer-lock mouse), touch controls, and W3C Gamepad API with 150ms buffering. | `MONOLITHIC (>400)` / `WORKING` |
| `src/controls/PlayerLocomotion.ts` | 102 | Camera-relative WASD velocity computation and stance-based facing (`dampYaw`). | `WORKING` |
| `src/core/AssetDisposal.ts` | 45 | Recursively disposes geometries, materials, and textures in a `THREE.Group` while skipping `userData.sharedResource`. | `WORKING` |
| `src/core/Engine.ts` | 256 | Owns Three.js `Scene`, `PerspectiveCamera`, `CameraRig`, `WebGLRenderer`, golden-hour lights, throttled shadows, PMREM env, and sky dome shader. | `WORKING` |
| `src/core/EventBus.ts` | 110 | Typed pub/sub event bus bridging engine systems and React UI. | `WORKING` |
| `src/core/Game.ts` | 864 | Top-level game orchestrator: level loading, fixed update loop, combat execution, heat synergy, interactables, exit portal, and lobby guest spawning. | `MONOLITHIC (>400)` / `WORKING` |
| `src/core/GameLoop.ts` | 60 | Fixed-timestep (`1/60s`, clamped `maxDt = 0.05s`) `requestAnimationFrame` loop with FPS reporting every 0.5s. | `WORKING` |
| `src/core/Palette.ts` | 220 | Global hex color tokens, co-op cloak/resonance accents, and 8 regional biome palettes. | `WORKING` |
| `src/core/Physics.ts` | 344 | Collision & boundary math: platform support, horizontal AABB pushout, `SolidCollider` (cylinder/rotated box), water boundary, slope limit, walkable zones. | `WORKING` |
| `src/core/types.ts` | 187 | Core TypeScript interfaces (`LevelDefinition`, `HeroConfig`, `NpcDef`, `PlatformDef`, `HeroInputState`, etc.). | `WORKING` |
| `src/entities/Bird.ts` | 300 | Autonomous perched/flying/landing bird entity that startles when the hero approaches within 3 units. | `WORKING` |
| `src/entities/CharacterFactory.ts` | 739 | Builds stylized 2.5-head toy-figure hero rigs (jacket, scarf, hair/visor, limbs) and the unused `Echo` spirit rig. | `MONOLITHIC (>400)` / `WORKING` (`createEcho` unused in gameplay) |
| `src/entities/EnemyBot.ts` | 314 | Patrol/aggro sentry bot (2 HP) that fires enemy orbs, takes knockback/hit flash, and enters calmed state. | `WORKING` |
| `src/entities/EntityManager.ts` | 40 | Thin loop wrapper calling `update()` on `EnemyBot`, `Wildlife`, and `Bird` arrays. | `WORKING` |
| `src/entities/Hero.ts` | 661 | Local/remote hero entity with locomotion physics, coyote jump, dodge dash, Space Gun & Energy Sword meshes, 3-hit procedural swing, heat glow, and damage flash. | `MONOLITHIC (>400)` / `WORKING` |
| `src/entities/NPC.ts` | 184 | Stylized toy-figure NPC with idle breathing, smooth turn-to-face-player, and proximity cyan diamond badge. | `WORKING` |
| `src/entities/TetherSystem.ts` | 142 | Dynamic glowing catenary ribbon linking multiple hero anchors in-place (`BufferGeometry`). | `UNUSED/DEAD CODE` in gameplay (only mounted in `AssetRegistry.ts` catalog) |
| `src/entities/Wildlife.ts` | 394 | Autonomous roaming `fox`/`deer` entities with hop animation and water avoidance (`hitBySever()` is stubbed to `return false`). | `WORKING` (corruption collar mechanic stubbed/disabled) |
| `src/game/combat/LaserBeamPool.ts` | 123 | Legacy pooled cylinder laser beams. | `UNUSED/DEAD CODE` (superseded by `CombatVFXPool.ts`) |
| `src/game/planets/biomes.ts` | 22 | Preset `LevelBiome` configs (`SUNLIT_MEADOW_BIOME`, `SOLTERRA_BIOME`). | `WORKING` |
| `src/game/planets/planet-registry.ts` | 26 | Registry mapping planet IDs to config, hooks, terrain spec, and builder (currently only `'00_home_planet'`). | `WORKING` |
| `src/game/planets/home-planet/planet.builder.ts` | 514 | Builds Solterra (`240×240`) terrain, ocean, instanced trees/bushes/boulders, skyline, districts, colliders, entities, collectibles, and tablets. | `MONOLITHIC (>400)` / `WORKING` |
| `src/game/planets/home-planet/planet.config.ts` | 190 | Level definition for Solterra (`00_home_planet`): spawn, enemies, wildlife, 5 badges, 4 tablets, 4 NPCs, 10 map landmarks. | `WORKING` |
| `src/game/planets/home-planet/planet.hooks.ts` | 31 | Per-frame live rotations/bobs for orrery, holo globe, bike turntable, observatory ring, and holo ball. | `WORKING` |
| `src/game/planets/home-planet/planet.terrain.ts` | 213 | Continuous `240×240` heightmap, road factor, scatter clearance, vertex coloring, and map color sampling for Solterra. | `WORKING` |
| `src/game/planets/home-planet/planetdesc.md` | 283 | Design/world-bible document for Solterra (Beacon Bay). | Docs |
| `src/game/planets/home-planet/assets/index.ts` | 765 | 19 bespoke Solterra procedural 3D asset builders + `SOLTERRA_ASSET_DEFS` catalog registrations. | `MONOLITHIC (>400)` / `WORKING` |
| `src/game/world/PlanetTerrain.ts` | 98 | Generic `PlanetTerrainSpec` interface and `buildPlanetTerrainMesh()` helper (1 terrain mesh + 1 water plane). | `WORKING` |
| `src/graphics/GeometryCache.ts` | 24 | Map-based `BufferGeometry` cache marking entries `userData.sharedResource = true`. | `WORKING` |
| `src/graphics/MaterialLibrary.ts` | 753 | Shared PBR/vinyl/clay/acrylic/glass/water material factory with custom `onBeforeCompile` clay/wind/Fresnel shaders and procedural PMREM studio environment. | `MONOLITHIC (>400)` / `WORKING` |
| `src/graphics/ParticleSystem.ts` | 369 | Pre-allocated GPU `InstancedMesh` pools for pollen motes (created with count `0` in `Game.ts`), sparks, dust puffs, and shockwave rings. | `WORKING` |
| `src/network/PeerManager.ts` | 112 | PeerJS star-topology room host/join wrapper with reliable & unreliable DataChannels. | `PARTIAL/STUBBED` (lobby-only; disposed when starting gameplay) |
| `src/network/StateSerializer.ts` | 39 | Defines `WorldSnapshot`, `ReliableNetEvent`, and unused `encodeInput`/`encodeSnapshot` helpers. | `PARTIAL/STUBBED` |
| `src/state/CampaignState.ts` | 91 | `localStorage`-backed campaign progress (`campaign_state_v1`) with 8 hardcoded region IDs; mostly unused by gameplay except `tutorialCompleted`. | `PARTIAL/STUBBED` |
| `src/state/journeyDb.ts` | 106 | IndexedDB wrapper (`idb`, db `'game-db'`) storing `profile` and `journeys`. | `WORKING` |
| `src/state/useGameStore.ts` | 311 | Zustand store for screen state, hero profile, journeys, HUD counters, tablet modal, and FPS. | `WORKING` |
| `src/ui/CinematicPlayer.tsx` | 640 | 3-act animated prologue/intro player with canvas particles and narration. | `MONOLITHIC (>400)` / `UNUSED/DEAD CODE` |
| `src/ui/HUDController.tsx` | 721 | Main gameplay HUD, crosshair + heat arc, pause overlay, lore tablet modal, NPC dialogue, planet map toggle, and unused onboarding banner/task cards. | `MONOLITHIC (>400)` / `WORKING` |
| `src/ui/LobbyUI.tsx` | 253 | Live 3D title screen overlay with Play/Continue/Settings, solo/party drawer, and PeerJS room host/join UI. | `WORKING` |
| `src/ui/MobileControls.tsx` | 1 | One-line re-export shim: `export { TouchControlsUI as MobileControls } from './TouchControlsUI'`. | `WORKING` (unnecessary indirection) |
| `src/ui/NpcDialogue.tsx` | 99 | Glassmorphic multi-line NPC dialogue card supporting optional action buttons (e.g., planet travel). | `WORKING` |
| `src/ui/PlanetMap.tsx` | 367 | Canvas top-down planet map with fog-of-war explored reveal, landmarks, and player facing arrow. | `WORKING` |
| `src/ui/SettingsDrawer.tsx` | 210 | Shared traveler customizer (name, cloak swatch, hood) + audio/controls/resolution/catalog/reset drawer. | `WORKING` |
| `src/ui/TouchControlsUI.tsx` | 285 | Multi-touch mobile overlay: floating joystick, right-half look drag, drag-to-aim FIRE button, AIM toggle, SLASH, JUMP, DASH, READ, VIEW toggle. | `WORKING` |
| `src/world/FoliageScatter.ts` | 1336 | Canonical tree/bush/flower builders (6 canonical trees + bush cluster) and `buildInstancedFromPrototype()` batching helper. | `MONOLITHIC (>400)` / `WORKING` |
| `src/world/IslandBuilder.ts` | 975 | Legacy floating-island platform, cliff, canal, bridge, ruin, and prop builders. | `MONOLITHIC (>400)` / `WORKING` (mostly used by `LevelLoader` fallback & `AssetRegistry`) |
| `src/world/LevelLoader.ts` | 634 | Fallback discrete-platform level loader + shared `createLoreTablet`, `createSymmetryMedallion`, and `createVineStoneGate` builders. | `MONOLITHIC (>400)` / `WORKING` (fallback path; Solterra bypasses `LevelLoader.load`) |
| `src/world/PlacementGrid.ts` | 88 | 2D spatial circle/rect occupancy registry for scatter clearance. | `WORKING` (used by `LevelLoader`, not by `buildSolterraPlanet`) |
| `src/world/VillageBuilder.ts` | 327 | Procedural landing pad, toy spaceship, cottages, lanterns, and telescope builders. | `WORKING` |

**Empty Directories:** `src/assets/` and `src/input/` contain zero files.

**Monolithic Files (>400 lines — 14 files):**
1. `src/index.css` (1,826)
2. `src/world/FoliageScatter.ts` (1,336)
3. `src/world/IslandBuilder.ts` (975)
4. `src/catalog/AssetRegistry.ts` (974)
5. `src/core/Game.ts` (864)
6. `src/game/planets/home-planet/assets/index.ts` (765)
7. `src/graphics/MaterialLibrary.ts` (753)
8. `src/entities/CharacterFactory.ts` (739)
9. `src/ui/HUDController.tsx` (721)
10. `src/combat/CombatVFXPool.ts` (670)
11. `src/entities/Hero.ts` (661)
12. `src/controls/InputController.ts` (653)
13. `src/ui/CinematicPlayer.tsx` (640) — **dead code**
14. `src/world/LevelLoader.ts` (634)
15. `src/audio/SoundSynth.ts` (564)
16. `src/game/planets/home-planet/planet.builder.ts` (514)
17. `src/catalog/CatalogExport.ts` (424)
18. `src/catalog/CatalogStage.ts` (421)
19. `src/catalog/CatalogUI.tsx` (420)

*(Actual count: 19 files over 400 lines.)*

---

## 3. Core Architecture, Game Loop & World Scale

### Entry Point & Boot Sequence
1. `src/main.tsx` mounts `<App />` inside `React.StrictMode`.
2. `src/App.tsx` checks URL query `?catalog=1`. If present, renders standalone `<CatalogUI />` (Asset Library viewer).
3. Otherwise renders `<GameApp />`, which calls `useGameStore.getState().bootstrap()`:
   - Loads `HeroProfile` and `JourneyRecord[]` from IndexedDB (`journeyDb.ts`).
   - Transitions `screen` from `'loading'` → `'lobby'`.
4. When `isLive3D` (`screen === 'lobby' || screen === 'playing'`) becomes `true`, a single `useEffect` creates `new Game(canvas)`, sets `lobbyMode = (screen === 'lobby')`, calls `game.loadLevel(homePlanetConfig, homePlanetHooks)`, and calls `game.start()`.
   - Because `Game` mounts once across `lobby` → `playing`, there is zero scene cut when starting the game.

### Game States / Screens & Transitions
Defined in `src/state/useGameStore.ts`:
- `loading`: Initial splash pill ("Awakening Sanctuary...") while IndexedDB loads.
- `lobby`: Live 3D Solterra scene with slowly swaying high-angle camera (`Engine.updateLobbyCamera`) + floating `LobbyUI` overlay.
- `playing`: Full gameplay with `HUDController`, pointer-lock camera, combat, and optional `MobileControls`.
- Sub-overlays inside `playing` (local React state in `HUDController.tsx` + `EventBus`):
  - **Pause** (`Escape` or Pause button) → emits `GAME_PAUSED`
  - **Settings Drawer** (inside Lobby or Pause)
  - **Planet Map** (`M` or Map button) → emits `MAP_TOGGLE` + `PLAYER_INPUT_LOCKED`
  - **Lore Tablet Modal** (`E` near tablet) → emits `TABLET_OPEN` + `PLAYER_INPUT_LOCKED` (note: `Game.ts` checks `store.activeTablet` separately)
  - **NPC Dialogue** (`E` near NPC) → emits `NPC_DIALOGUE_OPEN` + `PLAYER_INPUT_LOCKED`
  - **Level Complete Modal** → triggered by `LEVEL_COMPLETE`
- **Missing screens:** No dedicated Planet Selector / Star Chart UI, no Loading screen during planet travel, no Game Over screen (0 HP silently resets HP to max and teleports hero to `lastSafePos`).

### Exact Order of Operations in Main Update / Render Loop
`GameLoop.ts` uses a fixed timestep `fixedDt = 1/60`s (`maxDt = 0.05`s clamp) with accumulator. Each `fixedUpdate(dt)` in `src/core/Game.ts`:
1. Guard: return if `!this.loadedLevel` or (`paused && !lobbyMode`).
2. **Hit-stop:** if `hitStopTimer > 0`, decrement timer, update `particles` & `combatVfx`, and **return early** (freezes gameplay).
3. Increment `elapsed`.
4. **Blaster heat cooling:** decay `overheatLockTimer` and `gunHeat`; emit `GUN_HEAT_UPDATE` at ~20Hz (`0.05s`).
5. Update `windUniform`, `MaterialLibrary.setWaterTime`, `heroPosUniform`, `particles.update`, `combatVfx.update`.
6. Update floating bobbing platforms (empty array on Solterra) and rotate crystals (empty array on Solterra).
7. **If `lobbyMode`:** update birds, update `audioController`, call `engine.updateLobbyCamera`, and return.
8. Poll `inputManager.poll(dt)` (zero-allocation unified `InputState`).
9. If `!inputLocked`: handle 1st-person toggle (`V`), weapon toggle (`Q`), look delta + subtle touch aim-assist friction, and scroll zoom.
10. `combat.updateStance(dt, input, hero)` → returns `'EXPLORE_MELEE' | 'RANGED_AIM' | 'FIRST_PERSON'`.
11. Consume `interact` buffer.
12. Branch:
    - If `activeTablet`: close on `E` or `Space`.
    - Else if `inputLocked`: update hero with `LOCKED_LOCOMOTION`.
    - Else: compute camera-relative locomotion (`loco`), call `hero.update(...)` (movement, physics, colliders, water boundary, slope limit, ground detection, animations), call `engine.cameraRig.update(...)` **before** gun raycast, call `camera.updateMatrixWorld(true)`, process gun/sword attacks, emit land/step dust + footsteps.
13. Call `currentHooks?.onUpdate?.(dt, elapsed, loadedLevel)`.
14. Update `audioController.update(...)`.
15. Update `projectiles.update(dt)` and `resolveProjectileHits(...)`.
16. Update `entityManager.updateBotsAndWildlife(...)` and `entityManager.updateBirds(...)`.
17. Update interactables (collectible pickup, tablet prompts, NPC facing/prompts).
18. Update exit portal (hidden dummy on Solterra).
19. Emit `PLAYER_POS_UPDATE` at ~8.3Hz (`0.12s`) for `PlanetMap` fog-of-war.
20. If `inputLocked || activeTablet`, update `cameraRig`.
21. Call `engine.syncAtmosphere(...)` (moves sky dome, updates directional light + throttled shadow map at ~15Hz).
22. After all fixed steps finish, `GameLoop` calls `engine.render()` (single `renderer.render(scene, camera)` pass).

### Planet / Level Loading & Disposal
- `Game.loadLevel(def, hooks)`:
  1. Resets pause/lock/heat/audio controller state.
  2. Calls `engine.clearLevel()` → clears camera occluders, forces shadow map update, calls `AssetDisposal.disposeGroup(this.levelGroup)` which recursively disposes geometries, materials, and attached textures **except** those marked `userData.sharedResource`.
  3. Clears `projectiles` and `combatVfx` pools.
  4. Applies region palette (`MaterialLibrary.applyRegionPalette`) and biome lighting/fog/sky (`engine.applyBiome`).
  5. Calls `PLANET_REGISTRY[def.id]?.build?.(def, this.engine.levelGroup)` (custom continuous terrain builder) or falls back to `LevelLoader.load(def, this.engine.levelGroup)`.
  6. Registers `platformMeshes` and `terrainHeightFn` as camera occluders.
  7. Applies hero profile, spawns hero, emits `LEVEL_STATS`.
- **Disposal note:** `solterraLiveRefs` in `planet.builder.ts` keeps module-level references to previous `THREE.Group`/`THREE.Mesh` objects if not overwritten; `AssetDisposal` skips cached resources, while `Hero.attachWeapons()` allocates 4 unshared `MeshStandardMaterial`s per `buildRig()` without tracking/disposing them.

### Coordinate System, Unit Scale & Planet Geometry Style
- Right-handed Three.js Y-up (`+Y` up, `1 unit ≈ 1 meter`; Hero height ~1.5m, radius `0.45m`).
- **Two terrain styles exist in code:**
  1. **Active (Solterra `00_home_planet`):** Flat-plane continuous **heightmap mesh** (`240×240` units, `128×128` grid segments, circular playable radius `94` units) with vertex colors and a single flat translucent water plane (`y = -0.65`). **Not** a curved sphere and **not** chunked.
  2. **Legacy fallback (`LevelLoader.ts` / `IslandBuilder.ts`):** Discrete flat/elevated `RoundedBoxGeometry` floating island platforms connected by bridges.

---

## 4. Player, Camera, Input & Combat Systems

### Player Locomotion (`src/entities/Hero.ts`, `src/controls/PlayerLocomotion.ts`, `src/core/Physics.ts`)
- **WORKING.**
- Camera-relative horizontal movement via `CameraRig.getForwardXZ()` / `getRightXZ()`.
- Move speed: `6.4 u/s` explore, `5.0 u/s` aiming.
- Exponential accel/decel: ground `22/26`, air `11/4.5`.
- Jump: `jumpVelocity = 10.6`, `gravity = -26.0`, coyote time `0.12s`, input buffer `0.15s`.
- Dodge/Dash: `14.2 u/s` for `0.22s`, cooldown `0.52s`, invulnerability `0.28s`.
- Ground detection: when `terrainHeightFn` is provided, snaps down when `vel.y <= 0 && pos.y <= groundH + 0.08`.
- Collisions (in order):
  1. `resolveHorizontalPlatformCollisions` (legacy platforms)
  2. `resolveSolidColliders` (cylinders + rotated boxes with optional `minY`/`maxY`)
  3. `resolveWaterBoundary` (prevents walking deeper than `waterY - maxWadeDepth`, slides along X/Z)
  4. `resolveSlopeLimit` (`maxRisePerMeter = 1.45`, `stepTolerance = 0.42`, slides along X/Z)
  5. `constrainToWalkableZones` (circular boundary radius `94`)
  6. **Second `resolveSolidColliders` pass** to prevent dash corner-tunneling.
- Out-of-bounds safety: falling below `y = -3.5` teleports back to `lastSafePos`.

### Input System (`src/controls/InputController.ts`, `src/ui/TouchControlsUI.tsx`, `src/controls/ControllerConfig.ts`)
- **WORKING** across all 3 modalities with auto-switching (`keyboard_mouse` | `touch` | `gamepad`):
  - **Desktop:** `WASD`/Arrows move, Mouse look (pointer lock + drag fallback, clamped `±150px` spike guard), Scroll zoom, `LMB` sword (or gun if aiming / gun selected via `1`/`Q`), `RMB` hold ADS, `Q` toggle weapon, `1` gun / `2` sword, `Space` jump, `Shift` dash, `E` interact, `V` 1st/3rd person, `M` map, `Esc` pause.
  - **Touch:** Independent `pointerId` tracking on left floating joystick (10% deadzone), right-half look drag, `VIEW` toggle, `AIM` toggle, drag-to-aim `FIRE` button, `SLASH`, `DASH`, `JUMP`, contextual `READ`.
  - **Gamepad (W3C Gamepad API):** Radial deadzone `0.15`, L-Stick move, R-Stick look, `A` jump, `B`/`LB` dash, `X` dedicated sword, `Y` interact, `RB` weapon toggle, `LT` ADS, `RT` fire/sword, `Select`/`R3` camera toggle, `Start` pause.
- Note: `InputController.poll(dt)` uses zero per-frame allocations and `0.15s` action buffering.

### Camera System (`src/controls/CameraRig.ts`, `src/core/Engine.ts`)
- **WORKING.**
- Spring-arm orbit camera with 360° yaw and pitch clamped to `[-60°, +75°]`.
- 3 stances blended with exponential damping:
  - `EXPLORE_MELEE`: FOV `54°`, distance `6.2`, right offset `0.0`, up `0.25`.
  - `RANGED_AIM` (OTS ADS): FOV `46°`, distance `3.8`, right offset `0.88`, up `0.16`.
  - `FIRST_PERSON`: FOV `68°`, eye height `1.24`, hides hero head mesh only so arms/weapon stay visible.
- Anti-clipping: raycasts `occluders` (`platformMeshes`), pulls in **instantly**, recovers smoothly (`speed = 10.0`). Also enforces terrain floor guard (`ground + 0.5`).
- Trauma-based decaying micro camera shake applied after collision clamping.
- **Caveat on Solterra:** `buildSolterraPlanet()` returns `platformMeshes: []`, so camera anti-clipping only guards against **terrain height**, NOT against buildings, arches, observatory dome, or boulders.

### Combat & Tools (`src/controls/CombatController.ts`, `src/combat/CombatVFXPool.ts`, `src/combat/CombatFeedback.ts`, `src/combat/ProjectilePool.ts`, `src/entities/Hero.ts`)
- **WORKING.**
- **Energy Sword (default weapon):** 3-hit procedural combo (`anticipation` → `active` → `recovery`) with wide finisher on hit 3, forward lunge impulse (`5.8`), soft forward-cone magnetism (wider cone on touch), curved additive slash ribbon, cross-flash, directional sparks, hit-stop (`42ms` / `58ms`), and heat-cooling synergy (`-0.4` blaster heat per sword hit).
- **Space Gun:** Hold `RMB` (or select gun with `1`/`Q`). Accurate 3rd-person center-screen raycast convergence (`gunMaxRange = 100`) with close-range backward-angle clamp. Fires fast pooled traveling bolts (`64 u/s`, 2-layer additive cylinders) from muzzle tip. Builds heat (`+0.16/shot`), overheats at `0.99` (`0.85s` lockout), shifts vent/halo color cyan → orange.
- **Object Pooling:** `CombatVFXPool` pre-allocates 14 bolts, 8 muzzle flashes, 14 impact rings, 16 scorch decals, 64 sparks, 10 cross-flashes, 6 slash ribbons. `ProjectilePool` pre-allocates 50 orbs (enemy bots use this). Zero per-frame alloc/dispose during combat.
- **Legacy dead module:** `src/game/combat/LaserBeamPool.ts` is unused.

---

## 5. Planet & Asset Pipeline

### How a Planet Is Defined & Built
1. **Contract:** `PlanetEntry` in `src/game/planets/planet-registry.ts` binds `{ id, config, hooks, terrain, build }`.
2. **Terrain:** Continuous heightmap + biome colors via `PlanetTerrainSpec` (`src/game/world/PlanetTerrain.ts`), rendered as 1 vertex-colored `MeshStandardMaterial` (`flatShading: true`) + 1 translucent water plane (2 draw calls total).
3. **Assets:** **100% procedural Three.js primitives** (`RoundedBoxGeometry`, `CylinderGeometry`, `TorusGeometry`, `LatheGeometry`, `ExtrudeGeometry`, `TubeGeometry`). **Zero GLB/GLTF models, zero external image textures.**
4. **Asset Library:** 43 assets registered in `src/catalog/AssetRegistry.ts` (including Solterra's 19 bespoke builders from `src/game/planets/home-planet/assets/index.ts`), viewable and exportable to PDF/video at `?catalog=1`.
5. **Instancing:** Trees (`tree_oak_broad`, `tree_oak_tall`, `tree_oak_twin`, `tree_pine_classic`, `tree_pine_spire`), bushes (`foliage_bush_cluster`), and coastal boulders (`solterra:boulder_coastal`) are batched via `buildInstancedFromPrototype()`.

### Lighting, Skybox, Fog, Materials & Post-Processing
- **Sky:** Custom GLSL `ShaderMaterial` sphere (`createSkyDome`, radius `120`, `BackSide`, `depthWrite: false`) blending fog horizon color → zenith cerulean with warm glow band.
- **Fog:** Linear `THREE.Fog(tintedFog, 24, 72)` — relatively short draw distance for a `240×240` world (cliff skyline beyond ~72 units fades cleanly into haze).
- **Lighting:** 1 `HemisphereLight` + 1 `DirectionalLight` (warm golden-hour sun, `PCFShadowMap` `1024×1024`, ortho bounds `±20`, shadow re-render throttled to ~15Hz or >`0.4m` hero move).
- **Environment & Materials:** Procedural studio PMREM env map (`environmentIntensity: 0.26`). `MaterialLibrary.ts` caches stylized materials with custom `onBeforeCompile` clay tone separation, Fresnel rim, vertical gradient, and wind-sway vertex shader.
- **Post-Processing:** **None** (no `EffectComposer`, no bloom pass, no SSAO). Additive blending is used for glows/VFX to keep mobile frame rates high.

### Inventory of Planets, Hubs & Test Scenes
| ID / Name | Location | Status | What Is Actually Playable Today |
|---|---|---|---|
| **`00_home_planet` — Solterra (Beacon Bay)** | `src/game/planets/home-planet/` | **`WORKING` (only playable planet)** | `240×240` coastal techno-utopia with Launchpad Zero (spaceship, arch, spinning orrery, souvenir pedestals), Horizon Promenade (holo globe, 3 café pods, decorative holo-ball & goals), Gear-Yard Arena (2 sparring Holo-Drones), Relic Garden (gazebo + spinning bicycle + 4 pedestals + 3 plaques), Bot-Dock Pier (wooden pier over water with guardrails, crane, crates, 3 Sweeper-Bots), Skyglass Observatory (hilltop dome + archive terminal), 4 talking NPCs (Rhea, Patch-9, Mylo, Kip), 9 roaming wildlife (fox/deer models), 18 birds, 5 collectible Golden Horizon Badges, and solid colliders + water boundary. |
| **Legacy Platform Levels** | `src/world/LevelLoader.ts` + `src/world/IslandBuilder.ts` | **`PARTIAL/STUBBED` (fallback only)** | The loader code exists, but **zero** platform-based level definitions remain in the repo. |
| **8 Campaign Regions** (`01_europe` .. `08_act5_core_finale`) | `src/core/Palette.ts`, `src/state/CampaignState.ts` | **`PARTIAL/STUBBED`** | Only color palettes and hardcoded region ID strings exist; **no planet configs or terrain exist**. |
| **3D Asset Catalog** (`?catalog=1`) | `src/catalog/` | **`WORKING` (dev tool)** | Interactive studio viewer for all 43 registered assets with state switching, wireframe, hero scale ref, PDF spec export, and video recording. |

---

## 6. Entities, NPCs, Vehicles, Toys & Interactables

| Feature | Status | Details |
|---|---|---|
| **NPCs & Dialogue** | `WORKING` | `src/entities/NPC.ts` + `src/ui/NpcDialogue.tsx`. 4 NPCs on Solterra turn toward player, breathe gently, display floating cyan diamond badge within `3.4m`, open multi-line dialogue on `E`. Action buttons (`targetPlanetId`) are supported by UI/EventBus, though none of Solterra's NPCs currently expose a travel action button (since there is no second planet). |
| **Enemies / Hazards** | `WORKING` (basic) | `src/entities/EnemyBot.ts`. Single enemy archetype (2 HP, patrols radius, fires crimson orbs at `2.35s` interval when player is within `12m`). Calms down on 0 HP (drops height, turns teal). No melee enemies, no bosses, no environmental hazards. |
| **Wildlife & Birds** | `WORKING` (basic) | `src/entities/Wildlife.ts` (`fox`/`deer` models labeled as Robo-Corgis/critters in config; wander randomly, avoid water). `src/entities/Bird.ts` (18 perched/flying birds that startle within `3m`). Wildlife corruption collar is built visually but disabled (`visible = false`, `hitBySever()` returns `false`). |
| **Collectibles** | `WORKING` | 5 Golden Horizon Badges (`collectibles` in `planet.config.ts`). Auto-collected on proximity, spin/bob, increment HUD `Shards X/5`. No reward/unlock triggers upon collecting all 5 on Solterra because the exit portal is hidden at `z: -999`. |
| **Lore Tablets / Plaques** | `WORKING` | 4 interactive tablets/plaques on Solterra (`createLoreTablet`), open modal overlay on `E`, close on `E`/`Space`/click. |
| **Interactive Props / Physics Toys** | `PARTIAL/STUBBED` (visual only) | **Not implemented mechanically.** On Solterra, the **Zero-G Jump Pads** (`solterraLiveRefs.jumpPads`), **Mag-Boost Strips**, **Holo-Ball + Goal Posts**, and **Spaceship boarding** are purely decorative meshes with **zero** gameplay triggers or physics interaction in `Game.ts` or `planet.hooks.ts`. |
| **Vehicles / Mounts** | **Not implemented yet** | Spaceship (`VillageBuilder.createSpaceship`) is a static prop with a cylinder collider. |
| **Quests / Objectives / Progression** | `PARTIAL/STUBBED` | Patch-9 mentions Sweeper-Bots and Rhea mentions the Gear-Yard, but there is **no quest tracker, no objective state machine, no badge reward, and no planet unlock loop**. Onboarding `STORY_BANNER_SHOW` / `TUTORIAL_TASK_UPDATE` listeners exist in `HUDController.tsx`, but nothing emits them anymore. |

---

## 7. Multiplayer / Co-op, UI/HUD & Audio

### Multiplayer / Co-op (`src/network/PeerManager.ts`, `src/network/StateSerializer.ts`, `src/ui/LobbyUI.tsx`)
- **Status: `BROKEN` / `PARTIAL/STUBBED` (lobby-only prototype).**
- **Library:** `peerjs` `^1.5.5` (WebRTC star topology, host-authoritative design).
- **Flow:** In `LobbyUI.tsx`, users can open a room (`ODDBIT-XXXX`) or join by code. Reliable + unreliable channels open. `JOIN_CONFIG` spawns a guest hero visual on the host's Solterra spawn hilltop (`Game.spawnLobbyGuest`).
- **Critical Sync Bug:** `PeerManager` is owned by `LobbyUI.tsx`, whose `useEffect` cleanup calls `peerRef.current?.dispose()` as soon as `screen` switches from `'lobby'` to `'playing'`. **Joining/hosting a room disconnects the moment gameplay begins.**
- **What IS synced:** Only `JOIN_CONFIG` (appearance in lobby) and `LEVEL_TRANSITION` (triggers `onBeginJourney`).
- **What is NOT synced yet:** Player positions/yaw/velocity/animations, combat attacks/hits, gun heat, projectiles, enemy state/HP, wildlife, collectibles, tablets, NPC dialogue, world snapshots (`broadcastSnapshot` and `encodeInput` are **never called** anywhere in `src/`).

### UI / HUD (`src/ui/*`)
- **All UI screens & widgets built:**
  - `LobbyUI.tsx`: Live 3D title, Play/Continue/Settings, solo/party drawer, PeerJS host/join.
  - `HUDController.tsx`: Top-left planet name + subtitle + 5-pip HP bar; top-right shards/bots chips, mute + volume slider, weapon toggle (`Gun`/`Sword`), Map, Camera (`1st`/`3rd`), Reset, Pause, Lobby buttons; center crosshair with dynamic bloom, hit-confirm X marker, and SVG blaster heat arc; contextual interact prompt; Pause overlay (with dev FPS & Catalog link); Lore Tablet modal; Level Complete modal.
  - `NpcDialogue.tsx`: Multi-line dialogue card with optional action buttons.
  - `PlanetMap.tsx`: Canvas top-down map with explored fog-of-war (persisted per planet in `localStorage`), landmarks, and player facing arrow.
  - `SettingsDrawer.tsx`: Hero name/cloak/hood customizer, audio mute/volume, control mode (`auto`/`always`/`desktop`), quality toggle (stored in profile, **not wired to renderer DPR/shadow settings**), Catalog link, Reset save button.
  - `TouchControlsUI.tsx`: Full mobile multi-touch layout.
  - `CinematicPlayer.tsx`: Built, **completely unused**.
- **UI ↔ Engine communication:** One-way commands via props/refs (`gameRef.current?.restartLevel()`) and bidirectional events via `EventBus` (`src/core/EventBus.ts`). Zustand (`useGameStore`) mirrors reactive UI slices.

### Audio (`src/audio/SoundSynth.ts`, `src/audio/AudioController.ts`)
- **Approach:** 100% procedural Web Audio API (zero audio files).
- **Triggers wired today:**
  - Ambient stereo wind/noise bed + breathing swells (12–25s) + distant birdsong (5–14s) after first pointer/key gesture.
  - Footsteps (`grass` / `stone` / `wood`) on hero step & landing.
  - Jump, Dodge, Space Gun shot (`playSeverCast`), Hit (`playHit`), Bot calmed, Shard/Badge pickup, Tablet/NPC open chime.
  - Master mute & volume slider wired cleanly to `HeroProfile`.
- **Note:** `AudioController` computes stream proximity from `def.bridges`, which is empty on Solterra, so Beacon Bay ocean has no proximity surf/water audio.

---

## 8. Exact Core Types & Interfaces (Verbatim)

### Planet / World / Level Definition (`src/core/types.ts` & `src/game/world/PlanetTerrain.ts` & `src/game/planets/planet-registry.ts`)

```ts
export interface LevelBiome {
  skyColor: number;
  fogColor: number;
  fogDensity: number;
  sunColor: number;
  hemiSky: number;
  hemiGround: number;
  grassColor: number;
}

export interface LevelDefinition {
  id: string;
  regionId: string;
  name: string;
  subtitle: string;
  biome: LevelBiome;
  spawn: Vec3;
  platforms: PlatformDef[];
  bridges?: BridgeDef[];
  walkableZones?: WalkableZone[];
  symmetryPlates?: SymmetryPlateDef[];
  props: PropDef[];
  enemies: EnemySpawnDef[];
  wildlife: WildlifeSpawnDef[];
  collectibles: CollectibleDef[];
  tablets: TabletDef[];
  npcs?: NpcDef[];
  landmarks?: MapLandmarkDef[];
  distantScenery?: DistantSceneryDef[];
  weather?: 'sunlit' | 'mist' | 'windy' | 'corrupted';
}

export interface PlanetWaterSpec {
  y: number;
  color: number;
  opacity: number;
  roughness?: number;
  metalness?: number;
}

export interface PlanetTerrainSpec {
  size: number;
  playRadius: number;
  segments?: number;
  getHeight: (x: number, z: number) => number;
  getVertexColor: (x: number, z: number, y: number, out: THREE.Color) => void;
  getMapColor: (x: number, z: number, y: number) => string;
  water?: PlanetWaterSpec;
  getRoadFactor?: (x: number, z: number) => number;
  isClearForScatter?: (x: number, z: number, y: number) => boolean;
}

export interface PlanetEntry {
  id: string;
  config: LevelDefinition;
  hooks: LevelHooks;
  terrain?: PlanetTerrainSpec;
  build?: (def: LevelDefinition, parent: THREE.Group) => LoadedLevel;
}
```

### Player State & Input State (`src/core/types.ts` & `src/controls/InputController.ts` & `src/controls/ControllerConfig.ts`)

```ts
export interface HeroConfig {
  id: string;
  name: string;
  resonanceColor: string;
  cloakColor?: string;
  playerIndex?: number;
  outfitType: OutfitType;
  headStyle: HeadStyle;
  weaponConduit: WeaponConduit;
}

export interface HeroInputState {
  moveX: number;
  moveZ: number;
  aimX: number;
  aimY: number;
  aimZ: number;
  hasPointerAim: boolean;
  jumpPressed: boolean;
  dodgePressed: boolean;
  firePressed: boolean;
  interactPressed: boolean;
}

export type InputDeviceKind = 'keyboard_mouse' | 'touch' | 'gamepad';

export type BufferedActionName =
  | 'swordAttack'
  | 'jump'
  | 'dash'
  | 'interact'
  | 'pause'
  | 'weaponToggle'
  | 'toggleFirstPerson';

export interface InputActionState {
  justPressed: boolean;
  isHeld: boolean;
  buffered: boolean;
}

export interface InputState {
  /** Normalized horizontal movement vector (-1..1). */
  moveX: number;
  /** Normalized vertical movement vector (-1..1; -1 = forward / W, +1 = back / S). */
  moveY: number;
  /** Frame camera rotation deltas (already scaled consistently by sensitivity & invertY). */
  lookDeltaX: number;
  lookDeltaY: number;
  /** Edge-triggered sword swing (true when freshly pressed or inside ~150ms buffer). */
  swordAttack: boolean;
  /** True when the user pressed a dedicated sword button (Touch SLASH / Gamepad X). */
  explicitSword: boolean;
  /** True while ADS is active (held on desktop/gamepad, toggled on touch, or during touch fire). */
  aimActive: boolean;
  /** True while ranged fire is held or pressed. */
  fireHeld: boolean;
  /** Edge-triggered toggle for 1st-person / 3rd-person view. */
  toggleFirstPerson: boolean;
  /** Currently active input modality (auto-switches on interaction). */
  activeInputMode: InputDeviceKind;

  /** Scroll wheel zoom delta. */
  zoomDelta: number;
  /** Current pointer lock state (desktop only). */
  pointerLocked: boolean;
  /** Explicit weapon selection request (1 = gun, 2 = sword). */
  selectWeapon: 'gun' | 'sword' | null;
  /** Detailed buffered states for movement/utility actions. */
  actions: Record<BufferedActionName, InputActionState>;
}

export type PlayerStance = 'EXPLORE_MELEE' | 'RANGED_AIM' | 'FIRST_PERSON';
export type WeaponKind = 'sword' | 'gun';
```

*(Note: `HeroInputState` in `src/core/types.ts` is the legacy input type still referenced only by unused `StateSerializer.encodeInput`; live gameplay uses `InputState`.)*

### Entities / NPCs / Enemies / Interactables (`src/core/types.ts` & `src/core/Physics.ts`)

```ts
export interface EnemySpawnDef {
  id: string;
  x: number;
  y: number;
  z: number;
  patrolRadius: number;
}

export interface WildlifeSpawnDef {
  id: string;
  kind: 'fox' | 'deer' | 'boar';
  x: number;
  y: number;
  z: number;
}

export interface CollectibleDef {
  id: string;
  kind: 'shard' | 'empathyHeart';
  x: number;
  y: number;
  z: number;
}

export interface TabletDef {
  id: string;
  x: number;
  y: number;
  z: number;
  title: string;
  lines: string[];
}

export interface NpcActionDef {
  id: string;
  label: string;
  targetPlanetId?: string;
}

export interface NpcDef {
  id: string;
  name: string;
  role: string;
  x: number;
  y: number;
  z: number;
  rotationY?: number;
  cloakColor: string;
  accentColor: string;
  lines: string[];
  actions?: NpcActionDef[];
}

export type SolidCollider =
  | {
      kind: 'cylinder';
      x: number;
      z: number;
      radius: number;
      minY?: number;
      maxY?: number;
    }
  | {
      kind: 'box';
      x: number;
      z: number;
      halfW: number;
      halfD: number;
      rotY?: number;
      minY?: number;
      maxY?: number;
    };
```

### Global Game State / Store (`src/state/useGameStore.ts` & `src/state/journeyDb.ts`)

```ts
export type AppScreen =
  | 'loading'
  | 'lobby'
  | 'playing';

export interface ActiveTablet {
  title: string;
  lines: string[];
}

interface GameUiState {
  screen: AppScreen;
  profile: HeroProfile;
  hasSavedProfile: boolean;
  journeys: JourneyRecord[];
  activeJourneyId: string | null;

  // In-game HUD state
  levelId: string;
  levelName: string;
  levelSubtitle: string;
  hp: number;
  maxHp: number;
  shardsCollected: number;
  shardsTotal: number;
  botsCalmed: number;
  botsTotal: number;
  animalsFreed: number;
  animalsTotal: number;
  activeTablet: ActiveTablet | null;
  nearbyInteractLabel: string | null;
  levelCompleted: boolean;
  isTouchDevice: boolean;
  fps: number;

  // Persistence & navigation actions
  bootstrap: () => Promise<void>;
  setScreen: (screen: AppScreen) => void;
  updateProfile: (patch: Partial<HeroProfile>) => Promise<void>;
  createJourney: (name: string, partyMembers: string[]) => Promise<JourneyRecord>;
  launchJourney: (journeyId: string) => void;
  markIntroSeenAndPlay: () => Promise<void>;
  removeJourney: (journeyId: string) => Promise<void>;
  wipeAllSaves: () => Promise<void>;

  // In-game HUD actions
  setLevelStats: (stats: {
    levelId: string;
    levelName: string;
    levelSubtitle: string;
    shardsTotal: number;
    botsTotal: number;
    animalsTotal: number;
  }) => void;
  setHp: (hp: number) => void;
  incrementShards: () => void;
  incrementBotsCalmed: () => void;
  incrementAnimalsFreed: () => void;
  setActiveTablet: (tablet: ActiveTablet | null) => void;
  setNearbyInteractLabel: (label: string | null) => void;
  completeCurrentLevel: (levelId: string, levelName: string) => Promise<void>;
  setIsTouchDevice: (isTouch: boolean) => void;
  setFps: (fps: number) => void;
}

export interface HeroProfile {
  id: 'local-hero';
  name: string;
  cloakColor: string;
  tunicColor: string;
  glowColor: string;
  hoodStyle: HoodStyle;
  audioMuted: boolean;
  audioVolume?: number;
  touchMode: TouchControlMode;
  highQuality: boolean;
  createdAt: number;
}
```

---

## 9. Honest Health Check, Bottlenecks & Tech Debt

### Top 5 Architectural & Code-Organization Pain Points
1. **Multiplayer lifecycle is broken by design:** `PeerManager` lives inside `LobbyUI.tsx`, which unmounts on transition to `playing` and destroys the PeerJS connection. Zero gameplay state is serialized or synced.
2. **Dead legacy systems mixed with live architecture:** `CinematicPlayer.tsx` (640 lines), `LaserBeamPool.ts` (123 lines), `TetherSystem.ts` (142 lines, catalog-only), `SkillRegistry.ts` (47 lines), `IslandBuilder.ts` (975 lines, legacy floating platforms), `LevelLoader.ts` (fallback path), `HeroInputState`, and unused onboarding/tutorial event hooks inflate cognitive load and bundle surface.
3. **19 monolithic files (>400 lines):** `src/index.css` (1,826), `FoliageScatter.ts` (1,336), `Game.ts` (864), `Hero.ts` (661), `HUDController.tsx` (721), `MaterialLibrary.ts` (753), `CharacterFactory.ts` (739), and `home-planet/assets/index.ts` (765) combine many responsibilities in single files.
4. **Decorative vs. systemic gap:** Solterra visually promises jump pads, mag-boost strips, a bouncy holo-ball with goals, a boarding spaceship, and souvenir pedestals — **none** have gameplay logic yet.
5. **Two competing persistence/config systems:** `CampaignState` (`localStorage`, 8 old Earth-continent region IDs `01_europe`..`08_act5_core_finale`) coexists awkwardly with `journeyDb` (IndexedDB) and the new sci-fi planet direction (`Solterra`).

### Performance Risks
- **Material/Geometry leaks:**
  - `Hero.attachWeapons()` allocates 4 new `MeshStandardMaterial`s every time `buildRig()` runs (e.g., on every profile customization tweak in `SettingsDrawer`) without disposing the previous ones.
  - `planet.builder.ts` creates inline `MeshStandardMaterial`s for pier deck, trim, piles, cover blocks, and dummy portal instead of reusing `MaterialLibrary` (note: `AssetDisposal` handles them on level clear, so they don't leak across planet swaps, but they increase draw/shader state).
- **Camera occlusion blind spot on Solterra:** `buildSolterraPlanet()` passes `platformMeshes: []`, so `CameraRig` only prevents clipping through terrain, not solid buildings/arches/domes. Furthermore, `CombatController.triggerGunShot()` receives that same empty `platformMeshes` array — meaning **Space Gun shots pass straight through buildings, arches, crates, and trees on Solterra** instead of colliding with them!
- **Positive performance practices already in place:** `CombatVFXPool`, `ProjectilePool`, and `ParticleSystem` are all pre-allocated and zero-GC; `FoliageScatter` uses `InstancedMesh`; terrain is 2 draw calls; shadows are throttled to ~15Hz; no heavy post-processing composer; `InputController` is zero-allocation.
- **Unwired setting:** `profile.highQuality` toggle (`Crisp` / `Performance`) in `SettingsDrawer.tsx` is saved to IndexedDB, but `Engine.ts` never reads it to adjust pixel ratio or shadow map size.

### Half-Finished Features & Known Broken Flows
- **Broken:** `PeerManager` disconnects when transitioning from Lobby → Playing.
- **Broken:** Gun raycasts ignore all Solterra architecture/props because `platformMeshes` is empty (same for `CameraRig` wall collision).
- **Stubbed:** `JumpPad`, `MagBoostStrip`, `HoloBall` + goals, `SouvenirPedestal`, `Spaceship` travel.
- **Stubbed:** `Wildlife.hitBySever()` returns `false`; corruption collar hidden.
- **Stubbed:** `HUDController` renders `computeExploredPercent()` using `level.platforms` (a single `196×196` box on Solterra) rather than `terrainSpec.playRadius`, making map percentage inaccurate on circular terrain.
- **Stubbed:** `Game.continueToNextLevel()` hardcodes `travelToPlanet('00_home_planet')`.
- **Stubbed:** `0 HP` silently resets HP to 5 and teleports to `lastSafePos` with no feedback/UI.
- **Stubbed:** `EventBus.on(...)` subscriptions inside `Game` constructor are never unsubscribed on `game.dispose()`, which would accumulate duplicate listeners if `Game` is re-mounted (e.g., React `StrictMode` double-invoke in dev).

### `TODO` / `FIXME` Clusters
- **Zero** `TODO`, `FIXME`, `HACK`, or `XXX` comments exist anywhere in `src/` (only false-positive placeholder `"ODDBIT-XXXX"` in `src/ui/LobbyUI.tsx:217`).
