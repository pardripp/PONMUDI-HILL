// Kerala-style picture frames, drawn in code at any size: the live view and the saved photo use the same function.
//   draw(g, W, H, { title, line }) paints over a picture that already fills the canvas.
const FACE = "'Anek Malayalam','Noto Sans Malayalam',system-ui,sans-serif", SHOW = "Shrikhand,'Anek Malayalam',serif", TAU = Math.PI * 2;
const INK = '#1b2a22', COTTON = '#f8f2e2', GOLD = '#c2902f', LIGHT = '#e9c56b', DARK = '#8e6116', BRICK = '#a3391f', GREEN = '#0f4633';
const unit = (W, H) => Math.min(W, H) / 100;

/** Text that shrinks until it fits. Returns the size used. */
function text(g, s, x, y, size, max, { font = FACE, weight = 700, col = INK, align = 'center' } = {}) {
  if (!s) return 0; g.font = `${weight} ${size}px ${font}`; const w = g.measureText(s).width; if (w > max) { size *= max / w; g.font = `${weight} ${size}px ${font}`; }
  g.fillStyle = col; g.textAlign = align; g.textBaseline = 'middle'; g.fillText(s, x, y); return size;
}
/** Calls fn for each of the four sides with the canvas turned so that the side runs along +x and +y points into the picture */
function sides(g, W, H, fn) { for (let i = 0; i < 4; i++) { const L = i % 2 ? H : W; g.save(); g.translate(i === 1 || i === 2 ? W : 0, i > 1 ? H : 0); g.rotate(i * Math.PI / 2); fn(L, i); g.restore(); } }
const poly = (g, pts) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
function ring(g, W, H, d, t, col) { g.fillStyle = col; g.fillRect(d, d, W - 2 * d, t); g.fillRect(d, H - d - t, W - 2 * d, t); g.fillRect(d, d, t, H - 2 * d); g.fillRect(W - d - t, d, t, H - 2 * d); }

/** The gold weave of a kasavu border, h tall, from x to x + w */
function weave(g, x, y, w, h) {
  const n = Math.max(1, Math.round(w / (h * 1.7))), s = w / n; g.fillStyle = GOLD; g.fillRect(x, y, w, h); g.fillStyle = LIGHT; g.fillRect(x, y + h * 0.07, w, h * 0.07); g.fillRect(x, y + h * 0.86, w, h * 0.07);
  for (let i = 0; i < n; i++) { const c = x + (i + 0.5) * s; g.fillStyle = LIGHT; poly(g, [[c, y + h * 0.2], [c + s * 0.22, y + h / 2], [c, y + h * 0.8], [c - s * 0.22, y + h / 2]]); g.fill(); g.fillStyle = DARK; poly(g, [[c, y + h * 0.36], [c + s * 0.09, y + h / 2], [c, y + h * 0.64], [c - s * 0.09, y + h / 2]]); g.fill(); g.fillStyle = LIGHT; for (const q of [-1, 1]) { poly(g, [[c + q * s * 0.5, y + h * 0.3], [c + q * s * 0.38, y + h / 2], [c + q * s * 0.5, y + h * 0.7]]); g.fill(); } }
}

/** White cotton with a woven gold border, like a set-mundu */
function kasavu(g, W, H, t) {
  const u = unit(W, H), m = 2.6 * u, b = 2.7 * u, foot = 11 * u; g.fillStyle = COTTON; g.fillRect(0, 0, W, m + b); g.fillRect(0, 0, m + b, H); g.fillRect(W - m - b, 0, m + b, H); g.fillRect(0, H - foot, W, foot);
  g.strokeStyle = 'rgba(150,120,60,.10)'; g.lineWidth = Math.max(1, u * 0.1); for (let y = H - foot; y < H; y += u * 0.45) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  weave(g, 0, m, W, b); weave(g, 0, H - foot, W, b); for (const x of [m, W - m - b]) { g.save(); g.translate(x + b, m); g.rotate(Math.PI / 2); weave(g, 0, 0, H - foot - m + b, b); g.restore(); }
  const y = H - (foot - b) / 2 + u * 0.2, half = W / 2 - m * 1.6; text(g, 'പൊന്മുടി', m * 1.6, y, 5 * u, half * 0.5, { col: BRICK, align: 'left' }); text(g, [t.title, t.line].filter(Boolean).join('  ·  '), W - m * 1.6, y, 3.3 * u, half * 1.35, { align: 'right', weight: 600 });
}

/** Seen from the veranda of an old house: tiled eaves above, turned wooden pillars, a polished floor */
function tharavadu(g, W, H, t) {
  const u = unit(W, H), eave = 13 * u, foot = 9.5 * u, pw = 5 * u;
  // pillars
  for (const s of [0, 1]) { const x = s ? W - pw : 0, q = g.createLinearGradient(x, 0, x + pw, 0); q.addColorStop(0, '#3a1f10'); q.addColorStop(0.4, '#8c5530'); q.addColorStop(0.62, '#6d3f22'); q.addColorStop(1, '#2c170b'); g.fillStyle = q; g.fillRect(x + pw * 0.14, eave * 0.7, pw * 0.72, H - eave * 0.7 - foot);
    for (const [y, h, k] of [[eave, 2.4, 1.16], [eave + 2.4 * u, 1, 0.9], [eave + 3.4 * u, 1.3, 1.1], [H - foot - 6.5 * u, 1.3, 1.1], [H - foot - 5.2 * u, 5.2, 1.18]]) { const w = pw * 0.86 * k; g.fillStyle = q; g.beginPath(); g.roundRect(x + pw / 2 - w / 2, y, w, h * u, 0.5 * u); g.fill(); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x + pw / 2 - w / 2, y + h * u - 0.25 * u, w, 0.25 * u); } }
  // tiles: rows of half-round ends, darker as they go up under the ridge
  const n = Math.max(12, Math.round(W / (4.1 * u))), s = W / n; for (let r = 0; r < 4; r++) { const y = eave - (3 - r) * 0 - (4 - r) * 3.3 * u + 1.2 * u; for (let i = -1; i <= n; i++) { const x = (i + (r % 2 ? 0.5 : 0)) * s, k = 0.72 + 0.09 * r + 0.07 * (((i * 7 + r * 13) % 5 + 5) % 5) / 4; g.fillStyle = `rgb(${178 * k | 0},${78 * k | 0},${48 * k | 0})`; g.beginPath(); g.moveTo(x, y - 3.4 * u); g.lineTo(x + s, y - 3.4 * u); g.lineTo(x + s, y + 1.3 * u); g.quadraticCurveTo(x + s / 2, y + 3.4 * u, x, y + 1.3 * u); g.fill(); g.strokeStyle = 'rgba(60,18,8,.6)'; g.lineWidth = 0.28 * u; g.stroke(); g.fillStyle = 'rgba(255,200,160,.13)'; g.fillRect(x + s * 0.16, y - 3.4 * u, s * 0.14, 4.6 * u); } }
  // carved board under the eaves
  const by = eave + 0.2 * u; g.fillStyle = '#4c2a15'; g.fillRect(0, by, W, 1.7 * u); g.fillStyle = '#b07a3c'; const c = Math.round(W / (2.4 * u)); for (let i = 0; i < c; i++) { const x = (i + 0.5) * W / c; g.beginPath(); g.moveTo(x - 1.05 * u, by + 1.7 * u); g.lineTo(x, by + 3.1 * u); g.lineTo(x + 1.05 * u, by + 1.7 * u); g.fill(); g.beginPath(); g.arc(x, by + 0.85 * u, 0.42 * u, 0, TAU); g.fill(); }
  // a brass lamp on a chain at each side
  for (const q of [0.14, 0.86]) lamp(g, W * q, by + 1.7 * u, u * 0.95);
  // red oxide floor with the words
  const fl = g.createLinearGradient(0, H - foot, 0, H); fl.addColorStop(0, '#b2452c'); fl.addColorStop(0.18, '#8c2f1c'); fl.addColorStop(1, '#5d1c10'); g.fillStyle = fl; g.fillRect(0, H - foot, W, foot); g.fillStyle = '#2a120a'; g.fillRect(0, H - foot, W, 0.5 * u); g.fillStyle = 'rgba(255,220,190,.25)'; g.fillRect(0, H - foot + 0.5 * u, W, 0.3 * u);
  words(g, W, H - foot / 2 + 0.3 * u, u, t, '#ffe2a6', '#fff4e0');
}
function lamp(g, x, y, u) { // hanging brass lamp with one flame
  g.strokeStyle = '#8e6116'; g.lineWidth = 0.35 * u; g.setLineDash([0.9 * u, 0.5 * u]); g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 8 * u); g.stroke(); g.setLineDash([]);
  const q = g.createRadialGradient(x, y + 10.6 * u, 0, x, y + 10.6 * u, 7 * u); q.addColorStop(0, 'rgba(255,214,120,.75)'); q.addColorStop(1, 'rgba(255,190,80,0)'); g.fillStyle = q; g.fillRect(x - 7 * u, y + 3.6 * u, 14 * u, 14 * u);
  const b = g.createLinearGradient(x - 2.6 * u, 0, x + 2.6 * u, 0); b.addColorStop(0, '#7d5413'); b.addColorStop(0.4, '#f2cf74'); b.addColorStop(1, '#8a5c16'); g.fillStyle = b; g.beginPath(); g.moveTo(x - 2.7 * u, y + 12 * u); g.quadraticCurveTo(x, y + 16.4 * u, x + 2.7 * u, y + 12 * u); g.closePath(); g.fill(); g.fillRect(x - 0.35 * u, y + 8 * u, 0.7 * u, 1.2 * u); g.beginPath(); g.ellipse(x, y + 12 * u, 2.7 * u, 0.55 * u, 0, 0, TAU); g.fillStyle = '#5a3a0c'; g.fill();
  g.fillStyle = '#ffb02e'; g.beginPath(); g.moveTo(x, y + 9 * u); g.quadraticCurveTo(x + 1.1 * u, y + 11.3 * u, x, y + 11.9 * u); g.quadraticCurveTo(x - 1.1 * u, y + 11.3 * u, x, y + 9 * u); g.fill(); g.fillStyle = '#fff3c4'; g.beginPath(); g.ellipse(x, y + 11.2 * u, 0.32 * u, 0.6 * u, 0, 0, TAU); g.fill();
}
/** Two-part caption on one line */
function words(g, W, y, u, t, a, b) {
  const s = [t.title, t.line].filter(Boolean).join('  ·  '); g.font = `800 ${4.4 * u}px ${FACE}`; const w1 = g.measureText('പൊന്മുടി').width; g.font = `600 ${3.2 * u}px ${FACE}`; const w2 = s ? g.measureText(s).width : 0, room = W * 0.84, k = Math.min(1, room / (w1 + w2 + 3 * u)), x = W / 2 - (w1 + w2 + (s ? 3 * u : 0)) * k / 2;
  text(g, 'പൊന്മുടി', x, y, 4.4 * u * k, W, { col: a, align: 'left', weight: 800 }); text(g, s, x + (w1 + 3 * u) * k, y, 3.2 * u * k, W, { col: b, align: 'left', weight: 600 });
}

/** Temple wall painting: ochre, leaf green and soot black, with a running creeper and lotus corners */
function mural(g, W, H, t) {
  const u = unit(W, H), b = 7.4 * u, foot = 7.4 * u; ring(g, W, H, 0, b, '#b5651d'); const q = g.createLinearGradient(0, 0, W, H); q.addColorStop(0, 'rgba(255,220,140,.22)'); q.addColorStop(0.5, 'rgba(120,40,10,.10)'); q.addColorStop(1, 'rgba(70,20,5,.28)'); ring(g, W, H, 0, b, q);
  ring(g, W, H, 0, 1.0 * u, '#3a150b'); ring(g, W, H, 1.0 * u, 0.5 * u, '#f0c04c'); ring(g, W, H, b - 1.5 * u, 0.5 * u, '#f0c04c'); ring(g, W, H, b - 1.0 * u, 1.0 * u, '#3a150b');
  sides(g, W, H, (L, i) => {
    const mid = b / 2, n = Math.max(3, Math.round((L - 2 * b) / (11 * u))), s = (L - 2 * b) / n; if (i === 2) return;
    g.strokeStyle = '#2f4a22'; g.lineWidth = 0.7 * u; g.beginPath(); for (let k = 0; k <= n * 12; k++) { const x = b + k / 12 * s, y = mid + Math.sin(k / 12 * Math.PI) * 1.25 * u; k ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
    for (let k = 0; k < n; k++) { const x = b + (k + 0.5) * s, up = k % 2 ? 1 : -1; flower(g, x, mid - up * 0.55 * u, 1.55 * u, k % 2 ? '#8f1f14' : '#e9b23a', k % 2 ? '#f0c04c' : '#8f1f14'); for (const d of [-1, 1]) leaf(g, x + d * 2.9 * u, mid + up * 0.7 * u * d, 2.3 * u, (d < 0 ? Math.PI : 0) + up * 0.5, '#4f7a34', '#22381a'); }
  });
  // the caption sits in the lower band
  g.fillStyle = '#8f1f14'; g.fillRect(b, H - foot + 1.5 * u, W - 2 * b, foot - 3 * u); words(g, W, H - foot / 2 + 0.2 * u, u * 0.86, t, '#f6cf63', '#fff0d0');
  for (const x of [b / 2, W - b / 2]) for (const y of [b / 2, H - b / 2]) { g.fillStyle = '#3a150b'; g.fillRect(x - b / 2, y - b / 2, b, b); g.fillStyle = '#c8872a'; g.fillRect(x - b / 2 + 0.7 * u, y - b / 2 + 0.7 * u, b - 1.4 * u, b - 1.4 * u); lotus(g, x, y, b * 0.36); }
}
function flower(g, x, y, r, a, b) { g.fillStyle = a; for (let i = 0; i < 8; i++) { const q = i / 8 * TAU; g.beginPath(); g.ellipse(x + Math.cos(q) * r * 0.62, y + Math.sin(q) * r * 0.62, r * 0.46, r * 0.26, q, 0, TAU); g.fill(); } g.fillStyle = b; g.beginPath(); g.arc(x, y, r * 0.34, 0, TAU); g.fill(); }
function leaf(g, x, y, l, a, col, vein) { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = col; g.beginPath(); g.moveTo(-l / 2, 0); g.quadraticCurveTo(0, -l * 0.42, l / 2, 0); g.quadraticCurveTo(0, l * 0.42, -l / 2, 0); g.fill(); g.strokeStyle = vein; g.lineWidth = l * 0.06; g.beginPath(); g.moveTo(-l / 2, 0); g.lineTo(l * 0.4, 0); g.stroke(); g.restore(); }
function lotus(g, x, y, r) { for (const [n, k, c] of [[8, 1, '#8f1f14'], [8, 0.72, '#d9573a'], [6, 0.42, '#f6d98a']]) { g.fillStyle = c; for (let i = 0; i < n; i++) { const a = (i + (k < 1 && k > 0.5 ? 0.5 : 0)) / n * TAU; g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(r * k * 0.5, -r * k * 0.46, r * k, 0); g.quadraticCurveTo(r * k * 0.5, r * k * 0.46, 0, 0); g.fill(); g.restore(); } } g.fillStyle = '#3f6b2c'; g.beginPath(); g.arc(x, y, r * 0.16, 0, TAU); g.fill(); }

/** Onam: flower carpets coming in from the corners, petal by petal */
function pookalam(g, W, H, t) {
  const u = unit(W, H), q = g.createLinearGradient(0, H * 0.72, 0, H); q.addColorStop(0, 'rgba(10,30,20,0)'); q.addColorStop(1, 'rgba(10,30,20,.78)'); g.fillStyle = q; g.fillRect(0, H * 0.72, W, H * 0.28);
  const RINGS = [['#f6b21a', 30], ['#d8401f', 27], ['#fbf3df', 23.6], ['#e0771a', 20.4], ['#7c1d4e', 17], ['#f8d23a', 13.4], ['#2f7a34', 9.8], ['#fbf3df', 6.6], ['#d8401f', 3.8]];
  const big = [[0, 0, 1], [W, H, 1], [W, 0, 0.6], [0, H, 0.6]]; let seed = 5; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const [cx, cy, k] of big) for (const [col, R0] of RINGS) {
    const R = R0 * u * k, wave = R0 === 27 || R0 === 17; g.fillStyle = col; g.beginPath(); for (let i = 0; i <= 96; i++) { const a = i / 96 * TAU, R1 = R * (wave ? 1 + 0.07 * Math.abs(Math.sin(a * 12)) : 1); g.lineTo(cx + Math.cos(a) * R1, cy + Math.sin(a) * R1); } g.fill();
    // loose petals, so it reads as flowers and not as paint
    const n = Math.round(R0 * 9 * k); for (let i = 0; i < n; i++) { const a = r() * TAU, d = R - r() * 3.0 * u * k, x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d, l = (0.5 + r() * 0.5) * u * (0.6 + 0.4 * k); if (x < -l || y < -l || x > W + l || y > H + l) continue; g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,.26)' : 'rgba(60,10,0,.20)'; g.beginPath(); g.ellipse(x, y, l, l * 0.45, r() * 3.1, 0, TAU); g.fill(); }
  }
  for (const [cx, cy, k] of big) if (k === 1) for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, x = cx + Math.cos(a) * 25.3 * u, y = cy + Math.sin(a) * 25.3 * u; flower(g, x, y, 1.7 * u, '#f8d23a', '#a3391f'); }
  const y = H - 7.6 * u, room = W - 2 * 32 * u; text(g, 'പൊന്മുടി', W / 2, y - 3.6 * u, 6 * u, room, { col: '#ffd76a', weight: 800 }); text(g, [t.title, t.line].filter(Boolean).join('  ·  '), W / 2, y + 2 * u, 3.1 * u, room, { col: '#fff6e0', weight: 600 });
}

/** The painted front of a Kerala lorry: bright panels, diamonds, rosettes and hand lettering */
function lorry(g, W, H, t) {
  const u = unit(W, H), b = 6.2 * u, top = 12.5 * u, foot = 10 * u; const grad = (x0, y0, x1, y1, ...c) => { const q = g.createLinearGradient(x0, y0, x1, y1); c.forEach((k, i) => q.addColorStop(i / (c.length - 1), k)); return q; };
  g.fillStyle = grad(0, 0, 0, top, '#c81f1c', '#8f0f12'); g.fillRect(0, 0, W, top); g.fillStyle = grad(0, H - foot, 0, H, '#1c6f45', '#0b4128'); g.fillRect(0, H - foot, W, foot); g.fillStyle = '#123f8c'; g.fillRect(0, top, b, H - top - foot); g.fillRect(W - b, top, b, H - top - foot);
  // diamonds up the sides
  const n = Math.max(3, Math.round((H - top - foot) / (6.6 * u))), s = (H - top - foot) / n; for (const x of [b / 2, W - b / 2]) for (let i = 0; i < n; i++) { const y = top + (i + 0.5) * s; for (const [k, c] of [[1, '#f7c51e'], [0.72, i % 2 ? '#d8281f' : '#1c8a4a'], [0.36, '#fff3cf']]) { g.fillStyle = c; poly(g, [[x, y - s * 0.47 * k], [x + b * 0.4 * k, y], [x, y + s * 0.47 * k], [x - b * 0.4 * k, y]]); g.fill(); } }
  // yellow beading round the picture
  g.strokeStyle = '#f7c51e'; g.lineWidth = 0.9 * u; g.strokeRect(b, top, W - 2 * b, H - top - foot); g.strokeStyle = '#fff3cf'; g.lineWidth = 0.28 * u; g.strokeRect(b + 0.8 * u, top + 0.8 * u, W - 2 * b - 1.6 * u, H - top - foot - 1.6 * u);
  const scallop = (y, d, c) => { const k = Math.round(W / (3.2 * u)), w = W / k; g.fillStyle = c; for (let i = 0; i < k; i++) { g.beginPath(); g.arc((i + 0.5) * w, y, w * 0.42, d > 0 ? 0 : Math.PI, d > 0 ? Math.PI : TAU); g.fill(); } }; scallop(0.2 * u, 1, '#f7c51e'); scallop(H - 0.2 * u, -1, '#f7c51e');
  for (const x of [7.4 * u, W - 7.4 * u]) { lotus(g, x, top / 2 + 0.7 * u, 4.1 * u); lotus(g, x, H - foot / 2 - 0.6 * u, 3.3 * u); }
  const name = (s, y, size, col, edge) => { g.font = `400 ${size}px ${SHOW}`; const room = W - 30 * u, w = g.measureText(s).width; if (w > room) { size *= room / w; g.font = `400 ${size}px ${SHOW}`; } g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.strokeStyle = edge; g.lineWidth = size * 0.16; g.strokeText(s, W / 2 + size * 0.04, y + size * 0.05); g.fillStyle = col; g.fillText(s, W / 2, y); };
  name('Ponmudi', top / 2 + 0.9 * u, 7.4 * u, '#ffe14d', '#3a0507'); text(g, [t.title, t.line].filter(Boolean).join('  ·  ') || 'പൊന്മുടി', W / 2, H - foot / 2 - 0.4 * u, 3.7 * u, W - 27 * u, { col: '#fff3cf', weight: 700 });
}

/** A postcard from the hill, with a stamp and a postmark */
function postcard(g, W, H, t) {
  const u = unit(W, H), m = 3.4 * u, foot = 15 * u; g.fillStyle = '#f6efdc'; g.fillRect(0, 0, W, m); g.fillRect(0, 0, m, H); g.fillRect(W - m, 0, m, H); g.fillRect(0, H - foot, W, foot); g.strokeStyle = 'rgba(60,40,20,.35)'; g.lineWidth = 0.2 * u; g.strokeRect(m, m, W - 2 * m, H - foot - m);
  const y = H - foot / 2, sw = 15 * u, sh = 18.5 * u, sx = W - m - sw - 2.4 * u, sy = H - foot - sh * 0.45, room = sx - m - 12 * u;
  text(g, t.title || 'Ponmudi', m + 1.5 * u, y - 2.4 * u, 7 * u, room, { font: SHOW, weight: 400, col: BRICK, align: 'left' }); text(g, ['പൊന്മുടി', t.line].filter(Boolean).join('  ·  '), m + 1.6 * u, y + 3.7 * u, 3 * u, room, { align: 'left', weight: 600, col: '#4b5348' });
  // stamp with a perforated edge
  g.save(); g.translate(sx, sy); g.rotate(0.045); g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 1.2 * u; g.fillStyle = '#fffaf0'; g.fillRect(0, 0, sw, sh); g.shadowColor = 'transparent'; g.fillStyle = '#f6efdc'; for (let i = 0; i <= 10; i++) for (const [x, yy] of [[i / 10 * sw, 0], [i / 10 * sw, sh]]) { g.beginPath(); g.arc(x, yy, 0.42 * u, 0, TAU); g.fill(); } for (let i = 0; i <= 12; i++) for (const x of [0, sw]) { g.beginPath(); g.arc(x, i / 12 * sh, 0.42 * u, 0, TAU); g.fill(); }
  const a = 1.3 * u, iw = sw - 2 * a, ih = sh - 2 * a; g.beginPath(); g.rect(a, a, iw, ih); g.clip(); const sky = g.createLinearGradient(0, a, 0, a + ih); sky.addColorStop(0, '#f7b733'); sky.addColorStop(1, '#fde7b0'); g.fillStyle = sky; g.fillRect(a, a, iw, ih); g.fillStyle = '#d8401f'; g.beginPath(); g.arc(a + iw * 0.68, a + ih * 0.34, iw * 0.15, 0, TAU); g.fill();
  for (const [c, yy, k] of [['#7fa98c', 0.5, 0.16], ['#3f7a5a', 0.64, 0.12], [GREEN, 0.8, 0.08]]) { g.fillStyle = c; g.beginPath(); g.moveTo(a, a + ih); for (let i = 0; i <= 12; i++) g.lineTo(a + i / 12 * iw, a + ih * (yy - k * Math.sin(i * 0.9 + yy * 9))); g.lineTo(a + iw, a + ih); g.fill(); }
  text(g, 'KERALA', a + iw / 2, a + ih * 0.91, 2.1 * u, iw * 0.8, { col: '#fff3cf', weight: 800 }); g.restore();
  // postmark
  g.save(); g.translate(sx - 1.5 * u, sy + sh * 0.5); g.rotate(-0.2); g.globalAlpha = 0.72; g.strokeStyle = '#2b2b3a'; g.lineWidth = 0.35 * u; for (const r of [5.3, 3.6]) { g.beginPath(); g.arc(0, 0, r * u, 0, TAU); g.stroke(); } text(g, '22', 0, 0.2 * u, 3.5 * u, 6 * u, { col: '#2b2b3a', weight: 800 }); for (let i = -2; i <= 2; i++) { g.beginPath(); for (let k = 0; k <= 10; k++) g.lineTo((5.6 + k * 0.75) * u, (i * 1.5 + 0.45 * Math.sin(k * 1.3)) * u); g.stroke(); } g.restore();
}

export const FRAMES = [
  { id: 'none', name: 'No frame', draw() {} },
  { id: 'kasavu', name: 'Kasavu', draw: kasavu },
  { id: 'tharavadu', name: 'Tharavadu', draw: tharavadu },
  { id: 'mural', name: 'Mural', draw: mural },
  { id: 'pookalam', name: 'Pookalam', draw: pookalam },
  { id: 'lorry', name: 'Lorry art', draw: lorry },
  { id: 'postcard', name: 'Postcard', draw: postcard },
];
export const loadFaces = () => Promise.all(['400 20px Shrikhand', "700 20px 'Anek Malayalam'"].flatMap((f) => [document.fonts?.load(f, 'P'), document.fonts?.load(f, 'പ')])).catch(() => {});
