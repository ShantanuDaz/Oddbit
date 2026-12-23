---
name: tunic-lean-3d-style
description: >-
  Visual style, camera, lighting, and high-performance Lean 3D (Three.js)
  rendering guidelines for Woven, inspired by Tunic's miniature diorama
  aesthetic. Load when building scenes, cameras, characters, props, shaders,
  or level geometry.
---

# Woven Visual & Performance Guide: *Tunic*-Inspired Lean 3D

Use this guide whenever implementing 3D visuals, camera framing, lighting, characters, or level geometry in *Woven*.

## 1. Camera & Diorama Framing (*Tunic* Feel)
- **Narrow-FOV Isometric Diorama Camera:** Use a `THREE.PerspectiveCamera` with a narrow FOV (`28°–35°`) positioned at an elevated `45°` diagonal pitch (e.g., offset `(16, 18, 16)` from the target) rather than a wide-angle or pure orthographic camera.
  - *Why:* Preserves the clean, architectural `45°` isometric look while adding subtle perspective convergence so **jumping, ledge height, and dodging distances** are immediately readable.
- **Per-Player Follow Camera:** Players move freely (no physical tether leash). Smoothly damp the camera to follow the local player's hero, with optional subtle bias toward nearby partners or edge indicators when far apart.

## 2. Visual Aesthetic (Sunlit Miniature Diorama)
- **Geometry:** Crisp, flat-shaded low-poly primitives (`BoxGeometry`, `CylinderGeometry`, `ConeGeometry`, `IcosahedronGeometry`, `OctahedronGeometry`) with `flatShading: true`.
- **Proportions & Readability:**
  - Chunky, toy-like architectural proportions: thick stone ledges, stepped terraces, clean walkable paths vs. overgrown moss/foliage borders, and clear drop-off silhouettes.
  - Distinct color separation between walkable ground, climbable/jumpable steps, hazards, and background props.
- **Palette & Lighting:**
  - Warm sunlit directional key light (`#ffdfb0`) + cool sky/ground hemisphere fill (`#fff3d6` / `#263547`) + soft atmospheric depth (`FogExp2`).
  - Bio-digital accents (glowing roots, energy pulses, harmonic locks, static collars) pop cleanly against natural stone and foliage.

## 3. High-Performance "Lean 3D" Rules (60–120 FPS Target)
- **No Heavy Post-Processing:** Avoid full-screen `UnrealBloomPass` and expensive multi-pass blur chains. Simulate luminous glow using:
  - Emissive materials (`emissiveIntensity`) paired with lightweight **additive-blended (`THREE.AdditiveBlending`) glow halos/billboards** or rim meshes.
- **Blob Shadows over Heavy Shadow Maps:**
  - Use crisp, dark translucent **blob shadow discs** projected onto the ground directly beneath heroes, bots, wildlife, and airborne projectiles.
  - *Bonus:* Blob shadows directly under a jumping hero give *Tunic*-grade spatial feedback for platforming and dodging.
  - Keep real-time `DirectionalLight` shadow maps disabled or limited to a small, static/low-res frustum if needed.
- **Aggressive Draw-Call Batching:**
  - Batch repeated tiles, pillars, grass blades, leaves, and particles using `THREE.InstancedMesh`.
  - Reuse meshes/particles via object pools; avoid per-frame allocations inside the `60Hz` simulation or render loop.
- **Decoupled Simulation:**
  - Keep `60Hz` fixed-timestep movement, jumping (`x, y, z`), dodging, and AABB/cylinder collision in pure TypeScript—completely separate from Three.js rendering and React UI overlays.
