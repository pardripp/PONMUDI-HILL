// Bakes data/terrain.bin: height grid (int16, 2 cm steps) + distance-to-road grid (uint8 metres). Run: node tools/build-terrain.mjs
import fs from 'fs'; import { route } from '../src/core/route.js'; import { river } from '../src/core/river.js';
import { fbm, ridged, smoothstep, lerp, clamp } from '../src/core/noise.js';
const R = route.raw, CELL = 4, M = 300; let b = [1e9, 1e9, -1e9, -1e9];
for (let i = 0; i < R.N; i++) b = [Math.min(b[0], R.x[i]), Math.min(b[1], R.z[i]), Math.max(b[2], R.x[i]), Math.max(b[3], R.z[i])];
const x0 = Math.floor((b[0] - M) / CELL) * CELL, z0 = Math.floor((b[1] - M) / CELL) * CELL, nx = Math.ceil((b[2] + M - x0) / CELL) + 1, nz = Math.ceil((b[3] + M - z0) / CELL) + 1;
const P = []; for (let i = 0; i < R.N; i += 4) P.push([R.x[i], R.z[i], R.y[i], R.cx[i], R.cz[i], R.steep[i]]);
const H = new Float32Array(nx * nz), D = new Uint8Array(nx * nz), top = R.y[R.N - 1];
const t0 = Date.now(); let mn = 1e9, mx = -1e9;
for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
  const x = x0 + i * CELL, z = z0 + j * CELL; let sw = 0, sh = 0, dm = 1e12;
  for (const p of P) {
    const dx = x - p[0], dz = z - p[1], d2 = dx * dx + dz * dz; if (d2 < dm) dm = d2;
    const w = 1 / (d2 * d2 * Math.sqrt(d2) + 60), u = dx * p[3] + dz * p[4];
    sw += w; sh += w * (p[2] + p[5] * (u > 0 ? 300 * Math.tanh(u / 300) : 240 * Math.tanh(u / 240)));
  }
  const d = Math.sqrt(dm); let h = sh / sw;
  const hill = smoothstep(4, 60, h);
  h += fbm(x * 0.007, z * 0.007, 4) * 22 * smoothstep(18, 130, d) * lerp(0.35, 1, hill);
  h += fbm(x * 0.031 + 9, z * 0.031, 3) * 4.2 * smoothstep(8, 40, d) * lerp(0.4, 1, hill);
  const wx = x + fbm(x * 0.004, z * 0.004 + 7, 2) * 70, wz = z + fbm(x * 0.004 + 5, z * 0.004, 2) * 70;
  h += (ridged(wx * 0.0042 + 3, wz * 0.0042, 4) - 0.6) * 70 * smoothstep(60, 320, d) * hill;
  const cap = top + 26; if (h > cap - 40) h = cap - 40 + 40 * (1 - Math.exp(-(h - cap + 40) / 40)) * 1.35;
  const q = river.query(x, z); if (q) { const e = Math.max(smoothstep(9, 34, q.d), smoothstep(300, 415, Math.abs(q.t))); h = lerp(Math.min(h, q.y - 1.4 + Math.min(q.d, 9) * 0.09), h, e); }
  H[j * nx + i] = h; D[j * nx + i] = clamp(Math.round(d), 0, 255); mn = Math.min(mn, h); mx = Math.max(mx, h);
}
const buf = Buffer.alloc(32 + nx * nz * 3); buf.writeInt32LE(x0, 0); buf.writeInt32LE(z0, 4); buf.writeInt32LE(nx, 8); buf.writeInt32LE(nz, 12); buf.writeInt32LE(CELL, 16);
for (let i = 0; i < H.length; i++) buf.writeInt16LE(clamp(Math.round(H[i] * 50), -32768, 32767), 32 + i * 2); Buffer.from(D).copy(buf, 32 + H.length * 2);
fs.writeFileSync(new URL('../data/terrain.bin', import.meta.url), buf); console.log({ x0, z0, nx, nz, mn, mx, kb: buf.length >> 10, ms: Date.now() - t0 });
if (process.argv[2]) { // hillshade preview
  const o = Buffer.alloc(nx * nz * 3); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = H[j * nx + Math.min(nx - 1, i + 1)] - H[j * nx + Math.max(0, i - 1)], c = H[Math.min(nz - 1, j + 1) * nx + i] - H[Math.max(0, j - 1) * nx + i]; const s = clamp(0.55 - a * 0.045 + c * 0.045, 0, 1), k = j * nx + i, e = (H[k] - mn) / (mx - mn); const r = D[k] < 5; o[k * 3] = r ? 255 : 255 * s * (0.4 + 0.6 * e); o[k * 3 + 1] = r ? 255 : 255 * s * 0.9; o[k * 3 + 2] = r ? 60 : 200 * s * (0.4 + 0.6 * e); }
  fs.writeFileSync(process.argv[2], Buffer.concat([Buffer.from(`P6\n${nx} ${nz}\n255\n`), o]));
}
