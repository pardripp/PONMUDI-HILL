// Which tree stands where. Pure placement: returns one Items list per kind and one list with a far picture of every tree.
import { rng, noise2, fbm, smoothstep } from '../core/noise.js';
import { route, zoneAt } from '../core/route.js';
import { river } from '../core/river.js';
import { CELLS } from './layers.js';
import { Items } from './scatter.js';

// [kind, share, smallest scale, largest scale]; `cover` = chance that a grid spot carries a tree
const MIX = {
  highway: { cover: 0.42, kinds: [['coconutA', 30, 0.8, 1.15], ['coconutB', 22, 0.8, 1.2], ['areca', 9, 0.8, 1.1], ['broadA', 11, 0.7, 1.05], ['broadB', 10, 0.75, 1.1], ['banana', 10, 0.8, 1.15], ['rainB', 3, 0.6, 0.8], ['sapling', 6, 0.8, 1.2]] },
  village: { cover: 0.42, kinds: [['coconutA', 30, 0.8, 1.1], ['coconutB', 24, 0.8, 1.2], ['areca', 13, 0.8, 1.1], ['broadA', 8, 0.7, 1.0], ['broadB', 9, 0.75, 1.0], ['banana', 14, 0.8, 1.2], ['sapling', 5, 0.8, 1.2]] },
  river: { cover: 0.62, kinds: [['bamboo', 10, 0.8, 1.15], ['rainB', 20, 0.65, 0.95], ['broadA', 22, 0.8, 1.2], ['broadB', 16, 0.8, 1.2], ['coconutB', 8, 0.8, 1.1], ['banana', 5, 0.8, 1.1], ['sapling', 15, 0.8, 1.4]] },
  forest: { cover: 0.86, kinds: [['rainA', 24, 0.72, 1.18], ['rainB', 24, 0.7, 1.15], ['broadA', 17, 0.8, 1.35], ['broadB', 11, 0.8, 1.25], ['sapling', 20, 0.8, 1.7], ['bamboo', 4, 0.8, 1.2]] },
  tea: { cover: 0.5, kinds: [['rainA', 14, 0.6, 1.0], ['rainB', 22, 0.6, 1.0], ['broadA', 24, 0.8, 1.2], ['broadB', 14, 0.8, 1.2], ['silveroak', 12, 0.75, 1.1], ['sapling', 14, 0.8, 1.5]] },
  mist: { cover: 0.72, kinds: [['shola', 26, 0.9, 1.7], ['broadB', 22, 0.75, 1.15], ['rainB', 16, 0.5, 0.8], ['broadA', 18, 0.7, 1.05], ['sapling', 14, 0.8, 1.4], ['silveroak', 4, 0.7, 1.0]] },
  pine: { cover: 0.66, kinds: [['pine', 74, 0.7, 1.18], ['silveroak', 8, 0.7, 1.0], ['shola', 9, 0.8, 1.4], ['sapling', 9, 0.7, 1.2]] },
  grassland: { cover: 0.8, kinds: [['shola', 66, 0.75, 1.5], ['broadB', 16, 0.6, 0.9], ['sapling', 18, 0.7, 1.2]] },
  summit: { cover: 0.7, kinds: [['shola', 58, 0.75, 1.4], ['silveroak', 16, 0.6, 0.85], ['broadB', 12, 0.6, 0.9], ['sapling', 14, 0.7, 1.1]] },
};
/** Shola woods sit in the folds of the hills; the open ridges between them are grass */
export const sholaPatch = (x, z) => smoothstep(0.52, 0.6, noise2(x / 95 + 7, z / 95 + 3) + 0.25 * (noise2(x / 23, z / 23) - 0.5));
/** Clearings in the lowland: 0 = open field */
export const grove = (x, z) => smoothstep(0.34, 0.5, noise2(x / 60 + 31, z / 60 + 17));
/** 0..1: planted with tea here? */
export function isTea(G, x, z) { const s = G.sAt(x, z); if (s < route.pinStart[7] - 175 || s > route.pinStart[12] - 235) return false; const rd = G.roadDistance(x, z); if (rd > 118) return false; return noise2(x / 74 + 50, z / 74 + 4) > 0.4 - (rd < 40 ? 0.06 : 0) && G.terrain.steepness(x, z) < 0.24; }

/** Kerala's flowering trees, in loose groups below the mist: 2 gulmohar, 3 konna, 4 poomaruthu, 0 = green */
const SHOW = { highway: 0.16, village: 0.2, river: 0.06, tea: 0.07 };
function flowering(kind, x, z, ph) { if (kind !== 'broadA' && kind !== 'broadB') return 0; const q = (ph * 97.13) % 1, k = noise2(x / 70 + 13, z / 70 + 5); if (q > (SHOW[zoneAt(route.nearest(x, z)?.s ?? 0)] || 0) * (k > 0.45 ? 1.8 : 0.5)) return 0; return 2 + (((k * 9.7 + (ph * 31.7) % 1) | 0) % 3); }

/** How mossy trunks and rocks are, by biome */
export const MOSS = { highway: 0.15, village: 0.15, river: 0.75, forest: 0.9, tea: 0.4, mist: 1, pine: 0.6, grassland: 0.35, summit: 0.3 };

export async function plantForest(G, models, pause) {
  const lists = {}; for (const k of CELLS) lists[k] = new Items(); const far = new Items(), B = G.bounds, r = rng(20260101);
  const place = (kind, x, z, y, yaw, sc, tall, hue, light, ph) => { hue = flowering(kind, x, z, ph) || hue; const sink = 0.12 + 0.25 * sc; lists[kind].add(x, y - sink, z, yaw, sc, sc * tall, 0, 0, hue, light, ph, MOSS[zoneAt(G.sAt(x, z))]); far.add(x, y - sink, z, 0, sc, sc * tall, 0, 0, hue, light, ph, CELLS.indexOf(kind) + ((ph * 4) | 0) / 4); };
  const pick = (k, q) => { let sum = 0; for (const a of k) sum += a[1]; q *= sum; for (const a of k) { q -= a[1]; if (q <= 0) return a; } return k[0]; };
  // Two passes: a fine grid close to the road, a coarse one on the hillsides behind
  for (const [cell, d0, d1] of [[5.2, 0, 62], [9.2, 62, 170], [13, 170, 999]]) {
    let row = 0; for (let z0 = B.z0 + 6; z0 < B.z1 - 6; z0 += cell) { if (++row % 12 === 0) await pause();
      for (let x0 = B.x0 + 6; x0 < B.x1 - 6; x0 += cell) {
        const u = r(), v = r(), a = r(), b = r(), c = r(), d = r(), x = x0 + u * cell, z = z0 + v * cell, rd = G.roadDistance(x, z); if (rd < d0 || rd >= d1 || rd < 5.5) continue;
        const s = G.sAt(x, z), zn = zoneAt(s), mix = MIX[zn]; let p = mix.cover;
        const high = zn === 'grassland' || zn === 'summit'; let y = 0;
        if (high) p *= sholaPatch(x, z) * (rd < 14 ? 0.35 : 1);
        else if (zn === 'highway' || zn === 'village') p *= 0.12 + 0.88 * grove(x, z);
        else if (zn === 'tea' || zn === 'mist') { if (isTea(G, x, z)) continue; p = zn === 'tea' ? 0.85 : p; }
        else if (zn === 'pine') p *= 0.55 + 0.45 * smoothstep(0.3, 0.55, noise2(x / 40, z / 40));
        if (d1 > 900) p *= high ? 1 : 0.97;
        if (a > p) continue; if (G.blocked(x, z, 1.2)) continue;
        const q = river.query(x, z); if (q && q.d < 15.5) continue; if (rd > 8 && G.terrain.steepness(x, z) > 0.5) continue;
        // Never let the approach to a view point grow shut
        const [kind, , lo, hi] = pick(mix.kinds, b), M = models[kind]; let sc = lo + (hi - lo) * c; y = G.height(x, z); const hue = fbm(x / 60, z / 60, 2) * 0.55 + (d - 0.5) * 0.75, light = 0.82 + 0.34 * r(), tall = 0.9 + 0.22 * r(), yaw = r() * 6.283, ph = r();
        const reach = (k, f = sc) => M.reach[Math.min(47, Math.ceil(k / (f * tall)))] * f;
        if (G.fits(x, z, y, (h) => reach(h)) && !G.nearBuilding(x, z, Math.min(6, reach(5) * 0.85 + 0.6))) place(kind, x, z, y, yaw, sc, tall, hue, light, ph);
        else if (rd > 6.5) { // too wide for this spot: try something slimmer before leaving a hole
          const slim = zn === 'highway' || zn === 'village' ? 'areca' : zn === 'pine' ? 'pine' : 'sapling', S = models[slim]; sc = slim === 'pine' ? 0.62 : 0.72 + 0.5 * c; if (G.fits(x, z, y, (h) => S.reach[Math.min(47, Math.ceil(h / (sc * tall)))] * sc) && !G.nearBuilding(x, z, 2.2)) place(slim, x, z, y, yaw, sc, tall, hue, light, ph); }
      } } }
  // Hand-set trees that landmarks, gardens and the tea estate asked for
  const reachOf = (kind, sc, tall) => (h) => models[kind].reach[Math.min(47, Math.ceil(h / (sc * tall)))] * sc;
  for (const t of G.planted) { const y = G.height(t.x, t.z), sc = t.scale ?? 1, tall = t.tall ?? 1; if (G.fits(t.x, t.z, y, reachOf(t.kind, sc, tall)) && !G.nearBuilding(t.x, t.z, Math.min(5, reachOf(t.kind, sc, tall)(5) * 0.8 + 0.4))) place(t.kind, t.x, t.z, y, t.yaw ?? 0, sc, tall, t.hue ?? 0, t.light ?? 1, t.ph ?? 0.3); }
  for (const t of G.giants) if (G.fits(t.x, t.z, t.y, reachOf(t.kind, t.scale, 1))) place(t.kind, t.x, t.z, t.y + 0.3, t.yaw, t.scale, 1, 0, 1, 0.3);
  // The bamboo tunnel: slide each clump outward until its culms clear the traffic, then let the tops meet overhead
  lists.bambooArch = new Items(); for (const t of G.arch) { const n = route.nearest(t.x, t.z), p = {}; for (let d = 0; d < 5; d += 0.4) { route.pointAt(n.s, n.off + Math.sign(n.off) * d, p); const y = G.height(p.x, p.z); if (!G.fits(p.x, p.z, y, reachOf('bambooArch', t.scale, t.tall))) continue; lists.bambooArch.add(p.x, y - 0.3, p.z, t.yaw, t.scale, t.scale * t.tall, 0, 0, t.hue, 1, t.ph); far.add(p.x, y - 0.3, p.z, 0, t.scale * 1.2, t.scale * t.tall * 1.2, 0, 0, t.hue, 1, t.ph, CELLS.indexOf('bamboo') + 0.25); break; } }
  return { lists, far };
}
