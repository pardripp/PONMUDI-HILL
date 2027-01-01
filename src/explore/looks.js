// Colour looks for photos. Each look is a list of CSS filter steps, so the live view is a plain CSS filter. Saving applies the
// same steps to the pixels here, because Safari and some web views have no canvas filter.
export const LOOKS = [
  { id: 'natural', name: 'Natural', steps: [] },
  { id: 'golden', name: 'Golden hour', steps: [['sepia', 0.28], ['saturate', 1.45], ['brightness', 1.05], ['contrast', 1.04]] },
  { id: 'monsoon', name: 'Monsoon', steps: [['saturate', 0.72], ['contrast', 1.12], ['brightness', 0.9]], wash: [70, 120, 150, 0.14] },
  { id: 'vivid', name: 'Vivid', steps: [['saturate', 1.5], ['contrast', 1.1]] },
  { id: 'film', name: 'Old film', steps: [['sepia', 0.55], ['contrast', 0.92], ['brightness', 1.08], ['saturate', 0.85]], wash: [200, 120, 60, 0.07] },
  { id: 'mono', name: 'Black and white', steps: [['saturate', 0], ['contrast', 1.2], ['brightness', 1.04]] },
];
export const cssOf = (look) => look.steps.map(([f, v]) => `${f}(${v})`).join(' ') || 'none';

/** 3 x 4 matrix of one CSS step, as the filter effects standard defines it. Colours are 0..255. */
function matrixOf([f, v]) {
  if (f === 'brightness') return [v, 0, 0, 0, 0, v, 0, 0, 0, 0, v, 0];
  if (f === 'contrast') { const o = 127.5 * (1 - v); return [v, 0, 0, o, 0, v, 0, o, 0, 0, v, o]; }
  if (f === 'saturate') return [0.213 + 0.787 * v, 0.715 - 0.715 * v, 0.072 - 0.072 * v, 0, 0.213 - 0.213 * v, 0.715 + 0.285 * v, 0.072 - 0.072 * v, 0, 0.213 - 0.213 * v, 0.715 - 0.715 * v, 0.072 + 0.928 * v, 0];
  if (f === 'sepia') { const k = 1 - v; return [0.393 + 0.607 * k, 0.769 - 0.769 * k, 0.189 - 0.189 * k, 0, 0.349 - 0.349 * k, 0.686 + 0.314 * k, 0.168 - 0.168 * k, 0, 0.272 - 0.272 * k, 0.534 - 0.534 * k, 0.131 + 0.869 * k, 0]; }
  throw new Error(`unknown step ${f}`);
}
/** Change RGBA pixels in place. Every step clamps to 0..255, as the browser does. */
export function applyLook(px, look) {
  const list = look.steps.map(matrixOf), w = look.wash; if (!list.length && !w) return px;
  const a = w ? w[3] : 0, clip = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);
  for (let i = 0; i < px.length; i += 4) {
    let r = px[i], g = px[i + 1], b = px[i + 2];
    for (const m of list) { const R = m[0] * r + m[1] * g + m[2] * b + m[3], G = m[4] * r + m[5] * g + m[6] * b + m[7], B = m[8] * r + m[9] * g + m[10] * b + m[11]; r = clip(R); g = clip(G); b = clip(B); }
    if (w) { r += (w[0] - r) * a; g += (w[1] - g) * a; b += (w[2] - b) * a; }
    px[i] = r; px[i + 1] = g; px[i + 2] = b;
  }
  return px;
}
