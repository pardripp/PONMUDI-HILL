// Thousands of copies of a few models, drawn with one call per model and level of detail.
// Copies are grouped in square ground chunks. When the camera has moved a little, the visible chunks are copied into the draw buffers.
import * as THREE from 'three';

const M = 16, X = 4;
/** Growable list of placed copies. Works without WebGL, so the tests can read it. */
export class Items {
  constructor() { this.n = 0; this.m = new Float32Array(M * 256); this.f = new Float32Array(X * 256); }
  /** x,y,z ground point; yaw; scale across and up; gx,gz ground slope to follow (dy/dx, dy/dz); hue -1..1; light ~1; w free */
  add(x, y, z, yaw, sx, sy, gx = 0, gz = 0, hue = 0, light = 1, phase = 0, w = 0, sz = sx) {
    if (this.n * M >= this.m.length) { const a = new Float32Array(this.m.length * 2); a.set(this.m); this.m = a; const b = new Float32Array(this.f.length * 2); b.set(this.f); this.f = b; }
    const c = Math.cos(yaw), s = Math.sin(yaw), a = this.m, i = this.n * M, q = this.n * X;
    const ax = c * sx, az = -s * sx, cx = s * sz, cz = c * sz;
    a[i] = ax; a[i + 1] = ax * gx + az * gz; a[i + 2] = az; a[i + 3] = 0; a[i + 4] = 0; a[i + 5] = sy; a[i + 6] = 0; a[i + 7] = 0;
    a[i + 8] = cx; a[i + 9] = cx * gx + cz * gz; a[i + 10] = cz; a[i + 11] = 0; a[i + 12] = x; a[i + 13] = y; a[i + 14] = z; a[i + 15] = 1;
    this.f[q] = hue; this.f[q + 1] = light; this.f[q + 2] = phase; this.f[q + 3] = w; this.n++;
  }
}

/** Appends a simpler model to the same buffers. The shadow pass draws only that part, which saves most of the shadow cost. */
function addShadowModel(g, s) {
  const n = g.attributes.position.count, a = g.index.array, b = s.index.array, ix = new Uint16Array(a.length + b.length); ix.set(a); for (let i = 0; i < b.length; i++) ix[a.length + i] = b[i] + n;
  for (const k of ['position', 'normal', 'uv', 'aFx']) { const p = g.attributes[k], q = s.attributes[k], o = new Float32Array(p.array.length + q.array.length); o.set(p.array); o.set(q.array, p.array.length); g.setAttribute(k, new THREE.BufferAttribute(o, p.itemSize)); }
  g.setIndex(new THREE.BufferAttribute(ix, 1)); g.userData = { shadow: { main: a.length, count: b.length } }; g.setDrawRange(0, a.length);
}

const sphere = new THREE.Sphere();
export class Scatter {
  /** lods: [{ geometry, material, depth?, range: Vector4, cast?, shadow? (simpler geometry for the shadow pass) }] nearest first. range as in foliageMaterial. */
  constructor(name, items, lods, { chunk = 48, height = 10, group, receive = true } = {}) {
    this.name = name; this.density = 1; this.height = height; const n = items.n, m = items.m, map = new Map();
    for (let i = 0; i < n; i++) { const k = Math.floor(m[i * M + 12] / chunk) * 4096 + Math.floor(m[i * M + 14] / chunk); let l = map.get(k); if (!l) map.set(k, l = []); l.push(i); }
    this.m = new Float32Array(n * M); this.f = new Float32Array(n * X); this.chunks = []; let o = 0;
    for (const l of map.values()) {
      // A fixed shuffle: lower quality simply draws the first part of each chunk
      l.sort((a, b) => (Math.imul(a, 0x9e3779b1) >>> 0) - (Math.imul(b, 0x9e3779b1) >>> 0));
      const c = { a: o, n: l.length, x: 0, y: 0, z: 0, r: 0 }; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (const i of l) { this.m.set(m.subarray(i * M, i * M + M), o * M); this.f.set(items.f.subarray(i * X, i * X + X), o * X); const x = m[i * M + 12], y = m[i * M + 13], z = m[i * M + 14]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; o++; }
      c.x = (x0 + x1) / 2; c.y = (y0 + y1 + height) / 2; c.z = (z0 + z1) / 2; c.r = Math.hypot(x1 - x0, y1 - y0 + height, z1 - z0) / 2 + height * 0.5; this.chunks.push(c);
    }
    this.lods = lods.map((L, j) => {
      const cap = Math.max(1, Math.min(n, L.cap || n)), g = L.geometry.clone(), im = new THREE.InstancedBufferAttribute(new Float32Array(cap * M), M), fx = new THREE.InstancedBufferAttribute(new Float32Array(cap * X), X);
      if (L.shadow) addShadowModel(g, L.shadow); g.setAttribute('iFx', fx); const mesh = new THREE.InstancedMesh(g, L.material, 1);
      if (g.userData.shadow) { const { main, count } = g.userData.shadow; mesh.onBeforeShadow = () => g.setDrawRange(main, count); mesh.onAfterShadow = () => g.setDrawRange(0, main); } mesh.instanceMatrix = im; im.setUsage(THREE.DynamicDrawUsage); fx.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false; mesh.count = 0; mesh.visible = false; mesh.castShadow = !!L.cast; mesh.receiveShadow = receive; if (L.depth) mesh.customDepthMaterial = L.depth; mesh.name = `${name}-${j}`; mesh.matrixAutoUpdate = false; group?.add(mesh);
      return { mesh, im, fx, cap, range: L.range, cast: L.cast };
    });
  }
  /** Refill the draw buffers for this eye position and view frustum */
  update(eye, frustum) {
    const E = eye, H = this.height;
    for (const L of this.lods) { L.k = 0; L.lo = Math.max(0, L.range.x); L.hi = L.range.w; }
    for (const c of this.chunks) {
      const d = Math.hypot(c.x - E.x, c.y - E.y, c.z - E.z); let any = false; for (const L of this.lods) if (d - c.r < L.hi && d + c.r + H > L.lo && L.hi > 0) any = true; if (!any) continue;
      sphere.center.set(c.x, c.y, c.z); sphere.radius = c.r + 6 + d * 0.07; if (!frustum.intersectsSphere(sphere)) continue;
      const cnt = Math.ceil(c.n * this.density);
      for (const L of this.lods) {
        if (!(d - c.r < L.hi && d + c.r + H > L.lo)) continue;
        if (d + c.r + H < L.hi && d - c.r - H > L.lo) { // the whole chunk is inside this level
          const k = Math.min(cnt, L.cap - L.k); L.im.array.set(this.m.subarray(c.a * M, (c.a + k) * M), L.k * M); L.fx.array.set(this.f.subarray(c.a * X, (c.a + k) * X), L.k * X); L.k += k; continue;
        }
        const lo = Math.max(0, L.lo - 5), hi = L.hi + 5;
        for (let i = c.a, e = c.a + cnt; i < e && L.k < L.cap; i++) {
          const q = i * M, r = Math.hypot(this.m[q + 12] - E.x, this.m[q + 13] - E.y, this.m[q + 14] - E.z); if (r < lo || r > hi) continue;
          const o = L.k * M; for (let j = 0; j < M; j++) L.im.array[o + j] = this.m[q + j]; const o2 = L.k * X, q2 = i * X; L.fx.array[o2] = this.f[q2]; L.fx.array[o2 + 1] = this.f[q2 + 1]; L.fx.array[o2 + 2] = this.f[q2 + 2]; L.fx.array[o2 + 3] = this.f[q2 + 3]; L.k++;
        }
      }
    }
    for (const L of this.lods) { L.mesh.count = L.k; L.mesh.visible = L.k > 0; if (L.k) { L.im.clearUpdateRanges(); L.im.addUpdateRange(0, L.k * M); L.im.needsUpdate = true; L.fx.clearUpdateRanges(); L.fx.addUpdateRange(0, L.k * X); L.fx.needsUpdate = true; } }
  }
  shadows(on) { for (const L of this.lods) L.mesh.castShadow = on && !!L.cast; }
}
