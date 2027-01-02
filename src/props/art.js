// The surfaces of small things: brass, rusty iron, woven cloth, jute, paper, petals, feathers and so on. Every one is drawn here by
// plain arithmetic, so there is nothing to download. A picture is a near-white tint (the colour comes from the model) with its relief
// in the fourth channel. All of them repeat without a seam.
export const PROPS = ['paint', 'brass', 'steel', 'iron', 'cloth', 'jute', 'basket', 'paper', 'glaze', 'petal', 'leafy', 'rope', 'stone', 'timber', 'bamboo', 'feather', 'fur', 'rind', 'rubber'];
export const P = Object.fromEntries(PROPS.map((n, i) => [n, i]));
/** How each one usually answers the light: [roughness, metalness] */
export const FEEL = { paint: [0.55, 0], brass: [0.3, 0.9], steel: [0.36, 0.85], iron: [0.6, 0.35], cloth: [0.94, 0], jute: [1, 0], basket: [0.85, 0], paper: [0.88, 0], glaze: [0.18, 0], petal: [0.62, 0], leafy: [0.55, 0], rope: [0.95, 0], stone: [0.92, 0], timber: [0.7, 0], bamboo: [0.5, 0], feather: [0.6, 0], fur: [0.85, 0], rind: [0.48, 0], rubber: [0.8, 0] };

const N = 256, MASK = N - 1, TAU = Math.PI * 2, clamp = (x) => (x < 0 ? 0 : x > 1 ? 1 : x), ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
function random(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
/** Smooth noise with f x g cells on the tile, 0..1, as one N x N table */
function noise(f, g, seed) {
  const r = random(seed), G = Float32Array.from({ length: f * g }, r), out = new Float32Array(N * N);
  for (let y = 0; y < N; y++) { const b = y / N * g, j = Math.floor(b), v = (b - j) ** 2 * (3 - 2 * (b - j)), j1 = (j + 1) % g; for (let x = 0; x < N; x++) { const a = x / N * f, i = Math.floor(a), u = (a - i) ** 2 * (3 - 2 * (a - i)), i1 = (i + 1) % f; out[y * N + x] = mix(mix(G[j * f + i], G[j * f + i1], u), mix(G[j1 * f + i], G[j1 * f + i1], u), v); } } return out;
}
/** Scattered marks: a soft dot or a thin scratch around each of n points; v is how deep into the mark a pixel lies */
function marks(n, seed, size, long = 1) {
  const r = random(seed), out = new Float32Array(N * N); for (let k = 0; k < n; k++) { const cx = r() * N, cy = r() * N, a = r() * TAU, s = size * (0.4 + r()), L = s * long, c = Math.cos(a), q = Math.sin(a), R = Math.ceil(Math.max(s, L)) + 1; for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) { const d = Math.hypot((x * c + y * q) / L, (y * c - x * q) / s), v = 1 - d; if (v > 0) { const i = (((cy | 0) + y) & MASK) * N + (((cx | 0) + x) & MASK); if (v > out[i]) out[i] = v; } } } return out;
}
/** name -> Uint8 RGBA, N x N. Made once, all together: they share their noise */
let made = null;
export function propArt() {
  if (made) return made; const big = noise(4, 4, 1), mid = noise(13, 13, 2), fine = noise(47, 47, 3), dust = noise(128, 128, 4), tall = noise(64, 5, 5), wide = noise(5, 64, 6), hair = noise(110, 9, 7), chips = marks(26, 8, 5), pits = marks(150, 9, 2.4), cuts = marks(34, 10, 0.9, 26), dents = marks(46, 11, 17), W = (x) => x - Math.floor(x);
  const DRAW = {
    // brushed-on enamel: faint strokes, hairline scratches, a few chips down to grey primer
    paint(i) { const c = ss(0.25, 0.6, chips[i] + 0.35 * fine[i] - 0.25), s = cuts[i] * 0.5, t = 0.9 + 0.09 * big[i] + 0.05 * wide[i] - 0.05 * dust[i]; return [mix(t, 0.62, c) - 0.1 * s, mix(t, 0.58, c) - 0.1 * s, mix(t, 0.53, c) - 0.1 * s, 0.6 + 0.06 * wide[i] - 0.32 * c - 0.12 * s]; },
    // beaten brass: shallow hammer marks, darker and greener where hands do not reach
    brass(i) { const d = dents[i], g = ss(0.62, 1, big[i] * 0.6 + mid[i] * 0.5), t = 0.86 + 0.13 * d + 0.05 * hair[i] - 0.05 * cuts[i]; return [t * mix(1, 0.74, g), t * mix(1, 0.78, g), t * mix(1, 0.8, g), 0.35 + 0.5 * d + 0.04 * dust[i]]; },
    steel(i) { const t = 0.84 + 0.13 * hair[i] - 0.1 * ss(0.6, 0.85, mid[i]) + 0.1 * cuts[i]; return [t, t, t * 1.01, 0.5 + 0.1 * hair[i] - 0.2 * cuts[i]]; },
    // painted iron with rust coming through: brown blooms with a dark edge
    iron(i) { const k = big[i] * 0.45 + mid[i] * 0.35 + fine[i] * 0.3, c = ss(0.7, 0.75, k), e = ss(0.66, 0.71, k) * (1 - c), t = 0.9 + 0.08 * tall[i], q = 0.55 + 0.5 * dust[i]; return [mix(t, 0.5 * q + 0.08, c) - 0.2 * e, mix(t, 0.24 * q + 0.04, c) - 0.24 * e, mix(t, 0.12 * q + 0.02, c) - 0.26 * e, 0.62 - 0.25 * c + 0.2 * c * dust[i] + 0.06 * e]; },
    // plain weave, 32 threads a tile: over, under, with uneven yarn
    cloth(i, x, y) { const a = x / 8, b = y / 8, over = (Math.floor(a) + Math.floor(b)) & 1, u = Math.sin(W(a) * Math.PI), v = Math.sin(W(b) * Math.PI), h = over ? u * (0.55 + 0.45 * v) : v * (0.55 + 0.45 * u), t = 0.74 + 0.22 * h + 0.07 * (over ? tall[i] : wide[i]) - 0.05 * big[i]; return [t, t, t, 0.2 + 0.6 * h]; },
    jute(i, x, y) { const a = x / 16, b = y / 16, over = (Math.floor(a) + Math.floor(b)) & 1, u = Math.sin(W(a) * Math.PI), v = Math.sin(W(b) * Math.PI), h = (over ? u * (0.4 + 0.6 * v) : v * (0.4 + 0.6 * u)) * (0.8 + 0.4 * fine[i]), t = 0.4 + 0.5 * h + 0.16 * dust[i] - 0.08 * big[i]; return [t * 1.04, t, t * 0.9, 0.1 + 0.75 * h + 0.1 * dust[i]]; },
    // split cane, two over two
    basket(i, x, y) { const a = x / 32, b = y / 16, over = (Math.floor(a) + Math.floor(b)) & 1, u = W(a), v = W(b), rib = Math.sin(v * Math.PI), h = over ? Math.pow(rib, 0.6) * (0.65 + 0.35 * Math.sin(u * Math.PI)) : 0.34 * Math.pow(Math.sin(u * Math.PI), 0.5), t = 0.42 + 0.46 * h + 0.14 * wide[i] - 0.06 * big[i]; return [t, t * 0.95, t * 0.84, h]; },
    // paper that has been folded and opened again
    paper(i, x, y) { const f = Math.min(Math.abs(W(x / 128) - 0.5), Math.abs(W(y / 128 + 0.5) - 0.5)), line = 1 - ss(0, 0.018, f), t = 0.92 + 0.05 * big[i] + 0.04 * fine[i] - 0.05 * dust[i] - 0.1 * line; return [t, t * 0.99, t * 0.955, 0.55 + 0.14 * mid[i] + 0.05 * dust[i] - 0.3 * line]; },
    // fired glaze: runs, pinholes and a hint of crazing
    glaze(i) { const k = Math.abs(mid[i] - 0.5), z = (1 - ss(0, 0.018, k)) * 0.5, p = ss(0.3, 0.8, pits[i]) * 0.4, t = 0.84 + 0.16 * tall[i] - 0.1 * z - 0.3 * p; return [t, t, t, 0.6 + 0.05 * big[i] - 0.06 * z - 0.2 * p]; },
    // veins run from the base (v = 0) to the tip, paler at the edge
    petal(i, x, y) { const v = y / N, k = 0.5 + 0.5 * Math.cos(x / N * TAU * 14 + 1.2 * mid[i]), t = 0.7 + 0.22 * v + 0.1 * k + 0.05 * big[i]; return [t, t * mix(0.86, 1, v), t * mix(0.8, 1, v), 0.3 + 0.4 * k + 0.1 * fine[i]]; },
    leafy(i, x, y) { const u = Math.abs(x / N - 0.5) * 2, rib = 1 - ss(0.02, 0.07, u), side = 1 - ss(0.04, 0.14, Math.abs(W(y / N * 9 - u * 2.2) - 0.5) * 1), t = 0.76 + 0.16 * mid[i] + 0.06 * dust[i] + 0.16 * rib + 0.07 * side; return [t * (0.94 + 0.16 * rib), t, t * 0.9, 0.55 - 0.35 * rib - 0.2 * side + 0.1 * mid[i]]; },
    rope(i, x, y) { const h = Math.abs(Math.sin((x / N * 2 + y / N * 8) * Math.PI)), f = 0.5 + 0.5 * Math.sin((x / N * 2 + y / N * 8) * Math.PI * 10), t = 0.38 + 0.5 * h + 0.1 * f + 0.1 * dust[i]; return [t, t * 0.98, t * 0.92, 0.85 * h + 0.1 * f]; },
    // chiselled granite with lichen
    stone(i) { const p = ss(0.1, 0.9, pits[i]), l = ss(0.62, 0.72, big[i] * 0.5 + fine[i] * 0.5) * 0.7, t = 0.7 + 0.16 * mid[i] + 0.2 * dust[i] - 0.22 * p; return [mix(t, 0.72, l), mix(t, 0.75, l), mix(t * 0.97, 0.56, l), 0.45 + 0.25 * mid[i] + 0.2 * dust[i] - 0.35 * p + 0.08 * l]; },
    // planed wood: long grain with a few dark pores, no plank joints
    timber(i, x, y) { const r = 0.5 + 0.5 * Math.sin((x / N * 7 + 1.1 * big[i] + 0.35 * tall[i]) * TAU), g = hair[i], pore = ss(0.72, 0.9, hair[(i + 77) % (N * N)]) * 0.5, t = 0.66 + 0.2 * r + 0.12 * g - 0.25 * pore; return [t, t * 0.95, t * 0.87, 0.5 + 0.1 * r + 0.16 * g - 0.3 * pore]; },
    // a joint at the bottom of every tile, with the pale ring above it
    bamboo(i, x, y) { const v = y / N, n = 1 - ss(0.008, 0.03, Math.min(v, 1 - v)), ring = (1 - ss(0.03, 0.09, v)), t = 0.78 + 0.12 * tall[i] + 0.06 * hair[i] + 0.1 * ring - 0.42 * n - 0.1 * ss(0.6, 0.9, mid[i]); return [t, t, t * 0.9, 0.45 + 0.08 * hair[i] + 0.35 * ring - 0.3 * n]; },
    // overlapping rows, each feather darker at its root, a shaft down the middle
    feather(i, x, y) { const row = Math.floor(y / 32), u = W(x / 32 + (row & 1) * 0.5) - 0.5, v = W(y / 32), edge = v - 3.2 * u * u, low = edge < 0.02 ? 1 : 0, k = low ? 0.25 : ss(0, 0.9, edge), barb = 0.5 + 0.5 * Math.sin((v * 9 + Math.abs(u) * 11) * TAU), shaft = 1 - ss(0.01, 0.05, Math.abs(u)), t = 0.74 + 0.13 * (1 - k) + 0.1 * barb + 0.07 * shaft * (1 - low) - 0.05 * low + 0.12 * (mid[i] - 0.5); return [t, t * 0.97, t * 0.93, 0.4 + 0.2 * (1 - k) * (1 - low) + 0.12 * barb]; },
    fur(i) { const h = hair[i] * 0.6 + tall[i] * 0.4, t = 0.55 + 0.5 * h - 0.1 * big[i]; return [t, t * 0.98, t * 0.95, h]; },
    // fruit and egg shell: fine pores and a few freckles
    rind(i) { const s = ss(0.45, 0.9, pits[i]) * 0.5, t = 0.88 + 0.1 * big[i] + 0.05 * dust[i] - 0.3 * s; return [t, t * (1 - 0.08 * s), t * (1 - 0.16 * s), 0.6 + 0.08 * fine[i] - 0.1 * dust[i]]; },
    rubber(i, x, y) { const r = ss(0.25, 0.5, Math.abs(W(y / 16) - 0.5)), t = 0.72 + 0.14 * dust[i] + 0.14 * big[i] - 0.1 * r; return [t, t * 0.99, t * 0.97, 0.7 - 0.4 * r + 0.1 * dust[i]]; },
  };
  made = {}; for (const n of PROPS) { const a = new Uint8Array(N * N * 4), f = DRAW[n]; for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) { const c = f(i, x, y); for (let k = 0; k < 4; k++) a[i * 4 + k] = clamp(c[k]) * 255; } made[n] = a; } return made;
}
export const ART_SIZE = N;
