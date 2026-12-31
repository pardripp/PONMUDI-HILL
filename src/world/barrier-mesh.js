// Meshes for the runs in barriers.js (what you see is what the physics hits), the hillside drain and the village kerbs.
import * as THREE from 'three';
import { route } from '../core/route.js';
import { RUNS, FACE, taper } from './barriers.js';
import { stationsIn, DRAINS, KERBS, DRAIN_LIP, SHOULDER } from './stations.js';
import { Builder } from './sweep.js';
import { PAINT } from './masonry.js';

const CHUNK = 380;

/** Pure geometry, also used by the node test. Returns Map(chunk -> { concrete, stone, steel }) of Builders */
export function buildBarriers() {
  const chunks = new Map(), at = (s) => { const k = Math.floor(s / CHUNK); let c = chunks.get(k); if (!c) chunks.set(k, c = { concrete: new Builder(), stone: new Builder(), steel: new Builder() }); return c; };
  /** Split a list of stations at chunk borders (each piece shares its end station with the next) */
  const pieces = (list) => { const out = []; let cur = []; for (const s of list) { cur.push(s); if (cur.length > 1 && Math.floor(s / CHUNK) !== Math.floor(cur[0] / CHUNK)) { out.push(cur); cur = [s]; } } if (cur.length > 1) out.push(cur); return out; };
  const long = (r, side, prof, mat, opt = {}) => {
    let st = stationsIn(r.a, r.b); for (const e of [r.a + 1.6, r.b - 1.6]) if (e > r.a && e < r.b && !st.some((q) => Math.abs(q - e) < 0.3)) st.push(e); st.sort((x, y) => x - y);
    const P = pieces(st); P.forEach((l, i) => { const b = at(l[0])[mat]; b.sweep(side, l, prof, { ...opt, caps: false }); });
    const c0 = new Builder(); c0.sweep(side, [r.a, r.a + 0.01], prof, { ...opt }); merge(at(r.a)[mat], c0); const c1 = new Builder(); c1.sweep(side, [r.b - 0.01, r.b], prof, opt); merge(at(r.b - 0.02)[mat], c1);
  };
  const merge = (b, c) => { const k = b.p.length / 3; for (const f of ['p', 'n', 'uv', 'a']) for (const v of c[f]) b[f].push(v); for (const i of c.i) b.i.push(i + k); };

  for (const r of RUNS) {
    const f = FACE[r.kind], H = (s) => r.height * taper(r, s);
    if (r.kind === 'wallblock') long(r, r.side, (s) => { const h = H(s); return [[f - 0.03, -0.12], [f, h - 0.05], [f + 0.05, h], [f + 0.27, h], [f + 0.32, h - 0.05], [f + 0.36, -1.0]]; }, 'concrete', { paint: [PAINT.banded, 1] });
    else if (r.kind === 'wall') long(r, r.side, (s) => { const h = H(s); return [[f - 0.02, -0.35], [f + 0.05, h - 0.02], [f + 0.09, h], [f + 0.58, h + 0.02], [f + 0.64, h - 0.5]]; }, 'stone');
    else if (r.kind === 'parapet') {
      // separate cast blocks with drainage gaps, as on real ghat roads
      const n = Math.max(1, Math.round((r.b - r.a) / 2.7)), L = (r.b - r.a) / n;
      for (let i = 0; i < n; i++) { const a = r.a + i * L + 0.22, b = a + L - 0.44, tilt = Math.sin(i * 12.9898 + r.a) * 0.018; at(a).concrete.sweep(r.side, L > 2 && Math.abs(route.curvatureAt(a)) > 0.02 ? [a, (a + b) / 2, b] : [a, b], (s) => { const h = H((a + b) / 2) + tilt; return [[f - 0.02, -0.12], [f + 0.01, h - 0.06], [f + 0.07, h], [f + 0.29, h], [f + 0.35, h - 0.06], [f + 0.38, -0.9]]; }, { paint: [i % 2 ? PAINT.white : PAINT.white, 1] }); }
    } else if (r.kind === 'guardrail') {
      const mid = (s) => H(s) - 0.17;
      long(r, r.side, (s) => { const c = mid(s); return [[f + 0.055, c - 0.155], [f + 0.012, c - 0.13], [f, c - 0.10], [f + 0.012, c - 0.06], [f + 0.075, c - 0.025], [f + 0.075, c + 0.025], [f + 0.012, c + 0.06], [f, c + 0.10], [f + 0.012, c + 0.13], [f + 0.055, c + 0.155]]; }, 'steel');
      const n = Math.max(2, Math.round((r.b - r.a - 0.6) / 2.5)), p = {};
      for (let i = 0; i <= n; i++) { const s = r.a + 0.3 + (r.b - r.a - 0.6) * i / n, off = r.side * (route.halfWidthAt(s) + f + 0.15); route.pointAt(s, off, p); at(s).steel.box(p.x, p.z, p.h, p.y - 0.5, p.y + Math.min(H(s), mid(s) + 0.13), 0.065, 0.055, [0, 0]); }
    } else if (r.kind === 'bridge') {
      const beam = (v0, v1, u0, u1) => () => [[f + u0, v0], [f + u0, v1], [f + u1, v1], [f + u1, v0], [f + u0, v0]];
      long(r, r.side, beam(-0.1, 0.16, -0.06, 0.34), 'concrete', { paint: [PAINT.banded, 1] }); long(r, r.side, beam(0.44, 0.58, 0.05, 0.19), 'concrete', { paint: [PAINT.white, 0] }); long(r, r.side, beam(0.88, 1.05, 0.0, 0.24), 'concrete', { paint: [PAINT.white, 0] });
      const n = Math.round((r.b - r.a) / 2.2), p = {}; for (let i = 0; i <= n; i++) { const s = r.a + 0.12 + (r.b - r.a - 0.24) * i / n; route.pointAt(s, r.side * (route.halfWidthAt(s) + f + 0.12), p); const big = i === 0 || i === n; at(s).concrete.box(p.x, p.z, p.h, p.y - 0.1, p.y + (big ? 1.28 : 0.9), big ? 0.19 : 0.085, big ? 0.19 : 0.085, [PAINT.white, 0]); }
    }
  }
  // Open concrete drain between the shoulder and the hill: a real channel, its lips level with the ground on both sides
  for (const d of DRAINS) long(d, d.side, () => [[DRAIN_LIP, 0], [0.27, 0.035], [0.34, 0.035], [0.37, -0.30], [0.79, -0.30], [0.82, 0.035], [0.93, 0.035], [SHOULDER, 0]], 'concrete', { base: -0.3, paint: [PAINT.drain, 0] });
  for (const k of KERBS) long(k, k.side, (s) => { const e = Math.min(1, (s - k.a) / 1.5, (k.b - s) / 1.5), h = 0.13 * Math.max(0.05, e); return [[0.10, -0.08], [0.12, h - 0.02], [0.15, h], [0.32, h], [0.34, -0.08]]; }, 'concrete', { paint: [PAINT.banded, 1] });
  // Both ends of the road are closed by a row of the same whitewashed blocks
  for (const e of [0.4, route.length - 0.4]) { const w = route.halfWidthAt(e), p = {}; for (let i = -2; i <= 2; i++) { route.pointAt(e, i * (w + 1) / 2.5, p); at(e).concrete.box(p.x, p.z, p.h, p.y - 0.4, p.y + 0.62, (w + 1) / 5 - 0.12, 0.17, [PAINT.white, 0], 0.97); } }
  return chunks;
}

export function createBarriers(ctx, mats) {
  const group = new THREE.Group(); group.name = 'barriers';
  for (const c of buildBarriers().values()) for (const k of ['concrete', 'stone', 'steel']) { if (c[k].empty) continue; const m = new THREE.Mesh(c[k].build(), mats[k]); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; m.name = k; group.add(m); }
  ctx.scene.add(group); return { group };
}
