# ODDBIT

A joyful, peaceful, and wonderfully weird **1–5 player co-op world-hopping exploration game** built with TypeScript, React 19, Vite 8, and zero-asset Lean 3D **Three.js (`WebGLRenderer`)**.

---

## Vision & Universe

There is **no single fixed theme**—every planet is its own completely new, self-contained experience. One world might be peaceful and sunlit, the next mysteriously ancient, the next delightfully absurd (a **pizza world**, a world where **dogs evolved into humans**, and anything else unusually cool, cute, adventurous, or relaxing).

The goal is simple: **let players enjoy variety—peace, fun, adventure, mystery, and leisure—one tiny surprise world at a time.**

- **Single-Planet Foundation (`00_home_planet`):** Currently focuses on **Home Planet**, a warm, peaceful village sanctuary with cottages, lanterns, rolling meadows, a river with footbridges, ruins, a stargazer hill, roaming wildlife, and your parked **Spaceship**. Basic controls/guide can live right on the home planet rather than on a separate tutorial world.
- **Standalone Experiences:** No rigid linear campaign lockouts—each future planet is a self-contained surprise to explore on foot solo or with **2–5 friends** (the Spaceship is your cozy bridge between worlds, with no space-combat sim).
- **Peaceful Wildlife:** Animals roam freely as living ambient world life (no collars, no freeing mechanic).
- **Weapons:** Toggle freely between your **Space Gun** (`1`, ranged energy shots) and **Energy Sword** (`2`, melee slash).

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

## Tech Stack & Performance Rules

- **Zero External 3D Assets:** Stylized clay/vinyl low-poly diorama built from procedural Three.js geometry (`RoundedBoxGeometry`, `LatheGeometry`, `InstancedMesh`).
- **Lean 3D Rendering:** Dual-mode `PerspectiveCamera` (3rd-person orbit & 1st-person POV), world-space GLSL sky-gradient dome matched to fog, blob contact shadows, throttled `1024×1024` directional shadows (`autoUpdate = false`), solid-platform-only camera occlusion raycasting, DPR capped at `1.25`, **no `UnrealBloomPass`**, and **no ambient glitter/dust motes**.
- **Multiplayer:** PeerJS (WebRTC) host-authoritative star topology for 1–5 players.
- **Planet Map:** Toggleable top-down `<canvas>` map (`M`) with muted, low-detail fog-of-war over unexplored zones and warm detailed landmarks once discovered.
- **UI & Build:** React 19 + React Compiler, Zustand 5, Vite 8, PWA, Oxlint.

---

## Development

```bash
npm install
npm run dev     # local dev server
npm run lint    # oxlint check
npm run build   # TypeScript + production Vite build
```

*Note: `README.md` is the single source-of-truth markdown document for Oddbit.*
