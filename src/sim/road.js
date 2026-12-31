// Everything the driving code needs to know about the road, on top of core/route.js:
// exact tracking of (s, off), ground height, how far out you can go on each side, and safe-speed tables.
import { barrierAt } from '../world/barriers.js';
import { clamp, lerp, smoothstep } from '../core/noise.js';

export function createRoad(route, terrain) {
  const R = route.raw, N = R.N, LEN = route.length;

  // ---------------------------------------------------------------- limits
  // edge[side][s] = metres beyond the asphalt where something solid stops you. Real barriers come from
  // barrierAt(); where there is none, the hillside or the trees stop you a little further out. Limits narrow
  // smoothly ahead of each barrier, so nobody can drive in behind one.
  const edge = [new Float32Array(N), new Float32Array(N)], solid = [new Uint8Array(N), new Uint8Array(N)], tmp = {};
  for (const j of [0, 1]) {
    const e = edge[j], side = j ? 1 : -1;
    for (let i = 0; i < N; i++) {
      const b = barrierAt(i + 0.01, side, tmp);
      solid[j][i] = b ? 1 : 0;
      e[i] = b ? Math.abs(b.off) - route.halfWidthAt(i) : i < 1380 ? 11 : i > 6520 ? 6 : 2.3;
    }
    for (let i = 1; i < N; i++) e[i] = Math.min(e[i], e[i - 1] + (i < 1400 ? 0.2 : 0.25));
    for (let i = N - 2; i >= 0; i--) e[i] = Math.min(e[i], e[i + 1] + (i < 1400 ? 0.2 : 0.25));
  }
  const lut = (a, s) => { s = clamp(s, 0, LEN); const i = Math.min(s | 0, LEN - 1); return a[i] + (a[i + 1] - a[i]) * (s - i); };

  // Hairpin blend: 0 on the open road, 1 inside a hairpin, soft over ~18 m
  const pinBlend = new Float32Array(N);
  for (let p = 1; p <= 22; p++) for (let i = Math.max(0, route.pinStart[p] - 18); i <= Math.min(LEN, route.pinEnd[p] + 18); i++) {
    pinBlend[i] = Math.max(pinBlend[i], smoothstep(route.pinStart[p] - 18, route.pinStart[p] + 4, i) * (1 - smoothstep(route.pinEnd[p] - 4, route.pinEnd[p] + 18, i)));
  }

  const road = {
    route, terrain, length: LEN,
    /** Track a moving point: refines the previous s. Smooth, allocation free, never jumps to another tier. */
    track(x, z, s, out) {
      for (let it = 0; it < 5; it++) {
        const h = route.headingAt(s), sh = Math.sin(h), ch = Math.cos(h), dx = x - lut(R.x, s), dz = z - lut(R.z, s);
        const along = dx * sh + dz * ch, off = -ch * dx + sh * dz;
        out.off = off; out.over = along;
        const ds = clamp(along / Math.max(0.3, 1 + off * route.curvatureAt(s)), -4, 4), n = clamp(s + ds, 0, LEN);
        if (Math.abs(n - s) < 1e-4) { s = n; break; } s = n;
      }
      out.s = s; return out;
    },
    /** Signed offset of the solid edge on one side */
    limit(s, side) { return side * (route.halfWidthAt(s) + lut(edge[side > 0 ? 1 : 0], s)); },
    /** Is that edge a real barrier (true) or just hillside/trees (false)? */
    isBarrier: (s, side) => solid[side > 0 ? 1 : 0][clamp(Math.round(s), 0, LEN)] === 1,
    pinBlend: (s) => lut(pinBlend, s),
    /** Ground under a point: the road surface, blending to the hillside beyond the shoulder */
    groundY(x, z, s, off) {
      const w = route.halfWidthAt(s), a = Math.abs(off), t = route.onBridge(s, 2) ? 0 : smoothstep(w + 0.7, w + 1.9, a);
      if (t === 0) return route.surfaceY(s, off);
      const g = terrain.height(x, z) + 0.03; return t === 1 ? g : lerp(route.surfaceY(s, off), g, t);
    },
    surfaceAt(s, off) { const a = Math.abs(off) - route.halfWidthAt(s); return a < 0.1 ? 'road' : a < 2.6 ? 'dirt' : 'grass'; },
    /** Where a well-driven vehicle keeps in its lane. dir +1 uphill (left lane), -1 downhill (right lane) */
    laneOff(s, dir, len) {
      const b = lut(pinBlend, s), k = route.curvatureAt(s), inner = k * dir > 0; // the lane on the inside of the bend
      const wide = len > 6; // long vehicles swing wide on the inside, and everyone uses the extra width outside
      return -dir * (route.laneOff + b * (inner ? (wide ? -0.35 : 0.15) : (wide ? 0.4 : 0.55)));
    },
    /**
     * Fastest sensible speed at every metre, already allowing for braking in time for the next bend.
     * aLat = sideways m/s2 you accept, dec = braking m/s2. Returns [uphill table, downhill table].
     */
    speedTable(aLat, dec, vmax) {
      const up = new Float32Array(N), down = new Float32Array(N);
      for (let i = 0; i < N; i++) { const k = Math.abs(R.k[i]); up[i] = down[i] = Math.min(vmax * vmax, aLat * Math.max(4, 1 / Math.max(k, 1e-5) - 1)); }
      for (let i = N - 2; i >= 0; i--) up[i] = Math.min(up[i], up[i + 1] + 2 * dec);
      for (let i = 1; i < N; i++) down[i] = Math.min(down[i], down[i - 1] + 2 * dec);
      for (let i = 0; i < N; i++) { up[i] = Math.sqrt(up[i]); down[i] = Math.sqrt(down[i]); }
      return { at: (s, dir) => lut(dir > 0 ? up : down, s) };
    },
  };
  return road;
}
