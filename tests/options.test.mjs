// Scene options: old and damaged saves, and the rule that an easier ride is not compared with the others.
import test from 'node:test'; import assert from 'node:assert/strict';
import { SCENE, SCENE_DEF, tidyScene, sceneOk, isEased, tuneQuality, evenScene } from '../src/core/options.js';
import { createSettings } from '../src/core/settings.js'; import { createBus } from '../src/core/bus.js'; import { QUALITY } from '../src/core/config.js';
import { makeGame } from '../src/sim/tests/harness.mjs';
const KEY = 'ponmudi_v2_settings', fresh = (saved) => { const m = new Map(saved ? [[KEY, saved]] : []); globalThis.localStorage = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; const bus = createBus(); return { bus, s: createSettings(bus), m }; };

test('settings saved by an older version keep their values and get the designed scene', () => { const { s } = fresh('{"volume":0.3,"traffic":"light","swap":true}'); assert.equal(s.volume, 0.3); assert.equal(s.traffic, 'light'); assert.equal(s.swap, true); assert.deepEqual(s.scene, { ...SCENE_DEF }); });
test('a damaged scene is repaired value by value', () => { assert.deepEqual(tidyScene({ time: 'dusk', weather: 'toString', fog: 9, seed: 1.5, junk: 1, homes: 'earth' }), { ...SCENE_DEF, time: 'dusk', homes: 'earth' }); for (const bad of [null, 5, 'x', [], undefined]) assert.deepEqual(tidyScene(bad), { ...SCENE_DEF }); });
test('a change is checked, saved and announced once', () => {
  const { bus, s, m } = fresh(), got = []; bus.on('settings', (e) => got.push(e)); s.setScene('time', 'dusk'); s.setScene('time', 'dusk'); s.setScene('time', 'noon'); s.setScene('fog', 3); s.setScene('nope', 1);
  assert.deepEqual(got, [{ key: 'scene', name: 'time', value: 'dusk' }]); assert.equal(JSON.parse(m.get(KEY)).scene.time, 'dusk'); s.reset(); assert.deepEqual(s.scene, { ...SCENE_DEF });
});
test('every listed value is allowed, and every option has a default', () => { for (const k in SCENE) { assert.ok(sceneOk(k, SCENE_DEF[k]), k); for (const v in SCENE[k]) assert.ok(sceneOk(k, v)); } });
test('only what makes the road easier marks a ride as eased', () => {
  const on = (o = {}, traffic = 'full') => isEased({ traffic, scene: { ...SCENE_DEF, ...o } }); assert.equal(on(), false);
  for (const o of [{ time: 'night' }, { weather: 'rain' }, { weather: 'mist' }, { fog: 1.4 }, { shadows: 'soft' }, { particles: 'few' }, { texture: 'light' }, { homes: 'bright' }, { seed: 7 }]) assert.equal(on(o), false, JSON.stringify(o));
  for (const o of [{ weather: 'clear' }, { weather: 'dusty' }, { weather: 'breezy' }, { fog: 0.9 }]) assert.equal(on(o), true, JSON.stringify(o)); assert.equal(on({}, 'light'), true); assert.equal(on({}, 'medium'), true);
});
test('a live race has the designed weather and mist, and keeps the rest of the look', () => { const s = evenScene({ ...SCENE_DEF, weather: 'clear', fog: 0.5, homes: 'earth' }); assert.deepEqual(s, { ...SCENE_DEF, homes: 'earth' }); assert.equal(isEased({ traffic: 'full', scene: s }), false); });
test('the designed scene leaves every graphics level as it was', () => { for (const q of Object.values(QUALITY)) { const t = tuneQuality(q, SCENE_DEF); for (const k in q) assert.deepEqual(t[k], q[k]); assert.equal(t.detail, q.name === 'low' ? 'light' : 'full'); } });
test('weather picked for its looks does not change the grip', () => {
  const run = (env) => { const g = makeGame({ traffic: null }); Object.assign(g.state.env, env); g.input.throttle = 1; g.input.steer = 0.3; g.run(4); return [g.b.x, g.b.z]; };
  assert.deepEqual(run({ wet: 1, slick: 0.4 }), run({ wet: 0, slick: 0.4 })); assert.notDeepEqual(run({ wet: 0, slick: 1 }), run({ wet: 0, slick: 0 }));
});

test('the garage sells every detail the vehicles can show, and no more', async () => {
  const { SHOP, LOOKS, looksFor, freeOf, slotOf } = await import('../src/rewards/catalog.js'), { PARTS, lookOf } = await import('../src/vehicles/look.js'), { VEHICLES } = await import('../src/core/config.js');
  assert.deepEqual(Object.keys(LOOKS).sort(), Object.keys(PARTS).filter((p) => PARTS[p].list).sort());
  for (const t in LOOKS) { assert.deepEqual(Object.keys(SHOP[t]), Object.keys(PARTS[t].list)); assert.equal(freeOf(t), PARTS[t].def); for (const id in SHOP[t]) { const w = SHOP[t][id]; assert.ok(w.name, id); if (id !== freeOf(t)) assert.ok(Number.isFinite(w.price), `${t}:${id}`); } }
  for (const k in VEHICLES) assert.ok(looksFor(k).length >= 6); assert.equal(slotOf('rims', 'van'), 'rims:van'); assert.equal(lookOf((s) => ({ 'glow:van': 'blue' })[s], 'van').glow, SHOP.glow.blue.c);
});
