// Builds the ground as ONE triangle mesh (pure data, no three.js, runs in node too).
//
// Points are laid out in rows along the road and on a grid that gets coarser away from it, then joined with a Delaunay
// triangulation. The first row IS the edge of the road ribbon and the triangles underneath the road are thrown away,
// so the ground meets the road exactly, can never poke through it on any tier, and has no LOD cracks or popping.
import Delaunator from './lib/delaunator.js';
import { route, ZONES } from '../core/route.js';
import { noise2, fbm, clamp, lerp, smoothstep } from '../core/noise.js';
import { STATIONS, SHOULDER, BRIDGE, verge, roadNormal } from './stations.js';
import { runAt, taper, FACE } from './barriers.js';
import { farHeight, farPoints, outside } from './far-mountains.js';

/** Texture layers, in the order of the texture array */
export const LAYERS = ['grass', 'shola', 'litter', 'soil', 'gravel', 'moss', 'laterite', 'rock'];
const ROWS = [SHOULDER, 1.75, 2.6, 3.9, 5.6, 7.6, 10]; // metres past the asphalt
const pause = () => new Promise((r) => setTimeout(r));

/** Metres between grid points of the ground mesh at this spot */
function gridStep(T, x, z) {
  const d = T.roadDistance(x, z), bare = T.gridHeight(x, z) > 262, q = d < 60 ? null : T.river.query(x, z); // open grassland shows its skyline, so it gets finer steps
  return d < (bare ? 84 : 62) || (q && q.d < 26) ? 4 : d < (bare ? 255 : 170) ? 8 : 16;
}
/** Height of the ground AS DRAWN. Far from the road the mesh is coarser than terrain.height: stand far trees on this. */
export function drawnHeight(T, x, z) {
  const k = gridStep(T, x, z); if (k === 4) return T.height(x, z); const b = T.bounds, gx = clamp((x - b.x0) / k, 0, (b.x1 - b.x0) / k - 0.001), gz = clamp((z - b.z0) / k, 0, (b.z1 - b.z0) / k - 0.001), i = Math.floor(gx), j = Math.floor(gz), u = gx - i, v = gz - j, H = (p, q) => T.gridHeight(b.x0 + p * k, b.z0 + q * k);
  return Math.min(lerp(lerp(H(i, j), H(i + 1, j), u), lerp(H(i, j + 1), H(i + 1, j + 1), u), v), T.gridHeight(x, z) + 0.5 * k);
}

export async function buildTerrain(T) {
  /** Ground height; past either end of the road the bank slopes up to the hill instead of jumping there */
  const ground = (x, z) => {
    const y = T.height(x, z); if (T.roadDistance(x, z) > 20) return y; const n = route.nearest(x, z); if (!n || n.d >= 18 || (n.s > 0.01 && n.s < route.length - 0.01)) return y;
    return lerp(y, T.gridHeight(x, z), smoothstep(3, 18, Math.sqrt(Math.max(0, n.d * n.d - n.off * n.off))));
  };
  const X = [], Y = [], Z = [], EDGE = [], S = [], OFF = []; // S = nearest road distance or -1; OFF = metres past the asphalt
  const cell = 1.5, hash = new Map(), hk = (a, b) => (a + 4000) * 8192 + b + 4000;
  const near = (x, z, r) => { const a = Math.floor(x / cell), b = Math.floor(z / cell), n = Math.ceil(r / cell); for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) { const l = hash.get(hk(a + i, b + j)); if (l) for (const q of l) if (Math.hypot(X[q] - x, Z[q] - z) < r) return true; } return false; };
  const add = (x, y, z, edge, s, off, keep = true) => { const i = X.length; X.push(x); Y.push(y); Z.push(z); EDGE.push(edge ? 1 : 0); S.push(s); OFF.push(off); if (keep) { const k = hk(Math.floor(x / cell), Math.floor(z / cell)), l = hash.get(k); if (l) l.push(i); else hash.set(k, [i]); } return i; };

  // 1. Rows along both edges of the road
  const p = {}, onSpan = (s) => s > BRIDGE.a && s < BRIDGE.b;
  for (let r = 0; r < ROWS.length; r++) {
    let last = -9;
    for (const s of STATIONS) {
      if (onSpan(s)) continue;
      if (r > 2 && s - last < (r > 4 ? 3 : 2) && s !== BRIDGE.a && s !== BRIDGE.b) continue; last = s;
      const w = route.halfWidthAt(s);
      for (const side of [-1, 1]) {
        const off = side * (w + ROWS[r]); route.pointAt(s, off, p);
        if (r === 0) { add(p.x, p.y, p.z, true, s, SHOULDER); continue; }
        // on the inside of a hairpin the outer rows would cross: keep a point only if it really belongs to this station
        const n = route.nearest(p.x, p.z); if (!n || Math.abs(n.d - Math.abs(off)) > 0.35 + r * 0.05 || (r > 2 && near(p.x, p.z, r > 4 ? 1.9 : 1.3)) || (r <= 2 && near(p.x, p.z, 0.3))) continue;
        let y = ground(p.x, p.z);
        if (r === 1) { const q = runAt(s, side); if (q && q.kind === 'wall') y = Math.max(y, route.surfaceY(s, side * w) + q.height * taper(q, s) - 0.07); } // earth fills up behind the breast wall
        add(p.x, y, p.z, false, s, ROWS[r]);
      }
    }
    await pause();
  }
  for (const end of [0, route.length]) for (let o = -4; o <= 4; o++) { const q = route.pointAt(end, o / 5 * (route.halfWidthAt(end) + SHOULDER)); add(q.x, q.y - 0.01, q.z, true, end, 0.4); } // close both ends of the road
  // 2. River bed under the bridge, closed off at both abutments
  for (const end of [BRIDGE.a, BRIDGE.b]) for (let o = -4; o <= 4; o++) { const w = route.halfWidthAt(end) + SHOULDER, off = o * w / 5, q = route.pointAt(end, off); add(q.x, q.y - 0.03, q.z, true, end, -1); }
  for (let s = BRIDGE.a + 0.6; s < BRIDGE.b; s += 1.6) for (let off = -14; off <= 14; off += 2) { const q = route.pointAt(s, off); if (!near(q.x, q.z, 0.5)) add(q.x, T.height(q.x, q.z), q.z, false, s, Math.abs(off)); }
  // 3. Hillside grid: 4 m near the road and the river, 8 m, then 16 m
  const b = T.bounds;
  for (let j = 0; j < b.nz; j++) {
    for (let i = 0; i < b.nx; i++) {
      const x = b.x0 + i * 4, z = b.z0 + j * 4, d = T.roadDistance(x, z), rim = i === 0 || j === 0 || i === b.nx - 1 || j === b.nz - 1;
      const m = gridStep(T, x, z) / 4;
      if (rim || i % m || j % m) continue; // the rim comes from farPoints so both sides share it
      if (d < 22) { const n = route.nearest(x, z); if (n && (n.d < route.halfWidthAt(n.s) + ROWS[ROWS.length - 1] + 1.6 && !(onSpan(n.s) && n.d > 15.5))) { if (!(n.d > route.halfWidthAt(n.s) + 4 && !near(x, z, 2.6))) continue; } }
      const n = d < 40 ? route.nearest(x, z) : null; add(x, ground(x, z), z, false, n ? n.s : -1, n ? n.d - route.halfWidthAt(n.s) : d, false);
    }
    if (j % 60 === 0) await pause();
  }
  // 4. Everything out to the horizon
  farPoints(b, (x, z) => { const d = outside(b, x, z), k = d > 40 ? d * 0.018 : 0; const jx = x + (noise2(x * 0.7, z * 0.7) - 0.5) * k * 2, jz = z + (noise2(x * 0.7 + 9, z * 0.7) - 0.5) * k * 2; add(jx, d > 0 ? farHeight(T, jx, jz) : T.height(x, z), jz, false, -1, 255, false); });
  await pause();

  const N = X.length, xy = new Float64Array(N * 2); for (let i = 0; i < N; i++) { xy[i * 2] = X[i]; xy[i * 2 + 1] = Z[i]; }
  const D = new Delaunator(xy).triangles; await pause();
  // 5. Drop the triangles under the road
  const idx = new Uint32Array(D.length); let m = 0;
  for (let t = 0; t < D.length; t += 3) {
    const a = D[t], c = D[t + 1], d = D[t + 2];
    if (EDGE[a] && EDGE[c] && EDGE[d]) { const n = route.nearest((X[a] + X[c] + X[d]) / 3, (Z[a] + Z[c] + Z[d]) / 3); if (n && !onSpan(n.s) && Math.abs(n.off) < route.halfWidthAt(n.s) + SHOULDER) continue; }
    // delaunator works with y down, our z runs the other way round: swap to face up
    const up = (X[c] - X[a]) * (Z[d] - Z[a]) - (Z[c] - Z[a]) * (X[d] - X[a]) < 0; idx[m++] = a; idx[m++] = up ? c : d; idx[m++] = up ? d : c;
  }
  const index = idx.slice(0, m), pos = new Float32Array(N * 3); for (let i = 0; i < N; i++) { pos[i * 3] = X[i]; pos[i * 3 + 1] = Y[i]; pos[i * 3 + 2] = Z[i]; }
  // 6. Smooth normals over the whole sheet (so chunk borders never show)
  const nor = new Float32Array(N * 3);
  for (let t = 0; t < m; t += 3) {
    const a = index[t] * 3, c = index[t + 1] * 3, d = index[t + 2] * 3, ux = pos[c] - pos[a], uy = pos[c + 1] - pos[a + 1], uz = pos[c + 2] - pos[a + 2], vx = pos[d] - pos[a], vy = pos[d + 1] - pos[a + 1], vz = pos[d + 2] - pos[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; for (const q of [a, c, d]) { nor[q] += nx; nor[q + 1] += ny; nor[q + 2] += nz; }
  }
  for (let i = 0; i < N; i++) { const l = Math.hypot(nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]) || 1; nor[i * 3] /= l; nor[i * 3 + 1] /= l; nor[i * 3 + 2] /= l; }
  // along the road edge use the ribbon's own normal, so light does not break at the seam
  for (let i = 0; i < N; i++) if (EDGE[i] && OFF[i] === SHOULDER) { const n = roadNormal(S[i], route.nearest(X[i], Z[i], S[i]).off); nor[i * 3] = n.x; nor[i * 3 + 1] = n.y; nor[i * 3 + 2] = n.z; }
  await pause();
  const W = new Uint8Array(N * 8), EX = new Uint8Array(N * 4);
  for (let i = 0; i < N; i++) { weights(T, X[i], Y[i], Z[i], nor[i * 3 + 1], S[i], OFF[i], W, EX, i, nor); if (i % 30000 === 0) await pause(); }
  return { count: N, pos, nor, index, W, EX, edge: EDGE };
}

// ---- which material grows where -------------------------------------------------------------------------------------
const Zs = Object.fromEntries(ZONES.map((z) => [z.id, z.from]));
const sOfHeight = (() => { const t = []; for (let y = 0; y <= 360; y += 4) { let lo = 1400, hi = route.length; while (hi - lo > 1) { const m = (lo + hi) / 2; if (route.surfaceY(m) < y) lo = m; else hi = m; } t.push(lo); } return (y) => t[clamp(Math.round(y / 4), 0, 90)]; })();
/** Distance along the road whose biome a point belongs to: the nearest road, or for far slopes the tier at the same height */
export function biomeS(x, y, z, s) { const n = (noise2(x * 0.011, z * 0.011) - 0.5) * 150; if (s >= 0) return s + n * 0.8; return (x < 1380 && y < 40 ? clamp(x * 1.02, 0, 1350) : sOfHeight(y + (noise2(x * 0.004, z * 0.004) - 0.5) * 50)) + n; }

const w = new Float64Array(8);
function weights(T, x, y, z, ny, s, off, W, EX, i, nor) {
  const bs = biomeS(x, y, z, s), a = noise2(x * 0.045 + 3, z * 0.045), c = noise2(x * 0.013, z * 0.013 + 8), steep = 1 - ny, band = (from, to, soft = 60) => smoothstep(from - soft, from + soft, bs) * (1 - smoothstep(to - soft, to + soft, bs));
  const low = band(-900, Zs.river), riv = band(Zs.river, Zs.forest), forest = band(Zs.forest, Zs.tea), tea = band(Zs.tea, Zs.mist, 80), mist = band(Zs.mist, Zs.pine, 80), pine = band(Zs.pine, Zs.grassland, 80), top = smoothstep(Zs.grassland - 80, Zs.grassland + 120, bs);
  const patch = smoothstep(0.35, 0.65, a);
  // grass, shola, litter, soil, gravel, moss, laterite, rock
  w[0] = low * lerp(0.8, 0.45, patch) + riv * 0.35 + forest * lerp(0.15, 0.3, patch) + tea * 0.5 + mist * 0.45 + pine * 0.25 + top * lerp(0.1, 0.4, patch);
  w[1] = top * 0.85 + pine * 0.12 * patch;
  w[2] = low * 0.35 * patch + riv * 0.3 + forest * lerp(0.55, 0.25, patch) + tea * 0.08 + mist * 0.25 + pine * lerp(0.8, 0.5, patch);
  w[3] = low * 0.18 * smoothstep(0.55, 0.8, c) + forest * 0.1 + tea * lerp(0.55, 0.25, patch) + mist * 0.15 + pine * 0.08;
  w[4] = 0;
  w[5] = riv * 0.45 * patch + forest * lerp(0.35, 0.6, patch) + tea * 0.2 + mist * 0.4 * patch + pine * 0.18 * patch + top * 0.05;
  w[6] = 0; w[7] = 0;
  const cut = smoothstep(0.20, 0.38, steep + (a - 0.5) * 0.16), rock = smoothstep(0.24, 0.44, steep + (c - 0.5) * 0.2) * lerp(0.4, 1, Math.max(top, pine * 0.8)), keep = 1 - Math.max(cut * 0.75 * (1 - top * 0.6), rock * 0.9);
  for (let k = 0; k < 6; k++) w[k] *= keep;
  w[6] = cut * 0.32 * (1 - top * 0.7) * (1 - rock * 0.8); w[7] = rock * (0.75 + 0.5 * top);
  const q = T.river.query(x, z);
  if (q && y < q.y + 2.6 && off > 1) { const f = smoothstep(q.y + 2.6, q.y + 0.2, y); for (let k = 0; k < 8; k++) w[k] *= 1 - f; w[4] += f * 0.45; w[7] += f * lerp(0.3, 0.7, patch); w[5] += f * 0.15; }
  if (off < 9) { // the road's own edge: gravel shoulder, then laterite where the bank was cut
    const u = clamp(off, 0, 9), g = smoothstep(lerp(3.0, 2.1, low), SHOULDER + 0.1, u + (a - 0.5) * 0.7), rise = smoothstep(0.05, 0.16, steep + (c - 0.5) * 0.08) * smoothstep(1.5, 2.4, u) * smoothstep(7.5, 3.5, u + (a - 0.5) * 3) * smoothstep(1400, 1500, bs), up = rise * smoothstep(0.38, 0.62, noise2(x * 0.11 + 5, z * 0.11));
    for (let k = 0; k < 8; k++) w[k] *= (1 - g) * (1 - up * 0.8); w[6] += up * 0.8 * (1 - g); w[4] += g;
  }
  const cliff = smoothstep(0.34, 0.5, steep); if (cliff > 0) { for (let k = 0; k < 7; k++) w[k] *= 1 - cliff; w[7] += cliff; } // near-vertical ground is always rock
  if (off === SHOULDER) { w.fill(0); w[0] = verge(s); w[4] = 1 - w[0]; } // exactly what the ribbon paints there
  let sum = 0; for (let k = 0; k < 8; k++) sum += w[k]; for (let k = 0; k < 8; k++) W[i * 8 + k] = Math.round(255 * w[k] / (sum || 1));
  // x = how much this ground is covered by forest canopy when seen from far away, y = open sky (hollows are darker), z = tea hillside
  EX[i * 4] = 255 * clamp((low * 0.55 + riv * 0.7 + forest + pine * 0.95 + mist * 0.55 + tea * 0.25 + top * 0.25 * smoothstep(0.55, 0.75, c)) * (1 - rock * 0.8), 0, 1);
  let ao = 1; if (off < 60 && off > 0.5) { const g = T.gridHeight, m = (g(x + 9, z) + g(x - 9, z) + g(x, z + 9) + g(x, z - 9)) / 4 - g(x, z); ao = clamp(1 - Math.max(0, m) * 0.22, 0.55, 1); }
  EX[i * 4 + 1] = 255 * ao; EX[i * 4 + 2] = 255 * clamp(tea, 0, 1); EX[i * 4 + 3] = 255 * clamp(top, 0, 1);
}
