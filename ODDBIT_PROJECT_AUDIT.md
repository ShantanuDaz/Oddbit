# Oddbit — Complete Technical & Design Audit

> **Audit Scope:** Full repository inspection of `/home/shantanudas/Documents/GitHub/Oddbit` at commit `affac9b` (`src/` total: **17,969 lines** across **71 files**; includes `planetdesc.md`).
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
| **UI Framework** | `react` `^19.3.1` + `react-dom` `^19.3.1` + `lucide-react` `^1.86.0` | Compiled with `babel-plugin-react-compiler` `^1.0.0`. Plain modular CSS (`src/index.css` importing `src/styles/{base,hud,lobby,modals,touch}.css`, plus `src/catalog/catalog.css`). No Tailwind or component library. |
| **State Management** | `zustand` `^5.1.0` + custom `EventBus` (`src/core/EventBus.ts`) | `useGameStore` holds UI/HUD/profile/journey state; `EventBus` bridges imperative Three.js engine ↔ React UI. Persistence via `idb` (`IndexedDB` db `'game-db'`) for profiles/journeys and `localStorage` for map fog-of-war cells (`game:map:<planetId>`). Legacy `CampaignState` (`localStorage`) has been removed. |
| **Audio** | Procedural Web Audio API (`src/audio/SoundSynth.ts`) | Zero audio files. Synthesizes stereo pink/brown noise wind bed with LFOs, distant birdsong, stream proximity, footsteps (`grass`/`stone`/`wood`), chimes, jump/dodge/hit/blaster SFX, and ambient delay reverb. |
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
├── ODDBIT_PROJECT_AUDIT.md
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
    ├── index.css                 # Barrel importing src/styles/*.css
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
    │   └── combatVisualConfig.ts
    ├── controls/
    │   ├── CameraRig.ts
    │   ├── CombatController.ts
    │   ├── ControllerConfig.ts
    │   ├── InputController.ts
    │   └── PlayerLocomotion.ts
    ├── core/
    │   ├── AssetDisposal.ts
    │   ├── CombatRunner.ts
    │   ├── Engine.ts
    │   ├── EventBus.ts
    │   ├── Game.ts
    │   ├── GameLoop.ts
    │   ├── InteractablesSystem.ts
    │   ├── Palette.ts
    │   ├── Physics.ts
    │   └── types.ts
    ├── entities/
    │   ├── Bird.ts
    │   ├── CharacterFactory.ts
    │   ├── EntityManager.ts
    │   ├── Hero.ts
    │   ├── NPC.ts
    │   └── Wildlife.ts
    ├── game/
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
    │   │           ├── index.ts
    │   │           ├── landmarks.ts
    │   │           ├── launchpad.ts
    │   │           ├── promenade.ts
    │   │           └── shared.ts
    │   └── world/
    │       ├── LoreTablet.ts
    │       └── PlanetTerrain.ts
    ├── graphics/
    │   ├── GeometryCache.ts
    │   ├── MaterialLibrary.ts
    │   └── ParticleSystem.ts
    ├── network/
    │   ├── PeerManager.ts
    │   └── StateSerializer.ts
    ├── state/
    │   ├── journeyDb.ts
    │   └── useGameStore.ts
    ├── styles/
    │   ├── base.css
    │   ├── hud.css
    │   ├── lobby.css
    │   ├── modals.css
    │   └── touch.css
    ├── ui/
    │   ├── HUDController.tsx
    │   ├── LobbyUI.tsx
    │   ├── NpcDialogue.tsx
    │   ├── PlanetMap.tsx
    │   ├── SettingsDrawer.tsx
    │   ├── TouchControlsUI.tsx
    │   └── hud/
    │       ├── CrosshairOverlay.tsx
    │       ├── LoreTabletModal.tsx
    │       └── PauseOverlay.tsx
    └── world/
        ├── FoliageScatter.ts
        └── VillageBuilder.ts
```

### Recently Removed Legacy Files (Commit `affac9b`)
- `src/combat/ProjectilePool.ts` (enemy orb pool)
- `src/combat/SkillRegistry.ts`
- `src/entities/EnemyBot.ts`
- `src/entities/TetherSystem.ts`
- `src/game/combat/LaserBeamPool.ts`
- `src/state/CampaignState.ts`
- `src/ui/CinematicPlayer.tsx`
- `src/ui/MobileControls.tsx` (shim removed)
- `src/world/IslandBuilder.ts`
- `src/world/LevelLoader.ts` (types & `createLoreTablet` extracted to `src/game/world/LoreTablet.ts`)
- `src/world/PlacementGrid.ts`
- Empty directories `src/assets/` and `src/input/`

### Source File Inventory (`src/` — 71 files, 17,969 lines)

| File Path | Lines | Description | Flags |
|---|---:|---|---|
| `src/main.tsx` | 10 | React 19 root mount with `StrictMode` rendering `App`. | `WORKING` |
| `src/App.tsx` | 154 | Switches between `?catalog=1` (`CatalogUI`) and `GameApp`; mounts `<canvas>` + `Game`, handles `lobby`/`playing` transitions, resize, and touch controls visibility. | `WORKING` |
| `src/index.css` | 5 | CSS entry point importing modular stylesheets under `src/styles/`. | `WORKING` |
| `src/styles/base.css` | 190 | Base resets, layout shell, and shared typography/surface styles. | `WORKING` |
| `src/styles/hud.css` | 360 | HUD panels, crosshair, heat arc, prompts, and captions. | `WORKING` |
| `src/styles/lobby.css` | 259 | Live 3D title screen and party host/join overlay styles. | `WORKING` |
| `src/styles/modals.css` | 189 | Pause, lore tablet, NPC dialogue, map, and settings modal styles. | `WORKING` |
| `src/styles/touch.css` | 224 | Mobile floating joystick, action buttons, and touch layout styles. | `WORKING` |
| `src/audio/AudioController.ts` | 84 | Schedules ambient wind swells, sparse birdsong, medallion tones, and stream proximity based on hero position. | `WORKING` |
| `src/audio/SoundSynth.ts` | 564 | Procedural Web Audio synthesizer (noise wind bed, birds, footsteps, chimes, hit/jump/dodge/blaster SFX, delay reverb). | `MONOLITHIC (>400)` / `WORKING` |
| `src/catalog/AssetRegistry.ts` | 553 | Central metadata + builder registry for **26** cataloged procedural 3D assets (15 core + 11 `SOLTERRA_ASSET_DEFS`). | `MONOLITHIC (>400)` / `WORKING` |
| `src/catalog/catalog.css` | 281 | Stylesheet for the `?catalog=1` 3D Asset Catalog viewer. | `WORKING` |
| `src/catalog/CatalogExport.ts` | 424 | Exports single/all asset PDF spec sheets and records turntable video from `CatalogStage`. | `MONOLITHIC (>400)` / `WORKING` |
| `src/catalog/CatalogStage.ts` | 421 | Isolated Three.js preview stage for inspecting assets with wireframe, spin, hero scale ref, and backdrop modes. | `MONOLITHIC (>400)` / `WORKING` |
| `src/catalog/CatalogUI.tsx` | 420 | React UI for browsing, searching, toggling states, and exporting assets from `ASSET_REGISTRY`. | `MONOLITHIC (>400)` / `WORKING` |
| `src/combat/CombatFeedback.ts` | 77 | Coordinates hit flash, knockback, sparks, cross-flashes, trauma camera shake, and `HIT_CONFIRM` events. | `WORKING` |
| `src/combat/CombatVFXPool.ts` | 670 | Pre-allocated pooled additive VFX (traveling laser bolts, muzzle flashes, impact rings, scorches, sparks, cross-flashes, slash ribbons). | `MONOLITHIC (>400)` / `WORKING` |
| `src/combat/combatVisualConfig.ts` | 103 | Single config object for VFX pool sizes, laser bolt/heat tuning, 3-hit sword combo timings, and feedback juice. | `WORKING` |
| `src/controls/CameraRig.ts` | 280 | Spring-arm 3rd-person / ADS / 1st-person camera with exponential damping, raycast wall occlusion, terrain floor guard, and trauma shake. | `WORKING` |
| `src/controls/CombatController.ts` | 352 | Drives `EXPLORE_MELEE` / `RANGED_AIM` / `FIRST_PERSON` stance machine, sword magnetism/combo, and 3rd-person center-ray gun convergence. | `WORKING` |
| `src/controls/ControllerConfig.ts` | 115 | Centralized tuning constants for sensitivity, camera offsets/FOVs, locomotion, coyote time, dash, and combat. | `WORKING` |
| `src/controls/InputController.ts` | 653 | Unified zero-allocation input adapter for desktop (keyboard + pointer-lock mouse), touch controls, and W3C Gamepad API with 150ms buffering. | `MONOLITHIC (>400)` / `WORKING` |
| `src/controls/PlayerLocomotion.ts` | 102 | Camera-relative WASD velocity computation and stance-based facing (`dampYaw`). | `WORKING` |
| `src/core/AssetDisposal.ts` | 45 | Recursively disposes geometries, materials, and textures in a `THREE.Group` while skipping `userData.sharedResource`. | `WORKING` |
| `src/core/CombatRunner.ts` | 233 | Extracted per-frame Space Gun & Energy Sword execution, heat accumulation/cooling/overheat lockout, and `GUN_HEAT_UPDATE` emission. | `WORKING` |
| `src/core/Engine.ts` | 256 | Owns Three.js `Scene`, `PerspectiveCamera`, `CameraRig`, `WebGLRenderer`, golden-hour lights, throttled shadows, PMREM env, and sky dome shader. | `WORKING` |
| `src/core/EventBus.ts` | 108 | Typed pub/sub event bus bridging engine systems and React UI. | `WORKING` |
| `src/core/Game.ts` | 541 | Slimmed game orchestrator: planet loading, fixed update loop, delegates combat to `CombatRunner` and world interactions to `InteractablesSystem`. | `MONOLITHIC (>400)` / `WORKING` |
| `src/core/GameLoop.ts` | 60 | Fixed-timestep (`1/60s`, clamped `maxDt = 0.05s`) `requestAnimationFrame` loop with FPS reporting every 0.5s. | `WORKING` |
| `src/core/InteractablesSystem.ts` | 158 | Extracted proximity checks & updates for collectibles (badges), lore tablets, NPC dialogue triggers, and exit portals. | `WORKING` |
| `src/core/Palette.ts` | 136 | Global hex color tokens, co-op cloak/resonance accents, and `01_europe` region palette (legacy region palettes pruned). | `WORKING` |
| `src/core/Physics.ts` | 344 | Collision & boundary math: platform support, horizontal AABB pushout, `SolidCollider` (cylinder/rotated box), water boundary, slope limit, walkable zones. | `WORKING` |
| `src/core/types.ts` | 165 | Core TypeScript interfaces (`LevelDefinition`, `HeroConfig`, `CombatTarget`, `NpcDef`, `PlatformDef`, etc.). Legacy `HeroInputState` & `EnemySpawnDef` removed. | `WORKING` |
| `src/entities/Bird.ts` | 300 | Autonomous perched/flying/landing bird entity that startles when the hero approaches within 3 units. | `WORKING` |
| `src/entities/CharacterFactory.ts` | 533 | Builds stylized 2.5-head toy-figure hero rigs (jacket, scarf, hair/visor, limbs); legacy Echo rig removed. | `MONOLITHIC (>400)` / `WORKING` |
| `src/entities/EntityManager.ts` | 33 | Thin loop wrapper calling `update()` on `Wildlife` and `Bird` arrays. | `WORKING` |
| `src/entities/Hero.ts` | 661 | Local/remote hero entity with locomotion physics, coyote jump, dodge dash, Space Gun & Energy Sword meshes, 3-hit procedural swing, heat glow, and damage flash. | `MONOLITHIC (>400)` / `WORKING` |
| `src/entities/NPC.ts` | 184 | Stylized toy-figure NPC with idle breathing, smooth turn-to-face-player, and proximity cyan diamond badge. | `WORKING` |
| `src/entities/Wildlife.ts` | 345 | Autonomous roaming `fox`/`deer` entities with hop animation and water avoidance. | `WORKING` |
| `src/game/planets/biomes.ts` | 22 | Preset `LevelBiome` configs (`SUNLIT_MEADOW_BIOME`, `SOLTERRA_BIOME`). | `WORKING` |
| `src/game/planets/planet-registry.ts` | 26 | Registry mapping planet IDs to config, hooks, terrain spec, and builder (currently only `'00_home_planet'`). | `WORKING` |
| `src/game/planets/home-planet/planet.builder.ts` | 505 | Builds Solterra (`240×240`) terrain, ocean, instanced trees/bushes/boulders, skyline, districts, colliders, entities, collectibles, and tablets. | `MONOLITHIC (>400)` / `WORKING` |
| `src/game/planets/home-planet/planet.config.ts` | 181 | Level definition for Solterra (`00_home_planet`): spawn, wildlife, 5 Golden Horizon Badges, 4 tablets, 4 NPCs, 10 map landmarks. | `WORKING` |
| `src/game/planets/home-planet/planet.hooks.ts` | 31 | Per-frame live rotations/bobs for orrery, holo globe, bike turntable, observatory ring, and holo ball. | `WORKING` |
| `src/game/planets/home-planet/planet.terrain.ts` | 213 | Continuous `240×240` heightmap, road factor, scatter clearance, vertex coloring, and map color sampling for Solterra. | `WORKING` |
| `src/game/planets/home-planet/planetdesc.md` | 283 | Design/world-bible document for Solterra (Beacon Bay). | Docs |
| `src/game/planets/home-planet/assets/index.ts` | 132 | Barrel re-exporting all 19 Solterra asset builders + `SOLTERRA_ASSET_DEFS` (11 catalog entries). | `WORKING` |
| `src/game/planets/home-planet/assets/shared.ts` | 54 | Shared Solterra color palette (`SOL`) and material helpers. | `WORKING` |
| `src/game/planets/home-planet/assets/launchpad.ts` | 146 | Builders for arcology building, welcome arch, star-map orrery, orbital ring, and souvenir pedestal. | `WORKING` |
| `src/game/planets/home-planet/assets/promenade.ts` | 149 | Builders for holo Earth globe, café pod, mag-boost strip, jump pad, holo ring, holo ball, and goal post. | `WORKING` |
| `src/game/planets/home-planet/assets/landmarks.ts` | 258 | Builders for relic pedestals, relic gazebo, observatory dome, dock crane, golden badge, thruster crate, and coastal boulder. | `WORKING` |
| `src/game/world/LoreTablet.ts` | 144 | Shared `LoadedLevel`/`LevelHooks` interfaces and `createLoreTablet()` builder (extracted from removed `LevelLoader.ts`). | `WORKING` |
| `src/game/world/PlanetTerrain.ts` | 98 | Generic `PlanetTerrainSpec` interface and `buildPlanetTerrainMesh()` helper (1 terrain mesh + 1 water plane). | `WORKING` |
| `src/graphics/GeometryCache.ts` | 24 | Map-based `BufferGeometry` cache marking entries `userData.sharedResource = true`. | `WORKING` |
| `src/graphics/MaterialLibrary.ts` | 753 | Shared PBR/vinyl/clay/acrylic/glass/water material factory with custom `onBeforeCompile` clay/wind/Fresnel shaders and procedural PMREM studio environment. | `MONOLITHIC (>400)` / `WORKING` |
| `src/graphics/ParticleSystem.ts` | 369 | Pre-allocated GPU `InstancedMesh` pools for pollen motes (created with count `0` in `Game.ts`), sparks, dust puffs, and shockwave rings. | `WORKING` |
| `src/network/PeerManager.ts` | 112 | PeerJS star-topology room host/join wrapper with reliable & unreliable DataChannels. | `PARTIAL/STUBBED` (lobby-only; disposed when starting gameplay) |
| `src/network/StateSerializer.ts` | 26 | Defines `PlayerSnapshot`, `WorldSnapshot`, `ReliableNetEvent`, and unused `encodeSnapshot` helper. | `PARTIAL/STUBBED` |
| `src/state/journeyDb.ts` | 106 | IndexedDB wrapper (`idb`, db `'game-db'`) storing `profile` and `journeys`. | `WORKING` |
| `src/state/useGameStore.ts` | 291 | Zustand store for screen state, hero profile, journeys, HUD counters (`shardsCollected`/`shardsTotal`, `hp`), tablet modal, and FPS. | `WORKING` |
| `src/ui/HUDController.tsx` | 327 | Main gameplay HUD coordinating top bar, interact prompt, map toggle (using `terrain.playRadius`), NPC dialogue, and extracted overlays. | `WORKING` |
| `src/ui/hud/CrosshairOverlay.tsx` | 109 | Dynamic crosshair bloom, hit-confirm X marker, and SVG blaster heat arc. | `WORKING` |
| `src/ui/hud/LoreTabletModal.tsx` | 58 | Extracted Lore Tablet modal & Level Complete modal components. | `WORKING` |
| `src/ui/hud/PauseOverlay.tsx` | 77 | Extracted Pause menu overlay with FPS readout, settings toggle, and Catalog link. | `WORKING` |
| `src/ui/LobbyUI.tsx` | 252 | Live 3D title screen overlay with Play/Continue/Settings, solo/party drawer, and PeerJS room host/join UI. | `WORKING` |
| `src/ui/NpcDialogue.tsx` | 99 | Glassmorphic multi-line NPC dialogue card supporting optional action buttons (e.g., planet travel). | `WORKING` |
| `src/ui/PlanetMap.tsx` | 367 | Canvas top-down planet map with fog-of-war explored reveal, landmarks, and player facing arrow. | `WORKING` |
| `src/ui/SettingsDrawer.tsx` | 210 | Shared traveler customizer (name, cloak swatch, hood) + audio/controls/resolution/catalog/reset drawer. | `WORKING` |
| `src/ui/TouchControlsUI.tsx` | 285 | Multi-touch mobile overlay: floating joystick, right-half look drag, drag-to-aim FIRE button, AIM toggle, SLASH, JUMP, DASH, READ, VIEW toggle. | `WORKING` |
| `src/world/FoliageScatter.ts` | 1343 | Canonical tree/bush/flower builders (6 canonical trees + bush cluster) and `buildInstancedFromPrototype()` batching helper. | `MONOLITHIC (>400)` / `WORKING` |
| `src/world/VillageBuilder.ts` | 327 | Procedural landing pad, toy spaceship, cottages, lanterns, and telescope builders. | `WORKING` |

**Monolithic Files (>400 lines — down from 19 to 13):**
1. `src/world/FoliageScatter.ts` (1,343)
2. `src/graphics/MaterialLibrary.ts` (753)
3. `src/combat/CombatVFXPool.ts` (670)
4. `src/entities/Hero.ts` (661)
5. `src/controls/InputController.ts` (653)
6. `src/audio/SoundSynth.ts` (564)
7. `src/catalog/AssetRegistry.ts` (553)
8. `src/core/Game.ts` (541)
9. `src/entities/CharacterFactory.ts` (533)
10. `src/game/planets/home-planet/planet.builder.ts` (505)
11. `src/catalog/CatalogExport.ts` (424)
12. `src/catalog/CatalogStage.ts` (421)
13. `src/catalog/CatalogUI.tsx` (420)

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
- `playing`: Full gameplay with `HUDController`, pointer-lock camera, combat, and optional `TouchControlsUI`.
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
4. **Blaster heat cooling:** `combatRunner.updateCooling(dt, this.hero)` decays `overheatLockTimer` and `gunHeat`, emitting `GUN_HEAT_UPDATE` at ~20Hz (`0.05s`).
5. Update `windUniform`, `MaterialLibrary.setWaterTime`, `heroPosUniform`, `particles.update`, `combatVfx.update`.
6. Update floating bobbing platforms and rotate crystals (both empty arrays on Solterra).
7. **If `lobbyMode`:** update birds, update `audioController`, call `engine.updateLobbyCamera`, and return.
8. Poll `inputManager.poll(dt)` (zero-allocation unified `InputState`).
9. If `!inputLocked`: handle 1st-person toggle (`V`), weapon toggle (`Q`), look delta + subtle touch aim-assist friction, and scroll zoom.
10. `combat.updateStance(dt, input, hero)` → returns `'EXPLORE_MELEE' | 'RANGED_AIM' | 'FIRST_PERSON'`.
11. Consume `interact` buffer.
12. Branch:
    - If `activeTablet`: close on `E` or `Space`.
    - Else if `inputLocked`: update hero with `LOCKED_LOCOMOTION`.
    - Else: compute camera-relative locomotion (`loco`), call `hero.update(...)` (movement, physics, colliders, water boundary, slope limit, ground detection, animations), call `engine.cameraRig.update(...)` **before** gun raycast, call `camera.updateMatrixWorld(true)`, run `combatRunner.step(...)` for gun/sword attacks, emit land/step dust + footsteps.
13. Call `currentHooks?.onUpdate?.(dt, elapsed, loadedLevel)`.
14. Update `audioController.update(...)`.
15. Update `entityManager.updateWildlife(...)` and `entityManager.updateBirds(...)`.
16. Update `interactables.updateInteractables(...)` (collectible pickup, tablet prompts, NPC facing/prompts) and `interactables.updateExitPortal(...)` (hidden dummy on Solterra).
17. Emit `PLAYER_POS_UPDATE` at ~8.3Hz (`0.12s`) for `PlanetMap` fog-of-war.
18. If `inputLocked || activeTablet`, update `cameraRig`.
19. Call `engine.syncAtmosphere(...)` (moves sky dome, updates directional light + throttled shadow map at ~15Hz).
20. After all fixed steps finish, `GameLoop` calls `engine.render()` (single `renderer.render(scene, camera)` pass).

### Planet / Level Loading & Disposal
- `Game.loadLevel(def, hooks)`:
  1. Resets pause/lock/`audioController`/`combatRunner` state.
  2. Calls `engine.clearLevel()` → clears camera occluders, forces shadow map update, calls `AssetDisposal.disposeGroup(this.levelGroup)` which recursively disposes geometries, materials, and attached textures **except** those marked `userData.sharedResource`.
  3. Clears `combatVfx` pool.
  4. Applies region palette (`MaterialLibrary.applyRegionPalette`) and biome lighting/fog/sky (`engine.applyBiome`).
  5. Calls `PLANET_REGISTRY[def.id]?.build?.(def, this.engine.levelGroup)` — **throws an error if no builder is registered** (legacy `LevelLoader` fallback has been removed).
  6. Registers `platformMeshes` and `terrainHeightFn` as camera occluders.
  7. Applies hero profile, spawns hero, emits `LEVEL_STATS`.
- **Disposal note:** `solterraLiveRefs` in `planet.builder.ts` keeps module-level references to previous `THREE.Group`/`THREE.Mesh` objects if not overwritten; `AssetDisposal` skips cached resources, while `Hero.attachWeapons()` allocates 4 unshared `MeshStandardMaterial`s per `buildRig()` without tracking/disposing them.

### Coordinate System, Unit Scale & Planet Geometry Style
- Right-handed Three.js Y-up (`+Y` up, `1 unit ≈ 1 meter`; Hero height ~1.5m, radius `0.45m`).
- **Active terrain style (Solterra `00_home_planet`):** Flat-plane continuous **heightmap mesh** (`240×240` units, `128×128` grid segments, circular playable radius `94` units) with vertex colors and a single flat translucent water plane (`y = -0.65`). **Not** a curved sphere and **not** chunked.
- Legacy discrete floating-island platform loader (`LevelLoader.ts` / `IslandBuilder.ts`) has been completely removed.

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

### Combat & Tools (`src/core/CombatRunner.ts`, `src/controls/CombatController.ts`, `src/combat/CombatVFXPool.ts`, `src/combat/CombatFeedback.ts`, `src/entities/Hero.ts`)
- **WORKING (player weapons & VFX only; no active combat targets on Solterra).**
- **Energy Sword (default weapon):** 3-hit procedural combo (`anticipation` → `active` → `recovery`) with wide finisher on hit 3, forward lunge impulse (`5.8`), soft forward-cone magnetism (wider cone on touch), curved additive slash ribbon, cross-flash, directional sparks, hit-stop (`42ms` / `58ms`), and heat-cooling synergy (`-0.4` blaster heat per sword hit).
- **Space Gun:** Hold `RMB` (or select gun with `1`/`Q`). Accurate 3rd-person center-screen raycast convergence (`gunMaxRange = 100`) with close-range backward-angle clamp. Fires fast pooled traveling bolts (`64 u/s`, 2-layer additive cylinders) from muzzle tip. Builds heat (`+0.16/shot`), overheats at `0.99` (`0.85s` lockout), shifts vent/halo color cyan → orange.
- **Object Pooling:** `CombatVFXPool` pre-allocates 14 bolts, 8 muzzle flashes, 14 impact rings, 16 scorch decals, 64 sparks, 10 cross-flashes, 6 slash ribbons. Zero per-frame alloc/dispose during combat.
- **Target gap:** `CombatTarget` interface is clean and generic, and legacy `EnemyBot` / `ProjectilePool` were removed, so `loadedLevel.targets` is currently **`[]`** on Solterra — players can swing and fire freely, but there are no sparring drones or enemies to hit yet.

---

## 5. Planet & Asset Pipeline

### How a Planet Is Defined & Built
1. **Contract:** `PlanetEntry` in `src/game/planets/planet-registry.ts` binds `{ id, config, hooks, terrain, build }`.
2. **Terrain:** Continuous heightmap + biome colors via `PlanetTerrainSpec` (`src/game/world/PlanetTerrain.ts`), rendered as 1 vertex-colored `MeshStandardMaterial` (`flatShading: true`) + 1 translucent water plane (2 draw calls total).
3. **Assets:** **100% procedural Three.js primitives** (`RoundedBoxGeometry`, `CylinderGeometry`, `TorusGeometry`, `LatheGeometry`, `ExtrudeGeometry`, `TubeGeometry`). **Zero GLB/GLTF models, zero external image textures.**
4. **Asset Library:** **26** assets registered in `src/catalog/AssetRegistry.ts` (15 core + 11 `SOLTERRA_ASSET_DEFS`, backed by 19 bespoke Solterra builders split across `src/game/planets/home-planet/assets/{launchpad,promenade,landmarks,shared}.ts`), viewable and exportable to PDF/video at `?catalog=1`.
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
| **`00_home_planet` — Solterra (Beacon Bay)** | `src/game/planets/home-planet/` | **`WORKING` (only playable planet)** | `240×240` coastal techno-utopia with Launchpad Zero (spaceship, arch, spinning orrery, souvenir pedestals), Horizon Promenade (holo globe, 3 café pods, decorative holo-ball & goals), Gear-Yard Arena (empty arena awaiting new targets), Relic Garden (gazebo + spinning bicycle + 4 pedestals + 3 plaques), Bot-Dock Pier (wooden pier over water with guardrails, crane, crates), Skyglass Observatory (hilltop dome + archive terminal), 4 talking NPCs (Rhea, Patch-9, Mylo, Kip), 9 roaming wildlife (fox/deer models), 18 birds, 5 collectible Golden Horizon Badges, and solid colliders + water boundary. |
| **3D Asset Catalog** (`?catalog=1`) | `src/catalog/` | **`WORKING` (dev tool)** | Interactive studio viewer for all 26 registered assets with state switching, wireframe, hero scale ref, PDF spec export, and video recording. |

---

## 6. Entities, NPCs, Vehicles, Toys & Interactables

| Feature | Status | Details |
|---|---|---|
| **NPCs & Dialogue** | `WORKING` | `src/entities/NPC.ts` + `src/ui/NpcDialogue.tsx`. 4 NPCs on Solterra turn toward player, breathe gently, display floating cyan diamond badge within `3.4m`, open multi-line dialogue on `E`. Action buttons (`targetPlanetId`) are supported by UI/EventBus, though none of Solterra's NPCs currently expose a travel action button (since there is no second planet). |
| **Enemies / Combat Targets** | **Not implemented yet** | Legacy `EnemyBot` and `ProjectilePool` were removed. `CombatTarget` interface exists in `src/core/types.ts` and `CombatRunner` supports it, but `loadedLevel.targets` is `[]` on Solterra. |
| **Wildlife & Birds** | `WORKING` (basic) | `src/entities/Wildlife.ts` (`fox`/`deer` models labeled as Robo-Corgis/critters in config; wander randomly, avoid water). `src/entities/Bird.ts` (18 perched/flying birds that startle within `3m`). |
| **Collectibles** | `WORKING` | 5 Golden Horizon Badges (`collectibles` in `planet.config.ts`). Auto-collected on proximity, spin/bob, increment HUD `Badges X/5`. No reward/unlock triggers upon collecting all 5 on Solterra because the exit portal is hidden at `z: -999`. |
| **Lore Tablets / Plaques** | `WORKING` | 4 interactive tablets/plaques on Solterra (`createLoreTablet`), open modal overlay on `E`, close on `E`/`Space`/click. |
| **Interactive Props / Physics Toys** | `PARTIAL/STUBBED` (visual only) | **Not implemented mechanically.** On Solterra, the **Zero-G Jump Pads** (`solterraLiveRefs.jumpPads`), **Mag-Boost Strips**, **Holo-Ball + Goal Posts**, and **Spaceship boarding** are purely decorative meshes with **zero** gameplay triggers or physics interaction in `Game.ts` or `planet.hooks.ts`. |
| **Vehicles / Mounts** | **Not implemented yet** | Spaceship (`VillageBuilder.createSpaceship`) is a static prop with a cylinder collider. |
| **Quests / Objectives / Progression** | `PARTIAL/STUBBED` | Patch-9 still mentions Sweeper-Bots and Holo-Drones in dialogue, and Rhea mentions the Gear-Yard, but there is **no quest tracker, no objective state machine, no badge reward, and no planet unlock loop**. Onboarding `STORY_BANNER_SHOW` / `TUTORIAL_TASK_UPDATE` event types remain in `EventBus.ts`, though listeners/emitters are gone. |

---

## 7. Multiplayer / Co-op, UI/HUD & Audio

### Multiplayer / Co-op (`src/network/PeerManager.ts`, `src/network/StateSerializer.ts`, `src/ui/LobbyUI.tsx`)
- **Status: `BROKEN` / `PARTIAL/STUBBED` (lobby-only prototype).**
- **Library:** `peerjs` `^1.5.5` (WebRTC star topology, host-authoritative design).
- **Flow:** In `LobbyUI.tsx`, users can open a room (`ODDBIT-XXXX`) or join by code. Reliable + unreliable channels open. `JOIN_CONFIG` spawns a guest hero visual on the host's Solterra spawn hilltop (`Game.spawnLobbyGuest`).
- **Critical Sync Bug:** `PeerManager` is owned by `LobbyUI.tsx`, whose `useEffect` cleanup calls `peerRef.current?.dispose()` as soon as `screen` switches from `'lobby'` to `'playing'`. **Joining/hosting a room disconnects the moment gameplay begins.**
- **What IS synced:** Only `JOIN_CONFIG` (appearance in lobby) and `LEVEL_TRANSITION` (triggers `onBeginJourney`).
- **What is NOT synced yet:** Player positions/yaw/velocity/animations, combat attacks/hits, gun heat, wildlife, collectibles, tablets, NPC dialogue, world snapshots (`broadcastSnapshot` and `encodeSnapshot` are **never called** anywhere in `src/`).

### UI / HUD (`src/ui/*`, `src/ui/hud/*`)
- **All UI screens & widgets built:**
  - `LobbyUI.tsx`: Live 3D title, Play/Continue/Settings, solo/party drawer, PeerJS host/join.
  - `HUDController.tsx`: Top-left planet name + subtitle + 5-pip HP bar; top-right `Badges X/5` chip, mute + volume slider, weapon toggle (`Gun`/`Sword`), Map, Camera (`1st`/`3rd`), Reset, Pause, Lobby buttons; contextual interact prompt; NPC dialogue; Planet Map toggle.
  - `hud/CrosshairOverlay.tsx`: Dynamic crosshair bloom, hit-confirm X marker, and SVG blaster heat arc.
  - `hud/LoreTabletModal.tsx`: Lore Tablet modal & Level Complete modal.
  - `hud/PauseOverlay.tsx`: Pause overlay with dev FPS readout, Settings drawer, and Catalog link.
  - `NpcDialogue.tsx`: Multi-line dialogue card with optional action buttons.
  - `PlanetMap.tsx`: Canvas top-down map with explored fog-of-war (persisted per planet in `localStorage`), landmarks, and player facing arrow. `HUDController.computeExploredPercent()` now accurately uses `PLANET_REGISTRY[id].terrain.playRadius`.
  - `SettingsDrawer.tsx`: Hero name/cloak/hood customizer, audio mute/volume, control mode (`auto`/`always`/`desktop`), quality toggle (stored in profile, **not wired to renderer DPR/shadow settings**), Catalog link, Reset save button.
  - `TouchControlsUI.tsx`: Full mobile multi-touch layout.
- **UI ↔ Engine communication:** One-way commands via props/refs (`gameRef.current?.restartLevel()`) and bidirectional events via `EventBus` (`src/core/EventBus.ts`). Zustand (`useGameStore`) mirrors reactive UI slices.

### Audio (`src/audio/SoundSynth.ts`, `src/audio/AudioController.ts`)
- **Approach:** 100% procedural Web Audio API (zero audio files).
- **Triggers wired today:**
  - Ambient stereo wind/noise bed + breathing swells (12–25s) + distant birdsong (5–14s) after first pointer/key gesture.
  - Footsteps (`grass` / `stone` / `wood`) on hero step & landing.
  - Jump, Dodge, Space Gun shot (`playBlasterShot`), Hit (`playHit`), Bot calmed, Shard/Badge pickup, Tablet/NPC open chime.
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
  platforms?: PlatformDef[];
  bridges?: BridgeDef[];
  walkableZones?: WalkableZone[];
  props: PropDef[];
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

### Entities / Combat Targets / Interactables (`src/core/types.ts` & `src/core/Physics.ts`)

```ts
export interface CombatTarget {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly calmed: boolean;
  hitBySever(): boolean;
  applyHitReaction(dirX: number, dirZ: number, strength: number): void;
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
  kind: 'shard';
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
  }) => void;
  setHp: (hp: number) => void;
  incrementShards: () => void;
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

### Recent Cleanup Wins (Commit `affac9b`)
- Removed **~4,560 net lines** of dead legacy code (`CinematicPlayer`, `IslandBuilder`, `LevelLoader`, `PlacementGrid`, `CampaignState`, `EnemyBot`, `ProjectilePool`, `LaserBeamPool`, `TetherSystem`, `SkillRegistry`, `MobileControls` shim, Echo rig).
- Split monolithic `src/index.css` into 5 focused stylesheets under `src/styles/`.
- Split `Game.ts` (864 → 541 lines) by extracting `CombatRunner.ts` and `InteractablesSystem.ts`.
- Split `HUDController.tsx` (721 → 327 lines) by extracting `CrosshairOverlay`, `LoreTabletModal`, and `PauseOverlay`.
- Split `home-planet/assets/index.ts` (765 → 132 lines) into `launchpad.ts`, `promenade.ts`, `landmarks.ts`, and `shared.ts`.
- Fixed `computeExploredPercent()` in `HUDController.tsx` to use `PLANET_REGISTRY[id].terrain.playRadius`.
- Fixed `EventBus` listener cleanup in `Game.dispose()` via `eventUnsubs`.

### Remaining Architectural & Code-Organization Pain Points
1. **Multiplayer lifecycle is broken by design:** `PeerManager` lives inside `LobbyUI.tsx`, which unmounts on transition to `playing` and destroys the PeerJS connection. Zero gameplay state is serialized or synced.
2. **Decorative vs. systemic gap:** Solterra visually promises jump pads, mag-boost strips, a bouncy holo-ball with goals, a boarding spaceship, and souvenir pedestals — **none** have gameplay logic yet.
3. **No active combat targets:** `CombatTarget` and `CombatRunner` are ready, but removing `EnemyBot` left `targets: []` on Solterra (and Patch-9/Rhea dialogue still references Holo-Drones and Sweeper-Bots).
4. **Remaining monolithic files (13 files >400 lines):** `FoliageScatter.ts` (1,343), `MaterialLibrary.ts` (753), `CombatVFXPool.ts` (670), `Hero.ts` (661), `InputController.ts` (653), `SoundSynth.ts` (564), `AssetRegistry.ts` (553), `Game.ts` (541), `CharacterFactory.ts` (533), and `planet.builder.ts` (505).
5. **Minor leftover unused event definitions:** `STORY_BANNER_*`, `TUTORIAL_TASK_UPDATE`, `TUTORIAL_KEY_PRESSED`, `TUTORIAL_COMPLETE`, `CINEMATIC_*`, and `ENTITY_SEVERED` remain in `src/core/EventBus.ts` with no active emitters/listeners.

### Performance Risks
- **Material/Geometry leaks:**
  - `Hero.attachWeapons()` allocates 4 new `MeshStandardMaterial`s every time `buildRig()` runs (e.g., on every profile customization tweak in `SettingsDrawer`) without disposing the previous ones.
  - `planet.builder.ts` creates inline `MeshStandardMaterial`s for pier deck, trim, piles, and dummy portal instead of reusing `MaterialLibrary` (note: `AssetDisposal` handles them on level clear, so they don't leak across planet swaps, but they increase draw/shader state).
- **Camera occlusion & gun raycast blind spot on Solterra:** `buildSolterraPlanet()` passes `platformMeshes: []`, so `CameraRig` only prevents clipping through terrain, not solid buildings/arches/domes. Furthermore, `CombatController.triggerGunShot()` receives that same empty `platformMeshes` array — meaning **Space Gun shots pass straight through buildings, arches, crates, and trees on Solterra** instead of colliding with them.
- **Positive performance practices already in place:** `CombatVFXPool` and `ParticleSystem` are pre-allocated and zero-GC; `FoliageScatter` uses `InstancedMesh`; terrain is 2 draw calls; shadows are throttled to ~15Hz; no heavy post-processing composer; `InputController` is zero-allocation.
- **Unwired setting:** `profile.highQuality` toggle (`Crisp` / `Performance`) in `SettingsDrawer.tsx` is saved to IndexedDB, but `Engine.ts` never reads it to adjust pixel ratio or shadow map size.

### Half-Finished Features & Known Broken Flows
- **Broken:** `PeerManager` disconnects when transitioning from Lobby → Playing.
- **Broken:** Gun raycasts ignore all Solterra architecture/props because `platformMeshes` is empty (same for `CameraRig` wall collision).
- **Stubbed:** `JumpPad`, `MagBoostStrip`, `HoloBall` + goals, `SouvenirPedestal`, `Spaceship` travel.
- **Stubbed:** `Game.continueToNextLevel()` hardcodes `travelToPlanet('00_home_planet')`.
- **Stubbed:** `0 HP` silently resets HP to 5 and teleports to `lastSafePos` with no feedback/UI.
- **Stale dialogue:** Patch-9 references Holo-Drones and Sweeper-Bots that are no longer spawned on Solterra.
