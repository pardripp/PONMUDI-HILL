// All plant geometry: the baked trees, and palms, clumps, tea, ferns, grass and rocks modelled here.
// Every model stands at the origin, y up, metres. Attributes: position, normal, uv, aFx (layer, shade, bend, leaf).
import * as THREE from 'three';
import { F } from './layers.js';
import { rng, noise2 } from '../core/noise.js';

const TAU = Math.PI * 2, V = (x, y, z) => new THREE.Vector3(x, y, z);

/** Collects vertices, then becomes a BufferGeometry */
export class Mold {
  constructor() { this.p = []; this.n = []; this.u = []; this.f = []; this.i = []; }
  get count() { return this.p.length / 3; }
  vert(x, y, z, nx, ny, nz, u, v, layer, ao = 1, flex = 0, leaf = 1) { const L = Math.hypot(nx, ny, nz) || 1; this.p.push(x, y, z); this.n.push(nx / L, ny / L, nz / L); this.u.push(u, v); this.f.push(layer, ao, flex, leaf); return this.count - 1; }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  /** tube through rings {x,y,z,r}; `rep` texture repeats round, `tile` metres per repeat along */
  tube(rings, seg, layer, rep, tile, { ao = 1, flex = 0, bulge = 0 } = {}) {
    let ref = V(1, 0, 0.1).normalize(), along = 0; const base = this.count, C = rings.map((q) => V(q.x, q.y, q.z));
    rings.forEach((q, i) => { const t = C[Math.min(C.length - 1, i + 1)].clone().sub(C[Math.max(0, i - 1)]).normalize(); if (i) along += C[i].distanceTo(C[i - 1]); const x = ref.clone().addScaledVector(t, -ref.dot(t)).normalize(), y = t.clone().cross(x); ref = x;
      for (let j = 0; j <= seg; j++) { const g = j / seg * TAU, c = Math.cos(g), s = Math.sin(g), n = x.clone().multiplyScalar(c).addScaledVector(y, s), r = q.r * (1 + bulge * Math.sin(along / tile * TAU)); this.vert(q.x + n.x * r, q.y + n.y * r, q.z + n.z * r, n.x, n.y, n.z, j / seg * rep, along / tile, layer, q.ao ?? ao, q.flex ?? flex, 0); } });
    for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < seg; j++) { const a = base + i * (seg + 1) + j, c = a + seg + 1; this.i.push(a, a + 1, c, a + 1, c + 1, c); }
  }
  /** flat picture standing on `at`, facing yaw, leaning back by `tilt` */
  card(at, w, h, yaw, tilt, layer, { ao = 1, flex = 0.3, up = 0.8, out = 0.5, low = 0.45 } = {}) {
    const c = Math.cos(yaw), s = Math.sin(yaw), ct = Math.cos(tilt), st = Math.sin(tilt), q = [];
    for (const [a, b] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]]) { const x = a * w * c + b * h * st * s, z = -a * w * s + b * h * st * c, y = b * h * ct; q.push(this.vert(at.x + x, at.y + y, at.z + z, x * out + at.x * 0.8 + s * 0.15, up, z * out + at.z * 0.8 + c * 0.15, a + 0.5, b * 0.985 + 0.007, layer, ao * (b ? 1 : low), b * flex, 1)); }
    this.quad(q[0], q[1], q[2], q[3]);
  }
  geometry() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('aFx', new THREE.Float32BufferAttribute(this.f, 4)); g.setIndex(this.i); return g; }
}

/** trees.json + trees.bin -> { name: {height, radius, lods:[geometry, geometry]} } */
export function decodeTrees(meta, buf) {
  const out = {};
  for (const m of meta.models) out[m.name] = { height: m.height, radius: m.radius, lods: m.lods.map((l) => {
    const N = l.verts, P = new Int16Array(buf, l.pos, N * 3), Q = new Int8Array(buf, l.nor, N * 4), U = new Int16Array(buf, l.uv, N * 2), X = new Uint8Array(buf, l.fx, N * 4), g = new THREE.BufferGeometry();
    const p = new Float32Array(N * 3), n = new Float32Array(N * 3), u = new Float32Array(N * 2), f = new Float32Array(N * 4);
    for (let i = 0; i < N; i++) { for (let a = 0; a < 3; a++) { p[i * 3 + a] = P[i * 3 + a] * m.scale; n[i * 3 + a] = Q[i * 4 + a] / 127; } u[i * 2] = U[i * 2] / 1024; u[i * 2 + 1] = U[i * 2 + 1] / 1024; f[i * 4] = X[i * 4]; for (let a = 1; a < 4; a++) f[i * 4 + a] = X[i * 4 + a] / 255; }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); g.setAttribute('aFx', new THREE.BufferAttribute(f, 4)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, l.idx, l.n), 1)); return g; }) };
  return out;
}

// ------------------------------------------------------------------ palms
/** One pinnate frond: an arching rib with a curtain of leaflets on both sides that droops more towards the tip */
function frond(m, o, yaw, rise, len, r, { width = 0.95, seg = 8, droop = 1.25, layer = F.palm, ao = 1, rib = true, stalk = 0.16 } = {}) {
  const dx = Math.sin(yaw), dz = Math.cos(yaw), sx = dz, sz = -dx; let a = rise, x = o.x, y = o.y, z = o.z; const st = len / seg, pts = [];
  for (let i = 0; i <= seg; i++) { pts.push({ x, y, z, a }); const c = Math.cos(a), s = Math.sin(a); x += dx * c * st; z += dz * c * st; y += s * st; a -= droop / seg * (0.55 + 0.9 * i / seg); }
  if (rib) m.tube(pts.filter((_, i) => i % 2 === 0 || i === seg).map((q, i, l) => ({ ...q, r: 0.045 * (1 - 0.8 * i / (l.length - 1)) + 0.006, flex: 0.35 + i / l.length * 0.5 })), 3, F.culm, 1, 1.5, { ao });
  const twist = (r() - 0.5) * 0.5;
  for (const side of [-1, 1]) { let prev = null; for (let i = 0; i <= seg; i++) { const t = i / seg, q = pts[i]; if (t < stalk - 0.02) continue; const k = (t - stalk) / (1 - stalk), w = width * Math.pow(Math.sin(Math.PI * Math.min(1, 0.16 + k * 0.8)), 0.65) * (k > 0.97 ? 0.35 : 1);
      const hang = 0.28 + 0.75 * k + side * twist, ca = Math.cos(q.a), sa = Math.sin(q.a), ch = Math.cos(hang), sh = Math.sin(hang); // leaflets fold down from the rib and sweep forward
      const ex = q.x + side * sx * w * ch + dx * ca * w * 0.35 + dx * sa * w * sh * 0.4, ez = q.z + side * sz * w * ch + dz * ca * w * 0.35 + dz * sa * w * sh * 0.4, ey = q.y - w * sh * Math.max(0.35, ca) + sa * w * 0.3;
      const nx = -dx * sa + side * sx * 0.55, ny = Math.max(0.3, ca), nz = -dz * sa + side * sz * 0.55, u = t * len / (width * 1.15), fl = 0.4 + 0.6 * t;
      const a1 = m.vert(q.x, q.y, q.z, nx, ny, nz, u, 0.02, layer, ao * 0.72, fl), b1 = m.vert(ex, ey, ez, nx * 1.4, ny, nz * 1.4, u, 0.97, layer, ao, fl + 0.12); if (prev) m.quad(prev[0], prev[1], b1, a1); prev = [a1, b1]; } }
}
/** Coconut: one smooth leaning, curving trunk with a swollen foot, ring scars, a full round head and nuts */
export function coconut(seed, H, lod = 0) {
  const m = new Mold(), r = rng(seed), lean = 1.1 + r() * 1.6, dir = r() * TAU, n = lod ? 6 : 15, rings = []; const at = (t) => { const c = lean * (1.5 * t * t - 0.5 * t * t * t); return { x: Math.sin(dir) * c, z: Math.cos(dir) * c }; };
  for (let i = 0; i <= n; i++) { const t = i / n, q = at(t); rings.push({ ...q, y: -0.6 + t * (H + 0.6), r: 0.125 + 0.05 * (1 - t) + 0.13 * Math.exp(-t * 16), ao: 0.7 + 0.3 * Math.min(1, t * 5), flex: t * t * 0.8 }); }
  m.tube(rings, lod ? 5 : 10, F.palmbark, 1, 0.95); const q = at(1), top = { x: q.x, y: H, z: q.z }, N = lod ? 13 : 23;
  for (let i = 0; i < N; i++) { const k = i / (N - 1), rise = 1.32 - 1.95 * Math.pow(k, 1.15) + (r() - 0.5) * 0.16; frond(m, { ...top, y: H + 0.12 - 0.3 * k }, i * 2.39996 + (r() - 0.5) * 0.3, rise, (4.3 + 0.7 * r()) * (1 - 0.28 * Math.max(0, 0.25 - k) * 4), r, { width: 0.95, seg: lod ? 4 : 8, droop: 1.35 + 0.3 * r(), ao: 0.62 + 0.38 * (1 - k * 0.8), rib: !lod }); }
  if (!lod) { for (let i = 0; i < 9; i++) { const a = i * 2.4, R = 0.3 + 0.1 * r(), y = H - 0.45 - 0.25 * r(), rr = 0.13; m.tube([0, 0.3, 0.7, 1].map((t) => ({ x: top.x + Math.sin(a) * R, z: top.z + Math.cos(a) * R, y: y - rr * 1.2 + t * rr * 2.4, r: rr * Math.sin(Math.PI * (0.08 + 0.84 * t)), flex: 0.8 })), 6, F.culm, 1, 3, { ao: 0.75 }); }
    for (let i = 0; i < 4; i++) { const a = r() * TAU; frond(m, { ...top, y: H - 0.25 }, a, -1.0 - r() * 0.3, 2.6, r, { width: 0.5, seg: 4, droop: 0.4, layer: F.palm, ao: 0.5, rib: false }); } } // old hanging skirt
  return m.geometry();
}
/** Areca: pencil-straight ringed stem, green crownshaft, short stiff head */
export function areca(seed, H, lod = 0) {
  const m = new Mold(), r = rng(seed), n = lod ? 3 : 8, lx = (r() - 0.5) * 0.5, rings = []; for (let i = 0; i <= n; i++) { const t = i / n; rings.push({ x: lx * t * t, z: 0, y: -0.4 + t * (H + 0.4), r: 0.085 - 0.02 * t, ao: 0.75 + 0.25 * t, flex: t * t * 0.9 }); }
  m.tube(rings, lod ? 4 : 7, F.palmbark, 1, 1.5); m.tube([{ x: lx, y: H - 0.05, z: 0, r: 0.09 }, { x: lx, y: H + 0.3, z: 0, r: 0.1 }, { x: lx, y: H + 0.95, z: 0, r: 0.06 }], lod ? 4 : 7, F.culm, 1, 2, { flex: 0.9 });
  for (let i = 0; i < (lod ? 7 : 10); i++) frond(m, { x: lx, y: H + 0.85, z: 0 }, i * 2.4 + r() * 0.2, 1.25 - i * 0.11, 2.1 + 0.3 * r(), r, { width: 0.72, seg: lod ? 3 : 6, droop: 1.3, rib: !lod, stalk: 0.08 }); return m.geometry();
}
/** Banana clump: a few soft stems, each with big paddles that arch and fold along the midrib */
export function banana(seed, lod = 0) {
  const m = new Mold(), r = rng(seed), stems = lod ? 3 : 4;
  for (let k = 0; k < stems; k++) { const a = k * 2.2 + r(), R = k ? 0.55 + 0.5 * r() : 0, H = (k ? 1.5 + 1.0 * r() : 2.7), bx = Math.sin(a) * R, bz = Math.cos(a) * R, lx = Math.sin(a) * 0.25 * H * 0.3, lz = Math.cos(a) * 0.25 * H * 0.3;
    m.tube([0, 0.5, 1].map((t) => ({ x: bx + lx * t, z: bz + lz * t, y: -0.3 + t * (H + 0.3), r: 0.13 - 0.06 * t, ao: 0.6 + 0.4 * t, flex: 0.3 * t })), lod ? 4 : 7, F.culm, 1, 3);
    const n = lod ? 5 : 8; for (let i = 0; i < n; i++) { const yaw = i * 2.4 + a, dx = Math.sin(yaw), dz = Math.cos(yaw), sx = dz, sz = -dx, L = (1.5 + 0.75 * r()) * (0.7 + H * 0.16), W = 0.29 + 0.06 * r(), seg = lod ? 3 : 6; let an = 1.35 - i / n * 0.75, x = bx + lx, y = H - 0.05, z = bz + lz, prev = null; const fold = 0.28 + 0.3 * r(), dr = 1.5 + r() * 0.7;
      for (let j = 0; j <= seg; j++) { const t = j / seg, c = Math.cos(an), s = Math.sin(an), fl = 0.3 + 0.7 * t, row = []; for (const [e, u] of [[-1, 0.02], [0, 0.5], [1, 0.98]]) { const w = e * W, h = Math.abs(e) * W * fold; row.push(m.vert(x + sx * w - dx * s * h, y + c * h * (t < 0.6 ? 1 : 1 - 2.2 * (t - 0.6)), z + sz * w - dz * s * h, -dx * s + sx * e * -0.3, Math.max(0.35, c), -dz * s + sz * e * -0.3, u, 0.01 + t * 0.98, F.banana, 0.65 + 0.35 * t, fl)); } if (prev) { m.quad(prev[0], prev[1], row[1], row[0]); m.quad(prev[1], prev[2], row[2], row[1]); } prev = row; x += dx * c * L / seg; z += dz * c * L / seg; y += s * L / seg; an -= dr / seg * (0.4 + 1.1 * t); } } }
  return m.geometry();
}
/** Bamboo clump: many culms from a tight base, arching outward at the top, with hanging leafy twigs */
export function bamboo(seed, H, lod = 0, arch = 1) {
  const m = new Mold(), r = rng(seed), N = lod ? 9 : 19;
  for (let k = 0; k < N; k++) { const a = k * 2.4 + r() * 0.5, R = 0.75 * Math.sqrt(k / N), h = H * (0.72 + 0.28 * r()), out = (1.6 + 2.6 * r()) * arch, dx = Math.sin(a), dz = Math.cos(a), n = lod ? 4 : 8, rings = []; const at = (t) => { const b = Math.pow(t, 2.6) * out; return { x: dx * (R + b), z: dz * (R + b), y: h * (t - 0.13 * Math.pow(t, 5) * arch) }; };
    for (let i = 0; i <= n; i++) { const t = i / n, q = at(t); rings.push({ ...q, y: q.y - (i ? 0 : 0.5), r: 0.055 * (1 - 0.82 * t) + 0.004, ao: 0.45 + 0.55 * t, flex: t * t }); } m.tube(rings, lod ? 3 : 5, F.culm, 1, 0.42);
    const c = lod ? 4 : 8; for (let i = 0; i < c; i++) { const t = 0.32 + 0.68 * (i + r()) / c, q = at(Math.min(1, t)), s = (lod ? 2.7 : 1.9) * (1.1 - 0.35 * t), yaw = r() * TAU; const b = m.p.length / 3; m.card(V(q.x, q.y - s * 0.1, q.z), s, s, yaw, 0.6 + r() * 0.7, F.bamboo, { flex: 1, ao: 0.55 + 0.45 * t, low: 0.75 }); for (let j = b; j < m.count; j++) m.f[j * 4 + 2] = t * t; } }
  return m.geometry();
}

// ------------------------------------------------------------------ low plants
export function fern(seed, lod = 0) { const m = new Mold(), r = rng(seed), n = lod ? 5 : 9; for (let i = 0; i < n; i++) { const yaw = i * 2.4 + r() * 0.4, L = 0.85 + 0.35 * r(), W = L * 0.42, dx = Math.sin(yaw), dz = Math.cos(yaw), sx = dz, sz = -dx, seg = lod ? 2 : 4; let a = 1.15 - 0.5 * r(), x = 0, y = -0.03, z = 0, p = null; for (let j = 0; j <= seg; j++) { const t = j / seg, c = Math.cos(a), s = Math.sin(a), row = [[-1, 0.02], [1, 0.98]].map(([e, u]) => m.vert(x + sx * e * W / 2, y, z + sz * e * W / 2, -dx * s + dx * 0.4, Math.max(0.5, c), -dz * s + dz * 0.4, u, 0.01 + t * 0.98, F.fern, 0.45 + 0.55 * t, t * 0.5)); if (p) m.quad(p[0], p[1], row[1], row[0]); p = row; x += dx * c * L / seg; y += s * L / seg; z += dz * c * L / seg; a -= 1.5 / seg; } } return m.geometry(); }
/** Rounded bush of leafy cards */
export function shrub(seed, layer, lod = 0) { const m = new Mold(), r = rng(seed), n = lod ? 4 : 9; for (let i = 0; i < n; i++) { const yaw = i * 2.4, R = i ? 0.26 : 0, s = (lod ? 1.25 : 0.95) * (0.85 + 0.3 * r()); m.card(V(Math.sin(yaw) * R, -0.06, Math.cos(yaw) * R), s * 1.15, s, yaw + (r() - 0.5), i ? 0.32 + 0.35 * r() : 0, layer, { flex: 0.35, ao: 0.95, low: 0.35 }); } return m.geometry(); }
export function taro(seed) { const m = new Mold(), r = rng(seed); for (let i = 0; i < 7; i++) { const yaw = i * 2.4, h = 0.45 + 0.4 * r(), R = 0.2 + 0.25 * r(), dx = Math.sin(yaw), dz = Math.cos(yaw), x = dx * R, z = dz * R; m.tube([{ x: 0, y: -0.05, z: 0, r: 0.014 }, { x: x * 0.7, y: h * 0.8, z: z * 0.7, r: 0.01 }, { x, y: h, z, r: 0.008 }], 3, F.culm, 1, 1, { ao: 0.6, flex: 0.2 }); const s = 0.42 + 0.2 * r(), t = 0.55 + 0.4 * r(), c = Math.cos(t), q = Math.sin(t), v = []; for (const [a, b] of [[-0.5, -0.2], [0.5, -0.2], [0.5, 0.8], [-0.5, 0.8]]) v.push(m.vert(x + dz * a * s + dx * b * s * c, h - b * s * q, z - dx * a * s + dz * b * s * c, dx * 0.4, 1, dz * 0.4, a + 0.5, b + 0.2, F.taro, 0.9, 0.35)); m.quad(v[0], v[1], v[2], v[3]); } return m.geometry(); }
/** A metre and a half of verge: tufts of fine blades scattered in a disc, `weeds` of them broad-leaved */
export function grassPatch(seed, { tufts = 14, size = 0.5, h = 0.4, weeds = 0 } = {}) { const m = new Mold(), r = rng(seed); for (let i = 0; i < tufts; i++) { const a = i * 2.4 + r(), R = 0.86 * Math.sqrt((i + 0.3) / tufts), w = i % Math.max(1, Math.round(tufts / Math.max(weeds, 0.01))) === 1, hh = h * (0.6 + 0.65 * r()) * (w ? 0.8 : 1); m.card(V(Math.sin(a) * R, -0.05, Math.cos(a) * R), size * (0.8 + 0.4 * r()) * (w ? 0.8 : 1), hh, r() * TAU, 0.05 + 0.3 * r(), w ? F.weeds : F.tallgrass, { flex: 0.35, low: 0.45, up: 1.8, out: 0.15 }); } return m.geometry(); }
/** Creeper mat, 2.4 m square, lying on the ground and following its slope. +z points downhill, where the loose ends hang */
export function creeper(seed) { const m = new Mold(), n = 4; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const u = i / n, v = j / n, e = Math.min(1, 3 * Math.min(u, 1 - u, v + 0.1, 1.1 - v)), y = 0.02 + e * (0.12 + 0.3 * noise2(u * 3 + seed, v * 3)); m.vert((u - 0.5) * 2.5, y, (v - 0.5) * 2.5, (u - 0.5) * 0.9, 1, (v - 0.4) * 0.9, 0.01 + u * 0.98, 0.99 - v * 0.98, F.creeper, 0.62 + 0.38 * e, 0.05); } for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; m.quad(a, a + n + 1, a + n + 2, a + 1); } return m.geometry(); }
/** Weathered boulder; y = 0 is ground level, a quarter of it is buried */
export function rock(seed, lod = 0) { const m = new Mold(), nu = [14, 7, 5][lod], nv = [9, 5, 3][lod], S = seed * 7.3; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const a = (i % nu) / nu * TAU, b = -Math.PI / 2 + j / nv * Math.PI, cx = Math.cos(b) * Math.cos(a), cy = Math.sin(b), cz = Math.cos(b) * Math.sin(a), n = noise2(cx * 1.4 + S, cz * 1.4 + cy * 1.7) - 0.5, n2 = noise2(cx * 3.6 + S, cz * 3.6 + cy * 3.1) - 0.5, k = 0.5 * (1 + n * 0.75 + n2 * 0.22), y = cy * k * 0.78; m.vert(cx * k * 1.12, y + 0.2, cz * k, cx, cy * 1.3, cz, i / nu * 2, j / nv, F.rock, 0.5 + 0.5 * Math.min(1, Math.max(0, (y + 0.25) * 3)), 0, 0); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, c = a + nu + 1; m.i.push(a, c, a + 1, a + 1, c, c + 1); } const g = m.geometry(); smooth(g, nu + 1, nv + 1); return g; }
function smooth(g, w, h) { const keep = g.attributes.normal.clone(); g.computeVertexNormals(); const n = g.attributes.normal; for (let j = 0; j < h; j++) { const a = j * w, b = a + w - 1; const x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), L = Math.hypot(x, y, z) || 1; n.setXYZ(a, x / L, y / L, z / L); n.setXYZ(b, x / L, y / L, z / L); } for (const j of [0, h - 1]) for (let i = 0; i < w; i++) n.setXYZ(j * w + i, keep.getX(j * w + i), keep.getY(j * w + i), keep.getZ(j * w + i)); }
/** Clipped tea hedge, 2.7 m along x, 1.15 m wide, waist high, flat plucking table with soft shoulders */
export function teaHedge(seed, lod = 0) {
  const m = new Mold(), r = rng(seed), nx = [13, 7, 1][lod], prof = [[[-0.5, -0.12], [-0.585, 0.3], [-0.52, 0.62], [-0.3, 0.79], [0, 0.83], [0.3, 0.79], [0.52, 0.62], [0.585, 0.3], [0.5, -0.12]], [[-0.52, -0.12], [-0.57, 0.48], [-0.28, 0.79], [0.28, 0.79], [0.57, 0.48], [0.52, -0.12]], [[-0.56, -0.15], [-0.36, 0.76], [0.36, 0.76], [0.56, -0.15]]][lod], L = 2.95, S = seed * 3.7;
  for (let i = 0; i <= nx; i++) { const t = i / nx * 2 - 1, x = (lod === 2 ? t : Math.sign(t) * (1 - Math.pow(1 - Math.abs(t), 1.35))) * L / 2, e0 = Math.abs(x) / (L / 2), seam = lod === 2 ? 1 : (1 - 0.13 * Math.exp(-Math.pow(x / 0.16, 2))) * (e0 > 0.72 ? Math.sqrt(Math.max(0.03, 1 - Math.pow((e0 - 0.72) / 0.28, 2.2))) * 0.72 + 0.28 : 1); prof.forEach(([z, y], j) => { const w = lod < 2 ? 1 + 0.16 * (noise2(x * 1.7 + S, j * 0.8) - 0.5) : 1, zz = z * seam * w, yy = y > 0 ? y * (0.45 + 0.55 * seam) * (1 + 0.12 * (noise2(x * 2.3 + S, z * 3 + 9) - 0.5)) : y; const e = j / (prof.length - 1) - 0.5; m.vert(x, yy, zz, 0, 0.25 + 1.1 * Math.cos(e * 2.6), Math.sin(e * 2.6) * 1.2, x * 0.95 + S, e * 2.3, F.teatop, y < 0 ? 0.2 : 0.42 + 0.62 * y * seam, 0.05 * Math.max(0, y), 0.3); }); }
  const w = prof.length; for (let i = 0; i < nx; i++) for (let j = 0; j < w - 1; j++) { const a = i * w + j; m.i.push(a, a + 1, a + w, a + 1, a + w + 1, a + w); }
  if (lod < 2) for (const s of [0, 1]) { const b = m.count, q = s * nx * w; for (let j = 0; j < w; j++) { const k = q + j; m.vert(m.p[k * 3], m.p[k * 3 + 1], m.p[k * 3 + 2], s ? 1 : -1, 0.4, 0, m.p[k * 3 + 2], m.p[k * 3 + 1], F.teatop, 0.5, 0, 0.3); } for (let j = 1; j < w - 1; j++) s ? m.i.push(b, b + j + 1, b + j) : m.i.push(b, b + j, b + j + 1); }
  if (lod === 0) for (let i = 0; i < 26; i++) { const x = (r() - 0.5) * L * 0.96, z = (r() - 0.5) * 1.05, y = 0.83 - 0.55 * Math.pow(Math.abs(z) / 0.55, 4) - 0.12; m.card(V(x, y, z), 0.42, 0.26 + 0.1 * r(), r() * TAU, 0.25, F.teashoot, { flex: 0.06, ao: 1, low: 0.75, up: 2, out: 0.2 }); }
  return m.geometry();
}

/** Every procedural plant with a far picture: name -> {height, radius, lods} */
export function growClumps() {
  const pack = (a, b) => { a.computeBoundingBox(); const q = a.boundingBox, p = a.attributes.position; let R = 0; for (let i = 0; i < p.count; i++) R = Math.max(R, Math.hypot(p.getX(i), p.getZ(i))); return { height: q.max.y, radius: R, lods: [a, b] }; };
  return { coconutA: pack(coconut(11, 13.5), coconut(11, 13.5, 1)), coconutB: pack(coconut(29, 10.5), coconut(29, 10.5, 1)), areca: pack(areca(5, 9.5), areca(5, 9.5, 1)), banana: pack(banana(17), banana(17, 1)), bamboo: pack(bamboo(23, 11), bamboo(23, 11, 1)), bambooArch: pack(bamboo(31, 13.5, 0, 1.75), bamboo(31, 13.5, 1, 1.75)), shrubfar: pack(shrub(3, F.shrub), shrub(3, F.shrub, 1)) };
}
/** How far a model reaches sideways, by height: reach[h] = widest radius anywhere below h metres (index = metres, scale 1) */
export function reachTable(geometry) { const p = geometry.attributes.position, t = new Float32Array(48); for (let i = 0; i < p.count; i++) { const y = p.getY(i), R = Math.hypot(p.getX(i), p.getZ(i)), k = Math.max(0, Math.min(47, Math.ceil(y))); if (R > t[k]) t[k] = R; } for (let k = 1; k < 48; k++) t[k] = Math.max(t[k], t[k - 1]); return t; }

export async function loadTrees(read) {
  const base = new URL('../../assets/nature/', import.meta.url);
  if (!read) read = async (f) => { const r = await fetch(new URL(f, base)); if (!r.ok) throw new Error(f); return r.arrayBuffer(); };
  const [j, b] = await Promise.all([read('trees.json'), read('trees.bin')]); const models = { ...decodeTrees(JSON.parse(new TextDecoder().decode(j)), b), ...growClumps() };
  for (const k in models) models[k].reach = reachTable(models[k].lods[0]); return models;
}
