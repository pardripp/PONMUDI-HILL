// Simpler versions of the passing vehicles, made from the real model when it is built: nobody can see a door handle at
// 60 metres. Corners that share a small cube, a colour and a facing become one corner, and everything hard (body, wheels,
// lamps) becomes one mesh, so a far vehicle costs about a fifth of the triangles and a third of the draw calls.
import * as THREE from 'three';
import { FINISH, FINISH_COUNT } from './materials.js';
import { PEOPLE } from './people.js';

/** From how many metres they are drawn simple, and simplest */
const AT = { low: [16, 45], medium: [28, 80], high: [45, 120] };
const v = new THREE.Vector3(), n = new THREE.Vector3(), c = new THREE.Color(), LENS = { head: '#dcd9cc', tail: '#7d1410', amber: '#b0560f', rev: '#cfccc2' }, lensU = (FINISH.lens + 0.5) / FINISH_COUNT;
/** parts: [{ geo, matrix, lens }]. cell = size of the small cubes in metres. skinned look (uv pictures) keeps its seams */
export function simplify(parts, cell, picture = false) {
  const at = new Map(), P = [], N = [], C = [], U = [], S = [], W = [], I = []; const half = 128;
  for (const { geo, matrix, lens } of parts) {
    const a = geo.attributes, ix = geo.index?.array, count = ix ? ix.length : a.position.count, end = Math.min(count, geo.drawRange.start + geo.drawRange.count), map = new Int32Array(a.position.count).fill(-1), nm = new THREE.Matrix3().getNormalMatrix(matrix), tint = lens && c.set(LENS[lens] || LENS.head).clone();
    const vertex = (i) => {
      if (map[i] >= 0) return map[i]; v.fromBufferAttribute(a.position, i).applyMatrix4(matrix); n.fromBufferAttribute(a.normal, i).applyMatrix3(nm).normalize();
      const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z), face = ax > ay && ax > az ? (n.x > 0 ? 0 : 1) : ay > az ? (n.y > 0 ? 2 : 3) : n.z > 0 ? 4 : 5, u = lens ? lensU : a.uv ? a.uv.getX(i) : 0, w = a.uv ? a.uv.getY(i) : 0, r = tint ? tint.r : a.color ? a.color.getX(i) : 1, g = tint ? tint.g : a.color ? a.color.getY(i) : 1, b = tint ? tint.b : a.color ? a.color.getZ(i) : 1;
      const q = picture ? (Math.floor(u * 32) & 31) * 32 + (Math.floor(w * 32) & 31) : ((Math.sqrt(r) * 7.99) & 7) * 64 * 32 + ((Math.sqrt(g) * 7.99) & 7) * 8 * 32 + ((Math.sqrt(b) * 7.99) & 7) * 32 + (Math.floor(u * FINISH_COUNT) & 31);
      const key = (((Math.round(v.x / cell) + half) * 256 + Math.round(v.y / cell) + half) * 256 + Math.round(v.z / cell) + half) * 8 * 16384 + face * 16384 + q; let k = at.get(key);
      if (k === undefined) { k = W.length; at.set(key, k); P.push(0, 0, 0); N.push(0, 0, 0); C.push(r, g, b); U.push(u, w); S.push(0); W.push(0); }
      P[k * 3] += v.x; P[k * 3 + 1] += v.y; P[k * 3 + 2] += v.z; N[k * 3] += n.x; N[k * 3 + 1] += n.y; N[k * 3 + 2] += n.z; S[k] += a.shade ? a.shade.getX(i) : 0; W[k]++; return map[i] = k;
    };
    const flip = matrix.determinant() < 0, seen = at.tris ||= new Set(); for (let t = geo.drawRange.start; t + 2 < end; t += 3) { const x = vertex(ix ? ix[t] : t), y = vertex(ix ? ix[t + 1] : t + 1), z = vertex(ix ? ix[t + 2] : t + 2); if (x === y || y === z || z === x) continue; const lo = Math.min(x, y, z), hi = Math.max(x, y, z), key = lo * 2 ** 34 + hi * 2 ** 17 + (x + y + z - lo - hi); if (seen.has(key)) continue; seen.add(key); if (flip) I.push(x, z, y); else I.push(x, y, z); }
  }
  for (let k = 0; k < W.length; k++) { const w = 1 / W[k]; P[k * 3] *= w; P[k * 3 + 1] *= w; P[k * 3 + 2] *= w; S[k] *= w; const l = 1 / (Math.hypot(N[k * 3], N[k * 3 + 1], N[k * 3 + 2]) || 1); N[k * 3] *= l; N[k * 3 + 1] *= l; N[k * 3 + 2] *= l; }
  const g = new THREE.BufferGeometry(), F = (A, s) => new THREE.Float32BufferAttribute(A, s); g.setAttribute('position', F(P, 3)); g.setAttribute('normal', F(N, 3)); g.setAttribute('uv', F(U, 2)); if (!picture) { g.setAttribute('color', F(C, 3)); g.setAttribute('shade', F(S, 1)); } g.setIndex(I); g.computeBoundingSphere(); return g;
}

const made = new WeakMap(), from = (key, make) => { let g = made.get(key); if (!g) made.set(key, g = make()); return g; };
/** Gives a traffic model its far versions. They switch by themselves, by how large the vehicle is on the screen. */
export function addFar(model, ctx) {
  const hard = [], folk = [], gone = [], all = []; model.object.updateMatrixWorld(true);
  model.object.traverse((m) => { if (!m.isMesh) return; if (m.isSkinnedMesh) return; const lamp = m.userData.lamp; if (lamp?.mesh === m) { hard.push(m); gone.push(m); } else if (lamp) return; else if (m.userData.load) return; else if (/^veh-uber/.test(m.material.name)) { hard.push(m); all.push(m); } else if (m.material === PEOPLE.crowd) folk.push(m); });
  const main = all.reduce((a, b) => (!a || b.geometry.index.count > a.geometry.index.count ? b : a), null); if (!main) return model;
  const root = main.parent, back = root.matrixWorld.clone().invert(), rel = (m) => ({ geo: m.geometry, matrix: new THREE.Matrix4().multiplyMatrices(back, m.matrixWorld), lens: m.userData.lamp?.mesh === m ? m.userData.lamp.k : null });
  const L = [0.08, 0.19].map((cell, k) => {
    const list = [Object.assign(new THREE.Mesh(from(main.geometry, () => [])[k] ||= simplify(hard.map(rel), cell), main.material), { castShadow: true, receiveShadow: true })]; list[0].name = 'far';
    for (const f of folk) { const o = new THREE.Mesh(from(f.geometry, () => [])[k] ||= simplify([{ geo: f.geometry, matrix: new THREE.Matrix4() }], k ? 0.13 : 0.06, true), f.material); o.receiveShadow = true; o.position.copy(f.position); o.userData.at = f.parent; list.push(o); }
    for (const o of list) { o.visible = false; (o.userData.at || root).add(o); } return list;
  });
  const near = [...all, ...folk], move = model.update, eye = new THREE.Vector3(), me = new THREE.Vector3(); let now = 0;
  const show = (k) => { if (k === now) return; now = k; for (const m of near) m.visible = !k; for (const m of gone) m.visible = !k; L.forEach((l, j) => { for (const m of l) m.visible = k === j + 1; }); model.riderDetail?.(k); for (const m of root.children) if (m.userData.load) m.visible = m.userData.on && k < 2; };
  model.update = (dt, vs) => { const cam = ctx?.camera; if (cam) { const e = AT[ctx.quality?.name] || AT.high, d = eye.setFromMatrixPosition(cam.matrixWorld).distanceTo(me.copy(model.object.position)) * Math.tan((cam.fov || 60) * Math.PI / 360) / 0.577, slack = (k) => (now > k ? 0.92 : 1); show(d > e[1] * slack(1) ? 2 : d > e[0] * slack(0) ? 1 : 0); } move(dt, vs); };
  Object.defineProperty(model, 'level', { get: () => now }); model.show = show; model.hard = [main, ...L.map((l) => l[0])]; return model;
}
