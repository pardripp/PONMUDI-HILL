// Every sound that is not a recording, worked out sample by sample. Pure functions: Float32Array in, Float32Array out,
// so they run in node for tests as well as in the browser. Anything called "loop" is circular: its last sample leads
// straight into its first, because filters are run twice round and only the second lap is kept.
import { rng } from '../core/noise.js';

export const RATE = 24000;
const TAU = Math.PI * 2;

// ---------------------------------------------------------------- building blocks
/** Band-pass (or low/high-pass) biquad over a circular buffer */
function filter(x, type, f, q = 0.7, lap = true) {
  const w = TAU * Math.min(f, RATE * 0.47) / RATE, c = Math.cos(w), a = Math.sin(w) / (2 * q), a0 = 1 + a;
  const b0 = type === 'band' ? a : type === 'low' ? (1 - c) / 2 : (1 + c) / 2, b1 = type === 'band' ? 0 : type === 'low' ? 1 - c : -(1 + c), b2 = type === 'band' ? -a : b0;
  const y = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let k = lap ? 0 : 1; k < 2; k++) for (let i = 0; i < x.length; i++) { const v = (b0 * x[i] + b1 * x1 + b2 * x2 + 2 * c * y1 - (1 - a) * y2) / a0; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; }
  return y;
}
const add = (y, x, g = 1) => { for (let i = 0; i < y.length; i++) y[i] += x[i] * g; return y; };
const white = (n, r) => { const x = new Float32Array(n); for (let i = 0; i < n; i++) x[i] = r() * 2 - 1; return x; };
/** Remove DC, set loudness (rms), round off peaks */
function level(x, rms = 0.2) {
  let m = 0, e = 0; for (const v of x) m += v; m /= x.length; for (const v of x) e += (v - m) ** 2; const g = rms / (Math.sqrt(e / x.length) || 1);
  for (let i = 0; i < x.length; i++) x[i] = Math.tanh((x[i] - m) * g * 0.9) / 0.9; return x;
}
/** One-shots: start and end at exactly zero */
function tidy(x, peak = 0.8, fadeIn = 0.001, fadeOut = 0.03) {
  let p = 1e-9; for (const v of x) p = Math.max(p, Math.abs(v)); const a = Math.ceil(fadeIn * RATE), b = Math.ceil(fadeOut * RATE), n = x.length;
  for (let i = 0; i < n; i++) x[i] *= peak / p * Math.min(1, i / a) * Math.min(1, (n - 1 - i) / b); return x;
}

// ---------------------------------------------------------------- engines
/**
 * A steady engine note. Each firing stroke pushes a pressure pulse with a burst of rough gas noise into the exhaust;
 * the pipe and body are a handful of fixed resonances. No two strokes are quite alike.
 * hz: firings per second   body: [[freq, q, gain]...]   rough: gas noise   tick: valve-gear clicks   vary: stroke-to-stroke change
 */
export function engineLoop({ hz, sec = 2.4, width = 0.006, body, rough = 0.3, tick = 0.1, tickHz = 2600, vary = 0.12, lope = 0, drive = 1.2, seed = 1 }) {
  const cyl = Math.max(4, Math.round(sec * hz / 4) * 4), n = Math.round(cyl / hz * RATE), step = n / cyl, r = rng(seed), src = new Float32Array(n), clicks = new Float32Array(n);
  const w = Math.max(6, width * RATE), tail = Math.min(step * 0.9, w * 5);
  for (let c = 0; c < cyl; c++) {
    const at = c * step + (r() - 0.5) * step * 0.05 * (1 + lope), amp = 1 + (r() - 0.5) * 2 * vary + (c % 4 === 0 ? lope * 0.4 : 0) - (c % 4 === 2 ? lope * 0.25 : 0);
    for (let i = 0; i < tail; i++) { const u = i / w, p = u < 0.35 ? Math.sin(u / 0.35 * Math.PI / 2) : Math.exp(-(u - 0.35) * 1.6) * Math.cos((u - 0.35) * 1.1); src[(Math.floor(at) + i + n) % n] += amp * p * (1 + rough * (r() * 2 - 1) * 2); }
    for (let k = 0; k < 2; k++) { const t = Math.floor(at + step * (0.3 + k * 0.38)), g = 0.6 + r() * 0.6; for (let i = 0; i < 60; i++) clicks[(t + i + n) % n] += g * Math.exp(-i / 9) * (r() * 2 - 1); }
  }
  const y = new Float32Array(n); for (const [f, q, g] of body) add(y, filter(src, 'band', f, q), g);
  level(y, 0.24); for (let i = 0; i < n; i++) y[i] = Math.tanh(y[i] * drive * 1.6);
  if (tick) add(y, level(filter(clicks, 'band', tickHz, 1.6), 0.2), tick * 2.2);
  return { data: level(filter(y, 'high', 34), 0.2), hz };
}

/** Straight-cut whine and fan rush of a scooter's belt drive */
export function beltLoop(hz = 520, sec = 1.5, seed = 9) {
  const n = Math.round(Math.round(sec * hz) / hz * RATE), r = rng(seed), y = new Float32Array(n), cyc = Math.round(sec * hz);
  const wob = 5; for (let i = 0; i < n; i++) { const p = i / n * TAU; y[i] = Math.sin(p * cyc + 0.5 * Math.sin(p * wob)) + 0.4 * Math.sin(p * cyc * 2 + Math.sin(p * wob * 2)) + 0.18 * Math.sin(p * cyc * 3); }
  add(level(y, 0.14), level(filter(white(n, r), 'band', 1500, 0.8), 0.14)); return { data: level(y, 0.2), hz };
}

// ---------------------------------------------------------------- road, weather, water: circular noise
export function noiseLoop(kind, sec = 4, seed = 3) {
  const n = Math.round(sec * RATE), r = rng(seed), w = white(n, r), y = new Float32Array(n);
  if (kind === 'rumble') { add(y, filter(w, 'low', 140, 0.6), 3); add(y, filter(w, 'band', 420, 0.7), 1); add(y, filter(w, 'band', 1100, 0.6), 0.35); } // tyres on tar
  if (kind === 'hiss') { add(y, filter(w, 'band', 3200, 0.45)); add(y, filter(w, 'high', 5200, 0.6), 0.5); } // wet road, rain
  if (kind === 'wind') { add(y, filter(w, 'low', 320, 0.6), 2); add(y, filter(w, 'band', 700, 1.1), 0.6); }
  if (kind === 'gravel') { // stones thrown about under the tyres
    for (let k = 0; k < sec * 420; k++) { const t = Math.floor(r() * n), g = r() ** 3, d = 12 + r() * 50, f = 0.25 + r() * 0.7; for (let i = 0; i < 220; i++) y[(t + i) % n] += g * Math.exp(-i / d) * Math.sin(i * f); }
    level(y, 0.2); add(y, level(filter(w, 'band', 500, 0.6), 0.1));
  }
  if (kind === 'river') { // water over stones: broad rush, plus thousands of tiny ringing bubbles
    add(y, level(filter(w, 'band', 520, 0.5), 0.16)); add(y, level(filter(w, 'band', 1900, 0.5), 0.06));
    const b = new Float32Array(n); for (let k = 0; k < sec * 300; k++) { const t = Math.floor(r() * n), f = 350 + r() * r() * 1900, L = Math.floor(RATE * (0.015 + r() * 0.04)), g = r() ** 2; for (let i = 0; i < L; i++) { const u = i / L; b[(t + i) % n] += g * Math.sin(TAU * f * (1 + u * 0.25) * i / RATE) * Math.sin(Math.PI * Math.min(1, u * 6) / 2) * (1 - u) ** 2; } }
    add(y, level(b, 0.09));
  }
  return { data: level(y, 0.2) };
}

/** Forest insects: a cicada wall that swells, with a few slower crickets in front of it */
export function insectLoop(sec = 6, seed = 5) {
  const n = Math.round(sec * RATE), r = rng(seed), y = new Float32Array(n), a = level(filter(white(n, r), 'band', 5100, 9), 0.2), b = level(filter(white(n, r), 'band', 6700, 12), 0.2);
  for (let i = 0; i < n; i++) { const p = i / n * TAU; y[i] = a[i] * (0.45 + 0.3 * Math.sin(p * 2)) * (0.6 + 0.4 * Math.sin(p * 88 * sec)) + b[i] * (0.3 + 0.25 * Math.sin(p * 3 + 2)) * (0.55 + 0.45 * Math.sin(p * 61 * sec)); }
  for (const [f, every, g] of [[4150, 0.75, 0.16], [3720, 1.2, 0.1]]) for (let t = 0; t < sec - 0.01; t += every) for (let k = 0; k < 3; k++) {
    const s = Math.floor((t + k * 0.055) * RATE), L = Math.floor(0.032 * RATE); for (let i = 0; i < L; i++) y[(s + i) % n] += g * Math.sin(TAU * f * i / RATE) * Math.sin(Math.PI * i / L) ** 2; }
  return { data: level(y, 0.14) };
}

// ---------------------------------------------------------------- birds. notes: [start, length, f0, f1, loudness, vibrato Hz, vibrato depth]
function whistle(notes, bright = 0.12) {
  const end = Math.max(...notes.map((q) => q[0] + q[1])) + 0.05, y = new Float32Array(Math.ceil(end * RATE));
  for (const [t, d, f0, f1, g, vh = 0, vd = 0] of notes) {
    let ph = 0; const s = Math.floor(t * RATE), L = Math.floor(d * RATE);
    for (let i = 0; i < L; i++) { const u = i / L, e = u * u * (3 - 2 * u), f = (f0 + (f1 - f0) * e) * (1 + vd * Math.sin(TAU * vh * i / RATE)); ph += TAU * f / RATE; y[s + i] += g * Math.sin(Math.PI * Math.min(1, u * 5) / 2) ** 2 * Math.sin(Math.PI * Math.min(1, (1 - u) * 3) / 2) ** 2 * (Math.sin(ph) + bright * Math.sin(2 * ph)); }
  }
  return { data: tidy(y, 0.7, 0.002, 0.02) };
}
export const BIRDS = {
  /** Malabar whistling thrush: a slow, wandering, almost human whistle */
  thrush(seed) { const r = rng(seed), S = [1480, 1660, 1980, 2210, 2490, 2960], q = []; let t = 0, i = 2; for (let k = 0; k < 8; k++) { const j = Math.max(0, Math.min(5, i + Math.round(r() * 4 - 2))), d = 0.16 + r() * 0.3; q.push([t, d, S[i], S[j], 0.6 + r() * 0.4, 6, 0.006]); t += d * (0.85 + r() * 0.5); i = j; } return whistle(q, 0.05); },
  /** White-cheeked barbet: a long run of kut-roo, kut-roo */
  barbet(seed) { const r = rng(seed), f = 1180 + r() * 120, q = []; for (let k = 0; k < 7; k++) { const t = k * 0.44; q.push([t, 0.07, f * 0.94, f, 0.6], [t + 0.11, 0.2, f * 1.08, f * 0.98, 1, 28, 0.02]); } return whistle(q, 0.25); },
  /** Bulbul: a quick cheerful chatter */
  bulbul(seed) { const r = rng(seed), q = []; let t = 0; for (let k = 0; k < 5; k++) { const f = 2100 + r() * 1300, d = 0.05 + r() * 0.08; q.push([t, d, f, f * (0.8 + r() * 0.5), 0.6 + r() * 0.4]); t += d + 0.02 + r() * 0.06; } return whistle(q, 0.3); },
  /** Koel: ku-ooo, rising each time. The sound of a Kerala village morning */
  koel(seed) { const r = rng(seed), q = []; for (let k = 0; k < 5; k++) { const t = k * 0.78, f = 860 * (1 + k * 0.07) + r() * 20; q.push([t, 0.12, f * 0.9, f, 0.5 + k * 0.08], [t + 0.15, 0.36, f * 1.05, f * 1.5, 0.6 + k * 0.1]); } return whistle(q, 0.35); },
  /** Sunbird: thin high notes */
  sunbird(seed) { const r = rng(seed), q = []; for (let k = 0; k < 6; k++) q.push([k * 0.13 + r() * 0.03, 0.05, 6200, 4900 + r() * 500, 0.5 + r() * 0.5]); return whistle(q, 0); },
};

// ---------------------------------------------------------------- one-shots
const ring = (sec, parts, noise, seed = 1) => { // struck object: decaying partials [freq, gain, decay s] plus noise bursts [band freq, q, gain, decay s]
  const n = Math.ceil(sec * RATE), r = rng(seed), y = new Float32Array(n);
  for (const [f, g, d] of parts) { const ph = r() * TAU; for (let i = 0; i < n; i++) y[i] += g * Math.exp(-i / RATE / d) * Math.sin(TAU * f * i / RATE + ph); }
  for (const [f, q, g, d] of noise) { const w = level(filter(white(n, r), f < 200 ? 'low' : 'band', f, q, false), 0.3); for (let i = 0; i < n; i++) y[i] += w[i] * g * Math.exp(-i / RATE / d); }
  return y;
};
export const SHOTS = {
  thud: () => tidy(ring(0.5, [[58, 1, 0.09], [92, 0.6, 0.06], [141, 0.3, 0.04]], [[160, 0.7, 0.9, 0.05], [700, 0.6, 0.25, 0.025]], 11)),
  crunch: () => { const y = ring(0.8, [[214, 0.35, 0.09], [371, 0.3, 0.12], [566, 0.25, 0.1], [893, 0.2, 0.14], [1427, 0.14, 0.1], [2210, 0.08, 0.08]], [[1300, 0.5, 0.9, 0.05], [3000, 0.6, 0.4, 0.09]], 12), r = rng(13); // then bits settling
    for (let k = 0; k < 16; k++) { const t = Math.floor((0.05 + r() * 0.4) * RATE), f = 700 + r() * 3000, g = 0.22 * r(); for (let i = 0; i < 900 && t + i < y.length; i++) y[t + i] += g * Math.exp(-i / 130) * Math.sin(TAU * f * i / RATE); } return tidy(y); },
  scrape: () => { const n = Math.ceil(0.6 * RATE), r = rng(14), y = new Float32Array(n), a = level(filter(white(n, r), 'band', 1900, 2.2, false), 0.3), b = level(filter(white(n, r), 'band', 3300, 5, false), 0.3); let j = 1; for (let i = 0; i < n; i++) { if (i % 260 === 0) j = 0.4 + r() * 0.6; y[i] = (a[i] + 0.7 * b[i]) * j * Math.exp(-i / RATE / 0.17); } return tidy(filter(y, 'low', 6000, 0.7, false)); },
  rattle: () => tidy(ring(0.22, [[310, 0.4, 0.03], [780, 0.3, 0.02], [1650, 0.2, 0.015]], [[900, 0.7, 0.8, 0.03], [120, 0.7, 0.9, 0.04]], 15)),
  clunk: () => tidy(ring(0.14, [[165, 0.7, 0.02], [420, 0.4, 0.014], [1240, 0.15, 0.008]], [[1500, 0.8, 0.35, 0.008]], 16)),
  pop: () => tidy(ring(0.18, [[84, 1, 0.03], [170, 0.5, 0.02]], [[900, 0.6, 0.8, 0.014]], 17)),
  /** The conductor's bell. One ring to stop, two to go */
  bell: () => tidy(ring(1.1, [[1864, 1, 0.3], [1871, 0.6, 0.24], [3790, 0.45, 0.14], [5930, 0.3, 0.07], [8400, 0.16, 0.03]], [[5200, 0.8, 0.5, 0.006]], 18), 0.7, 0.0008, 0.15),
  tap: () => tidy(ring(0.07, [[620, 0.8, 0.012], [1290, 0.3, 0.007]], [[2400, 0.8, 0.35, 0.003]], 19), 0.7, 0.0008, 0.02),
};
// ---------------------------------------------------------------- animals: a voice (buzzing source with gliding pitch) through throat resonances, plus breath
function voice(sec, pitch, amp, formants, { rough = 0.2, breath = 0.2, breathHz = 900, bright = 0.75, seed = 1, peak = 0.8 } = {}) {
  const n = Math.ceil(sec * RATE), r = rng(seed), x = new Float32Array(n), w = level(filter(white(n, r), 'band', breathHz, 0.8, false), 0.3); let ph = 0, j = 0;
  for (let i = 0; i < n; i++) { const u = i / n; if (i % 90 === 0) j += (r() - 0.5 - j * 0.3) * rough; ph += TAU * pitch(u) * (1 + j * 0.25) / RATE; let v = 0, g = 1; for (let h = 1; h <= 12; h++) { v += g * Math.sin(ph * h + h * h * 0.7); g *= bright; } x[i] = (v * (1 + j) + w[i] * breath * 6) * amp(u); }
  const y = new Float32Array(n); for (const [f, q, g] of formants) add(y, filter(x, 'band', f, q, false), g); return tidy(y, peak, 0.004, 0.06);
}
const swell = (a, b) => (u) => Math.min(1, u / a) * Math.min(1, (1 - u) / b), bump = (u, c, w) => Math.exp(-(((u - c) / w) ** 2));
export const CALLS = {
  elephant: () => voice(1.9, (u) => 330 + 190 * bump(u, 0.3, 0.22) + 60 * bump(u, 0.7, 0.12) + 14 * Math.sin(u * 210), swell(0.08, 0.35), [[620, 1.6, 1], [1250, 2, 1], [2300, 2, 0.8], [3400, 2, 0.4]], { rough: 0.55, breath: 0.5, breathHz: 2100, bright: 0.9, seed: 91 }),
  tiger: () => voice(1.8, (u) => 72 + 46 * bump(u, 0.32, 0.2) - 14 * u, (u) => swell(0.12, 0.6)(u) * (0.75 + 0.25 * Math.sin(u * 170)), [[170, 1.4, 1.1], [420, 1.6, 1], [820, 1.8, 0.6], [1700, 1.4, 0.25]], { rough: 1.1, breath: 0.7, breathHz: 520, bright: 0.86, seed: 92 }),
  gaur: () => voice(1.2, (u) => 92 + 24 * bump(u, 0.4, 0.3), swell(0.15, 0.4), [[180, 1.6, 1], [430, 2, 0.7], [900, 2, 0.25]], { rough: 0.5, breath: 0.6, breathHz: 700, seed: 93 }),
  cow: () => voice(1.5, (u) => 135 + 50 * bump(u, 0.55, 0.3), swell(0.15, 0.3), [[240, 2.2, 1], [560, 2.6, 0.9], [1150, 2, 0.4]], { rough: 0.25, breath: 0.15, bright: 0.82, seed: 94 }),
  deer: () => voice(0.24, (u) => 1150 - 420 * u, swell(0.08, 0.6), [[1100, 1.6, 1], [2300, 2, 0.5]], { rough: 0.5, breath: 0.4, breathHz: 1900, seed: 95 }),
  boar: () => voice(0.75, (u) => 78 + 40 * bump(u % 0.34, 0.12, 0.08), (u) => Math.abs(Math.sin(u * Math.PI * 3)) ** 0.6 * (1 - u * 0.3), [[260, 1.6, 1], [640, 1.8, 0.8], [1500, 1.4, 0.4]], { rough: 1.3, breath: 1, breathHz: 800, seed: 96 }),
  peacock: () => voice(1.0, (u) => (u < 0.42 ? 620 + 460 * u / 0.42 : 1180 - 420 * ((u - 0.42) / 0.58) ** 1.5), (u) => swell(0.06, 0.3)(u) * (1 - 0.5 * bump(u, 0.42, 0.03)), [[1050, 1.8, 1], [2100, 2, 0.8], [3300, 2, 0.4]], { rough: 0.2, breath: 0.12, bright: 0.85, seed: 97 }),
  tahr: () => voice(0.5, (u) => 2300 - 700 * u, swell(0.05, 0.5), [[2100, 2, 1], [3600, 2, 0.4]], { rough: 0.15, breath: 0.6, breathHz: 2600, bright: 0.4, seed: 98 }),
  /** Boost: a rush of air that opens up and falls away */
  rush: () => { const n = Math.ceil(1.1 * RATE), r = rng(99), a = level(filter(white(n, r), 'band', 520, 0.8, false), 0.3), b = level(filter(white(n, r), 'band', 1700, 1.1, false), 0.3), y = new Float32Array(n); for (let i = 0; i < n; i++) { const u = i / n; y[i] = a[i] * bump(u, 0.22, 0.2) + b[i] * bump(u, 0.34, 0.17) * 0.8; } return tidy(y, 0.8, 0.02, 0.2); },
  /** Two-tone ambulance siren, one round */
  siren: () => { const n = Math.ceil(1.3 * RATE), y = new Float32Array(n); let ph = 0; for (let i = 0; i < n; i++) { const u = i / n, f = 720 + 480 * Math.sin(Math.PI * u) ** 1.4; ph += TAU * f / RATE; y[i] = Math.tanh(1.7 * Math.sin(ph) + 0.5 * Math.sin(2 * ph)); } return tidy(filter(y, 'low', 2600, 0.7, false), 0.6, 0.02, 0.03); },
};

/** Tyre squeal: three unsteady partials and torn rubber noise */
export function squealLoop(sec = 2, seed = 21) {
  const n = Math.round(sec * RATE), r = rng(seed), y = new Float32Array(n), P = [[790, 1, 7, 0.05], [1212, 0.6, 11, 0.04], [1630, 0.32, 5, 0.06]];
  for (const [f, g, k, d] of P) { const c = Math.round(f * sec), a = r() * TAU; for (let i = 0; i < n; i++) { const p = i / n * TAU; y[i] += g * Math.sin(p * c + d * 60 * Math.sin(p * k + a) * 0.6 + 1.8 * Math.sin(p * 23 + a)); } }
  level(y, 0.12); return { data: level(add(y, level(filter(white(n, r), 'band', 1300, 0.9), 0.12)), 0.2) };
}
/** A car horn heard on the road: two reeds a third apart */
export function carHornLoop() {
  const n = RATE, y = new Float32Array(n); for (const f of [420, 520]) for (let h = 1; h < 9; h++) for (let i = 0; i < n; i++) y[i] += Math.sin(TAU * f * h * i / RATE + h * h) / (h * 0.8 + (h % 2 ? 0 : 0.8)); return { data: level(y, 0.2) };
}
/** Echo of a wide valley: sparse early returns, then a soft dark tail. Two channels. */
export function valleyEcho(sec = 1.8) {
  return [31, 32].map((seed) => { const r = rng(seed), n = Math.floor(sec * RATE); let w = white(n, r); w = filter(w, 'low', 2600, 0.6, false); const y = new Float32Array(n);
    for (let i = 0; i < n; i++) { const t = i / RATE; y[i] = w[i] * Math.min(1, t / 0.05) * Math.exp(-t / 0.38) * 0.5 * Math.min(1, (n - i) / 2000); } for (let k = 0; k < 9; k++) y[Math.floor((0.05 + r() * 0.5) * RATE)] += (r() - 0.5) * 0.9 * (1 - k / 10);
    let e = 0; for (const v of y) e += v * v; const g = 0.9 / Math.sqrt(e); for (let i = 0; i < n; i++) y[i] *= g; return y; });
}

// ---------------------------------------------------------------- the four player engines and the traffic
// Pipe and body resonances. A layer is a note at one speed; the mixer crossfades between neighbours so the
// resonances stay roughly where they are while the firing rate climbs, as on a real engine.
const BULLET = [[58, 2.4, 1.3], [112, 2.6, 1], [205, 2.2, 0.55], [430, 1.4, 0.28], [980, 1, 0.12]], SPLENDOR = [[118, 2, 0.8], [232, 2.2, 1], [470, 1.8, 0.7], [1050, 1.4, 0.34], [2300, 1, 0.14]],
  PETROL = [[74, 2.2, 1.2], [148, 2.2, 1], [300, 1.8, 0.6], [640, 1.4, 0.32], [1500, 1, 0.14]], DIESEL = [[66, 2, 1], [128, 1.8, 0.9], [262, 1.6, 0.6], [620, 1.1, 0.3], [1500, 0.9, 0.16]];
export const ENGINES = {
  bullet: [{ hz: 8, width: 0.011, body: BULLET, rough: 0.22, tick: 0.11, vary: 0.2, lope: 0.5, sec: 3, seed: 41 }, { hz: 15, width: 0.009, body: BULLET, rough: 0.3, tick: 0.09, vary: 0.15, lope: 0.2, seed: 42 }, { hz: 28, width: 0.007, body: BULLET, rough: 0.38, tick: 0.07, seed: 43 }],
  splendor: [{ hz: 13, width: 0.005, body: SPLENDOR, rough: 0.24, tick: 0.14, tickHz: 3400, vary: 0.13, seed: 51 }, { hz: 27, width: 0.0042, body: SPLENDOR, rough: 0.3, tick: 0.1, tickHz: 3400, seed: 52 }, { hz: 52, width: 0.0034, body: SPLENDOR, rough: 0.36, tick: 0.07, tickHz: 3600, seed: 53 }],
  kaadan: [{ hz: 26, width: 0.0065, body: PETROL, rough: 0.34, tick: 0.12, vary: 0.13, lope: 0.18, seed: 61 }, { hz: 52, width: 0.0052, body: PETROL, rough: 0.4, tick: 0.08, vary: 0.1, seed: 62 }, { hz: 98, width: 0.004, body: PETROL, rough: 0.5, tick: 0.05, seed: 63 }],
  ksrtc: [{ hz: 30, width: 0.006, body: DIESEL, rough: 0.5, tick: 0.3, tickHz: 1700, vary: 0.16, lope: 0.3, seed: 71 }, { hz: 58, width: 0.005, body: DIESEL, rough: 0.5, tick: 0.2, tickHz: 1900, seed: 72 }, { hz: 104, width: 0.004, body: DIESEL, rough: 0.55, tick: 0.14, tickHz: 2100, seed: 73 }],
  car: [{ hz: 62, width: 0.005, body: [[90, 1.6, 1], [190, 1.6, 0.7], [420, 1.2, 0.3]], rough: 0.3, tick: 0.05, seed: 81 }],
  auto: [{ hz: 40, width: 0.003, body: [[170, 2, 0.7], [360, 2.4, 1], [840, 2, 0.6], [1900, 1.4, 0.3]], rough: 0.4, tick: 0.12, vary: 0.25, seed: 82 }],
};
