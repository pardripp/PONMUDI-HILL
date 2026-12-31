import { route } from '../src/core/route.js'; import fs from 'fs';
const R = route.raw; let a = [1e9, 1e9, -1e9, -1e9];
for (let i = 0; i < R.N; i++) a = [Math.min(a[0], R.x[i]), Math.min(a[1], R.z[i]), Math.max(a[2], R.x[i]), Math.max(a[3], R.z[i])];
let worst = 1e9, w = null, minR = 1e9; const bad = [];
for (let i = 0; i < R.N; i += 3) { minR = Math.min(minR, 1 / Math.max(1e-6, Math.abs(R.k[i]))); for (let j = i + 60; j < R.N; j += 3) { const d = Math.hypot(R.x[i] - R.x[j], R.z[i] - R.z[j]); if (d < worst) { worst = d; w = [i, j, R.y[j] - R.y[i]]; } if (d < 20) bad.push([i, j]); } }
console.log('len', route.length, 'bbox', a.map(Math.round), 'top y', R.y[R.N - 1].toFixed(1), 'min gap', worst.toFixed(1), w, 'pairs<20m', bad.length, bad.slice(0, 6), 'minR', minR.toFixed(1), 'pins', route.pinStart.slice(1).join());
const pts = []; for (let i = 0; i < R.N; i += 3) pts.push(`${(R.x[i] - a[0] + 20).toFixed(1)},${(R.z[i] - a[1] + 20).toFixed(1)}`);
const arrows = []; for (let i = 0; i < R.N; i += 120) arrows.push(`<line x1="${R.x[i] - a[0] + 20}" y1="${R.z[i] - a[1] + 20}" x2="${R.x[i] - a[0] + 20 + R.cx[i] * 25}" y2="${R.z[i] - a[1] + 20 + R.cz[i] * 25}" stroke="red"/>`);
fs.writeFileSync('route.svg', `<svg xmlns="http://www.w3.org/2000/svg" width="${a[2] - a[0] + 40}" height="${a[3] - a[1] + 40}"><rect width="100%" height="100%" fill="#fff"/><polyline fill="none" stroke="#222" stroke-width="6" points="${pts.join(' ')}"/>${arrows.join('')}</svg>`);
