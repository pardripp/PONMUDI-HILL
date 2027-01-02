// What the other vehicles leave in the air: exhaust when they pull, dust when a wheel leaves the tar, and the sparks of a
// machine sliding on its side. All of it goes into the pools of index.js. Nothing here runs on Low.
import { TRAFFIC_KINDS } from '../core/config.js';
import { clamp, smoothstep } from '../core/noise.js';

/** How much black smoke an engine makes: 0 = a clean petrol one, 1 = an old bus. Your vehicle uses it as well */
export const SMOKY = { ksrtc: 1, bus: 1, lorry: 1, tanker: 1, tractor: 0.9, jeep: 0.6, kaadan: 0.55, van: 0.5, ambulance: 0.35, pickup: 0.5, auto: 0.3 };
const DIESEL = [0.085, 0.08, 0.075], PETROL = [0.62, 0.65, 0.7], DUST = [0.50, 0.29, 0.18], GREY = [0.44, 0.40, 0.35], rand = (a, b) => a + Math.random() * (b - a);

export function createRoadLife({ state, route, put, sparks, v3 }) {
  let scrape = 0; const some = (rate, dt) => Math.random() < rate * dt;
  function one(t, d, k, dt) {
    const v = Math.abs(t.speed), fx = Math.sin(t.heading), fz = Math.cos(t.heading), wet = state.env.wet || 0, q = TRAFFIC_KINDS[t.kind], near = 1 - smoothstep(25, 60, d), s = SMOKY[t.kind] || 0, e = t.model?.anchors?.exhaust?.[0];
    const pull = clamp(t.accLon / 1.1, 0, 1); if (e && some((1.2 + (7 + 15 * s) * pull) * k * near, dt)) { v3.copy(e); t.model.object.localToWorld(v3); put(v3.x, v3.y, v3.z, fx * t.speed * 0.5 - fx * rand(0.6, 1.6), rand(0.05, 0.3), fz * t.speed * 0.5 - fz * rand(0.6, 1.6), 0.06 + 0.1 * s, 0.3 + 0.55 * s, s > 0.25 ? DIESEL : PETROL, (0.06 + 0.3 * s * (0.15 + pull)) * rand(0.7, 1.1), rand(0.8, 1.6), t.y, 1.9, 0.28, 1.2); }
    if (v < 4 || wet > 0.6) return; const edge = route.halfWidthAt(t.s) - 0.15, side = Math.abs(t.off) + q.wid * 0.45 > edge ? Math.sign(t.off) : 0, c = side ? DUST : GREY, rate = side ? 16 : q.len > 6 ? 3 : 1;
    if (some(rate * k * near * Math.min(1, v / 10) * (1 - wet), dt)) { const f = -q.len * 0.32, r = (side ? side * t.dir : Math.random() < 0.5 ? 1 : -1) * q.wid * 0.42 * (q.bike ? 0 : 1); put(t.x + fx * f - fz * r, t.y + 0.08, t.z + fz * f + fx * r, fx * t.speed * 0.3 + rand(-0.4, 0.4), rand(0.15, 0.6), fz * t.speed * 0.3 + rand(-0.4, 0.4), 0.2, rand(0.7, 1.2), c, (side ? 0.13 : 0.05) * rand(0.7, 1.2), rand(0.8, 1.6), t.y - 0.02, 2, 0.05); }
  }
  /** eye: where the camera is. k: how many particles this graphics level allows */
  return function update(dt, eye, k) {
    if (k < 0.5) return; for (const t of state.traffic) { if (!t.active) continue; const d = Math.hypot(t.x - eye[12], t.z - eye[14]); if (d < 60) one(t, d, k, dt); }
    const p = state.player, v = Math.abs(p.speed); if (p.crashed && v > 1.2 && p.surface === 'road') { scrape += dt * (10 + v * 3) * k; const n = Math.floor(scrape); scrape -= n; if (n) { const fx = Math.sin(p.heading), fz = Math.cos(p.heading), f = rand(-0.5, 0.4); sparks.burst(p.x + fx * f, p.y + 0.08, p.z + fz * f, fx * p.speed * 0.8, 0.5, fz * p.speed * 0.8, n, p.y); } }
  };
}
