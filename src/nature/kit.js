// A small modelling kit: boxes, roofs, lathes and tubes written straight into one vertex list per place.
// Local axes: +x right, +y up, +z the front of the thing. Texture coordinates are in metres, so brick and tile sizes are always true.
import * as THREE from 'three';
import { T } from './layers.js';
import { slot } from './palette.js';

const TAU = Math.PI * 2, m4 = new THREE.Matrix4(), v = new THREE.Vector3(), nm = new THREE.Vector3(), eu = new THREE.Euler(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), pos = new THREE.Vector3();
const colours = new Map(); const rgb = (c) => { let k = colours.get(c); if (!k) { const t = new THREE.Color(c); colours.set(c, k = [t.r, t.g, t.b]); } return k; };
// texture repeats per metre
const REP = { plain: 1.4, plaster: 0.28, laterite: 0.8, tiles: 1, concrete: 0.4, wood: 1, sheet: 1.1, granite: 0.45, moss: 0.7, rubble: 0.55, thatch: 0.8, soil: 0.4, brass: 3, iron: 1.5, cloth: 4, paper: 2, glaze: 3, feather: 4, leafy: 4, rope: 4, fur: 5 }, ROUGH = { plain: 0.6, brass: 0.3, iron: 0.55, glaze: 0.2, tiles: 0.78, sheet: 0.5, granite: 0.85 };

const pad = (a) => { const o = new Float32Array(a.length / 3 * 4); for (let i = 0, j = 0; i < a.length; i += 3, j += 4) { o[j] = a[i]; o[j + 1] = a[i + 1]; o[j + 2] = a[i + 2]; } return o; };

export class Kit {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.f = []; this.b = []; this.i = []; this.d = { p: [], n: [], u: [], k: [] }; this.floor = 0; this.lamp = null; this.M = new THREE.Matrix4(); this.stack = []; this.paint = {}; }
  get count() { return this.p.length / 3; }
  /** Lets go of the vertex lists once the meshes are made: tens of megabytes that a small phone needs */
  forget() { for (const k of ['p', 'n', 'u', 'c', 'f', 'b', 'i']) this[k] = []; this.d = { p: [], n: [], u: [], k: [] }; this.lean = null; this.near?.forget(); this.near = null; }
  /** Everything drawn until lampOff is lit after dark by a lamp at this spot: r = how far it reaches, k = how strong */
lampOn(x, y, z, r, k) { this.lamp = { p: new THREE.Vector3(x, y, z).applyMatrix4(this.M), r, k }; return this; }
  lampOff() { this.lamp = null; return this; }
  /** Small things worth drawing only from close by: fn gets a second kit with the same axes, which becomes its own mesh */
  small(fn) { const k = this.near ||= new Kit(); k.M.copy(this.M); k.floor = this.floor; k.lamp = this.lamp; fn(k); return this; }
  /** The ground now lies at local height y: mud and moss are measured from here */
  ground(y) { this.floor = v.set(0, y, 0).applyMatrix4(this.M).y; return this; }
  /** A mark on a wall that faces local +z (kinds: see decalMaterial). x,y = its middle */
  decal(kind, x, y, z, w, h, yaw = 0) { this.at(x, y, z, yaw, () => { const D = this.d; nm.set(0, 0, 1).transformDirection(this.M); const e = this.M.elements, sd = Math.abs(Math.sin(e[12] * 3.7 + e[13] * 9.1 + e[14] * 5.3)); for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { v.set((a - 0.5) * w, (b - 0.5) * h, 0.006).applyMatrix4(this.M); D.p.push(v.x, v.y, v.z); D.n.push(nm.x, nm.y, nm.z); D.u.push(a, b); D.k.push(kind, sd, w, h); } }); return this; }
  lampAt(nx, ny, nz) { const L = this.lamp; if (!L) return 0; const x = L.p.x - v.x, y = L.p.y - v.y, z = L.p.z - v.z, d = Math.hypot(x, y, z) || 1e-3; return L.k * Math.max(0, 0.12 + 0.88 * (x * nx + y * ny + z * nz) / d) / (1 + 2 * (d / L.r) ** 2); }
  /** Move the local axes. Everything inside fn is drawn there. */
  at(x, y, z, yaw, fn, pitch = 0, roll = 0, scale = 1) { this.stack.push(this.M.clone()); this.M.multiply(m4.compose(pos.set(x, y, z), q.setFromEuler(eu.set(pitch, yaw, roll, 'YXZ')), one.setScalar(scale))); fn(this); one.setScalar(1); this.M = this.stack.pop(); return this; }
  vert(x, y, z, nx, ny, nz, u, w, o) { v.set(x, y, z).applyMatrix4(this.M); nm.set(nx, ny, nz).transformDirection(this.M); this.p.push(v.x, v.y, v.z); this.n.push(nm.x, nm.y, nm.z); this.u.push(u, w); const s = o.col?.[0] === '$' ? +o.col.slice(1) : 0, c = rgb(s ? '#ffffff' : o.col ?? '#ffffff'), a = o.ao ?? 1; this.b.push(o.pane ? (40 + 7.9 * o.seed) * 64 : s * 64, Math.max(-100, Math.min(100, v.y - this.floor)) * 256, o.pane ? Math.min(511, Math.round(o.pane[0] * 100)) + 512 * Math.min(63, Math.round(o.pane[1] * 20)) : 0, Math.min(30, this.lampAt(nm.x, nm.y, nm.z)) * 1000); this.c.push(c[0] * a, c[1] * a, c[2] * a); const l = o.tex ?? 'plain'; this.f.push(T[l], o.rough ?? ROUGH[l] ?? 0.9, typeof o.sway === 'function' ? o.sway(y) : o.sway ?? 0, o.glow ?? 0); return this.count - 1; }
  /** four corners, counter-clockwise from the front; uv from edge lengths in metres */
  face(a, b, c, d, o = {}) {
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], L = Math.hypot(...n) || 1, R = (o.rep ?? REP[o.tex ?? 'plain']), w = Math.hypot(...e1) * R, h = Math.hypot(...e2) * R, w2 = Math.hypot(c[0] - d[0], c[1] - d[1], c[2] - d[2]) * R, k = (w - w2) / 2, u0 = o.u0 ?? (a[0] + a[2]) * R, v0 = o.v0 ?? a[1] * R; n[0] /= L; n[1] /= L; n[2] /= L;
    const A = this.vert(...a, ...n, u0, v0, o), B = this.vert(...b, ...n, u0 + w, v0, o), C = this.vert(...c, ...n, u0 + w - k, v0 + h, o), D = this.vert(...d, ...n, u0 + k, v0 + h, o); this.i.push(A, B, C, A, C, D); return this;
  }
  tri(a, b, c, o = {}) { const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], R = REP[o.tex ?? 'plain'], w = Math.hypot(...e1); const k = (e2[0] * e1[0] + e2[1] * e1[1] + e2[2] * e1[2]) / (w || 1), h = Math.sqrt(Math.max(0, e2[0] ** 2 + e2[1] ** 2 + e2[2] ** 2 - k * k)); this.i.push(this.vert(...a, ...n, 0, 0, o), this.vert(...b, ...n, w * R, 0, o), this.vert(...c, ...n, k * R, h * R, o)); return this; }
  /** box standing on y; x,z = centre. skip = string of faces to leave out: t b l r f k (back) */
  box(w, h, d, x, y, z, o = {}) { const a = x - w / 2, b = x + w / 2, c = z - d / 2, e = z + d / 2, t = y + h, s = o.skip ?? 'b'; if (!s.includes('f')) this.face([a, y, e], [b, y, e], [b, t, e], [a, t, e], o); if (!s.includes('k')) this.face([b, y, c], [a, y, c], [a, t, c], [b, t, c], o); if (!s.includes('r')) this.face([b, y, e], [b, y, c], [b, t, c], [b, t, e], o); if (!s.includes('l')) this.face([a, y, c], [a, y, e], [a, t, e], [a, t, c], o); if (!s.includes('t')) this.face([a, t, e], [b, t, e], [b, t, c], [a, t, c], o); if (!s.includes('b')) this.face([a, y, c], [b, y, c], [b, y, e], [a, y, e], o); return this; }
  /** turned shape: profile [[radius, y], ...] from bottom to top, smooth; sx/sz squash it into an oval */
  lathe(prof, seg, x, y, z, o = {}) {
    const sx = o.sx ?? 1, sz = o.sz ?? 1, R = o.rep ?? REP[o.tex ?? 'plain'], base = this.count; let along = 0; const rm = Math.max(...prof.map((p) => p[0])), rounds = Math.max(1, Math.round(TAU * rm * R));
    prof.forEach(([r, h], i) => { const a = prof[Math.max(0, i - 1)], b = prof[Math.min(prof.length - 1, i + 1)], dy = b[1] - a[1], dr = b[0] - a[0]; if (i) along += Math.hypot(r - prof[i - 1][0], h - prof[i - 1][1]); for (let j = 0; j <= seg; j++) { const g = j / seg * TAU, c = Math.cos(g), s = Math.sin(g); this.vert(x + c * r * sx, y + h, z + s * r * sz, c * dy / sx, -dr, s * dy / sz, j / seg * rounds, along * R, o); } });
    for (let i = 0; i < prof.length - 1; i++) for (let j = 0; j < seg; j++) { const a = base + i * (seg + 1) + j, c = a + seg + 1; this.i.push(a, c, a + 1, a + 1, c, c + 1); } return this;
  }
  ball(r, x, y, z, o = {}) { const n = o.n ?? 6, p = []; for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + i / n * Math.PI; p.push([Math.cos(a) * r + 1e-4, Math.sin(a) * r * (o.sy ?? 1)]); } return this.lathe(p, o.seg ?? 9, x, y, z, o); }
  cyl(r, h, x, y, z, o = {}) { const r2 = o.r2 ?? r, s = o.seg ?? 10; this.lathe([[r, 0], [r2, h]], s, x, y, z, o); if (!o.open) this.lathe([[r2, h], [1e-4, h + 1e-3]], s, x, y, z, o); return this; }
  /** round bar through points; r may be a number or one radius per point */
  bar(pts, r, o = {}) {
    const seg = o.seg ?? 5, base = this.count, C = pts.map((p) => new THREE.Vector3(...p)), R = REP[o.tex ?? 'plain']; let ref = new THREE.Vector3(0.93, 0.13, 0.31).normalize(), along = 0; const t = new THREE.Vector3();
    C.forEach((c, i) => { t.copy(C[Math.min(C.length - 1, i + 1)]).sub(C[Math.max(0, i - 1)]).normalize(); if (Math.abs(ref.dot(t)) > 0.95) ref.set(0.1, 0.98, -0.2); const x = ref.clone().addScaledVector(t, -ref.dot(t)).normalize(), y = t.clone().cross(x); ref = x.clone(); if (i) along += c.distanceTo(C[i - 1]); const rr = Array.isArray(r) ? r[i] : r; for (let j = 0; j <= seg; j++) { const g = j / seg * TAU, n = x.clone().multiplyScalar(Math.cos(g)).addScaledVector(y, Math.sin(g)); this.vert(c.x + n.x * rr, c.y + n.y * rr, c.z + n.z * rr, n.x, n.y, n.z, j / seg * Math.max(1, Math.round(TAU * rr * R)), along * R, o); } });
    for (let i = 0; i < C.length - 1; i++) for (let j = 0; j < seg; j++) { const a = base + i * (seg + 1) + j, c = a + seg + 1; this.i.push(a, a + 1, c, a + 1, c + 1, c); } return this;
  }
  /** Tiled roof over w x d (walls), eaves `over` metres out. hip 0 = gable, 1 = full hip. Ridge runs along x. */
  roof(w, d, y, rise, { over = 0.7, hip = 0, tex = 'tiles', col = tex === 'tiles' ? slot('roof', Math.abs(Math.round(this.M.elements[12] * 3 + this.M.elements[14] * 7))) : '#ffffff', under = '#5b4634', thick = 0.1, x = 0, z = 0, gable = null } = {}) {
    const W = w / 2 + over, D = d / 2 + over, drop = over * rise / (d / 2), y0 = y - drop, y1 = y + rise, k = hip * (d / 2 + over), R = W - k, o = { tex, col, v0: 0, u0: 0 }, u = { tex: 'wood', col: under }, e = { tex: 'wood', col: '#7a5b40' };
    const P = (a, b, c) => [x + a, b, z + c];
    this.face(P(-W, y0, D), P(W, y0, D), P(R, y1, 0), P(-R, y1, 0), o); this.face(P(W, y0, -D), P(-W, y0, -D), P(-R, y1, 0), P(R, y1, 0), o);
    if (hip) { this.tri(P(W, y0, D), P(W, y0, -D), P(R, y1, 0), o); this.tri(P(-W, y0, -D), P(-W, y0, D), P(-R, y1, 0), o); }
    const t = thick; this.face(P(-W, y0 - t, D), P(W, y0 - t, D), P(W, y0, D), P(-W, y0, D), e); this.face(P(W, y0 - t, -D), P(-W, y0 - t, -D), P(-W, y0, -D), P(W, y0, -D), e);
    if (hip) { this.face(P(W, y0 - t, D), P(W, y0 - t, -D), P(W, y0, -D), P(W, y0, D), e); this.face(P(-W, y0 - t, -D), P(-W, y0 - t, D), P(-W, y0, D), P(-W, y0, -D), e); this.face(P(-W, y0 - t, -D), P(W, y0 - t, -D), P(W, y0 - t, D), P(-W, y0 - t, D), u); } else {
      for (const s of [1, -1]) { const X = s * W, a = [P(X, y0 - t, D), P(X, y1 - t, 0), P(X, y1, 0), P(X, y0, D)], b = [P(X, y1 - t, 0), P(X, y0 - t, -D), P(X, y0, -D), P(X, y1, 0)]; for (const f of [a, b]) s > 0 ? this.face(...f, e) : this.face(f[1], f[0], f[3], f[2], e); }
      this.face(P(-W, y1 - t, 0), P(W, y1 - t, 0), P(W, y0 - t, D), P(-W, y0 - t, D), u); this.face(P(W, y1 - t, 0), P(-W, y1 - t, 0), P(-W, y0 - t, -D), P(W, y0 - t, -D), u);
      if (gable) for (const s of [1, -1]) { const X = s * w / 2, a = P(X, y, s * d / 2), b = P(X, y, -s * d / 2), c = P(X, y1 - t * 0.5, 0); this.tri(a, b, c, gable); } }
    if (tex === 'tiles') this.bar([P(-R, y1 + 0.02, 0), P(R, y1 + 0.02, 0)], 0.11, { col: '#a85a3c', seg: 6, tex: 'plaster' });
    if (tex === 'tiles' && hip) for (const a of [1, -1]) for (const b of [1, -1]) this.bar([P(a * W, y0 + 0.02, b * D), P(a * R, y1 + 0.02, 0)], 0.085, { col: '#a85a3c', seg: 5, tex: 'plaster' }); return this;
  }
  /** single-slope roof: high edge at the back (y1), low edge at the front (y0) */
  leanTo(w, z0, z1, y0, y1, o = {}) { const W = w / 2, t = 0.07; this.face([-W, y0, z1], [W, y0, z1], [W, y1, z0], [-W, y1, z0], { v0: 0, u0: 0, ...o }); this.face([-W, y1 - t, z0], [W, y1 - t, z0], [W, y0 - t, z1], [-W, y0 - t, z1], { tex: 'wood', col: '#5b4634' }); this.face([-W, y0 - t, z1], [W, y0 - t, z1], [W, y0, z1], [-W, y0, z1], { tex: 'wood', col: '#7a5b40' }); for (const s of [1, -1]) { const X = s * W, f = [[X, y0 - t, z1], [X, y1 - t, z0], [X, y1, z0], [X, y0, z1]]; s > 0 ? this.face(...f, { tex: 'wood', col: '#7a5b40' }) : this.face(f[1], f[0], f[3], f[2], { tex: 'wood', col: '#7a5b40' }); } return this; }
  geometry() { const g = new THREE.BufferGeometry(), A = (n, a, s) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(a), s)); A('position', this.p, 3); g.setAttribute('normal', new THREE.BufferAttribute(Int8Array.from(pad(this.n), (x) => Math.round(x * 127)), 4, true)); g.setAttribute('aB', new THREE.BufferAttribute(Int16Array.from(this.b, Math.round), 4)); A('uv', this.u, 2); A('color', this.c, 3); A('aFx', this.f, 4); g.setIndex(this.i); return g; }
  /** The marks on the walls, or null */
  marks() { const D = this.d, n = D.p.length / 3; if (!n) return null; const g = new THREE.BufferGeometry(), A = (k, a, s) => g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(a), s)); A('position', D.p, 3); A('normal', D.n, 3); A('uv', D.u, 2); A('aD', D.k, 4); const I = []; for (let i = 0; i < n; i += 4) I.push(i, i + 1, i + 2, i, i + 2, i + 3); g.setIndex(I); return g; }
  absorb(k) { const b = this.count; for (const a of ['p', 'n', 'u', 'c', 'f', 'b']) for (const x of k[a]) this[a].push(x); for (const i of k.i) this.i.push(i + b); }
}
