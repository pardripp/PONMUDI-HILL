// Heads with real faces, shared by riders, drivers and passengers: skull and jaw, eyes with lids, brows, nose, lips,
// ears, and hair in a few South Indian styles (short and side-parted, grey, long plait with jasmine).
import { ball, surf, tube, rbox, hull } from './parts.js';

export const SKINS = ['#8d5a3c', '#7a4a30', '#9f6b48', '#6b4029', '#b07a55'];
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => '#' + [1, 3, 5].map((k) => Math.round(parseInt(a.slice(k, k + 2), 16) * (1 - t) + parseInt(b.slice(k, k + 2), 16) * t).toString(16).padStart(2, '0')).join('');

/** Cap of hair following the skull. low(a) = how far down it reaches (angle from the crown) at direction a (0 = face). */
const cap = (low, R, nu, nv) => surf((u, v) => { const a = -Math.PI + u * Math.PI * 2, t = low(a) * (1 - v) + 0.001; return [Math.sin(t) * Math.sin(a) * R[0], Math.cos(t) * R[1], Math.sin(t) * Math.cos(a) * R[2]]; }, nu, nv, { crease: 70 });

/**
 * Draw a head into mesher m, centred between the ears at `at`, facing +z.
 * lod 2 = close up, 1 = seen through a bus window, 0 = distant traffic
 */
export function face(m, { at = [0, 0, 0], rot = [0, 0, 0], skin = SKINS[0], woman = false, grey = false, moustache = !woman, beard = false, hair = null, lod = 2, jasmine = woman, scale = 1 } = {}) {
  const H = hair || (grey ? '#9b968e' : '#17110e'), dark = mix(skin, '#1b0f0a', 0.42), lip = mix(skin, woman ? '#a8322e' : '#7a2f2a', 0.5), hi = lod > 1, s = hi ? 20 : lod ? 12 : 8, r = hi ? 14 : lod ? 8 : 5;
  m.group({ at, rot, scale }, () => {
    m.ink(skin, 'skin').add(ball(0.0745, 0.094, 0.09, s, r), { at: [0, 0.018, 0] }).add(ball(0.06, 0.076, 0.066, s, r), { at: [0, -0.042, 0.018] });
    if (lod) {
      m.add(ball(0.021, 0.017, 0.016, 8, 6), { at: [0, -0.103, 0.06] }); // chin
      for (const k of [1, -1]) m.add(ball(0.024, 0.022, 0.014, 9, 6), { at: [k * 0.034, -0.024, 0.0655] }).add(ball(0.009, 0.026, 0.017, 8, 6), { at: [k * 0.076, -0.004, -0.004], rot: [0, k * 0.25, 0] }); // cheeks, ears
      m.add(hull([[0.076, 0.026, -0.03, -0.012, 1], [0.096, 0.03, -0.034, -0.012, 1], [0.107, 0.018, -0.03, -0.016, 1]], { n: 4, seg: 8, round: [0, 0.008] })).add(tube([[0, 0.02, 0.083], [0, -0.004, 0.094], [0, -0.022, 0.103]], (t) => 0.0075 + 0.004 * t, { rad: 7 })); // nose
      for (const k of [1, -1]) {
        m.ink('#efe9df', 'lens').add(ball(0.0125, 0.0078, 0.008, 9, 6), { at: [k * 0.029, 0.012, 0.0785], rot: [0, k * 0.22, 0] }).ink('#1c100b', 'lens').add(ball(0.0062, 0.0066, 0.004, 8, 5), { at: [k * 0.0285, 0.0115, 0.0852] });
        m.ink(dark, 'skin').add(tube([[k * 0.0155, 0.0135, 0.0845], [k * 0.029, 0.0215, 0.0868], [k * 0.0435, 0.0125, 0.0785]], 0.0026, { n: 5, rad: 4 })); // upper lid
        m.ink(mix(H, '#000000', 0.1), 'cloth').add(tube([[k * 0.012, 0.034, 0.0855], [k * 0.029, 0.0405, 0.0845], [k * 0.047, 0.033, 0.0725]], (t) => (woman ? 0.0024 : 0.0042) * (1 - 0.5 * t), { n: 5, rad: 4 }));
      }
      m.ink(lip, 'skin').add(tube([[-0.022, -0.061, 0.0745], [0, -0.0575, 0.0855], [0.022, -0.061, 0.0745]], (t) => 0.0052 * Math.sin(Math.PI * (0.12 + 0.76 * t)), { n: 6, rad: 5 })).add(tube([[-0.018, -0.066, 0.075], [0, -0.0685, 0.0845], [0.018, -0.066, 0.075]], (t) => 0.0056 * Math.sin(Math.PI * (0.12 + 0.76 * t)), { n: 6, rad: 5 }));
      if (woman) m.ink('#a3141a', 'cloth').add(ball(0.0042, 0.0042, 0.002, 7, 4), { at: [0, 0.036, 0.089] });
      if (moustache) m.ink(H, 'cloth').add(tube([[-0.031, -0.054, 0.073], [-0.014, -0.0465, 0.0855], [0, -0.0465, 0.0875], [0.014, -0.0465, 0.0855], [0.031, -0.054, 0.073]], (t) => 0.0058 * Math.sin(Math.PI * (0.08 + 0.84 * t)) + 0.0012, { n: 9, rad: 5 }));
      if (beard) m.ink(H, 'cloth').add(surf((u, v) => { const a = -1.35 + 2.7 * u, y = -0.05 - 0.066 * v; return [Math.sin(a) * (0.0635 - 0.02 * v), y, 0.02 + Math.cos(a) * (0.071 - 0.016 * v)]; }, 14, 5, { crease: 80 }));
    }
    // hair: hairline high on the forehead, down to the nape behind
    const line = (a) => 0.98 + 0.98 * ss(0.75, 2.0, Math.abs(a)) + (woman ? 0.1 : -0.12 * Math.exp(-((a - 0.45) ** 2) * 6)), R = woman ? [0.084, 0.108, 0.101] : [0.082, 0.107, 0.099];
    m.ink(H, 'cloth').add(cap(line, R, hi ? 28 : lod ? 18 : 10, hi ? 8 : 5), { at: [0, 0.017, -0.006] });
    if (hi && !woman) for (let k = 0; k < 9; k++) { const a = -0.62 + k * 0.155; m.add(tube([[Math.sin(a) * 0.05 + 0.01, 0.117 - Math.abs(a) * 0.012, 0.02], [Math.sin(a) * 0.066 + 0.006, 0.107 - Math.abs(a) * 0.016, 0.062], [Math.sin(a) * 0.07 - 0.006, 0.083 - Math.abs(a) * 0.012, 0.083]], (t) => 0.013 * (1 - 0.55 * t), { n: 5, rad: 6 })); } // locks combed forward and to the side
    if (woman) {
      m.add(ball(0.04, 0.042, 0.03, 10, 7), { at: [0, -0.02, -0.098] }); if (lod) m.add(tube([[0, -0.03, -0.102], [0, -0.12, -0.112], [0.004, -0.24, -0.108], [0, -0.35, -0.1]], (t) => 0.024 * (1 - 0.55 * t), { n: 12, rad: 7 }));
      if (jasmine) { m.ink('#f6f2e2', 'cloth'); const n = lod ? 11 : 5; for (let k = 0; k < n; k++) { const a = Math.PI * (0.12 + 0.76 * k / (n - 1)); m.add(ball(0.0098, 0.0088, 0.0098, 5, 4), { at: [Math.cos(a) * 0.044, -0.012 - Math.sin(a) * 0.036 + 0.012 * (k % 2), -0.118 + 0.008 * (k % 2)] }); } } // mullappoo
      if (lod) { m.ink('#d9a63c', 'steel'); for (const k of [1, -1]) m.add(ball(0.006, 0.009, 0.006, 6, 5), { at: [k * 0.079, -0.032, 0.0] }); }
    }
  });
}
