// Solid contact: player against barriers, and oriented boxes against each other.
import { clamp } from '../core/noise.js';

/** Overlap of two oriented boxes {x,z,h,hl,hw}. Returns depth (<=0 = apart); fills out.nx/nz (from b to a), out.px/pz */
export function boxOverlap(a, b, out = SCRATCH, pad = 0) {
  const dx = a.x - b.x, dz = a.z - b.z, ra = a.hl + a.hw + pad, rb = b.hl + b.hw;
  if (dx * dx + dz * dz > (ra + rb) * (ra + rb)) return -1;
  const as = Math.sin(a.h), ac = Math.cos(a.h), bs = Math.sin(b.h), bc = Math.cos(b.h), c = Math.abs(as * bs + ac * bc), s = Math.abs(as * bc - ac * bs);
  const al = a.hl + pad, aw = a.hw + pad; let best = 1e9;
  const axis = (x, z, r) => { const d = dx * x + dz * z, o = r - Math.abs(d); if (o < best) { best = o; const g = d < 0 ? -1 : 1; out.nx = x * g; out.nz = z * g; } return o > 0; };
  if (!axis(as, ac, al + b.hl * c + b.hw * s) || !axis(ac, -as, aw + b.hl * s + b.hw * c) || !axis(bs, bc, b.hl + al * c + aw * s) || !axis(bc, -bs, b.hw + al * s + aw * c)) return -1;
  return best;
}
const SCRATCH = { nx: 0, nz: 0 };

const inside = (b, x, z, m = 0.05) => { const s = Math.sin(b.h), c = Math.cos(b.h), dx = x - b.x, dz = z - b.z; return Math.abs(dx * s + dz * c) <= b.hl + m && Math.abs(dx * c - dz * s) <= b.hw + m; };
/** Middle of the touching area: average of every corner of one box that lies inside the other */
export function contactPoint(a, b, out) {
  let n = 0, x = 0, z = 0;
  for (const [p, q] of [[a, b], [b, a]]) { const s = Math.sin(p.h), c = Math.cos(p.h); for (const f of [p.hl, -p.hl]) for (const l of [p.hw, -p.hw]) { const X = p.x + s * f + c * l, Z = p.z + c * f - s * l; if (inside(q, X, Z)) { x += X; z += Z; n++; } } }
  if (n) { out.x = x / n; out.z = z / n; } else { out.x = (a.x * b.hw + b.x * a.hw) / (a.hw + b.hw); out.z = (a.z * b.hw + b.z * a.hw) / (a.hw + b.hw); }
  return out;
}

export function createBarrierSolver(road) {
  const { route } = road, tk = { s: 0, off: 0, over: 0 }, res = { side: 0, force: 0, barrier: false, x: 0, z: 0, touch: false };
  const pts = []; // body-local contact points (forward, left)
  let kind = null;
  const outline = (S) => { if (kind === S.kind) return; kind = S.kind; pts.length = 0; const rows = S.bike ? [1, -1] : [1, 0.5, 0, -0.5, -1]; for (const f of rows) for (const l of [1, -1]) pts.push([f * S.hl, l * S.hw]); };

  /** Keep the body between the two edges. Returns the hardest new contact of this step (reused object). */
  function solve(b, dt) {
    const S = b.spec; outline(S); res.touch = false; res.force = 0; res.side = 0; res.barrier = false;
    // Quick reject: nowhere near an edge
    const dh = b.h - route.headingAt(b.s), reach = S.hl * Math.abs(Math.sin(dh)) + S.hw * Math.abs(Math.cos(dh)) + S.hl * S.hl * Math.abs(route.curvatureAt(b.s)) * 0.6 + 0.15;
    const s1 = b.s - S.hl, s2 = b.s + S.hl; // limits narrow along the road, so look at both ends too
    if (b.off + reach > Math.min(road.limit(s1, 1), road.limit(b.s, 1), road.limit(s2, 1)) || b.off - reach < Math.max(road.limit(s1, -1), road.limit(b.s, -1), road.limit(s2, -1)) || b.s < S.hl + 1 || b.s > road.length - S.hl - 1) {
      const I = S.bike ? 1e9 : S.inertia, im = 1 / S.mass, iI = 1 / I;
      for (let it = 0; it < 6; it++) {
        let any = false;
        for (const [f, l] of pts) {
          const sh = Math.sin(b.h), ch = Math.cos(b.h), rx = sh * f + ch * l, rz = ch * f - sh * l;
          road.track(b.x + rx, b.z + rz, clamp(b.s + f * Math.cos(dh), 0, road.length), tk);
          const side = tk.off > 0 ? 1 : -1; let depth = side * tk.off - Math.abs(road.limit(tk.s, side)), nx, nz, end = false;
          const h = route.headingAt(tk.s);
          if (tk.s <= 0 || tk.s >= road.length) { const d = tk.s <= 0 ? -tk.over : tk.over; if (d > depth) { depth = d; end = true; } } // the two ends of the road
          if (depth <= 0.0005) continue;
          any = true; res.touch = true;
          if (end) { const g = tk.s <= 0 ? 1 : -1; nx = Math.sin(h) * g; nz = Math.cos(h) * g; } else { nx = side * Math.cos(h); nz = -side * Math.sin(h); }
          // position: move and turn just enough
          const arm = nx * rz - nz * rx, wn = im + arm * arm * iI, push = depth / wn; b.x += nx * push * im; b.z += nz * push * im; b.h += clamp(arm * push * iI, -0.05, 0.05);
          // velocity: remove the part going into the wall, scrape along it
          const real = !end && road.isBarrier(tk.s, side), vx = b.vx + b.r * rz, vz = b.vz - b.r * rx, vn = vx * nx + vz * nz;
          if (vn < 0) {
            if (-vn > res.force) { res.force = -vn; res.side = end ? 2 : side; res.barrier = real; res.x = b.x + rx; res.z = b.z + rz; }
            const e = real ? (vn < -1.5 ? 0.22 : 0) : 0.05, j = -(1 + e) * vn / wn, tx = -nz, tz = nx, vt = vx * tx + vz * tz, armT = tx * rz - tz * rx;
            const jt = clamp(-vt / (im + armT * armT * iI), -j * 0.24, j * 0.24), jx = nx * j + tx * jt, jz = nz * j + tz * jt;
            b.vx += jx * im; b.vz += jz * im; b.r += (jx * rz - jz * rx) * iI;
            if (S.bike && !end) { // a bike glances off: turn it along the wall rather than spinning it
              const al = Math.cos(b.h - h) >= 0 ? 1 : -1, face = h + (al < 0 ? Math.PI : 0) + side * al * 0.05; let d = (face - b.h) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI;
              b.h += clamp(d, -5 * dt, 5 * dt); b.r *= 0.7;
            }
          }
        }
        if (!any) break; road.track(b.x, b.z, b.s, tk); b.s = tk.s; b.off = tk.off;
      }
      b.r = clamp(b.r, -1.4, 1.4);
    }
    return res;
  }
  return { solve };
}

/** Player against traffic. Traffic never drives into the player (see traffic.js), so only the player's own move can cause contact. */
export function createTrafficSolver() {
  const o = { nx: 0, nz: 0 }, cp = { x: 0, z: 0 };
  /**
   * prev = the player's pose one step ago, known to touch nothing: the last resort, so boxes can never end up inside each other.
   * onHit(vehicle, closingSpeed, x, z) fires for every touching step; the caller handles cooldowns.
   */
  function solve(b, list, prev, onHit) {
    const S = b.spec, I = S.bike ? 1e9 : S.inertia, im = 1 / S.mass, iI = 1 / I; let touched = false;
    for (let it = 0; it < 4; it++) {
      let any = false;
      for (const v of list) {
        if (!v.active || Math.abs(v.s - b.s) > 40) continue; const d = boxOverlap(b, v, o); if (d <= 0) continue; any = touched = true; const { nx, nz } = o;
        contactPoint(b, v, cp); const rx = cp.x - b.x, rz = cp.z - b.z;
        if (it === 0) {
          const fs = Math.sin(v.h), fc = Math.cos(v.h), side = (v.lat + v.knock) * v.dir; // own right = off * dir
          const tx = fs * v.speed - fc * side, tz = fc * v.speed + fs * side, M = v.mass + 0.35 * S.mass;
          const wx = b.vx + b.r * rz - tx, wz = b.vz - b.r * rx - tz, vn = wx * nx + wz * nz, arm = nx * rz - nz * rx, iM = 1 / M;
          if (vn < 0) {
            const j = -1.15 * vn / (im + iM + arm * arm * iI), ux = -nz, uz = nx, vt = wx * ux + wz * uz, jt = clamp(-vt / (im + iM), -0.25 * j, 0.25 * j), jx = nx * j + ux * jt, jz = nz * j + uz * jt;
            b.vx += jx * im; b.vz += jz * im; b.r = clamp(b.r + (jx * rz - jz * rx) * iI * 0.5, -0.9, 0.9); // half the spin: stays controllable
            v.speed = clamp(v.speed - (jx * fs + jz * fc) * iM, Math.min(v.speed, -3.5), Math.max(v.speed, 14)); v.knock = clamp(v.knock - (-jx * fc + jz * fs) * iM * v.dir, -2.6, 2.6);
            onHit(v, -vn, cp.x, cp.z, Math.hypot(jx, jz) * im);
          }
        }
        b.x += nx * (d + 0.003); b.z += nz * (d + 0.003);
      }
      if (!any) return touched;
    }
    // Wedged between a vehicle and a wall: stay where we were
    for (const v of list) if (v.active && Math.abs(v.s - b.s) < 40 && boxOverlap(b, v, o) > 0) { b.x = prev.x; b.z = prev.z; b.h = prev.h; b.vx *= 0.5; b.vz *= 0.5; b.r = 0; break; }
    return touched;
  }
  return { solve };
}
