// Records a run and plays it back: the ghost of your best run and the replays both use this file. Plain numbers, no DOM,
// so the node tests use it too.
//
//   const rec = createRecorder();
//   rec.start({ vehicle: 'bullet', mode: 'climb', dir: 1 });
//   rec.add(t, player);                 every frame while riding, t = ride time in seconds
//   const track = rec.stop();           the finished run. rec.last keeps it until the next start
//   track.at(12.34, out);               the pose at 12.34 s: x y z s speed heading pitch roll lean steer throttle brake
//                                       plus boosting horn crashed reverse
//   track.timeAt(1500);                 when the run first reached 1500 m (for "1.2 s ahead")
//   unpackTrack(packTrack(track));      a compact string to keep, about 110 KB for a ten-minute run
import { lerp, angDiff, clamp } from '../core/noise.js';

export const FIELDS = ['t', 'x', 'y', 'z', 's', 'speed', 'heading', 'pitch', 'roll', 'lean', 'steer', 'throttle', 'brake', 'flags'];
const W = FIELDS.length, HZ = 20, LIMIT = 45 * 60 * HZ; // after 45 minutes it stops adding, so memory stays small
const FLAGS = ['boosting', 'horn', 'crashed', 'reverse'];

/** meta = { vehicle, mode, dir }. data = rows of FIELDS, sorted by t */
export function createTrack(meta, data, n) {
  const row = (i, k) => data[i * W + k], dir = meta.dir || 1; let hint = 0;
  const find = (t) => { // last row at or before t; playing forwards costs nothing
    if (!(hint < n && row(hint, 0) <= t)) hint = 0;
    if (hint + 64 < n && row(hint + 64, 0) < t) { let a = hint, b = n - 1; while (b - a > 1) { const m = (a + b) >> 1; if (row(m, 0) <= t) a = m; else b = m; } hint = a; }
    while (hint + 1 < n && row(hint + 1, 0) <= t) hint++; return hint;
  };
  let reach = null; // furthest point so far, for timeAt
  return {
    ...meta, dir, n, data, duration: n ? row(n - 1, 0) : 0,
    at(t, out = {}) {
      if (!n) return out; const i = find(clamp(t, row(0, 0), row(n - 1, 0))), j = Math.min(n - 1, i + 1), t0 = row(i, 0), span = row(j, 0) - t0;
      const jump = Math.hypot(row(j, 1) - row(i, 1), row(j, 3) - row(i, 3)) > 12; // put back on the road: cut, do not slide
      const f = span > 0 && !jump ? clamp((t - t0) / span, 0, 1) : 0;
      for (let k = 1; k < W - 1; k++) out[FIELDS[k]] = k === 6 ? row(i, 6) + angDiff(row(j, 6), row(i, 6)) * f : lerp(row(i, k), row(j, k), f);
      const b = row(i, W - 1); FLAGS.forEach((name, q) => { out[name] = (b >> q & 1) === 1; }); return out;
    },
    timeAt(s) {
      if (!n) return NaN; if (!reach) { reach = new Float32Array(n); let m = -Infinity; for (let i = 0; i < n; i++) reach[i] = m = Math.max(m, row(i, 4) * dir); }
      const g = s * dir; if (g <= reach[0]) return row(0, 0); if (g > reach[n - 1]) return NaN; let a = 0, b = n - 1; while (b - a > 1) { const m = (a + b) >> 1; if (reach[m] < g) a = m; else b = m; }
      return lerp(row(a, 0), row(b, 0), clamp((g - reach[a]) / Math.max(1e-4, reach[b] - reach[a]), 0, 1));
    },
  };
}

export function createRecorder() {
  let data = new Float32Array(W * 2400), n = 0, next = 0, meta = null, last = null;
  return {
    get last() { return last; }, get on() { return !!meta; },
    start(m) { n = 0; next = 0; meta = { ...m }; last = null; },
    add(t, p) {
      if (!meta || n >= LIMIT || t < next || (n && t <= data[(n - 1) * W])) return; next = t + 0.9 / HZ;
      if ((n + 1) * W > data.length) { const d = new Float32Array(data.length * 2); d.set(data); data = d; }
      let flags = 0; FLAGS.forEach((k, q) => { if (p[k]) flags |= 1 << q; });
      data.set([t, p.x, p.y, p.z, p.s, p.speed, p.heading, p.pitch, p.roll, p.lean || 0, p.steer, p.throttle, p.brake, flags], n++ * W);
    },
    stop() { if (!meta) return last; last = createTrack(meta, data.slice(0, n * W), n); meta = null; return last; },
  };
}

// ---------------------------------------------------------------- keeping a run: 17 bytes, ten times a second
const STEP = 0.1, BYTES = 17, q8 = (v, k) => clamp(Math.round(v * k), -127, 127), q16 = (v, k) => clamp(Math.round(v * k), -32767, 32767);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export function packTrack(track) {
  const n = Math.floor(track.duration / STEP) + 2, buf = new Uint8Array(n * BYTES), v = new DataView(buf.buffer), p = {}; let px = 0, py = 0, pz = 0;
  for (let i = 0, o = 0; i < n; i++, o += BYTES) {
    track.at(Math.min(i * STEP, track.duration), p); const x = Math.round(p.x * 50), y = Math.round(p.y * 50), z = Math.round(p.z * 50); if (!i) { px = x; py = y; pz = z; }
    const dx = clamp(x - px, -32767, 32767), dy = clamp(y - py, -32767, 32767), dz = clamp(z - pz, -32767, 32767); v.setInt16(o, dx); v.setInt16(o + 2, dy); v.setInt16(o + 4, dz); px += dx; py += dy; pz += dz;
    v.setUint16(o + 6, clamp(Math.round(p.s * 8), 0, 65535)); v.setInt16(o + 8, q16(wrap(p.heading), 10000)); v.setInt8(o + 10, q8(p.speed, 2)); v.setInt8(o + 11, q8(p.pitch, 200)); v.setInt8(o + 12, q8(p.roll, 200)); v.setInt8(o + 13, q8(p.lean, 80)); v.setInt8(o + 14, q8(p.steer, 127));
    v.setUint8(o + 15, Math.round(clamp(p.throttle, 0, 1) * 15) << 4 | Math.round(clamp(p.brake, 0, 1) * 15)); let f = 0; FLAGS.forEach((k, q) => { if (p[k]) f |= 1 << q; }); v.setUint8(o + 16, f);
  }
  const a = track.at(0, {}), head = { v: 1, vehicle: track.vehicle, mode: track.mode, dir: track.dir, time: track.duration, n, x: Math.round(a.x * 50), y: Math.round(a.y * 50), z: Math.round(a.z * 50) };
  let s = ''; for (let i = 0; i < buf.length; i += 8192) s += String.fromCharCode(...buf.subarray(i, i + 8192)); return `${JSON.stringify(head)}\n${btoa(s)}`;
}
/** Returns a track, or null if the text is damaged or from another version */
export function unpackTrack(text) {
  try {
    const cut = text.indexOf('\n'), h = JSON.parse(text.slice(0, cut)); if (h.v !== 1) return null; const s = atob(text.slice(cut + 1)); if (!(h.n > 1) || s.length !== h.n * BYTES) return null;
    const buf = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) buf[i] = s.charCodeAt(i); const v = new DataView(buf.buffer), d = new Float32Array(h.n * W); let { x, y, z } = h;
    for (let i = 0, o = 0; i < h.n; i++, o += BYTES) { x += v.getInt16(o); y += v.getInt16(o + 2); z += v.getInt16(o + 4); const pd = v.getUint8(o + 15); d.set([Math.min(i * STEP, h.time), x / 50, y / 50, z / 50, v.getUint16(o + 6) / 8, v.getInt8(o + 10) / 2, v.getInt16(o + 8) / 10000, v.getInt8(o + 11) / 200, v.getInt8(o + 12) / 200, v.getInt8(o + 13) / 80, v.getInt8(o + 14) / 127, (pd >> 4) / 15, (pd & 15) / 15, v.getUint8(o + 16)], i * W); }
    return d.every(Number.isFinite) ? createTrack({ vehicle: h.vehicle, mode: h.mode, dir: h.dir }, d, h.n) : null;
  } catch { return null; }
}
