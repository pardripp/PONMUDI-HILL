// Paints every foliage texture layer on a 2D canvas (runs in headless Chrome, see textures.mjs).
// Each painter fills a 1024 px transparent square; the base of the twig sits at the bottom centre (v = 0).
import { rng } from '/v2/src/core/noise.js';

const S = 1024;
const hsl = (h, s, l, a = 1) => `hsla(${h},${s}%,${Math.max(0, Math.min(100, l))}%,${a})`;
const TAU = Math.PI * 2;

/** Outline of a leaf lying along +x. `belly` = where it is widest (0..1), `tip` = how long the drip tip is. */
function leafPath(c, len, wid, belly = 0.42, tip = 0.12) {
  const b = len * belly, w = wid / 2;
  c.beginPath(); c.moveTo(0, 0);
  c.bezierCurveTo(b * 0.25, -w * 0.9, b * 0.7, -w * 1.08, b, -w);
  c.bezierCurveTo(b + (len - b) * 0.45, -w * 0.9, len * (1 - tip * 1.6), -w * 0.22, len, 0);
  c.bezierCurveTo(len * (1 - tip * 1.6), w * 0.22, b + (len - b) * 0.45, w * 0.9, b, w);
  c.bezierCurveTo(b * 0.7, w * 1.08, b * 0.25, w * 0.9, 0, 0); c.closePath();
}

/** One leaf with a fold along the midrib, side veins, soft gloss and a contact shadow on whatever lies below it. */
export function leaf(c, o) {
  const { x, y, a, len, wid, h = 105, s = 45, l = 30, belly, tip, veins = 7, gloss = 0.35, shadow = 0.6, tilt = 1, fold = 6, path = leafPath, veinL = 12 } = o;
  c.save(); c.translate(x, y); c.rotate(a); c.scale(1, tilt);
  if (shadow) { c.save(); c.globalCompositeOperation = 'source-atop'; c.shadowColor = `rgba(4,12,4,${shadow})`; c.shadowBlur = wid * 0.35; c.shadowOffsetX = wid * 0.06; c.shadowOffsetY = wid * 0.16; path(c, len, wid, belly, tip); c.fillStyle = hsl(h, s, l); c.fill(); c.restore(); }
  path(c, len, wid, belly, tip);
  const g = c.createLinearGradient(0, 0, len, 0); g.addColorStop(0, hsl(h - 4, s, l - 5)); g.addColorStop(0.5, hsl(h, s, l)); g.addColorStop(1, hsl(h - 7, s + 4, l + 3)); c.fillStyle = g; c.fill();
  c.save(); c.clip();
  // the half facing the sky is lighter than the half folded away
  const up = Math.cos(a) >= 0 ? -1 : 1;
  c.fillStyle = hsl(h, s, l + fold, 0.75); c.fillRect(0, up < 0 ? -wid : 0, len, wid);
  if (gloss) { const q = c.createLinearGradient(0, up * wid * 0.5, 0, 0); q.addColorStop(0, `rgba(235,245,220,0)`); q.addColorStop(0.55, `rgba(235,245,215,${gloss * 0.42})`); q.addColorStop(1, `rgba(235,245,215,0)`); c.fillStyle = q; c.fillRect(len * 0.08, -wid, len * 0.8, wid * 2); }
  if (veins) {
    c.strokeStyle = hsl(h - 8, s - 8, l + veinL, 0.45); c.lineWidth = Math.max(0.8, wid * 0.018);
    for (let i = 1; i <= veins; i++) { const t = i / (veins + 1); for (const d of [-1, 1]) { c.beginPath(); c.moveTo(len * t * 0.92, 0); c.quadraticCurveTo(len * (t * 0.92 + 0.07), d * wid * 0.24, len * (t * 0.92 + 0.17), d * wid * 0.5); c.stroke(); } }
    c.strokeStyle = hsl(h - 10, s - 10, l + veinL + 5, 0.8); c.lineWidth = Math.max(1.2, wid * 0.04); c.beginPath(); c.moveTo(0, 0); c.lineTo(len * 0.97, 0); c.stroke();
  }
  c.restore(); c.restore();
}

function twig(c, pts, w, col) { c.strokeStyle = col; c.lineCap = 'round'; for (let i = 1; i < pts.length; i++) { c.lineWidth = Math.max(1.5, w * (1 - (i - 1) / pts.length * 0.75)); c.beginPath(); c.moveTo(...pts[i - 1]); c.lineTo(...pts[i]); c.stroke(); } }

/** Generic leafy spray: a branching twig, leaves in whorls or pairs, painted back to front. */
function spray(c, r, o) {
  const { shoots, leaves, len, wid, hue, sat, lit, spread = 1.2, belly, tip, whorl = false, gloss, veins, droop = 0, stem = 'hsl(35,22%,22%)', litVar = 7, fill = 1, jitterTip = 0.18, reach = 0.8 } = o;
  const items = [], stems = [];
  for (let i = 0; i < shoots; i++) {
    const k = shoots === 1 ? 0.5 : i / (shoots - 1), a0 = (k - 0.5) * spread * 2, base = [S / 2 + (k - 0.5) * 30, S * (0.99 - 0.34 * r() * (i % 2))];
    const L = S * reach * (0.62 + 0.3 * r()) * (1 - Math.abs(k - 0.5) * 0.45), pts = [[S / 2, S], base]; let a = -Math.PI / 2 + a0 * 0.75, x = base[0], y = base[1];
    const n = 7; for (let j = 0; j < n; j++) { a += (r() - 0.5) * 0.2 + a0 * 0.05 + droop * 0.09 * Math.sign(Math.cos(a) || 1); x += Math.cos(a) * L / n; y += Math.sin(a) * L / n; pts.push([x, y]); }
    stems.push(pts);
    const m = Math.round(leaves * (0.8 + 0.4 * r()));
    for (let q = 0; q < m; q++) {
      const t = whorl ? 1 - Math.pow(r(), 1.6) * 0.62 : 0.12 + 0.88 * (q / m), f = 1 + t * n, i0 = Math.min(pts.length - 2, f | 0), u = f - i0;
      const px = pts[i0][0] + (pts[i0 + 1][0] - pts[i0][0]) * u, py = pts[i0][1] + (pts[i0 + 1][1] - pts[i0][1]) * u, dir = Math.atan2(pts[i0 + 1][1] - pts[i0][1], pts[i0 + 1][0] - pts[i0][0]);
      const side = whorl ? (r() * 2 - 1) * (1.9 - t) : (q % 2 ? 1 : -1) * (0.65 + r() * 0.55) * (1 - t * 0.35);
      let an = dir + side; an += droop * Math.cos(an) * 0.5;
      const z = r(); items.push({ z, x: px, y: py, a: an, len: len * (0.72 + 0.5 * r()) * (whorl ? 1 : 1 - t * 0.35), wid: wid * (0.8 + 0.4 * r()), tilt: 0.45 + 0.55 * r(), h: hue + (r() - 0.5) * 14, s: sat + (r() - 0.5) * 10, l: lit - litVar * (1 - z) + (r() < jitterTip ? 9 : 0), belly, tip, gloss, veins });
    }
  }
  items.sort((a, b) => a.z - b.z);
  const cut = items.length * 0.45 | 0; items.slice(0, cut).forEach((q) => leaf(c, q));
  stems.forEach((p) => twig(c, p, 13 * fill, stem));
  items.slice(cut).forEach((q) => leaf(c, q));
}

const heart = (c, len, wid) => { const w = wid / 2; c.beginPath(); c.moveTo(len * 0.08, 0); c.bezierCurveTo(-len * 0.12, -w * 0.5, 0, -w * 1.15, len * 0.3, -w); c.bezierCurveTo(len * 0.55, -w * 0.9, len * 0.72, -w * 0.2, len, 0); c.bezierCurveTo(len * 0.72, w * 0.2, len * 0.55, w * 0.9, len * 0.3, w); c.bezierCurveTo(0, w * 1.15, -len * 0.12, w * 0.5, len * 0.08, 0); c.closePath(); };

export const LAYERS = {
  // Evergreen rainforest: whorls of long glossy leaves
  rain(c) { const r = rng(11); spray(c, r, { shoots: 13, leaves: 19, len: 205, wid: 64, hue: 104, sat: 38, lit: 27, whorl: true, spread: 1.25, gloss: 0.5, veins: 9, droop: 0.5, tip: 0.2 }); },
  // Mixed small-leaved crown, high coverage; used for dense canopies
  dense(c) { const r = rng(5); spray(c, r, { shoots: 15, leaves: 30, len: 122, wid: 58, hue: 98, sat: 38, lit: 26, spread: 1.5, gloss: 0.35, veins: 5, litVar: 11, reach: 0.86 }); spray(c, r, { shoots: 11, leaves: 26, len: 116, wid: 54, hue: 94, sat: 40, lit: 31, spread: 1.3, gloss: 0.35, veins: 5, litVar: 9, reach: 0.74 }); },
  // Rubber: three leaflets on a long stalk
  rubber(c) { const r = rng(21); const it = []; for (let i = 0; i < 74; i++) { const a = -Math.PI / 2 + (r() - 0.5) * 2.9, d = S * (0.1 + 0.72 * Math.sqrt(r())); it.push([S / 2 + Math.cos(a) * d * 0.62, S * 0.92 + Math.sin(a) * d, a, r()]); } it.sort((p, q) => p[3] - q[3]); it.forEach(([x, y, a, z]) => { twig(c, [[S / 2, S * 0.97], [(S / 2 + x) / 2, (S + y) / 2 + 20], [x, y]], 7, 'hsl(60,20%,26%)'); }); it.forEach(([x, y, a, z]) => { for (const d of [-0.62, 0.62, 0]) leaf(c, { x, y, a: a + d + (r() - 0.5) * 0.2 + 0.35 * Math.cos(a), len: 150 * (0.8 + 0.4 * r()), wid: 56, h: 92 + r() * 10, s: 42, l: 25 + z * 9, tilt: 0.55 + 0.45 * r(), gloss: 0.3, veins: 7 }); }); },
  // Silver oak (Grevillea): ferny grey-green leaves, silvery underneath
  silveroak(c) { const r = rng(33); for (let i = 0; i < 34; i++) { const z = i / 34, a = -Math.PI / 2 + (r() - 0.5) * 2.5, x0 = S / 2 + (r() - 0.5) * 120, y0 = S * (0.98 - 0.42 * r()), L = 360 + 170 * r(), silver = r() < 0.3; c.save(); c.translate(x0, y0); c.rotate(a); c.shadowColor = 'rgba(8,14,8,.35)'; c.shadowBlur = z > 0.3 ? 5 : 0; c.strokeStyle = silver ? hsl(80, 12, 56 + 8 * r()) : hsl(92 + 12 * r(), 24, 27 + 14 * z); c.lineCap = 'round'; const bend = (r() - 0.5) * 0.9; let x = 0, y = 0, an = 0; for (let k = 0; k < 15; k++) { const nx = x + Math.cos(an) * L / 15, ny = y + Math.sin(an) * L / 15; c.lineWidth = 4.5; c.beginPath(); c.moveTo(x, y); c.lineTo(nx, ny); c.stroke(); const l2 = 92 * Math.sin(Math.PI * Math.min(1, (k + 2) / 16)) + 14; for (const d of [-1, 1]) { c.lineWidth = 8; const b = an + d * 0.95, ex = nx + Math.cos(b) * l2, ey = ny + Math.sin(b) * l2; c.beginPath(); c.moveTo(nx, ny); c.quadraticCurveTo(nx + Math.cos(b - d * 0.2) * l2 * 0.5, ny + Math.sin(b - d * 0.2) * l2 * 0.5, ex, ey); c.stroke(); c.lineWidth = 6.5; for (const e of [0.4, 0.7]) { const mx = nx + (ex - nx) * e, my = ny + (ey - ny) * e; c.beginPath(); c.moveTo(mx, my); c.lineTo(mx + Math.cos(b - d * 0.7) * l2 * 0.34, my + Math.sin(b - d * 0.7) * l2 * 0.34); c.stroke(); } } x = nx; y = ny; an += bend / 15; } c.restore(); } },
  // Pine: tufts of long soft needles along drooping twigs
  pine(c) { const r = rng(37); const tufts = []; for (let i = 0; i < 9; i++) { let x = S / 2, y = S * 0.99, a = -Math.PI / 2 + (i / 8 - 0.5) * 2.1; const pts = [[x, y]]; for (let k = 0; k < 8; k++) { a += 0.05 * Math.cos(a) + (r() - 0.5) * 0.16; x += Math.cos(a) * 100; y += Math.sin(a) * 100; pts.push([x, y]); if (k > 1) for (let q = 0; q < 3; q++) tufts.push([x + (r() - 0.5) * 60, y + (r() - 0.5) * 60, a + (r() - 0.5) * 0.9, r()]); } twig(c, pts, 11, 'hsl(28,26%,24%)'); } tufts.sort((p, q) => p[3] - q[3]); for (const [x, y, a, z] of tufts) for (let n = 0; n < 34; n++) { const b = a + (r() - 0.5) * 2.5, l = 95 + 75 * r(), dx = Math.cos(b), dy = Math.sin(b) + 0.2; c.strokeStyle = hsl(92 + 16 * r(), 26 + 8 * r(), 17 + 17 * z + 7 * r()); c.lineWidth = 3.4 + 1.6 * r(); c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + dx * l * 0.6, y + dy * l * 0.5, x + dx * l, y + dy * l + 14); c.stroke(); } },
  // Coconut / areca leaflets: a strip that tiles along the rachis (u), rachis at v = 0, tips at v = 1
  palm(c) { const r = rng(41), n = 15; const L = []; for (let i = 0; i < n; i++) L.push({ x: (i + 0.5) / n * S, z: r(), k: r() }); L.sort((a, b) => a.z - b.z); for (const q of L) for (const w of [-S, 0, S]) { const len = S * (0.74 + 0.25 * q.k), a = -Math.PI / 2 + 0.3 + (q.k - 0.5) * 0.2; leaf(c, { x: q.x + w - S * 0.13, y: S * 1.0, a, len, wid: 47, h: 88 + q.z * 12, s: 41, l: 25 + q.z * 10, belly: 0.22, tip: 0.3, veins: 0, gloss: 0.45, shadow: 0.45, fold: 9 }); c.save(); c.translate(q.x + w - S * 0.13, S); c.rotate(a); c.strokeStyle = hsl(70, 40, 52, 0.8); c.lineWidth = 4; c.beginPath(); c.moveTo(0, 0); c.lineTo(len * 0.93, 0); c.stroke(); c.restore(); } },
  // Banana: the whole blade, base at the bottom, torn along the veins
  banana(c) { const r = rng(51), cx = S / 2, w = (t) => S * 0.46 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.93 + 0.055)), 0.42); const g = c.createLinearGradient(0, 0, S, 0); g.addColorStop(0, hsl(88, 48, 34)); g.addColorStop(0.49, hsl(92, 46, 27)); g.addColorStop(0.51, hsl(88, 50, 38)); g.addColorStop(1, hsl(84, 52, 41)); c.fillStyle = g; c.beginPath(); c.moveTo(cx, S); for (let i = 0; i <= 60; i++) c.lineTo(cx - w(i / 60), S - i / 60 * S); for (let i = 60; i >= 0; i--) c.lineTo(cx + w(i / 60), S - i / 60 * S); c.fill(); c.globalCompositeOperation = 'source-atop'; for (let i = 0; i < 150; i++) { const y = S - (i + r()) / 150 * S; for (const d of [-1, 1]) { c.strokeStyle = r() < 0.5 ? hsl(80, 45, 50, 0.22) : hsl(100, 45, 14, 0.25); c.lineWidth = 2 + 4 * r(); c.beginPath(); c.moveTo(cx, y); c.quadraticCurveTo(cx + d * 260, y - 40, cx + d * 520, y - 130); c.stroke(); } } for (let i = 0; i < 40; i++) { c.fillStyle = hsl(42, 45, 32, 0.12 + 0.2 * r()); const d = r() < 0.5 ? -1 : 1; c.beginPath(); c.ellipse(cx + d * S * (0.40 + 0.08 * r()), r() * S, 26 * r() + 8, 60 * r() + 10, 0, 0, TAU); c.fill(); } c.globalCompositeOperation = 'source-over'; c.strokeStyle = hsl(72, 45, 60); c.lineWidth = 26; c.beginPath(); c.moveTo(cx, S); c.lineTo(cx, S * 0.03); c.stroke(); c.strokeStyle = hsl(80, 40, 38); c.lineWidth = 6; c.beginPath(); c.moveTo(cx - 13, S); c.lineTo(cx - 5, S * 0.05); c.stroke(); c.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 24; i++) { const y = S * (0.06 + 0.86 * r()), d = r() < 0.5 ? -1 : 1, deep = S * (0.08 + 0.3 * r() * r()), th = 9 + 22 * r(); c.beginPath(); const x0 = cx + d * (S * 0.5 - deep); c.moveTo(x0, y - (S * 0.5 - deep) * 0.2); c.lineTo(cx + d * S * 0.53, y - 130 - th); c.lineTo(cx + d * S * 0.53, y - 130 + th); c.fill(); } c.globalCompositeOperation = 'source-over'; },
  // Bamboo: fine arching twigs, narrow hanging leaves
  bamboo(c) { const r = rng(61); const it = []; for (let i = 0; i < 9; i++) { let x = S / 2, y = S, a = -Math.PI / 2 + (i / 8 - 0.5) * 2.0; const pts = [[x, y]]; for (let k = 0; k < 9; k++) { a += 0.13 * Math.cos(a) * 1.4 + (r() - 0.5) * 0.15; x += Math.cos(a) * 92; y += Math.sin(a) * 92; pts.push([x, y]); if (k > 0) for (let q = 0; q < 5; q++) { const b = a + (r() - 0.5) * 2.3; it.push({ x: x + (r() - 0.5) * 40, y: y + (r() - 0.5) * 40, a: b + 0.7 * Math.cos(b), z: r() }); } } twig(c, pts, 7, 'hsl(66,30%,32%)'); } it.sort((p, q) => p.z - q.z); for (const q of it) leaf(c, { x: q.x, y: q.y, a: q.a, len: 118 + 70 * r(), wid: 24 + 8 * r(), h: 82 + 14 * r(), s: 42, l: 27 + 14 * q.z, belly: 0.25, tip: 0.3, veins: 0, gloss: 0.3, tilt: 0.7 + 0.3 * r(), shadow: 0.45 }); },
  // Fern: one frond, stalk at the bottom, solid tapering pinnae with scalloped edges
  fern(c) { const r = rng(71), n = 25; for (let i = 0; i < n; i++) for (const d of [-1, 1]) { const t = i / n, y = S * (0.93 - 0.9 * t), L = S * 0.48 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.22 + t * 0.78)), 0.8) * (0.92 + 0.12 * r()), a = d > 0 ? -0.3 - t * 0.35 : Math.PI + 0.3 + t * 0.35, w = S / n * 0.5, h = 90 + 10 * r(), l = 27 + 5 * t + 5 * r(); c.save(); c.translate(S / 2, y); c.rotate(a); const m = 12; for (const e of [1, -1]) { c.beginPath(); c.moveTo(0, 0); for (let k = 0; k <= m; k++) { const u = k / m, q = w * (1 - u) ** 0.7 * (e > 0 ? 1 : 0.95); c.lineTo(L * (u + 0.012), e * q * 0.55); c.quadraticCurveTo(L * (u + 0.05), e * q * 1.25, L * Math.min(1, u + 0.075), e * q * 0.5); } c.lineTo(L, 0); c.closePath(); c.fillStyle = hsl(h, 44, l + (e * d > 0 ? -4 : 4)); c.fill(); } c.strokeStyle = hsl(84, 34, l + 13); c.lineWidth = 3; c.beginPath(); c.moveTo(0, 0); c.lineTo(L * 0.94, 0); c.stroke(); c.restore(); } c.strokeStyle = hsl(60, 34, 36); c.lineWidth = 10; c.beginPath(); c.moveTo(S / 2, S); c.lineTo(S / 2, S * 0.3); c.stroke(); c.lineWidth = 5; c.beginPath(); c.moveTo(S / 2, S * 0.4); c.lineTo(S / 2, S * 0.03); c.stroke(); },
  // Roadside shrub, broad soft leaves
  shrub(c) { const r = rng(81); spray(c, r, { shoots: 8, leaves: 15, len: 165, wid: 96, hue: 96, sat: 42, lit: 28, spread: 1.35, gloss: 0.25, veins: 7, belly: 0.38, litVar: 10 }); },
  // Lantana / hibiscus: the same habit, with flower heads
  flower(c) { const r = rng(83); spray(c, r, { shoots: 8, leaves: 14, len: 128, wid: 80, hue: 100, sat: 38, lit: 26, spread: 1.4, gloss: 0.2, veins: 6, belly: 0.4, litVar: 9 }); const im = c.getImageData(0, 0, c.canvas.width, c.canvas.height); const solid = (x, y) => { const m = c.getTransform(), X = Math.round(x * m.a + m.e), Y = Math.round(y * m.d + m.f); return im.data[(Y * im.width + X) * 4 + 3] > 200; }; for (let i = 0; i < 400; i++) { const x = S * (r() * 1.2 - 0.1), y = S * (0.95 * r() - 0.1); if (i > 40 && r() < 0.9) continue; if (!solid(x, y) || (solid(x, y - 90) && r() < 0.6)) continue; for (let k = 0; k < 24; k++) { const a = r() * TAU, d = 27 * Math.sqrt(r()); c.fillStyle = hsl(d < 11 ? 44 : 14 + r() * 14, 82, 52 + r() * 10); c.beginPath(); c.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, 8, 0, TAU); c.fill(); } } },
  // Tea: tileable carpet of small glossy leaves with bright young shoots (no holes)
  teatop(c) { const r = rng(91); c.fillStyle = hsl(112, 34, 11); c.fillRect(0, 0, S, S); const it = []; for (let i = 0; i < 1250; i++) it.push([r() * S, r() * S, r() * TAU, r()]); it.sort((a, b) => a[3] - b[3]); for (const [x, y, a, z] of it) for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) { const X = x + dx, Y = y + dy; if (X < -90 || X > S + 90 || Y < -90 || Y > S + 90) continue; const q = z > 0.8; leaf(c, { x: X, y: Y, a, len: q ? 56 : 80, wid: q ? 22 : 36, h: q ? 82 : 104, s: q ? 50 : 42, l: q ? 40 : 17 + z * 17, veins: q ? 0 : 5, gloss: 0.45, shadow: 0.55, tilt: 0.6 + 0.4 * ((z * 7919) % 1) }); } },
  // Tea shoots that break up the silhouette of the clipped bush
  teashoot(c) { const r = rng(93); spray(c, r, { shoots: 12, leaves: 13, len: 116, wid: 48, hue: 96, sat: 44, lit: 28, spread: 1.4, gloss: 0.45, veins: 5, litVar: 9, jitterTip: 0.35, reach: 0.66 }); },
  // Creeper curtain, hangs from the top (v = 1) down
  creeper(c) { const r = rng(101); const it = []; for (let i = 0; i < 13; i++) { let x = S * (0.05 + 0.9 * (i + r() * 0.8) / 13), y = 0; const L = S * (0.45 + 0.52 * r()), pts = [[x, y]]; while (y < L) { y += 44; x += (r() - 0.5) * 34; pts.push([x, y]); const m = y < L * 0.5 ? 3 : 2; for (let k = 0; k < m; k++) it.push({ x, y, a: Math.PI / 2 + (r() - 0.5) * 2.4, z: r() }); } twig(c, pts, 6, 'hsl(48,25%,24%)'); } it.sort((p, q) => p.z - q.z); for (const q of it) leaf(c, { x: q.x, y: q.y, a: q.a, len: 86 + 30 * r(), wid: 74, h: 98 + 12 * r(), s: 44, l: 23 + 13 * q.z, path: heart, veins: 4, gloss: 0.35 }); },
  // Tall grass with seed heads
  tallgrass(c) { const r = rng(111); for (let i = 0; i < 62; i++) { const z = i / 62, x0 = S / 2 + (r() - 0.5) * S * 0.5, L = S * (0.3 + 0.67 * r()), lean = (x0 - S / 2) / S * 1.7 + (r() - 0.5) * 0.9, x1 = x0 + lean * L * 0.75, y1 = S - L; c.strokeStyle = 'transparent'; c.fillStyle = hsl(76 + 24 * r(), 36 + 8 * r(), 21 + 19 * z * r() + 4); const w = 6 + 7 * r(), cx = x0 + lean * L * 0.12, cy = S - L * 0.62; c.beginPath(); c.moveTo(x0 - w, S); c.quadraticCurveTo(cx - w * 0.8, cy, x1, y1); c.quadraticCurveTo(cx + w * 0.8, cy, x0 + w, S); c.fill(); if (i % 9 === 4) { c.strokeStyle = hsl(46, 34, 56); c.lineWidth = 3; for (let k = 0; k < 16; k++) { const t = k / 16, px = x1 + (cx - x1) * t * 0.35, py = y1 + (cy - y1) * t * 0.35; c.beginPath(); c.moveTo(px, py); c.lineTo(px + (r() - 0.5) * 40, py - 22 * r()); c.stroke(); } } } },
  // Mixed verge weeds: blades and small round leaves
  weeds(c) { const r = rng(121); for (let i = 0; i < 44; i++) { const x0 = S / 2 + (r() - 0.5) * S * 0.7, L = S * (0.25 + 0.6 * r()), lean = (r() - 0.5) * 1.1, x1 = x0 + lean * L, y1 = S - L, w = 7 + 7 * r(); c.fillStyle = hsl(78 + 26 * r(), 42, 24 + 18 * r()); c.beginPath(); c.moveTo(x0 - w, S); c.quadraticCurveTo(x0 + lean * L * 0.15 - w, S - L * 0.7, x1, y1); c.quadraticCurveTo(x0 + lean * L * 0.15 + w, S - L * 0.7, x0 + w, S); c.fill(); } for (let i = 0; i < 40; i++) leaf(c, { x: S / 2 + (r() - 0.5) * S * 0.7, y: S * (0.35 + 0.62 * r()), a: -Math.PI / 2 + (r() - 0.5) * 2.6, len: 95 + 40 * r(), wid: 58, h: 92 + 16 * r(), s: 42, l: 27 + 10 * r(), veins: 4, belly: 0.45, tilt: 0.6 + 0.4 * r(), gloss: 0.2 }); },
  // Colocasia / wild taro: one big arrow-shaped leaf, stalk joins near the bottom
  taro(c) { c.save(); leaf(c, { x: S / 2, y: S * 0.86, a: -Math.PI / 2, len: S * 0.84, wid: S * 0.8, h: 104, s: 40, l: 28, path: heart, veins: 6, gloss: 0, shadow: 0, veinL: 14 }); c.restore(); },
  // Fallen leaves lying on the ground (seen from above)
  litter(c) { const r = rng(131); for (let i = 0; i < 95; i++) { const a = r() * TAU, d = S * 0.47 * Math.pow(r(), 0.7); leaf(c, { x: S / 2 + Math.cos(a) * d, y: S / 2 + Math.sin(a) * d, a: r() * TAU, len: 74 + 46 * r(), wid: 32 + 12 * r(), h: 18 + 32 * r(), s: 38 + 14 * r(), l: 19 + 23 * r(), veins: 4, gloss: 0.15, shadow: 0.6, tilt: 0.6 + 0.4 * r() }); } },
};

/** Tileable trunk textures drawn here so the art stays consistent. */
export const TRUNKS = {
  // Coconut trunk: grey-brown with crescent leaf scars; v tiles every 0.6 m
  palmbark(c) { const r = rng(141); c.fillStyle = 'hsl(34,12%,52%)'; c.fillRect(0, 0, S, S); for (let i = 0; i < 2600; i++) { c.strokeStyle = `hsla(${26 + 14 * r()},${10 + 8 * r()}%,${26 + 34 * r()}%,.35)`; c.lineWidth = 1 + 3 * r(); const x = r() * S, y = r() * S, l = 30 + 130 * r(); for (const d of [-S, 0, S]) { c.beginPath(); c.moveTo(x, y + d); c.lineTo(x + (r() - 0.5) * 12, y + l + d); c.stroke(); } } const n = 6; for (let i = 0; i < n; i++) { const y0 = (i + 0.5) / n * S; for (const [o, col, w] of [[8, 'hsla(28,18%,17%,.85)', 13], [-7, 'hsla(38,14%,62%,.6)', 9]]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); for (let k = 0; k <= 64; k++) { const x = k / 64 * S, y = y0 + o + Math.sin(k / 64 * TAU + i * 2.1) * 17 + Math.sin(k / 64 * TAU * 5 + i) * 4; k ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke(); } } for (let i = 0; i < 26; i++) { c.fillStyle = r() < 0.5 ? 'hsla(80,18%,55%,.25)' : 'hsla(95,25%,30%,.22)'; c.beginPath(); c.ellipse(S * (0.1 + 0.8 * r()), S * (0.1 + 0.8 * r()), 20 + 60 * r(), 16 + 40 * r(), r() * 3, 0, TAU); c.fill(); } },
  // Bamboo culm: one internode per tile
  culm(c) { const r = rng(151); const g = c.createLinearGradient(0, 0, 0, S); g.addColorStop(0, 'hsl(74,34%,36%)'); g.addColorStop(0.5, 'hsl(80,36%,33%)'); g.addColorStop(1, 'hsl(72,32%,41%)'); c.fillStyle = g; c.fillRect(0, 0, S, S); for (let i = 0; i < 260; i++) { c.strokeStyle = `hsla(${58 + 30 * r()},34%,${22 + 30 * r()}%,.18)`; c.lineWidth = 2 + 9 * r(); const x = r() * S; c.beginPath(); c.moveTo(x, 0); c.lineTo(x, S); c.stroke(); } c.fillStyle = 'hsla(44,30%,58%,.85)'; c.fillRect(0, 0, S, 34); c.fillStyle = 'hsla(40,30%,20%,.8)'; c.fillRect(0, 34, S, 15); c.fillStyle = 'hsla(80,20%,70%,.35)'; c.fillRect(0, 49, S, 60); },
};

/** Layers whose painting is re-centred and scaled to fill the tile (twig base stays at the bottom centre). */
export const FIT = new Set(['rain', 'dense', 'rubber', 'silveroak', 'pine', 'bamboo', 'shrub', 'flower', 'teashoot', 'tallgrass', 'weeds']);
/** Paints one layer at `size` px and returns the canvas. */
export function paintLayer(name, size = 512) {
  const f = LAYERS[name] || TRUNKS[name], fit = FIT.has(name), W = fit ? 1700 : S, big = new OffscreenCanvas(W, W), c = big.getContext('2d', { willReadFrequently: true });
  const ox = (W - S) / 2, oy = W - S - (fit ? 120 : 0); c.setTransform(1, 0, 0, 1, ox, oy); f(c); c.setTransform(1, 0, 0, 1, 0, 0);
  const out = new OffscreenCanvas(size, size), o = out.getContext('2d'); o.imageSmoothingQuality = 'high';
  if (!fit) { o.drawImage(big, 0, 0, size, size); return out; }
  const d = c.getImageData(0, 0, W, W).data; let x0 = W, x1 = 0, y0 = W; const base = oy + S;
  for (let y = 0; y < base; y += 2) for (let x = 0; x < W; x += 2) if (d[(y * W + x) * 4 + 3] > 60) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; }
  const half = Math.max(W / 2 - x0, x1 - W / 2) + 8, h = base - y0 + 8; o.drawImage(big, W / 2 - half, base - h, half * 2, h, 0, 0, size, size); return out;
}
