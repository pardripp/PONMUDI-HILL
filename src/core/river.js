// Kallar river: a meandering channel that crosses under the road at route.river.s
import { route } from './route.js';
const o = route.pointAt(route.river.s), h = route.headingAt(route.river.s);
const ux = -Math.cos(h), uz = Math.sin(h), vx = Math.sin(h), vz = Math.cos(h); // u: downstream (road's right), v: along road
const mean = (t) => 26 * Math.sin(t * 0.011) * Math.min(1, Math.abs(t) / 60) + 9 * Math.sin(t * 0.031 + 1) * Math.min(1, Math.abs(t) / 60);
export const river = {
  halfWidth: 8, tMin: -420, tMax: 420,
  /** t = metres downstream from the bridge */
  pointAt(t) { const m = mean(t); return { x: o.x + ux * t + vx * m, z: o.z + uz * t + vz * m, y: o.y - 5.2 - t * 0.012, w: 8 + 2 * Math.sin(t * 0.05) }; },
  /** distance from channel centre and water height; null when out of range */
  query(x, z) { const dx = x - o.x, dz = z - o.z, t = dx * ux + dz * uz; if (t < -420 || t > 420) return null; const v = dx * vx + dz * vz; if (Math.abs(v) > 90) return null; return { t, d: Math.abs(v - mean(t)), y: o.y - 5.2 - t * 0.012 }; },
};
