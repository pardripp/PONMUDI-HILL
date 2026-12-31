// Extrudes a cross-section along the road and collects the result into one geometry. Used by barriers, drains and the bridge.
import * as THREE from 'three';
import { route } from '../core/route.js';

/** Collects quads with position, normal, uv (metres) and a paint attribute, then builds one BufferGeometry */
export class Builder {
  constructor() { this.p = []; this.n = []; this.uv = []; this.a = []; this.i = []; }
  get empty() { return !this.i.length; }
  /** Corners in order round the face; the winding is fixed to agree with the normal (nx,ny,nz) */
  quad(A, B, C, D, nx, ny, nz, uvs, paint) {
    const k = this.p.length / 3; for (const q of [A, B, C, D]) this.p.push(q[0], q[1], q[2]); for (let j = 0; j < 4; j++) { this.n.push(nx, ny, nz); this.uv.push(uvs[j][0], uvs[j][1]); this.a.push(paint[0], paint[1], paint[2 + j] ?? 1); }
    const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = D[0] - A[0], vy = D[1] - A[1], vz = D[2] - A[2];
    if ((uy * vz - uz * vy) * nx + (uz * vx - ux * vz) * ny + (ux * vy - uy * vx) * nz >= 0) this.i.push(k, k + 1, k + 2, k, k + 2, k + 3); else this.i.push(k, k + 2, k + 1, k, k + 3, k + 2);
  }
  /** Upright box turned by heading h (its z axis runs along the road); y0..y1, half sizes hx (across), hz (along) */
  box(x, z, h, y0, y1, hx, hz, paint = [0, 0], taper = 1) {
    const fx = Math.sin(h), fz = Math.cos(h), rx = -Math.cos(h), rz = Math.sin(h), P = (a, b, y, k) => [x + rx * a * hx * k + fx * b * hz * k, y, z + rz * a * hx * k + fz * b * hz * k], H = y1 - y0;
    for (const [a1, b1, a2, b2, nx, nz, w] of [[-1, -1, 1, -1, -fx, -fz, hx], [1, 1, -1, 1, fx, fz, hx], [1, -1, 1, 1, rx, rz, hz], [-1, 1, -1, -1, -rx, -rz, hz]]) this.quad(P(a1, b1, y0, 1), P(a2, b2, y0, 1), P(a2, b2, y1, taper), P(a1, b1, y1, taper), nx, 0, nz, [[0, 0], [w * 2, 0], [w * 2, H], [0, H]], [paint[0], paint[1], 0, 0, 1, 1]);
    this.quad(P(-1, -1, y1, taper), P(1, -1, y1, taper), P(1, 1, y1, taper), P(-1, 1, y1, taper), 0, 1, 0, [[0, 0], [hx * 2, 0], [hx * 2, hz * 2], [0, hz * 2]], [paint[0], paint[1], 1, 1, 1, 1]);
  }
  /**
   * Sweep `profile(s)` -> [[u, v], ...] along the stations. u = metres OUTWARD from the asphalt edge, v = height above the
   * road surface there. Points run from the road-side foot, over the top, to the outer foot. Normals are flat across the
   * profile and smooth along the road.
   */
  sweep(side, stations, profile, { paint = [0, 0], caps = true, base = 0 } = {}) {
    let prev = null; const p = {};
    const ring = (s) => {
      const w = route.halfWidthAt(s), h = route.headingAt(s), rx = -Math.cos(h) * side, rz = Math.sin(h) * side, pr = profile(s);
      return { s, rx, rz, h, pr, pts: pr.map(([u, v]) => { route.pointAt(s, side * (w + u), p); return [p.x, p.y + v, p.z]; }) };
    };
    for (const s of stations) {
      const r = ring(s);
      if (prev) for (let j = 0, run = 0; j < r.pr.length - 1; j++) {
        const [u0, v0] = r.pr[j], [u1, v1] = r.pr[j + 1], du = u1 - u0, dv = v1 - v0, L = Math.hypot(du, dv); if (L < 1e-4) continue;
        const nu = -dv / L, nv = du / L, k = this.p.length / 3;
        for (const q of [prev, r]) for (const e of [0, 1]) { const P = q.pts[j + e]; this.p.push(P[0], P[1], P[2]); this.n.push(q.rx * nu, nv, q.rz * nu); this.uv.push(q.s, run + e * L); this.a.push(paint[0], paint[1], Math.max(0, q.pr[j + e][1] - base)); }
        // orient towards the profile normal
        const A = prev.pts[j], B = prev.pts[j + 1], D = r.pts[j], ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = D[0] - A[0], vy = D[1] - A[1], vz = D[2] - A[2];
        const up = (uy * vz - uz * vy) * prev.rx * nu + (uz * vx - ux * vz) * nv + (ux * vy - uy * vx) * prev.rz * nu >= 0;
        if (up) this.i.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); else this.i.push(k, k + 2, k + 1, k + 2, k + 3, k + 1); run += L;
      } else if (caps) this.cap(r, -1, paint, base);
      prev = r;
    }
    if (caps && prev) this.cap(prev, 1, paint, base);
  }
  cap(r, dir, paint, base) {
    const fx = Math.sin(r.h) * dir, fz = Math.cos(r.h) * dir, k = this.p.length / 3, n = r.pts.length;
    r.pts.forEach((P, j) => { this.p.push(P[0], P[1], P[2]); this.n.push(fx, 0, fz); this.uv.push(r.pr[j][0], r.pr[j][1]); this.a.push(paint[0], paint[1], Math.max(0, r.pr[j][1] - base)); });
    for (let j = 1; j < n - 1; j++) { const A = r.pts[0], B = r.pts[j], C = r.pts[j + 1], c = ((B[1] - A[1]) * (C[2] - A[2]) - (B[2] - A[2]) * (C[1] - A[1])) * fx + ((B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0])) * fz; if (c >= 0) this.i.push(k, k + j, k + j + 1); else this.i.push(k, k + j + 1, k + j); }
  }
  build() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('aP', new THREE.Float32BufferAttribute(this.a, 3)); g.setIndex(this.i); g.computeBoundingSphere(); return g;
  }
}
