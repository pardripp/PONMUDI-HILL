// Insects with wings you can see: butterflies and dragonflies along the verge by day, moths round the street lamps at night.
// One draw call for all of them. Wings are two flat pieces that fold; their outline and pattern are drawn in the shader.
import * as THREE from 'three';
import { rng, damp, clamp } from '../core/noise.js';
import { SEE } from '../core/layers.js';
import { FINISH, FOG_FP, FOG_V, FOG_VP } from './light.js';

// kind: 0 southern birdwing, 1 blue mormon, 2 grass yellow, 3 plain tiger, 4 dragonfly, 5 moth. [wing length in metres, beats a second, speed]
const KIND = [[0.105, 4.2, 1.7], [0.09, 5, 1.8], [0.045, 8, 1.1], [0.06, 5.5, 1.3], [0.06, 26, 3.2], [0.032, 11, 1.2]];
/** Who lives where by day, drawn with equal chance; '-' stays empty */
const HOME = { highway: '23-2-', village: '23-132', river: '144014', forest: '0-1-03', tea: '23-242', mist: '-----1', pine: '---0-2', grassland: '243-42', summit: '243-4-' };

export function createFlutter(ctx, light, max = 26) {
  const { route, terrain, scene } = ctx, g = new THREE.InstancedBufferGeometry(), pos = [], wing = [], ix = [];
  for (const s of [-1, 1]) { const b = pos.length / 3; for (const [u, v] of [[0, -1], [1, -1], [1, 1], [0, 1]]) { pos.push(s * u, 0, v); wing.push(u, v, s); } s < 0 ? ix.push(b, b + 1, b + 2, b, b + 2, b + 3) : ix.push(b, b + 2, b + 1, b, b + 3, b + 2); }
  { const b = pos.length / 3; for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(x * 0.05, 0.02, z); wing.push(x, z, 0); } ix.push(b, b + 2, b + 1, b, b + 3, b + 2); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aWing', new THREE.Float32BufferAttribute(wing, 3)); g.setIndex(ix);
  const aP = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4), aQ = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); for (const a of [aP, aQ]) a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aP', aP); g.setAttribute('aQ', aQ); g.instanceCount = 0;
  const mat = new THREE.ShaderMaterial({ uniforms: light.uniforms(), side: THREE.DoubleSide, transparent: true, depthWrite: false, fog: true,
    vertexShader: `${FOG_VP}
      attribute vec3 aWing; attribute vec4 aP, aQ; varying vec3 vW; varying float vKind, vLamp; varying vec3 vN; // aP: place, heading   aQ: wing angle, pitch, size, kind + lamp light
      void main() { float kind = floor(aQ.w), a = aQ.x * abs(aWing.z), fly = step(3.5, kind) * step(kind, 4.5); vec3 p = position; vec3 n = vec3(0.0, 1.0, 0.0);
        if (aWing.z != 0.0) { p = vec3(aWing.z * aWing.x * cos(a), aWing.x * sin(a), aWing.y * mix(0.95, 0.42, fly)); n = vec3(-aWing.z * sin(a), cos(a), 0.0); } else p.z = p.z * mix(0.42, 0.62, fly) - 0.28 * fly;
        float cp = cos(aQ.y), sp = sin(aQ.y), c = cos(aP.w), s = sin(aP.w); p.yz = vec2(p.y * cp + p.z * sp, p.z * cp - p.y * sp); p = vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s) * aQ.z; n = vec3(n.x * c, n.y, -n.x * s);
        vec4 mvPosition = viewMatrix * vec4(aP.xyz + p, 1.0); vW = aWing; vKind = kind; vLamp = fract(aQ.w) * 2.0; vN = mat3(viewMatrix) * n; gl_Position = projectionMatrix * mvPosition; ${FOG_V} }`,
    fragmentShader: `${FOG_FP}
      varying vec3 vW; varying float vKind, vLamp; varying vec3 vN;
      float oval(vec2 p, vec2 c, vec2 r, float a) { p -= c; p = vec2(p.x * cos(a) + p.y * sin(a), p.y * cos(a) - p.x * sin(a)) / r; return length(p); }
      void main() { vec2 p = vW.xy; float a = 1.0, e; vec3 c;
        if (vW.z == 0.0) { if (length(p) > 1.0) discard; c = vKind > 3.5 && vKind < 4.5 ? mix(vec3(0.55, 0.10, 0.03), vec3(0.20, 0.13, 0.05), step(0.55, p.y)) : vec3(0.035, 0.025, 0.02); }
        else if (vKind > 3.5 && vKind < 4.5) { float f = min(oval(p, vec2(0.5, 0.38), vec2(0.5, 0.26), 0.10), oval(p, vec2(0.48, -0.36), vec2(0.49, 0.32), -0.10)); if (f > 1.0) discard; a = 0.34 + 0.4 * smoothstep(0.8, 1.0, f) + 0.5 * step(0.84, p.x) * step(p.x, 0.93) * step(0.0, p.y); c = vec3(0.55, 0.50, 0.40); }
        else { float f = oval(p, vec2(0.50, 0.42), vec2(0.58, 0.40), 0.42), h = oval(p, vec2(0.36, -0.42), vec2(0.40, 0.50), 0.15); e = min(f, h); if (e > 1.0) discard; float hind = step(h, f), rim = smoothstep(0.72, 0.9, e), vein = 0.75 + 0.25 * cos(atan(p.y, p.x) * 22.0);
          if (vKind < 0.5) c = mix(vec3(0.016, 0.014, 0.012), vec3(0.95, 0.62, 0.02) * vein, hind * (1.0 - rim)); // black in front, gold behind
          else if (vKind < 1.5) c = mix(vec3(0.012, 0.014, 0.022), vec3(0.20, 0.42, 0.78) * vein, (1.0 - rim) * smoothstep(0.35, 0.05, p.y) * smoothstep(0.10, 0.45, p.x));
          else if (vKind < 2.5) c = mix(vec3(0.90, 0.80, 0.08), vec3(0.03), rim * (1.0 - hind) * step(0.45, p.x));
          else if (vKind < 3.5) { c = mix(vec3(0.80, 0.30, 0.04) * vein, vec3(0.03), rim); c = mix(c, vec3(0.85), (1.0 - hind) * step(0.62, p.x) * step(oval(p, vec2(0.74, 0.60), vec2(0.10, 0.07), 0.4), 1.0)); }
          else c = vec3(0.42, 0.34, 0.24) * vein * (0.88 - 0.25 * smoothstep(0.06, 0.02, abs(e - 0.68)) - 0.3 * rim); }
        float d = dot(normalize(vN), uSunV); gl_FragColor = vec4(c * (uAir * 0.8 + uSun * (0.25 + 0.75 * abs(d)) + vec3(1.6, 1.15, 0.6) * vLamp), a); ${FINISH} }` });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = SEE.particle; mesh.name = 'fx-flutter';
  const r = rng(77), p = {}, B = Array.from({ length: max }, () => ({ on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, hx: 0, hy: 0, hz: 0, h: 0, kind: 0, ph: r() * 6.28, turn: 0, rest: 0 })); let cap = max, lamps = null;
  const lampSpots = () => { if (!lamps) { const a = scene.getObjectByName('lamp-glow')?.geometry.attributes.position; if (a) lamps = Array.from({ length: a.count }, (_, i) => [a.getX(i), a.getY(i), a.getZ(i)]); } return lamps; };

  /** Gives an insect a new home near the road ahead, or near a lamp. Returns false when the place has none */
  function settle(b, s, zone, night, e, far) {
    if (night) { const L = (lampSpots() || []).filter((q) => Math.hypot(q[0] - e.x, q[2] - e.z) < 48); if (!L.length) return false; const q = L[r() * L.length | 0]; b.kind = 5; b.hx = q[0]; b.hy = q[1] - 0.1; b.hz = q[2]; b.x = b.hx + r() - 0.5; b.y = b.hy; b.z = b.hz + r() - 0.5; return true; }
    const k = HOME[zone] || '-', c = k[r() * k.length | 0]; if (c === '-') return false; b.kind = +c; const q = clamp(s + (far ? 22 + 20 * r() : r() * 44 - 6), 4, route.length - 4), side = r() < 0.5 ? -1 : 1; if (route.onBridge(q, 2)) return false;
    route.pointAt(q, side * (route.halfWidthAt(q) + 1.3 + 5 * r() * r()), p); const y = Math.max(terrain.height(p.x, p.z), p.y - 2.5); b.hx = p.x; b.hy = y + 0.7 + 1.3 * r(); b.hz = p.z; b.x = b.hx; b.y = b.hy; b.z = b.hz; return true;
  }
  return {
    mesh, list: B, get count() { return g.instanceCount; }, setCount(k) { cap = Math.min(max, Math.round(max * 0.77 * k)); for (const b of B) b.on = false; },
    update(dt, me, zone, env, cam, time) {
      const night = (env.lamps ?? (env.night ? 1 : 0)) > 0.5, e = cam.matrixWorld.elements, eye = { x: e[12], y: e[13], z: e[14] }; if (env.rain > 0.25 || (!night && env.mist > 0.75)) { mesh.visible = false; g.instanceCount = 0; for (const b of B) b.on = false; return; }
      if (dt <= 0) return; let n = 0; const fx = Math.sin(me.heading), fz = Math.cos(me.heading), v = Math.abs(me.speed || 0);
      for (let i = 0, few = night ? Math.ceil(cap * 0.45) : cap; i < few; i++) { const b = B[i], K = KIND[b.kind];
        if (b.on && (Math.hypot(b.x - eye.x, b.z - eye.z) > 46 || (b.kind === 5) !== night)) b.on = false;
        if (!b.on) { b.rest -= dt; if (b.rest > 0) continue; b.rest = 1 + 3 * r(); if (!settle(b, me.s, zone, night, eye, b.seen)) continue; b.seen = true; b.on = true; b.vx = b.vy = b.vz = 0; b.turn = 0; b.h = r() * 6.28; }
        // wander: a new direction every moment, always pulled back home
        b.turn -= dt; if (b.turn <= 0) { b.turn = b.kind === 4 ? 0.5 + 1.6 * r() : b.kind === 5 ? 0.1 + 0.25 * r() : 0.25 + 0.6 * r(); const a = r() * 6.283, w = b.kind === 5 ? 0.55 : b.kind === 4 ? 2.6 : 1.5, still = b.kind === 4 && r() < 0.45; b.tx = still ? b.x : b.hx + Math.cos(a) * w * r(); b.tz = still ? b.z : b.hz + Math.sin(a) * w * r(); b.ty = b.hy + (r() - 0.4) * (b.kind === 5 ? 0.6 : 0.9); }
        const dx = b.tx - b.x, dy = b.ty - b.y, dz = b.tz - b.z, L = Math.hypot(dx, dy, dz) + 0.05, sp = K[2] * Math.min(1, L * 2.2), q = b.kind === 4 ? 6 : 3.2; b.vx = damp(b.vx, dx / L * sp, q, dt); b.vy = damp(b.vy, dy / L * sp, q, dt); b.vz = damp(b.vz, dz / L * sp, q, dt);
        const px = b.x - me.x, pz = b.z - me.z, pd = Math.hypot(px, pz); if (v > 3 && pd < 7) { const k = (1 - pd / 7) * v * 1.1 * dt; b.vx += (px / (pd + 0.1) + fx * 0.4) * k; b.vz += (pz / (pd + 0.1) + fz * 0.4) * k; b.vy += k * 0.8; } // swept aside by the passing vehicle
        b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; if (Math.hypot(b.vx, b.vz) > 0.15) { let t = Math.atan2(b.vx, b.vz) - b.h; t = Math.atan2(Math.sin(t), Math.cos(t)); b.h += t * Math.min(1, dt * 7); }
        const beat = time * K[1] * 6.283 + b.ph, glide = b.kind < 2 ? clamp(Math.sin(time * 0.9 + b.ph) * 2.5 - 1, 0, 1) : 0, wing = b.kind === 4 ? Math.sin(beat) * 0.22 : (0.35 + Math.sin(beat) * 0.95) * (1 - glide) + 0.28 * glide, bob = b.kind === 4 ? 0 : -Math.cos(beat) * K[0] * 0.25 * (1 - glide);
        aP.setXYZW(n, b.x, b.y + bob, b.z, b.h); aQ.setXYZW(n, wing, b.kind === 4 ? 0.05 : 0.3, K[0], b.kind + (night ? 0.45 : 0)); n++; }
      g.instanceCount = n; mesh.visible = n > 0; if (n) aP.needsUpdate = aQ.needsUpdate = true;
    },
  };
}
