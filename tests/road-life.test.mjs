// Smoke, dust and sparks of the vehicles around you, and what a passing vehicle looks like on each trip
import test from 'node:test'; import assert from 'node:assert/strict';
import '../src/nature/test/three-hook.mjs'; import { createRoadLife } from '../src/fx/road.js';
const { LOOKS, pick, varied } = await import('../src/vehicles/vary.js');
function world({ player = {}, traffic = [], wet = 0 } = {}) {
  const puffs = [], bursts = [], v3 = { copy() { return v3; }, x: 0, y: 0.5, z: 0 }, state = { env: { wet }, traffic, player: { x: 0, y: 0, z: 0, heading: 0, speed: 0, surface: 'road', ...player } };
  return { puffs, bursts, run: createRoadLife({ state, route: { halfWidthAt: () => 3.2 }, v3, put: (...a) => { assert.ok(a.flat().every(Number.isFinite)); puffs.push(a); }, sparks: { burst: (...a) => { assert.ok(a.every(Number.isFinite)); bursts.push(a); } } }) };
}
const eye = Array(16).fill(0), lorry = (o) => ({ active: true, kind: 'lorry', x: 0, y: 0, z: 10, s: 10, off: 1.5, dir: 1, heading: 0, speed: 10, accLon: 0, model: { anchors: { exhaust: [{}] }, object: { localToWorld() {} } }, ...o }), count = (o, k = 1) => { const w = world(o); for (let i = 0; i < 300; i++) w.run(1 / 30, eye, k); return w; };
test('a lorry that pulls smokes more than one that rolls', () => assert.ok(count({ traffic: [lorry({ accLon: 1.2 })] }).puffs.length > 2 * count({ traffic: [lorry({})] }).puffs.length));
test('dust from the verge, none in the rain', () => { const n = (o, w = 0) => count({ wet: w, traffic: [lorry({ model: null, ...o })] }).puffs.length; assert.ok(n({ off: 2.8 }) > 2 * n({})); assert.equal(n({ off: 2.8 }, 1), 0); });
test('far vehicles and Low cost nothing', () => { assert.equal(count({ traffic: [lorry({ z: 90, accLon: 1 })] }).puffs.length, 0); assert.equal(count({ traffic: [lorry({ accLon: 1 })], player: { crashed: true, speed: 8 } }, 0.4).puffs.length, 0); });
test('a machine sliding on its side throws sparks until it stops', () => { assert.ok(count({ player: { crashed: true, speed: 8 } }).bursts.length > 20); assert.equal(count({ player: { crashed: true, speed: 0.5 } }).bursts.length, 0); assert.equal(count({ player: { speed: 8 } }).bursts.length, 0); });
test('paint is picked by how common it is', () => { const n = {}; for (let i = 0; i < 1000; i++) { const c = pick(LOOKS.car.paint, (i + 0.5) / 1000); n[c] = (n[c] || 0) + 1; } assert.ok(n['#dcdcd7'] > 280 && Object.keys(n).length === Object.keys(LOOKS.car.paint).length); });
test('the same trip always looks the same, another one differs', () => { const see = (k) => { const o = []; const wear = varied({ ...LOOKS.car, load: 0 }, { paint: (c) => o.push(c), dirt: (a, b) => o.push(a, b) }, { rims: (r) => o.push(r) }); o.length = 0; wear(k); return o.join(); }; assert.equal(see(1234), see(1234)); assert.notEqual(see(1234), see(99)); });
