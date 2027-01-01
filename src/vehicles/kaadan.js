// The Kaadan (കാടൻ, "wild one"): an open hill 4x4 of our own design. Flat-sided steel body, folding windscreen, roll cage,
// bench at the back, everything you would bolt on for a week in the hills. Also runs in traffic with fewer triangles.
import * as THREE from 'three';
import { Mesher, tube, rod, ball, rbox, box, extrude, latheZ, lathe, slab, surf, quad, roundRect, cyl, mirrored, append } from './parts.js';
import { wheelWell } from './shell.js';
import { tyre } from './wheels.js';
import { materials } from './materials.js';
import { smallSheet, SWEEP } from './art.js';
import { assemble, person } from './cars.js';
import { Rider } from './rider.js';
import { inHead } from './bikes.js';
import { Spring, clamp, follow, wobble } from './anim.js';

const PAINT = ['#b8431c', '#2f5d50', '#c9962c', '#e2ddcf', '#34506b'], BLK = '#1f2123';
const WF = 1.22, WR = -1.23, R = 0.4, AR = 0.52, HW = 0.77; // wheel centres, tyre radius, arch radius, half width of the body
const arc = (z, a0, a1, r = AR, n = 12) => Array.from({ length: n + 1 }, (_, k) => { const a = a0 + (a1 - a0) * k / n; return [z + Math.cos(a) * r, R + Math.sin(a) * r]; });
const WHEEL = { c: [-0.37, 1.2, 0.2], r: 0.185, tilt: 1.05 }; // steering wheel

/** Eight-hole steel wheel with a chunky all-terrain tyre, seen from +x. */
function offroadWheel(m, { hi, w = 0.25 }) {
  const seg = hi ? 44 : 18; tyre(m, R, 0.235, w, { seg, blocks: hi ? 26 : 0 });
  if (hi) for (let k = 0; k < 26; k++) { const a = k / 26 * Math.PI * 2; m.ink('#1b1c1d', 'tread'); for (const s of [1, -1]) m.add(rbox(0.05, 0.03, 0.06, 0.008), { at: [s * (w / 2 - 0.012), Math.cos(a) * (R - 0.016), Math.sin(a) * (R - 0.016)], rot: [a, 0, 0] }); }
  const L = (pr) => lathe(pr, hi ? 36 : 16), turn = { rot: [0, 0, -Math.PI / 2] }; m.ink('#2b2d2f', 'enamel').add(L([[0.238, w / 2 - 0.02], [0.225, w / 2 - 0.006], [0.2, w / 2 - 0.03], [0.185, w / 2 - 0.075], [0.09, w / 2 - 0.055], [0.07, w / 2 - 0.02], [0.045, w / 2 - 0.008], [0, w / 2 - 0.005]]), turn);
  for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; m.ink('#0f1011', 'matt').add(cyl(0.022, 0.01, 10, 0.002), { at: [w / 2 - 0.064, Math.cos(a) * 0.145, Math.sin(a) * 0.145], rot: [0, 0, Math.PI / 2] }); } if (hi) for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2; m.ink('#b9bbbb', 'chrome').add(cyl(0.009, 0.02, 6, 0.002), { at: [w / 2 - 0.03, Math.cos(a) * 0.058, Math.sin(a) * 0.058], rot: [0, 0, Math.PI / 2] }); }
  m.ink('#c9962c', 'enamel').add(cyl(0.026, 0.012, 16, 0.003), { at: [w / 2 - 0.004, 0, 0], rot: [0, 0, Math.PI / 2] });
}

function body(color, plate, hi) {
  const m = new Mesher(), art = new Mesher(), glass = new Mesher(), L = { head: new Mesher(), tail: new Mesher(), headHalo: new Mesher(), tailHalo: new Mesher() }, r = smallSheet().r, P = () => m.ink(color, 'paint'), K = (f = 'plastic') => m.ink(BLK, f), both = { both: true };
  const S = { name: 'kaadan', len: 3.95, wid: 1.82, R, wf: WF, wr: WR, track: 0.765, shake: 1.2, cabEye: [-0.37, 1.56, -0.14], makeWheel: (q) => offroadWheel(q, { hi }) };
  // --- engine bay: one crisp block with the front arches cut out, bonnet with a raised centre
  P().add(slab([[0.56, 0.54], ...arc(WF, Math.PI * 0.955, Math.PI * 0.13), [1.76, 0.6], [1.79, 0.68], [1.77, 0.98], [1.7, 1.03], [0.56, 1.115]], 1.5, { bevel: 0.022, seg: 2, crease: 28 }));
  P().add(slab([[0.62, 1.09], [1.62, 1.02], [1.6, 1.06], [0.62, 1.145]], 0.78, { bevel: 0.012 })); K('matt').add(slab([[0.74, 1.12], [1.06, 1.1], [1.06, 1.125], [0.74, 1.15]], 0.34, { bevel: 0.006 })); m.ink('#5e605f', 'steel'); for (const z of [0.72, 1.52]) m.add(rbox(0.05, 0.05, 0.09, 0.012), { at: [0.73, 1.075 - (z - 0.6) * 0.06, z], both: true });
  // --- tub: sides with rear arches, doors half height, tailgate, floor
  P().add(slab([[0.56, 0.5], [0.56, 1.1], [0.47, 1.1], [0.4, 0.94], [-0.34, 0.93], [-0.46, 1.08], [-1.85, 1.08], [-1.85, 0.62], ...arc(WR, Math.PI * 1.13 - Math.PI, Math.PI * 0.965).map((q) => q).reverse(), [-0.62, 0.5]].reverse(), 0.05, { bevel: 0.012, crease: 28 }), { at: [HW - 0.03, 0, 0], both: true });
  P().add(rbox(1.5, 0.52, 0.05, 0.014, 2), { at: [0, 0.83, -1.84] }).add(rbox(1.52, 0.09, 0.09, 0.03, 2), { at: [0, 1.08, 0.56] }); m.ink('#2a2826', 'matt').add(box(1.44, 0.05, 2.36), { at: [0, 0.52, -0.62] }).add(box(1.44, 0.6, 0.04), { at: [0, 0.8, 0.54] }); for (const s of [1, -1]) m.ink('#1c1c1c', 'matt').add(box(0.26, 0.5, 1.05), { at: [s * 0.6, 0.76, WR] });
  K('matt'); for (const [z, y] of [[0.46, 0.75], [-0.44, 0.78]]) m.add(box(0.004, 0.44, 0.008), { at: [HW - 0.002, y, z], both: true }); K().add(rbox(0.025, 0.03, 0.14, 0.01), { at: [HW + 0.005, 0.86, -0.3], both: true });
  // --- black wheel-arch flares, side steps
  for (const z of [WF, WR]) for (const s of [1, -1]) { K().add(surf((u, v) => { const a = Math.PI * (0.09 + 0.86 * v), q = AR + 0.012 + 0.03 * u * (1 - 0.4 * u); return [s * (HW - 0.03 + 0.155 * u), R + Math.sin(a) * q, z + Math.cos(a) * q]; }, 4, hi ? 22 : 10, { thick: 0.022, crease: 40, flip: s < 0 })); wheelWell(m, s, z, R, AR + 0.004, HW - 0.01, 0.42, { seg: hi ? 14 : 8, lipR: 0 }); }
  K('enamel').add(tube([[HW + 0.06, 0.42, 0.62], [HW + 0.08, 0.4, 0.5], [HW + 0.08, 0.4, -0.5], [HW + 0.06, 0.42, -0.62]], 0.032, { n: 14, rad: 10 }), both); for (const z of [0.35, -0.35]) m.add(rod([HW + 0.06, 0.41, z], [0.6, 0.5, z], 0.018, 6), both);
  // --- face: one wide panel with a horizontal mesh between two round lamps (nothing like the famous slotted one)
  K('matt').add(extrude(roundRect(1.36, 0.27, 0.12, 6), 0.04, { bevel: 0.01 }), { at: [0, 0.84, 1.785] }); m.ink('#4d5052', 'enamel'); for (let k = 0; k < 4; k++) m.add(rbox(0.74, 0.012, 0.02, 0.005), { at: [0, 0.755 + k * 0.055, 1.81] }); for (let k = -4; k <= 4; k++) m.add(rbox(0.012, 0.2, 0.014, 0.004), { at: [k * 0.09, 0.838, 1.806] }); art.add(quad([0, 0.838, 1.8245], [0.235, 0, 0], [0, 0.047, 0]), { rect: r.kaadan });
  for (const s of [1, -1]) { m.ink('#c6c8c8', 'chrome').add(latheZ([[0.103, 0], [0.108, 0.02], [0.096, 0.034]], hi ? 30 : 16), { at: [s * 0.525, 0.84, 1.8] }); L.head.ink('#fff', 'lens').add(latheZ([[0.096, 0], [0.066, 0.018], [0, 0.028]], hi ? 28 : 14, { crease: 60 }), { at: [s * 0.525, 0.84, 1.825] }); L.headHalo.add(quad([s * 0.525, 0.84, 1.96], [0.42, 0, 0], [0, 0.42, 0])); m.ink('#d07a1c', 'lens').add(rbox(0.1, 0.045, 0.03, 0.012), { at: [s * 0.84, 0.93, 1.6] });
    L.tail.ink('#fff', 'lens').add(rbox(0.09, 0.19, 0.035, 0.014, 2), { at: [s * 0.665, 0.86, -1.875] }); L.tailHalo.add(quad([s * 0.665, 0.86, -1.97], [-0.24, 0, 0], [0, 0.24, 0])); K().add(rbox(0.12, 0.23, 0.03, 0.014), { at: [s * 0.665, 0.86, -1.862] }); m.ink('#e8e6de', 'lens').add(rbox(0.09, 0.035, 0.03, 0.01), { at: [s * 0.665, 0.735, -1.876] }); }
  // --- steel bumper with winch and tow hooks, skid plate, rear bumper
  K('enamel').add(rbox(1.5, 0.15, 0.13, 0.03, 2), { at: [0, 0.57, 1.87] }).add(tube([[-0.42, 0.63, 1.9], [-0.36, 0.86, 1.9], [0.36, 0.86, 1.9], [0.42, 0.63, 1.9]], 0.024, { n: 16, rad: 10 })).add(rbox(0.34, 0.1, 0.1, 0.02), { at: [0, 0.67, 1.88] }); m.ink('#9a9c9b', 'steel').add(rod([-0.13, 0.67, 1.94], [0.13, 0.67, 1.94], 0.036, 12)).add(slab([[1.55, 0.3], [1.9, 0.5], [1.92, 0.52], [1.55, 0.33]], 0.7)); m.ink('#b8281c', 'enamel').add(tube([[0.5, 0.55, 1.93], [0.5, 0.55, 1.98], [0.5, 0.5, 1.99], [0.5, 0.48, 1.94]], 0.013, { n: 8, rad: 7 }), both);
  K('enamel').add(rbox(1.5, 0.13, 0.1, 0.03, 2), { at: [0, 0.56, -1.9] }).add(rod([-0.5, 0.45, -1.4], [-0.52, 0.42, -1.95], 0.028, 9)).add(rod([0, R, WF - 0.01], [0, R, WF + 0.01], 0.1, 10)); for (const z of [WF, WR]) m.add(rod([-0.7, R, z], [0.7, R, z], 0.05, 8)).add(ball(0.13, 0.12, 0.13, 12, 8), { at: [0.14, R, z] }); m.add(box(0.08, 0.11, 3.5), { at: [0.38, 0.47, 0], both: true });
  // --- windscreen, wipers, mirrors, roll cage with light bar
  P().add(extrude(roundRect(1.48, 0.64, 0.06, 4), 0.045, { holes: [roundRect(1.38, 0.55, 0.05, 4)], bevel: 0.008 }), { at: [0, 1.425, 0.515], rot: [-0.16, 0, 0] }); glass.add(quad([0, 1.425, 0.515], [0.69, 0, 0], [0, 0.272, -0.0439])); K().add(rod([0, 1.13, 0.575], [0.34, 1.23, 0.565], 0.007, 5)).add(rod([-0.4, 1.13, 0.575], [-0.06, 1.23, 0.565], 0.007, 5));
  for (const s of [1, -1]) K().add(tube([[s * 0.745, 1.17, 0.52], [s * 0.88, 1.22, 0.5], [s * 0.9, 1.3, 0.49]], 0.011, { n: 7, rad: 6 })).add(rbox(0.16, 0.2, 0.045, 0.025, 2), { at: [s * 0.92, 1.37, 0.485], rot: [0, s * -0.1, 0] }).ink('#a9b8bf', 'chrome').add(rbox(0.13, 0.165, 0.004, 0.002), { at: [s * 0.92, 1.37, 0.4595], rot: [0, s * -0.1, 0] });
  const bar = (p, n = 14) => K('enamel').add(tube(p, 0.027, { n, rad: hi ? 12 : 6 })); for (const s of [1, -1]) { bar([[s * 0.7, 1.05, 0.44], [s * 0.69, 1.5, 0.4], [s * 0.67, 1.74, 0.28], [s * 0.67, 1.78, 0.1], [s * 0.67, 1.78, -0.75], [s * 0.67, 1.7, -1.05], [s * 0.7, 1.08, -1.7]], 30); bar([[s * 0.71, 1.05, -0.5], [s * 0.67, 1.775, -0.5]], 4); } bar([[-0.67, 1.775, -0.5], [0.67, 1.775, -0.5]], 4); bar([[-0.67, 1.755, 0.2], [0.67, 1.755, 0.2]], 4); bar([[-0.68, 1.45, -1.32], [0.68, 1.45, -1.32]], 4);
  K().add(rbox(0.96, 0.075, 0.07, 0.02, 2), { at: [0, 1.835, 0.24] }); m.ink('#f2ecd8', 'lens'); for (let k = -4; k <= 4; k++) m.add(rbox(0.088, 0.05, 0.012, 0.008), { at: [k * 0.102, 1.835, 0.277] });
  // canvas half-roof rolled out over the front seats
  m.ink('#8a7b55', 'cloth').add(surf((u, v) => { const x = u * 2 - 1; return [x * 0.69, 1.818 - 0.035 * Math.abs(x) ** 4 - 0.02 * Math.sin(v * Math.PI) * (1 - x * x) + 0.004 * Math.sin(v * 40), 0.18 - 0.7 * v]; }, 12, 12, { thick: 0.012, crease: 60 })); if (hi) for (const s of [1, -1]) for (let k = 0; k < 5; k++) m.ink('#5a4c30', 'cloth').add(tube([[s * 0.7, 1.79, 0.08 - k * 0.13], [s * 0.705, 1.76, 0.08 - k * 0.13], [s * 0.67, 1.75, 0.08 - k * 0.13]], 0.007, { rad: 5 }));
  // --- seats, luggage, spare wheel, fuel can, spade, rope
  m.ink('#4a3426', 'leather'); for (const x of [0.37, -0.37]) m.add(rbox(0.5, 0.13, 0.48, 0.05, 3), { at: [x, 0.83, -0.2] }).add(rbox(0.48, 0.58, 0.11, 0.05, 3), { at: [x, 1.14, -0.46], rot: [-0.16, 0, 0] }).add(rbox(0.26, 0.15, 0.09, 0.035, 2), { at: [x, 1.5, -0.53], rot: [-0.12, 0, 0] }); m.add(rbox(1.0, 0.12, 0.4, 0.04, 2), { at: [0, 0.83, -1.05] }).add(rbox(1.0, 0.4, 0.09, 0.04, 2), { at: [0, 1.05, -1.27], rot: [-0.14, 0, 0] });
  m.ink('#3f6a52', 'cloth').add(rbox(0.44, 0.36, 0.3, 0.1, 3), { at: [0.36, 1.05, -1.58], rot: [0, 0.2, 0.05] }).ink('#c98a2c', 'cloth').add(rod([-0.55, 1.1, -1.56], [0.08, 1.12, -1.58], 0.12, 14)).ink('#5b3a22', 'leather'); for (const x of [-0.45, -0.05]) m.add(rod([x - 0.015, 1.1, -1.57], [x + 0.015, 1.1, -1.57], 0.124, 14)); m.ink('#a8271c', 'enamel').add(rbox(0.14, 0.34, 0.26, 0.03, 2), { at: [0.845, 0.9, -0.72] }).ink(BLK, 'plastic').add(rbox(0.02, 0.03, 0.27, 0.005), { at: [0.92, 0.95, -0.72] });
  const sp = new Mesher(); offroadWheel(sp, { hi, w: 0.23 }); m.group({ at: [-0.1, 0.98, -2.0], rot: [0, Math.PI / 2, 0] }, () => { const q = mirrored(sp), M4 = m.base, v = new THREE.Vector3(); for (const [arr, dir] of [[q.p, 0], [q.n, 1]]) for (let k = 0; k < arr.length; k += 3) { v.set(arr[k], arr[k + 1], arr[k + 2]); dir ? v.transformDirection(M4) : v.applyMatrix4(M4); arr[k] = v.x; arr[k + 1] = v.y; arr[k + 2] = v.z; } append(m, q); });
  K('enamel').add(rbox(0.36, 0.2, 0.05, 0.02), { at: [-0.1, 0.94, -1.875] }); m.add(rod([0.62, 1.05, -1.9], [0.62, 1.95, -1.93], 0.004, 4)); // aerial
  m.ink(BLK, 'plastic').add(tube([[0.79, 0.98, 1.05], [0.8, 1.12, 0.9], [0.8, 1.2, 0.62], [0.79, 1.72, 0.5]], 0.034, { n: 16, rad: 10 })).add(rbox(0.1, 0.13, 0.1, 0.03, 2), { at: [0.79, 1.77, 0.5] }); // snorkel
  // plates and lettering
  K().add(rbox(0.46, 0.11, 0.02, 0.006), { at: [0, 0.545, 1.938] }).add(rbox(0.4, 0.105, 0.02, 0.006), { at: [0.36, 0.7, -1.872] }); art.add(quad([0, 0.545, 1.9495], [0.21, 0, 0], [0, 0.046, 0]), { rect: r['w' + plate] }).add(quad([0.36, 0.7, -1.8835], [-0.18, 0, 0], [0, 0.046, 0]), { rect: r['w' + plate] }); for (const s of [1, -1]) art.add(quad([s * (HW + 0.0045), 0.76, 0.02], [0, 0, -s * 0.21], [0, 0.043, 0]), { rect: r.kaadan }).add(quad([s * (HW + 0.0045), 0.66, -0.02], [0, 0, -s * 0.52], [0, 0.05, 0]), { rect: r.stripe });
  if (!hi) { m.ink(BLK, 'plastic').add(box(1.4, 0.2, 0.2), { at: [0, 1.08, 0.42] }); person(m, -0.37, 0.88, -0.2, { shirt: '#6d7f8a', wheel: [1.2, 0.1] }); } person(m, 0.37, 0.88, -0.22, { shirt: hi ? '#b98a3c' : '#a3997c', woman: hi, who: hi ? 'chechi' : null, lod: hi ? 2 : 0, skin: '#9f6b48' });
  m.dirt(0.95, 0.7, '#7a4a30'); return { m, art, glass, L, S, exhaust: [-0.52, 0.42, -1.98], head: [0.525, 0.84, 1.86], tail: [0.665, 0.86, -1.9] };
}

/** What only the driver sees: padded dash, two dials, switches, small brass elephant bell, gear levers. */
function dash() {
  const m = new Mesher(), r = smallSheet().r, art = new Mesher(), C = WHEEL.c;
  m.ink('#2a2622', 'leather').add(slab([[0.54, 0.98], [0.34, 1.0], [0.3, 1.06], [0.31, 1.155], [0.36, 1.18], [0.54, 1.15]], 1.42, { bevel: 0.02, seg: 3 })); m.ink('#b8431c', 'paint').add(rbox(1.34, 0.085, 0.012, 0.005), { at: [0, 1.085, 0.3], rot: [-0.05, 0, 0] });
  m.ink('#1c1d1f', 'matt').add(rbox(0.36, 0.15, 0.1, 0.035, 3), { at: [C[0], 1.195, 0.36], rot: [0.25, 0, 0] }); const n = [0, 0.2474, -0.9689], up = [0, 0.9689, 0.2474], D = (x, s, rect) => { const c = [C[0] + x, 1.2 + n[1] * 0.053, 0.36 + n[2] * 0.053]; art.add(quad(c, [-s, 0, 0], up.map((q) => q * s)), { rect }); return c; }; const c1 = D(0.075, 0.062, r.speedo), c2 = D(-0.075, 0.062, r.revs);
  m.ink('#d9d2bd', 'plastic'); for (let k = 0; k < 5; k++) m.add(rbox(0.03, 0.045, 0.018, 0.006), { at: [0.02 + k * 0.055, 1.085, 0.29] }); m.ink('#c9962c', 'steel').add(rod([0.45, 1.085, 0.296], [0.45, 1.085, 0.28], 0.024, 16)); m.ink('#1c1d1f', 'plastic').add(rbox(0.3, 0.02, 0.02, 0.008), { at: [0.42, 1.14, 0.29] });
  m.ink('#2b2d2f', 'enamel').add(rod([0.02, 0.6, 0.12], [0.0, 0.98, 0.04], 0.012, 8)).add(rod([0.1, 0.6, 0.06], [0.1, 0.86, 0.02], 0.01, 8)).add(rod([C[0], 1.14, 0.3], [C[0], 1.2, 0.2], 0.026, 12)); m.ink('#8f3b20', 'wood').add(ball(0.03, 0.032, 0.03, 14, 9), { at: [0, 1.0, 0.036] }).ink('#1c1d1f', 'plastic').add(ball(0.022, 0.026, 0.022, 12, 8), { at: [0.1, 0.88, 0.02] });
  const w = new Mesher(); w.ink('#232021', 'leather').add(tube(Array.from({ length: 45 }, (_, k) => { const a = k / 44 * Math.PI * 2; return [Math.sin(a) * WHEEL.r, 0, Math.cos(a) * WHEEL.r]; }), 0.0165, { closed: true, rad: 10 })); w.ink('#4a4d4f', 'alloy'); for (const a of [Math.PI, 1.15, -1.15]) w.add(tube([[Math.sin(a) * 0.03, -0.03, Math.cos(a) * 0.03], [Math.sin(a) * (WHEEL.r - 0.005), 0, Math.cos(a) * (WHEEL.r - 0.005)]], 0.011, { rad: 8, flat: [2, 0.6] })); w.ink('#1c1d1f', 'plastic').add(lathe([[0.03, -0.06], [0.05, -0.035], [0.048, -0.02], [0, -0.014]], 24)).ink('#c9962c', 'steel').add(lathe([[0.02, -0.018], [0.018, -0.012], [0, -0.01]], 20));
  const nd = new Mesher(); nd.ink('#e8542c', 'plastic').add(rod([-0.15, 0, 0.02], [0.78, 0, 0.02], 0.035, 5, 0.014)).ink('#1c1e1f', 'plastic').add(cyl(0.1, 0.06, 12, 0.02), { at: [0, 0, 0.03], rot: [Math.PI / 2, 0, 0] });
  const needles = [c1, c2].map((c) => new THREE.Matrix4().makeBasis(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(...up), new THREE.Vector3(...n)).setPosition(c[0] + n[0] * 0.003, c[1] + n[1] * 0.003, c[2] + n[2] * 0.003).scale(new THREE.Vector3(0.056, 0.056, 0.04)));
  const bell = new Mesher(); bell.ink('#7a2a1c', 'cloth').add(rod([0, 0, 0], [0, -0.075, 0], 0.003, 5)).ink('#c99a3a', 'steel').add(lathe([[0.006, -0.07], [0.018, -0.082], [0.022, -0.105], [0.032, -0.125], [0.028, -0.127], [0, -0.1]], 18)).add(ball(0.007, 0.009, 0.007, 8, 6), { at: [0, -0.132, 0] });
  return { m: m.build(), art: art.build(), wheel: w.build(), needle: nd.build(), needles, bell: bell.build() };
}

let D = null;
export function createKaadan(kind, { player = false, seed = 1, ctx = null } = {}) {
  if (!player) { const c = seed % PAINT.length, p = seed % 8; return assemble(`kaadan${c}/${p % 4}`, () => body(PAINT[c], p % 4, false), { seed, soft: 1.15 }); }
  const v = assemble('kaadan-player', () => body(PAINT[0], 2, true), { seed, soft: 1.2, lod: 1 }), M = materials(), root = v.object.children[0]; D ||= dash();
  const mesh = (g, mat, p, shadow = true) => { const o = new THREE.Mesh(g, mat); o.castShadow = shadow; o.receiveShadow = true; p.add(o); return o; }; mesh(D.m, M.uber, root); mesh(D.art, smallSheet().mat, root, false);
  const tilt = new THREE.Group(), wheel = new THREE.Group(); tilt.position.set(...WHEEL.c); tilt.rotation.x = -WHEEL.tilt; root.add(tilt); tilt.add(wheel); mesh(D.wheel, M.uber, wheel); const needles = D.needles.map((m4) => { const h = new THREE.Group(); h.matrixAutoUpdate = false; h.matrix.copy(m4); root.add(h); return mesh(D.needle, M.uber, h, false); }), bell = new THREE.Group(); bell.position.set(0.0, 1.62, 0.42); root.add(bell); mesh(D.bell, M.uber, bell, false);
  const driver = new Rider({ person: 'kaadan', cab: true, shirt: '#4c7f86', pants: '#2f3a4a', skin: '#8d5a3c', split: 2, beard: true }, true), t = driver.t; root.add(driver.root); t.hip.set(-0.37, 0.98, -0.2); t.pelvisPitch = -0.12; t.ankleL.set(-0.27, 0.62, 0.42); t.ankleR.set(-0.48, 0.62, 0.42); t.footPitchL = t.footPitchR = -0.4; t.kneeL.set(0.25, 0.85, 0.5); t.kneeR.set(-0.25, 0.85, 0.5); t.handTilt = 0.15;
  const hub = (s, a, out, axis) => { out.set(Math.cos(a) * WHEEL.r * s, 0, Math.sin(a) * WHEEL.r); axis.set(-Math.sin(a) * s, 0, Math.cos(a)); }, sw = new Spring(1.5, 0.12), sf = new Spring(1.6, 0.14); let steer = 0, look = 0, spd = 0, rev = 0, time = 0; const base = v.update;
  v.update = (dt, vs) => {
    base(dt, vs); dt = Math.min(Math.max(dt || 0, 0), 0.1); time += dt; steer = follow(steer, clamp(vs.steer || 0, -1, 1), 14, dt); const turn = steer * 2.2, grab = 0.75 * Math.tanh(turn / 1.3); wheel.rotation.y = turn; tilt.updateMatrix();
    hub(1, 0.18 - grab, t.gripL, t.axisL); hub(-1, 0.18 + grab, t.gripR, t.axisR); t.gripL.applyMatrix4(tilt.matrix); t.gripR.applyMatrix4(tilt.matrix); t.axisL.transformDirection(tilt.matrix); t.axisR.transformDirection(tilt.matrix); if (t.axisL.x < 0) t.axisL.negate(); if (t.axisR.x < 0) t.axisR.negate();
    const ao = clamp(-(vs.accLon || 0) * 0.008, -0.08, 0.1), al = clamp((vs.accLat || 0) * 0.012, -0.12, 0.12); look = follow(look, steer * 0.5, 5, dt); t.roll = al; t.pitch = 0.05 + ao + 0.04 * Math.abs(grab); t.yaw = -steer * 0.08; t.headYaw = look; t.headRoll = -al * 0.5; t.headPitch = 0.02 + 0.01 * wobble(time); driver.solve(); driver.firstPerson(inHead(ctx, v.object, driver, vs));
    spd = follow(spd, Math.abs(vs.speed || 0) * 3.6, 7, dt); rev = follow(rev, vs.rpm || 0.15, 10, dt); const A = (x) => -(SWEEP.from + (SWEEP.to - SWEEP.from) * clamp(x)) * Math.PI / 180; needles[0].rotation.z = A(spd / 180); needles[1].rotation.z = A(rev * 0.9); bell.rotation.set(clamp(sf.step(-ao * 3, dt, (vs.bump || 0) * 0.3), -0.6, 0.6), 0, clamp(-sw.step(al * 3, dt), -0.7, 0.7));
  };
  v.update(1 / 60, { speed: 0 }); const off = v.dispose; v.dispose = () => { driver.dispose(); off(); }; v.rider = driver; return v;
}
