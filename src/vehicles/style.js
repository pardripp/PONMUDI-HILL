// Dresses a player vehicle the way the garage says: paint, a painted side panel, the driver's shirt and the helmet.
// Paint works on the finished model: every vertex knows its colour, so painted ones are found by the colour they were
// built with and moved to the new one, keeping the road dirt that was mixed in.
import * as THREE from 'three';
import { FINISH, FINISH_COUNT, decalMaterial, canvasTexture, mine, headlamps } from './materials.js';
import { lookOf, isColour } from './look.js';
import { VEHICLES } from '../core/config.js';
import { SEE, LIFT } from '../core/layers.js';
import { PAINTS, STICKERS, OUTFITS, HELMETS } from '../rewards/catalog.js';

const DIRT = ['#6d4a33', '#7a5238', '#7a4a30'].map((c) => new THREE.Color(c)), PAINTED = ['paint', 'metallic', 'enamel'];
// colour in the model -> which of the paint's three colours replaces it
const SOURCE = {
  ksrtc: { '#9c1f18': 0, '#8f1e16': 0, '#6d1712': 0, '#e6c878': 1, '#ecdfb4': 2 }, lorry: { '#e0ad2c': 0, '#8c2318': 1, '#1f5f8c': 2 }, kaadan: { '#b8431c': 0 }, jeep: { '#4d5a3c': 0 }, pickup: { '#d9d6cc': 0 },
  auto: { '#26292a': 0, '#d9a41c': 1 }, tractor: { '#b3261c': 0, '#3f6a52': 1 }, van: { '#e6e2d6': 0, '#1f7a6c': 1, '#e0a72c': 2 }, bullet: { '#6d1719': 0 }, splendor: { '#22252b': 0, '#b3271f': 2 }, scooty: { '#1f7f86': 0 },
};

/** Recolours a mesh. map: [[from, to]]. The first call gives the mesh its own copy of the colours. */
function recolour(mesh, map, finishes) {
  const g0 = mesh.geometry; if (!g0.attributes.color || !g0.attributes.uv) return;
  if (!mesh.userData.plain) { const g = new THREE.BufferGeometry(); for (const k in g0.attributes) g.setAttribute(k, g0.attributes[k]); g.setIndex(g0.index); g.boundingSphere = g0.boundingSphere; g.drawRange = { ...g0.drawRange }; mesh.userData.plain = g0.attributes.color.array; g.setAttribute('color', new THREE.BufferAttribute(mesh.userData.plain.slice(), 3)); mesh.geometry = g; }
  const from = mesh.userData.plain, a = mesh.geometry.attributes.color, uv = mesh.geometry.attributes.uv, out = a.array; out.set(from); a.needsUpdate = true; if (!map) return;
  const ok = new Set(finishes.map((f) => FINISH[f])), seen = new Map(), M = map.map(([f, t]) => [new THREE.Color(f), new THREE.Color(t)]);
  for (let i = 0; i < from.length; i += 3) {
    if (!ok.has(Math.floor(uv.getX(i / 3) * FINISH_COUNT))) continue; const r = from[i], gr = from[i + 1], b = from[i + 2], key = `${r.toFixed(3)},${gr.toFixed(3)},${b.toFixed(3)}`; let hit = seen.get(key);
    if (hit === undefined) { // nearest point on a line from a paint colour to a dirt colour
      let best = 1.2e-4; hit = null; for (const [f, t] of M) for (const d of DIRT) { const x = d.r - f.r, y = d.g - f.g, z = d.b - f.b, k = Math.min(0.97, Math.max(0, ((r - f.r) * x + (gr - f.g) * y + (b - f.b) * z) / (x * x + y * y + z * z))), e = (r - f.r - x * k) ** 2 + (gr - f.g - y * k) ** 2 + (b - f.b - z * k) ** 2; if (e < best) { best = e; hit = [t.r + (d.r - t.r) * k, t.g + (d.g - t.g) * k, t.b + (d.b - t.b) * k]; } } seen.set(key, hit);
    }
    if (hit) { out[i] = hit[0]; out[i + 1] = hit[1]; out[i + 2] = hit[2]; }
  }
}

// ------------------------------------------------------------------ painted side panels
const W = 512, H = 192, TAU = Math.PI * 2;
const petal = (g, x, y, a, l, w, c) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = c; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(w, -l * 0.3, w, -l * 0.75, 0, -l); g.bezierCurveTo(-w, -l * 0.75, -w, -l * 0.3, 0, 0); g.fill(); g.restore(); };
const flower = (g, x, y, r, c, d, n = 8) => { for (let i = 0; i < n; i++) petal(g, x, y, i / n * TAU, r, r * 0.32, c); g.fillStyle = d; g.beginPath(); g.arc(x, y, r * 0.28, 0, TAU); g.fill(); };
const star = (g, x, y, r, c) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < 10; i++) { const q = i % 2 ? r * 0.42 : r, a = i / 10 * TAU - Math.PI / 2; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.fill(); };
const word = (g, t, size) => { g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `800 ${size}px "Anek Malayalam", "Noto Sans Malayalam", sans-serif`; g.lineJoin = 'round'; g.lineWidth = 12; g.strokeStyle = '#7d1a14'; g.strokeText(t, W / 2, H / 2 + 8); g.fillStyle = '#f6c42e'; g.fillText(t, W / 2, H / 2 + 8); };
const ART = {
  lotus: ['#15506b', (g) => { for (const s of [-1, 1]) flower(g, W / 2 + s * 168, 100, 42, '#f0b429', '#a8201a'); for (const [l, c] of [[1, '#c2376b'], [0.72, '#ef86a8'], [0.45, '#fbd3dc']]) for (const a of [-1.25, -0.8, -0.4, 0, 0.4, 0.8, 1.25]) petal(g, W / 2, 148, a, 112 * l, 26 * l + 4, c); petal(g, W / 2 - 20, 150, -1.75, 90, 12, '#3f8f4f'); petal(g, W / 2 + 20, 150, 1.75, 90, 12, '#3f8f4f'); }],
  feather: ['#f0dfae', (g) => { const at = (i) => [W / 2 + i * 62, 64 + i * i * 5, i * 0.34]; for (const i of [-3, 3, -2, 2, -1, 1, 0]) { const [x, y] = at(i), dx = x - W / 2, dy = y - 200; petal(g, W / 2, 200, Math.atan2(dx, -dy), Math.hypot(dx, dy) + 34, 40, i % 2 ? '#1f7a4c' : '#2b9460'); } for (let i = -3; i <= 3; i++) { const [x, y, a] = at(i); g.save(); g.translate(x, y); g.rotate(a); for (const [r, c] of [[30, '#c98a1d'], [22, '#1aa3a0'], [13, '#173f8a']]) { g.fillStyle = c; g.beginPath(); g.ellipse(0, 0, r * 0.8, r, 0, 0, TAU); g.fill(); } g.restore(); } }],
  sunrise: ['#f29a2e', (g) => { g.fillStyle = '#f9c94a'; for (let i = 0; i < 15; i++) { const a = Math.PI + (i + 0.5) / 15 * Math.PI; if (i % 2) continue; g.beginPath(); g.moveTo(W / 2, 140); g.arc(W / 2, 140, 320, a - 0.1, a + 0.1); g.fill(); } g.fillStyle = '#d8331f'; g.beginPath(); g.arc(W / 2, 132, 52, 0, TAU); g.fill(); g.fillStyle = '#1f6b3a'; g.beginPath(); g.moveTo(0, H); g.lineTo(0, 140); g.quadraticCurveTo(100, 76, 190, 142); g.quadraticCurveTo(260, 160, 330, 128); g.quadraticCurveTo(420, 82, W, 146); g.lineTo(W, H); g.fill(); g.fillStyle = '#134a2b'; g.beginPath(); g.moveTo(0, H); g.lineTo(0, 168); g.quadraticCurveTo(250, 128, W, 172); g.lineTo(W, H); g.fill(); }],
  flames: ['#17181b', (g) => { for (const [k, c] of [[1, '#c6271b'], [0.74, '#ee7a1c'], [0.46, '#f9cf3e']]) { g.fillStyle = c; g.beginPath(); g.moveTo(14, H / 2 - 72 * k); for (let i = 0; i < 4; i++) { const y = H / 2 + (-72 + 48 * i) * k, x = 180 + (i % 2 ? 300 : 210) * k; g.bezierCurveTo(140 * k + 60, y - 10, x - 90, y + 34 * k, x, y + 14 * k); g.bezierCurveTo(x - 110, y + 46 * k, 120, y + 40 * k, 110, y + 46 * k); } g.lineTo(14, H / 2 + 72 * k); g.fill(); } }],
  name: ['#0f4633', (g) => word(g, 'പൊന്മുടി', 104)], tusker: ['#173f6b', (g) => word(g, 'കൊമ്പൻ', 104)],
  hairpins: ['#1f5a39', (g) => { g.fillStyle = '#2f7a4b'; for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse(i * 64, 190 - (i % 3) * 22, 70, 44, 0, 0, TAU); g.fill(); } const road = () => { g.beginPath(); g.moveTo(30, 166); g.lineTo(300, 166); g.arc(300, 142, 24, Math.PI / 2, -Math.PI / 2, true); g.lineTo(150, 118); g.arc(150, 94, 24, Math.PI / 2, Math.PI * 1.5); g.lineTo(300, 70); g.arc(300, 46, 24, Math.PI / 2, -Math.PI / 2, true); g.lineTo(210, 22); g.stroke(); }; g.lineJoin = g.lineCap = 'round'; g.lineWidth = 19; g.strokeStyle = '#1b1d20'; road(); g.lineWidth = 2.5; g.strokeStyle = '#f6c42e'; g.setLineDash([12, 10]); road(); g.setLineDash([]); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '400 128px Shrikhand, serif'; g.lineWidth = 12; g.strokeStyle = '#7d1a14'; g.strokeText('22', 420, 104); g.fillStyle = '#f6c42e'; g.fillText('22', 420, 104); }],
  boats: ['#23587a', (g) => { g.lineWidth = 5; for (let j = 0; j < 6; j++) { g.strokeStyle = j % 2 ? '#3f83a6' : '#5f9fbd'; g.beginPath(); for (let x = 0; x <= W; x += 8) g.lineTo(x, 118 + j * 14 + Math.sin(x / 26 + j * 1.7) * 5); g.stroke(); } for (const [x, y, k, c] of [[112, 128, 0.8, '#f2d05a'], [262, 140, 1.25, '#f7f4e8'], [410, 126, 0.85, '#ef8a8a']]) { const poly = (P, f) => { g.fillStyle = f; g.beginPath(); for (const [a, b] of P) g.lineTo(x + a * k, y + b * k); g.fill(); }; poly([[-34, -6], [0, -78], [34, -6]], c); poly([[0, -78], [34, -6], [0, -6]], 'rgba(0,0,0,.14)'); poly([[-74, -22], [74, -22], [42, 22], [-42, 22]], c); poly([[-74, -22], [0, 4], [74, -22], [42, 22], [-42, 22]], 'rgba(0,0,0,.1)'); } g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 2; for (let i = 0; i < 26; i++) { const x = (i * 83) % W, y = (i * 47) % 100; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 5, y + 16); g.stroke(); } }],
  lamp: ['#123d2c', (g) => { const glow = g.createRadialGradient(W / 2, 62, 8, W / 2, 62, 170); glow.addColorStop(0, 'rgba(255,205,90,.75)'); glow.addColorStop(1, 'rgba(255,205,90,0)'); g.fillStyle = glow; g.fillRect(0, 0, W, H); for (const s of [-1, 1]) for (let i = 0; i < 2; i++) flower(g, W / 2 + s * (120 + i * 78), 112, 36 - i * 6, i ? '#f5ecd2' : '#e2551a', '#f2b01e', 10); g.fillStyle = '#d9a032'; for (const [y, w, h] of [[168, 52, 12], [156, 26, 12], [92, 6, 66], [120, 15, 9], [74, 62, 9], [83, 34, 9], [34, 5, 42], [30, 11, 8]]) { g.beginPath(); g.roundRect(W / 2 - w, y, w * 2, h, 4); g.fill(); } for (const x of [-56, -28, 28, 56]) { g.fillStyle = '#f9a63a'; g.beginPath(); g.ellipse(W / 2 + x, 58, 8, 17, 0, 0, TAU); g.fill(); g.fillStyle = '#fff0b0'; g.beginPath(); g.ellipse(W / 2 + x, 62, 4, 10, 0, 0, TAU); g.fill(); } }],
  marigold: ['#f5eeda', (g) => { for (let j = 0; j < 3; j++) for (let i = 0; i < 13; i++) { const x = 22 + i * 39, y = 44 + j * 50 + Math.sin(i / 12 * Math.PI) * 14, c = ['#e8761c', '#fffdf4', '#1f8a4c'][j]; flower(g, x, y, 22, c, j === 1 ? '#e8d9a4' : '#f2c230', 12); g.fillStyle = j === 1 ? '#f4ecd0' : c; g.beginPath(); g.arc(x, y, 9, 0, TAU); g.fill(); } }],
  flowers: ['#6d1235', (g) => { for (const [r, c, n] of [[86, '#f2b01e', 24], [68, '#e2551a', 20], [50, '#f5ecd2', 16], [34, '#b3205a', 12]]) for (let i = 0; i < n; i++) petal(g, W / 2, H / 2, i / n * TAU, r, r * 0.17, c); g.fillStyle = '#f2b01e'; g.beginPath(); g.arc(W / 2, H / 2, 12, 0, TAU); g.fill(); for (const s of [-1, 1]) { flower(g, W / 2 + s * 150, H / 2, 44, '#f2b01e', '#e2551a', 10); flower(g, W / 2 + s * 216, H / 2, 24, '#f5ecd2', '#b3205a'); } }],
  stars: ['#14294f', (g) => { for (const [x, y, r, c] of [[256, 96, 66, '#f6c42e'], [150, 84, 42, '#e0392b'], [362, 84, 42, '#e0392b'], [78, 118, 30, '#f3efe2'], [434, 118, 30, '#f3efe2']]) { g.fillStyle = '#cdb36a'; g.fillRect(x - 1, 14, 2, y - 14); star(g, x, y, r, c); star(g, x, y, r * 0.45, '#fff3c0'); } }],
};
/** The panel's picture, also used by the garage buttons */
export function stickerCanvas(id) {
  const [ground, draw] = ART[id], c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.fillStyle = ground; g.fillRect(0, 0, W, H); g.save(); g.beginPath(); g.rect(12, 12, W - 24, H - 24); g.clip(); draw(g); g.restore();
  g.fillStyle = '#f3e3b0'; g.fillRect(0, 0, W, 14); g.fillRect(0, H - 14, W, 14); g.fillRect(0, 0, 14, H); g.fillRect(W - 14, 0, 14, H); const dot = (x, y, i) => { g.fillStyle = ['#b3231a', '#1b4f96', '#1f6b3a'][i % 3]; g.beginPath(); g.moveTo(x, y - 6); g.lineTo(x + 8, y); g.lineTo(x, y + 6); g.lineTo(x - 8, y); g.fill(); }; for (let i = 0; i <= 20; i++) { dot(16 + i * 24, 7, i); dot(16 + i * 24, H - 7, i); } for (let i = 1; i < 7; i++) { dot(7, 7 + i * 25.4, i); dot(W - 7, 7 + i * 25.4, i); } return c;
}
const sheets = new Map(), sheetOf = (id) => { if (!sheets.has(id)) sheets.set(id, mine(decalMaterial(canvasTexture(stickerCanvas(id)), 0.5))); return sheets.get(id); };
// Where the panel goes: [middle z, middle y, width]. The height follows from the picture.
const SIDE = { ksrtc: [-0.45, 0.84, 1.3], lorry: [-1.5, 1.86, 1.5], kaadan: [0.1, 0.8, 0.8], jeep: [-0.25, 0.68, 0.62], pickup: [-0.25, 0.7, 0.85], auto: [-0.75, 0.62, 0.6], tractor: [-1.95, 0.98, 1], van: [0.02, 0.63, 1.62] };
/** A sheet laid over the side: each corner of a fine grid is pressed onto the body from outside. */
function panel(v, kind) {
  const [cz, cy, w] = SIDE[kind], h = w * H / W, nx = 14, ny = 5, body = [], ray = new THREE.Raycaster(), P = [], U = [], I = [], o = new THREE.Vector3(), d = new THREE.Vector3(); v.object.updateMatrixWorld(true); const inv = v.object.matrixWorld.clone().invert(); v.object.traverse((m) => { if (m.isMesh && !m.isSkinnedMesh && !/glass|lamp|glow/.test(m.material.name)) body.push(m); });
  for (const s of [1, -1]) {
    const base = P.length / 3, xs = []; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const z = cz + (i / nx - 0.5) * w, y = cy + (0.5 - j / ny) * h; o.set(s * 4, y, z).applyMatrix4(v.object.matrixWorld); d.set(-s, 0, 0).transformDirection(v.object.matrixWorld); ray.set(o, d); const q = ray.intersectObjects(body, false)[0]; xs.push(q ? Math.abs(q.point.applyMatrix4(inv).x) : 0); }
    const sorted = [...xs].sort((a, b) => a - b), hi = sorted[Math.floor(xs.length * 0.9)], flat = hi - sorted[Math.floor(xs.length * 0.3)] > 0.03 ? 0 : 0.06; let n = 0; // over posts it lies flat on the posts; gaps and door handles must not bend it
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const x = Math.min(hi, Math.max(hi - flat, xs[n++])); P.push(s * (x + 0.008), cy + (0.5 - j / ny) * h, cz + (i / nx - 0.5) * w); U.push(s > 0 ? 1 - i / nx : i / nx, 1 - j / ny); }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = base + j * (nx + 1) + i, b = a + 1, c = a + nx + 1, e = c + 1; if (s > 0) I.push(a, b, c, b, e, c); else I.push(a, c, b, b, c, e); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
}

// ------------------------------------------------------------------ clothes
// Where each person's shirt lies in their picture (480ths), and how bright its cloth is there
const SHIRT = {
  rider1: { ref: 232, at: [[378, 0, 480, 146], [272, 156, 391, 286], [418, 140, 480, 280], [326, 278, 480, 398], [149, 318, 169, 404], [262, 374, 294, 455]] }, rider2: { ref: 96, at: [[168, 156, 270, 274], [374, 248, 480, 374], [330, 276, 376, 358], [86, 318, 128, 398]] },
  driver: { ref: 126, at: [[166, 156, 282, 283], [374, 246, 476, 369], [82, 318, 166, 398]] }, kaadan: { ref: 44, at: [[272, 250, 480, 373], [258, 370, 342, 447]] },
};
const clothes = new Map();
function shirt(mat, person, id) {
  const key = `${person}/${id}`; if (clothes.has(key)) return clothes.get(key);
  const S = SHIRT[person], o = OUTFITS[id], src = mat.map.image, w = src.width, c = document.createElement('canvas'); c.width = c.height = w; const g = c.getContext('2d', { willReadFrequently: true }), k = w / 480; g.drawImage(src, 0, 0);
  const rgb = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16)), A = rgb(o.c), B = rgb(o.d || o.c);
  for (const [x0, y0, x1, y1] of S.at) {
    const X = Math.round(x0 * k), Y = Math.round(y0 * k), n = Math.min(w, Math.round(x1 * k)) - X, m = Math.round(y1 * k) - Y, D = g.getImageData(X, Y, n, m), q = D.data;
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
      const a = (j * n + i) * 4, r = q[a], gr = q[a + 1], b = q[a + 2], lum = 0.3 * r + 0.59 * gr + 0.11 * b; if (person !== 'kaadan' ? lum < 50 : b < r + 4) continue; // outside the cloth
      const f = person === 'rider1' ? Math.min(1, 0.55 + 0.45 * lum / S.ref) : Math.min(1.25, lum / S.ref), u = i / k, v = j / k, h = (y1 - y0) - v; let t = A;
      if (o.pattern === 'stripes' ? u % 20 < 10 : o.pattern === 'checks' ? u % 16 < 2.5 || v % 16 < 2.5 : o.pattern === 'bands' ? y1 - y0 > 60 && ((h > 34 && h < 43) || (h > 58 && h < 67)) : o.pattern === 'hem' ? h < 14 : false) t = B;
      q[a] = t[0] * f; q[a + 1] = t[1] * f; q[a + 2] = t[2] * f;
    }
    g.putImageData(D, X, Y);
  }
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 6; const out = mat.clone(); out.map = t; out.onBeforeCompile = mat.onBeforeCompile; out.customProgramCacheKey = mat.customProgramCacheKey; clothes.set(key, out); return out;
}

// What is only being tried on in the garage: slot -> id. Nothing is saved and nothing is paid
let trying = {};
export function tryOn(slot = null, id = null) { if (!slot && !Object.keys(trying).length) return; trying = slot ? { [slot]: id } : {}; restyleAll(); }

// ------------------------------------------------------------------ underglow: a soft pool of colour on the road below
let pool = null;
function poolTexture() {
  if (pool) return pool; const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), d = g.createImageData(64, 64);
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const u = Math.max(0, Math.abs(x - 31.5) / 32 - 0.42), v = Math.max(0, Math.abs(y - 31.5) / 32 - 0.62), q = Math.max(0, 1 - Math.hypot(u / 0.58, v / 0.38)), k = (y * 64 + x) * 4; d.data[k] = d.data[k + 1] = d.data[k + 2] = 255 * q * q * (3 - 2 * q); d.data[k + 3] = 255; }
  g.putImageData(d, 0, 0); return pool = new THREE.CanvasTexture(c);
}
function underglow(kind) {
  const c = VEHICLES[kind], m = new THREE.Mesh(new THREE.PlaneGeometry(c.wid * 2.1 + 0.5, c.len * 1.35 + 0.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ name: 'veh-underglow', map: poolTexture(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: LIFT.lightPool, polygonOffsetUnits: LIFT.lightPool, fog: false }));
  m.position.y = 0.035; m.renderOrder = SEE.lightPool; return m;
}
/** Where stripes run: [twin offset, half width, height of the side line, its half height] */
const LINE = { ksrtc: [0.42, 0.14, 0.62, 0.07], lorry: [0.4, 0.13, 1.24, 0.07], kaadan: [0.2, 0.08, 0.86, 0.035], jeep: [0.2, 0.08, 0.84, 0.035], pickup: [0.22, 0.08, 0.72, 0.035], auto: [0.16, 0.07, 0.66, 0.035], tractor: [0.13, 0.05, 1.1, 0.03], van: [0.3, 0.11, 0.74, 0.05], bullet: [0.05, 0.016, 0.8, 0.014], splendor: [0.05, 0.016, 0.82, 0.014], scooty: [0.05, 0.016, 0.62, 0.018] };

/** Put the garage's choices on a player vehicle, and keep them up to date. */
export function dress(kind, v, progress) {
  if (!progress) return; const body = [], helmet = v.rider?.meshes?.head, person = v.rider?.meshes?.person; let deco = null, now = {}, glow = null; const lamps = [], panes = [];
  v.object.traverse((m) => { if (m.isMesh && !m.isSkinnedMesh && /^veh-uber/.test(m.material.name)) body.push(m); if (m.userData.lamp?.k === 'head') lamps.push(m.userData.lamp); if (m.isMesh && /^veh-glass/.test(m.material.name)) { const own = m.material; m.material = own.clone(); panes.push([m.material, own]); } });
  const plain = person?.material, who = plain?.name.replace('person-', ''), shell = helmet && SHELLS[kind];
  const pick = (on, slot, list, free) => { const id = trying[slot] ?? progress.fitted(slot, free); return on && (list[id] || (list === PAINTS && isColour(id))) && id !== free ? id : null; };
  function apply() {
    const paint = pick(true, `paint:${kind}`, PAINTS, 'own'), sticker = pick(SIDE[kind], `sticker:${kind}`, STICKERS, 'none'), outfit = pick(SHIRT[who], 'outfit', OUTFITS, 'own'), hat = pick(shell, 'helmet', HELMETS, 'own');
    const L = v.look = lookOf((slot) => trying[slot] ?? progress.fitted(slot), kind), spokes = L.rims.style ?? null, turned = spokes !== (now.spokes ?? null); v.line = LINE[kind];
    if (turned) { v.rims?.(spokes); for (const m of body) if (m.userData.wheel) delete m.userData.plain; } // other wheels: their colours start afresh
    if (turned || paint !== (now.paint ?? null)) { const c = paint && (PAINTS[paint]?.c || [paint]), map = c && Object.entries(SOURCE[kind]).filter(([, i]) => c[i]).map(([f, i]) => [f, c[i]]); for (const m of body) if (!(m.userData.wheel && spokes && v.rims)) recolour(m, map, kind === 'auto' ? [...PAINTED, 'cloth'] : PAINTED); }
    if (sticker !== (now.sticker ?? null)) { if (!sticker) { if (deco) deco.visible = false; } else { if (!deco) { deco = new THREE.Mesh(panel(v, kind), sheetOf(sticker)); deco.receiveShadow = true; (v.skin || v.object.children[0]).add(deco); } deco.material = sheetOf(sticker); deco.visible = true; } }
    if (outfit !== (now.outfit ?? null)) person.material = outfit ? shirt(plain, who, outfit) : plain;
    if (hat !== (now.hat ?? null)) recolour(helmet, hat ? shell.map((f, i) => [f, HELMETS[hat].c[i]]) : null, PAINTED);
    if (L.lamps !== (now.lamps ?? null)) for (const q of lamps) q.dye(headlamps(L.lamps)); v.lampColour = L.lamps;
    for (const [m, own] of panes) { if (L.tint) { m.color.set(L.tint[0]); m.opacity = L.tint[1]; } else { m.color.copy(own.color); m.opacity = own.opacity; } }
    if (L.glow && !glow) { glow = underglow(kind); v.object.add(glow); } if (glow) { glow.visible = !!L.glow; if (L.glow) glow.material.color.set(L.glow); } v.glow = glow;
    now = { paint, sticker, outfit, hat, lamps: L.lamps, spokes };
  }
  apply(); v.restyle = apply; (dress.live ||= new Set()).add(v); const off = v.dispose; v.dispose = () => { dress.live.delete(v); for (const [m] of panes) m.dispose(); if (glow) { glow.geometry.dispose(); glow.material.dispose(); } off?.(); };
}
const SHELLS = { bullet: ['#8f2a1f', '#d9cdb2'], splendor: ['#2f4a5f', '#d98f2f'], scooty: ['#d0d2cf', '#b8402c'] };
/** Called when something is fitted in the garage */
export const restyleAll = () => { for (const v of dress.live || []) v.restyle(); };
