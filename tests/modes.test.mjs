// The ways to play, driven by an ordinary driver in the real physics: every mode can be finished, and every way to fail works.
import test from 'node:test'; import assert from 'node:assert/strict';
import { modeGame, play } from '../src/modes/testdriver.mjs';
import { rideFor, STOPS } from '../src/modes/list.js';
import { CHAPTERS, PEOPLE_OF_THE_HILL, chapter, chapterRide } from '../src/modes/story.js';
import { createRules, findStop, trafficFor, biteOf } from '../src/modes/rules.js';
import { rivalTrack } from '../src/modes/rival.js';

const run = (cfg, o, max, opt) => { const g = modeGame(cfg, o), r = play(g, max, opt); assert.ok(!r.bad, 'numbers stay finite'); return { g, ...r }; };

test('bus: every stop can be served on level ground, in order', () => {
  const g = modeGame(rideFor('bus'), { vehicle: 'ksrtc', traffic: null }), { route } = g.core.road; let last = 0;
  for (const q of g.rules.stops) { assert.ok(q.s > last + 100, q.name); last = q.s; assert.ok(!route.pinAt(q.s), `${q.name} is not in a hairpin`); assert.ok(!route.onBridge(q.s, 4), `${q.name} is not on the bridge`); assert.ok(!g.core.road.isBarrier(q.s + 2.6, -1), `${q.name} has an open door`); }
  const r = play(g, 1100); assert.ok(r.done); assert.equal(r.res.bus.served, STOPS.length); assert.ok(r.res.bus.carried > 15); assert.equal(r.res.bus.aboard, 0, 'nobody is left on the bus'); assert.ok(r.res.stars >= 2);
});
test('bus: driving past a stop counts as missed', () => {
  const g = modeGame(rideFor('bus'), { vehicle: 'ksrtc', traffic: null }); g.core.player.place(g.rules.stops[0].s + 30, -1.85, 10, 1); g.run(1); assert.equal(g.rules.busload.missed, 1); assert.equal(g.rules.stop.i, 1);
});
test('downhill: runs from the summit to Kallar and counts as a ride down', () => { const { g, done, far } = run(rideFor('downhill'), { vehicle: 'bullet' }, 1000); assert.ok(done); assert.ok(g.b.s < 1190); assert.ok(far < 6); assert.ok(g.count('pin') >= 21); });
test('brakes: held on they fade, left alone they recover', () => {
  const g = modeGame(rideFor('downhill'), { vehicle: 'kaadan', traffic: null }), R = g.rules, b = { ...g.b, spec: g.b.spec, u: 16, brake: 1, hand: 0, accLat: 0, accLon: 0, surface: 'road' };
  for (let i = 0; i < 120 * 8; i++) R.step(1 / 120, b); assert.ok(R.fade < 0.6, `bite ${R.fade}`); b.brake = 0; for (let i = 0; i < 120 * 25; i++) R.step(1 / 120, b); assert.ok(R.heat < 0.4 && R.fade === 1); assert.ok(biteOf(1) > 0.2, 'they never fail completely');
});
test('delivery: gentle driving keeps the load, hard hits spoil it', () => {
  const { done, res } = run(rideFor('delivery', 'tea'), { vehicle: 'kaadan' }, 700); assert.ok(done); assert.ok(res.cargo >= 80); assert.ok(res.stars >= 1);
  const g = modeGame(rideFor('delivery', 'eggs'), { traffic: null }); for (let i = 0; i < 12; i++) g.bus.emit('hit', { force: 6, with: 'traffic' }); assert.equal(g.rules.failed, 'cargo'); assert.equal(g.rules.result({ hits: 12 }).stars, 0);
});
test('endless: the road starts again with more traffic, and the third hit ends it', () => {
  const g = modeGame(rideFor('endless'), { vehicle: 'bullet', tune: trafficFor(0) }); g.core.player.place(g.core.road.route.finishS - 45, -1.85, 15, 1); g.input.throttle = 1; let most = 0; g.run(4, () => { most = Math.max(most, g.rules.blank); });
  assert.equal(g.rules.lap, 1); assert.ok(g.b.s < 200); assert.equal(most, 1, 'the jump is hidden by mist'); assert.ok(trafficFor(4).ahead < trafficFor(0).ahead); assert.ok(g.rules.distance < 200, 'the jump is not counted');
  for (let i = 0; i < 3; i++) { g.rules.mercy = 0; g.bus.emit('hit', { force: 4, with: 'traffic' }); } assert.equal(g.rules.failed, 'lives'); assert.ok(g.rules.result({ hits: 3 }).stars >= 1);
});
test('stories: complete, in order, and each has words for every way to fail', () => {
  assert.equal(new Set(CHAPTERS.map((c) => c.id)).size, 12);
  for (const c of CHAPTERS) { const r = chapterRide(c), can = [r.cargo && 'cargo', r.needAll && (r.lamps ? 'lamp' : 'missed'), r.noHorn && 'horn', r.keepCool && 'brakes', r.rival && 'rival', r.slack && 'time'].filter(Boolean); assert.ok(PEOPLE_OF_THE_HILL[c.who], c.id); for (const k of can) assert.ok(c.fail[k], `${c.id}: ${k}`); }
});
for (const id of ['milk', 'school', 'elephants', 'team', 'tea', 'lights', 'leaf', 'brakes', 'flowers', 'lastbus']) test(`story ${id}: an ordinary driver can finish it`, () => { const c = chapter(id), cfg = chapterRide(c), { done, res } = run(cfg, { vehicle: c.vehicle, tune: cfg.crowd }, 900); assert.ok(done); assert.equal(res.failed, null); assert.ok(res.stars >= 1); });
test('story horn, race and school: the ways to lose', () => {
  const quiet = modeGame(chapterRide(chapter('elephants')), { traffic: null }); quiet.bus.emit('wild:horn', 'elephant'); assert.equal(quiet.rules.failed, 'horn');
  const g = modeGame({ ...chapterRide(chapter('race')), rivalTime: 300 }, { traffic: null }); g.rules.t = 290; assert.equal(g.rules.result({}).stars, 3); g.rules.t = 310; const r = g.rules.result({}); assert.equal(r.stars, 0); assert.equal(r.failed, 'rival');
  const bus = modeGame(chapterRide(chapter('school')), { vehicle: 'ksrtc', traffic: null }); bus.core.player.place(bus.rules.stops[0].s + 30, -1.85, 10, 1); bus.run(1); assert.equal(bus.rules.failed, 'missed');
});
test('rival: stays on its own side of the road and takes exactly the time it is given', () => {
  const g = modeGame(rideFor('climb'), { traffic: null }), { road } = g.core, c = chapterRide(chapter('race')), t = rivalTrack(road, { start: c.start, goal: c.goal, vehicle: 'splendor', time: 350 }), p = {}; assert.ok(Math.abs(t.duration - 350) < 1);
  for (let x = 0; x < 350; x += 1.7) { t.at(x, p); const q = road.route.pointAt(p.s, 0, {}), off = -(p.x - q.x) * Math.cos(q.h) + (p.z - q.z) * Math.sin(q.h); assert.ok(off < -0.3 && off > -4, `at ${p.s}: ${off}`); }
});
test('loads: a short press of the brakes does no harm, a long one does', () => {
  const press = (seconds) => { const g = modeGame(rideFor('delivery', 'eggs'), { vehicle: 'kaadan', traffic: null }), b = { ...g.b, spec: g.b.spec, u: 14, accLat: 0, accLon: -9.5, surface: 'road' }; for (let i = 0; i < 120 * 4; i++) { if (i > seconds * 120) b.accLon = 0; g.rules.step(1 / 120, b); } return g.rules.cargo; };
  assert.equal(press(0.4), 100); const long = press(2); assert.ok(long < 99 && long > 60, `${long}`);
});
test('night: slow beside a lamp lights it, fast leaves it dark', () => {
  const g = modeGame(rideFor('night'), { traffic: null }), R = g.rules, pass = (u) => { const q = R.lamp, b = { ...g.b, spec: g.b.spec, u, off: -1.8, accLat: 0, accLon: 0, surface: 'road' }; for (b.s = q.s - 20; b.s < q.s + 20 && !q.lit && !q.gone; b.s += u / 120) R.step(1 / 120, b); return q.lit; };
  assert.equal(R.lamps.length, 7); assert.equal(pass(7), true); assert.equal(pass(16), false); assert.equal(R.result({ hits: 0 }).lamps.lit, 1); assert.ok(R.lamps.every((q, i, a) => !i || q.s > a[i - 1].s));
});
test('endless: overtakes in a row are worth more, a hit or a pause ends the chain, a new round gives a life back', () => {
  const g = modeGame(rideFor('endless'), { traffic: null }), R = g.rules, b = { ...g.b, spec: g.b.spec, u: 0 }; for (let i = 0; i < 3; i++) g.bus.emit('overtake', {}); assert.equal(R.chain, 3); assert.equal(R.score, 50 + 100 + 150);
  for (let i = 0; i < 120 * 11; i++) R.step(1 / 120, b); assert.equal(R.chain, 1); g.bus.emit('close'); g.bus.emit('close'); g.bus.emit('hit', { force: 4, with: 'traffic' }); assert.equal(R.chain, 1); assert.equal(R.lives, 2);
  g.core.player.place(g.core.road.route.finishS - 45, -1.85, 15, 1); g.input.throttle = 1; g.run(4); assert.equal(R.lap, 1); assert.equal(R.lives, 3);
});
test('bus: a careful ride earns tips', () => { const { res } = run(rideFor('bus'), { vehicle: 'ksrtc', traffic: null }, 1200); assert.ok(res.tips >= 1 && res.tips <= 4, `${res.tips}`); });
