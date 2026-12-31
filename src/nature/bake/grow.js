// Runs in the page opened by trees.mjs. Recipes are in ez-tree units and scaled to `h` metres afterwards.
import * as THREE from 'three'; import { Tree } from '/ez/build/ez-tree.es.js'; import { F, TREES } from '/v2/src/nature/layers.js'; import { rng } from '/v2/src/core/noise.js';

const D = 'deciduous', E = 'evergreen';
// len/rad/ang/kids/start/gnarl/taper: one value per branch level. card = [size, how many per twig, start, angle]
const RECIPES = {
  rainA: { h: 27, seed: 3121, type: D, levels: 3, len: [46, 19, 11, 6], rad: [1.5, 0.62, 0.6, 0.6], ang: [0, 58, 48, 44], kids: [6, 4, 3], start: [0, 0.74, 0.35, 0.2], gnarl: [0.025, 0.09, 0.12, 0.05], taper: [0.35, 0.55, 0.6, 0.6], up: 0.012, card: [7.4, 2, 0.35, 42], leaf: 'rain', bark: 'barkpale', flare: 1.9, midEvery: 4 },
  rainB: { h: 23, seed: 1777, type: D, levels: 3, len: [40, 17, 10, 6], rad: [1.35, 0.6, 0.62, 0.6], ang: [0, 46, 44, 40], kids: [8, 3, 3], start: [0, 0.58, 0.3, 0.2], gnarl: [0.04, 0.1, 0.12, 0.05], taper: [0.4, 0.5, 0.6, 0.6], up: 0.014, card: [7.2, 2, 0.3, 45], leaf: 'dense', bark: 'bark', flare: 1.6, midEvery: 4 },
  broadA: { h: 13.5, seed: 4242, type: D, levels: 3, len: [17, 15, 9, 5.5], rad: [1.2, 0.66, 0.62, 0.6], ang: [0, 52, 46, 44], kids: [6, 4, 3], start: [0, 0.5, 0.3, 0.2], gnarl: [0.05, 0.11, 0.13, 0.05], taper: [0.4, 0.5, 0.6, 0.6], up: 0.01, card: [6.0, 2, 0.3, 45], leaf: 'dense', bark: 'bark', flare: 1.5, midEvery: 4 },
  broadB: { h: 10.5, seed: 991, type: D, levels: 2, len: [13, 15, 9], rad: [1.0, 0.7, 0.62], ang: [0, 56, 50], kids: [8, 6], start: [0, 0.42, 0.22], gnarl: [0.06, 0.13, 0.1], taper: [0.4, 0.6, 0.7], up: 0.012, card: [6.6, 5, 0.15, 48], leaf: 'rain', bark: 'bark', flare: 1.5, midEvery: 4 },
  silveroak: { h: 18, seed: 2002, type: E, levels: 1, len: [54, 13], rad: [1.05, 0.42], ang: [0, 62], kids: [48], start: [0, 0.24], gnarl: [0.02, 0.09], taper: [0.7, 0.7], up: 0.012, card: [5.6, 7, 0.12, 50], leaf: 'silveroak', bark: 'barkpale', flare: 1.35, midEvery: 4, minKid: 0.42 },
  pine: { h: 19.5, seed: 77, type: E, levels: 1, len: [58, 15], rad: [1.15, 0.4], ang: [0, 78], kids: [46], start: [0, 0.34], gnarl: [0.015, 0.06], taper: [0.7, 0.7], up: 0.006, card: [5.8, 7, 0.22, 48], leaf: 'pine', bark: 'barkpine', flare: 1.35, midEvery: 4, minKid: 0.4 },
  banyan: { h: 14, seed: 5150, type: D, levels: 3, len: [10, 22, 13, 8], rad: [2.6, 0.62, 0.6, 0.6], ang: [0, 66, 44, 42], kids: [9, 5, 3], start: [0, 0.35, 0.3, 0.2], gnarl: [0.06, 0.09, 0.11, 0.05], taper: [0.3, 0.55, 0.6, 0.6], up: 0.007, card: [6.6, 2, 0.3, 45], leaf: 'dense', bark: 'barkpale', flare: 1.9, midEvery: 4, roots: 26 },
  rubber: { h: 15, seed: 610, type: D, levels: 2, len: [34, 16, 9], rad: [0.72, 0.62, 0.6], ang: [0, 34, 40], kids: [6, 5], start: [0, 0.62, 0.3], gnarl: [0.03, 0.08, 0.1], taper: [0.35, 0.6, 0.7], up: 0.02, card: [6.0, 4, 0.2, 48], leaf: 'rubber', bark: 'barkpale', flare: 1.2, midEvery: 4 },
  shola: { h: 6.2, seed: 818, type: D, levels: 2, len: [8, 11, 7], rad: [0.95, 0.7, 0.62], ang: [0, 58, 52], kids: [8, 6], start: [0, 0.25, 0.2], gnarl: [0.16, 0.2, 0.14], taper: [0.4, 0.6, 0.7], up: 0.012, card: [5.0, 5, 0.12, 50], leaf: 'dense', bark: 'bark', flare: 1.4, midEvery: 4 },
  sapling: { h: 5.4, seed: 1212, type: D, levels: 1, len: [20, 9], rad: [0.34, 0.6], ang: [0, 52], kids: [13], start: [0, 0.25], gnarl: [0.05, 0.1], taper: [0.5, 0.7], up: 0.02, card: [5.6, 4, 0.2, 50], leaf: 'rain', bark: 'bark', flare: 1.1, midEvery: 3 },
};

/** ez-tree with its mesh building replaced by note-taking */
class Skeleton extends Tree {
  generateBranch(b) { this.now = b; super.generateBranch(b); }
  generateBranchIndices(o, b) { // rings of this branch: centre + radius
    const v = this.branches.verts, N = b.segmentCount + 1, rings = [];
    for (let i = 0; i <= b.sectionCount; i++) { const c = new THREE.Vector3(); for (let j = 0; j < b.segmentCount; j++) { const q = (o + i * N + j) * 3; c.x += v[q]; c.y += v[q + 1]; c.z += v[q + 2]; } c.divideScalar(b.segmentCount); const q = (o + i * N) * 3; rings.push({ c, r: Math.hypot(v[q] - c.x, v[q + 1] - c.y, v[q + 2] - c.z) }); }
    this.kept.push({ level: b.level, rings });
  }
  generateLeaf(p, e) { const s = this.options.leaves.size * (1 + this.rng.random(0.25, -0.25)); this.cards.push({ p: p.clone(), q: new THREE.Quaternion().setFromEuler(e), s }); }
  createBranchesGeometry() {} createLeavesGeometry() {} createTrellis() {}
}

function grow(R) {
  const t = new Skeleton(); const o = t.options; t.kept = []; t.cards = []; o.seed = R.seed; o.type = R.type; const b = o.branch; b.levels = R.levels;
  const set = (k, a) => a.forEach((v, i) => { b[k][i] = v; }); set('length', R.len); set('radius', R.rad); set('angle', R.ang); set('children', R.kids); set('start', R.start); set('gnarliness', R.gnarl); set('taper', R.taper); set('twist', [0, 0, 0, 0]); set('sections', [R.type === E ? 14 : 9, 6, 5, 4]); set('segments', [6, 4, 3, 3]);
  b.force.direction = new THREE.Vector3(0, 1, 0); b.force.strength = R.up; o.leaves.size = R.card[0]; o.leaves.count = R.card[1]; o.leaves.start = R.card[2]; o.leaves.angle = R.card[3]; t.generate(); return { branches: t.kept, cards: t.cards };
}

const V = (x, y, z) => new THREE.Vector3(x, y, z);
class Mesh { constructor() { this.p = []; this.n = []; this.u = []; this.f = []; this.i = []; } get count() { return this.p.length / 3; } vert(p, n, u, v, layer, ao, flex, leaf) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.u.push(u, v); this.f.push(layer, ao, flex, leaf); return this.count - 1; } }

/** Tube along rings with a stable frame, so nothing twists or tears */
function tube(m, rings, seg, layer, H, tile) {
  let ref = V(1, 0, 0.13).normalize(), along = 0; const base = m.count, r0 = Math.max(0.05, rings[0].r), rep = Math.max(1, Math.round(r0 * 2 * Math.PI / tile));
  rings.forEach((q, i) => { const a = rings[Math.max(0, i - 1)].c, b = rings[Math.min(rings.length - 1, i + 1)].c, t = b.clone().sub(a).normalize(); if (i) along += q.c.distanceTo(rings[i - 1].c); const x = ref.clone().addScaledVector(t, -ref.dot(t)).normalize(), y = t.clone().cross(x); ref = x;
    for (let j = 0; j <= seg; j++) { const g = j / seg * Math.PI * 2, n = x.clone().multiplyScalar(Math.cos(g)).addScaledVector(y, Math.sin(g)); const p = q.c.clone().addScaledVector(n, q.r * (q.lobe ? 1 + q.lobe * Math.cos(g * 5 + 1) : 1)); m.vert(p, n, j / seg * rep, along / tile, layer, Math.min(1, 0.55 + 0.45 * Math.min(1, q.c.y / 1.5)), Math.pow(Math.max(0, q.c.y / H), 2), 0); } });
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < seg; j++) { const a = base + i * (seg + 1) + j, c = a + seg + 1; m.i.push(a, a + 1, c, a + 1, c + 1, c); }
}

function meshTree(name, R, r) {
  const { branches, cards } = grow(R); let top = 0; for (const c of cards) top = Math.max(top, V(0, c.s, 0).applyQuaternion(c.q).add(c.p).y); const k = R.h / top;
  for (const b of branches) for (const q of b.rings) { q.c.multiplyScalar(k); q.r *= k; } for (const c of cards) { c.p.multiplyScalar(k); c.s *= k; }
  // broadleaved crowns are domes, not spires: squash whatever rises above the crown's middle
  if (R.type === D) { let cy = 0, w = 0; for (const c of cards) { cy += c.p.y; w = Math.max(w, Math.hypot(c.p.x, c.p.z)); } cy /= cards.length; const L = w * (R.dome || 0.5), f = (p) => { const d = p.y - cy; if (d > 0) p.y = cy + L * Math.tanh(d / L); }; for (const b of branches) for (const q of b.rings) f(q.c); for (const c of cards) f(c.p); }
  // trunk: root flare, sunk below the ground so slopes never show a gap
  const trunk = branches[0].rings, f0 = trunk[0].r; const low = []; for (const [y, w, l] of [[-1.4, R.flare * 1.15, 0.12], [0, R.flare, 0.12], [0.35, 1 + (R.flare - 1) * 0.5, 0.08], [0.9, 1 + (R.flare - 1) * 0.18, 0.03]]) low.push({ c: V(trunk[0].c.x, y, trunk[0].c.z), r: f0 * w, lobe: l }); branches[0].rings = low.concat(trunk.filter((q) => q.c.y > 1.5));
  if (R.roots) { // banyan: hanging roots under the big limbs, some have reached the ground and thickened
    const limbs = branches.filter((b) => b.level === 1); for (let i = 0; i < R.roots; i++) { const b = limbs[i % limbs.length], q = b.rings[Math.min(b.rings.length - 1, 1 + Math.floor(r() * (b.rings.length - 1)))], grounded = i % 2 === 0, end = grounded ? -0.8 : q.c.y * (0.25 + 0.4 * r()), w = grounded ? 0.09 + 0.16 * r() : 0.035, n = 5, rings = []; for (let j = 0; j <= n; j++) { const t = j / n; rings.push({ c: V(q.c.x + Math.sin(t * 5 + i) * 0.09, q.c.y + (end - q.c.y) * t, q.c.z + Math.cos(t * 4 + i) * 0.09), r: w * (grounded ? 0.8 + 0.5 * t * t : 1 - 0.6 * t) }); } branches.push({ level: 1.5, rings }); } }
  // crown centre: normals point away from it, shade grows towards it
  const c0 = V(0, 0, 0); for (const c of cards) c0.add(c.p); c0.divideScalar(cards.length); let rx = 0, ry = 0; for (const c of cards) { rx = Math.max(rx, Math.hypot(c.p.x - c0.x, c.p.z - c0.z)); ry = Math.max(ry, Math.abs(c.p.y - c0.y)); }
  const leaf = F[R.leaf], bark = F[R.bark], H = R.h, ever = R.type === E, lods = [];
  for (const lod of [0, 1]) {
    const m = new Mesh();
    for (const b of branches) { if (b.level > (lod ? 1.2 : 2)) continue; if (lod && b.level === 1 && ever) continue; let q = b.rings; if (lod) q = q.filter((_, i) => i % 2 === 0 || i === q.length - 1); else if (b.level === 2) q = q.filter((_, i) => i % 2 === 0 || i === q.length - 1); tube(m, q, b.level === 0 ? (lod ? 6 : 11) : b.level < 2 ? (lod ? 3 : 5) : 3, bark, H, b.level === 0 ? 1.6 : 0.9); }
    cards.forEach((c, i) => {
      if (lod && (i * 7 + 3) % R.midEvery) return; const s = c.s * (lod ? 1.62 : 1), up = V(0, 1, 0).applyQuaternion(c.q), nx = V(0, 0, 1).applyQuaternion(c.q), sx = V(1, 0, 0).applyQuaternion(c.q), p0 = c.p.clone().addScaledVector(up, -s * (lod ? 0.22 : 0.06)); const bend = 0.16 * s;
      const flip = r() < 0.5, uvs = flip ? [1, 0] : [0, 1], e = 0.012, quad = [];
      // a slightly cupped card: two halves meeting on the twig
      for (const [u, v, d] of [[-0.5, 0, 0.6], [0.5, 0, 0.6], [-0.5, 1, 1], [0.5, 1, 1], [0, 0, 0], [0, 1, 0.35]]) { const p = p0.clone().addScaledVector(sx, u * s).addScaledVector(up, v * s).addScaledVector(nx, -bend * d); const w = p.clone().sub(c0); w.x /= rx; w.z /= rx; w.y /= ry; const dd = Math.min(1.25, w.length()); const n = p.clone().sub(c0); n.y = n.y * (ever ? 0.6 : 1) + 0.35 * H * 0.1; n.normalize().addScaledVector(V(0, 1, 0), 0.3).normalize(); const ao = Math.min(1, (0.3 + 0.55 * dd) * (0.82 + 0.22 * Math.max(-1, Math.min(1, w.y)))); quad.push(m.vert(p, n, u === 0 ? 0.5 : (u < 0 ? uvs[0] : uvs[1]) * (1 - 2 * e) + e, v * (1 - 2 * e) + e, leaf, ao, Math.pow(Math.max(0, p.y / H), 2), 1)); }
      if (lod) m.i.push(quad[0], quad[1], quad[3], quad[0], quad[3], quad[2]); else m.i.push(quad[0], quad[4], quad[5], quad[0], quad[5], quad[2], quad[4], quad[1], quad[3], quad[4], quad[3], quad[5]);
    });
    lods.push(m);
  }
  let radius = 0; for (let i = 0; i < lods[0].p.length; i += 3) radius = Math.max(radius, Math.hypot(lods[0].p[i], lods[0].p[i + 2])); let height = 0; for (let i = 1; i < lods[0].p.length; i += 3) height = Math.max(height, lods[0].p[i]); return { name, height, radius, cards: cards.length, lods };
}

export function growAll() {
  const models = [], parts = []; let at = 0; const push = (a) => { const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength), pad = (4 - b.length % 4) % 4, o = at; parts.push(b, new Uint8Array(pad)); at += b.length + pad; return o; };
  for (const n of TREES) { const t = meshTree(n, RECIPES[n], rng(RECIPES[n].seed)), S = Math.max(t.radius, t.height) * 1.1 / 32767; models.push({ name: n, height: t.height, radius: t.radius, cards: t.cards, scale: S, lods: t.lods.map((m) => {
    const V = m.count, used = new Int32Array(V).fill(-1), order = []; for (const i of m.i) if (used[i] < 0) { used[i] = order.length; order.push(i); } const N = order.length, P = new Int16Array(N * 3), Q = new Int8Array(N * 4), U = new Int16Array(N * 2), X = new Uint8Array(N * 4); // drop unused vertices
    order.forEach((s, d) => { for (let a = 0; a < 3; a++) { P[d * 3 + a] = Math.round(m.p[s * 3 + a] / S); Q[d * 4 + a] = Math.round(m.n[s * 3 + a] * 127); } U[d * 2] = Math.round(m.u[s * 2] * 1024); U[d * 2 + 1] = Math.round(m.u[s * 2 + 1] * 1024); X[d * 4] = m.f[s * 4]; for (let a = 1; a < 4; a++) X[d * 4 + a] = Math.round(Math.min(1, m.f[s * 4 + a]) * 255); });
    return { verts: N, tris: m.i.length / 3, pos: push(P), nor: push(Q), uv: push(U), fx: push(X), idx: push(new Uint16Array(m.i.map((i) => used[i]))), n: m.i.length }; }) }); }
  const all = new Uint8Array(at); let o = 0; for (const p of parts) { all.set(p, o); o += p.length; } let s = ''; for (let i = 0; i < all.length; i += 32768) s += String.fromCharCode(...all.subarray(i, i + 32768)); return { bin: btoa(s), meta: { models } };
}
