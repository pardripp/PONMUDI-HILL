// Baked contact shade: how closed-in every vertex of a finished model is, found by walking short rays through a coarse
// grid of the model itself. Takes a few milliseconds, once per model, and costs one number per vertex when drawing.
const DIRS = Array.from({ length: 22 }, (_, k) => { const y = 1 - (k + 0.5) / 11, r = Math.sqrt(1 - y * y), a = k * 2.39996; return [Math.cos(a) * r, y, Math.sin(a) * r]; }); // evenly over the sphere

/** p positions, n normals, i triangles -> Uint8Array, 0 = open sky, 255 = deep corner */
export function bakeShade(p, n, i, reach = 0.55) {
  const nv = p.length / 3, out = new Uint8Array(nv), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; if (!nv) return out;
  for (let k = 0; k < p.length; k++) { const a = k % 3; if (p[k] < lo[a]) lo[a] = p[k]; if (p[k] > hi[a]) hi[a] = p[k]; }
  const big = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]), c = Math.max(0.035, big / 90), q = 1 / c, far = Math.min(reach, big * 0.3), steps = Math.max(3, Math.min(8, Math.ceil(far / c)));
  const X = Math.ceil((hi[0] - lo[0]) * q) + 3, Y = Math.ceil((hi[1] - lo[1]) * q) + 3, Z = Math.ceil((hi[2] - lo[2]) * q) + 3, G = new Uint8Array(X * Y * Z), at = (x, y, z) => { x = Math.floor((x - lo[0]) * q) + 1; y = Math.floor((y - lo[1]) * q) + 1; z = Math.floor((z - lo[2]) * q) + 1; return x < 0 || y < 0 || z < 0 || x >= X || y >= Y || z >= Z ? -1 : (x * Y + y) * Z + z; };
  for (let t = 0; t < i.length; t += 3) { // fill every cell a triangle passes through
    const a = i[t] * 3, b = i[t + 1] * 3, d = i[t + 2] * 3, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[d] - p[a], vy = p[d + 1] - p[a + 1], vz = p[d + 2] - p[a + 2];
    const m = Math.ceil(Math.hypot(ux, uy, uz) * q * 1.3) + 1, w = Math.ceil(Math.hypot(vx, vy, vz) * q * 1.3) + 1;
    for (let j = 0; j <= m; j++) for (let k = 0; k <= w * (1 - j / m) + 0.5; k++) { const s = j / m, e = Math.min(k / w, 1 - s), g = at(p[a] + ux * s + vx * e, p[a + 1] + uy * s + vy * e, p[a + 2] + uz * s + vz * e); if (g >= 0) G[g] = 1; }
  }
  const seen = new Map(), step = far / steps;
  for (let v = 0; v < nv; v++) {
    const k = v * 3, nx = n[k], ny = n[k + 1], nz = n[k + 2], sx = p[k] + nx * c * 1.6, sy = p[k + 1] + ny * c * 1.6, sz = p[k + 2] + nz * c * 1.6, cell = at(sx, sy, sz), key = cell < 0 ? -1 : cell * 125 + Math.round(nx * 2 + 2) * 25 + Math.round(ny * 2 + 2) * 5 + Math.round(nz * 2 + 2), old = seen.get(key);
    if (key >= 0 && old !== undefined) { out[v] = old; continue; }
    let hit = 0, all = 0; for (const [dx, dy, dz] of DIRS) { const w = dx * nx + dy * ny + dz * nz; if (w < 0.12) continue; all += w; for (let s = 1; s <= steps; s++) { const l = s * step, g = at(sx + dx * l, sy + dy * l, sz + dz * l); if (g < 0) break; if (G[g]) { hit += w * (1 - 0.55 * s / steps); break; } } }
    const r = all ? Math.round(255 * Math.min(1, hit / all * 1.25)) : 0; out[v] = r; if (key >= 0) seen.set(key, r);
  }
  return out;
}
