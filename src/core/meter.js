// Speed numbers for finding stutters: how long frames take, how much is drawn, and how long each step of starting up took.
// Always counting, because it costs next to nothing; only shown with F3, `?debug=1` or "Show speed" in the settings.
const KEEP = 1200; // frames remembered: about 20 seconds

export function createMeter({ clock = () => performance.now() } = {}) {
  const gap = new Float32Array(KEEP), work = new Float32Array(KEEP), pools = new Map(), phases = []; let n = 0, open = null, t0 = 0;
  const m = {
    /** one finished frame: ms since the one before, and ms of that which the game itself was busy */
    frame(ms, busy) { gap[n % KEEP] = ms; work[n % KEEP] = busy; n++; },
    /** forget the frames so far, so a launch or a pause does not count */
    clear() { n = 0; },
    /** 1% low = the frame rate during the slowest hundredth of the frames */
    read() {
      const k = Math.min(n, KEEP); if (!k) return { frames: 0, fps: 0, low1: 0, mid: 0, p99: 0, worst: 0, busy: 0, slow: 0 };
      const s = Array.from(gap.subarray(0, k)).sort((a, b) => a - b), tail = Math.max(1, Math.round(k / 100)), sum = (l) => l.reduce((a, b) => a + b, 0);
      return { frames: n, fps: 1000 * k / sum(s), low1: 1000 * tail / sum(s.slice(-tail)), mid: s[k >> 1], p99: s[Math.max(0, k - 1 - tail)], worst: s[k - 1], busy: sum(Array.from(work.subarray(0, k))) / k, slow: s.filter((x) => x > 50).length };
    },
    /** A pool of reused things shows how full it is: meter.pool('dust', () => [used, size]) */
    pool(name, read) { pools.set(name, read); },
    pools() { const o = {}; for (const [k, f] of pools) try { o[k] = f(); } catch { /* not ready yet */ } return o; },
    /** Starting up: phase('name') ends the step before it and begins this one; phase() ends the last */
    phase(name) { const t = clock(); if (open) phases.push([open, Math.round(t - t0)]); open = name || null; t0 = t; },
    phases,
  };
  return m;
}

/** Rough size in MB of the pictures on the graphics chip, and how many there are. Walks the scene: call it rarely */
export function textureUse(scene, renderer) {
  const seen = new Set(); let bytes = 0;
  const add = (t) => { if (!t?.isTexture || seen.has(t)) return; seen.add(t); const d = t.source?.data, w = d?.width || 0, h = d?.height || 0, one = t.format === 1028 ? 1 : 4; bytes += w * h * (d?.depth || 1) * one * (t.generateMipmaps ? 1.33 : 1); };
  scene.traverse((o) => { for (const m of [o.material].flat()) if (m) { for (const k in m) add(m[k]); for (const k in m.uniforms || {}) add(m.uniforms[k]?.value); for (const k in m.userData?.uniforms || {}) add(m.userData.uniforms[k]?.value); } });
  return { mb: Math.round(bytes / 1048576), count: renderer.info.memory.textures };
}
