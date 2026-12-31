// Ramming every kind of edge, at every angle, all the way up. Nothing may get through, stick or end on another tier.
import test from 'node:test'; import assert from 'node:assert/strict';
import { makeGame, route, DT } from './harness.mjs';

for (const vehicle of ['ksrtc', 'bullet', 'splendor', 'kaadan']) test(`ramming the edges never passes through: ${vehicle}`, (t) => {
  const g = makeGame({ vehicle, traffic: null }), b = g.b, road = g.core.road, tk = {}; let n = 0, worst = -9, deep = 0, respawns = 0, crashes = 0;
  for (let s = 40; s < route.length - 40; s += 23) for (const side of [-1, 1]) {
    const angle = (vehicle === 'ksrtc' ? [0.12, 0.25, 0.4, 0.5, 0.6] : [0.12, 0.35, 0.7, 1.1, 1.5])[n % 5] /* a bus is longer than the road is wide */, speed = [8, 14, 20, 28][n % 4]; n++; g.core.reset({ s, off: 0 }); g.log.length = 0;
    b.h -= side * angle; b.vx = Math.sin(b.h) * speed; b.vz = Math.cos(b.h) * speed; g.input.throttle = 1; g.input.steer = -side * (n % 3 ? 1 : 0); let near = s, jumped = false;
    for (let k = 0; k < 3 / DT; k++) {
      g.step(); assert.ok(!g.bad(), `NaN at ${s}`); if (Math.abs(b.s - near) > 6 && !g.count('respawn')) jumped = true; near = b.s;
      const lim = Math.abs(road.limit(b.s, Math.sign(b.off))); worst = Math.max(worst, Math.abs(b.off) - lim);
      if (k % 6 === 0) { const S = b.spec, sh = Math.sin(b.h), ch = Math.cos(b.h); for (const f of [1, -1]) for (const l of [1, -1]) { road.track(b.x + sh * f * S.hl + ch * l * S.hw, b.z + ch * f * S.hl - sh * l * S.hw, b.s, tk); deep = Math.max(deep, Math.abs(tk.off) - Math.abs(road.limit(tk.s, Math.sign(tk.off)))); } }
    }
    assert.ok(!jumped, `jumped tiers at ${s}`); assert.ok(Math.abs(b.y - route.surfaceY(b.s, b.off)) < 6, `height at ${s}`); respawns += g.count('respawn'); if (b.crashed) crashes++;
  }
  t.diagnostic(`${n} rams, centre past edge ${worst.toFixed(2)} m, deepest corner ${deep.toFixed(2)} m, crashes ${crashes}, respawns ${respawns}`);
  assert.ok(worst < 0, 'centre crossed an edge'); assert.ok(deep < 0.3, `corner ${deep}`);
});

test('glancing hits slide on, square hits bounce gently, only hard hits throw a rider', () => {
  const s = 2350, go = (vehicle, angle, speed) => { const g = makeGame({ vehicle, traffic: null }), b = g.b; g.core.reset({ s, off: 2 }); b.h -= angle; b.vx = Math.sin(b.h) * speed; b.vz = Math.cos(b.h) * speed; g.input.throttle = 0; let crashed = false; g.run(1.2, () => { crashed ||= b.crashed; }); return { g, b, crashed }; };
  for (const v of ['ksrtc', 'bullet']) { const a = go(v, 0.5, 14); assert.ok(a.b.u > 3, `${v} keeps ${a.b.u}`); assert.ok(!a.crashed); assert.equal(a.g.count('hit'), 1); }
  const c = go('bullet', 1.2, 20); assert.ok(c.crashed, 'hard square hit'); const d = go('splendor', 1.2, 5); assert.ok(!d.crashed, 'soft square hit'); assert.ok(d.b.u < 3);
  const e = go('bullet', 1.2, 20); e.g.run(3); assert.equal(e.g.count('respawn'), 1); assert.ok(!e.b.crashed && Math.abs(e.b.off + route.laneOff) < 0.3);
});

test('stuck against a wall while pushing: back in the lane after about 4 s', () => {
  const g = makeGame({ vehicle: 'bullet', traffic: null }), b = g.b; g.core.reset({ s: 2350, off: 3 }); b.h -= 1.57; g.input.throttle = 1; g.input.steer = 0; g.run(9); assert.ok(g.count('respawn') >= 1 || Math.abs(b.u) > 1);
});

test('driving far into the fields brings you back', () => {
  const g = makeGame({ vehicle: 'ksrtc', traffic: null, s: 300 }), b = g.b; b.h += 1; g.input.throttle = 1; g.run(12, () => { g.input.steer = 0.3; }); assert.ok(g.count('respawn') >= 1); assert.ok(Math.abs(b.off) < route.halfWidthAt(b.s) + 11);
});
