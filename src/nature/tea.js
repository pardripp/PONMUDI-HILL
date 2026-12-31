// Tea estates: waist-high clipped hedges in rows that follow the contour lines, split into plots by footpaths.
import { rng, noise2 } from '../core/noise.js';
import { route } from '../core/route.js';
import { Items } from './scatter.js';
import { isTea } from './forest.js';

const PLOT = 34, ROW = 1.62, STEP = 2.62;
export async function plantTea(G, pause) {
  const tea = new Items(), r = rng(808), spots = []; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let s = route.pinStart[7] - 175; s < route.pinStart[12] - 235; s += 10) { const p = route.pointAt(s); x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
  x0 -= 110; x1 += 110; z0 -= 110; z1 += 110; const cx = Math.ceil((x1 - x0) / PLOT), cz = Math.ceil((z1 - z0) / PLOT), seeds = [];
  for (let j = 0; j < cz; j++) for (let i = 0; i < cx; i++) seeds.push({ x: x0 + (i + 0.2 + 0.6 * r()) * PLOT, z: z0 + (j + 0.2 + 0.6 * r()) * PLOT });
  /** distance to the nearest path between plots (positive inside plot k) */
  const inside = (x, z, k) => { const i = k % cx, j = (k / cx) | 0, c = seeds[k], d0 = Math.hypot(x - c.x, z - c.z); let m = 99; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { if (!a && !b) continue; const I = i + a, J = j + b; if (I < 0 || J < 0 || I >= cx || J >= cz) continue; const q = seeds[J * cx + I]; m = Math.min(m, (Math.hypot(x - q.x, z - q.z) - d0) / 2); } return m; };
  for (let k = 0; k < seeds.length; k++) {
    if (k % 6 === 0) await pause(); const c = seeds[k]; if (G.roadDistance(c.x, c.z) > 150) continue; const g = G.slope(c.x, c.z, 9), S = Math.hypot(g.gx, g.gz); if (S < 0.02) { g.gx = 0.02; }
    const L = Math.hypot(g.gx, g.gz), ux = g.gx / L, uz = g.gz / L, tx = -uz, tz = ux, hue = (r() - 0.5) * 0.5, R = PLOT * 0.95;
    for (let row = -R; row <= R; row += ROW) { const sx = c.x + ux * row, sz = c.z + uz * row, h0 = G.height(sx, sz);
      for (const dir of [1, -1]) { let lat = 0, px = sx, pz = sz; for (let t = dir > 0 ? STEP / 2 : STEP / 2; t < R; t += STEP) {
        // walk along the row, sliding up or down the slope to stay level
        let x = sx + tx * t * dir + ux * lat, z = sz + tz * t * dir + uz * lat; const e = (h0 - G.height(x, z)) / Math.max(0.16, S); const mv = Math.max(-1.1, Math.min(1.1, e)); lat += mv; if (Math.abs(lat) > 9) break; x += ux * mv; z += uz * mv;
        const ax = x - px, az = z - pz; px = x; pz = z; if (inside(x, z, k) < 0.95 + 0.5 * noise2(x / 9, z / 9)) continue; if (!isTea(G, x, z) || G.edge(x, z) < 3.9 || G.blocked(x, z, 1.1)) continue; if (noise2(x / 5 + 60, z / 5) < 0.17) continue;
        const q = G.slope(x, z, 1.2), y = G.height(x, z), yaw = Math.atan2(-az, ax), v = noise2(x * 0.9, z * 0.9); if (Math.abs(q.gx) + Math.abs(q.gz) > 1.3) continue;
        tea.add(x, y - 0.03, z, yaw, 1.02, 0.86 + 0.2 * v, q.gx, q.gz, hue + (v - 0.5) * 0.3, 0.9 + 0.22 * noise2(x / 13, z / 13 + 5), v); } } } }
  // Shade trees: silver oaks in loose lines over the hedges
  G.planted = G.planted || []; for (let k = 0; k < seeds.length; k++) for (let q = 0; q < 2; q++) { const x = seeds[k].x + (r() - 0.5) * 24, z = seeds[k].z + (r() - 0.5) * 24, a = r(), b = r(); if (!isTea(G, x, z) || a > 0.72 || G.blocked(x, z, 1.5)) continue; if (G.edge(x, z) < 8.5) continue; G.planted.push({ kind: 'silveroak', x, z, yaw: a * 9, scale: 0.55 + 0.4 * b, tall: 1.05, hue: (b - 0.5) * 0.3, light: 0.95 + 0.15 * a, ph: b }); }
  return { tea };
}
