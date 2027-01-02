// Dirt on the player's vehicle: it comes from the ground, by distance, and rain takes it off again
import test from 'node:test'; import assert from 'node:assert/strict';
import { createDirt, cleanUp, getDirty, CLEAN } from '../src/vehicles/dirt.js';
const go = (d, seconds, o, dt = 1 / 60) => { for (let t = 0; t < seconds; t += dt) getDirty(d, dt, o); return d; };
const DRY = { speed: 14, surface: 'road', rain: 0, wet: 0.45 };

test('a dry climb leaves dust, no mud, and dries out', () => { const d = go(createDirt(), 300, DRY); assert.ok(d.dust > 0.55 && d.dust <= 0.7); assert.equal(d.mud, 0); assert.ok(d.wet < 0.01); });
test('the verge dirties much faster than tarmac', () => { const a = go(createDirt(), 10, { ...DRY, surface: 'dirt' }), b = go(createDirt(), 10, DRY); assert.ok(a.dust > 0.7 && b.dust < 0.4); });
test('wet earth gives mud', () => { const d = go(createDirt(), 12, { speed: 12, surface: 'grass', rain: 0, wet: 0.9 }); assert.ok(d.mud > 0.5); });
test('rain wets at once, washes dust before mud, and never goes below zero', () => {
  const d = go(Object.assign(createDirt(), { dust: 1, mud: 1 }), 30, { speed: 12, surface: 'road', rain: 0.7, wet: 1 }); assert.ok(d.wet > 0.9); assert.ok(d.dust < d.mud && d.mud < 0.7);
  go(d, 200, { speed: 12, surface: 'road', rain: 0.7, wet: 1 }); assert.ok(d.dust >= 0 && d.dust < 0.05 && d.mud < 0.3);
});
test('standing still or paused adds nothing', () => { const d = go(createDirt(), 60, { ...DRY, speed: 0, surface: 'dirt' }); assert.equal(d.dust, CLEAN.dust); const e = { ...d }; getDirty(d, 0, { ...DRY, rain: 1 }); assert.deepEqual(d, e); });
test('the frame rate does not matter', () => { const o = { speed: 10, surface: 'dirt', rain: 0.4, wet: 0.9 }, a = go(createDirt(), 20, o, 1 / 60), b = go(createDirt(), 20, o, 1 / 20); for (const k of ['dust', 'mud', 'wet', 'wash']) assert.ok(Math.abs(a[k] - b[k]) < 0.03, k); });
test('a new ride starts clean', () => assert.deepEqual(cleanUp(go(createDirt(), 30, { ...DRY, surface: 'dirt' })), { ...CLEAN }));
