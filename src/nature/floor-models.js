// Models for the forest floor and the verge: leaf litter, pebbles, fallen logs, tree ferns, wild flowers and wall weeds.
// Same rules as plants.js: origin at the foot, y up, metres, attributes position, normal, uv, aFx (layer, shade, bend, leaf).
import { F } from './layers.js';
import { Mold, rock } from './plants.js';
import { rng, noise2 } from '../core/noise.js';

const TAU = Math.PI * 2;

/** Fallen leaves: three thin sheets turned against each other, lifted a little in the middle, about 1.7 m across */
export function litterMat(seed) {
  const m = new Mold(), r = rng(seed), n = 2;
  for (let k = 0; k < 3; k++) { const a = k * 2.1 + r(), c = Math.cos(a), s = Math.sin(a), S = 1.35 - 0.16 * k, ox = k ? (r() - 0.5) * 0.9 : 0, oz = k ? (r() - 0.5) * 0.9 : 0, b = m.count;
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const u = i / n - 0.5, v = j / n - 0.5, x = (u * c + v * s) * S + ox, z = (v * c - u * s) * S + oz, mid = i === 1 && j === 1; m.vert(x, 0.035 + 0.012 * k + (mid ? 0.05 : 0), z, u * 0.3, 1, v * 0.3, u + 0.5, 0.01 + (v + 0.5) * 0.98, F.litter, 0.72 + 0.1 * k, 0, 1); }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const q = b + j * (n + 1) + i; m.quad(q, q + n + 1, q + n + 2, q + 1); } }
  return m.geometry();
}

/** A handful of small stones, half sunk in the ground */
export function pebbles(seed) {
  const m = new Mold(), r = rng(seed), g = rock(seed, 2), P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, X = g.attributes.aFx;
  for (let k = 0; k < 6; k++) { const a = k * 2.4 + r(), R = 0.55 * Math.sqrt((k + 0.3) / 6), sc = 0.09 + 0.13 * r() * r(), yaw = r() * TAU, c = Math.cos(yaw), s = Math.sin(yaw), flat = 0.6 + 0.3 * r(), b = m.count;
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), nx = N.getX(i), nz = N.getZ(i); m.vert(Math.sin(a) * R + (x * c + z * s) * sc, y * sc * flat, Math.cos(a) * R + (z * c - x * s) * sc, nx * c + nz * s, N.getY(i), nz * c - nx * s, U.getX(i) * 0.3 + k * 0.37, U.getY(i) * 0.3 + k * 0.21, F.rock, X.getY(i), 0, 0); }
    for (let i = 0; i < g.index.count; i++) m.i.push(b + g.index.getX(i)); }
  return m.geometry();
}

/** A fallen trunk, 3.4 m along x, with broken ends, a stub of a branch, small ferns and shelf mushrooms */
export function fallenLog(seed, lod = 0) {
  const m = new Mold(), r = rng(seed), n = lod ? 3 : 8, L = 3.4, rings = [];
  for (let i = 0; i <= n; i++) { const t = i / n, x = (t - 0.5) * L; rings.push({ x, y: 0.15 + 0.03 * Math.sin(t * 5), z: 0.12 * Math.sin(t * 3 + seed), r: (0.23 - 0.07 * t) * (0.93 + 0.14 * noise2(t * 6 + seed, 2)), ao: 0.85 }); }
  m.tube(rings, lod ? 6 : 11, F.bark, 1, 1.5);
  for (const q of [rings[0], rings[n]]) { const e = q === rings[0] ? -1 : 1, k = lod ? 6 : 11, c = m.vert(q.x + e * 0.02, q.y, q.z, e, 0, 0, 0.5, 0.5, F.barkpale, 0.5, 0, 0), b = m.count; for (let j = 0; j <= k; j++) { const a = j / k * TAU; m.vert(q.x + e * (j % 2 ? 0.07 : 0), q.y + Math.sin(a) * q.r, q.z + Math.cos(a) * q.r, e, 0, 0, 0.5 + Math.cos(a) * 0.2, 0.5 + Math.sin(a) * 0.2, F.barkpale, 0.7, 0, 0); } for (let j = 0; j < k; j++) e < 0 ? m.i.push(c, b + j + 1, b + j) : m.i.push(c, b + j, b + j + 1); }
  if (lod) return m.geometry();
  m.tube([{ x: 0.5, y: 0.3, z: 0.05, r: 0.07 }, { x: 0.72, y: 0.55, z: 0.22, r: 0.05 }, { x: 0.8, y: 0.72, z: 0.34, r: 0.025 }], 6, F.bark, 1, 1.2);
  for (let i = 0; i < 5; i++) { const x = -1.2 + i * 0.16 + r() * 0.1, y = 0.2 + 0.1 * r(), R = 0.06 + 0.05 * r(), c = m.vert(x, y + 0.02, 0.17, 0, 1, 0.4, 0.5, 0.5, F.barkpale, 1, 0, 0), b = m.count; for (let j = 0; j <= 5; j++) { const a = j / 5 * Math.PI; m.vert(x + Math.cos(a) * R, y, 0.17 + Math.sin(a) * R * 1.2, 0, 1, 0.5, 0.5 + Math.cos(a) * 0.05, 0.5, F.barkpale, 1, 0, 0); } for (let j = 0; j < 5; j++) m.i.push(c, b + j + 1, b + j); }
  for (const x of [-0.5, 1.15]) for (let i = 0; i < 4; i++) leafStrip(m, { x, y: 0.3, z: 0 }, i * 1.7 + x, 1.1, 0.34 + 0.12 * r(), 0.15, 3, 1.9, 0.9);
  return m.geometry();
}

/** One arching fern leaf */
function leafStrip(m, o, yaw, rise, L, W, seg, droop, ao) {
  const dx = Math.sin(yaw), dz = Math.cos(yaw); let { x, y, z } = o, a = rise, p = null;
  for (let j = 0; j <= seg; j++) { const t = j / seg, c = Math.cos(a), s = Math.sin(a), row = [-1, 0, 1].map((e) => m.vert(x + dz * e * W / 2, y - Math.abs(e) * W * 0.16, z - dx * e * W / 2, -dx * s + dz * e * 0.35, Math.max(0.5, c), -dz * s - dx * e * 0.35, 0.5 + e * 0.48, 0.01 + t * 0.98, F.fern, ao * (0.6 + 0.4 * t), 0.15 + t * 0.6)); if (p) { m.quad(p[0], p[1], row[1], row[0]); m.quad(p[1], p[2], row[2], row[1]); } p = row; x += dx * c * L / seg; y += s * L / seg; z += dz * c * L / seg; a -= droop / seg; }
}
/** Tree fern (Cyathea) of the wet stream sides: dark scaly trunk under an umbrella of long fronds */
export function treeFern(seed, lod = 0) {
  const m = new Mold(), r = rng(seed), H = 2.5, n = lod ? 2 : 6, N = lod ? 8 : 15, lean = 0.3, rings = [];
  for (let i = 0; i <= n; i++) { const t = i / n; rings.push({ x: lean * t * t, y: -0.3 + t * (H + 0.3), z: 0, r: 0.10 + 0.05 * Math.exp(-t * 5) + 0.02 * t, ao: 0.45 + 0.25 * t, flex: t * t * 0.15 }); }
  m.tube(rings, lod ? 5 : 9, F.palmbark, 1, 0.35);
  for (let i = 0; i < N; i++) { const young = i < N * 0.3; leafStrip(m, { x: lean, y: H - 0.02, z: 0 }, i * 2.39996 + r() * 0.3, young ? 1.15 : 0.75 - 0.5 * i / N, (1.65 + 0.35 * r()) * (young ? 0.8 : 1), 0.62, lod ? 3 : 6, 1.5 + 0.35 * r(), young ? 1 : 0.9); }
  return m.geometry();
}

/** Knee-high wild flowers among a few blades. The colour comes from the copy: see PETALS in materials.js */
export function wildFlowers(seed) {
  const m = new Mold(), r = rng(seed); for (let i = 0; i < 6; i++) { const a = i * 2.4 + r(), R = 0.3 * Math.sqrt(i / 6), s = 0.34 + 0.16 * r(); m.card({ x: Math.sin(a) * R, y: -0.03, z: Math.cos(a) * R }, s * 0.9, s, r() * TAU, 0.1 + 0.35 * r(), F.flower, { flex: 0.4, ao: 1, low: 0.5, up: 1.4, out: 0.2 }); }
  for (let i = 0; i < 3; i++) { const a = i * 2.1, R = 0.28; m.card({ x: Math.sin(a) * R, y: -0.03, z: Math.cos(a) * R }, 0.4, 0.34, r() * TAU, 0.2, F.tallgrass, { flex: 0.4, low: 0.45, up: 1.8, out: 0.15 }); } return m.geometry();
}
/** Little weeds that root in the crack at the foot of a wall */
export function wallWeeds(seed) { const m = new Mold(), r = rng(seed); for (let i = 0; i < 5; i++) m.card({ x: (i - 2) * 0.13 + (r() - 0.5) * 0.08, y: -0.02, z: (r() - 0.5) * 0.08 }, 0.2 + 0.08 * r(), 0.13 + 0.12 * r(), (r() - 0.5) * 1.2, 0.1 + 0.2 * r(), i % 2 ? F.weeds : F.tallgrass, { flex: 0.4, low: 0.5, up: 1.6, out: 0.2 }); return m.geometry(); }
