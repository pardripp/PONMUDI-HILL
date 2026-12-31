// Wildlife: it shows up, holds the traffic for a few seconds, then lets everyone go. Nobody is ever driven through.
import test from 'node:test'; import assert from 'node:assert/strict';
import { makeGame, crudeHuman, route, DT } from './harness.mjs';
import { boxOverlap } from '../collisions.js';
import { SPECIES } from '../wildlife.js';

const site = (g, from, s0) => { for (let s = s0; s < route.finishS - 80; s++) if (g.core.wild.open[from > 0 ? 1 : 0][s]) return s; throw new Error('no site'); };
for (const kind of Object.keys(SPECIES)) test(`${kind}: traffic waits, then drives on`, (t) => {
  const g = makeGame({ vehicle: 'kaadan', s: 1500 }), h = crudeHuman(g); g.run(2, h); const s = site(g, 1, Math.round(g.b.s + 130)); g.core.wild.start(kind, s, 1, 1);
  let stopped = 0, touch = 0, moved = false; g.run(45, () => { h(); const ev = g.core.wild.event; if (ev && Math.abs(g.b.s - s) < 45 && g.b.u < 1) stopped += DT; if (g.b.s > s + 12) moved = true;
    for (const a of g.core.wild.list) if (a.active) { assert.ok([a.x, a.z, a.h, a.off, a.speed].every(Number.isFinite)); for (const v of [g.b, ...g.list.filter((x) => x.active)]) if (Math.abs(v.s - a.s) < 12) touch = Math.max(touch, boxOverlap(v, a)); } });
  t.diagnostic(`held for ${stopped.toFixed(1)} s, closest overlap ${touch.toFixed(2)}`); assert.ok(moved, 'road never cleared'); assert.ok(stopped < 11, `held ${stopped}`); assert.ok(touch <= 0.02, `touched ${touch}`); assert.ok(g.count('wild') >= 1);
});
test('a full ride meets several kinds of animal', (t) => {
  const seen = {}; for (const vehicle of ['bullet', 'kaadan']) { const g = makeGame({ vehicle, s: 20 }), h = crudeHuman(g); let time = 0; while (!g.count('finish') && time < 1500) { h(); g.step(); time += DT; assert.ok(!g.bad()); } for (const l of g.log) if (l[0] === 'wild') seen[l[1].kind] = (seen[l[1].kind] || 0) + 1; t.diagnostic(`${vehicle}: ${time.toFixed(0)} s, animals ${g.count('wild')}, overtakes ${g.count('overtake')}, hits ${g.count('hit')}`); assert.ok(g.count('wild') >= 3); assert.ok(g.count('finish'), 'finished'); }
  t.diagnostic(JSON.stringify(seen)); assert.ok(Object.keys(seen).length >= 3);
});
test('ramming an elephant: you bounce, it does not', () => {
  const g = makeGame({ vehicle: 'kaadan', s: 1500, traffic: null }), s = site(g, 1, 1600); g.core.player.place(s - 60, -1.85, 0); g.core.step(DT); g.core.wild.start('elephant', s, 1, 1); g.run(9); g.core.player.place(s - 25, -1.2, 18); g.input.throttle = 1; let deep = 0; g.run(3, () => { for (const a of g.core.wild.list) if (a.active) deep = Math.max(deep, boxOverlap(g.b, a)); }); assert.ok(deep < 0.05, `${deep}`); assert.ok(g.count('hit') >= 1);
});
