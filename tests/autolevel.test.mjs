import test from 'node:test'; import assert from 'node:assert/strict';
import { createAutoLevel } from '../src/core/autolevel.js';
const box = () => { const m = {}; return { getItem: (k) => m[k] ?? null, setItem: (k, v) => { m[k] = v; } }; }, play = (a, ms, seconds, o) => { const out = []; for (let t = 0; t < seconds * 1000; t += ms) { const r = a.frame(ms, o); if (r) out.push(r); } return out; };
const O = { level: 'high', auto: true };
test('single long frames change nothing', () => { const a = createAutoLevel({ guess: 'high' }); for (let i = 0; i < 2000; i++) assert.equal(a.frame(i % 30 ? 16.7 : 400, O), null); assert.equal(a.scale, 1); });
test('a slow device gets a smaller picture first, then a lower level', () => { const a = createAutoLevel({ guess: 'high' }), did = play(a, 30, 25, O); assert.deepEqual(did.slice(0, 5), ['size', 'size', 'size', 'size', 'tier']); assert.equal(a.tier, 'medium'); });
test('while driving the level stays, unless it crawls', () => { const a = createAutoLevel({ guess: 'high' }); assert.ok(!play(a, 30, 40, { ...O, busy: true }).includes('tier')); const b = createAutoLevel({ guess: 'high' }); assert.ok(play(b, 50, 40, { ...O, busy: true }).includes('tier')); });
test('a level the player chose is never changed', () => { const a = createAutoLevel({ guess: 'high' }); assert.ok(!play(a, 60, 40, { level: 'high', auto: false }).includes('tier')); });
test('it rests after a start', () => { const a = createAutoLevel({ guess: 'high' }); a.rest(3000); assert.deepEqual(play(a, 30, 2.9, O), []); });
test('what it learned is used next time, on the same chip and for two weeks', () => {
  const store = box(), a = createAutoLevel({ guess: 'high', chip: 'x', store, now: () => 0 }); play(a, 30, 13, O); assert.equal(a.tier, 'medium'); play(a, 30, 2, { level: 'medium', auto: true });
  const b = createAutoLevel({ guess: 'high', chip: 'x', store, now: () => 1e6 }); b.recall('medium'); assert.equal(b.tier, 'medium'); assert.equal(b.scale, a.scale); b.recall('high'); assert.equal(b.scale, 1);
  assert.equal(createAutoLevel({ guess: 'high', chip: 'y', store, now: () => 1e6 }).tier, 'high'); assert.equal(createAutoLevel({ guess: 'high', chip: 'x', store, now: () => 20 * 864e5 }).tier, 'high');
});
