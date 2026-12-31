// The road. Everything in the game is placed relative to it.
//
//   s    distance along the road in metres (0 .. route.length)
//   off  sideways distance from the centre line in metres; + is RIGHT, - is LEFT
//
// India drives on the left, so the player's lane is off < 0 and oncoming traffic is off > 0.
// Heading h: forward = (sin h, 0, cos h), right = (-cos h, 0, sin h). Curvature k > 0 bends LEFT.
import { clamp, lerp, smoothstep, angDiff } from './noise.js';

const D = Math.PI / 180;

/** [length m, turn deg (+left), grade, tag] */
function segments() {
  const S = [];
  const add = (len, turn, grade, tag = '') => S.push({ len, turn: turn * D, grade, tag });
  // --- State highway SH 45: gentle curves through coconut groves and a village
  add(170, 0, 0.004, 'highway'); add(150, 22, 0.008, 'highway'); add(120, 0, 0.012, 'highway');
  add(170, -38, 0.01, 'highway'); add(200, 0, 0.008, 'village'); add(150, 26, 0.012, 'village');
  add(130, -14, 0.016, 'river'); add(130, 0, 0.012, 'river'); add(90, 14, 0.02, 'river');
  add(110, -10, 0.03, 'checkpost'); add(70, 0, 0.03, 'checkpost');
  // --- 22 hairpins. [leg length, wiggle deg, hairpin radius, hairpin turn deg]
  const H = [
    [150, 16, 14, 172], [120, -12, 13, 170], [175, 20, 14, 174], [135, -14, 14, 168],
    [190, 22, 13, 172], [150, 12, 15, 170], [330, -34, 14, 166],
    [140, 14, 13, 172], [185, -18, 14, 170], [160, 18, 13, 174], [210, -20, 15, 168],
    [360, 38, 14, 168], [150, -14, 13, 172], [125, 12, 13, 170],
    [195, 20, 14, 172], [140, -12, 13, 170], [300, -30, 15, 168],
    [150, 16, 14, 172], [115, 10, 12, 176], [170, -18, 14, 170], [200, 22, 15, 170], [165, -14, 16, 160],
  ];
  let dir = 1;
  H.forEach(([len, wig, r, turn], i) => {
    const g = 0.072 + 0.012 * Math.sin(i * 1.7);
    add(len * 0.2, 0, g, 'climb');
    add(len * 0.2, wig, g, 'climb'); add(len * 0.22, -wig * 1.6, g, 'climb'); add(len * 0.2, wig * 0.6, g, 'climb');
    add(len * 0.18, 0, g, 'climb');
    add((turn * D) * r, turn * dir, 0.035, 'pin' + (i + 1));
    dir = -dir;
  });
  // --- Upper Sanatorium: grass-top ridge and finish
  add(120, 12, 0.06, 'summit'); add(120, -26, 0.045, 'summit'); add(110, 14, 0.03, 'summit'); add(120, 0, 0.004, 'summit'); add(60, 0, 0, 'summit');
  return S;
}

export const PINS = [
  ['Kallar River Bridge', 'കല്ലാർ പാലം'], ['Granite Rock-Cut', 'പാറക്കൂട്ടം'], ['Bamboo Canopy', 'മുളങ്കാട്'],
  ['Kallar Tea Stall', 'കല്ലാർ ചായക്കട'], ['Elephant Corridor', 'ആനത്താര'], ['Sacred Banyan', 'ആൽമരം & കോവിൽ'],
  ['Rubber-Tea Border', 'റബ്ബർ തോട്ടം'], ['Golden Valley View', 'സ്വർണ്ണ താഴ്വര'], ['Mountain Culvert', 'അരുവി & പാലം'],
  ['The Fog Threshold', 'മഞ്ഞു കവാടം'], ['Ponmudi Tea Factory', 'തേയില ഫാക്ടറി'], ["Devil's Elbow Cliff", 'കൊടുങ്കുത്ത്'],
  ['Nilgiri Langur Pass', 'കുരങ്ങൻ കുന്ന്'], ['Pine & Oak Ridge', 'പൈൻ മരങ്ങൾ'], ['Echo Point', 'എക്കോ പോയിന്റ്'],
  ['Horseshoe Incline', 'കുതിരക്കുളമ്പ് വളവ്'], ['Cloud Pass', 'മേഘപ്പാത'], ['Golden Peak', 'ഗോൾഡൻ പീക്ക്'],
  ['Hairpin of Death', 'മരണ വളവ്'], ['Transmission Mast', 'റേഡിയോ ടവർ'], ['Golden Shola Grass', 'മൊട്ടക്കുന്ന്'],
  ['Summit Gate', 'സാനിറ്റോറിയം'],
].map(([name, mal], i) => ({ pin: i + 1, name, mal }));

function build() {
  const segs = segments();
  let n = 0; for (const s of segs) n += Math.round(s.len);
  const N = n + 1;
  const x = new Float32Array(N), y = new Float32Array(N), z = new Float32Array(N), h = new Float32Array(N),
    k = new Float32Array(N), g = new Float32Array(N), half = new Float32Array(N), pin = new Uint8Array(N);
  const rawK = new Float32Array(N), rawG = new Float32Array(N), tag = new Array(N);
  let i = 0;
  for (const s of segs) {
    const m = Math.round(s.len);
    for (let j = 0; j < m; j++, i++) { rawK[i] = s.turn / m; rawG[i] = s.grade; tag[i] = s.tag; if (s.tag.startsWith('pin')) pin[i] = +s.tag.slice(3); }
  }
  tag[N - 1] = 'summit';
  // Box-blur twice = clothoid-like transitions into every bend
  const blur = (src, r) => { let a = src; for (let p = 0; p < 2; p++) { const o = new Float32Array(N); let sum = 0; for (let j = -r; j < N; j++) { if (j + r < N) sum += a[j + r]; if (j - r - 1 >= 0) sum -= a[j - r - 1]; if (j >= 0) o[j] = sum / (2 * r + 1); } a = o; } return a; };
  k.set(blur(rawK, 5)); const gg = blur(rawG, 14);
  let X = 0, Y = 0, Z = 0, A = 90 * D;
  for (i = 0; i < N; i++) {
    x[i] = X; y[i] = Y; z[i] = Z; h[i] = A; g[i] = gg[i];
    half[i] = 3.5 + 1.1 * smoothstep(0.03, 0.065, Math.abs(k[i]));
    const mid = A + k[i] / 2; X += Math.sin(mid); Z += Math.cos(mid); Y += gg[i]; A += k[i];
  }
  half.set(blur(half, 6));
  for (i = 0; i < 14; i++) { half[i] = half[14]; half[N - 1 - i] = half[N - 15]; }
  // Direction the mountain rises at each point, smoothed so terrain has no creases
  const cx = new Float32Array(N), cz = new Float32Array(N), steep = new Float32Array(N);
  const first = pin.findIndex((p) => p > 0), W = 300;
  for (i = 0; i < N; i++) {
    const a = clamp(i - W, 0, N - 1), b = clamp(i + W, 0, N - 1);
    let dx = 0, dz = 0;
    // net travel over a long window, averaged to cancel the zigzag
    for (let q = 0; q <= 60; q += 6) { const a2 = clamp(a - q, 0, N - 1), b2 = clamp(b + q, 0, N - 1); dx += x[b2] - x[a2]; dz += z[b2] - z[a2]; }
    const L = Math.hypot(dx, dz) || 1; cx[i] = dx / L; cz[i] = dz / L;
  }
  for (i = 0; i < N; i++) {
    // On the highway the hill rises gently to the left, toward the mountain
    const t = smoothstep(first - 260, first - 20, i), rx = Math.cos(h[i]), rz = -Math.sin(h[i]);
    let ax = lerp(rx, cx[i], t), az = lerp(rz, cz[i], t); const L = Math.hypot(ax, az) || 1; cx[i] = ax / L; cz[i] = az / L;
    steep[i] = lerp(0.05, 0.4, t);
  }
  const c1 = blur(cx, 90), c2 = blur(cz, 90); for (i = 180; i < N - 180; i++) { const L = Math.hypot(c1[i], c2[i]) || 1; cx[i] = c1[i] / L; cz[i] = c2[i] / L; }
  return { N, x, y, z, h, k, g, half, pin, tag, cx, cz, steep };
}

const R = build();
const LEN = R.N - 1;

// Spatial hash for fast "which bit of road is near me"
const CELL = 16, buckets = new Map(), key = (a, b) => a * 73856093 ^ b * 19349663;
for (let i = 0; i < R.N; i += 2) { const q = key(Math.floor(R.x[i] / CELL), Math.floor(R.z[i] / CELL)); let b = buckets.get(q); if (!b) buckets.set(q, b = []); b.push(i); }

const pinStart = [], pinEnd = [], pinMid = [];
for (let i = 0; i < R.N; i++) { const p = R.pin[i]; if (p) { if (pinStart[p] === undefined) pinStart[p] = i; pinEnd[p] = i; pinMid[p] = (pinStart[p] + i) / 2; } }

const samp = (arr, s) => { s = clamp(s, 0, LEN); const i = Math.min(s | 0, LEN - 1); return arr[i] + (arr[i + 1] - arr[i]) * (s - i); };

export const route = {
  length: LEN, raw: R, pins: PINS, pinStart, pinEnd, pinMid,
  startS: 12, finishS: LEN - 62, laneOff: 1.85,
  headingAt: (s) => samp(R.h, s), curvatureAt: (s) => samp(R.k, s), gradeAt: (s) => samp(R.g, s),
  halfWidthAt: (s) => samp(R.half, s),
  /** tan of the cross slope; surface rises toward off>0 when positive (left bends) */
  bankAt: (s) => clamp(samp(R.k, s) * 1.6, -0.075, 0.075),
  tagAt: (s) => R.tag[clamp(Math.round(s), 0, LEN)],
  /** 0 when not in a hairpin, else 1..22 */
  pinAt: (s) => R.pin[clamp(Math.round(s), 0, LEN)],
  /** number of the next hairpin not yet finished (1..23) */
  nextPin(s) { for (let p = 1; p <= 22; p++) if (s < pinEnd[p]) return p; return 23; },
  /** Climb direction (unit x,z) and typical slope of the mountainside here */
  climbAt: (s) => ({ x: samp(R.cx, s), z: samp(R.cz, s), slope: samp(R.steep, s) }),
  /** +1 if the hillside rises on the right (off>0), -1 if on the left */
  uphillSide(s) { const h = samp(R.h, s); return -Math.cos(h) * samp(R.cx, s) + Math.sin(h) * samp(R.cz, s) >= 0 ? 1 : -1; },
  /** Height of the road surface */
  surfaceY(s, off = 0) { const w = samp(R.half, s); const o = clamp(off, -w - 1.2, w + 1.2); return samp(R.y, s) + o * route.bankAt(s) - 0.012 * Math.abs(o); },
  /** World position of (s, off) on the road surface. Writes into `out` if given. */
  pointAt(s, off = 0, out = {}) {
    const h = samp(R.h, s); out.x = samp(R.x, s) - Math.cos(h) * off; out.z = samp(R.z, s) + Math.sin(h) * off; out.y = route.surfaceY(s, off); out.h = h; return out;
  },
  /** Closest road position to a world point. Pass the previous s as `hint` for moving things (fast, never jumps tiers). Returns null if farther than ~40 m with no hint. */
  nearest(x, z, hint = -1) {
    let best = 1e9, bi = -1;
    if (hint >= 0) {
      const a = Math.max(0, (hint | 0) - 30), b = Math.min(LEN, (hint | 0) + 30);
      for (let i = a; i <= b; i++) { const dx = x - R.x[i], dz = z - R.z[i], d = dx * dx + dz * dz; if (d < best) { best = d; bi = i; } }
    } else {
      const gx = Math.floor(x / CELL), gz = Math.floor(z / CELL);
      for (let ring = 0; ring <= 3; ring++) {
        for (let a = -ring; a <= ring; a++) for (let b = -ring; b <= ring; b++) {
          if (Math.max(Math.abs(a), Math.abs(b)) !== ring) continue;
          const l = buckets.get(key(gx + a, gz + b)); if (!l) continue;
          for (const i of l) { const dx = x - R.x[i], dz = z - R.z[i], d = dx * dx + dz * dz; if (d < best) { best = d; bi = i; } }
        }
        if (bi >= 0 && Math.sqrt(best) <= ring * CELL) break;
      }
      if (bi < 0) return null;
    }
    const sx = Math.sin(R.h[bi]), sz = Math.cos(R.h[bi]), dx = x - R.x[bi], dz = z - R.z[bi];
    const s = clamp(bi + clamp(dx * sx + dz * sz, -2, 2), 0, LEN), hh = samp(R.h, s), px = x - samp(R.x, s), pz = z - samp(R.z, s);
    return { s, off: -Math.cos(hh) * px + Math.sin(hh) * pz, d: Math.hypot(px, pz) };
  },
  /** Fraction of the climb, 0 at the first hairpin, 1 at the finish */
  climbFraction: (s) => clamp((samp(R.y, s) - R.y[pinStart[1]]) / (R.y[LEN] - R.y[pinStart[1]]), 0, 1),
  /** Metres above sea level shown to the player */
  altitudeAt: (s) => Math.round(lerp(95, 1100, samp(R.y, s) / R.y[LEN])),
  angDiff,
  /** The Kallar river passes under the road here; the road is a bridge for s within +-halfSpan */
  river: { s: 1130, halfSpan: 15 },
  onBridge: (s, margin = 0) => Math.abs(s - 1130) < 15 + margin,
};

/** Biome by distance. Blend with zoneBlend() for soft edges. */
export const ZONES = [
  { id: 'highway', from: 0 }, { id: 'village', from: 610 }, { id: 'river', from: 960 }, { id: 'forest', from: 1310 },
  { id: 'tea', from: pinStart[7] - 200 }, { id: 'mist', from: pinStart[12] - 260 }, { id: 'pine', from: pinStart[13] }, { id: 'grassland', from: pinStart[17] - 220 },
  { id: 'summit', from: pinEnd[22] + 20 },
];
export const zoneAt = (s) => { let z = ZONES[0]; for (const q of ZONES) if (s >= q.from) z = q; return z.id; };
