// Height of the land outside the baked grid: foothills to the south, the massif to the north, out to the horizon.
// It continues the edge of the grid without a seam, so the end of the map can never be seen.
import { noise2, fbm, lerp, smoothstep, clamp } from '../core/noise.js';

export const FAR_REACH = 5600;

/** Rounded ridge lines, 0..1: old worn mountains, not alpine spikes */
function ridges(x, z) { let s = 0, a = 1, n = 0; for (let i = 0; i < 4; i++) { const q = noise2(x, z) * 2 - 1; s += (1 - Math.sqrt(q * q + 0.018)) * a; n += a; a *= 0.42; const nx = x * 0.8 - z * 0.6; z = (x * 0.6 + z * 0.8) * 2.1; x = nx * 2.1; } return s / n; }

/** Metres outside the baked grid, 0 inside */
export const outside = (b, x, z) => Math.hypot(x - clamp(x, b.x0, b.x1), z - clamp(z, b.z0, b.z1));

export function farHeight(T, x, z) {
  const b = T.bounds, cx = clamp(x, b.x0, b.x1), cz = clamp(z, b.z0, b.z1), d = Math.hypot(x - cx, z - cz), edge = T.gridHeight(cx, cz);
  if (d <= 0) return edge;
  const north = smoothstep(900, -2600, z), far = smoothstep(300, 3000, d);
  const wx = x + fbm(x * 0.0006, z * 0.0006 + 7, 2) * 500, wz = z + fbm(x * 0.0006 + 5, z * 0.0006, 2) * 500;
  const range = ridges(wx * 0.00036 + 1.7, wz * 0.00052 + 4.1), hills = fbm(x * 0.0022, z * 0.0022, 4);
  const amp = lerp(1300, 1250, north) * lerp(0.3, 1, far);
  const h = lerp(8, 330, north * lerp(0.75, 1, far)) + (range - 0.47) * amp + hills * lerp(28, 60, north);
  return lerp(edge, Math.max(h, lerp(-6, 60, north)), smoothstep(0, 650, d));
}

/** Points for the terrain triangulation outside the grid: rings that get coarser with distance. push(x, z) */
export function farPoints(b, push) {
  for (let d = 0, row = 0; d < FAR_REACH; row++) {
    const step = d === 0 ? 16 : 16 + 0.060 * Math.min(d, 900) + 0.018 * Math.max(0, d - 900), X0 = b.x0 - d, X1 = b.x1 + d, Z0 = b.z0 - d, Z1 = b.z1 + d;
    // a rectangle grown by d with rounded corners, walked at `step`
    const line = (x0, z0, x1, z1) => { const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / step)); for (let i = 0; i < n; i++) { const t = (i + (d > 0 && row % 2 ? 0.5 : 0)) / n; push(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t); } };
    const arc = (cx, cz, a0) => { if (d === 0) return; const n = Math.max(1, Math.round(d * Math.PI / 2 / step)); for (let i = 0; i < n; i++) { const a = a0 + (i + 0.5) / n * Math.PI / 2; push(cx + Math.cos(a) * d, cz + Math.sin(a) * d); } };
    line(b.x0, Z0, b.x1, Z0); arc(b.x1, b.z0, -Math.PI / 2); line(X1, b.z0, X1, b.z1); arc(b.x1, b.z1, 0);
    line(b.x1, Z1, b.x0, Z1); arc(b.x0, b.z1, Math.PI / 2); line(X0, b.z1, X0, b.z0); arc(b.x0, b.z0, Math.PI);
    d += step;
  }
}
