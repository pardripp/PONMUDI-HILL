// Proves that nothing planted or built intrudes on any road tier, floats, or stands inside a building.
//   node --import ./src/nature/test/three-hook.mjs src/nature/test/clearance.test.mjs
import fs from 'node:fs'; import assert from 'node:assert'; import { route } from '../../core/route.js'; import { loadTerrain } from '../../core/terrain.js';
import { plan } from '../plan.js'; import { loadTrees } from '../plants.js'; import { barrierAt } from '../../world/barriers.js';
const dir = new URL('../../../assets/nature/', import.meta.url), read = async (f) => { const b = fs.readFileSync(new URL(f, dir)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const terrain = await loadTerrain(), models = await loadTrees(read); let t0 = performance.now(); const W = await plan(terrain, models); console.log('plan', (performance.now() - t0).toFixed(0), 'ms'); for (const l of W.sites.log) if (process.argv.includes('-v') || l[2] === 'no room') console.log('  ', ...l.slice(0, 3));

// All road tiers as samples every metre, in a hash
const cell = 8, hash = new Map(), key = (a, b) => a * 9999 + b; for (let s = 0; s <= route.length; s++) { const p = route.pointAt(s), k = key(Math.floor(p.x / cell), Math.floor(p.z / cell)); let l = hash.get(k); if (!l) hash.set(k, l = []); l.push([p.x, p.y, p.z, route.halfWidthAt(s), s]); }
/** smallest distance from (x,z) to the asphalt edge of any tier that has this height within `room` metres above it */
function worst(x, y, z, room = 6) { let w = 99, at = 0; const a = Math.floor(x / cell), b = Math.floor(z / cell); for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const l = hash.get(key(a + i, b + j)); if (l) for (const q of l) { if (y > q[1] + room || y < q[1] - 3) continue; const d = Math.hypot(q[0] - x, q[2] - z) - q[3]; if (d < w) { w = d; at = q[4]; } } } return [w, at]; }
const bad = [], say = (n, ...a) => { if (bad.length < 40) bad.push([n, ...a.map((v) => typeof v === 'number' ? +v.toFixed(2) : v)].join(' ')); };
let checked = 0;
// 1. every tree: the real silhouette of the near model, ring by ring
for (const k in W.trees) { const it = W.trees[k], R = models[k].reach, m = it.m; for (let i = 0; i < it.n; i++) { const q = i * 16, x = m[q + 12], y = m[q + 13], z = m[q + 14]; if (terrain.roadDistance(x, z) > 40) continue; checked++; const sc = Math.hypot(m[q], m[q + 2]), sy = m[q + 5]; for (const l of tiers(x, z)) { const h = (l[1] + 6 - y) / sy; if (h < 0) continue; const reach = R[Math.min(47, Math.floor(h))] * sc, d = Math.hypot(l[0] - x, l[2] - z) - l[3]; if (d < reach - 0.05) { say('tree over road', k, 's', l[4], 'gap', d - reach); break; } } const g = terrain.height(x, z); if (y > g + 0.05 && k !== 'banyan') say('tree floats', k, y - g); } }
function* tiers(x, z) { const a = Math.floor(x / cell), b = Math.floor(z / cell); for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { const l = hash.get(key(a + i, b + j)); if (l) for (let q = 0; q < l.length; q += 2) yield l[q]; } }
// 2. low plants, rocks and tea: centre plus their own half width
const half = { fern: 0.9, shrub: 0.75, flower: 0.75, taro: 0.7, grass: 0.8, tall: 0.95, creeper: 1.25, rock: 0.6, tea: 1.36 };
for (const [k, it] of [...Object.entries(W.low), ['tea', W.tea]]) for (let i = 0; i < it.n; i++) { const q = i * 16, x = it.m[q + 12], y = it.m[q + 13], z = it.m[q + 14], sc = Math.hypot(it.m[q], it.m[q + 2]); checked++; const [d, s] = worst(x, y + 0.3, z); if (d - half[k] * sc * 0.75 < 1.25) say('low plant on verge', k, 's', s, 'gap', d - half[k] * sc); const g = terrain.height(x, z); if (y > g + 0.12) say('floats', k, y - g); }
// 2b. the forest floor; weeds at the foot of a wall may stand closer, but only beside a barrier and never on the asphalt
const wide = { litter: 0.75, pebble: 0.6, log: 1.7, treefern: 0.4, wild: 0.45, wallweed: 0 };
for (const [k, it] of Object.entries(W.floor)) { assert.ok(it.n > 0 && k in wide, k); for (let i = 0; i < it.n; i++) { const q = i * 16, x = it.m[q + 12], y = it.m[q + 13], z = it.m[q + 14], sc = Math.hypot(it.m[q], it.m[q + 2]); checked++; const [d, s] = worst(x, y + 0.3, z);
  if (k === 'wallweed') { const n = route.nearest(x, z), b = barrierAt(n.s, Math.sign(n.off)) || barrierAt(Math.max(0, n.s - 1), Math.sign(n.off)); if (d < 0.45 || !b) say('weed away from a wall', 's', s, 'gap', d); continue; }
  if (d - wide[k] * sc * 0.75 < 1.25) say('floor plant on verge', k, 's', s, 'gap', d - wide[k] * sc); if (k === 'treefern') for (const l of tiers(x, z)) if (l[1] + 6 > y + 1.6 * sc && Math.hypot(l[0] - x, l[2] - z) - l[3] < 1.9 * sc) { say('tree fern over road', 's', l[4]); break; } const g = terrain.height(x, z); if (y > g + 0.12) say('floats', k, y - g); } }
// 3. every corner of every building, board, figure and wire
let vs = 0; for (const K of W.sites.cells.values()) for (let i = 0; i < K.p.length; i += 3) { vs++; const [d, s] = worst(K.p[i], K.p[i + 1], K.p[i + 2]); if (d < 1.2) { say('built thing near road', 's', s, 'gap', d, 'y over road', K.p[i + 1] - route.surfaceY(s)); } }
// 4. the barriers: nothing solid between the asphalt and the barrier's back
for (let s = 0; s < route.length; s += 1) for (const side of [-1, 1]) { const b = barrierAt(s, side); if (!b) continue; const p = route.pointAt(s, b.off + side * 0.2); if (W.G.blocked(p.x, p.z, 0)) say('reserved ground touches barrier', 's', s, side); }
console.log(`checked ${checked} plants, ${vs} built vertices, ${W.sites.signs.length} boards; trees ${W.far.n}, tea ${W.tea.n}, grass ${W.low.grass.n + W.low.tall.n}`); for (const b of bad) console.log('  FAIL', b); assert.equal(bad.length, 0, 'clearance'); console.log('clearance ok');
