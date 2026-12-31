// Where the roadside barriers are. Pure functions, no three.js: the meshes (barrier-mesh.js) and the
// driving physics both use this one rule, so what you see is exactly what you hit.
//
//   barrierAt(s, side) -> null, or { off, kind, height }
//     side    -1 = left edge, +1 = right edge
//     off     SIGNED sideways offset (same convention as route) of the face you hit: side * (halfWidth + 0.8 .. 1.0)
//     kind    'parapet'   painted concrete blocks on the downhill side
//             'wallblock' continuous painted concrete wall round the hairpins
//             'guardrail' galvanised W-beam on posts
//             'bridge'    concrete railing of the Kallar bridge
//             'wall'      stone breast wall on the HILL side, behind the drain
//     height  metres above the road edge (tapers to ~0.35 over the last 1.6 m of a run)
//   Pass a third argument to reuse an object: barrierAt(s, side, tmp) allocates nothing.
import { route } from '../core/route.js';
import { SPANS } from './barrier-data.js';

/** Distance from the edge of the asphalt to the face of each kind */
export const FACE = { parapet: 0.8, wallblock: 0.8, guardrail: 0.8, bridge: 0.8, wall: 1.0 };
export const TAPER = 1.6;
/** Every run as {side, a, b, kind, height, joinA, joinB}; join = another run carries on from this end, so no taper there */
export const RUNS = SPANS.map(([side, a, b, kind, height]) => ({ side, a, b, kind, height,
  joinA: SPANS.some((q) => q[0] === side && Math.abs(q[2] - a) < 0.5), joinB: SPANS.some((q) => q[0] === side && Math.abs(q[1] - b) < 0.5) }));

// One lookup slot per metre and side: index of the run + 1, or 0
const N = route.length + 2, LUT = [new Uint16Array(N), new Uint16Array(N)];
RUNS.forEach((r, i) => { const l = LUT[r.side > 0 ? 1 : 0]; for (let s = Math.max(0, r.a); s < r.b && s < N; s++) l[s] = i + 1; });

/** The run covering s on this side, or null */
export function runAt(s, side) { const i = LUT[side > 0 ? 1 : 0][s < 0 ? 0 : Math.min(N - 1, s | 0)]; return i ? RUNS[i - 1] : null; }

/** Height factor 0..1 along a run: ends slope down to the ground instead of stopping dead */
export function taper(r, s) {
  const a = r.joinA ? 1 : (s - r.a) / TAPER, b = r.joinB ? 1 : (r.b - s) / TAPER, t = Math.min(1, a, b);
  return 0.4 + 0.6 * Math.max(0, t);
}

export function barrierAt(s, side, out = {}) {
  const r = runAt(s, side); if (!r) return null;
  out.off = r.side * (route.halfWidthAt(s) + FACE[r.kind]); out.kind = r.kind; out.height = r.height * taper(r, s);
  return out;
}
