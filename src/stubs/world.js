import * as THREE from 'three';
export async function create(ctx) {
  const { scene, renderer, route, terrain } = ctx; scene.background = new THREE.Color(0xa9c4d6); scene.fog = new THREE.Fog(0xa9c4d6, 200, 1500);
  const sun = new THREE.DirectionalLight(0xfff0d8, 3); sun.position.copy(ctx.state.env.sunDir).multiplyScalar(100); scene.add(sun, new THREE.HemisphereLight(0xcfe4ff, 0x4a5a3a, 1.2));
  const b = terrain.bounds, st = 3, nx = Math.floor((b.nx - 1) / st), nz = Math.floor((b.nz - 1) / st), g = new THREE.PlaneGeometry(b.x1 - b.x0, b.z1 - b.z0, nx, nz); g.rotateX(-Math.PI / 2); g.translate((b.x0 + b.x1) / 2, 0, (b.z0 + b.z1) / 2);
  const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, terrain.height(p.getX(i), p.getZ(i)) - (terrain.roadDistance(p.getX(i), p.getZ(i)) < 14 ? 1.2 : 0)); g.computeVertexNormals(); scene.add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0x5f7d3f })));
  const v = [], ix = []; for (let s = 0, i = 0; s <= route.length; s += 3, i++) { const w = route.halfWidthAt(s); for (const o of [-w - 1, w + 1]) { const q = route.pointAt(s, o); v.push(q.x, q.y, q.z); } if (i) { const a = i * 2; ix.push(a - 2, a, a - 1, a - 1, a, a + 1); } }
  const r = new THREE.BufferGeometry(); r.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); r.setIndex(ix); r.computeVertexNormals(); scene.add(new THREE.Mesh(r, new THREE.MeshLambertMaterial({ color: 0x3a3c3f, side: THREE.DoubleSide })));
  renderer.toneMapping = THREE.ACESFilmicToneMapping; return { sun, update() {}, render() { renderer.render(scene, ctx.camera); } };
}
