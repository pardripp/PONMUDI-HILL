// Festival decorations: garlands over the road at a few straight places. One mesh each, built only while a festival is on.
import * as THREE from 'three';

const star = (r) => { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const q = i % 2 ? r * 0.42 : r, a = i / 10 * Math.PI * 2 + Math.PI / 2; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } return new THREE.ExtrudeGeometry(s, { depth: 0.1, bevelEnabled: false }); };
const ball = (r) => new THREE.IcosahedronGeometry(r, 1);
// what hangs: for item n of the string, a list of [shape, colour, metres below the rope]
const HANG = {
  xmas: (n) => [[star(n % 2 ? 0.42 : 0.56), ['#f2b81f', '#d32a20', '#f4efe0', '#1f8a4c'][n % 4], n % 2 ? 0.55 : 0.95]],
  onam: (n) => Array.from({ length: 3 + (n % 2) * 2 }, (_, k) => [ball(0.13), ['#f29a12', '#f6efd9', '#e2561a'][k % 3], 0.16 + k * 0.23]),
  vishu: (n) => Array.from({ length: 4 + (n % 3) }, (_, k) => [ball(0.15 - k * 0.014), k % 3 === 2 ? '#6f9a35' : '#f4c416', 0.14 + k * 0.2]),
};
export function createDecor({ scene, route, rewards, terrain }) {
  const fest = rewards.festival; if (!fest) return null;
  const P = [], N = [], C = [], col = new THREE.Color(), m = new THREE.Matrix4(), add = (geo, colour, mat) => { const g = (geo.index ? geo.toNonIndexed() : geo).clone().applyMatrix4(mat); col.set(colour); P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array); for (let i = 0; i < g.attributes.position.count; i++) C.push(col.r, col.g, col.b); };
  const calm = (s) => { let best = s, k = 9; for (let q = s; q < s + 160; q += 8) { const c = Math.abs(route.curvatureAt(q)) + Math.abs(route.curvatureAt(q + 12)); if (c < k) { k = c; best = q; } } return best; }, up = new THREE.Vector3(0, 1, 0), A = new THREE.Vector3(), B = new THREE.Vector3(), v = new THREE.Vector3(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
  const stick = (a, b, r, colour) => { v.copy(b).sub(a); const l = v.length(); q.setFromUnitVectors(up, v.normalize()); add(new THREE.CylinderGeometry(r, r, l, 6), colour, m.compose(a.clone().add(b).multiplyScalar(0.5), q, one)); };
  for (const s of [route.startS + 22, route.startS + 900, 2400, 4000, 5400, route.finishS - 190].map(calm)) {
    const w = route.halfWidthAt(s) + 0.9, ends = [w, -w].map((off) => { const p = route.pointAt(s, off), foot = Math.min(p.y, terrain.height(p.x, p.z)) - 0.4, top = new THREE.Vector3(p.x, route.surfaceY(s) + 6.3, p.z); stick(new THREE.Vector3(p.x, foot, p.z), top, 0.06, '#8a7a55'); return top; });
    const n = 14, at = (t, o) => o.lerpVectors(ends[0], ends[1], t).setY(ends[0].y + (ends[1].y - ends[0].y) * t - 0.55 * 4 * t * (1 - t)), turn = new THREE.Quaternion().setFromAxisAngle(up, Math.atan2(-(ends[1].z - ends[0].z), ends[1].x - ends[0].x));
    for (let i = 0; i < n; i++) { stick(at(i / n, A).clone(), at((i + 1) / n, B).clone(), 0.018, '#5d4a2c'); at((i + 0.5) / n, A); for (const [g, c, drop] of HANG[fest.id](i)) { v.copy(A).setY(A.y - drop); add(g, c, m.compose(v, turn, one)); } if (fest.id === 'xmas') stick(A.clone(), B.copy(A).setY(A.y - (i % 2 ? 0.3 : 0.5)).clone(), 0.01, '#5d4a2c'); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ name: 'festival', vertexColors: true, roughness: 0.7 })); mesh.castShadow = true; mesh.frustumCulled = false; scene.add(mesh); return mesh;
}
