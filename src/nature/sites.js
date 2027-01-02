// Finds level, free ground beside the road for buildings and keeps one vertex list (Kit) per stretch of land.
import * as THREE from 'three';
import { route } from '../core/route.js';
import { Kit } from './kit.js';

export class Sites {
  constructor(G) { this.G = G; this.cells = new Map(); this.signs = []; this.waters = []; this.beacons = []; this.log = []; }
  kit(x, z) { const k = `${Math.floor(x / 150)},${Math.floor(z / 150)}`; let q = this.cells.get(k); if (!q) this.cells.set(k, q = new Kit()); return q; }
  /** Draw something at a world spot. y defaults to the ground there. */
  draw(x, z, yaw, fn, y = this.G.height(x, z)) { this.kit(x, z).at(x, y, z, yaw, (K) => { K.ground(0); fn(K, { x, y, z, yaw }); }); }
  /** Like draw, but levels a small footprint: fn gets the kit and how far its base must reach down */
  drawOn(x, z, yaw, w, d, fn) { const c = Math.cos(yaw), q = Math.sin(yaw); let lo = 1e9, hi = -1e9; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]]) { const h = this.G.height(x + a * w / 2 * c + b * d / 2 * q, z - a * w / 2 * q + b * d / 2 * c); lo = Math.min(lo, h); hi = Math.max(hi, h); } this.draw(x, z, yaw, (K) => fn(K, hi - lo + 0.5), hi + 0.03); }
  /** World spot at distance d from the asphalt edge */
  beside(s, side, d) { const p = route.pointAt(s, side * (route.halfWidthAt(s) + d)); return { x: p.x, z: p.z, y: this.G.height(p.x, p.z), h: p.h, road: p.y, yaw: p.h + (side > 0 ? Math.PI / 2 : -Math.PI / 2) }; }
  /**
   * Best spot for a w x d footprint near road distance s, front facing the road. Tries many offsets and keeps the flattest.
   * Returns { x, z, yaw, floor, base, relief } (floor = highest ground under it) or null.
   */
  find({ s, w, d, sides = [-1, 1], span = 14, near = 3.4, far = 16, relief = 1.6, gap = 3.2, turn = 0, prefer = 0 }) {
    const G = this.G; let best = null;
    for (const side of sides) for (let ds = -span; ds <= span; ds += 3.5) for (let o = near; o <= far; o += 1.6) {
      const p = this.beside(s + ds, side, o + d / 2), yaw = p.h + (side > 0 ? 1 : -1) * Math.PI / 2 + turn; if (s + ds < 6 || s + ds > route.length - 4) continue; if (G.blocked(p.x, p.z, Math.min(w, d) * 0.45)) continue;
      const c = Math.cos(yaw), q = Math.sin(yaw); let lo = 1e9, hi = -1e9, ok = true;
      for (const [u, v] of [[-1, -1], [0, -1], [1, -1], [-1, 0], [0, 0], [1, 0], [-1, 1], [0, 1], [1, 1]]) { const a = u * w / 2, b = v * d / 2, x = p.x + a * c + b * q, z = p.z - a * q + b * c; if (G.edge(x, z) < gap || G.blocked(x, z, 0.3)) { ok = false; break; } const h = G.height(x, z); lo = Math.min(lo, h); hi = Math.max(hi, h); }
      if (!ok || hi - lo > relief) continue; const cost = (hi - lo) + Math.abs(ds) * 0.02 + Math.abs(o - near) * (0.045 - prefer) + Math.abs(hi - p.road) * 0.12; if (!best || cost < best.cost) best = { x: p.x, z: p.z, yaw, floor: hi, base: lo, relief: hi - lo, cost, s: s + ds, side, road: p.road };
    }
    if (best) G.block(best.x, best.z, 0.9, w / 2, d / 2, best.yaw); return best;
  }
  /** Diary of what was placed where; the test prints it, the photo helper aims at it */
  note(what, at) { this.log.push([what, at ? +at.s.toFixed(1) : null, at ? +at.relief.toFixed(1) : 'no room', at]); }
  /** A painted board. x,y,z = centre in the kit's axes, front towards +z. design = what to paint (see signs.js) */
  board(K, x, y, z, w, h, design, { yaw = 0, pitch = 0, both = false } = {}) { K.at(x, y, z, yaw, () => this.signs.push({ m: K.M.clone(), w, h, design, both }), pitch); }
  /** A red or amber lamp that blinks. Position in kit axes */
  beacon(K, x, y, z, colour, size, period) { const p = new THREE.Vector3(x, y, z).applyMatrix4(K.M); this.beacons.push({ p, colour, size, period }); }
}
