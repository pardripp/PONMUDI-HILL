// Bowls, viewpoints, rare animals, photo scoring and photo looks. No browser needed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeGame, route } from '../src/sim/tests/harness.mjs';
import { VEHICLES } from '../src/core/config.js';
import { BOWLS, VIEWPOINTS, VIEW_REACH, reaches, placeAt, goldenFor } from '../src/explore/places.js';
import { RARE } from '../src/explore/rare.js';
import { SPECIES } from '../src/sim/wildlife.js';
import { judge } from '../src/explore/score.js';
import { showing, carBetween } from '../src/explore/sight.js';
import { TASKS, finished } from '../src/explore/tasks.js';
import { LOOKS, applyLook } from '../src/explore/looks.js';
import { createWitness } from '../src/explore/witness.js';

test('every bowl can be picked up by every vehicle without touching a wall', () => {
  const g = makeGame({ traffic: null }), q = {};
  for (const b of BOWLS) for (const kind in VEHICLES) {
    const c = VEHICLES[kind], side = Math.sign(b.off), lim = Math.abs(g.core.road.limit(b.s, side)) - c.wid / 2 - 0.1, off = side * Math.min(lim, Math.abs(b.off) - c.wid / 2);
    const at = route.pointAt(b.s, b.off, {}); route.pointAt(b.s, off, q); assert.ok(reaches({ x: q.x, z: q.z, heading: q.h, len: c.len, wid: c.wid }, at.x, at.z), `${kind} cannot reach bowl ${b.id} at ${b.s} m`);
  }
  assert.equal(new Set(BOWLS.map((b) => b.id)).size, 22); for (let i = 1; i < BOWLS.length; i++) assert.ok(BOWLS[i].s > BOWLS[i - 1].s + 15, `bowls ${i} and ${i + 1} are too close`);
});

test('a bowl is not picked up from the proper lane on a straight', () => {
  for (const b of BOWLS.filter((o) => o.off > 0)) { const q = route.pointAt(b.s, -route.laneOff, {}), at = route.pointAt(b.s, b.off, {}); assert.ok(!reaches({ x: q.x, z: q.z, heading: q.h, len: 9, wid: 2.5 }, at.x, at.z), `bowl ${b.id} comes for free`); }
});

test('viewpoints are on the ride, apart from each other, and have names', () => {
  for (let i = 0; i < VIEWPOINTS.length; i++) { const v = VIEWPOINTS[i]; assert.ok(v.s > route.startS + VIEW_REACH && v.s < route.finishS - VIEW_REACH, v.id); if (i) assert.ok(v.s - VIEWPOINTS[i - 1].s > VIEW_REACH * 2, v.id); assert.ok(v.name && v.mal && v.line); }
  for (let s = 0; s <= route.length; s += 25) { const p = placeAt(s); assert.ok(p.name && p.mal && /\d+ m$/.test(p.line), `no name at ${s}`); }
});

test('a rare group is the right size and says so once it is met', () => {
  for (const kind in SPECIES) {
    const R = RARE[kind]; assert.ok(R, kind); const g = makeGame({ traffic: null, s: 2400 }); let s = 2440; while (!g.core.wild.open[1][s]) s++; g.core.wild.start(kind, s, 1, -1, true);
    const on = g.core.wild.list.filter((a) => a.active); assert.equal(on.length, R.n, kind); assert.ok(on.every((a) => a.scale > 0.3 && a.scale < 1.6), kind); g.core.reset({ s: s - 22, vehicle: 'bullet' }); g.core.wild.start(kind, s, 1, -1, true); g.run(8); const e = g.log.find((l) => l[0] === 'wild'); assert.ok(e && e[1].rare === R.id, `${kind} was not reported as rare`);
  }
});

test('ordinary animals are never reported as rare', () => { const g = makeGame({ traffic: null, s: 2400 }); let s = 2440; while (!g.core.wild.open[1][s]) s++; g.core.wild.start('deer', s, 1, -1); g.run(0.1); g.core.reset({ s: s - 22, vehicle: 'bullet' }); g.core.wild.start('deer', s, 1, -1); g.run(8); const e = g.log.find((l) => l[0] === 'wild'); assert.ok(e && !e[1].rare); });

test('stars for a photo: in view, a good size, close and centred', () => {
  const a = (x, y, d, o) => ({ kind: 'deer', rare: null, x, y, d, ...o }); assert.equal(judge([]).stars, 0); assert.equal(judge([a(0, 0, 0.06)]).stars, 1); assert.equal(judge([a(0, 0, 0.15)]).stars, 2); assert.equal(judge([a(0.1, 0, 0.4)]).stars, 3); assert.equal(judge([a(0.8, 0, 0.4)]).stars, 2); assert.equal(judge([a(1.2, 0, 0.4)]).stars, 0);
  const r = judge([a(0, 0, 0.3), a(0.2, 0, 0.1, { kind: 'cow', rare: 'x' })]); assert.deepEqual([r.kinds, r.rare, r.best], [['deer', 'cow'], 'x', 'deer']);
});

test('an animal behind a tree does not count', () => {
  const w = 40, h = 20, a = new Uint8ClampedArray(w * h * 4).fill(100), b = a.slice(); for (let y = 6; y < 14; y++) for (let x = 6; x < 14; x++) a[(y * w + x) * 4] = 220;
  assert.deepEqual(showing([{ id: 1, x: -0.5, y: 0, d: 0.4 }, { id: 2, x: 0.5, y: 0, d: 0.4 }], a, b, w, h).map((o) => o.id), [1]);
});

test('looks stay within range, and Natural changes nothing', () => {
  const px = new Uint8ClampedArray([0, 0, 0, 255, 255, 255, 255, 255, 120, 80, 200, 255]); for (const L of LOOKS) { const q = px.slice(); applyLook(q, L); if (L.id === 'natural') assert.deepEqual(q, px); assert.ok(q[3] === 255 && q[11] === 255, L.id); }
});

test('a replay shows the traffic and the animals where they were', () => {
  const w = createWitness(), g = makeGame({ traffic: 'high', s: 2400, auto: true }), kept = []; let t = 0, s = 2470; while (!g.core.wild.open[1][s]) s++; w.start();
  for (let i = 0; i < 120 * 25; i++) { if (i === 240) g.core.wild.start('elephant', s, 1, -1, true); g.step(); t += 1 / 120; w.see(t, g.b, g.list, g.state.animals, !!g.core.wild.event?.rare); if (i % 600 === 300) kept.push([t, g.list.filter((v) => v.active && Math.hypot(v.x - g.b.x, v.z - g.b.z) < 120).map((v) => [v.id, v.x, v.z]), g.state.animals.filter((a) => a.active).map((a) => [a.id, a.x, a.z])]); }
  w.mark(5, 'hit', 'x'); w.mark(7, 'hit', 'x'); w.mark(12, 'hit', 'x'); const tape = w.stop(); assert.equal(tape.moments.length, 2); assert.ok(tape.duration > 24.8); let cars = 0, beasts = 0;
  for (const [at, L, A] of [...kept.slice(2), ...kept.slice(0, 2)]) { const C = new Map(), B = new Map(); tape.at(at, (id, o) => C.set(id, { ...o }), (id, o) => B.set(id, { ...o })); for (const [id, x, z] of L) { const c = C.get(id); assert.ok(c && Math.hypot(c.x - x, c.z - z) < 1.5, `vehicle ${id} at ${at}`); cars++; } for (const [id, x, z] of A) { const c = B.get(id); assert.ok(c && Math.hypot(c.x - x, c.z - z) < 1 && c.species === 'elephant' && c.rare, `animal ${id}`); beasts++; } }
  assert.ok(cars > 8 && beasts > 0);
});

test('the golden bowl moves every day, is the same for everyone and can always be reached', () => {
  const g = makeGame({ traffic: null }), q = {}, seen = new Set();
  for (let day = 20800; day < 21200; day++) {
    const b = goldenFor(day); assert.deepEqual(goldenFor(day), b); seen.add(b.s); assert.ok(b.s > 150 && b.s < route.finishS - 80 && !route.onBridge(b.s, 10)); const at = route.pointAt(b.s, b.off, {}), side = Math.sign(b.off);
    for (const kind in VEHICLES) { const c = VEHICLES[kind], lim = Math.abs(g.core.road.limit(b.s, side)) - c.wid / 2 - 0.1; route.pointAt(b.s, side * Math.min(lim, Math.abs(b.off) - c.wid / 2), q); assert.ok(reaches({ x: q.x, z: q.z, heading: q.h, len: c.len, wid: c.wid }, at.x, at.z), `${kind} on day ${day} at ${b.s} m`); }
  }
  assert.ok(seen.size > 300);
});

test('photo tasks: each can be done, pays once, and an empty road finishes none', () => {
  const none = { kinds: [], herd: 0, rare: null, stars: 0, best: null, me: 0, cars: 0, zone: 'forest', pin: null, view: null, night: false, above: 2, vehicle: 'ksrtc', frame: 'kasavu' }; assert.equal(finished(none).length, 0);
  const all = [{ me: 0.4, view: 'bridge', zone: 'tea', cars: 5, kinds: ['elephant'], herd: 3, pin: 4, above: 9, night: true, frame: 'postcard', rare: 'tusker' }, { kinds: ['peacock'], best: 'peacock', stars: 3 }, { kinds: ['tiger'], best: 'tiger', stars: 3 }, { me: 0.2, zone: 'summit' }, { me: 0.2, vehicle: 'lorry', frame: 'lorry' }], done = {};
  for (const o of all) for (const t of finished({ ...none, ...o }, done)) { assert.ok(!done[t.id]); done[t.id] = 1; } assert.equal(Object.keys(done).length, TASKS.length); assert.equal(finished({ ...none, ...all[0] }, done).length, 0);
});

test('a camera knows when another vehicle is in the way', () => {
  const van = { active: true, x: 0, y: 0, z: 10, heading: 0, hl: 2.2, hw: 0.9 }, c = { x: 0, y: 1.5, z: 0 }, p = { x: 0, y: 1.2, z: 20 };
  assert.ok(carBetween(c, p, [van])); assert.ok(!carBetween(c, p, [{ ...van, x: 4 }])); assert.ok(!carBetween({ ...c, y: 14 }, p, [van])); assert.ok(!carBetween(c, p, [{ ...van, active: false }])); assert.ok(!carBetween(c, p, [{ ...van, z: 30 }])); assert.ok(carBetween(c, p, [{ ...van, x: 2, heading: Math.PI / 2 }]));
});
