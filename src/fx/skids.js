// Tyre marks: a ring of flat quads laid on the road surface, darkest in the middle, fading over half a minute.
import * as THREE from 'three';
import { FINISH, FOG_FP, FOG_V, FOG_VP } from './light.js';
import { SEE, LIFT } from '../core/layers.js';

export function createSkids(light, route, max = 420) {
  const g = new THREE.BufferGeometry(), pos = new THREE.BufferAttribute(new Float32Array(max * 12), 3), info = new THREE.BufferAttribute(new Float32Array(max * 12), 3); pos.setUsage(THREE.DynamicDrawUsage); info.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position', pos); g.setAttribute('aInfo', info); const ix = []; for (let i = 0; i < max; i++) { const a = i * 4; ix.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } g.setIndex(ix); info.array.fill(-1e4);
  const mat = new THREE.ShaderMaterial({ uniforms: light.uniforms(), transparent: true, depthWrite: false, fog: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: LIFT.skid, polygonOffsetUnits: -8,
    vertexShader: `${FOG_VP}\n attribute vec3 aInfo; uniform float uTime; varying float vX, vA; void main() { vec4 mvPosition = viewMatrix * vec4(position, 1.0); vX = aInfo.x; vA = aInfo.y * (1.0 - smoothstep(12.0, 34.0, uTime - aInfo.z)); gl_Position = projectionMatrix * mvPosition; ${FOG_V} }`,
    fragmentShader: `${FOG_FP}\n varying float vX, vA; void main() { float a = vA * (1.0 - smoothstep(0.55, 1.0, abs(vX))) * (0.86 + 0.14 * cos(vX * 14.0)); if (a < 0.004) discard; gl_FragColor = vec4(uAir * 0.022, a); ${FINISH} }` });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = SEE.skid; mesh.visible = false; mesh.name = 'fx-skids'; let head = 0, newest = -1e4;
  const lastOf = [null, null, null, null], q = {};
  const point = (x, z, hint) => { const n = route.nearest(x, z, hint); if (!n || Math.abs(n.off) > route.halfWidthAt(n.s) + 0.4) return null; return route.surfaceY(n.s, n.off) + 0.014; };
  return {
    mesh, lift(w) { lastOf[w] = null; }, clear() { info.array.fill(-1e4); info.needsUpdate = true; lastOf.fill(null); mesh.visible = false; },
    /** wheel w is sliding at (x,z); strength 0..1 */
    draw(w, x, z, width, strength, time, hint) {
      const last = lastOf[w]; if (last && Math.hypot(x - last.x, z - last.z) < 0.16) return; const y = point(x, z, hint); if (y === null) { lastOf[w] = null; return; }
      if (!last) { lastOf[w] = { x, z, y, a: 0, ex: null }; return; } let dx = x - last.x, dz = z - last.z; const L = Math.hypot(dx, dz); if (L > 2.5) { lastOf[w] = null; return; } dx /= L; dz /= L;
      const ex = -dz * width, ez = dx * width, i = head++ % max, ox = last.ex ?? ex, oz = last.ez ?? ez, a = strength * 0.7, yl = point(x - ex, z - ez, hint) ?? y, yr = point(x + ex, z + ez, hint) ?? y;
      pos.setXYZ(i * 4, last.x - ox, last.yl ?? last.y, last.z - oz); pos.setXYZ(i * 4 + 1, last.x + ox, last.yr ?? last.y, last.z + oz); pos.setXYZ(i * 4 + 2, x - ex, yl, z - ez); pos.setXYZ(i * 4 + 3, x + ex, yr, z + ez);
      for (let k = 0; k < 4; k++) info.setXYZ(i * 4 + k, k % 2 ? 1 : -1, k < 2 ? last.a : a, time); lastOf[w] = { x, z, y, yl, yr, a, ex, ez }; pos.needsUpdate = info.needsUpdate = true; newest = time; mesh.visible = true;
    },
    update(time) { if (mesh.visible && time - newest > 35) mesh.visible = false; },
  };
}
