// Ground height for the whole world. Loads the baked grid; the road corridor is conformed exactly to the road.
import { route } from './route.js';
import { river } from './river.js';
import { clamp, lerp, smoothstep } from './noise.js';

export async function loadTerrain(url = new URL('../../data/terrain.bin', import.meta.url)) {
  let buf;
  if (typeof window === 'undefined') { const fs = await import('fs'); const b = fs.readFileSync(url); buf = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); }
  else { const r = await fetch(url); if (!r.ok) throw new Error('terrain.bin ' + r.status); buf = await r.arrayBuffer(); }
  const hd = new Int32Array(buf, 0, 5), [x0, z0, nx, nz, cell] = hd, H = new Int16Array(buf, 32, nx * nz), D = new Uint8Array(buf, 32 + nx * nz * 2, nx * nz);
  const bil = (A, x, z) => { const gx = clamp((x - x0) / cell, 0, nx - 1.001), gz = clamp((z - z0) / cell, 0, nz - 1.001), i = gx | 0, j = gz | 0, u = gx - i, v = gz - j, o = j * nx + i; return (A[o] * (1 - u) + A[o + 1] * u) * (1 - v) + (A[o + nx] * (1 - u) + A[o + nx + 1] * u) * v; };
  const gridHeight = (x, z) => bil(H, x, z) / 50;
  const roadDistance = (x, z) => bil(D, x, z);
  const T = {
    bounds: { x0, z0, x1: x0 + (nx - 1) * cell, z1: z0 + (nz - 1) * cell, nx, nz, cell },
    /** Raw hillside, ignoring the road cut */
    gridHeight,
    /** Approx metres to the nearest road (0..255). Cheap: use this to keep things off the road. */
    roadDistance,
    /** Real ground height, with the road bench cut in. The road mesh itself sits ~6 cm above this. */
    height(x, z) {
      const g = gridHeight(x, z); if (roadDistance(x, z) > 24) return g;
      const n = route.nearest(x, z); if (!n || n.d > 18) return g;
      if (route.onBridge(n.s)) { const q = river.query(x, z); return q ? Math.min(g, route.surfaceY(n.s) - 1.6) : g; }
      const w = route.halfWidthAt(n.s), a = Math.abs(n.off), bed = route.surfaceY(n.s, clamp(n.off, -w, w)) - 0.06;
      const over = route.onBridge(n.s, 8) ? 3 : 7;
      return lerp(bed, g, smoothstep(w + 1.3, w + 1.3 + over, a));
    },
    /** Unit normal {x,y,z} */
    normal(x, z, e = 1) { const a = T.height(x - e, z) - T.height(x + e, z), c = T.height(x, z - e) - T.height(x, z + e), L = Math.hypot(a, 2 * e, c); return { x: a / L, y: 2 * e / L, z: c / L }; },
    /** 0 flat .. 1 vertical */
    steepness(x, z) { return 1 - T.normal(x, z, 2).y; },
    river,
  };
  return T;
}
