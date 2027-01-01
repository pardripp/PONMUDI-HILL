// Can the camera see it? A quick check against hills, rocks and tree trunks, used to choose where the camera stands,
// and an exact one for the finished picture: draw it once more without the animals and see what changed.
const STEP = 16; // numbers per placed copy in nature's lists

export function createSight({ nature, terrain }) {
  const low = nature.plan?.low, trees = nature.plan?.trees || {}, lists = [...(low ? [[low.rock, 0.75, 1.1]] : []), ...Object.values(trees).map((t) => [t, 0.3, 9])]; let near = [];
  return {
    /** Remember what stands within r metres of x, z */
    gather(x, z, r = 26) {
      near = []; for (const [items, wide, high] of lists) { const m = items.m; for (let i = 0, n = items.n * STEP; i < n; i += STEP) { const dx = m[i + 12] - x, dz = m[i + 14] - z; if (Math.abs(dx) > r || Math.abs(dz) > r) continue; near.push({ x: m[i + 12], z: m[i + 14], r: Math.hypot(m[i], m[i + 2]) * wide, top: m[i + 13] + Math.hypot(m[i + 5]) * high }); } } return near.length;
    },
    /** How much stands between c and p: 0 = open. Things that touch the camera count most */
    blocked(c, p) {
      const dx = p.x - c.x, dz = p.z - c.z, L = dx * dx + dz * dz || 1; let n = 0;
      for (let i = 1; i < 12; i++) { const f = i / 12; if (terrain.height(c.x + dx * f, c.z + dz * f) > c.y + (p.y - c.y) * f + 0.3) n++; }
      for (const o of near) { const f = Math.min(1, Math.max(0, ((o.x - c.x) * dx + (o.z - c.z) * dz) / L)); if (f > 0.97 || c.y + (p.y - c.y) * f > o.top) continue; const d = Math.hypot(c.x + dx * f - o.x, c.z + dz * f - o.z); if (d < o.r + 0.15) n += f < 0.15 ? 4 : 2; }
      return n;
    },
  };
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
