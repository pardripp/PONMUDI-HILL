// Cross-sections of the road. The asphalt ribbon, drains, kerbs, barriers and the terrain edge are all built on the
// SAME stations, so neighbouring meshes share exact vertices and can never gap, step or overlap. Pure functions, no three.js.
import { route } from '../core/route.js';
import { smoothstep } from '../core/noise.js';
import { RUNS, runAt } from './barriers.js';
import { PLAN_STOPS } from './road-plan.js';

/** The road ribbon reaches this far past the asphalt; the terrain mesh starts exactly there */
export const SHOULDER = 1.2;
/** Where the ribbon stops when a drain takes over (metres past the asphalt) */
export const DRAIN_LIP = 0.25;
export const BRIDGE = { a: route.river.s - route.river.halfSpan, b: route.river.s + route.river.halfSpan };

/** Contiguous stretches where test(s) holds, at least `min` metres long */
function stretches(test, min) {
  const out = []; let a = -1;
  for (let s = 0; s <= route.length; s++) { const t = s < route.length && test(s); if (t && a < 0) a = s; if (!t && a >= 0) { if (s - a >= min) out.push([a, s]); a = -1; } }
  return out;
}

/** Concrete side drains: the hill side of the ghat road, wherever nothing but a breast wall stands */
export const DRAINS = [-1, 1].flatMap((side) => stretches((s) => {
  if (s < 1420 || s > 6440 || route.uphillSide(s) !== side) return false;
  for (const d of [-2, 0, 2]) { const r = runAt(s + d, side); if (r && r.kind !== 'wall') return false; }
  return true;
}, 14).map(([a, b]) => ({ side, a, b })));
const drainLut = [new Uint8Array(route.length + 2), new Uint8Array(route.length + 2)];
for (const d of DRAINS) drainLut[d.side > 0 ? 1 : 0].fill(1, d.a, d.b);
/** Is there a drain on this side just after s? */
export const hasDrain = (s, side) => drainLut[side > 0 ? 1 : 0][Math.max(0, Math.min(route.length, Math.floor(s)))] === 1;

/** Painted kerbs through the village */
export const KERBS = [-1, 1].map((side) => ({ side, a: 640, b: 940 }));

/** Station distances: 1 m through bends, wider on straights, and always one exactly where something starts or ends */
export const STATIONS = (() => {
  const need = new Set([0, route.length, BRIDGE.a, BRIDGE.b, ...PLAN_STOPS]);
  for (const r of [...RUNS, ...DRAINS, ...KERBS]) { need.add(r.a); need.add(r.b); }
  const out = [0]; let s = 0;
  while (s < route.length) {
    let k = 0; for (let j = 0; j <= 4; j++) k = Math.max(k, Math.abs(route.curvatureAt(s + j)));
    let step = k > 0.012 ? 1 : k > 0.004 || s > 1400 ? 2 : 3;
    for (let j = 1; j < step; j++) if (need.has(s + j)) { step = j; break; }
    s = Math.min(route.length, s + step); out.push(s);
  }
  return out;
})();
/** The stations from a to b inclusive (a and b must be run ends, so they are stations themselves) */
export function stationsIn(a, b) { let lo = 0, hi = STATIONS.length; while (lo < hi) { const m = (lo + hi) >> 1; if (STATIONS[m] < a) lo = m + 1; else hi = m; } const o = []; for (; lo < STATIONS.length && STATIONS[lo] <= b; lo++) o.push(STATIONS[lo]); return o; }

/** How grassy the shoulder is: full on the highway, none on the ghat */
export const verge = (s) => 0.62 * (1 - smoothstep(560, 640, s)) + 0.45 * smoothstep(930, 1000, s) * (1 - smoothstep(1300, 1500, s)) + 0.5 * smoothstep(5200, 5500, s);
/** 1 = no overtaking (solid double line), 0 = dashed. Bends, their approaches, the village and the bridge are solid. */
export function solidLine(s) { let k = 0; for (let d = -24; d <= 24; d += 6) k = Math.max(k, Math.abs(route.curvatureAt(s + d))); return k > 0.0052 || Math.abs(s - route.river.s) < 60 ? 1 : 0; }


/** World-space normal of the road surface at (s, off) */
export function roadNormal(s, off, out = {}) {
  const h = route.headingAt(s), b = route.bankAt(s) - 0.012 * Math.sign(off), g = route.gradeAt(s), rx = -Math.cos(h), rz = Math.sin(h), fx = Math.sin(h), fz = Math.cos(h);
  const x = -rx * b - fx * g, z = -rz * b - fz * g, l = Math.hypot(x, 1, z); out.x = x / l; out.y = 1 / l; out.z = z / l; return out;
}

