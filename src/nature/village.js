// The lowland: a Kerala village along the highway, coconut plots, fields, lone houses, power line.
import { rng } from '../core/noise.js';
import { route } from '../core/route.js';
import * as H from './homes.js';
import { slot } from './palette.js';
import { either } from './lean.js';
import { person, cow, goat, hen, dog } from './figures.js';

const ML = 'ml';
export const NAMES = {
  store: { bg: '#f4d35a', edge: '#8c2f1f', lines: [['ഭദ്രാ സ്റ്റോഴ്സ്', 0.5, '#8c1f1a'], ['BHADRA STORES  ·  Provisions & Fruits', 0.24, '#23405a']] },
  tailor: { bg: '#2f6d74', edge: '#f3ead2', lines: [['ലാവണ്യ ടെയ്‌ലേഴ്സ്', 0.46, '#fff3cf'], ['LAVANYA TAILORS', 0.26, '#ffd36b']] },
  bakery: { bg: '#a93a2a', edge: '#ffe9b0', lines: [['മലനാട് ബേക്കറി', 0.48, '#ffeebb'], ['MALANADU BAKERY · Cakes · Cool Bar', 0.23, '#ffffff']] },
  tea1: { bg: '#e9e2cb', edge: '#2f5a3c', lines: [['കുഞ്ഞൂട്ടന്റെ ചായക്കട', 0.46, '#26543a'], ['Chaya · Parippuvada · Pazhampori', 0.25, '#a03c20']] },
  kallar: { bg: '#1f5a4a', edge: '#f1d98a', lines: [['കല്ലാർ ചായക്കട', 0.48, '#ffe79a'], ['KALLAR TEA STALL · Hot Tea, Banana Fritters', 0.22, '#ffffff']] },
  bus: { bg: '#f2efe4', lines: [['മലയടിവാരം ബസ് സ്റ്റോപ്പ്', 0.62, '#1f4e44'], ['', 0.1, '#000']] },
  flex1: { bg: '#1e4d78', edge: '#ffffff', sun: '#f2a93c', lines: [['ഗ്രാമോത്സവം', 0.3, '#ffe27a'], ['VILLAGE FESTIVAL', 0.13, '#ffffff'], ['Drums · Dance · Boat Songs', 0.09, '#ffd9a0'], ['Library Ground, 6 pm', 0.09, '#ffffff']] },
  flex2: { bg: '#26603a', edge: '#ffffff', sun: '#d8e27a', lines: [['ചേതന സ്പോർട്സ് ക്ലബ്', 0.22, '#ffffff'], ['CHETHANA SPORTS CLUB', 0.13, '#ffe27a'], ['Hill Football Cup', 0.12, '#ffffff'], ['Final this Sunday', 0.09, '#ffffff']] },
  wall1: { bg: '#f3efe2', lines: [['മലനിരകൾ കാക്കാം', 0.42, '#1f6b3d'], ['Keep the hills clean', 0.26, '#a8391f']], soft: 1 },
  wall2: { bg: '#e9dfae', lines: [['പൊന്മുടി ചായ', 0.46, '#7a1f17'], ['PONMUDI TEA · hill fresh', 0.24, '#23552f']], soft: 1 },
  library: { bg: '#f7f2e2', edge: '#6b2f22', lines: [['ഗ്രാമീണ വായനശാല', 0.48, '#6b2018'], ['VILLAGE READING ROOM', 0.26, '#243b58']] },
};

/** A cloth hanging from the line in soft folds, with a border and two pegs */
function washing(K, x0, low, col, i) { const line = (x) => 1.7 - 0.1 * (1 - Math.abs(x) / 1.6), at = (k, y) => { const x = x0 - 0.27 + k * 0.09; return [x, y, 0.035 * Math.sin(k * 1.9 + i) * (1 - (y - low) / (1.66 - low) * 0.7)]; }; either(K, () => { for (const f of [1, -1]) { const q = [[x0 - 0.27, low], [x0 + 0.27, low], [x0 + 0.27, line(x0)], [x0 - 0.27, line(x0)]].map(([x, y]) => [x, y, 0.004 * f]); K.face(...(f > 0 ? q : [q[1], q[0], q[3], q[2]]), { tex: 'cloth', col, sway: (y) => 0.9 * (1.7 - Math.min(1.7, y)) }); } }, () => { for (const f of [1, -1]) for (let k = 0; k < 6; k++) for (const [a, b, c] of [[low, low + 0.07, i % 2 ? '#e9d9a6' : '#a8642c'], [low + 0.07, line(x0), col]]) { const q = [at(k, a), at(k + 1, a), at(k + 1, b), at(k, b)].map(([x, y, z]) => [x, y, z + 0.004 * f]); K.face(...(f > 0 ? q : [q[1], q[0], q[3], q[2]]), { tex: 'cloth', col: c, sway: (y) => 0.9 * (1.7 - Math.min(1.7, y)) }); } for (const s of [-0.2, 0.2]) K.box(0.014, 0.07, 0.022, x0 + s, line(x0 + s) - 0.035, 0, { tex: 'wood', col: '#d8b88a', skip: '' }); }); }
export function buildVillage(S, G) {
  const r = rng(6100), foot = (p) => p.floor - p.base + 0.5; const put = (p, fn) => p && S.draw(p.x, p.z, p.yaw, fn, p.floor + 0.05);
  const trees = (kind, x, z, o = {}) => { if (G.edge(x, z) > 7 && !G.blocked(x, z, 0.8)) G.planted.push({ kind, x, z, yaw: r() * 6.28, scale: 0.85 + 0.3 * r(), tall: 0.95 + 0.15 * r(), hue: (r() - 0.5) * 0.6, light: 0.92 + 0.2 * r(), ph: r(), ...o }); };
  // --- the bazaar: shops close to the road, both sides
  const bazaar = [['chaya', 742, -1], ['store', 756, 1], ['bus', 726, 1], ['bakery', 764, -1], ['tailor', 772, 1], ['library', 786, -1]];
  for (const [k, s, side] of bazaar) {
    const size = k === 'chaya' ? [6.2, 6.4] : k === 'bus' ? [4.8, 2.6] : k === 'library' ? [6, 6] : [5.2, 5.6]; const p = S.find({ s, w: size[0], d: size[1], sides: [side, -side], span: 9, near: 3.4, far: 7, gap: 3.2, relief: 1.8 }); S.note(k, p);
    put(p, (K) => K.at(0, 0, k === 'bus' ? 0 : -0.9, 0, () => { if (k === 'chaya') H.chayaKada(K, r, S, { design: NAMES.tea1, foot: foot(p) }); else if (k === 'bus') { H.busShelter(K, r, S, NAMES.bus, foot(p)); K.at(-0.9, 0.2, -0.3, 0, () => person(K, { wear: 'sari', top: '#7a2e4d', bottom: '#b04a6a', pose: 'stand', skin: 1 })); K.at(0.9, 0.2, -0.42, 0, () => person(K, { wear: 'trousers', top: '#dfe6ea', bottom: '#2f3b54', pose: 'sit', skin: 3 })); } else H.shop(K, r, S, { design: NAMES[k], foot: foot(p), col: { store: slot('shop', 0), bakery: slot('shop', 1), tailor: slot('shop', 2), library: slot('shop', 3) }[k], shutter: k === 'library', w: k === 'library' ? 5 : 4.2 }); }));
    if (p && k === 'store') S.draw(...front(p, 2.6, 0.9), p.yaw + 2.7, (K) => person(K, { wear: 'mundu', top: '#5f86a8', pose: 'talk', skin: 0 }));
    if (p && k === 'bakery') S.draw(...front(p, 2.9, -0.5), p.yaw + 2.9, (K) => person(K, { wear: 'trousers', top: '#c89a3a', bottom: '#4a4f5a', pose: 'phone', skin: 2 }));
  }
  function front(p, z, x = 0) { const c = Math.cos(p.yaw), q = Math.sin(p.yaw); return [p.x + x * c + z * q, p.z - x * q + z * c]; }
  // --- houses in their gardens
  let n = 0; for (const [a, b, step] of [[200, 560, 62], [600, 980, 26], [1010, 1080, 40], [1190, 1300, 48]]) for (let s = a; s < b; s += step * (0.85 + 0.3 * r())) for (const side of [-1, 1]) {
    if (r() < (a < 600 ? 0.45 : 0.1)) continue; const modern = r() < 0.3, w = modern ? 8.6 : 7.6 + 1.6 * r(), d = modern ? 7 : 6, D = d + (modern ? 3.4 : 3.2); const p = S.find({ s, w: w + 1.4, d: D, sides: [side], span: 10, near: 7.5, far: 24, relief: 1.7, turn: (r() - 0.5) * 0.3, gap: 6.5 }); S.note('house', p); if (!p) continue; n++;
    const f = foot(p), two = !modern && r() < 0.3; put(p, (K) => K.at(0, 0, modern ? -1.2 : -0.2, 0, () => modern ? H.modernHouse(K, r, { w, d, foot: f }) : H.tiledHouse(K, r, { w, d, foot: f, storeys: two ? 2 : 1 })));
    // yard: wall along the road with a gate, well, washing line, hens, garden trees
    const wallS = p.s; if (a >= 600 || r() < 0.4) { const half = w / 2 + 3, col = r() < 0.5 ? ['laterite', '#efe4d6'] : ['plaster', slot('yard', (r() * 3) | 0)], base = S.beside(wallS, p.side, 3.5); if (!G.blocked(base.x, base.z, 1.5)) { const run = (u0, u1) => { const pts = []; for (let u = u0; u <= u1 + 0.01; u += (u1 - u0) / Math.max(1, Math.round((u1 - u0) / 1.6))) { const q = S.beside(wallS + u, p.side, 3.5); pts.push(q); } for (let i = 0; i < pts.length - 1; i++) if (G.blocked(pts[i].x, pts[i].z, 0.25) || G.edge(pts[i].x, pts[i].z) < 3) return; S.draw(base.x, base.z, 0, (K) => H.compoundWall(K, pts.map((q) => [q.x - base.x, q.y, q.z - base.z]), { tex: col[0], col: col[1] }), 0); return true; }; const A = run(-half, -1.5), B = run(1.5, half); const g = S.beside(wallS, p.side, 3.5); if (A || B) S.draw(g.x, g.z, g.yaw, (K) => H.gatePosts(K, 1.5)); for (let u = -half; u <= half; u += 1.5) { const q = S.beside(wallS + u, p.side, 3.5); G.block(q.x, q.z, 0.45); } } }
    const spot = (u, v) => { const [x, z] = front(p, v, u); return [x, z]; };
    if (r() < 0.6) { const [x, z] = spot(w / 2 + 3.2, 1); if (!G.blocked(x, z, 1.2) && G.edge(x, z) > 5) { S.draw(x, z, p.yaw + 0.5, (K) => H.well(K)); G.block(x, z, 1.6); } }
    if (r() < 0.5) { const [x, z] = spot(-w / 2 - 2.6, -1.5); if (!G.blocked(x, z, 1) && G.edge(x, z) > 6) { G.block(x, z, 1.5); S.draw(x, z, p.yaw + Math.PI / 2, (K) => { for (const q of [-1.6, 1.6]) K.bar([[q, -0.3, 0], [q, 1.75, 0]], 0.04, { tex: 'wood', col: '#a88c6c' }); K.bar([[-1.6, 1.7, 0], [0, 1.6, 0], [1.6, 1.7, 0]], 0.009, { tex: 'rope', col: '#d8d2c0', seg: 4 }); ['#e8e4d8', '#b84a3a', '#3f6f96', '#d9b45a'].forEach((c, i) => washing(K, -1.2 + i * 0.7, 0.75 + 0.1 * (i % 2), c, i)); }); } }
    if (r() < 0.55) for (let i = 0; i < 3; i++) { const [x, z] = spot(-1.5 + r() * 4, D / 2 + 1 + r() * 2); if (G.edge(x, z) > 4 && !G.blocked(x, z, 0.1)) S.draw(x, z, r() * 6.28, (K) => hen(K, ['#8a4526', '#d8cfc0', '#4a3a30'][i])); }
    if (r() < 0.45) { const [x, z] = spot(1.6, D / 2 + 0.8); if (G.edge(x, z) > 4) S.draw(x, z, p.yaw + r() - 0.5, (K) => person(K, r() < 0.5 ? { wear: 'sari', top: '#3f6a5a', bottom: '#5f9a7c', pose: 'talk', skin: (r() * 4) | 0 } : { wear: 'fold', top: '#e6ddca', bottom: '#6a7f9a', pose: 'stand', skin: (r() * 4) | 0, grey: r() < 0.4 })); }
    for (let i = 0; i < 9; i++) { const q = r() * 6.28, R = Math.max(w, D) / 2 + 2.2 + 5 * r(); trees(['coconutA', 'coconutB', 'coconutA', 'banana', 'areca', 'coconutB', 'banana', 'broadB', 'areca'][i], p.x + Math.cos(q) * R, p.z + Math.sin(q) * R); }
  }
  // --- village shrine, festival boards, painted walls
  const sh = S.find({ s: 868, w: 5, d: 5, near: 5, far: 14, span: 16, relief: 1.4 }); S.note('village shrine', sh); put(sh, (K) => H.shrine(K, foot(sh), 0.92));
  for (const [s, side, d] of [[668, -1, NAMES.flex1], [812, 1, NAMES.flex2]]) { const p = S.find({ s, w: 3.4, d: 0.8, sides: [side, -side], near: 3.3, far: 5, span: 14 }); S.note('flex', p); put(p, (K) => { for (const x of [-1.5, 1.5]) K.bar([[x, -0.8, 0], [x, 3.5, 0]], 0.05, { tex: 'wood', col: '#c9b08a', seg: 6 }); K.box(3.3, 2.1, 0.05, 0, 1.3, 0.03, { col: '#d8d4c8', skip: '' }); S.board(K, 0, 2.35, 0.065, 3.2, 2.0, d); }); }
  for (const [s, side, d] of [[640, 1, NAMES.wall1], [905, -1, NAMES.wall2]]) { const p = S.find({ s, w: 6.4, d: 0.8, sides: [side, -side], near: 3.3, far: 5, span: 14 }); S.note('painted wall', p); put(p, (K) => { K.box(6.2, 1.9 + foot(p), 0.22, 0, -foot(p), 0, { tex: 'plaster', col: '#eee8d8' }); K.box(6.3, 0.08, 0.34, 0, 1.9, 0, { tex: 'concrete', skip: '' }); S.board(K, 0, 1.0, 0.118, 5.4, 1.35, d); }); }
  // --- walkers on the verge, animals
  const verge = (s, side, d, turn, fn) => { const p = S.beside(s, side, d); if (G.edge(p.x, p.z) > 2.3 && !G.blocked(p.x, p.z, 0.25)) S.draw(p.x, p.z, p.h + turn, fn); };
  [[612, -1, { wear: 'mundu', top: '#d7cdb8', pose: 'stand', skin: 1 }, 0], [702, 1, { wear: 'sari', top: '#8a5a2a', bottom: '#d08a3a', pose: 'stand', skin: 2 }, Math.PI], [703.2, 1, { wear: 'sari', top: '#2f4f6a', bottom: '#5a86a8', pose: 'talk', skin: 0 }, Math.PI], [836, -1, { wear: 'trousers', top: '#f0ece0', bottom: '#33405a', pose: 'phone', skin: 3, tall: 0.86 }, 0], [838, -1, { wear: 'trousers', top: '#f0ece0', bottom: '#33405a', pose: 'stand', skin: 1, tall: 0.82 }, 0], [420, 1, { wear: 'fold', top: '#c9b79a', bottom: '#7c5a3a', pose: 'stand', skin: 1, scarf: '#d8d2c2' }, Math.PI]].forEach(([s, side, o, t]) => verge(s, side, 2.75, t, (K) => person(K, o)));
  verge(330, 1, 9, 1.2, (K) => cow(K)); verge(334, 1, 12, 2.6, (K) => cow(K, '#7a4a32', '#2e2019')); verge(900, 1, 6.5, 0.6, (K) => cow(K, '#e2dacb')); for (let i = 0; i < 4; i++) verge(918 + i * 1.8, -1, 4.6 + (i % 2) * 1.4, i * 1.7, (K) => goat(K, ['#d9d2c4', '#5a4232', '#2c2826', '#b89a78'][i])); verge(748, 1, 3.0, 2.2, (K) => dog(K));
}

/** Concrete poles with three sagging wires along the road, village to checkpost, and again on the summit */
export function powerLine(S, G) {
  for (const [a, b, side] of [[24, 1098, -1], [1164, 1420, -1], [6452, 6880, 1]]) { let prev = null;
    for (let s = a; s <= b; s += 36) { let q = null; for (const d of [2.9, 3.3, 3.8, 4.6, 5.6]) for (const ds of [0, 2, -2, 4, -4, 6]) { if (q) break; const p = S.beside(s + ds, side, d); if (!G.blocked(p.x, p.z, 0.3) && G.edge(p.x, p.z) > 2.6) q = p; } if (!q) { prev = null; continue; }
      G.block(q.x, q.z, 0.8); const H0 = 8.4, top = []; S.draw(q.x, q.z, q.h, (K) => { K.bar([[0, -0.7, 0], [0, H0, 0]], [0.15, 0.09], { tex: 'concrete', seg: 8, col: '#d6d2c6' }); K.box(1.7, 0.1, 0.1, 0, H0 - 0.45, 0, { col: '#6a6d6c', skip: '' }); for (const x of [-0.75, 0, 0.75]) K.lathe([[0.05, 0], [0.06, 0.05], [0.035, 0.09], [0.05, 0.14], [0.01, 0.17]], 7, x, x ? H0 - 0.35 : H0, 0, { col: '#8a4a34', rough: 0.25 }); });
      const c = Math.cos(q.h), n = Math.sin(q.h); for (const x of [-0.75, 0, 0.75]) top.push([q.x + x * c, q.y + H0 + (x ? -0.2 : 0.16), q.z - x * n]);
      if (prev) S.draw(prev.q.x, prev.q.z, 0, (K, o) => { for (let w = 0; w < 3; w++) { const A = prev.top[w], B = top[w], pts = []; for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push([A[0] + (B[0] - A[0]) * t - o.x, A[1] + (B[1] - A[1]) * t - 2.4 * t * (1 - t) - o.y, A[2] + (B[2] - A[2]) * t - o.z]); } K.bar(pts, 0.016, { col: '#2a2c2c', seg: 3 }); } }); (S.poles ||= []).push({ s: s, x: q.x, y: q.y, z: q.z, h: q.h, side, top }); prev = { q, top }; } }
}
