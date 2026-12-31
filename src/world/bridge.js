// Kallar bridge: the road ribbon runs straight across; this adds the concrete deck and girders, stone piers and abutments.
import * as THREE from 'three';
import { route } from '../core/route.js';
import { BRIDGE, SHOULDER, stationsIn } from './stations.js';
import { Builder } from './sweep.js';

export function createBridge(ctx, mats) {
  const concrete = new Builder(), stone = new Builder(), W = SHOULDER + 0.16, p = {}, st = stationsIn(BRIDGE.a, BRIDGE.b); if (st[0] > BRIDGE.a) st.unshift(BRIDGE.a);
  const mid = route.pointAt(route.river.s), water = mid.y - 5.2;
  // deck slab: fascia with a drip edge, then the soffit back to the middle; one half per side
  for (const side of [-1, 1]) concrete.sweep(side, [BRIDGE.a - 0.6, ...st.filter((s) => s > BRIDGE.a), BRIDGE.b + 0.6], (s) => { const w = route.halfWidthAt(s); return [[SHOULDER - 0.02, -0.02], [W, 0.02], [W, -0.42], [W - 0.18, -0.46], [-w, -0.40]]; }, { caps: false, base: -9 });
  // four girders under the slab
  for (const o of [-3.1, -1.05, 1.05, 3.1]) for (let i = 0; i < 6; i++) { const a = BRIDGE.a + 5 * i, s = a + 2.5; route.pointAt(s, o, p); concrete.box(p.x, p.z, p.h, mid.y - 1.28, p.y - 0.36, 0.2, 2.52, [0, 0]); }
  for (const s of [route.river.s - 6.2, route.river.s + 6.2]) { // piers, cut-water ends pointing up and down stream
    const h = route.headingAt(s); route.pointAt(s, 0, p); concrete.box(p.x, p.z, h, mid.y - 1.62, mid.y - 1.26, 4.5, 0.62, [0, 0]);
    stone.box(p.x, p.z, h, water - 2.6, mid.y - 1.6, 3.9, 0.55, [0, 0], 0.97); stone.box(p.x, p.z, h, water - 2.6, water + 0.55, 4.3, 0.85, [0, 0], 0.96);
    for (const e of [-1, 1]) { route.pointAt(s, e * 3.95, p); stone.box(p.x, p.z, h + Math.PI / 4, water - 2.6, water + 1.9, 0.42, 0.42, [0, 0], 0.9); }
  }
  for (const [s, d] of [[BRIDGE.a, -1], [BRIDGE.b, 1]]) { // abutments and wing walls
    const h = route.headingAt(s); route.pointAt(s + d * 0.35, 0, p); stone.box(p.x, p.z, h, water - 2.2, p.y - 0.42, route.halfWidthAt(s) + W, 0.55, [0, 0]);
    for (const side of [-1, 1]) for (let i = 0; i < 4; i++) { const q = route.pointAt(s + d * (0.9 + i * 1.5), side * (route.halfWidthAt(s) + 1.05), {}); stone.box(q.x, q.z, q.h, q.y - 4.4 + i * 0.7, q.y - 0.14, 0.24, 0.78, [0, 0]); }
  }
  const group = new THREE.Group(); group.name = 'bridge';
  for (const [b, m] of [[concrete, mats.concrete], [stone, mats.stone]]) { const o = new THREE.Mesh(b.build(), m); o.castShadow = o.receiveShadow = true; o.matrixAutoUpdate = false; group.add(o); }
  ctx.scene.add(group); return { group };
}
