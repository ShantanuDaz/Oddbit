# Oddbit

A joyful, stylized **1–5 player co-op planet-hopping exploration game** built with TypeScript, Three.js (`WebGLRenderer`), React 19, Zustand, and PeerJS — with **zero external 3D or audio assets**.

---

## Overview

Every planet in Oddbit is its own self-contained world, designed to be explored solo or with up to 4 friends over WebRTC (PeerJS).

- **Home Planet — Solterra (`00_home_planet`, Beacon Bay):** A sunlit coastal techno-utopia with Launchpad Zero, Horizon Promenade, the Gear-Yard Arena, the Old-Earth Relic Garden, Bot-Dock Pier, and the Skyglass Observatory.
- **Zero External Assets:** All meshes, textures, shaders, and Web Audio foley are generated procedurally in code.
- **Asset Catalog (`?catalog=1`):** Append `?catalog=1` to the dev URL to browse and inspect every registered 3D asset in isolation.
- **Multiplayer:** Host-authoritative PeerJS star topology (`ODDBIT-XXXX` room codes) for 1–5 players.

---

## Controls

| Action | Desktop (Keyboard + Mouse) | Keyboard-Only | Gamepad |
| :--- | :--- | :--- | :--- |
| Move | `WASD` / Arrows | `WASD` / Arrows | Left Stick |
| Jump | `Space` | `Space` | `A` |
| Dash | `Shift` | `Shift` | `B` / `LB` |
| Weapon Select / Toggle | `1` (Gun) / `2` (Sword) / `Q` | `1` / `2` / `Q` | `RB` |
| Aim & Fire / Slash | `Right-Click` aim + `Left-Click` fire / `Left-Click` slash | `J` / `F` | `LT` + `RT` / `X` |
| Talk / Read | `E` | `E` | `Y` |
| Planet Map | `M` (or HUD `Map` button) | `M` | HUD `Map` |
| Camera (`3rd` / `1st`) | `V` | `V` | HUD toggle |
| Pause | `Esc` | `Esc` | `Start` |

*Touch controls appear automatically on mobile/coarse-pointer devices.*

---

## Development

```bash
npm install
npm run dev     # local dev server (http://localhost:3000)
npm run lint    # oxlint check
npm run build   # TypeScript + production Vite build
```

Open `http://localhost:3000/?catalog=1` to launch the interactive 3D Asset Catalog.
