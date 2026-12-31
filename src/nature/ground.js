// Where things may stand. One set of rules for every plant and building, so nothing ends up on a road, under a house or in the air.
import { route, zoneAt } from '../core/route.js';
import { noise2 } from '../core/noise.js';

const STEP = 3, N = Math.floor(route.length / STEP) + 1, CELL = 20, grid = new Map(), key = (a, b) => a * 8192 + b;
const PX = new Float32Array(N), PZ = new Float32Array(N), PY = new Float32Array(N), HW = new Float32Array(N), KV = new Float32Array(N);
for (let i = 0; i < N; i++) { const s = i * STEP, p = route.pointAt(s); PX[i] = p.x; PZ[i] = p.z; PY[i] = p.y; HW[i] = route.halfWidthAt(s); KV[i] = route.curvatureAt(s); const k = key(Math.floor(p.x / CELL) + 100, Math.floor(p.z / CELL) + 200); let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(i); }

export function createGround(terrain) {
  const H = terrain.height, B = terrain.bounds;
  // Nearest road distance along the route for the whole map, coarse: decides which biome a hillside belongs to
  const Z = 32, zx = Math.ceil((B.x1 - B.x0) / Z) + 1, zz = Math.ceil((B.z1 - B.z0) / Z) + 1, zone = new Int16Array(zx * zz);
  for (let j = 0; j < zz; j++) for (let i = 0; i < zx; i++) { const x = B.x0 + i * Z, z = B.z0 + j * Z; let b = 1e12, bi = 0; for (let q = 0; q < N; q += 6) { const d = (PX[q] - x) ** 2 + (PZ[q] - z) ** 2; if (d < b) { b = d; bi = q; } } zone[j * zx + i] = bi * STEP; }
  const blocks = []; const G = {
    terrain, height: H, bounds: B, roadDistance: terrain.roadDistance,
    /** distance along the route of the road closest to this spot (rough, works everywhere) */
    sAt(x, z) { const i = Math.max(0, Math.min(zx - 1, Math.round((x + (noise2(x / 41, z / 41) - 0.5) * 50 - B.x0) / Z))), j = Math.max(0, Math.min(zz - 1, Math.round((z + (noise2(x / 41 + 9, z / 41) - 0.5) * 50 - B.z0) / Z))); return zone[j * zx + i]; },
    zoneAt: (x, z) => zoneAt(G.sAt(x, z)),
    slope(x, z, e = 1.5) { return { gx: (H(x + e, z) - H(x - e, z)) / (2 * e), gz: (H(x, z + e) - H(x, z - e)) / (2 * e) }; },
    /** Metres from this spot to the edge of the asphalt of the closest tier (99 = far away) */
    edge(x, z) { if (terrain.roadDistance(x, z) > 36) return 99; const n = route.nearest(x, z); return n ? n.d - route.halfWidthAt(n.s) : 99; },
    /**
     * Does a thing fit here? reach(h) = its widest radius at or below h metres above its own foot (y).
     * Every road tier nearby is checked: below 6.3 m over the asphalt nothing may come closer than `gap` metres to its edge.
     */
    fits(x, z, y, reach, gap = 2.6, sink = 0) {
      if (terrain.roadDistance(x, z) > 34) return true; const ci = Math.floor(x / CELL) + 100, cj = Math.floor(z / CELL) + 200;
      for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const l = grid.get(key(ci + a, cj + b)); if (!l) continue;
        for (const i of l) { const h = PY[i] + 6.3 - y + sink; if (h < -1) continue; let d = Math.hypot(PX[i] - x, PZ[i] - z) - HW[i] - 0.25;
          // the following camera swings over the inside of a hairpin
          if (Math.abs(KV[i]) > 0.03 && d < 9) { const s = i * STEP, hd = route.headingAt(s), off = -Math.cos(hd) * (x - PX[i]) + Math.sin(hd) * (z - PZ[i]); if (Math.sign(off) !== Math.sign(KV[i])) d -= 2.2; }
          if (d < reach(Math.max(0, h)) + gap - 0.6 && d < 40) { if (d < Math.max(gap, reach(Math.max(0, h)) + 0.5)) return false; } } }
      return true;
    },
    /** Keep plants out of a rectangle or circle: used by houses, yards, tea paths, landmarks */
    block(x, z, r, hx = 0, hz = 0, yaw = 0, kind = 'all') { blocks.push({ x, z, r: r + Math.hypot(hx, hz), pad: r, hx, hz, c: Math.cos(yaw), s: Math.sin(yaw), kind }); index(blocks.length - 1); },
    /** Would something r metres wide touch a building? */
    nearBuilding(x, z, r) { const l = bgrid.get(key(Math.floor(x / 24) + 100, Math.floor(z / 24) + 200)); if (!l) return false; for (const i of l) { const b = blocks[i]; if (!b.hx || b.hx + b.hz < 2.6) continue; const dx = x - b.x, dz = z - b.z, u = Math.abs(dx * b.c - dz * b.s) - b.hx, v = Math.abs(dx * b.s + dz * b.c) - b.hz; if (Math.hypot(Math.max(0, u), Math.max(0, v)) < r) return true; } return false; },
    blocked(x, z, r = 0, kind = null) {
      const l = bgrid.get(key(Math.floor(x / 24) + 100, Math.floor(z / 24) + 200)); if (!l) return false;
      for (const i of l) { const b = blocks[i]; if (kind && b.kind !== kind && b.kind !== 'all') continue; const dx = x - b.x, dz = z - b.z; if (!b.hx) { if (dx * dx + dz * dz < (b.pad + r) ** 2) return true; continue; } const u = Math.abs(dx * b.c - dz * b.s), v = Math.abs(dx * b.s + dz * b.c); if (u < b.hx + b.pad + r && v < b.hz + b.pad + r) return true; }
      return false;
    },
  };
  const bgrid = new Map(); const index = (i) => { const b = blocks[i], R = b.r + 6; for (let a = Math.floor((b.x - R) / 24); a <= Math.floor((b.x + R) / 24); a++) for (let c = Math.floor((b.z - R) / 24); c <= Math.floor((b.z + R) / 24); c++) { const k = key(a + 100, c + 200); let l = bgrid.get(k); if (!l) bgrid.set(k, l = []); l.push(i); } };
  return G;
}
