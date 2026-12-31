// Cameras: never in the ground or the hillside, never shaking, always with a clear view of the vehicle.
import test from 'node:test'; import assert from 'node:assert/strict';
import { makeGame, route, terrain, DT } from './harness.mjs';
import { createCamera, SCENIC } from '../camera.js';
import { VEHICLES } from '../../core/config.js';

const wrap = (d) => Math.atan2(Math.sin(d), Math.cos(d));
function film(g, sec, onFrame) { const p = g.state.player, cam = createCamera(g.core.road, g.state), eye = { x: 0.3, y: VEHICLES[p.kind].hgt * 0.8, z: VEHICLES[p.kind].len * 0.2 }; p.hgt = VEHICLES[p.kind].hgt; for (let f = 0; f < sec * 60; f++) { g.step(); g.step(); g.core.publish(1); const cut = cam.update(p, 1 / 60, eye); if (onFrame(cam.cam, p, f, cut) === false) break; } }

for (const vehicle of Object.keys(VEHICLES)) for (const mode of ['chase', 'far', 'cab']) test(`${mode} camera all the way up: ${vehicle}`, (t) => {
  const g = makeGame({ vehicle, traffic: null, mode: 'demo', auto: true }); g.state.cameraMode = mode; g.state.countdown = 0; let low = 9, jerk = 0, far = 0, near = 99, a = null, b = null, hidden = 0, wide = 0; const tk = {};
  film(g, 620, (c, p, f) => {
    assert.ok([c.x, c.y, c.z, c.h, c.pitch, c.roll, c.fov].every(Number.isFinite)); if (!route.onBridge(p.s, 14)) low = Math.min(low, c.y - terrain.height(c.x, c.z)); const d = Math.hypot(c.x - p.x, c.z - p.z); far = Math.max(far, d); near = Math.min(near, d);
    const q = { x: c.x, y: c.y, z: c.z, h: c.h, p: c.pitch }; if (a && f > 60) jerk = Math.max(jerk, Math.abs(wrap(q.h - 2 * b.h + a.h)), Math.abs(q.p - 2 * b.p + a.p), Math.hypot(q.x - 2 * b.x + a.x, q.y - 2 * b.y + a.y, q.z - 2 * b.z + a.z) / 4); a = b; b = q;
    if (mode !== 'cab') { g.core.road.track(c.x, c.z, p.s - d, tk); wide = Math.max(wide, Math.abs(tk.off) - route.halfWidthAt(tk.s)); for (const k of [0.3, 0.6]) if (terrain.height(p.x + (c.x - p.x) * k, p.z + (c.z - p.z) * k) > p.y + 1.4 + (c.y - p.y - 1.4) * k) hidden++; }
    return p.s < route.finishS - 5;
  });
  t.diagnostic(`lowest ${low.toFixed(2)} m above ground, distance ${near.toFixed(1)}..${far.toFixed(1)} m, largest frame-to-frame kick ${jerk.toFixed(4)}, ${wide.toFixed(1)} m past the asphalt`);
  assert.ok(low > 0.5, `height ${low}`); assert.ok(jerk < 0.02, `jitter ${jerk}`); assert.equal(hidden, 0, 'hillside between camera and vehicle'); if (mode !== 'cab') { assert.ok(wide < 1.6); assert.ok(near > 3 && far < 30); }
});

test('menu film: every place, always above ground with the vehicle in sight', () => {
  for (const vehicle of ['ksrtc', 'kaadan']) for (const s of SCENIC) { const g = makeGame({ vehicle, traffic: null, mode: 'menu', auto: true }); g.core.reset({ s, vehicle, auto: true, speed: 7 }); let blocked = 0, n = 0, near = 99;
    film(g, 40, (c, p, f, cut) => { n++; assert.ok(c.y - terrain.height(c.x, c.z) > 0.4 || route.onBridge(p.s, 90)); near = Math.min(near, Math.hypot(c.x - p.x, c.y - p.y, c.z - p.z)); for (const k of [0.3, 0.6, 0.85]) if (terrain.height(p.x + (c.x - p.x) * k, p.z + (c.z - p.z) * k) > p.y + 1.6 + (c.y - p.y - 1.6) * k + 0.3) { blocked++; break; } return !cut; });
    assert.ok(blocked / n < 0.06, `${vehicle} at ${s}: hidden ${(blocked / n * 100).toFixed(0)}%`); assert.ok(near > 3.2, `${vehicle} at ${s}: too close ${near}`); }
});

test('teleports snap, the test tool keeps its own camera', () => {
  const g = makeGame({ vehicle: 'bullet', traffic: null, mode: 'ride' }); g.state.cameraMode = 'chase'; const cam = createCamera(g.core.road, g.state), p = g.state.player; cam.update(p, 1 / 60, { x: 0, y: 1.5, z: 0 }); g.core.reset({ s: 5000 }); cam.snap(); cam.update(p, 1 / 60, { x: 0, y: 1.5, z: 0 }); assert.ok(Math.hypot(cam.cam.x - p.x, cam.cam.z - p.z) < 7);
});
