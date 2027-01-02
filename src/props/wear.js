// Age for painted boards and road paint, drawn on a canvas: faded edges, scratches, chips down to the metal, rust from the bolts.
import * as THREE from 'three';
import { rng } from '../core/noise.js';

/** Ages a board that is already painted. bolts: also draw four bolt heads with a rust run under each */
export function weather(g, W, H, { seed = 1, bolts = true, much = 1, metal = '#8d918c' } = {}) {
  const r = rng(seed * 7 + 3), m = Math.min(W, H), e = m * 0.16; g.save(); g.setLineDash([]); g.globalAlpha = 1;
  for (const [x0, y0, x1, y1, o] of [[0, 0, 0, e, 0.1], [0, H, 0, H - e * 1.6, 0.26], [0, 0, e, 0, 0.13], [W, 0, W - e, 0, 0.13]]) { const q = g.createLinearGradient(x0, y0, x1, y1); q.addColorStop(0, `rgba(74,52,28,${o * much})`); q.addColorStop(1, 'rgba(74,52,28,0)'); g.fillStyle = q; g.fillRect(0, 0, W, H); } // dust and damp from the edges
  const sun = g.createRadialGradient(W * 0.4, H * 0.3, 0, W * 0.4, H * 0.3, W * 0.6); sun.addColorStop(0, `rgba(255,248,224,${0.1 * much})`); sun.addColorStop(1, 'rgba(255,248,224,0)'); g.fillStyle = sun; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 9 * much; i++) { const x = r() * W, y = r() * H, a = (r() - 0.5) * 1.2, l = m * (0.06 + 0.22 * r()); g.strokeStyle = r() < 0.5 ? 'rgba(255,255,255,.2)' : 'rgba(30,24,16,.2)'; g.lineWidth = Math.max(0.5, m * 0.0035); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
  for (let i = 0; i < 12 * much; i++) { const s = i % 4, t = r(), q = m * (0.008 + 0.022 * r() * r()), x = s === 0 ? q * r() : s === 1 ? W - q * r() : t * W, y = s === 2 ? q * r() : s === 3 ? H - q * r() : t * H; for (const [k, c] of [[1.35, '#6e3a1c'], [1, metal]]) { g.fillStyle = c; g.beginPath(); for (let j = 0; j < 7; j++) { const a = j / 7 * 6.283, d = q * k * (0.65 + 0.35 * Math.sin(j * 5.1 + i)); g[j ? 'lineTo' : 'moveTo'](x + Math.cos(a) * d, y + Math.sin(a) * d); } g.fill(); } } // chips along the edges
  if (bolts) for (const x of [m * 0.075, W - m * 0.075]) for (const y of [m * 0.075, H - m * 0.075]) { const l = m * (0.1 + 0.16 * r()), q = g.createLinearGradient(0, y, 0, y + l); q.addColorStop(0, 'rgba(122,62,24,.5)'); q.addColorStop(1, 'rgba(122,62,24,0)'); g.fillStyle = q; g.fillRect(x - m * 0.01, y, m * 0.02, l); g.fillStyle = '#4b4f4d'; g.beginPath(); g.arc(x, y + m * 0.003, m * 0.02, 0, 7); g.fill(); g.fillStyle = '#c3c8c5'; g.beginPath(); g.arc(x - m * 0.003, y - m * 0.003, m * 0.014, 0, 7); g.fill(); }
  g.restore();
}
let road = null;
/** Worn road paint, one square metre that repeats: thin where wheels pass, chipped through to the asphalt (use with alphaTest 0.5) */
export function roadPaint() {
  if (road) return road; const N = 256, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), r = rng(17); g.fillStyle = '#fff'; g.fillRect(0, 0, N, N);
  for (let i = 0; i < 260; i++) { const v = 170 + r() * 70 | 0; g.fillStyle = `rgba(${v},${v - 6},${v - 16},.35)`; g.beginPath(); g.arc(r() * N, r() * N, 2 + r() * 10, 0, 7); g.fill(); }
  g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 150; i++) { const x = r() * N, y = r() * N, q = 1 + 5 * r() ** 3; for (const ox of [0, N, -N]) for (const oy of [0, N, -N]) { g.beginPath(); g.ellipse(x + ox, y + oy, q, q * (0.5 + r() * 0.2), 1, 0, 7); g.fill(); } }
  road = new THREE.CanvasTexture(c); road.colorSpace = THREE.SRGBColorSpace; road.wrapS = road.wrapT = THREE.RepeatWrapping; road.anisotropy = 4; return road;
}
