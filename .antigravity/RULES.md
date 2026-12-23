# Absolute Rule: Asset Library First

See root [AGENTS.md](../AGENTS.md) for the authoritative workspace rule loaded automatically in every session.

Summary:
- **Never** create ad-hoc or duplicate 3D geometry directly inside game/world/planet builders.
- **Always** create/update the asset in `src/catalog/AssetRegistry.ts` first, then instantiate that exact library asset in the game (using `buildInstancedFromPrototype` when instancing for performance).
- **Delete** any obsolete or mismatched asset code immediately.
