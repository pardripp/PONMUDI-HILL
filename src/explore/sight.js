// Can the camera see it? A quick check against hills, rocks, tree trunks and leaves, used to choose where the camera stands,
// and an exact one for the finished picture: draw it once more without the animals and see what changed.
const STEP = 16; // numbers per placed copy in nature's lists
/** Where the leaves of each plant are, at scale 1: [how far out, from this height, to this height]. Trees not named here carry theirs high up */
const LEAVES = { sapling: [1.3, 0.4, 5], banana: [2, 0.8, 4.4], bamboo: [2.6, 1, 10], coconutA: [3.4, 9, 16], coconutB: [3.4, 7, 13], areca: [1.6, 8, 12], shrub: [0.95, 0, 1.2], flower: [0.95, 0, 1.1], taro: [0.6, 0, 0.8], fern: [0.7, 0, 0.5], tall: [0.8, 0, 0.8] }, CROWN = [3, 5, 15];

export function createSight({ nature, terrain }) {
  const low = nature.plan?.low, trees = nature.plan?.trees || {}, lists = [...(low ? [[low.rock, 0.75, 1.1]] : []), ...Object.values(trees).map((t) => [t, 0.3, 9])], leafy = [...Object.entries(trees), ...['shrub', 'flower', 'taro', 'fern', 'tall'].map((k) => [k, low?.[k]])].filter(([, t]) => t?.n).map(([k, t]) => [t, ...(LEAVES[k] || CROWN)]); let near = [], leaves = [];
  return {
    /** Remember what stands within r metres of x, z */
    gather(x, z, r = 26) {
      leaves = []; for (const [items, wide, from, to] of leafy) { const m = items.m; for (let i = 0, n = items.n * STEP; i < n; i += STEP) { if (Math.abs(m[i + 12] - x) > r || Math.abs(m[i + 14] - z) > r) continue; const up = Math.hypot(m[i + 4], m[i + 5], m[i + 6]); leaves.push({ x: m[i + 12], z: m[i + 14], r: Math.hypot(m[i], m[i + 1], m[i + 2]) * wide, low: m[i + 13] + up * from, top: m[i + 13] + up * to }); } }
      near = []; for (const [items, wide, high] of lists) { const m = items.m; for (let i = 0, n = items.n * STEP; i < n; i += STEP) { const dx = m[i + 12] - x, dz = m[i + 14] - z; if (Math.abs(dx) > r || Math.abs(dz) > r) continue; near.push({ x: m[i + 12], z: m[i + 14], r: Math.hypot(m[i], m[i + 2]) * wide, top: m[i + 13] + Math.hypot(m[i + 5]) * high }); } } return near.length;
    },
    /** How much stands between c and p: 0 = open. Things that touch the camera count most */
    blocked(c, p) {
      const dx = p.x - c.x, dz = p.z - c.z, L = dx * dx + dz * dz || 1; let n = 0;
      for (let i = 1; i < 12; i++) { const f = i / 12; if (terrain.height(c.x + dx * f, c.z + dz * f) > c.y + (p.y - c.y) * f + 0.3) n++; }
      for (const o of near) { const f = Math.min(1, Math.max(0, ((o.x - c.x) * dx + (o.z - c.z) * dz) / L)); if (f > 0.97 || c.y + (p.y - c.y) * f > o.top) continue; const d = Math.hypot(c.x + dx * f - o.x, c.z + dz * f - o.z); if (d < o.r + 0.15) n += f < 0.15 ? 4 : 2; }
      for (const o of leaves) { const f = Math.min(1, Math.max(0, ((o.x - c.x) * dx + (o.z - c.z) * dz) / L)), y = c.y + (p.y - c.y) * f; if (f > 0.9 || y > o.top || y < o.low || Math.hypot(c.x + dx * f - o.x, c.z + dz * f - o.z) > o.r) continue; n += f < 0.35 ? 3 : 1; }
      return n;
    },
  };
}

/** Does a vehicle stand between c and p (or right on c)? cars: { x, y, z, heading, hl, hw, hgt } */
export function carBetween(c, p, cars) {
  for (const v of cars) {
    if (!v.active) continue; const s = Math.sin(v.heading ?? v.h), k = Math.cos(v.heading ?? v.h), to = (q) => [(q.x - v.x) * s + (q.z - v.z) * k, (q.x - v.x) * k - (q.z - v.z) * s], a = to(c), b = to(p), R = [(v.hl || 2) + 0.35, (v.hw || 0.9) + 0.35]; let f0 = 0, f1 = 0.96;
    for (const i of [0, 1]) { const d = b[i] - a[i]; if (Math.abs(d) < 1e-6) { if (Math.abs(a[i]) > R[i]) f1 = -1; continue; } const u = (-R[i] - a[i]) / d, w = (R[i] - a[i]) / d; f0 = Math.max(f0, Math.min(u, w)); f1 = Math.min(f1, Math.max(u, w)); }
    if (f0 <= f1 && Math.min(c.y + (p.y - c.y) * f0, c.y + (p.y - c.y) * f1) < v.y + (v.hgt || (v.hl > 3 ? 3.3 : v.hw < 0.6 ? 1.7 : 1.9)) + 0.15) return true;
  }
  return false;
}

/**
 * Keeps the animals of list that really show. a and b are the same picture, with and without them, as RGBA rows of w x h.
 * Each animal: x, y = its middle (-1..1, y up), d = its height as a share of the picture's.
 */
export function showing(list, a, b, w, h, least = 0.1) {
  return list.filter((o) => {
    const cx = (o.x + 1) / 2 * w, cy = (1 - o.y) / 2 * h, r = Math.max(2, o.d * h / 2), x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(w, Math.ceil(cx + r)), y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(h, Math.ceil(cy + r)); let n = 0, all = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = (y * w + x) * 4; all++; if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 30) n++; }
    return all > 0 && n / all > least;
  });
}
