// Small modelling kit. Every shape is a plain "part" { p: positions, n: normals, i: indices, t?: uvs };
// a Mesher paints, places and merges parts into as few draw calls as possible.
//
// Conventions: metres, y up, +z is forward, +x is the vehicle's LEFT.
import * as THREE from 'three';
import { FINISH, FINISH_COUNT } from './materials.js';
import { noise2 } from '../core/noise.js';
import { bakeShade } from './shade.js';

const TAU = Math.PI * 2;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const v3 = (a) => (a.isVector3 ? a : V(a[0], a[1], a[2]));

// ------------------------------------------------------------------ normals

/**
 * Smooth normals that stay sharp where the surface folds by more than `crease` degrees.
 * Vertices are welded by position first, so seams (uv or patch borders) never show as shading lines.
 */
export function smooth(part, crease = 38) {
  const { p, i: idx, t } = part, nf = idx.length / 3, nv = p.length / 3, cos = Math.cos(crease * Math.PI / 180);
  const weld = new Int32Array(nv), map = new Map(); let nw = 0;
  for (let v = 0; v < nv; v++) {
    const k = `${Math.round(p[v * 3] * 5e3)},${Math.round(p[v * 3 + 1] * 5e3)},${Math.round(p[v * 3 + 2] * 5e3)}`;
    let w = map.get(k); if (w === undefined) { w = nw++; map.set(k, w); } weld[v] = w;
  }
  const fn = new Float32Array(nf * 3), fa = new Float32Array(nf), count = new Int32Array(nw + 1), good = [];
  for (let f = 0; f < nf; f++) {
    const a = idx[f * 3] * 3, b = idx[f * 3 + 1] * 3, c = idx[f * 3 + 2] * 3;
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z);
    if (l < 1e-10) continue; // drop slivers
    good.push(f); fn[f * 3] = x / l; fn[f * 3 + 1] = y / l; fn[f * 3 + 2] = z / l; fa[f] = l;
    for (let k = 0; k < 3; k++) count[weld[idx[f * 3 + k]] + 1]++;
  }
  for (let w = 0; w < nw; w++) count[w + 1] += count[w];
  const fill = count.slice(), adj = new Int32Array(good.length * 3);
  for (const f of good) for (let k = 0; k < 3; k++) adj[fill[weld[idx[f * 3 + k]]]++] = f;
  const out = { p: [], n: [], i: [] }, seen = new Map(); if (t) out.t = []; if (part.g) out.g = good.map((f) => part.g[f]);
  for (const f of good) for (let k = 0; k < 3; k++) {
    const v = idx[f * 3 + k], w = weld[v]; let x = 0, y = 0, z = 0;
    for (let q = count[w]; q < count[w + 1]; q++) {
      const g = adj[q]; if (fn[f * 3] * fn[g * 3] + fn[f * 3 + 1] * fn[g * 3 + 1] + fn[f * 3 + 2] * fn[g * 3 + 2] < cos) continue;
      x += fn[g * 3] * fa[g]; y += fn[g * 3 + 1] * fa[g]; z += fn[g * 3 + 2] * fa[g];
    }
    const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
    const key = v * 4096 * 16 + ((Math.round(x * 15) + 16) * 1024 + (Math.round(y * 15) + 16) * 32 + Math.round(z * 15) + 16);
    let o = seen.get(key);
    if (o === undefined) { o = out.p.length / 3; seen.set(key, o); out.p.push(p[v * 3], p[v * 3 + 1], p[v * 3 + 2]); out.n.push(x, y, z); if (t) out.t.push(t[v * 2], t[v * 2 + 1]); }
    out.i.push(o);
  }
  return out;
}

/** Join several parts into one. */
export function join(...parts) {
  const o = { p: [], n: [], i: [] }, t = parts.every((q) => q.t); if (t) o.t = [];
  for (const q of parts) { const b = o.p.length / 3; for (const x of q.p) o.p.push(x); for (const x of q.n) o.n.push(x); if (t) for (const x of q.t) o.t.push(x); for (const x of q.i) o.i.push(x + b); }
  return o;
}

const _m = new THREE.Matrix4(), _n = new THREE.Matrix3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
export function matrix({ at = [0, 0, 0], rot = [0, 0, 0], scale = 1 } = {}) {
  _s.set(...(Array.isArray(scale) ? scale : [scale, scale, scale]));
  return new THREE.Matrix4().compose(v3(at).clone(), _q.setFromEuler(_e.set(rot[0], rot[1], rot[2], 'YXZ')), _s);
}
/** A moved / turned / scaled copy of a part. */
export function place(part, opts) {
  const m = opts.isMatrix4 ? opts : matrix(opts), o = { p: new Array(part.p.length), n: new Array(part.n.length), i: part.i, t: part.t, g: part.g }; _n.getNormalMatrix(m);
  for (let k = 0; k < part.p.length; k += 3) {
    _v.set(part.p[k], part.p[k + 1], part.p[k + 2]).applyMatrix4(m); o.p[k] = _v.x; o.p[k + 1] = _v.y; o.p[k + 2] = _v.z;
    _v.set(part.n[k], part.n[k + 1], part.n[k + 2]).applyMatrix3(_n).normalize(); o.n[k] = _v.x; o.n[k + 1] = _v.y; o.n[k + 2] = _v.z;
  }
  if (m.determinant() < 0) { o.i = part.i.slice(); for (let k = 0; k < o.i.length; k += 3) { const a = o.i[k]; o.i[k] = o.i[k + 1]; o.i[k + 1] = a; } }
  return o;
}
export const mirrorX = (part) => place(part, _m.makeScale(-1, 1, 1));

// ------------------------------------------------------------------ 2D outlines and curves

/** Rounded rectangle outline (counter-clockwise), centred. r may be one radius or [tr, tl, bl, br]. */
export function roundRect(w, h, r, seg = 4) {
  const R = Array.isArray(r) ? r : [r, r, r, r], o = [];
  [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]].forEach(([sx, sy, q], k) => {
    const c = Math.min(R[k], w / 2 - 1e-5, h / 2 - 1e-5);
    for (let j = 0; j <= seg; j++) { const a = (q + j / seg) * Math.PI / 2; o.push([sx * (w / 2 - c) + Math.cos(a) * c, sy * (h / 2 - c) + Math.sin(a) * c]); }
  });
  return o;
}
/** Superellipse outline: e = 1 is an ellipse, towards 0 it becomes a box. */
export function oval(w, h, seg = 16, e = 1) {
  const o = []; for (let k = 0; k < seg; k++) { const a = k / seg * TAU, c = Math.cos(a), s = Math.sin(a); o.push([Math.sign(c) * Math.abs(c) ** e * w / 2, Math.sign(s) * Math.abs(s) ** e * h / 2]); } return o;
}
/** Smooth curve through points, resampled to n+1 points. */
export function spline(points, n = 16, closed = false) {
  if (points.length === 2 && !closed) return Array.from({ length: n + 1 }, (_, k) => v3(points[0]).clone().lerp(v3(points[1]), k / n));
  const c = new THREE.CatmullRomCurve3(points.map(v3), closed, 'centripetal'); return c.getSpacedPoints(n);
}
/** 1D piecewise curve: keys [[x, y], ...], smooth (monotone cubic) between keys. */
export function curve(keys) {
  const n = keys.length, m = new Array(n).fill(0), d = [];
  for (let k = 0; k < n - 1; k++) d.push((keys[k + 1][1] - keys[k][1]) / (keys[k + 1][0] - keys[k][0]));
  m[0] = d[0]; m[n - 1] = d[n - 2]; for (let k = 1; k < n - 1; k++) m[k] = d[k - 1] * d[k] <= 0 ? 0 : 2 * d[k - 1] * d[k] / (d[k - 1] + d[k]);
  return (x) => {
    if (x <= keys[0][0]) return keys[0][1]; if (x >= keys[n - 1][0]) return keys[n - 1][1];
    let k = 0; while (x > keys[k + 1][0]) k++; const h = keys[k + 1][0] - keys[k][0], t = (x - keys[k][0]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * keys[k][1] + (t3 - 2 * t2 + t) * h * m[k] + (-2 * t3 + 3 * t2) * keys[k + 1][1] + (t3 - t2) * h * m[k + 1];
  };
}

// ------------------------------------------------------------------ solids

/** Plain box, flat faces. Only for small or hidden things. */
export function box(w, h, d) {
  const o = { p: [], n: [], i: [], t: [] }, x = w / 2, y = h / 2, z = d / 2;
  const F = [[[x, -y, z], [x, -y, -z], [x, y, -z], [x, y, z], [1, 0, 0]], [[-x, -y, -z], [-x, -y, z], [-x, y, z], [-x, y, -z], [-1, 0, 0]], [[-x, y, z], [x, y, z], [x, y, -z], [-x, y, -z], [0, 1, 0]], [[-x, -y, -z], [x, -y, -z], [x, -y, z], [-x, -y, z], [0, -1, 0]], [[-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z], [0, 0, 1]], [[x, -y, -z], [-x, -y, -z], [-x, y, -z], [x, y, -z], [0, 0, -1]]];
  F.forEach((f, k) => { for (let j = 0; j < 4; j++) { o.p.push(...f[j]); o.n.push(...f[4]); o.t.push(j === 1 || j === 2 ? 1 : 0, j > 1 ? 1 : 0); } const b = k * 4; o.i.push(b, b + 1, b + 2, b, b + 2, b + 3); });
  return o;
}
/** Bevelled box, 44 triangles: every face keeps its own normal and the bevels blend between them, so edges look rounded. */
function chamfer(w, h, d, r) {
  const H = [w / 2, h / 2, d / 2], o = { p: [], n: [], i: [] }, id = {}, S = [-1, 1];
  for (let ax = 0; ax < 3; ax++) for (const sg of S) { const u = (ax + 1) % 3, v = (ax + 2) % 3; for (const a of S) for (const b of S) { const c = [0, 0, 0], n = [0, 0, 0], s = [0, 0, 0]; s[ax] = sg; s[u] = a; s[v] = b; c[ax] = sg * H[ax]; c[u] = a * (H[u] - r); c[v] = b * (H[v] - r); n[ax] = sg; id[ax + ':' + s] = o.p.length / 3; o.p.push(...c); o.n.push(...n); } }
  const tri = (a, b, c) => { const P = (k, x) => o.p[k * 3 + x], A = [0, 1, 2].map((x) => P(b, x) - P(a, x)), B = [0, 1, 2].map((x) => P(c, x) - P(a, x)), m = [0, 1, 2].map((x) => P(a, x) + P(b, x) + P(c, x)); (A[1] * B[2] - A[2] * B[1]) * m[0] + (A[2] * B[0] - A[0] * B[2]) * m[1] + (A[0] * B[1] - A[1] * B[0]) * m[2] < 0 ? o.i.push(a, c, b) : o.i.push(a, b, c); }, g = (ax, s) => id[ax + ':' + s], quad4 = (a, b, c, e) => { tri(a, b, c); tri(a, c, e); };
  for (let ax = 0; ax < 3; ax++) { const u = (ax + 1) % 3, v = (ax + 2) % 3, at = (x, a, b) => { const s = [0, 0, 0]; s[ax] = x; s[u] = a; s[v] = b; return s; };
    for (const sg of S) quad4(g(ax, at(sg, -1, -1)), g(ax, at(sg, 1, -1)), g(ax, at(sg, 1, 1)), g(ax, at(sg, -1, 1)));
    for (const a of S) for (const b of S) quad4(g(u, at(-1, a, b)), g(u, at(1, a, b)), g(v, at(1, a, b)), g(v, at(-1, a, b))); }
  for (const a of S) for (const b of S) for (const c of S) tri(g(0, [a, b, c]), g(1, [a, b, c]), g(2, [a, b, c]));
  return o;
}
/** Level of detail for everything built inside fn: scales the segment counts of tubes, lathes and balls. */
let LOD = 1;
/** True while a player's own vehicle is built: room for the small things nobody sees on passing traffic */
export const fine = () => LOD >= 1;
export function detail(k, fn) { const old = LOD; LOD = k; try { return fn(); } finally { LOD = old; } }
const segs = (n, min = 4) => (LOD === 1 ? n : Math.max(Math.min(n, min), Math.round(n * LOD)));

/** Box with rounded edges and proper soft highlights along them. */
export function rbox(w, h, d, r = 0.02, seg = 1) {
  if (LOD < 0.6 && Math.max(w, h, d) < 0.24) return box(w, h, d); // too small to show its bevels in traffic
  if (seg === 1 || LOD < 1) return chamfer(w, h, d, Math.min(r, w / 2.02, h / 2.02, d / 2.02));
  r = Math.min(r, w / 2, h / 2, d / 2); const H = [w / 2, h / 2, d / 2], o = { p: [], n: [], i: [] };
  const line = (hh) => { const l = []; for (let k = 0; k <= seg; k++) l.push(-hh + r - r * Math.tan((1 - k / seg) * Math.PI / 4)); for (let k = 0; k <= seg; k++) l.push(hh - r + r * Math.tan(k / seg * Math.PI / 4)); return l; };
  for (let ax = 0; ax < 3; ax++) for (const sg of [1, -1]) {
    const u = (ax + 1) % 3, v = (ax + 2) % 3, lu = line(H[u]), lv = line(H[v]), b = o.p.length / 3, nu = lu.length;
    for (const b1 of lv) for (const a1 of lu) {
      const c = [0, 0, 0]; c[ax] = sg * H[ax]; c[u] = a1; c[v] = b1; const q = c.map((x, k) => Math.max(-H[k] + r, Math.min(H[k] - r, x))); let nx = c[0] - q[0], ny = c[1] - q[1], nz = c[2] - q[2]; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      o.p.push(q[0] + nx * r, q[1] + ny * r, q[2] + nz * r); o.n.push(nx, ny, nz);
    }
    for (let j = 0; j < lv.length - 1; j++) for (let k = 0; k < nu - 1; k++) { const a = b + j * nu + k, q = [a, a + 1, a + nu + 1, a, a + nu + 1, a + nu]; if (sg < 0) q.reverse(); o.i.push(...q); }
  }
  return o;
}

/** Turn a profile [[radius, y], ...] around the y axis. */
export function lathe(profile, seg = 24, { crease = 32, a0 = 0, a1 = TAU } = {}) {
  seg = segs(seg, Math.min(seg, 12)); const o = { p: [], i: [] }, n = profile.length, full = Math.abs(a1 - a0 - TAU) < 1e-6;
  for (let k = 0; k <= seg; k++) { const a = a0 + (a1 - a0) * k / seg, c = Math.cos(a), s = Math.sin(a); for (const [r, y] of profile) o.p.push(s * r, y, c * r); }
  if (full) for (let j = 0; j < n * 3; j++) o.p[seg * n * 3 + j] = o.p[j];
  for (let k = 0; k < seg; k++) for (let j = 0; j < n - 1; j++) { const a = k * n + j, b = a + n; o.i.push(a, b, b + 1, a, b + 1, a + 1); }
  return smooth(o, crease);
}
/** Same, spun around the x axis (wheels, hubs, covers). Profile is [[radius, x], ...]. */
export const latheX = (profile, seg, opt) => place(lathe(profile, seg, opt), { rot: [0, 0, -Math.PI / 2] });
export const latheZ = (profile, seg, opt) => place(lathe(profile, seg, opt), { rot: [Math.PI / 2, 0, 0] });
/** Cylinder along y with a small bevel. */
export const cyl = (r, h, seg = 16, bev = 0.004, r2 = r) => lathe([[0, -h / 2], [r - bev, -h / 2], [r, -h / 2 + bev], [r2, h / 2 - bev], [r2 - bev, h / 2], [0, h / 2]], seg);
/** Ellipsoid. */
export const ball = (rx, ry = rx, rz = rx, seg = 16, rings0 = 10, rings = segs(rings0, 4)) => place(lathe(Array.from({ length: rings + 1 }, (_, k) => { const a = k / rings * Math.PI; return [k === 0 || k === rings ? 0 : Math.sin(a), -Math.cos(a)]; }), seg, { crease: 80 }), { scale: [rx, ry, rz] });

/** Tube along points. radius: number or t => number. flat = [sx, sy] squashes the cross-section; up steers its orientation. */
export function tube(points, radius, { n = 0, rad = 8, closed = false, caps = true, flat = [1, 1], ring = null, crease = 50, up = null } = {}) {
  rad = segs(rad, 3); if (n) n = segs(n, Math.min(n, points.length)); const P = n ? spline(points, n, closed) : points.map(v3), N = P.length, o = { p: [], i: [] }, R = typeof radius === 'function' ? radius : () => radius;
  const outline = ring || oval(2, 2, rad), M = outline.length, T = [], nrm = V(0, 0, 0), bin = V(0, 0, 0), t0 = V(0, 0, 0);
  for (let k = 0; k < N; k++) { const a = P[closed && k === 0 ? N - 2 : Math.max(0, k - 1)], b = P[closed && k === N - 1 ? 1 : Math.min(N - 1, k + 1)]; T.push(b.clone().sub(a).normalize()); }
  nrm.copy(up ? v3(up) : Math.abs(T[0].y) < 0.9 ? V(0, 1, 0) : V(1, 0, 0)); t0.copy(T[0]);
  for (let k = 0; k < N; k++) {
    if (up) nrm.copy(v3(up)); else if (k) { _q.setFromUnitVectors(t0, T[k]); nrm.applyQuaternion(_q); t0.copy(T[k]); }
    nrm.addScaledVector(T[k], -nrm.dot(T[k])).normalize(); bin.crossVectors(nrm, T[k]); const r = R(k / (N - 1));
    for (const [x, y] of outline) o.p.push(P[k].x + (bin.x * x * flat[0] + nrm.x * y * flat[1]) * r, P[k].y + (bin.y * x * flat[0] + nrm.y * y * flat[1]) * r, P[k].z + (bin.z * x * flat[0] + nrm.z * y * flat[1]) * r);
  }
  for (let k = 0; k < N - 1; k++) for (let j = 0; j < M; j++) { const a = k * M + j, b = k * M + (j + 1) % M; o.i.push(a, b, b + M, a, b + M, a + M); }
  if (caps && !closed) for (const e of [0, N - 1]) { const c = o.p.length / 3; o.p.push(P[e].x, P[e].y, P[e].z); for (let j = 0; j < M; j++) { const a = e * M + j, b = e * M + (j + 1) % M; e ? o.i.push(c, a, b) : o.i.push(c, b, a); } }
  return smooth(o, crease);
}
export const rod = (a, b, r = 0.01, rad = 8, r2 = r) => tube([a, b], (t) => r + (r2 - r) * t, { rad });
/** Limb: tapered capsule between two points. */
export function capsule(a, b, r0, r1 = r0, rad = 10) {
  a = v3(a); b = v3(b); const d = b.clone().sub(a), L = d.length(), pr = []; for (let k = 0; k <= 4; k++) { const q = k / 4 * Math.PI / 2; pr.push([r0 * Math.sin(q), -r0 * Math.cos(q)]); } for (let k = 0; k <= 4; k++) { const q = k / 4 * Math.PI / 2; pr.push([r1 * Math.cos(q), L + r1 * Math.sin(q)]); }
  pr[0][0] = pr[9][0] = 0; return place(lathe(pr, rad, { crease: 80 }), _m.compose(a, _q.setFromUnitVectors(V(0, 1, 0), d.normalize()), V(1, 1, 1)).clone());
}
/** Coil spring standing on the origin, along y. */
export function coil(r, h, turns, wire, seg = 12, rad = 5) { const P = []; for (let k = 0; k <= turns * seg; k++) { const a = k / seg * TAU; P.push(V(Math.cos(a) * r, h * k / (turns * seg), Math.sin(a) * r)); } return tube(P, wire, { rad, crease: 80 }); }

/** Skin a list of rings (each the same number of [x,y,z] points, counter-clockwise seen from the end of travel). */
export function loft(rings, { closed = true, caps = [true, true], crease = 38 } = {}) {
  const o = { p: [], i: [] }, M = rings[0].length, W = closed ? M : M - 1; for (const r of rings) for (const q of r) o.p.push(q[0], q[1], q[2]);
  for (let k = 0; k < rings.length - 1; k++) for (let j = 0; j < W; j++) { const a = k * M + j, b = k * M + (j + 1) % M; o.i.push(a, b, b + M, a, b + M, a + M); }
  [0, rings.length - 1].forEach((e, s) => { if (!caps[s] || !closed) return; const c = o.p.length / 3, r = rings[e]; o.p.push(r.reduce((x, q) => x + q[0], 0) / M, r.reduce((x, q) => x + q[1], 0) / M, r.reduce((x, q) => x + q[2], 0) / M); for (let j = 0; j < M; j++) { const a = e * M + j, b = e * M + (j + 1) % M; s ? o.i.push(c, a, b) : o.i.push(c, b, a); } });
  return smooth(o, crease);
}
/** Extrude a 2D outline (counter-clockwise, x/y) by depth along z, centred, with optional rounded edges and holes. */
export function extrude(outline, depth, { bevel = 0, seg = 1, holes = [], crease = 32 } = {}) {
  const s = new THREE.Shape(outline.map((q) => new THREE.Vector2(q[0], q[1]))); for (const h of holes) s.holes.push(new THREE.Path(h.map((q) => new THREE.Vector2(q[0], q[1]))));
  const g = new THREE.ExtrudeGeometry(s, { depth: depth - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: seg, steps: 1, curveSegments: 1 });
  g.translate(0, 0, -depth / 2 + bevel); const p = Array.from(g.attributes.position.array), i = g.index ? Array.from(g.index.array) : p.map((_, k) => k).slice(0, p.length / 3); g.dispose(); return smooth({ p, i }, crease);
}
/** Extruded in the side plane: outline is [[z, y], ...], thickness runs along x. */
export const slab = (zy, thick, opt) => place(extrude(zy, thick, opt), { rot: [0, -Math.PI / 2, 0] });
/** Surface from f(u, v) -> [x, y, z], u and v in 0..1. Optional thickness gives it a back and edges. */
export function surf(f, nu, nv, { thick = 0, crease = 38, flip = false } = {}) {
  const o = { p: [], i: [], t: [] }, W = nu + 1; for (let j = 0; j <= nv; j++) for (let k = 0; k <= nu; k++) { o.p.push(...f(k / nu, j / nv)); o.t.push(k / nu, j / nv); }
  for (let j = 0; j < nv; j++) for (let k = 0; k < nu; k++) { const a = j * W + k; flip ? o.i.push(a, a + W + 1, a + 1, a, a + W, a + W + 1) : o.i.push(a, a + 1, a + W + 1, a, a + W + 1, a + W); }
  if (!thick) return smooth(o, crease);
  const s = smooth(o, 180), acc = new Map(), N = o.p.length / 3, key = (v, a) => `${Math.round(a[v * 3] * 1e4)},${Math.round(a[v * 3 + 1] * 1e4)},${Math.round(a[v * 3 + 2] * 1e4)}`; // offset along the smooth normal
  for (let v = 0; v < s.p.length / 3; v++) acc.set(key(v, s.p), [s.n[v * 3], s.n[v * 3 + 1], s.n[v * 3 + 2]]);
  for (let v = 0; v < N; v++) { const q = acc.get(key(v, o.p)) || [0, 1, 0]; o.p.push(o.p[v * 3] - q[0] * thick, o.p[v * 3 + 1] - q[1] * thick, o.p[v * 3 + 2] - q[2] * thick); o.t.push(o.t[v * 2], o.t[v * 2 + 1]); }
  const m = o.i.length; for (let k = 0; k < m; k += 3) o.i.push(o.i[k] + N, o.i[k + 2] + N, o.i[k + 1] + N);
  const edge = (a, b) => (flip ? o.i.push(b, a, a + N, b, a + N, b + N) : o.i.push(a, a + N, b, b, a + N, b + N));
  for (let k = 0; k < nu; k++) { edge(k, k + 1); edge(nv * W + k + 1, nv * W + k); } for (let j = 0; j < nv; j++) { edge((j + 1) * W, j * W); edge(j * W + nu, (j + 1) * W + nu); }
  return smooth(o, crease);
}
/**
 * Rounded body along z: tanks, seats, silencers, fairings, scooter panels.
 * keys: [[z, width, yBottom, yTop, squareness?, x?], ...]; smooth between keys. squareness 1 = ellipse, 0.3 = nearly a box.
 * round: [back, front] length over which each end closes into a soft nose.
 */
export function hull(keys, { n = 14, seg = 18, e = 0.7, round = [0, 0], crease = 42 } = {}) {
  keys = keys.slice().sort((a, b) => a[0] - b[0]); const c = (k, d) => curve(keys.map((q) => [q[0], q[k] ?? d])), W = c(1), B = c(2), T = c(3), E = c(4, e), X = c(5, 0), z0 = keys[0][0], z1 = keys.at(-1)[0], rings = [];
  for (let k = 0; k <= n; k++) {
    const t = k / n, z = z0 + (z1 - z0) * (round[0] || round[1] ? 0.5 - 0.5 * Math.cos(t * Math.PI) : t); let q = 1;
    if (round[0] && z - z0 < round[0]) q = Math.sqrt(Math.max(0, 1 - (1 - (z - z0) / round[0]) ** 2)); if (round[1] && z1 - z < round[1]) q = Math.min(q, Math.sqrt(Math.max(0, 1 - (1 - (z1 - z) / round[1]) ** 2))); q = Math.max(q, 0.03);
    const m = (B(z) + T(z)) / 2, x = X(z); rings.push(oval(W(z) * q, (T(z) - B(z)) * q, seg, E(z)).map(([a, b]) => [a + x, b + m, z]));
  }
  return loft(rings, { crease });
}
/** Flat textured quad. right/up are half-vectors from the centre. */
export function quad(c, right, up) {
  c = v3(c); right = v3(right); up = v3(up); const n = right.clone().cross(up).normalize(), o = { p: [], n: [], i: [0, 1, 2, 0, 2, 3], t: [0, 0, 1, 0, 1, 1, 0, 1] };
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { o.p.push(c.x + right.x * a + up.x * b, c.y + right.y * a + up.y * b, c.z + right.z * a + up.z * b); o.n.push(n.x, n.y, n.z); } return o;
}

// ------------------------------------------------------------------ merging

/** Collects parts into one mesh. `ink(colour, finish)` sets the paint for the parts that follow. */
export class Mesher {
  constructor() { this.p = []; this.n = []; this.c = []; this.t = []; this.i = []; this.col = new THREE.Color(1, 1, 1); this.fin = 0; this.stack = []; this.base = null; }
  /** The colour 'tint' is white paint that each passing vehicle colours itself: see vary.js */
  ink(color, finish = 'plastic') { if (color === 'tint') { color = '#fff'; finish = finish === 'enamel' ? 'flat' : 'coat'; } this.col.set(color); this.fin = FINISH[finish]; if (this.fin === undefined) throw new Error('unknown finish ' + finish); return this; }
  /** Everything added inside fn is moved by `opts` (same options as place). */
  group(opts, fn) { const old = this.base, m = matrix(opts); this.base = old ? old.clone().multiply(m) : m; fn(this); this.base = old; return this; }
  /** Add a part. opts: at, rot, scale, both (also mirrored to the other side), rect ([u0,v0,u1,v1] for textured parts). */
  add(part, opts) {
    let q = opts && (opts.at || opts.rot || opts.scale) ? place(part, opts) : part;
    if (this.base) q = place(q, this.base);
    this.push(q, opts?.rect); if (opts?.both) this.push(mirrorX(q), opts?.rect); return this;
  }
  push(q, rect) {
    const b = this.p.length / 3, nv = q.p.length / 3, u = (this.fin + 0.5) / FINISH_COUNT; for (let k = 0; k < q.p.length; k++) { this.p.push(q.p[k]); this.n.push(q.n[k]); }
    for (let k = 0; k < nv; k++) { this.c.push(this.col.r, this.col.g, this.col.b); if (rect) this.t.push(rect[0] + (rect[2] - rect[0]) * q.t[k * 2], rect[1] + (rect[3] - rect[1]) * q.t[k * 2 + 1]); else if (this.raw && q.t) this.t.push(q.t[k * 2], q.t[k * 2 + 1]); else this.t.push(u, 0.5); }
    for (const k of q.i) this.i.push(k + b);
  }
  /** Add a part whose triangles carry tags (part.g). inks: { tag: [colour, finish] }; tags without an ink are left out (openings). */
  addTagged(part, inks, opts) {
    const groups = {}; part.g.forEach((g, k) => (groups[g] ||= []).push(part.i[k * 3], part.i[k * 3 + 1], part.i[k * 3 + 2]));
    for (const g in groups) { if (!inks[g]) continue; const map = new Map(), q = { p: [], n: [], i: [] }; for (const v of groups[g]) { let w = map.get(v); if (w === undefined) { w = q.p.length / 3; map.set(v, w); q.p.push(part.p[v * 3], part.p[v * 3 + 1], part.p[v * 3 + 2]); q.n.push(part.n[v * 3], part.n[v * 3 + 1], part.n[v * 3 + 2]); } q.i.push(w); } this.ink(...inks[g]).add(q, opts); }
    return this;
  }
  /** Tint vertices by a function (x, y, z, nx, ny, nz) -> amount 0..1 towards `color`. Used for road dirt and baked shade. */
  tint(color, fn, from = 0) {
    const k = new THREE.Color(color); for (let v = from; v < this.p.length / 3; v++) { const a = fn(this.p[v * 3], this.p[v * 3 + 1], this.p[v * 3 + 2], this.n[v * 3], this.n[v * 3 + 1], this.n[v * 3 + 2]); if (a <= 0) continue; const m = Math.min(1, a); this.c[v * 3] += (k.r - this.c[v * 3]) * m; this.c[v * 3 + 1] += (k.g - this.c[v * 3 + 1]) * m; this.c[v * 3 + 2] += (k.b - this.c[v * 3 + 2]) * m; }
    return this;
  }
  /** Damp laterite dust: strongest near the ground, blotchy, more on faces that look down or back. */
  dirt(top, amount = 0.6, color = '#6d4a33') { return this.tint(color, (x, y, z) => { const h = 1 - y / top; return h <= 0 ? 0 : amount * h * h * (0.45 + 1.1 * noise2(x * 5 + z * 3.1, y * 6 + z * 2.3)); }); }
  /** Everything added inside fn is indoors: in the shade, and no rain falls on it */
  indoors(fn) { const a = this.p.length / 3; fn(this); (this.dry ||= []).push([a, this.p.length / 3]); return this; }
  get tris() { return this.i.length / 3; }
  build() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.t, 2));
    if (this.p.length > 900) { const sh = bakeShade(this.p, this.n, this.i); for (const [a, b, s = 105] of this.dry || []) for (let k = a; k < b; k++) sh[k] = Math.max(sh[k], s); g.setAttribute('shade', new THREE.BufferAttribute(sh, 1, true)); } // contact shade, read by the shared paint
    g.setIndex(this.i); g.computeBoundingSphere(); return g;
  }
}
/** Mesher whose parts keep their own 0..1 uvs (for textured surfaces). */
export class SkinMesher extends Mesher { constructor() { super(); this.raw = true; } }

const asPart = (m) => ({ p: m.p, n: m.n, i: m.i });
/** A mirrored copy of a finished mesher, keeping colours and finishes. */
export function mirrored(m) { const o = new Mesher(), q = place(asPart(m), new THREE.Matrix4().makeScale(-1, 1, 1)); o.p = q.p; o.n = q.n; o.i = q.i; o.c = m.c.slice(); o.t = m.t.slice(); return o; }
export function append(to, m, x = 0, y = 0, z = 0) { const b = to.p.length / 3; for (let k = 0; k < m.p.length; k += 3) to.p.push(m.p[k] + x, m.p[k + 1] + y, m.p[k + 2] + z); for (const v of m.n) to.n.push(v); for (const v of m.c) to.c.push(v); for (const v of m.t) to.t.push(v); for (const v of m.i) to.i.push(v + b); return to; }
