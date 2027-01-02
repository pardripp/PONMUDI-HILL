// Ferns, shrubs, creepers, verge grass, hill grass and rocks beside the road. Pure placement.
import { rng, noise2, smoothstep, clamp } from '../core/noise.js';
import { route, zoneAt } from '../core/route.js';
import { river } from '../core/river.js';
import { Items } from './scatter.js';
import { isTea, sholaPatch, MOSS } from './forest.js';

// Chance per metre of road and side: [fern, shrub, flower, taro]; hue of the grass; share of tall grass
const MIX = {
  highway: { low: [0.05, 0.2, 0.12, 0.1], hue: 0.05, tall: 0.25, petal: [0, 0, 4] }, village: { low: [0.04, 0.16, 0.16, 0.08], hue: 0, tall: 0.12, petal: [4, 0, 3] }, river: { low: [0.3, 0.32, 0.08, 0.3], hue: -0.1, tall: 0.3, petal: [0, 2] },
  forest: { low: [0.95, 0.42, 0.07, 0.24], hue: -0.25, tall: 0.12, petal: [2, 0] }, tea: { low: [0.3, 0.2, 0.12, 0.05], hue: 0, tall: 0.25, petal: [0, 3, 5] }, mist: { low: [0.6, 0.34, 0.14, 0.08], hue: -0.1, tall: 0.35, petal: [2, 1] },
  pine: { low: [0.4, 0.14, 0.04, 0], hue: 0.35, tall: 0.45, petal: [1, 0] }, grassland: { low: [0.12, 0.1, 0.05, 0], hue: 0.7, tall: 0.92, petal: [1] }, summit: { low: [0.1, 0.12, 0.18, 0], hue: 0.5, tall: 0.7, petal: [1, 1, 0] },
};

export async function plantUndergrowth(G, pause) {
  const L = { fern: new Items(), shrub: new Items(), flower: new Items(), taro: new Items(), grass: new Items(), tall: new Items(), creeper: new Items(), rock: new Items() };
  const r = rng(4711), p = {}; let hint = 0;
  const spot = (s, side, d) => { route.pointAt(s, side * (route.halfWidthAt(s) + d), p); return p; };
  const free = (x, z, gap, rad) => G.edge(x, z) >= gap && !G.blocked(x, z, rad) && !(river.query(x, z)?.d < 13.5);
  for (let s = 2; s < route.length - 2; s += 1) {
    if (s % 160 === 0) await pause(); if (route.onBridge(s, 1)) continue;
    const zn = zoneAt(s), m = MIX[zn], high = zn === 'grassland' || zn === 'summit';
    for (const side of [-1, 1]) {
      // verge grass: thick next to the road, thinner further out, broken up by noise
      const reachOut = high ? 34 : zn === 'forest' ? 7 : 12, n = high ? 4 : 3;
      for (let i = 0; i < n; i++) { const t = r(), d = 2.75 + reachOut * t * t + (i === 0 ? 0 : 0.4), q = spot(s + r(), side, d), a = r(), b = r(), c = r(), e = r(); if (noise2(q.x / 6, q.z / 6) < 0.3 && d > 4) continue; if (!free(q.x, q.z, 2.6, 0.1)) continue; if (isTea(G, q.x, q.z) && d > 4.2) continue;
        const g = G.slope(q.x, q.z, 1), tall = a < m.tall * smoothstep(3.2, 5.5, d) + (high ? 0.25 : 0), sc = (tall ? 0.95 : 0.8) + 0.45 * b, y = G.height(q.x, q.z); if (Math.abs(g.gx) + Math.abs(g.gz) > 1.9) continue;
        L[tall ? 'tall' : 'grass'].add(q.x, y - 0.03, q.z, c * 6.283, sc, sc * (0.75 + 0.5 * e) * (d < 3.6 ? 0.62 : 1), g.gx, g.gz, m.hue + (noise2(q.x / 17, q.z / 17) - 0.5) * 0.7 + (e - 0.5) * 0.3, 0.8 + 0.3 * b, c); }
      // low plants, up to 22 m from the road
      m.low.forEach((chance, k) => { const kind = ['fern', 'shrub', 'flower', 'taro'][k]; for (let rep = 0; rep < 2; rep++) { const a = r(), t = r(), b = r(), c = r(), e = r(); if (a > chance * (rep ? 0.8 : 1)) continue; const d = (kind === 'fern' ? 3.0 : 3.7) + (rep ? 7 + 14 * t : 5.5 * t), q = spot(s + b, side, d); if (!free(q.x, q.z, kind === 'fern' ? 2.9 : 3.4, 0.4)) continue; if (isTea(G, q.x, q.z)) continue; if (high && kind !== 'fern' && sholaPatch(q.x, q.z) < 0.2 && t > 0.3) continue;
        const g = G.slope(q.x, q.z, 1), f = clamp(1.15 / (0.01 + Math.hypot(g.gx, g.gz)), 0, 1), sc = (kind === 'fern' ? 0.75 : kind === 'taro' ? 0.9 : 0.85) + 0.75 * c * (d > 6 ? 1.2 : 0.7); L[kind].add(q.x, G.height(q.x, q.z) - 0.05, q.z, e * 6.283, sc, sc * (0.85 + 0.3 * t), g.gx * f, g.gz * f, (e - 0.5) * 0.9 + m.hue * 0.4, 0.78 + 0.36 * b, c, kind === 'flower' ? m.petal[(noise2(q.x / 15, q.z / 15 + 30) * 997 | 0) % m.petal.length] : 0); } });
      // creepers where the hillside was cut
      if (s % 2 === 0 && side === route.uphillSide(s)) for (const d of [3.9, 5.7, 7.5]) { const b = r(), c = r(), q = spot(s + b, side, d + c); if (noise2(q.x / 11 + 3, q.z / 11) < (zn === 'forest' || zn === 'mist' ? 0.4 : 0.52)) continue; const g = G.slope(q.x, q.z, 1), k = Math.hypot(g.gx, g.gz); if (k < 0.45 || k > 1.8) continue; if (!free(q.x, q.z, 3.8, 0.8) || isTea(G, q.x, q.z)) continue; const sc = 0.85 + 0.45 * b; L.creeper.add(q.x, G.height(q.x, q.z) - 0.02, q.z, Math.atan2(-g.gx, -g.gz) + (c - 0.5) * 0.6, sc, sc, g.gx, g.gz, (b - 0.5) * 0.7, 0.75 + 0.3 * c, c); }
      // rocks, in loose groups
      const a = r(), t = r(), c = r(), e = r(); if (a < (high ? 0.05 : zn === 'forest' || zn === 'mist' || zn === 'river' ? 0.085 : 0.035)) { const d = 3.8 + 12 * t * t, big = 0.35 + 1.5 * c * c * (d > 5.5 ? 1.25 : 0.5), q = spot(s, side, d + big * 0.6); for (let k = 0; k < 1 + (e * 3 | 0); k++) { const sc = big * (k ? 0.45 : 1), x = q.x + (k ? Math.sin(k * 2.4 + e * 6) * big * 0.8 : 0), z = q.z + (k ? Math.cos(k * 2.4 + e * 6) * big * 0.8 : 0); if (G.edge(x, z) < 2.8 + sc * 0.65 || G.blocked(x, z, sc * 0.6)) continue; L.rock.add(x, G.height(x, z) - 0.06 * sc, z, e * 6.283 + k, sc, sc * (0.7 + 0.5 * t), 0, 0, 0, 0.8 + 0.4 * e, 0, MOSS[zn]); } }
    }
  }
  for (const [x, z, sc, tall, yaw] of G.rocks) L.rock.add(x, G.height(x, z) - 0.08 * sc, z, yaw, sc, sc * tall, 0, 0, 0, 0.85, 0, 0.5);
  // Boulders and reeds along the river
  for (let t = -230; t < 230; t += 1.6) for (const side of [-1, 1]) { const a = r(), b = r(), c = r(), e = r(), q = river.pointAt(t), o = side * (q.w * (0.72 + 0.5 * a)), h = route.headingAt(route.river.s), x = q.x + Math.sin(h) * o, z = q.z + Math.cos(h) * o; if (Math.abs(t) < 9) continue; const y = G.height(x, z); if (b < 0.55) { const sc = 0.5 + 2.1 * c * c; L.rock.add(x, y - 0.1 * sc, z, e * 6.28, sc, sc * 0.8, 0, 0, 0, 0.72 + 0.3 * e, 0, 0.7); } else if (y > q.y + 0.1) L.tall.add(x, y - 0.05, z, e * 6.28, 1.2, 1.9 + c, 0, 0, 0, 0.9, e); }
  return L;
}
