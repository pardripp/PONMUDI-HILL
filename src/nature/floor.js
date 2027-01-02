// What lies and grows on the ground between the bigger plants: fallen leaves and petals, pebbles, logs, tree ferns, wild
// flowers, and weeds at the foot of the walls. Pure placement with its own random numbers, so nothing planted earlier moves.
import { rng, noise2, smoothstep } from '../core/noise.js';
import { route, zoneAt } from '../core/route.js';
import { river } from '../core/river.js';
import { barrierAt } from '../world/barriers.js';
import { hasDrain } from '../world/stations.js';
import { Items } from './scatter.js';
import { isTea } from './forest.js';

// Chance per metre of road and side. `petal`: flower colours that belong there (PETALS in materials.js)
const MIX = {
  highway: { litter: 0.14, pebble: 0.10, log: 0, fern: 0, flower: 0.14, petal: [0, 3, 5] }, village: { litter: 0.10, pebble: 0.10, log: 0, fern: 0, flower: 0.12, petal: [0, 4, 3, 5] },
  river: { litter: 0.45, pebble: 0.3, log: 0.010, fern: 0.05, flower: 0.10, petal: [2, 3] }, forest: { litter: 0.85, pebble: 0.14, log: 0.022, fern: 0.045, flower: 0.10, petal: [2] },
  tea: { litter: 0.30, pebble: 0.14, log: 0, fern: 0, flower: 0.16, petal: [0, 3, 5] }, mist: { litter: 0.55, pebble: 0.14, log: 0.018, fern: 0.05, flower: 0.26, petal: [2, 2, 1] },
  pine: { litter: 0.6, pebble: 0.14, log: 0.012, fern: 0, flower: 0.06, petal: [2, 1] }, grassland: { litter: 0, pebble: 0.22, log: 0, fern: 0, flower: 0.8, petal: [1, 1, 3, 5] }, summit: { litter: 0, pebble: 0.25, log: 0, fern: 0, flower: 1, petal: [1, 1, 3, 5] },
};

export async function plantFloor(G, trees, pause = async () => {}) {
  const L = { litter: new Items(), pebble: new Items(), log: new Items(), treefern: new Items(), wild: new Items(), wallweed: new Items() }, r = rng(90210), p = {};
  const free = (x, z, gap, rad) => G.edge(x, z) >= gap && !G.blocked(x, z, rad) && !(river.query(x, z)?.d < 13.5), spot = (s, side, d) => route.pointAt(s, side * (route.halfWidthAt(s) + d), p);
  const mat = (x, z, sc, hue, light, yaw) => { const g = G.slope(x, z, 1); if (Math.hypot(g.gx, g.gz) > 1.1) return; L.litter.add(x, G.height(x, z), z, yaw, sc, sc, g.gx, g.gz, hue, light, 0); };
  for (let s = 3; s < route.length - 3; s++) {
    if (s % 200 === 0) await pause(); if (route.onBridge(s, 2)) continue; const zn = zoneAt(s), m = MIX[zn], high = zn === 'grassland' || zn === 'summit';
    for (const side of [-1, 1]) {
      // leaves drift together in hollows and along the edge
      for (let k = 0; k < 2; k++) { const a = r(), t = r(), b = r(), c = r(), e = r(), d = k ? 2.3 + 10 * t * t : 2.1 + 1.6 * t, q = spot(s + b, side, d); if (a > m.litter * (k ? 1 : 0.7) || noise2(q.x / 7, q.z / 7) < 0.38 || !free(q.x, q.z, 2.05, 0.5) || isTea(G, q.x, q.z)) continue; mat(q.x, q.z, 0.75 + 0.6 * c, (e - 0.5) * 0.9, 0.75 + 0.35 * b, e * 6.283); }
      { const a = r(), t = r(), b = r(), c = r(), d = 2.15 + 7 * t * t, q = spot(s + b, side, d); if (a < m.pebble && free(q.x, q.z, 2.1, 0.3)) { const g = G.slope(q.x, q.z, 1); if (Math.hypot(g.gx, g.gz) < 1.2) L.pebble.add(q.x, G.height(q.x, q.z) - 0.01, q.z, c * 6.283, 0.8 + 0.7 * b, 0.8 + 0.7 * b, g.gx, g.gz, 0, 0.85 + 0.35 * c, 0, 0.3); } }
      { const a = r(), t = r(), b = r(), c = r(), q = spot(s + b, side, 5.5 + 11 * t); if (a < m.log && free(q.x, q.z, 4.6, 1.6)) { const g = G.slope(q.x, q.z, 1.5), S = Math.hypot(g.gx, g.gz); if (S < 0.8) L.log.add(q.x, G.height(q.x, q.z) - 0.04, q.z, (S > 0.08 ? Math.atan2(g.gx, g.gz) : c * 6) + (c - 0.5) * 0.7, 0.75 + 0.5 * b, 0.85 + 0.6 * c, g.gx, g.gz, 0, 0.8 + 0.25 * b, 0, 0.95); } }
      { const a = r(), t = r(), b = r(), c = r(), e = r(), sc = 0.75 + 0.55 * c, q = spot(s + b, side, 4.8 + 12 * t); if (a < m.fern * (noise2(q.x / 30, q.z / 30) > 0.5 ? 1.7 : 0.35) && free(q.x, q.z, 4.3, 0.8) && !isTea(G, q.x, q.z)) { const y = G.height(q.x, q.z); if (!G.nearBuilding(q.x, q.z, 2.4) && G.fits(q.x, q.z, y, (h) => (h < 1.4 * sc ? 0.4 : 1.75 * sc))) L.treefern.add(q.x, y - 0.05, q.z, e * 6.283, sc, sc * (0.85 + 0.4 * b), 0, 0, (e - 0.5) * 0.5 - 0.1, 0.85 + 0.25 * b, c, 0.8); } }
      // flowers stand in drifts of one colour
      for (let k = 0; k < (high ? 3 : 1); k++) { const a = r(), t = r(), b = r(), c = r(), e = r(), d = 2.5 + (high ? 26 : 5) * t * t, q = spot(s + b, side, d), n = noise2(q.x / 9 + 40, q.z / 9); if (a > m.flower * smoothstep(0.44, 0.62, n) * 1.5 || !free(q.x, q.z, 2.4, 0.2) || isTea(G, q.x, q.z)) continue;
        const g = G.slope(q.x, q.z, 1), sc = 0.75 + 0.6 * c; if (Math.hypot(g.gx, g.gz) > 1.4) continue; L.wild.add(q.x, G.height(q.x, q.z) - 0.02, q.z, e * 6.283, sc, sc, g.gx, g.gz, (e - 0.5) * 0.5, 0.95 + 0.25 * b, c, m.petal[Math.min(m.petal.length - 1, (noise2(q.x / 21 + 7, q.z / 21) * 2 - 0.5) * m.petal.length | 0)] ?? m.petal[0]); }
      // weeds root where the parapet meets the gravel
      const a = r(), b = r(), c = r(), w = barrierAt(s, side), dry = zn === 'highway' || high; if (w && w.kind !== 'bridge' && w.kind !== 'wall' && !hasDrain(s, side) && a < (dry ? 0.45 : 0.6) && noise2(s / 9, side * 5) > 0.42) { const off = w.off - side * (w.kind === 'guardrail' ? -0.1 : 0.07), q = route.pointAt(s + b, off, p), sc = 0.7 + 0.7 * c; L.wallweed.add(q.x, q.y, q.z, q.h + Math.PI / 2, sc, sc, 0, 0, (b - 0.5) * 0.7 + (high ? 0.4 : 0), 0.85 + 0.3 * b, c); }
    }
  }
  // a carpet of petals under every tree in flower
  for (const k of ['broadA', 'broadB']) { const T = trees[k]; if (!T) continue; for (let i = 0; i < T.n; i++) { const hue = T.f[i * 4]; if (hue < 1.5) continue; const x = T.m[i * 16 + 12], z = T.m[i * 16 + 14]; for (let n = 0; n < 7; n++) { const a = n * 2.4 + r(), R = 0.8 + 3.2 * Math.sqrt(n / 7) * (0.7 + 0.6 * r()), b = r(), c = r(), qx = x + Math.sin(a) * R, qz = z + Math.cos(a) * R; if (free(qx, qz, 2.05, 0.5)) mat(qx, qz, 0.8 + 0.5 * b, hue, 0.95 + 0.2 * c, c * 6.283); } } }
  return L;
}
