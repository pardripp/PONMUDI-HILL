// Traffic promises: no overlaps, no gridlock, nothing appears in view. Every scenario runs for 30 simulated minutes.
import test from 'node:test'; import assert from 'node:assert/strict';
import { makeGame, crudeHuman, route, DT } from './harness.mjs';
import { rng } from '../../core/noise.js';

const MINUTES = +(process.env.MINUTES || 30);
const loop = (g, from, extra = {}) => { if (g.b.s > 6700) g.core.reset({ s: from, ...extra }); };
const SCENES = {
  'player parked in the lane, highway': () => { const g = makeGame({ s: 1250 }); return [g, () => {}]; },
  'player parked in the lane, mountain leg': () => { const g = makeGame({ s: 3500 }); return [g, () => {}]; },
  'player parked inside a hairpin': () => { const g = makeGame({ s: 3015 }); return [g, () => {}]; },
  'player parked in the wrong lane': () => { const g = makeGame({ vehicle: 'splendor', s: 2850, off: 1.85 }); return [g, () => {}]; },
  'slow player': () => { const g = makeGame({ vehicle: 'splendor', s: 600 }), h = crudeHuman(g); return [g, () => { h(); g.input.throttle = g.b.u < 3.5 ? 1 : 0; loop(g, 600); }]; },
  'fast player': () => { const g = makeGame({ vehicle: 'bullet', s: 100 }), h = crudeHuman(g); return [g, () => { h(); loop(g, 100); }]; },
  'clumsy bus driver': () => { const g = makeGame({ s: 100 }), h = crudeHuman(g); return [g, () => { h(); loop(g, 100); }]; },
  'random keys': () => { const g = makeGame({ s: 1500 }), r = rng(5), I = g.input; let n = 0, t = 0; return [g, () => { t += DT; if (t > n) { n = t + 0.2 + r() * 1.5; I.steer = r() < 0.4 ? 0 : r() < 0.5 ? 1 : -1; I.throttle = r() < 0.75 ? 1 : 0; I.brake = r() < 0.2 ? 1 : 0; I.handbrake = r() < 0.1 ? 1 : 0; if (r() < 0.02) I.reverseGear = !I.reverseGear; } loop(g, 1500); }]; },
  'autopilot bus': () => { const g = makeGame({ mode: 'demo', auto: true, s: 100 }); return [g, () => loop(g, 100, { auto: true })]; },
};

for (const [name, make] of Object.entries(SCENES)) test(`${MINUTES} min of traffic: ${name}`, (t) => {
  const [g, drive] = make(), T = g.core.traffic; let deepest = 0, who = null, idle = 0, idleWho = '', n = 0, active = 0, appeared = 0, vanished = 0, nearest = 1e9, minActive = 99; const was = new Map(), free = new Map(); // free: how long each has stood still with the player not to blame
  T.onSpawn = (v) => { appeared += T.visible(v.x, v.y, v.z) ? 1 : 0; nearest = Math.min(nearest, Math.hypot(v.x - g.b.x, v.z - g.b.z)); };
  for (let time = 0; time < MINUTES * 60; time += DT) {
    const jumps = g.core.jumps; drive(); const reset = jumps !== g.core.jumps; for (const v of g.list) was.set(v, v.active && !reset && v.s > 8 && v.s < route.length - 12); const j2 = g.core.jumps; g.step(); n++;
    const o = g.overlap(); if (o.depth > deepest) { deepest = o.depth; who = o.who; } assert.ok(!g.bad(), 'NaN'); let now = 0;
    for (const v of g.list) if (v.active) { now++; const w = v.still > 0 && v.s < route.length - 100 && !T.chainToPlayer(v) ? (free.get(v) || 0) + DT : 0; free.set(v, w); if (w > idle) { idle = w; idleWho = `${v.kind} at ${v.s | 0}, player at ${g.b.s | 0}`; } } else if (was.get(v) && j2 === g.core.jumps && T.visible(v.x, v.y, v.z)) vanished++;
    active += now; if (time > 5) minActive = Math.min(minActive, now);
  }
  t.diagnostic(`active ${(active / n).toFixed(1)} (min ${minActive}), longest standstill not caused by the player ${idle.toFixed(1)} s ${idleWho}, nearest spawn ${nearest.toFixed(0)} m, hits ${g.count('hit')}`);
  assert.equal(deepest, 0, `overlap ${deepest} ${who}`); assert.ok(idle < 25, `standstill ${idle.toFixed(0)} s: ${idleWho}`); assert.equal(appeared, 0); assert.equal(vanished, 0); assert.ok(nearest > 50); assert.ok(active / n > 14, `only ${(active / n).toFixed(1)} on the road`);
});

test('hitting traffic: one event per contact, it stops for a moment and then drives on', () => {
  const g = makeGame({ vehicle: 'bullet', s: 700, traffic: 'high' }); const v = g.list.find((x) => x.active && x.dir > 0 && x.s > g.b.s) || g.list.find((x) => x.active);
  const b = g.b; g.core.player.place(v.s - 9, v.off, 22); g.core.traffic.step(DT); g.run(1.5); const hits = g.count('hit'); assert.ok(hits >= 1 && hits <= 3, `${hits} events`); assert.equal(g.state.hits, hits); assert.ok(v.pause > 0 || v.calm > 0); b.crashed = false; g.run(20, () => { g.input.throttle = 0; }); assert.ok(v.speed > 1 || !v.active || g.core.traffic.chainToPlayer(v), 'drives on');
});

test('horn: the vehicle ahead moves over', () => {
  const g = makeGame({ vehicle: 'bullet', s: 700 }); const v = g.list.find((x) => x.active && x.dir > 0) || g.list[0]; assert.ok(v); g.core.player.place(v.s - 18, -1.85, v.speed); const off = v.off; g.input.horn = true; g.run(1.5, () => { g.input.throttle = 0.4; }); assert.ok(v.off < off - 0.15, `${off} -> ${v.off}`); assert.equal(g.count('horn'), 1);
});
