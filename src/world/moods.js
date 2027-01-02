// The colour mood of each part of the hill, blended along the road: what a film colourist would do scene by scene.
import { lerp, smoothstep } from '../core/noise.js';
import { ZONES } from '../core/route.js';
import { lookOf } from './daylight.js';

const SOFT = 90; // metres over which one biome turns into the next
/** Blend of any per-biome numbers ({ forest: 1, tea: 0.3, ... }) at distance s */
export function zoneBlend(s, table) { let v = table[ZONES[0].id]; for (let i = 1; i < ZONES.length; i++) { const t = smoothstep(ZONES[i].from - SOFT, ZONES[i].from + SOFT, s); if (t <= 0) break; v = lerp(v, table[ZONES[i].id], t); } return v; }

// shade r g b | light r g b | saturation | contrast | bloom
const M = {
  highway:   [0.990, 1.000, 1.000, 1.040, 1.005, 0.945, 1.12, 0.18, 0.075],
  village:   [1.000, 0.995, 0.985, 1.055, 1.005, 0.925, 1.14, 0.18, 0.080],
  river:     [0.965, 1.005, 1.030, 1.020, 1.005, 0.975, 1.08, 0.17, 0.075],
  forest:    [0.940, 1.010, 0.995, 1.045, 1.020, 0.915, 1.10, 0.24, 0.085],
  tea:       [0.970, 1.020, 0.980, 1.025, 1.020, 0.945, 1.16, 0.17, 0.070],
  mist:      [0.950, 1.000, 1.050, 0.985, 1.000, 1.020, 0.92, 0.15, 0.045],
  pine:      [0.950, 0.995, 1.050, 1.005, 1.000, 0.995, 0.95, 0.20, 0.055],
  grassland: [0.990, 1.005, 1.010, 1.040, 1.010, 0.940, 1.14, 0.17, 0.075],
  summit:    [0.975, 1.000, 1.040, 1.055, 1.005, 0.930, 1.14, 0.18, 0.085],
};
const NIGHT = [0.920, 0.985, 1.100, 1.060, 1.000, 0.910, 1.06, 0.10, 0.120], COLS = NIGHT.map((_, i) => Object.fromEntries(ZONES.map((z) => [z.id, M[z.id][i]])));
/** Nine numbers at distance s, written into `out` */
export function moodAt(s, env, out) {
  for (let i = 0; i < 9; i++) out[i] = env.dark ? NIGHT[i] : zoneBlend(s, COLS[i]);
  if (!env.dark) { out[8] += 0.02 * (env.wet || 0) * (1 - (env.mist || 0)); out[6] *= 1 - 0.10 * (env.rain || 0); const g = lookOf(env).grade; for (let i = 0; i < 7; i++) out[i] *= g[i]; out[7] += g[7]; out[8] = Math.max(0.02, out[8] + g[8]); } return out;
}
