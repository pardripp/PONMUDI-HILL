// Geometry safety net for src/world: node --test src/world/world.test.mjs
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import { registerHooks } from 'node:module';
registerHooks({ resolve(s, c, next) { return s === 'three' ? { url: new URL('../../vendor/three.module.js', import.meta.url).href, shortCircuit: true } : next(s, c); } }); // same mapping as index.html
const { route } = await import('../core/route.js'), { loadTerrain } = await import('../core/terrain.js'), { buildBarriers } = await import('./barrier-mesh.js'), { buildTerrain } = await import('./terrain-geo.js'), { barrierAt, RUNS } = await import('./barriers.js'), { outside, FAR_REACH } = await import('./far-mountains.js');
const T = await loadTerrain(), ground = await buildTerrain(T);

test('no barrier, wall, drain or kerb geometry reaches the asphalt of ANY tier', () => {
  for (const c of buildBarriers().values()) for (const k of ['concrete', 'stone', 'steel']) { const p = c[k].p; for (let i = 0; i < p.length; i += 3) {
    const n = route.nearest(p[i], p[i + 2]); if (!n || n.s < 1 || n.s > route.length - 1) continue; // the end blocks stand across the road on purpose
    assert.ok(Math.abs(n.off) > route.halfWidthAt(n.s) + 0.08, `${k} at s ${n.s.toFixed(1)} off ${n.off.toFixed(2)}`); } }
});
test('barrier meshes stand on the ground: no foot hangs in the air', () => {
  for (const r of RUNS) { if (r.kind === 'bridge') continue; for (let s = r.a + 0.5; s < r.b; s += 2) { const b = barrierAt(s, r.side), p = route.pointAt(s, b.off), g = T.height(p.x, p.z) - p.y; if (route.onBridge(s, 1)) continue; assert.ok(g > -0.45 && g < 0.6, `${r.kind} s ${s} ground ${g.toFixed(2)}`); } }
});
test('ground sheet: finite, faces up, never lies over the road', () => {
  const { pos, nor, index } = ground; for (const v of pos) assert.ok(Number.isFinite(v)); for (let i = 1; i < nor.length; i += 3) assert.ok(nor[i] > 0);
  for (let t = 0; t < index.length; t += 3) { const [a, b, c] = [index[t] * 3, index[t + 1] * 3, index[t + 2] * 3], x = (pos[a] + pos[b] + pos[c]) / 3, z = (pos[a + 2] + pos[b + 2] + pos[c + 2]) / 3; if (T.roadDistance(x, z) > 12) continue; const n = route.nearest(x, z); if (!n || route.onBridge(n.s, 0.7) || n.s < 1 || n.s > route.length - 1) continue; assert.ok(Math.abs(n.off) > route.halfWidthAt(n.s) + 1.1, `triangle over road at s ${n.s.toFixed(1)} off ${n.off.toFixed(2)}`); }
});
test('ground sheet is watertight: every inner edge has two triangles', () => {
  const { pos, index, edge } = ground, E = new Map(); for (let t = 0; t < index.length; t += 3) for (const [i, j] of [[0, 1], [1, 2], [2, 0]]) { const a = index[t + i], b = index[t + j], k = a < b ? a * 2 ** 21 + b : b * 2 ** 21 + a; E.set(k, (E.get(k) || 0) + 1); }
  let open = 0; for (const [k, n] of E) if (n === 1) { const a = Math.floor(k / 2 ** 21), b = k % 2 ** 21; if (edge[a] && edge[b]) continue; const x = pos[a * 3], z = pos[a * 3 + 2]; if (outside(T.bounds, x, z) > FAR_REACH - 700) continue; open++; console.log('open edge', [a, b].map((v) => [pos[v * 3].toFixed(1), pos[v * 3 + 1].toFixed(2), pos[v * 3 + 2].toFixed(1), edge[v], (route.nearest(pos[v * 3], pos[v * 3 + 2]) || {}).s])); } // the road edge and the far horizon are allowed to be open
  assert.equal(open, 0);
});
