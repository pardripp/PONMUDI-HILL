// People and animals. Each function draws one figure at the kit's origin, facing +z, feet on y = 0. They breathe and sway a little (aFx.sway).
const SKIN = ['#8d5a3c', '#7a4a30', '#a06a48', '#6b4029'], HAIR = '#15110f';
const sw = (k = 1) => (y) => k * Math.min(1, Math.max(0, (y - 0.5) / 1.1)) * 0.55;

/** opt: { wear: 'mundu'|'fold'|'trousers'|'sari', top, bottom, pose: 'stand'|'sit'|'shout'|'pluck'|'talk'|'phone', skin, tall } */
/** Everybody placed beside the road. crowd.js brings the ones near you to life */
export const placed = [];
export function person(K, o = {}) {
  if (person.live) { const e = K.M.elements; placed.push({ x: e[12], y: e[13], z: e[14], yaw: Math.atan2(e[8], e[10]), o }); return; }
  const skin = SKIN[(o.skin ?? 0) % 4], top = o.top ?? '#d8d3c4', bot = o.bottom ?? '#efeadd', wear = o.wear ?? 'mundu', pose = o.pose ?? 'stand', s = sw(), S = o.tall ?? 1, sit = pose === 'sit';
  K.at(0, 0, 0, 0, () => {
    const hip = sit ? 0.5 : 0.92, cloth = { col: bot, sway: s, rough: 0.9 }, tp = { col: top, sway: s, rough: 0.9 }, sk = { col: skin, sway: s, rough: 0.7 };
    if (sit) { // thighs forward, shins down
      for (const x of [-0.1, 0.1]) { K.bar([[x, hip, 0], [x, hip + 0.03, 0.24], [x * 1.05, hip - 0.02, 0.43], [x * 1.05, 0.28, 0.46], [x * 1.05, 0.1, 0.44]], wear === 'trousers' || wear === 'fold' ? [0.1, 0.095, 0.075, 0.058, 0.045] : [0.13, 0.125, 0.11, 0.1, 0.1], { ...cloth, seg: 7 }); K.ball(0.05, x * 1.05, 0.04, 0.5, { ...sk, sz: 2, sy: 0.7, seg: 6, n: 4 }); }
      K.ball(0.17, 0, hip + 0.02, -0.02, { ...cloth, sy: 0.75, seg: 9 });
    } else if (wear === 'trousers') { for (const x of [-0.085, 0.085]) { K.bar([[x, 0.93, 0], [x * 1.1, 0.5, 0.015], [x * 1.15, 0.09, 0]], [0.095, 0.07, 0.052], { ...cloth, seg: 7 }); K.ball(0.05, x * 1.15, 0.045, 0.055, { col: '#2a221d', sz: 2.1, sy: 0.8, seg: 6, n: 4 }); } K.ball(0.155, 0, 0.94, 0, { ...cloth, sz: 0.72, sy: 0.6 }); } else {
      const long = wear !== 'fold', y0 = long ? 0.07 : 0.44; K.lathe([[long ? 0.15 : 0.18, y0], [0.165, 0.55], [0.175, 0.8], [0.15, 1.0]], 12, 0, 0, 0, { ...cloth, sz: 0.78 }); K.lathe([[(long ? 0.151 : 0.181), y0 + 0.004], [(long ? 0.153 : 0.18), y0 + 0.05]], 12, 0, 0, 0, { col: o.border ?? '#c9992f', sway: s, sz: 0.78, rough: 0.5 }); K.bar([[0.02, y0 + 0.02, (long ? 0.15 : 0.18) * 0.78 + 0.004], [0.03, 0.55, 0.132], [0.04, 0.96, 0.121]], [0.01, 0.01, 0.008], { col: o.border ?? '#c9992f', sway: s, seg: 4, rough: 0.5 });
      for (const x of [-0.075, 0.075]) { if (!long) K.bar([[x, 0.5, 0], [x, 0.28, 0.01], [x, 0.08, 0]], [0.06, 0.055, 0.036], { ...sk, seg: 6 }); K.ball(0.045, x, 0.04, 0.05, { col: long ? '#3a2a20' : skin, sz: 2.1, sy: 0.75, seg: 6, n: 4 }); } }
    const lean = pose === 'pluck' ? 0.5 : sit ? 0.08 : 0; // upper body turns about the hip
    K.at(0, hip, 0, 0, () => {
      K.lathe([[0.145, 0], [0.15, 0.14], [0.172, 0.32], [0.178, 0.42], [0.12, 0.51], [0.055, 0.55], [0.05, 0.62]], 12, 0, 0, 0, { ...tp, sz: 0.66, sway: 0.25 });
      if (wear === 'sari') { K.lathe([[0.15, -0.04], [0.158, 0.14], [0.178, 0.33], [0.16, 0.46]], 12, 0, 0, 0, { ...cloth, sz: 0.7, sway: 0.25 }); K.bar([[0.16, 0.44, -0.02], [0.13, 0.36, -0.13], [0.1, 0.05, -0.15], [0.09, -0.35, -0.14]], [0.05, 0.07, 0.08, 0.09], { ...cloth, seg: 5, sway: 0.4 }); }
      if (wear !== 'sari') { K.bar([[-0.075, 0.545, -0.01], [-0.03, 0.525, 0.062], [0, 0.5, 0.083], [0.03, 0.525, 0.062], [0.075, 0.545, -0.01]], [0.012, 0.018, 0.012, 0.018, 0.012], { ...tp, seg: 5, sway: 0.4 }); K.bar([[0, 0.49, 0.092], [0, 0.3, 0.12], [0, 0.03, 0.1]], [0.006, 0.006, 0.006], { col: '#b9b1a0', seg: 4, sway: 0.3 }); }
      K.cyl(0.048, 0.1, 0, 0.53, 0, { ...sk, open: 1, sway: 0.4 }); K.at(0, 0.71, 0.012, (o.look ?? 0), () => { const h2 = { ...sk, sway: 0.5 }, dk = '#1a100c', wm = wear === 'sari', hr = o.grey ? '#97928a' : HAIR, hh = { col: hr, sway: 0.5, rough: 0.95 };
        K.ball(0.088, 0, 0.022, 0, { ...h2, sy: 1.16, sz: 1.08, n: 8, seg: 12 }); K.ball(0.07, 0, -0.045, 0.02, { ...h2, sy: 1.12, n: 6, seg: 10 }); K.ball(0.022, 0, -0.108, 0.062, { ...h2, n: 4, seg: 7 }); K.bar([[0, 0.022, 0.09], [0, -0.022, 0.112]], [0.008, 0.014], { ...h2, seg: 6 });
        for (const x of [-1, 1]) { K.ball(0.019, x * 0.086, -0.004, -0.004, { ...h2, sy: 1.5, n: 4, seg: 6 }); K.ball(0.0145, x * 0.034, 0.012, 0.0845, { col: '#efe9df', sy: 0.62, sz: 0.6, sway: 0.5, n: 4, seg: 8, rough: 0.3 }); K.ball(0.0078, x * 0.034, 0.012, 0.0915, { col: dk, sz: 0.5, sway: 0.5, n: 3, seg: 6, rough: 0.2 }); K.bar([[x * 0.014, 0.036, 0.0945], [x * 0.034, 0.043, 0.092], [x * 0.056, 0.034, 0.079]], [0.003, 0.0048, 0.002], { ...hh, seg: 4 }); }
        K.bar([[-0.026, -0.066, 0.083], [0, -0.066, 0.094], [0.026, -0.066, 0.083]], [0.003, 0.0085, 0.003], { col: wm ? '#9a3a34' : '#6e3229', sway: 0.5, seg: 5, rough: 0.6 }); if (!wm) K.bar([[-0.036, -0.054, 0.079], [0, -0.045, 0.099], [0.036, -0.054, 0.079]], [0.002, 0.0085, 0.002], { ...hh, seg: 5 }); else { K.ball(0.005, 0, 0.044, 0.0975, { col: '#a3141a', sway: 0.5, n: 3, seg: 6 }); K.ball(0.05, 0, -0.012, -0.115, { ...hh, n: 5, seg: 8 }); for (let k = 0; k < 7; k++) { const a = Math.PI * (0.1 + 0.8 * k / 6); K.ball(0.012, Math.cos(a) * 0.05, -0.012 - Math.sin(a) * 0.03, -0.142, { col: '#f6f2e2', sway: 0.5, n: 3, seg: 5 }); } K.bar([[0, -0.05, -0.12], [0, -0.2, -0.13], [0.004, -0.34, -0.125]], [0.026, 0.022, 0.01], { ...hh, seg: 6, sway: 0.45 }); }
        K.at(0, 0.036, -0.02, 0, () => K.ball(0.096, 0, 0, 0, { ...hh, sy: 1.1, n: 8, seg: 12 }), -0.24); if (o.scarf) K.lathe([[0.112, -0.03], [0.118, 0.05], [0.07, 0.13], [0.01, 0.15]], 10, 0, 0, -0.008, { col: o.scarf, sway: 0.5 }); });
      const arm = (x, e, h) => { K.bar([[x * 0.17, 0.43, 0], [x * 0.215, 0.37, 0], e], [0.05, 0.055, 0.043], { ...tp, seg: 6, sway: 0.3 }); K.bar([e, h], [0.038, 0.028], { ...sk, seg: 6, sway: 0.45 }); const d = Math.hypot(h[0] - e[0], h[1] - e[1], h[2] - e[2]) || 1, f = [0, 1, 2].map((q) => (h[q] - e[q]) / d), at = (k, dx = 0) => [h[0] + f[0] * k + dx, h[1] + f[1] * k, h[2] + f[2] * k]; K.bar([h, at(0.045), at(0.085)], [0.028, 0.036, 0.03], { ...sk, sway: 0.5, seg: 7 }); for (let q = -1; q <= 1; q++) K.bar([at(0.075, q * 0.02), at(0.145 - Math.abs(q) * 0.012, q * 0.022)], [0.0115, 0.008], { ...sk, sway: 0.5, seg: 5 }); K.bar([at(0.02, -x * 0.02), at(0.07, -x * 0.045)], [0.012, 0.009], { ...sk, sway: 0.5, seg: 5 }); };
      if (pose === 'shout') { arm(-1, [-0.32, 0.5, 0.1], [-0.12, 0.62, 0.2]); arm(1, [0.32, 0.5, 0.1], [0.12, 0.62, 0.2]); } else if (pose === 'pluck') { arm(-1, [-0.24, 0.16, 0.16], [-0.12, 0.0, 0.36]); arm(1, [0.24, 0.16, 0.16], [0.14, 0.02, 0.38]); } else if (pose === 'talk') { arm(-1, [-0.25, 0.12, 0.03], [-0.13, 0.17, 0.25]); arm(1, [0.24, 0.12, -0.03], [0.21, -0.1, 0.05]); } else if (pose === 'phone') { arm(-1, [-0.24, 0.11, 0], [-0.21, -0.1, 0.05]); arm(1, [0.27, 0.22, 0.06], [0.12, 0.64, 0.06]); } else if (sit) { arm(-1, [-0.25, 0.13, 0.05], [-0.13, 0.05, 0.27]); arm(1, [0.25, 0.13, 0.05], [0.13, 0.05, 0.27]); } else { arm(-1, [-0.235, 0.11, -0.02], [-0.225, -0.12, 0.05]); arm(1, [0.235, 0.11, -0.02], [0.225, -0.12, 0.05]); }
      if (pose === 'pluck') { K.lathe([[0.17, 0], [0.22, 0.2], [0.24, 0.42]], 10, 0, -0.02, -0.3, { tex: 'thatch', col: '#d9b877', sway: 0.25 }); K.ball(0.21, 0, 0.4, -0.3, { col: '#4d7a2c', sy: 0.45, sway: 0.25 }); }
    }, lean);
  }, 0, 0, S);
}

/** Animals standing about: the crowd brings the near ones to life with the same models as the wild herds */
export const grazing = [], beast = (K, species, i, scale = 1) => { if (!person.live) return false; const e = K.M.elements; grazing.push({ x: e[12], y: e[13], z: e[14], yaw: Math.atan2(e[8], e[10]), species, i, scale }); return true; };
export function cow(K, col = '#c9b79c', dark = '#5b4a3a') { if (beast(K, 'cow', grazing.length)) return;
  const o = { col, rough: 0.9 }; K.at(0, 0, 0, 0, () => { // body along z, head towards +z
    K.at(0, 0.95, 0, 0, () => { K.lathe([[0.02, -0.78], [0.2, -0.72], [0.3, -0.5], [0.33, -0.05], [0.32, 0.3], [0.25, 0.6], [0.14, 0.78], [0.02, 0.84]], 12, 0, 0, 0, { ...o, sx: 0.86, sz: 1.08 }); }, Math.PI / 2);
    K.ball(0.15, 0, 1.24, 0.42, { ...o, sy: 0.8 }); K.bar([[0, 1.08, 0.62], [0, 1.18, 0.86], [0, 1.22, 1.04]], [0.2, 0.15, 0.12], { ...o, seg: 9 }); K.bar([[0, 1.27, 1.0], [0, 1.18, 1.2], [0, 1.02, 1.42]], [0.12, 0.115, 0.07], { ...o, seg: 9, sway: 0.2 }); K.ball(0.075, 0, 1.0, 1.43, { col: dark, sway: 0.2 });
    for (const s of [-1, 1]) { K.bar([[s * 0.1, 1.3, 1.03], [s * 0.27, 1.27, 0.99]], [0.05, 0.015], { ...o, sway: 0.5 }); K.bar([[s * 0.07, 1.35, 1.04], [s * 0.15, 1.48, 1.07], [s * 0.13, 1.6, 1.12]], [0.03, 0.02, 0.006], { col: '#4a4038' }); K.ball(0.016, s * 0.105, 1.21, 1.17, { col: '#0c0a08', n: 3, seg: 5, sway: 0.2 }); for (const z of [0.55, -0.6]) K.bar([[s * 0.16, 0.95, z], [s * 0.16, 0.48, z + (z > 0 ? 0.02 : -0.06)], [s * 0.16, 0.05, z]], [0.12, 0.055, 0.05], { ...o, seg: 7 }).cyl(0.06, 0.08, s * 0.16, -0.01, z, { col: dark, seg: 7 }); }
    K.bar([[0, 1.15, -0.8], [0.03, 0.85, -0.92], [0, 0.45, -0.9]], [0.03, 0.018, 0.03], { col: dark, sway: 1 });
  });
}
export function goat(K, col) { if (beast(K, 'goat', grazing.length)) return; K.at(0, 0, 0, 0, () => cow(K, col, '#2b2521'), 0, 0, 0.52); }
export function dog(K, col = '#b98a55') { if (beast(K, 'dog', 0)) return; K.bar([[0, 0.42, -0.3], [0, 0.44, 0], [0, 0.45, 0.24]], [0.09, 0.1, 0.12], { col, seg: 8 }); K.bar([[0, 0.48, 0.24], [0, 0.6, 0.36]], [0.09, 0.07], { col, seg: 7 }); K.ball(0.085, 0, 0.64, 0.4, { col, sway: 0.3 }); K.bar([[0, 0.63, 0.44], [0, 0.6, 0.56]], [0.045, 0.03], { col, sway: 0.3 }); for (const s of [-1, 1]) { K.bar([[s * 0.05, 0.7, 0.38], [s * 0.07, 0.79, 0.37]], [0.03, 0.006], { col: '#6b4a2c', sway: 0.3 }); for (const z of [0.2, -0.26]) K.bar([[s * 0.06, 0.4, z], [s * 0.06, 0.2, z - 0.02], [s * 0.06, 0.01, z]], [0.05, 0.028, 0.025], { col }); } K.bar([[0, 0.48, -0.32], [0, 0.6, -0.43], [0, 0.7, -0.4]], [0.025, 0.02, 0.01], { col, sway: 1.5 }); }
export function hen(K, col = '#8a4526') { K.at(0, 0.2, 0, 0, () => K.ball(0.1, 0, 0, 0, { col, sz: 1.45, sy: 0.95 }), -0.25); K.bar([[0, 0.24, 0.08], [0, 0.35, 0.13]], [0.05, 0.03], { col, sway: 0.4 }); K.ball(0.034, 0, 0.37, 0.145, { col, sway: 0.4 }); K.box(0.012, 0.035, 0.05, 0, 0.395, 0.145, { col: '#b3231c', sway: 0.4 }); K.bar([[0, 0.24, -0.1], [0, 0.36, -0.2]], [0.05, 0.012], { col: '#2a2f26' }); for (const s of [-1, 1]) K.bar([[s * 0.035, 0.12, 0], [s * 0.035, 0, 0.01]], 0.008, { col: '#c99a3a', seg: 4 }); }

/** Nilgiri langur, sitting: glossy black, golden-brown head, long tail hanging down. `tail` = how far it may hang below the seat */
export function langur(K, o = {}) {
  const f = { col: '#1b1816', rough: 0.75 }, s = o.scale ?? 1; K.at(0, 0, 0, 0, () => {
    K.lathe([[0.02, 0], [0.16, 0.04], [0.17, 0.16], [0.13, 0.33], [0.1, 0.44], [0.06, 0.5]], 11, 0, 0, 0, { ...f, sz: 0.95, sway: 0.2 }); K.ball(0.115, 0, 0.58, 0.02, { col: '#7d5a34', sway: 0.5, sy: 1.0 }); K.ball(0.075, 0, 0.565, 0.075, { col: '#14110f', sway: 0.5, sy: 1.1 }); K.ball(0.03, 0, 0.53, 0.14, { col: '#1d1815', sway: 0.5, n: 4, seg: 6 });
    for (const x of [-1, 1]) { K.ball(0.011, x * 0.028, 0.585, 0.143, { col: '#b0813c', n: 3, seg: 5, sway: 0.5, glow: 0.1 }); K.bar([[x * 0.1, 0.12, 0.02], [x * 0.16, 0.26, 0.2], [x * 0.12, 0.03, 0.27]], [0.075, 0.055, 0.03], { ...f, seg: 7 }); K.bar([[x * 0.11, 0.4, 0.03], [x * 0.17, 0.25, 0.14], [x * 0.09, 0.2, 0.26]], [0.045, 0.036, 0.025], { ...f, seg: 6, sway: 0.2 }); }
    const t = o.tail ?? 0.6; K.bar([[0, 0.07, -0.13], [0.03, 0.02, -0.26], [0.05, -t * 0.4, -0.31], [0.02, -t, -0.27]], [0.028, 0.026, 0.024, 0.03], { ...f, sway: 0.6 });
  }, 0, 0, s);
}
/** Asian elephant, 2.6 m at the shoulder. Built from overlapping rounded volumes */
export function elephant(K, o = {}) { if (beast(K, 'elephant', o.calf ? 1 : o.scale ? 2 : 0)) return;
  const g = { col: '#a3978c', rough: 0.95, tex: 'concrete', rep: 1.6 }, s = o.scale ?? 1; K.at(0, 0, 0, 0, () => {
    K.at(0, 1.72, -0.1, 0, () => K.lathe([[0.02, -1.45], [0.45, -1.32], [0.74, -0.85], [0.86, -0.1], [0.8, 0.55], [0.58, 1.05], [0.3, 1.3]], 16, 0, 0, 0, { ...g, sx: 0.9, sz: 1.02 }), Math.PI / 2);
    K.ball(0.62, 0, 2.02, 1.35, { ...g, sy: 1.05, sx: 0.82, sway: 0.4, n: 9, seg: 14 }); for (const x of [-1, 1]) K.ball(0.27, x * 0.2, 2.48, 1.3, { ...g, sway: 0.4 });
    K.bar([[0, 1.95, 1.75], [0, 1.6, 2.08], [0, 1.05, 2.16], [0, 0.55, 2.08], [0, 0.22, 2.2], [0, 0.2, 2.42]], [0.27, 0.2, 0.145, 0.11, 0.09, 0.075], { ...g, seg: 10, sway: 0.9 });
    for (const x of [-1, 1]) { // ears: thin leaf-shaped flaps
      const e = [[0.42, 2.45, 1.15], [0.88, 2.42, 0.86], [1.08, 2.0, 0.72], [0.88, 1.52, 0.82], [0.5, 1.6, 1.12]].map((p) => [p[0] * x, p[1], p[2]]), c = [x * 0.7, 2.02, 1.02]; for (let i = 0; i < 5; i++) { const a = e[i], b = e[(i + 1) % 5]; for (const w of [0, 1]) (w === (x > 0 ? 1 : 0)) ? K.tri(c, a, b, { ...g, sway: 1.6 }) : K.tri(c, b, a, { ...g, sway: 1.6 }); }
      K.ball(0.035, x * 0.44, 2.1, 1.72, { col: '#120d0a', sway: 0.4, n: 4, seg: 6, rough: 0.3 }); if (!o.calf) K.bar([[x * 0.26, 1.72, 1.72], [x * 0.34, 1.35, 2.1], [x * 0.3, 1.25, 2.55]], [0.075, 0.06, 0.02], { col: '#e6dcc2', rough: 0.4, seg: 8, sway: 0.4 });
      for (const z of [0.95, -1.05]) { K.bar([[x * 0.44, 1.5, z], [x * 0.46, 0.8, z + (z > 0 ? 0.03 : 0.1)], [x * 0.46, 0.0, z]], [0.36, 0.25, 0.24], { ...g, seg: 11 }); for (const t of [-0.12, 0, 0.12]) K.ball(0.05, x * 0.46 + t, 0.06, z + 0.21, { col: '#a59a88', n: 4, seg: 6 }); } }
    K.bar([[0, 1.95, -1.5], [0, 1.4, -1.68], [0, 0.95, -1.64]], [0.06, 0.035, 0.05], { ...g, sway: 1.5 });
  }, 0, 0, s);
}
