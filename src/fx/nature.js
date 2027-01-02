// Small signs of life: leaves coming down in the forest, and birds circling over the valley.
import * as THREE from 'three';
import { rng, damp } from '../core/noise.js';
import { FINISH, FOG_FP, FOG_V, FOG_VP } from './light.js';

/** Real little leaf shapes, folded along the rib, each tumbling at its own pace */
// Petals fall from trees in flower (`trees`: [x, y of the crown, z, colour]), and a fast vehicle lifts the leaves lying at the roadside.
const PETAL = { 2: 1, 3: 2, 4: 3 };
export function createLeaves(light, terrain, trees = [], max = 110) {
  const g = new THREE.InstancedBufferGeometry(), half = [[0, -1], [0.3, -0.55], [0.42, -0.05], [0.3, 0.45], [0, 1]], pos = [], ix = [];
  for (const side of [-1, 1]) { const o = pos.length / 3; for (const [x, y] of half) { pos.push(0, y * 0.9 * 0.98, 0, x * side, y, x * 0.55); } for (let i = 0; i < 4; i++) { const a = o + i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix);
  const aP = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4), aR = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); aP.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aP', aP); g.setAttribute('aR', aR); const aT = new THREE.InstancedBufferAttribute(new Float32Array(max), 1); aT.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aT', aT); g.instanceCount = 0;
  const mat = new THREE.ShaderMaterial({ uniforms: light.uniforms(), side: THREE.DoubleSide, fog: true,
    vertexShader: `${FOG_VP}
      attribute vec4 aP, aR; attribute float aT; uniform float uTime; varying vec3 vN; varying float vTint, vPetal;
      mat3 rot(vec3 a) { vec3 c = cos(a), s = sin(a); return mat3(c.y, 0.0, -s.y, 0.0, 1.0, 0.0, s.y, 0.0, c.y) * mat3(1.0, 0.0, 0.0, 0.0, c.x, s.x, 0.0, -s.x, c.x) * mat3(c.z, s.z, 0.0, -s.z, c.z, 0.0, 0.0, 0.0, 1.0); }
      void main() { mat3 m = rot(vec3(aR.x * 6.28 + uTime * (1.2 + aR.y * 2.2), aR.y * 6.28 + uTime * 0.8, aR.z * 6.28 + sin(uTime * 1.7 + aR.x * 6.0))); float s = (0.035 + 0.045 * aR.w) * (aT > 0.5 ? 0.8 : 1.0); vPetal = aT;
        vec4 mvPosition = viewMatrix * vec4(aP.xyz + m * position * s * aP.w, 1.0); vN = normalize(mat3(viewMatrix) * m * vec3(-sign(position.x) * 0.45, 0.0, 1.0)); vTint = aR.z; gl_Position = projectionMatrix * mvPosition; ${FOG_V} }`,
    fragmentShader: `${FOG_FP}
      varying vec3 vN; varying float vTint, vPetal; void main() { vec3 c = vTint < 0.45 ? mix(vec3(0.42, 0.27, 0.07), vec3(0.5, 0.4, 0.1), vTint * 2.2) : vTint < 0.8 ? vec3(0.24, 0.13, 0.05) : vec3(0.2, 0.27, 0.07);
        if (vPetal > 0.5) c = (vPetal < 1.5 ? vec3(0.80, 0.07, 0.03) : vPetal < 2.5 ? vec3(0.90, 0.62, 0.04) : vec3(0.74, 0.26, 0.50)) * (0.8 + 0.4 * vTint);
        float d = dot(normalize(vN), uSunV); gl_FragColor = vec4(c * (uAir * 0.7 + uSun * (0.25 + 0.75 * abs(d))), 1.0); ${FINISH} }` });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.visible = false; mesh.name = 'fx-leaves';
  const L = Array.from({ length: max }, (_, i) => ({ x: 0, y: -1e3, z: 0, floor: 0, vx: 0, vy: 0, vz: 0, on: false, fall: 0, sway: 0, i })), r = rng(91); let cap = max, amount = 0; for (let i = 0; i < max * 4; i++) aR.array[i] = r(); const e = new THREE.Vector3(), f = new THREE.Vector3();
  const near = [], seen = new THREE.Vector3(1e9, 0, 0); let next = 0;
  return {
    mesh, setCount(k) { cap = Math.min(max, Math.round(max * k)); },
    /** A gust at the roadside: n leaves jump up from the ground at (x, z) and follow (vx, vz) */
    stir(x, z, n, vx, vz) { if (!mesh.visible && amount < 0.02) return; for (; n > 0; n--) { const l = L[next = (next + 1) % Math.max(1, cap)]; if (l.on && l.vy > 0.4) continue; l.x = x + (Math.random() - 0.5) * 0.8; l.z = z + (Math.random() - 0.5) * 0.8; l.floor = terrain.height(l.x, l.z) + 0.03; l.y = l.floor + 0.05; l.on = true; l.fall = 0.6 + Math.random() * 0.5; l.sway = Math.random() * 6.28; l.vx = vx * (0.4 + 0.6 * Math.random()) + (Math.random() - 0.5) * 1.6; l.vz = vz * (0.4 + 0.6 * Math.random()) + (Math.random() - 0.5) * 1.6; l.vy = 1.6 + Math.random() * 1.9; aT.array[l.i] = 0; } },
    update(dt, want, cam, wind, time) {
      e.setFromMatrixPosition(cam.matrixWorld); if (e.distanceToSquared(seen) > 25) { seen.copy(e); near.length = 0; for (const t of trees) if ((t[0] - e.x) ** 2 + (t[2] - e.z) ** 2 < 900) near.push(t); }
      amount = damp(amount, Math.max(want, near.length ? 0.45 : 0), 0.8, dt); mesh.visible = amount > 0.02; if (!mesh.visible) { for (const l of L) l.on = false; return; } f.setFromMatrixColumn(cam.matrixWorld, 2);
      const live = Math.round(Math.min(cap, max * 0.64) * amount), flowers = near.length ? 0.45 / (0.45 + want) : 0; g.instanceCount = cap;
      for (let i = 0; i < cap; i++) { const l = L[i];
        if (dt > 0) {
          const dx = l.x - e.x, dz = l.z - e.z; if (!l.on || l.y < l.floor || dx * dx + dz * dz > 900) {
            if (i < live) { const first = !l.on, a = Math.random() * 6.283, q = 3 + Math.sqrt(Math.random()) * 20; l.x = e.x - f.x * 10 + Math.cos(a) * q; l.z = e.z - f.z * 10 + Math.sin(a) * q; l.floor = terrain.height(l.x, l.z) + 0.03; l.y = l.floor + (first ? Math.random() * 9 : 6 + Math.random() * 4); l.on = true; l.fall = 0.7 + Math.random() * 0.7; l.sway = Math.random() * 6.28; l.vx = l.vy = l.vz = 0; aT.array[i] = 0;
              if (Math.random() < flowers) { const t = near[Math.random() * near.length | 0], R = Math.sqrt(Math.random()) * 3.6; l.x = t[0] + Math.cos(a) * R; l.z = t[2] + Math.sin(a) * R; l.floor = terrain.height(l.x, l.z) + 0.03; l.y = first ? l.floor + Math.random() * (t[1] - l.floor) : t[1] - Math.random() * 2; l.fall *= 0.7; aT.array[i] = PETAL[t[3]] || 0; } } else l.on = false; }
          if (l.vy || l.vx || l.vz) { const k = Math.exp(-dt * 1.9); l.vx *= k; l.vz *= k; l.vy = Math.max(0, l.vy - 2.6 * dt); l.x += l.vx * dt; l.z += l.vz * dt; l.y += l.vy * dt; }
          l.y -= l.fall * dt * (0.7 + 0.5 * Math.sin(time * 1.9 + l.sway)); l.x += (wind.x * 0.5 + Math.cos(time * 1.3 + l.sway) * 0.7) * dt; l.z += (wind.z * 0.5 + Math.sin(time * 1.1 + l.sway) * 0.7) * dt;
        }
        aP.setXYZW(i, l.x, l.y, l.z, l.on ? Math.min(1, (l.y - l.floor) * 4 + 0.2) : 0); }
      aP.needsUpdate = aT.needsUpdate = true;
    },
  };
}

/** Two groups: kites turning slowly on still wings, and a loose string of egrets crossing the valley */
export function createBirds(light, terrain, max = 12) {
  const g = new THREE.InstancedBufferGeometry(); // z forward, wings in x; `f` says how far along the wing a corner is
  const P = [0, 0.02, 0.42, -0.07, 0, 0.1, 0.07, 0, 0.1, 0, 0, -0.45, 0, 0.05, 0.05, /* left wing */ -0.06, 0.02, 0.2, -0.06, 0.02, -0.1, -0.55, 0.04, 0.2, -0.5, 0.04, -0.06, -1.05, 0.02, -0.06, /* right */ 0.06, 0.02, 0.2, 0.06, 0.02, -0.1, 0.55, 0.04, 0.2, 0.5, 0.04, -0.06, 1.05, 0.02, -0.06, /* tail */ -0.11, 0, -0.5, 0.11, 0, -0.5];
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex([0, 1, 4, 0, 4, 2, 1, 3, 4, 4, 3, 2, 5, 6, 7, 6, 8, 7, 7, 8, 9, 10, 12, 11, 11, 12, 13, 12, 14, 13, 3, 15, 16]);
  const aP = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4), aQ = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); for (const a of [aP, aQ]) a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aP', aP); g.setAttribute('aQ', aQ); g.instanceCount = max;
  const mat = new THREE.ShaderMaterial({ uniforms: light.uniforms(), side: THREE.DoubleSide, fog: true,
    vertexShader: `${FOG_VP}
      attribute vec4 aP, aQ; varying float vUp, vPale; // aP: place, heading   aQ: roll, wing angle, size, pale
      void main() { vec3 p = position; float r = abs(p.x), a = aQ.y * (0.6 + 0.6 * smoothstep(0.4, 1.0, r)); p.y += sin(a) * r; p.x *= cos(a); float cr = cos(aQ.x), sr = sin(aQ.x); p.xy = vec2(p.x * cr - p.y * sr, p.x * sr + p.y * cr);
        float c = cos(aP.w), s = sin(aP.w); p = vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c) * aQ.z; vec4 mvPosition = viewMatrix * vec4(aP.xyz + p, 1.0); vUp = r; vPale = aQ.w; gl_Position = projectionMatrix * mvPosition; ${FOG_V} }`,
    fragmentShader: `${FOG_FP}
      varying float vUp, vPale; void main() { vec3 c = mix(mix(vec3(0.09, 0.05, 0.03), vec3(0.03), smoothstep(0.7, 1.0, vUp)), vec3(0.75), vPale); gl_FragColor = vec4(c * (uAir * 0.8 + uSun * 0.35), 1.0); ${FINISH} }` });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.name = 'fx-birds'; const r = rng(55);
  const B = Array.from({ length: max }, (_, i) => ({ kite: i < 5, a: r() * 6.28, rad: 26 + r() * 34, h: r() * 16, sp: 0.16 + r() * 0.08, dir: r() < 0.5 ? -1 : 1, ph: r() * 6.28, dx: (r() - 0.5) * 2 }));
  const home = new THREE.Vector3(1e9, 0, 0), fly = { x: 0, y: 0, z: 0, h: 0, t: 99 };
  return {
    mesh, update(dt, player, time, clear) {
      mesh.visible = clear > 0.25; if (!mesh.visible) return; const k = Math.hypot(player.x - home.x, player.z - home.z);
      if (k > 230) { const a = player.heading + 0.9; home.set(player.x + Math.sin(a) * 85, 0, player.z + Math.cos(a) * 85); home.y = Math.max(player.y, terrain.height(home.x, home.z)) + 26; }
      fly.t += dt; if (fly.t > 46) { fly.t = 0; fly.h = player.heading + 1.9 + Math.sin(time) * 0.4; fly.x = player.x + Math.sin(player.heading) * 80 - Math.sin(fly.h) * 170; fly.z = player.z + Math.cos(player.heading) * 80 - Math.cos(fly.h) * 170; fly.y = player.y + 30; } fly.x += Math.sin(fly.h) * 8.5 * dt; fly.z += Math.cos(fly.h) * 8.5 * dt;
      for (let i = 0; i < max; i++) { const b = B[i];
        if (b.kite) { b.a += b.sp * b.dir * dt; const flap = Math.max(0, Math.sin(time * 0.5 + b.ph) - 0.93) * 14; aP.setXYZW(i, home.x + Math.cos(b.a) * b.rad, home.y + b.h + Math.sin(time * 0.3 + b.ph) * 2, home.z + Math.sin(b.a) * b.rad, b.dir > 0 ? -b.a : -b.a + Math.PI); aQ.setXYZW(i, -0.38 * b.dir, 0.12 + flap * Math.sin(time * 9 + b.ph) * 0.4, 1.05, 0); }
        else { const n = i - 5, back = n * 2.6 + Math.sin(time * 0.7 + b.ph) * 0.4, side = (n % 2 ? 1 : -1) * n * 1.3 + b.dx; aP.setXYZW(i, fly.x - Math.sin(fly.h) * back + Math.cos(fly.h) * side, fly.y + Math.sin(time * 1.1 + b.ph) * 0.5, fly.z - Math.cos(fly.h) * back - Math.sin(fly.h) * side, fly.h); aQ.setXYZW(i, 0, 0.1 + Math.sin(time * 6.2 + b.ph) * 0.6, 0.62, 1); } }
      aP.needsUpdate = true; aQ.needsUpdate = true;
    },
  };
}
