// What makes one passing vehicle differ from the next. Every trip has a number, v.look (sim/traffic.js); from it come the
// paint, the wheels, the load on the roof and the dirt. Shapes are shared, so a new look costs nothing but a few numbers.
import * as THREE from 'three';
import { Mesher, rbox, rod, tube, ball, quad, detail } from './parts.js';
import { materials } from './materials.js';
import { rng } from '../core/noise.js';
import { SEE } from '../core/layers.js';

/** Colours with how often they are seen, as on a Kerala road: mostly white, silver and grey */
const CITY = { '#dcdcd7': 30, '#a3a8ab': 17, '#63686c': 12, '#8f1d1c': 10, '#1d1f22': 7, '#24476e': 7, '#6d4b33': 4, '#b9b09a': 4, '#2f6a6c': 3, '#c4581c': 3, '#3f7fa8': 3, '#5a2331': 2 };
/** paint; rims = other wheels it may have; load = how often something is tied to the roof; dirt = [cleanest, dirtiest] */
export const LOOKS = {
  car: { paint: CITY, rims: ['steel', 'cap', 'alloy', 'multi'], load: 0.22, dirt: [0.1, 0.8] },
  classic: { paint: { '#e2ddcc': 40, '#dcdcd7': 20, '#1d1f22': 14, '#8fa7a3': 10, '#6f8a9c': 8, '#7a2620': 8 }, load: 0.3, dirt: [0.25, 0.9] },
  jeep: { paint: { '#4d5a3c': 22, '#7a2620': 16, '#8d8a78': 14, '#2f4a57': 14, '#d9d6cc': 12, '#1f2a24': 10, '#a8752a': 6, '#5f7f8a': 6 }, rims: ['steel', 'alloy'], dirt: [0.4, 1] },
  van: { paint: { '#e6e2d6': 45, '#dfe3e4': 25, '#e8dcc0': 15, '#aab4b8': 10, '#c9d6c0': 5 }, rims: ['steel', 'cap'], dirt: [0.2, 0.75] },
  pickup: { paint: { '#d9d6cc': 30, '#2f6f9a': 18, '#d0a02a': 16, '#8a2a20': 14, '#3c6b4a': 10, '#b9bdbd': 12 }, dirt: [0.4, 1] },
  bike: { paint: { '#22252b': 30, '#7a1a1c': 20, '#1f3f6b': 16, '#5e6267': 12, '#3b4a3d': 7, '#b9bcbd': 9, '#c4581c': 6 }, dirt: [0.2, 0.9] },
  scooter: { paint: { '#dcdcd7': 20, '#1f7f86': 15, '#8f1d1c': 15, '#1d1f22': 14, '#63686c': 10, '#3f7fa8': 10, '#d9a93a': 8, '#c98a9a': 8 }, dirt: [0.1, 0.7] },
};
export function pick(list, x) { let n = 0; for (const k in list) n += list[k]; x *= n; for (const k in list) if ((x -= list[k]) < 0) return k; return Object.keys(list)[0]; }

// ------------------------------------------------------------------ loads tied to the roof, standing on y = 0
const LOADS = [
  (m) => { for (const [x, z, w, h, d, c] of [[0.24, 0.3, 0.5, 0.2, 0.66, '#7a2f24'], [-0.28, 0.24, 0.44, 0.24, 0.6, '#2f4a5f'], [0, -0.42, 0.8, 0.22, 0.46, '#5a4632']]) m.ink(c, 'leather').add(rbox(w, h, d, 0.04), { at: [x, 0.05 + h / 2, z] }).ink('#c9b98a', 'cloth').add(rbox(0.04, h + 0.012, d + 0.012, 0.01), { at: [x - w * 0.25, 0.05 + h / 2, z] }); },
  (m, c) => { m.ink(c ? '#2d5f92' : '#c4681e', 'cloth').add(rbox(0.98, 0.3, 1.16, 0.12), { at: [0, 0.18, -0.05], rot: [0, 0.03, 0] }).add(rbox(0.72, 0.14, 0.8, 0.07), { at: [0.04, 0.36, -0.08], rot: [0, -0.06, 0.03] }); m.ink('#d8cba0', 'cloth'); for (const z of [-0.42, 0.02, 0.36]) m.add(tube([[-0.56, 0.02, z], [-0.5, 0.33, z], [-0.3, 0.44, z], [0.3, 0.45, z], [0.5, 0.33, z], [0.56, 0.02, z]], 0.011, { n: 8, rad: 4 })); },
  (m) => { m.ink('#a8874e', 'wood'); for (const x of [0.3, -0.02]) m.add(rod([x, 0.08, 1.15], [x, 0.1, -1.2], 0.022, 5)); for (let i = 0; i < 7; i++) m.add(rod([0.3, 0.085, 0.95 - i * 0.32], [-0.02, 0.085, 0.95 - i * 0.32], 0.014, 4)); m.ink('#d9dcdc', 'plastic'); for (const x of [-0.2, -0.29, -0.38]) m.add(rod([x, 0.09, 1.25], [x, 0.11, -1.3], 0.036, 7)); m.ink('#b8431c', 'cloth').add(rbox(0.16, 0.012, 0.14, 0.004), { at: [-0.29, 0.1, -1.36], rot: [0.9, 0, 0] }); },
  (m) => { m.ink('#8a6a3c', 'wood').add(rbox(0.9, 0.12, 1.0, 0.04), { at: [0, 0.09, 0] }); [[0.22, 0.25], [-0.2, 0.3], [0.02, -0.05], [-0.26, -0.28], [0.26, -0.3]].forEach(([x, z], i) => m.ink(i % 2 ? '#7f8a35' : '#94902f', 'skin').add(ball(0.17, 0.15, 0.24, 9, 7), { at: [x, 0.26, z], rot: [0, i * 1.3, 0] })); }, // jackfruit
  (m) => { [[0.26, 0.3], [-0.26, 0.28], [0.25, -0.32], [-0.25, -0.34], [0, 0]].forEach(([x, z], i) => m.ink(['#c9b489', '#d8cdb0', '#b9a06a'][i % 3], 'cloth').add(rbox(0.48, 0.2, 0.62, 0.08), { at: [x, i > 3 ? 0.33 : 0.14, z], rot: [0, (i - 2) * 0.05, 0] })); },
];
const packed = new Map();
function load(k, c) { const key = k * 2 + c; let g = packed.get(key); if (!g) packed.set(key, g = detail(0.5, () => { const m = new Mesher(); m.ink('#8b8d89', 'steel'); for (const z of [0.45, -0.5]) m.add(rod([-0.55, 0.03, z], [0.55, 0.03, z], 0.014, 5)); LOADS[k](m, c); return m.build(); })); return g; }

/** The function that dresses one vehicle for a trip. coat: ownCoat() of materials.js */
export function varied(looks, coat, { S = {}, body = null, rims = null } = {}) {
  let now = -1, box = null; const wear = (look) => {
    if (look === now) return; now = look; const r = rng(look * 31 + 7); coat.paint(pick(looks.paint, r())); const d = r(), [a, b] = looks.dirt; coat.dirt(a + (b - a) * d, d > 0.72 ? (d - 0.72) * 1.3 : 0);
    const w = r(), q = r(), c = r() < 0.5 ? 0 : 1; if (looks.rims && rims) rims(w < 0.4 ? null : looks.rims[Math.floor((w - 0.4) / 0.6001 * looks.rims.length)]);
    const on = looks.load && body && r() < looks.load; if (on) { const g = load(Math.floor(q * LOADS.length), c); if (!box) { box = new THREE.Mesh(g, materials().uber); box.castShadow = true; box.userData.load = true; box.position.set(0, S.roof + 0.005, (S.cab.f1 + S.cab.b1) / 2 - 0.05); body.add(box); } box.geometry = g; } if (box) box.userData.on = box.visible = !!on;
  };
  wear(0); return wear;
}

// ------------------------------------------------------------------ turn signals: a blinking glow at the corners
const flashes = new Map();
/** at: { head, tail } of a model. Returns set(which, time): 1 left, -1 right, 2 both, 0 off */
export function signals({ head, tail }, S, parent) {
  const w = (S.wid || Math.abs(head[0]) * 2.4) / 2, key = [w, ...head, ...tail].map((x) => x.toFixed(2)).join(); let g = flashes.get(key);
  if (!g) { const side = (s) => { const m = new Mesher(), x = s * (w - 0.1), z = Math.sign(tail[2]); m.raw = true; m.add(quad([x, head[1] - 0.06, head[2] + 0.1], [0.24, 0, 0], [0, 0.24, 0])).add(quad([x, tail[1], tail[2] + z * 0.12], [-0.24, 0, 0], [0, 0.24, 0])); return m.build(); }; flashes.set(key, g = { 1: side(1), '-1': side(-1) }); }
  const lit = materials().glow.amber, M = [1, -1].map((s) => { const o = new THREE.Mesh(g[s], lit[lit.length - 1]); o.visible = false; o.renderOrder = SEE.halo; o.userData.flash = true; parent.add(o); return o; });
  return (which, t) => { const on = which && t % 0.76 < 0.4; M[0].visible = !!on && (which === 1 || which === 2); M[1].visible = !!on && (which === -1 || which === 2); };
}
