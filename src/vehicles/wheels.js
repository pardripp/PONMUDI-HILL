// Wheels, built around the x axis with the outer face towards +x. Tyres carry a faint tread pattern so rolling can be seen.
import { latheX, tube, rod, cyl, extrude, roundRect, place, rbox, box, ball, detail } from './parts.js';

const TAU = Math.PI * 2;
const spin = (part, a) => place(part, { rot: [a, 0, 0] });
/** Short plain peg for nuts and holes, axis x, outer end closed. */
const peg = (r, h, seg) => latheX([[r, -h / 2], [r, h / 2], [0, h / 2]], seg, { crease: 30 });
const TYRE = '#26262a', TREAD = '#1f1f22';

/** Tyre: R outer radius, r rim radius, w width. round: 0 = truck/car shoulder, 1 = motorcycle crown. */
export function tyre(m, R, r, w, { seg = 40, round = 0, x = 0, blocks = 0 } = {}) {
  const h = w / 2, H = R - r, pr = round && seg <= 24 ? [[r, -h * 0.7], [r + H * 0.45, -h], [R - H * 0.2, -h * 0.75], [R, 0], [R - H * 0.2, h * 0.75], [r + H * 0.45, h], [r, h * 0.7]] : round
    ? [[r, -h * 0.62], [r + H * 0.18, -h * 0.86], [r + H * 0.5, -h], [R - H * 0.26, -h * 0.86], [R - H * 0.08, -h * 0.5], [R, 0], [R - H * 0.08, h * 0.5], [R - H * 0.26, h * 0.86], [r + H * 0.5, h], [r + H * 0.18, h * 0.86], [r, h * 0.62]]
    : seg <= 24 ? [[r, -h * 0.75], [r + H * 0.45, -h], [R - H * 0.12, -h * 0.94], [R, -h * 0.62], [R, h * 0.62], [R - H * 0.12, h * 0.94], [r + H * 0.45, h], [r, h * 0.75]]
    : [[r, -h * 0.7], [r + H * 0.12, -h * 0.9], [r + H * 0.5, -h], [R - H * 0.16, -h * 0.93], [R - H * 0.03, -h * 0.8], [R, -h * 0.55], [R, h * 0.55], [R - H * 0.03, h * 0.8], [R - H * 0.16, h * 0.93], [r + H * 0.5, h], [r + H * 0.12, h * 0.9], [r, h * 0.7]];
  const from = m.p.length / 3; m.ink(TYRE, 'rubber').add(detail(1, () => latheX(pr, seg, { crease: 50 })), { at: [x, 0, 0] });
  m.tint(TREAD, (a, b, c) => (Math.hypot(b, c) > R - H * 0.2 ? 1 : 0), from); m.tint('#5b4a3c', (a, b, c) => { const d = Math.hypot(b, c); return d > R - H * 0.12 ? 0.22 : 0.3 * (d - r) / H; }, from); // road dust
  if (blocks) for (let k = 0; k < blocks; k++) { const a = k / blocks * TAU; for (const s of [-1, 1]) m.ink('#2b2a2b', 'tread').add(box(w * 0.3, 0.011, R * TAU / blocks * 0.62), { at: [x + s * h * 0.42, Math.cos(a + s * 0.5 * TAU / blocks) * (R - 0.002), Math.sin(a + s * 0.5 * TAU / blocks) * (R - 0.002)], rot: [a + s * 0.5 * TAU / blocks, 0, 0] }); }
}

/** Wire-spoked motorcycle wheel. drum: 'drum' | 'disc'. */
export function spokeWheel(m, { R, w, rim = R - w * 0.62, seg = 40, spokes = 36, hub = 0.05, hubW = 0.15, disc = 0, side = 1, chrome = 'chrome' }) {
  tyre(m, R, rim, w, { seg, round: 1, blocks: seg > 30 ? 44 : 0 });
  const h = w * 0.36; m.ink('#d3d5d6', chrome).add(latheX([[rim + 0.004, -h], [rim - 0.004, -h * 1.06], [rim - 0.012, -h * 0.86], [rim - 0.02, -h * 0.4], [rim - 0.022, 0], [rim - 0.02, h * 0.4], [rim - 0.012, h * 0.86], [rim - 0.004, h * 1.06], [rim + 0.004, h]], seg, { crease: 60 }));
  m.ink('#a9abad', 'alloy').add(latheX([[0, -hubW / 2], [hub * 0.5, -hubW / 2], [hub * 0.62, -hubW / 2 + 0.01], [hub, -hubW / 2 + 0.016], [hub, -hubW / 2 + 0.024], [hub * 0.6, -hubW / 2 + 0.034], [hub * 0.55, 0], [hub * 0.6, hubW / 2 - 0.034], [hub, hubW / 2 - 0.024], [hub, hubW / 2 - 0.016], [hub * 0.62, hubW / 2 - 0.01], [hub * 0.5, hubW / 2], [0, hubW / 2]], 18));
  m.ink('#c9cbcc', 'steel'); for (let k = 0; k < spokes; k++) { const s = k % 2 ? 1 : -1, a = k / spokes * TAU, q = a + ((k >> 1) % 2 ? 1 : -1) * 0.42, hr = hub * 0.92; m.add(tube([[s * (hubW / 2 - 0.02), Math.cos(q) * hr, Math.sin(q) * hr], [s * 0.006, Math.cos(a) * (rim - 0.018), Math.sin(a) * (rim - 0.018)]], 0.0019, { rad: 3, caps: false })); }
  if (disc) { m.ink('#b9bbbc', 'steel').add(latheX([[disc * 0.62, -0.003], [disc, -0.003], [disc, 0.003], [disc * 0.62, 0.003]], 32), { at: [side * (hubW / 2 + 0.004), 0, 0] }); m.ink('#6e7072', 'alloy'); for (let k = 0; k < 6; k++) m.add(spin(rod([side * (hubW / 2), hub * 0.7, 0], [side * (hubW / 2 + 0.003), disc * 0.7, 0], 0.007, 5), k / 6 * TAU)); }
  else m.ink('#8f9193', 'cast').add(latheX([[0, 0], [0.072, 0], [0.078, 0.006], [0.078, 0.03], [0, 0.03]], 24), { at: [side > 0 ? hubW / 2 - 0.034 : -hubW / 2 + 0.004, 0, 0] });
}

/** Cast alloy motorcycle / scooter wheel with n curved spokes. */
export function alloyWheel(m, { R, w, rim = R - w * 0.62, seg = 40, n = 5, color = '#2e3033', hub = 0.045, hubW = 0.13, disc = 0, side = 1, split = true, finish = 'alloy' }) {
  tyre(m, R, rim, w, { seg, round: 1, blocks: seg > 30 ? 40 : 0 }); const h = w * 0.36;
  m.ink(color, finish).add(latheX([[rim + 0.004, -h], [rim - 0.006, -h * 1.05], [rim - 0.012, -h * 0.8], [rim - 0.024, -h * 0.3], [rim - 0.024, h * 0.3], [rim - 0.012, h * 0.8], [rim - 0.006, h * 1.05], [rim + 0.004, h]], seg, { crease: 45 }));
  m.add(latheX([[0, -hubW / 2], [hub * 0.8, -hubW / 2], [hub, -hubW / 2 + 0.01], [hub, hubW / 2 - 0.01], [hub * 0.8, hubW / 2], [0, hubW / 2]], 20));
  const ring = [[-1, -0.7], [1, -0.7], [1, 0.7], [-1, 0.7]];
  for (let k = 0; k < n; k++) for (const s of split ? [-1, 1] : [0]) { const a = k / n * TAU, a1 = a + s * 0.2; m.add(tube([[0, Math.cos(a + s * 0.12) * hub * 0.8, Math.sin(a + s * 0.12) * hub * 0.8], [0, Math.cos(a + s * 0.06) * rim * 0.55, Math.sin(a + s * 0.06) * rim * 0.55], [0, Math.cos(a1) * (rim - 0.016), Math.sin(a1) * (rim - 0.016)]], (t) => (split ? 0.011 : 0.02) - 0.002 * t, { n: 3, ring, up: [1, 0, 0], caps: false })); }
  if (disc) m.ink('#b9bbbc', 'steel').add(latheX([[disc * 0.62, -0.003], [disc, -0.003], [disc, 0.003], [disc * 0.62, 0.003]], 28), { at: [side * (hubW / 2 + 0.002), 0, 0] });
}

/** Pressed-steel bus / lorry wheel. dish > 0: hub stands out (front axle); < 0: deep dish (rear duals). */
export function truckWheel(m, { R = 0.5, r = 0.285, w = 0.25, seg = 36, dish = 0.05, color = '#8d8a80', hub = '#7a2a20', x = 0, nuts = 10, face = 1 }) {
  tyre(m, R, r, w, { seg, x, blocks: 0 }); const o = x + w / 2, d = dish > 0 ? o - 0.05 : o - 0.15;
  m.ink('#2a2a2a', 'tread'); if (seg > 24) for (const g of [-0.28, 0, 0.28]) m.add(latheX([[R + 0.0015, -0.006], [R + 0.0015, 0.006]], seg), { at: [x + g * w, 0, 0] });
  if (!face) { m.ink('#4a4844', 'matt').add(latheX([[r + 0.01, 0], [0, 0]], 20), { at: [o - 0.06, 0, 0] }); return; }
  const from = m.p.length / 3;
  m.ink(color, 'enamel').add(latheX([[r + 0.012, o - 0.022], [r + 0.004, o - 0.008], [r - 0.012, o - 0.012], [r - 0.02, o - 0.05], [r - 0.035, Math.min(d + 0.03, o - 0.05)], [r * 0.78, d], [r * 0.55, d + (dish > 0 ? 0.012 : -0.01)], [r * 0.5, d + dish * 0.4]].map((q) => q), seg, { crease: 40 }));
  m.ink('#33312e', 'matt'); const holes = 8; for (let k = 0; k < holes; k++) { const a = (k + 0.5) / holes * TAU; m.add(peg(0.024, 0.006, seg > 24 ? 8 : 5), { at: [d + 0.004, Math.cos(a) * r * 0.77, Math.sin(a) * r * 0.77] }); }
  m.ink(hub, 'enamel').add(latheX([[r * 0.52, d - 0.01], [r * 0.5, d + dish * 0.6 + 0.012], [r * 0.34, d + Math.max(0.02, dish) + 0.012], [r * 0.3, d + Math.max(0.03, dish) + 0.05], [r * 0.2, d + Math.max(0.03, dish) + 0.065], [0, d + Math.max(0.03, dish) + 0.068]], 20, { crease: 30 }));
  m.ink('#6b6862', 'steel'); for (let k = 0; k < nuts; k++) { const a = k / nuts * TAU; m.add(peg(0.011, 0.03, 6), { at: [d + 0.02 + dish * 0.4, Math.cos(a) * r * 0.45, Math.sin(a) * r * 0.45] }); }
  m.tint('#6d4a33', (a, b, c) => 0.35 * Math.min(1, Math.hypot(b, c) / r), from);
}

/** Car wheel: steel with cap, or alloy. */
export function carWheel(m, { R = 0.29, r = 0.185, w = 0.17, seg = 22, style = 'cap', x = 0, color = '#a7a9ab', lugs = 0 }) {
  tyre(m, R, r, w, { seg, x, blocks: lugs }); const o = x + w / 2;
  if (seg > 24) { m.ink('#161617', 'tread'); for (const g of lugs ? [0] : [-0.26, 0, 0.26]) m.add(latheX([[R + 0.0012, -0.005], [R + 0.0012, 0.005]], seg), { at: [x + g * w, 0, 0] }); m.ink('#3a393a', 'rubber').add(latheX([[r + (R - r) * 0.62, 0], [r + (R - r) * 0.58, 0.002], [r + (R - r) * 0.54, 0]], seg), { at: [o + 0.0005, 0, 0] }); m.ink('#9a9b98', 'steel'); for (let k = 0; k < 5; k++) m.add(peg(0.009, 0.014, 6), { at: [o - 0.002, Math.cos(k / 5 * TAU) * r * 0.5, Math.sin(k / 5 * TAU) * r * 0.5] }); m.ink('#1c1c1d', 'rubber').add(rod([o - 0.02, r * 0.84, 0], [o + 0.012, r * 0.82, 0], 0.005, 5)); }
  m.ink('#303133', 'matt').add(latheX([[r, 0], [0, 0]], 14), { at: [o - 0.07, 0, 0] }); if (seg > 24 && (style === 'alloy' || style === 'multi')) { m.ink('#a9abac', 'steel').add(latheX([[r * 0.78, -0.006], [r * 0.78, 0.004], [r * 0.42, 0.004], [r * 0.4, 0.012], [0, 0.012]], seg, { crease: 30 }), { at: [o - 0.06, 0, 0] }); m.ink('#5d5f60', 'steel'); for (let k = 0; k < 18; k++) { const a = k / 18 * TAU, q = r * (k % 2 ? 0.56 : 0.68); m.add(peg(0.005, 0.0015, 5), { at: [o - 0.0555, Math.cos(a) * q, Math.sin(a) * q] }); } } // brake disc behind the spokes
  m.ink(color, style === 'steel' ? 'enamel' : 'alloy').add(latheX([[r + 0.004, o - 0.02], [r, o - 0.006], [r - 0.012, o - 0.01], [r - 0.02, o - 0.04]], seg));
  if (style === 'multi') { const n = seg > 24 ? 12 : 8; for (let k = 0; k < n; k++) for (const q of seg > 24 ? [-0.11, 0.11] : [0]) m.add(rbox(0.014, r - 0.03, 0.014, 0.004), { at: [o - 0.02, Math.cos(k / n * TAU) * r * 0.52, Math.sin(k / n * TAU) * r * 0.52], rot: [k / n * TAU + q, 0, 0] }); m.add(cyl(0.05, 0.03, 12, 0.008), { at: [o - 0.018, 0, 0], rot: [0, 0, -Math.PI / 2] }); }
  else if (style === 'alloy') { for (let k = 0; k < 5; k++) m.add(spin(rbox(0.018, r - 0.03, 0.042, 0.006), 0), { at: [o - 0.022, Math.cos(k / 5 * TAU) * r * 0.52, Math.sin(k / 5 * TAU) * r * 0.52], rot: [k / 5 * TAU, 0, 0] }); m.add(cyl(0.04, 0.03, 12, 0.006), { at: [o - 0.02, 0, 0], rot: [0, 0, -Math.PI / 2] }); }
  else { m.add(latheX([[r - 0.02, o - 0.03], [r * 0.7, o - 0.012], [r * 0.4, o - 0.006], [r * 0.34, o + 0.004], [0, o + 0.008]], 18, { crease: 30 })); m.ink('#2c2d2f', 'matt'); for (let k = 0; k < 8; k++) m.add(rbox(0.004, 0.03, 0.02, 0.002), { at: [o - 0.012, Math.cos(k / 8 * TAU) * r * 0.74, Math.sin(k / 8 * TAU) * r * 0.74], rot: [k / 8 * TAU, 0, 0] }); }
}
export { spin, ball, extrude, roundRect };
