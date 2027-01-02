// What can be fitted on a vehicle, and the seed and amount of the passing traffic
import test from 'node:test'; import assert from 'node:assert/strict';
import { PARTS, lookOf, partSlot, partsFor } from '../src/vehicles/look.js'; import { VEHICLES } from '../src/core/config.js'; import { createSettings } from '../src/core/settings.js';
const from = (o) => lookOf((slot) => o[slot], 'van');

test('nothing fitted means as it came', () => { const L = from({}); assert.equal(L.finish.coat, undefined); assert.equal(L.stripes, 0); assert.equal(L.rims.c, undefined); for (const k of ['tint', 'lamps', 'glow', 'dirt']) assert.equal(L[k], null); });
test('every listed value gives something usable', () => { for (const [p, P] of Object.entries(PARTS)) if (P.list) { assert.ok(Object.hasOwn(P.list, P.def), p); for (const id in P.list) { const L = from({ [partSlot(p, 'van')]: id }); assert.ok(L && !JSON.stringify(L).includes('undefined')); if (p === 'glow' && id !== 'none') assert.match(L.glow, /^#[0-9a-f]{6}$/i); } } });
test('free colours work, nonsense is ignored', () => { assert.equal(from({ 'glow:van': '#12ab9f' }).glow, '#12ab9f'); assert.equal(from({ 'lamps:van': '#fff000' }).lamps, '#fff000'); const L = from({ 'glow:van': 'url(x)', 'finish:van': 'constructor', 'tint:van': 7, 'dirt:van': 'x', 'stripeColour:van': '#12' }); assert.equal(L.glow, null); assert.equal(L.finish.coat, undefined); assert.equal(L.dirt, null); assert.match(L.stripeColour, /^#/); });
test('dirt is held between 0 and 1', () => { assert.equal(from({ 'dirt:van': 0 }).dirt, 0); assert.equal(from({ 'dirt:van': 9 }).dirt, 1); });
test('two-wheelers have no glass to tint', () => { for (const k in VEHICLES) assert.ok(partsFor(k).includes('finish')); assert.ok(!partsFor('bullet').includes('tint') && partsFor('ksrtc').includes('tint')); });
test('settings: traffic takes a name or a share, the seed a whole number', () => {
  const load = (o) => { globalThis.localStorage = { getItem: () => JSON.stringify(o), setItem() {} }; return createSettings({ emit() {} }); };
  assert.equal(load({ traffic: 0.35, trafficSeed: 12 }).traffic, 0.35); assert.equal(load({ trafficSeed: 12 }).trafficSeed, 12); assert.equal(load({ traffic: 4 }).traffic, 'full'); assert.equal(load({ trafficSeed: -2.5 }).trafficSeed, 0); delete globalThis.localStorage;
});
