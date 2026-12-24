import type { LevelBiome } from '../../core/types';

export const SUNLIT_MEADOW_BIOME: LevelBiome = {
  skyColor: 0x76b8e3,
  fogColor: 0xdbe6ea,
  fogDensity: 0.014,
  sunColor: 0xffddb0,
  hemiSky: 0xb8dcf5,
  hemiGround: 0x2b324c,
  grassColor: 0x5c8d62,
};

/** Bright, optimistic coastal techno-utopia palette for Solterra (Beacon Bay). */
export const SOLTERRA_BIOME: LevelBiome = {
  skyColor: 0x3da1ee,
  fogColor: 0xd8f1fa,
  fogDensity: 0.004,
  fogNear: 125,
  fogFar: 290,
  sunColor: 0xffebd0,
  hemiSky: 0xaedfff,
  hemiGround: 0x6f7f64,
  grassColor: 0x4ca66d,
};
