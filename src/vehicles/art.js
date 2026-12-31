// Hand-drawn canvas artwork: boards, plates, dials, painted panels and cloth. All designs are original and generic.
import { MAL } from './malayalam.js';
import { artMaterial, decalMaterial, canvasTexture } from './materials.js';
import { rng } from '../core/noise.js';

const SANS = 'VehSans, "Arial Narrow", Arial, sans-serif', SHOW = 'VehShow, Georgia, serif';
/** Load the two lettering fonts (already shipped with the game). Falls back quietly. */
export async function loadFonts() {
  const add = async (n, f, d) => { try { const x = new FontFace(n, `url(${new URL('../../assets/fonts/' + f, import.meta.url)})`, d); document.fonts.add(await x.load()); } catch { /* system font instead */ } };
  await Promise.all([add('VehSans', 'anek-malayalam-latin.woff2', { weight: '100 800' }), add('VehShow', 'shrikhand-latin.woff2', {})]);
}

function sheet(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle'; return [c, g]; }
/** Malayalam word centred at (x, y), glyph height roughly h pixels. */
function mal(g, key, x, y, h, color, { stroke = null, sw = 4, maxW = 1e9 } = {}) {
  const m = MAL[key]; let k = h / 640; if (m.w * k > maxW) k = maxW / m.w; g.save(); g.translate(x - m.w * k / 2, y + h * 0.42); g.scale(k, k); const p = new Path2D(m.d); if (stroke) { g.strokeStyle = stroke; g.lineWidth = sw / k; g.lineJoin = 'round'; g.stroke(p); } g.fillStyle = color; g.fill(p); g.restore();
}
function text(g, s, x, y, size, color, { font = SANS, weight = 800, maxW, stroke, sw = 4, space = 0, align = 'center' } = {}) { g.font = `${weight} ${size}px ${font}`; g.textAlign = align; if ('letterSpacing' in g) g.letterSpacing = `${space}px`; if (stroke) { g.strokeStyle = stroke; g.lineWidth = sw; g.lineJoin = 'round'; g.strokeText(s, x, y, maxW); } g.fillStyle = color; g.fillText(s, x, y, maxW); g.textAlign = 'center'; }
const box = (g, x, y, w, h, r, c) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
/** Sun, dust and scuffs so nothing looks printed yesterday. */
function age(g, x, y, w, h, R, amount = 0.5) { for (let k = 0; k < w * h / 900 * amount; k++) { const a = R() * 0.12 * amount; g.fillStyle = R() < 0.6 ? `rgba(70,45,30,${a})` : `rgba(240,235,220,${a})`; const s = 1 + R() * R() * 14; g.fillRect(x + R() * w, y + R() * h, s, 0.6 + R() * 3); } }

/** Named rectangles of a canvas as uv rects [u0, v0, u1, v1]. */
class Atlas {
  constructor(w, h) { [this.c, this.g] = sheet(w, h); this.w = w; this.h = h; this.r = {}; }
  cell(name, x, y, w, h, draw) { const g = this.g; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); draw(g, w, h); g.restore(); this.r[name] = [(x + 1) / this.w, 1 - (y + h - 1) / this.h, (x + w - 1) / this.w, 1 - (y + 1) / this.h]; return this; }
}

function plate(g, w, h, lines, bg = '#d9b22f', ink = '#1d1a16') { box(g, 0, 0, w, h, 8, '#2a2826'); box(g, 4, 4, w - 8, h - 8, 6, bg); lines.forEach((s, k) => text(g, s, w / 2, h * (k + 0.5) / lines.length + (lines.length > 1 ? (k ? -3 : 5) : 3), h / lines.length * 0.82, ink, { weight: 700, maxW: w - 20 })); }
function dial(g, cx, cy, r, { from = -225, to = 45, n = 12, step = 10, red = 0.8, label = 'km/h', nums = true }) {
  const q = g.createRadialGradient(cx, cy, r * 0.2, cx, cy, r); q.addColorStop(0, '#22272a'); q.addColorStop(1, '#101314'); g.fillStyle = q; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill(); g.strokeStyle = '#b9bcbb'; g.lineWidth = r * 0.05; g.stroke();
  for (let k = 0; k <= n * 2; k++) { const a = (from + (to - from) * k / n / 2) * Math.PI / 180, big = k % 2 === 0, hot = k / n / 2 > red; g.strokeStyle = hot ? '#e0563c' : '#efeee6'; g.lineWidth = r * (big ? 0.035 : 0.018); g.beginPath(); g.moveTo(cx + Math.cos(a) * r * 0.9, cy + Math.sin(a) * r * 0.9); g.lineTo(cx + Math.cos(a) * r * (big ? 0.76 : 0.82), cy + Math.sin(a) * r * (big ? 0.76 : 0.82)); g.stroke(); if (big && nums && (k / 2) % 2 === 0) text(g, String(k / 2 * step), cx + Math.cos(a) * r * 0.58, cy + Math.sin(a) * r * 0.58 + r * 0.03, r * 0.23, '#efeee6', { weight: 600 }); }
  if (label) text(g, label, cx, cy + r * 0.62, r * 0.17, '#c9c8bf', { weight: 500 });
}
/** Dial sweep used by the needles: angle at 0 and at full scale, degrees clockwise from "3 o'clock". */
export const SWEEP = { from: -225, to: 45 };

let busArt = null;
/** Lettering sheet of the state-style bus. */
export function busSheet() {
  if (busArt) return busArt; const a = new Atlas(1024, 1024), R = rng(5), CR = '#f2e2b4', RED = '#8f1e16';
  a.cell('board', 0, 0, 1024, 208, (g, w, h) => { box(g, 0, 0, w, h, 0, '#e9c23b'); g.strokeStyle = '#7c1a14'; g.lineWidth = 8; g.strokeRect(10, 10, w - 20, h - 20); mal(g, 'ponmudi', 300, 100, 120, '#a01c14', { maxW: 530 }); text(g, 'PONMUDI', 790, 84, 100, '#1f2c4a', { weight: 800, maxW: 410 }); text(g, 'VITHURA · KALLAR', 790, 156, 46, '#3a2a20', { weight: 700, maxW: 400 }); age(g, 0, 0, w, h, R, 0.5); });
  a.cell('keep', 0, 212, 1024, 120, (g, w, h) => { text(g, 'KEEP DISTANCE', w / 2, h / 2 + 4, 116, CR, { weight: 800, maxW: 1000, space: 6 }); });
  a.cell('journey', 0, 336, 512, 100, (g, w, h) => mal(g, 'shubhayathra', w / 2, h / 2, 74, '#8f1e16', { maxW: 480 }));
  a.cell('ordinary', 512, 336, 512, 100, (g, w, h) => { mal(g, 'ordinary', w / 2, h / 2, 66, CR, { maxW: 485 }); });
  a.cell('side', 0, 440, 640, 110, (g, w, h) => { box(g, 0, 0, w, h, 6, '#e9c23b'); g.strokeStyle = '#7c1a14'; g.lineWidth = 5; g.strokeRect(6, 6, w - 12, h - 12); mal(g, 'trivandrum', 200, 52, 50, '#a01c14', { maxW: 330 }); text(g, '–', 390, 52, 50, '#1f2c4a'); mal(g, 'ponmudi', 515, 52, 54, '#a01c14', { maxW: 200 }); age(g, 0, 0, w, h, R); });
  a.cell('plate', 644, 440, 300, 150, (g, w, h) => plate(g, w, h, ['KL 00 P', '2261']));
  a.cell('fleet', 0, 554, 300, 80, (g, w, h) => text(g, 'PNM 22', w / 2, h / 2 + 3, 74, CR, { weight: 800 }));
  a.cell('ord2', 304, 554, 336, 80, (g, w, h) => text(g, 'ORDINARY', w / 2, h / 2 + 3, 66, RED, { weight: 800, maxW: 330 }));
  a.cell('dials', 0, 640, 512, 256, (g, w, h) => { box(g, 0, 0, w, h, 0, '#1b1f20'); dial(g, 138, 134, 112, { n: 12, step: 10, red: 0.76 }); dial(g, 318, 92, 60, { n: 6, step: 1, label: 'AIR', red: 2, nums: false }); dial(g, 440, 92, 56, { n: 4, label: 'TEMP', nums: false }); dial(g, 318, 206, 44, { n: 4, label: 'FUEL', red: 2, nums: false }); ['#c8462f', '#d99a2b', '#4a9a55', '#3c6fae'].forEach((c, k) => { g.fillStyle = c; g.beginPath(); g.arc(392 + k * 32, 206, 9, 0, 7); g.fill(); }); });
  a.cell('garland', 516, 640, 64, 64, (g) => { g.fillStyle = '#e88a1c'; g.fillRect(0, 0, 64, 64); });
  a.cell('welcome', 584, 640, 440, 90, (g, w, h) => mal(g, 'malayoram', w / 2, h / 2, 66, CR, { maxW: 415 }));
  a.cell('notice', 584, 734, 220, 150, (g, w, h) => { box(g, 0, 0, w, h, 4, '#e8e2cc'); text(g, 'NO SMOKING', w / 2, 40, 34, '#a01c14', { maxW: 200 }); text(g, 'EXACT CHANGE', w / 2, 82, 28, '#26323c', { maxW: 200 }); text(g, 'PLEASE', w / 2, 116, 28, '#26323c'); });
  const t = canvasTexture(a.c); return busArt = { mat: decalMaterial(t, 0.55), r: a.r };
}

const LIVERY = [
  { base: '#e8e4d6', band: '#1f5f8c', accent: '#e0a21d', name: 'MALANADU', roof: '#d9d6ca' },
  { base: '#d8dde0', band: '#7a2146', accent: '#2f8f8a', name: 'VENAD', roof: '#cfd2d2' },
  { base: '#e9dfc4', band: '#2f6b3f', accent: '#c8451f', name: 'SAHYADRI', roof: '#ddd6c0' },
];
export const busLivery = (k) => LIVERY[k % LIVERY.length];
const privArt = {};
/** Decals of the private bus: big painted name, swooshes, plate, board. */
export function privateBusSheet(k) {
  k %= LIVERY.length; if (privArt[k]) return privArt[k]; const L = LIVERY[k], a = new Atlas(1024, 512), R = rng(40 + k);
  a.cell('side', 0, 0, 1024, 150, (g, w, h) => { g.fillStyle = L.accent; g.beginPath(); g.moveTo(0, h); g.bezierCurveTo(260, h, 300, 20, 560, 20); g.lineTo(1024, 20); g.lineTo(1024, 34); g.bezierCurveTo(380, 34, 380, h, 130, h); g.fill(); text(g, L.name, 640, 92, 96, '#f4efe0', { font: SHOW, weight: 400, stroke: '#26221e', sw: 8, maxW: 640 }); });
  a.cell('name', 0, 154, 512, 110, (g, w, h) => text(g, L.name, w / 2, h / 2 + 4, 90, '#f4efe0', { font: SHOW, weight: 400, stroke: '#26221e', sw: 8, maxW: 480 }));
  a.cell('board', 512, 154, 512, 110, (g, w, h) => { box(g, 0, 0, w, h, 0, '#ece8da'); mal(g, k % 2 ? 'vithura' : 'trivandrum', w / 2, h / 2, 66, '#a01c14', { maxW: 470 }); age(g, 0, 0, w, h, R); });
  a.cell('keep', 0, 268, 512, 80, (g, w, h) => text(g, 'KEEP DISTANCE', w / 2, h / 2 + 3, 62, '#f4efe0', { maxW: 490 }));
  a.cell('plate', 512, 268, 200, 100, (g, w, h) => plate(g, w, h, ['KL 00 B', String(4100 + k * 37)]));
  a.cell('journey', 0, 352, 512, 90, (g, w, h) => mal(g, 'shubhayathra', w / 2, h / 2, 62, L.accent, { maxW: 480 }));
  return privArt[k] = { mat: decalMaterial(canvasTexture(a.c)), r: a.r, L };
}

const plateArt = {};
/** Small shared sheet with number plates and dials for cars and bikes. */
export function smallSheet() {
  if (plateArt.s) return plateArt.s; const a = new Atlas(1024, 1200);
  const nums = ['KL 00 A 5127', 'KL 00 C 804', 'KL 00 D 2916', 'KL 00 E 7350', 'KL 00 F 6182', 'KL 00 G 1493', 'KL 00 H 938', 'KL 00 K 4406'];
  nums.forEach((n, k) => { a.cell('w' + k, (k % 4) * 256, (k >> 2) * 60, 254, 56, (g, w, h) => plate(g, w, h, [n], '#e4e3dc')); const q = n.split(' '); a.cell('s' + k, (k % 8) * 128, 124, 126, 92, (g, w, h) => plate(g, w, h, [`${q[0]} ${q[1]} ${q[2]}`, q[3]], '#e4e3dc')); });
  a.cell('y0', 0, 220, 254, 56, (g, w, h) => plate(g, w, h, ['KL 00 T 6675'])); a.cell('y1', 256, 220, 254, 56, (g, w, h) => plate(g, w, h, ['KL 00 L 3308']));
  a.cell('speedo', 0, 280, 230, 230, (g) => { dial(g, 115, 115, 110, { n: 9, step: 20 }); });
  a.cell('speedo2', 232, 280, 230, 230, (g) => { dial(g, 115, 115, 110, { n: 8, step: 20, label: 'km/h' }); g.fillStyle = '#8fae9b'; g.fillRect(84, 140, 62, 20); text(g, '02261', 115, 151, 18, '#1a211d', { weight: 600 }); });
  a.cell('fuel', 464, 280, 150, 150, (g) => { dial(g, 75, 75, 72, { n: 4, step: 1, label: 'FUEL', red: 2, nums: false }); });
  a.cell('auto', 616, 280, 400, 70, (g, w, h) => mal(g, 'amma', w / 2, h / 2, 50, '#f1c232')); a.cell('jeep', 616, 354, 400, 70, (g, w, h) => mal(g, 'malayoram', w / 2, h / 2, 50, '#f0e6cc', { maxW: 380 }));
  a.cell('stripe', 616, 428, 400, 40, (g, w, h) => { const q = g.createLinearGradient(0, 0, w, 0); q.addColorStop(0, 'rgba(230,200,120,0)'); q.addColorStop(0.3, '#e0b64a'); q.addColorStop(1, '#c23b2a'); g.fillStyle = q; g.beginPath(); g.moveTo(0, 30); g.lineTo(w, 4); g.lineTo(w, 20); g.lineTo(0, 36); g.fill(); });
  a.cell('ambul', 0, 520, 500, 74, (g, w, h) => text(g, 'AMBULANCE', w / 2, h / 2 + 3, 72, '#c0221b', { maxW: 490 }));
  a.cell('tour', 510, 520, 500, 74, (g, w, h) => text(g, 'Sahyadri Tours', w / 2, h / 2, 60, '#26323c', { font: SHOW, weight: 400, maxW: 490 }));
  a.cell('kaadan', 0, 606, 400, 80, (g, w, h) => text(g, 'KAADAN', w / 2, h / 2 + 3, 78, '#efe6cf', { maxW: 390, space: 10 }));
  a.cell('revs', 0, 950, 230, 230, (g) => dial(g, 115, 115, 110, { n: 6, step: 1, label: 'x1000 rpm', red: 0.78 }));
  a.cell('tea', 510, 606, 500, 110, (g, w, h) => { box(g, 0, 0, w, h, 8, '#efe6cf'); text(g, 'MALANADU TEA', w / 2, h / 2 + 3, 72, '#1e5b46', { maxW: 470 }); });
  a.cell('milk', 0, 730, 1010, 200, (g, w, h) => { g.fillStyle = '#1f5f9a'; g.fillRect(0, 150, w, 50); g.fillStyle = '#e2b13a'; g.fillRect(0, 140, w, 12); text(g, 'Nilavu Milk', w / 2, 74, 120, '#1f5f9a', { font: SHOW, weight: 400, maxW: 800 }); });
  const t = canvasTexture(a.c, { aniso: 8 }); return plateArt.s = { mat: decalMaterial(t, 0.45), r: a.r };
}

const lorryArt = {};
/** Painted lorry panels: forehead, tailboard and side boards (opaque sheet). */
export function lorrySheet(k) {
  k %= 2; if (lorryArt[k]) return lorryArt[k]; const a = new Atlas(1024, 1024), R = rng(90 + k), C = k ? { bg: '#1e5b46', b2: '#d8a326', hot: '#c43d1f', sky: '#e7c47c' } : { bg: '#8c2318', b2: '#e0ad2c', hot: '#1f5f8c', sky: '#f0cf8a' };
  const border = (g, w, h, s = 26) => { g.fillStyle = C.b2; g.fillRect(0, 0, w, s); g.fillRect(0, h - s, w, s); g.fillRect(0, 0, s, h); g.fillRect(w - s, 0, s, h); for (let x = 0; x < w; x += s) for (const y of [0, h - s]) { g.fillStyle = (x / s) % 2 < 1 ? C.hot : '#efe6cf'; g.beginPath(); g.moveTo(x, y + s); g.lineTo(x + s / 2, y); g.lineTo(x + s, y + s); g.fill(); } for (let y = s; y < h - s; y += s) for (const x of [0, w - s]) { g.fillStyle = (y / s) % 2 < 1 ? C.hot : '#efe6cf'; g.beginPath(); g.arc(x + s / 2, y + s / 2, s * 0.32, 0, 7); g.fill(); } };
  const lotus = (g, x, y, s) => { for (let q = -3; q <= 3; q++) { g.save(); g.translate(x, y); g.rotate(q * 0.36); g.fillStyle = q % 2 ? '#e98a9b' : '#f3b7bf'; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(-s * 0.22, -s * 0.6, 0, -s); g.quadraticCurveTo(s * 0.22, -s * 0.6, 0, 0); g.fill(); g.restore(); } g.fillStyle = '#3f7d46'; g.beginPath(); g.ellipse(x, y + 2, s * 0.6, s * 0.12, 0, 0, 7); g.fill(); };
  const scene = (g, x, y, w, h) => { g.save(); g.beginPath(); g.roundRect(x, y, w, h, 16); g.clip(); const q = g.createLinearGradient(0, y, 0, y + h); q.addColorStop(0, '#5aa0b8'); q.addColorStop(0.6, C.sky); g.fillStyle = q; g.fillRect(x, y, w, h); g.fillStyle = '#e2582a'; g.beginPath(); g.arc(x + w / 2, y + h * 0.55, h * 0.2, 0, 7); g.fill(); g.fillStyle = '#3f7a4c'; g.beginPath(); g.moveTo(x, y + h * 0.75); g.lineTo(x + w * 0.25, y + h * 0.35); g.lineTo(x + w * 0.45, y + h * 0.7); g.lineTo(x + w * 0.7, y + h * 0.3); g.lineTo(x + w, y + h * 0.75); g.lineTo(x + w, y + h); g.lineTo(x, y + h); g.fill(); g.fillStyle = '#2f6f8f'; g.fillRect(x, y + h * 0.74, w, h * 0.3); for (const u of [0.12, 0.88]) { g.strokeStyle = '#4b3324'; g.lineWidth = 6; g.beginPath(); g.moveTo(x + w * u, y + h); g.quadraticCurveTo(x + w * u + 10, y + h * 0.6, x + w * u - 4, y + h * 0.36); g.stroke(); g.strokeStyle = '#2d6a35'; g.lineWidth = 5; for (let f = 0; f < 7; f++) { g.beginPath(); g.moveTo(x + w * u - 4, y + h * 0.36); g.quadraticCurveTo(x + w * u - 4 + Math.cos(f * 0.9) * 26, y + h * 0.36 + Math.sin(f * 0.9) * 14 - 14, x + w * u - 4 + Math.cos(f * 0.9) * 46, y + h * 0.36 + Math.sin(f * 0.9) * 30); g.stroke(); } } g.restore(); g.strokeStyle = C.b2; g.lineWidth = 5; g.beginPath(); g.roundRect(x, y, w, h, 16); g.stroke(); };
  a.cell('tail', 0, 0, 1024, 420, (g, w, h) => { g.fillStyle = C.bg; g.fillRect(0, 0, w, h); border(g, w, h); text(g, 'HORN OK PLEASE', w / 2, 88, 104, '#f4e9c8', { font: SHOW, weight: 400, stroke: '#2a1a14', sw: 9, maxW: 930 }); scene(g, 330, 150, 364, 160); lotus(g, 185, 300, 110); lotus(g, 840, 300, 110); text(g, 'KEEP DISTANCE', w / 2, 354, 52, C.b2, { maxW: 560 }); age(g, 0, 0, w, h, R, 0.8); });
  a.cell('front', 0, 424, 1024, 180, (g, w, h) => { g.fillStyle = C.hot; g.fillRect(0, 0, w, h); border(g, w, h, 20); mal(g, k ? 'malayoram' : 'amma', w / 2, h / 2, 104, '#f6e7a8', { stroke: '#2a1a14', sw: 8, maxW: 620 }); lotus(g, 130, 130, 80); lotus(g, 894, 130, 80); age(g, 0, 0, w, h, R, 0.6); });
  a.cell('side', 0, 608, 1024, 130, (g, w, h) => { g.fillStyle = C.bg; g.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 64) { g.fillStyle = (x / 64) % 2 ? C.b2 : '#efe6cf'; g.beginPath(); g.moveTo(x + 32, 18); g.lineTo(x + 58, h / 2); g.lineTo(x + 32, h - 18); g.lineTo(x + 6, h / 2); g.fill(); g.fillStyle = C.hot; g.beginPath(); g.arc(x + 32, h / 2, 13, 0, 7); g.fill(); } age(g, 0, 0, w, h, R, 1); });
  a.cell('plate', 0, 742, 300, 80, (g, w, h) => plate(g, w, h, [k ? 'KL 00 M 8129' : 'KL 00 L 3308']));
  a.cell('wood', 304, 742, 720, 282, (g, w, h) => { for (let y = 0; y < h; y += 47) { const s = 0.85 + R() * 0.25; g.fillStyle = `rgb(${128 * s},${88 * s},${54 * s})`; g.fillRect(0, y, w, 45); for (let q = 0; q < 26; q++) { g.strokeStyle = `rgba(50,30,18,${0.1 + R() * 0.2})`; g.lineWidth = 1 + R(); const yy = y + R() * 45; g.beginPath(); g.moveTo(0, yy); g.bezierCurveTo(w * 0.3, yy + 5 * R(), w * 0.7, yy - 5 * R(), w, yy); g.stroke(); } g.fillStyle = '#2b1d14'; g.fillRect(0, y + 44, w, 3); } });
  const t = canvasTexture(a.c); return lorryArt[k] = { mat: artMaterial({ map: t, roughness: 0.6 }), r: a.r, C };
}

const cloth = {};
/** Shirt cloth: checks or stripes with soft painted folds. */
export function shirtMaterial(kind = 0) {
  if (cloth[kind]) return cloth[kind]; const [c, g] = sheet(512, 512), R = rng(70 + kind), P = [{ a: '#dcd7c8', b: '#3d6687', c: '#8f3b2c' }, { a: '#5c7d6a', b: '#2f4a40', c: '#d9cfae' }, { a: '#a8583a', b: '#5d2c22', c: '#e2c9a0' }][kind % 3];
  g.fillStyle = P.a; g.fillRect(0, 0, 512, 512); for (let x = 0; x < 512; x += 32) { g.globalAlpha = 0.5; g.fillStyle = P.b; g.fillRect(x, 0, 11, 512); g.fillRect(0, x, 512, 11); g.globalAlpha = 0.55; g.fillStyle = P.c; g.fillRect(x + 19, 0, 3, 512); g.fillRect(0, x + 19, 512, 3); } g.globalAlpha = 1;
  for (let k = 0; k < 5000; k++) { g.fillStyle = `rgba(${R() < 0.5 ? '20,20,25' : '255,250,240'},${R() * 0.07})`; g.fillRect(R() * 512, R() * 512, 3, 1); }
  const [b, f] = sheet(256, 256); f.fillStyle = '#808080'; f.fillRect(0, 0, 256, 256); f.filter = 'blur(3px)'; for (let k = 0; k < 46; k++) { const x = R() * 256, y = R() * 256, l = 20 + R() * 60, a = (R() - 0.5) * 1.3 + (k % 3 ? 0 : 1.4); f.strokeStyle = R() < 0.5 ? 'rgba(30,30,30,.45)' : 'rgba(230,230,230,.4)'; f.lineWidth = 3 + R() * 7; f.beginPath(); f.moveTo(x, y); f.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + 8, y + Math.sin(a) * l * 0.5 - 6, x + Math.cos(a) * l, y + Math.sin(a) * l); f.stroke(); }
  const wrap = (t) => { t.wrapS = t.wrapT = 1000; return t; }; return cloth[kind] = artMaterial({ map: wrap(canvasTexture(c)), bump: wrap(canvasTexture(b, { srgb: false })), bumpScale: 3.5, roughness: 0.92 });
}
