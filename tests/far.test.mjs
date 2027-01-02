// Simpler versions of far vehicles keep the shape and lose most of the triangles
import test from 'node:test'; import assert from 'node:assert/strict'; import '../src/nature/test/three-hook.mjs';
const THREE = await import('three'), { simplify } = await import('../src/vehicles/far.js');
const ball = (n) => new THREE.SphereGeometry(1, n, n / 2), box = (g) => { g.computeBoundingBox(); return g.boundingBox; };
test('fewer triangles, same size, nothing broken', () => {
  const geo = ball(96), g = simplify([{ geo, matrix: new THREE.Matrix4().makeTranslation(0, 1, 0) }], 0.15), b = box(g), I = g.index.array, n = g.attributes.position.count;
  assert.ok(I.length < geo.index.count / 4, `${I.length} of ${geo.index.count}`); assert.ok(I.every((i) => i < n)); assert.ok(Array.from(g.attributes.position.array).every(Number.isFinite));
  assert.ok(Math.abs(b.max.y - 2) < 0.08 && Math.abs(b.min.y) < 0.08 && Math.abs(b.max.x - 1) < 0.08);
});
test('a mirrored part still faces outwards', () => {
  const g = simplify([{ geo: ball(32), matrix: new THREE.Matrix4().makeScale(-1, 1, 1) }], 0.1), P = g.attributes.position, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(); let out = 0, all = 0;
  for (let t = 0; t < g.index.count; t += 3) { [a, b, c].forEach((v, k) => v.fromBufferAttribute(P, g.index.getX(t + k))); const m = a.clone().add(b).add(c), n = b.clone().sub(a).cross(c.clone().sub(a)); all++; if (n.dot(m) > 0) out++; } assert.ok(out / all > 0.95, `${out} of ${all}`);
});
