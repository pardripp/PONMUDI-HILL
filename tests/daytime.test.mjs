import test from 'node:test';
import assert from 'node:assert/strict';
import { TIMES, SHADOWS, applyDaytime } from '../src/core/daytime.js';
import { SCENE, SCENE_DEF } from '../src/core/options.js';

const at = (scene, env = {}, only) => applyDaytime(env, { scene }, only);

test('every time and shadow in the settings is one the world knows', () => {
  assert.deepEqual([...TIMES].sort(), Object.keys(SCENE.time).sort()); assert.deepEqual([...SHADOWS].sort(), Object.keys(SCENE.shadows).sort());
  const e = at(SCENE_DEF); assert.equal(e.time, 'own'); assert.equal(e.lamps, 0); assert.equal(e.dark, false); assert.equal(e.shadows, 'normal');
});

test('lamps are on at dusk and at night only, and only night is dark', () => {
  for (const time of TIMES) { const e = at({ time }); assert.equal(e.lamps, time === 'dusk' || time === 'night' ? 1 : 0, time); assert.equal(e.dark, time === 'night', time); }
});

test('a night ride is always night, and choosing night is not a night ride', () => {
  for (const time of TIMES) { const e = at({ time }, { night: true }); assert.equal(e.time, 'night'); assert.equal(e.dark, true); assert.equal(e.lamps, 1); }
  assert.equal(at({ time: 'night' }, { night: false }).night, false);
  assert.equal(at({ time: 'night' }, { night: true }, 'midday').time, 'night');
});

test('a damaged setting shows the hill as it was designed', () => { const e = at({ time: 'noon', shadows: 7 }); assert.equal(e.time, 'own'); assert.equal(e.shadows, 'normal'); assert.equal(applyDaytime({}, null).time, 'own'); });
