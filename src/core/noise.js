// Small deterministic noise + RNG helpers. Same seed -> same world for every player.
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hash = (x, z) => {
  let n = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};
const G = Array.from({ length: 16 }, (_, i) => [Math.cos(i * Math.PI / 8 + 0.2), Math.sin(i * Math.PI / 8 + 0.2)]);
const grad = (xi, zi, dx, dz) => { const g = G[(hash(xi, zi) * 16) | 0]; return g[0] * dx + g[1] * dz; };
/** Gradient noise, 0..1 (mean 0.5) */
export function noise2(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z);
  const fx = x - xi, fz = z - zi;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
  const a = grad(xi, zi, fx, fz), b = grad(xi + 1, zi, fx - 1, fz), c = grad(xi, zi + 1, fx, fz - 1), d = grad(xi + 1, zi + 1, fx - 1, fz - 1);
  const n = 0.5 + 0.72 * (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v);
  return n < 0 ? 0 : n > 1 ? 1 : n;
}
/** Fractal noise, roughly -1..1 */
export function fbm(x, z, oct = 4, lac = 2.03, gain = 0.5) {
  let s = 0, a = 1, n = 0;
  for (let i = 0; i < oct; i++) {
    s += (noise2(x, z) * 2 - 1) * a; n += a; a *= gain;
    const nx = x * 0.8 - z * 0.6; z = (x * 0.6 + z * 0.8) * lac; x = nx * lac;
  }
  return s / n;
}
/** Ridged noise, 0..1, sharp crests */
export function ridged(x, z, oct = 4) {
  let s = 0, a = 1, n = 0;
  for (let i = 0; i < oct; i++) {
    const v = 1 - Math.abs(noise2(x, z) * 2 - 1); s += v * v * a; n += a; a *= 0.5;
    const nx = x * 0.8 - z * 0.6; z = (x * 0.6 + z * 0.8) * 2.07; x = nx * 2.07;
  }
  return s / n;
}
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const damp = (cur, target, rate, dt) => target + (cur - target) * Math.exp(-rate * dt);
export const angDiff = (a, b) => { let d = (a - b) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
