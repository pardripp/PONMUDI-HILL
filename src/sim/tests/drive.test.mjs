// The player's vehicle: can everyone get up the mountain, and does it behave?
import test from 'node:test'; import assert from 'node:assert/strict';
import { makeGame, crudeHuman, route, DT } from './harness.mjs';
import { VEHICLES } from '../../core/config.js';

const KINDS = Object.keys(VEHICLES);
const ride = (g, limit, each) => { let t = 0; while (!g.count('finish') && t < limit) { each?.(); g.step(); t += DT; assert.ok(!g.bad(), 'NaN'); } return t; };

for (const vehicle of KINDS) for (const traffic of [null, 'high']) test(`autopilot finishes: ${vehicle}, traffic ${traffic || 'off'}`, (t) => {
  const g = makeGame({ vehicle, traffic, mode: 'demo', auto: true }); let still = 0, longest = 0, wide = 0;
  const sec = ride(g, 1200, () => { still = Math.abs(g.b.u) < 0.3 ? still + DT : 0; longest = Math.max(longest, still); if (!traffic) wide = Math.max(wide, Math.abs(g.b.off + route.laneOff)); });
  t.diagnostic(`${sec.toFixed(0)} s, longest stop ${longest.toFixed(1)} s, hits ${g.count('hit')}`);
  assert.ok(sec > 240 && sec < (traffic ? 1100 : 700), `took ${sec}`); assert.equal(g.count('hit'), 0); assert.equal(g.count('respawn'), 0); assert.equal(g.count('pin'), 22); assert.equal(g.state.pinsDone, 22); assert.equal(g.count('finish'), 1); assert.ok(longest < 50, `stood still ${longest}`); assert.ok(wide < 1.4, `left its lane by ${wide}`);
  if (traffic) assert.equal(g.overlap().depth, 0);
});

for (const vehicle of KINDS) test(`a clumsy keyboard driver finishes: ${vehicle}`, (t) => {
  for (const delay of [0.12, 0.2]) { const g = makeGame({ vehicle, traffic: null }), h = crudeHuman(g, { delay }), sec = ride(g, 1200, h); t.diagnostic(`delay ${delay}: ${sec.toFixed(0)} s, hits ${g.count('hit')}, respawns ${g.count('respawn')}`); assert.ok(sec < 1000); assert.ok(g.count('hit') <= 14, `${g.count('hit')} hits`); assert.equal(g.count('respawn'), 0); }
  const g = makeGame({ vehicle }), h = crudeHuman(g), sec = ride(g, 1500, h); t.diagnostic(`with traffic: ${sec.toFixed(0)} s, hits ${g.count('hit')}`); assert.ok(sec < 1500);
});

test('nobody steers but you: hands off, every vehicle goes dead straight and misses the bend', () => {
  for (const vehicle of KINDS) {
    const g = makeGame({ vehicle, traffic: null, s: 60 }); g.input.throttle = 1; const h0 = g.b.h; g.run(4); assert.ok(Math.abs(g.b.h - h0) < 0.01, `${vehicle} turned ${g.b.h - h0}`); assert.ok(g.b.u > 10, 'no hidden braking');
    const e = makeGame({ vehicle, traffic: null, s: route.pinStart[4] - 45 }); e.core.player.place(route.pinStart[4] - 45, -1.85, 14); e.core.step(DT); e.input.throttle = 1; let hit = false; e.run(5, () => { hit ||= e.count('hit') > 0; }); assert.ok(hit, `${vehicle} should run wide without steering`);
  }
});

test('steering answers at once and in proportion', () => {
  for (const vehicle of KINDS) for (const u of [6, 14, 24]) {
    const turn = (steer, time = 0.35) => { const g = makeGame({ vehicle, traffic: null, s: 200 }); g.core.player.place(200, 0, u); g.input.throttle = 0.5; g.input.steer = steer; const h0 = g.b.h; g.run(time); return g.b.h - h0; };
    const l = turn(1), r = turn(-1), half = turn(0.5, 0.8); assert.ok(l > (VEHICLES[vehicle].len > 5 ? 0.02 : 0.04), `${vehicle} at ${u} m/s only turned ${l} in 0.35 s`); assert.ok(Math.abs(l + r) < 0.01, 'same both ways'); assert.ok(half > turn(1, 0.8) * 0.35 && half < turn(1, 0.8) * 0.9, 'half key, less turn');
  }
});

test('fast, and faster with boost', (t) => {
  const top = (vehicle, boost) => { const g = makeGame({ vehicle, traffic: null, s: 20 }); let m = 0; const S = g.b.spec; for (let i = 0; i < 120 * 14; i++) { g.input.throttle = 1; g.input.boost = boost && i > 120 * 6; if (g.b.s > 160) { const { gear, boost, rpm } = g.b; g.core.player.place(30, 0, g.b.u); Object.assign(g.b, { gear, boost, rpm }); } g.step(); m = Math.max(m, g.b.u); } return [m * 3.6, S.vmax * 3.6]; };
  for (const v of KINDS) { const [a, lim] = top(v, false), [b] = top(v, true); t.diagnostic(`${v}: ${a.toFixed(0)} km/h, ${b.toFixed(0)} with boost`); assert.ok(a > lim * 0.85, `${v} ${a}`); assert.ok(b > a * 1.08); }
  const g = makeGame({ traffic: null, s: 20 }); g.input.throttle = 1; g.input.boost = true; g.run(5); assert.ok(g.b.fuel < 0.1, 'boost runs out'); g.input.boost = false; const f = g.b.fuel; g.run(3); assert.ok(g.b.fuel > f + 0.1, 'and refills');
});

test('S brakes, then reverses for as long as it is held', () => {
  for (const vehicle of KINDS) {
    const g = makeGame({ vehicle, traffic: null, s: 300 }); g.input.throttle = 1; g.run(6); assert.ok(g.b.u > 8); g.input.throttle = 0; g.input.brake = 1; let stop = 0; while (g.b.u > 0.05 && stop < 8) { g.step(); stop += DT; } assert.ok(stop < 5, 'stops');
    const s0 = g.b.s; g.run(6); assert.ok(g.b.u < -1.5, `${vehicle} still reversing: ${g.b.u}`); assert.ok(g.b.s < s0 - 6); const s1 = g.b.s; g.run(6); assert.ok(g.b.s < s1 - 6, 'keeps reversing');
    g.input.brake = 0; g.input.throttle = 1; g.run(4); assert.ok(g.b.u > 3, 'W drives off forward again');
  }
});

test('R selects reverse, R again selects forward', () => {
  const g = makeGame({ vehicle: 'bullet', traffic: null, s: 1000 }); g.bus.emit('cmd:reverse'); g.input.throttle = 1; g.run(3); assert.ok(g.b.u < -1.5); g.input.throttle = 0; g.input.brake = 1; g.run(2); assert.ok(Math.abs(g.b.u) < 0.1, 'S brakes to a stop'); g.input.brake = 0; g.run(0.1); g.input.brake = 1; g.run(2); assert.ok(g.b.u < -1, 'pressing S again backs up too');
  g.input.brake = 0; g.bus.emit('cmd:reverse'); g.input.throttle = 1; g.run(3); assert.ok(g.b.u > 2);
});

test('holds on a hill, and full throttle climbs from rest everywhere', () => {
  for (const vehicle of KINDS) { const g = makeGame({ vehicle, traffic: null, s: 1750 }), s0 = g.b.s; g.run(10); assert.ok(Math.abs(g.b.s - s0) < 0.05, 'rolled away'); for (const p of [2, 5, 10, 14, 19, 22]) { g.core.reset({ s: route.pinStart[p] - 10 }); const a = g.b.s; g.input.throttle = 1; g.run(3); assert.ok(g.b.s > a + 6, `${vehicle} pin ${p}`); } }
});

test('character: bikes out-accelerate and out-turn the bus; the bus fits every hairpin from its own lane', () => {
  const t50 = (vehicle) => { const g = makeGame({ vehicle, traffic: null, s: 60 }); g.input.throttle = 1; let t = 0; while (g.b.u < 13.9 && t < 30) { g.step(); t += DT; } return t; };
  assert.ok(t50('ksrtc') > 2.8 && t50('ksrtc') < 5); assert.ok(t50('bullet') < 2.8); assert.ok(t50('splendor') < 3.2);
  const g = makeGame({ vehicle: 'bullet', mode: 'demo', auto: true, traffic: null, s: 1600 }); let lean = 0; g.run(12, () => { if (route.pinAt(g.b.s) === 1) lean = Math.max(lean, g.b.lean); }); assert.ok(lean > 0.25 && lean < 0.86, `leans into the left bend: ${lean}`);
});

test('handbrake slides, grass is slow, wet is slippery but safe', () => {
  const g = makeGame({ vehicle: 'splendor', traffic: null, s: 60 }); g.input.throttle = 1; g.run(6); g.input.throttle = 0; g.input.handbrake = 1; g.input.steer = 1; let slip = 0; g.run(1.2, () => { slip = Math.max(slip, g.b.slip); }); assert.ok(slip > 0.3, `slip ${slip}`);
  const f = makeGame({ vehicle: 'ksrtc', traffic: null, s: 60, off: -9 }); f.core.reset({ s: 60, off: -9.5 }); f.input.throttle = 1; f.run(2.5); assert.notEqual(f.b.surface, 'road'); assert.ok(f.b.u < 7 && f.b.u > 1, `grass speed ${f.b.u}`);
  const w = makeGame({ vehicle: 'bullet', traffic: null }); w.state.env.wet = 1; const h = crudeHuman(w); assert.ok(ride(w, 1200, h) < 1000);
});

test('30, 60 and 144 Hz screens agree', () => {
  const run = (hz) => { const g = makeGame({ vehicle: 'bullet', traffic: 'high', s: 1500 }); let acc = 0, steps = 0; for (let f = 0; f < 20 * hz; f++) { acc += 1 / hz; while (acc >= DT - 1e-12) { const t = steps++ * DT; g.input.throttle = 1; g.input.steer = Math.sin(t * 0.9) > 0.8 ? 1 : 0; g.step(); acc -= DT; } g.core.publish(Math.min(1, acc / DT)); } return g.b; };
  const a = run(30), b = run(60), c = run(144); for (const o of [b, c]) assert.ok(Math.hypot(a.x - o.x, a.z - o.z) < 0.6, `${Math.hypot(a.x - o.x, a.z - o.z)}`);
});

test('drawn position is smooth between steps', () => {
  const g = makeGame({ vehicle: 'bullet', traffic: null, s: 300, mode: 'demo', auto: true }); g.run(10); let acc = 0, last = null, worst = 0; const p = g.state.player;
  for (let f = 0; f < 144 * 4; f++) { acc += 1 / 144; while (acc >= DT) { g.step(); acc -= DT; } g.core.publish(acc / DT); if (last) { const v = Math.hypot(p.x - last.x, p.z - last.z) * 144; worst = Math.max(worst, Math.abs(v - p.speed) / p.speed); } last = { x: p.x, z: p.z }; } assert.ok(worst < 0.03, `speed ripple ${(worst * 100).toFixed(1)}%`);
});

test('overtaking pays: the boost tank fills and the streak counts', () => {
  const g = makeGame({ vehicle: 'bullet', s: 620 }); g.run(3); const v = g.list.find((x) => x.active && x.dir > 0) || g.list.find((x) => x.active); for (const o of g.list) if (o !== v) o.active = false; v.active = true; v.dir = 1; v.s = 640; v.off = -1.9; v.speed = 6;
  g.core.player.place(628, 1.6, 20); g.b.fuel = 0.2; g.core.step(DT); g.input.throttle = 1; g.run(2.2); assert.equal(g.count('overtake'), 1); assert.ok(g.b.fuel > 0.4, `${g.b.fuel}`);
});
