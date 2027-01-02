// Festival decorations: garlands over the road at a few straight places. Built only while a festival is on.
import * as THREE from 'three';
import { HANGING, bambooPole } from '../props/make.js';
import { Prop, tube, propMaterial } from '../props/kit.js';
import { createTokens } from './tokens.js';

/** Garlands and the things to collect. Follows the calendar, also when the game stays open past midnight */
export function createDecor(ctx) {
  const tokens = createTokens(ctx); let mesh = null, id = null;
  const hang = () => { const f = ctx.rewards.festival; if ((f?.id || null) === id) return; id = f?.id || null; if (mesh) { ctx.scene.remove(mesh); for (const m of mesh.children) m.geometry.dispose(); } mesh = f && garlands(ctx, f); };
  hang(); ctx.bus.on('season', hang); /** Strings far up the road are left out: no one can make them out, and Low draws no shadow for them */
  const update = (dt) => { if (mesh) { const low = ctx.quality?.name === 'low', far = low ? 230 : 500, c = ctx.camera?.position; if (c) for (const m of mesh.children) { m.visible = m.position.distanceTo(c) < far; m.castShadow = !low; } } return tokens.update(dt); };
  return { tokens, update };
}
/** One mesh per string across the road, so the ones out of sight cost nothing */
function garlands({ scene, route, terrain }, fest) {
  const all = new THREE.Group(); all.name = 'festival'; scene.add(all);
  const calm = (s) => { let best = s, k = 9; for (let q = s; q < s + 160; q += 8) { const c = Math.abs(route.curvatureAt(q)) + Math.abs(route.curvatureAt(q + 12)); if (c < k) { k = c; best = q; } } return best; }, up = new THREE.Vector3(0, 1, 0), A = new THREE.Vector3();
  for (const s of [route.startS + 22, route.startS + 900, 2400, 4000, 5400, route.finishS - 190].map(calm)) {
    const o = new Prop(), mid = new THREE.Vector3(), w = route.halfWidthAt(s) + 0.9, ends = [w, -w].map((off) => { const p = route.pointAt(s, off); return { p: { ...p }, foot: Math.min(p.y, terrain.height(p.x, p.z)) - 0.4, top: new THREE.Vector3(p.x, route.surfaceY(s) + 6.3, p.z) }; }); mid.copy(ends[0].top).add(ends[1].top).multiplyScalar(0.5);
    for (const e of ends) { e.top.sub(mid); const h = 7.1 + e.p.y - e.foot; o.put(bambooPole(h, 0.07, h - 0.7), { at: [e.top.x, e.foot - mid.y, e.top.z] }); }
    const n = 14, [L, R] = ends.map((e) => e.top), at = (t, v) => v.lerpVectors(L, R, t).setY(L.y + (R.y - L.y) * t - 0.55 * 4 * t * (1 - t)), yaw = Math.atan2(-(R.z - L.z), R.x - L.x);
    o.add(tube(Array.from({ length: 21 }, (_, i) => at(i / 20, A).toArray()), 0.016, 5), { tex: 'rope', col: '#b59a68', rep: [1, 90] });
    for (let i = 0; i < n; i++) { at((i + 0.5) / n, A); o.put(HANGING[fest.id](i), { at: [A.x, A.y, A.z], rot: [0, yaw, 0] }); }
    const m = new THREE.Mesh(o.build(), propMaterial()); m.position.copy(mid); m.castShadow = true; m.updateMatrix(); m.matrixAutoUpdate = false; m.geometry.computeBoundingSphere(); all.add(m);
  }
  return all;
}
