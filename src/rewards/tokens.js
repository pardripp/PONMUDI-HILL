// Festival things to collect: flowers, gold coins, paper stars, lamps, pinwheels, and paper boats in the rain.
// A dozen float over the road on every ride while their season is on. Driving through one pays and counts towards prizes.
import * as THREE from 'three';
import { SEASONS, TOKENS_A_RIDE, layTokens } from './catalog.js';

const paintOf = (geo, colour) => { const g = geo.index ? geo.toNonIndexed() : geo, c = new THREE.Color(colour), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
function join(list) { const out = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'color']) { const all = list.map((g) => g.attributes[k].array), a = new Float32Array(all.reduce((n, x) => n + x.length, 0)); let at = 0; for (const x of all) { a.set(x, at); at += x.length; } out.setAttribute(k, new THREE.BufferAttribute(a, 3)); } return out; }
const flat = (points, depth) => { const s = new THREE.Shape(); points.forEach(([x, y], i) => s[i ? 'lineTo' : 'moveTo'](x, y)); return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2); };
const starOf = (r, k, d) => flat(Array.from({ length: 10 }, (_, i) => { const q = i % 2 ? r * k : r, a = i / 10 * Math.PI * 2 + Math.PI / 2; return [Math.cos(a) * q, Math.sin(a) * q]; }), d);
/** A solid from corner points and faces of corner numbers */
const solid = (V, F) => { const P = []; for (const f of F) for (let i = 1; i + 1 < f.length; i++) for (const k of [f[0], f[i], f[i + 1]]) P.push(...V[k]); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); return g; };
const SHAPE = {
  onam() { const out = []; for (const [n, r, y, c, tilt] of [[12, 0.3, 0, '#f0860f', 0.25], [10, 0.22, 0.05, '#f6b21a', 0.6], [7, 0.13, 0.1, '#f9d24a', 1]]) for (let i = 0; i < n; i++) out.push(paintOf(new THREE.SphereGeometry(0.1, 6, 4).scale(0.75, 0.35, 1.25).translate(0, 0, r).rotateX(-tilt).translate(0, y, 0).rotateY(i / n * Math.PI * 2 + y * 9), c)); return join(out).rotateX(Math.PI / 2); },
  vishu() { const edge = new THREE.CylinderGeometry(0.34, 0.34, 0.07, 28).rotateX(Math.PI / 2), mark = starOf(0.19, 0.5, 0.1), ring = new THREE.TorusGeometry(0.28, 0.02, 6, 28); return join([paintOf(edge, '#e0a51e'), paintOf(ring.clone().translate(0, 0, 0.035), '#f9dc7c'), paintOf(ring.clone().translate(0, 0, -0.035), '#f9dc7c'), paintOf(mark, '#fbe59a')]); },
  xmas() { return join([paintOf(starOf(0.42, 0.45, 0.1), '#d9261c'), paintOf(starOf(0.27, 0.45, 0.16), '#f8d46a'), paintOf(starOf(0.12, 0.45, 0.2), '#fff3cf')]); },
  piravi() { const lamp = new THREE.LatheGeometry([[0.01, -0.42], [0.2, -0.42], [0.2, -0.37], [0.06, -0.33], [0.035, -0.1], [0.07, -0.05], [0.035, 0], [0.045, 0.06], [0.22, 0.1], [0.23, 0.14], [0.05, 0.12], [0.03, 0.24], [0.06, 0.28], [0.01, 0.38]].map(([x, y]) => new THREE.Vector2(x, y)), 20), out = [paintOf(lamp, '#cf9430')]; for (let i = 0; i < 5; i++) out.push(paintOf(new THREE.SphereGeometry(0.035, 6, 5).scale(1, 2, 1).translate(0, 0.2, 0.2).rotateY(i / 5 * Math.PI * 2), '#ffcf5a')); return join(out); },
  republic() { const out = []; for (let i = 0; i < 6; i++) out.push(paintOf(flat([[0, 0], [0.16, 0.16], [0.14, 0.4], [0, 0.3]], 0.03).rotateZ(i / 6 * Math.PI * 2), ['#e8761c', '#f6f4ec', '#1f8a4c'][i % 3])); out.push(paintOf(new THREE.SphereGeometry(0.06, 10, 8), '#24478f')); return join(out); },
  monsoon() { const V = [[-0.46, 0.12, 0], [0.46, 0.12, 0], [0, 0.06, 0.2], [0, 0.06, -0.2], [0, -0.16, 0], [-0.26, -0.12, 0], [0.26, -0.12, 0], [0, 0.4, 0], [-0.2, 0.02, 0], [0.2, 0.02, 0]]; return join([paintOf(solid(V, [[0, 5, 4, 2], [2, 4, 6, 1], [3, 4, 5, 0], [1, 6, 4, 3]]), '#f4f1e6'), paintOf(solid(V, [[8, 2, 9, 7], [9, 3, 8, 7]]), '#dfe9ee'), paintOf(solid(V, [[0, 2, 8], [1, 9, 2], [0, 8, 3], [1, 3, 9]]), '#c3d4dc')]); },
};
const RADIUS = 0.75, NEAR = 190, POOL = 6;

export function createTokens({ scene, route, bus, state: st, rewards, sim }) {
  const group = new THREE.Group(); group.name = 'tokens'; group.visible = false; scene.add(group);
  const mat = new THREE.MeshStandardMaterial({ name: 'token', vertexColors: true, roughness: 0.42, metalness: 0.15, color: new THREE.Color(1.45, 1.45, 1.45), side: THREE.DoubleSide });
  const pool = Array.from({ length: POOL }, () => { const m = new THREE.Mesh(new THREE.BufferGeometry(), mat); m.castShadow = true; m.visible = false; group.add(m); return m; }), pos = {}; let id = null, list = [], t = 0, n = 0, pop = null, lap = 0;
  const shape = () => { if (id === rewards.season) return; id = rewards.season; if (!id) return; const g = SHAPE[id](); for (const m of pool) { if (m.geometry !== g) m.geometry.dispose(); m.geometry = g; } };
  const lay = () => { const c = st.rules?.cfg, a = c?.start ?? route.startS, b = c?.goal ?? route.finishS; list = id ? layTokens(route, (Math.random() * 1e9) | 0, sim?.core?.way || 1, Math.min(a, b) + 140, Math.max(a, b) - 120) : []; };
  bus.on('mode', ({ mode, prev }) => { if (mode === 'countdown' && prev !== 'paused') { shape(); lay(); n = 0; lap = 0; pop = null; } });
  return {
    get list() { return list; },
    update(dt) {
      const p = st.player, on = !!id && !!p && ['ride', 'countdown', 'paused'].includes(st.mode); group.visible = on; if (!on) return; t += dt;
      if (st.rules?.lap > lap) { lap = st.rules.lap; lay(); } // the endless road: fresh ones each time round
      let k = 0; for (const o of list) {
        if ((o.got && pop?.o !== o) || Math.abs(o.s - p.s) > NEAR || k >= POOL) continue; const m = pool[k++], up = pop?.o === o ? pop.t / 0.45 : 0; route.pointAt(o.s, o.off, pos);
        m.visible = true; m.position.set(pos.x, pos.y + 1.45 + 0.1 * Math.sin(t * 2.2 + o.s) + up * 1.5, pos.z); m.rotation.y = p.heading + 0.75 * Math.sin(t * 1.7 + o.s) + up * 8; m.scale.setScalar(1.9 * (1 - up * up));
        if (st.mode !== 'ride' || o.got) continue; const dx = pos.x - p.x, dz = pos.z - p.z, s = Math.sin(p.heading), c = Math.cos(p.heading);
        const along = dx * s + dz * c; if (along < p.len / 2 + RADIUS && along > -p.len / 2 - RADIUS - Math.abs(p.speed || 0) * dt && Math.abs(dx * c - dz * s) < p.wid / 2 + RADIUS && Math.abs(pos.y - p.y) < 4) { o.got = true; n++; pop = { o, t: 0 }; bus.emit('token', { season: id, n, total: TOKENS_A_RIDE, one: SEASONS[id].one, many: SEASONS[id].many }); }
      }
      for (; k < POOL; k++) pool[k].visible = false; if (pop && (pop.t += dt) >= 0.45) pop = null;
    },
  };
}
