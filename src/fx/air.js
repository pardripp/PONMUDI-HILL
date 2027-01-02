// What floats in clean air: pollen and dust that light up against the sun, grass seed on its little parachutes, and clouds
// of midges. One draw call. Nothing is moved by the processor: every speck has a place in a box that repeats around the eye.
import * as THREE from 'three';
import { rng, damp } from '../core/noise.js';
import { SEE } from '../core/layers.js';
import { FINISH, FOG_FP, FOG_V, FOG_VP } from './light.js';

/** How much of each is in the air, by biome: [pollen, seed, midges] */
const AIR = { highway: [0.55, 0.3, 0.15], village: [0.7, 0.2, 0.3], river: [0.5, 0.1, 1], forest: [0.45, 0, 0.7], tea: [0.8, 0.25, 0.3], mist: [0.15, 0, 0], pine: [0.35, 0.1, 0.15], grassland: [0.6, 1, 0.1], summit: [0.6, 1, 0] };

export function createAir(light, max = 1000) {
  const g = new THREE.BufferGeometry(), r = rng(640), seed = new Float32Array(max * 3), kind = new Float32Array(max * 2);
  // midges hang in groups of twenty: the first two numbers choose the group, the third the insect in it
  for (let i = 0; i < max; i++) { const k = i % 10 < 5 ? 0 : i % 10 < 7 ? 1 : 2; for (let a = 0; a < 3; a++) seed[i * 3 + a] = r(); kind[i * 2] = k; kind[i * 2 + 1] = k === 2 ? Math.floor(i / 125) : r(); }
  g.setAttribute('position', new THREE.BufferAttribute(seed, 3)); g.setAttribute('aKind', new THREE.BufferAttribute(kind, 2)); g.setDrawRange(0, 0);
  const own = { uDrift: { value: new THREE.Vector3() }, uMix: { value: new THREE.Vector3() }, uPx: { value: 500 }, uDay: { value: 1 } };
  const mat = new THREE.ShaderMaterial({ uniforms: light.uniforms(own), transparent: true, depthWrite: false, fog: true,
    vertexShader: `${FOG_VP}
      attribute vec2 aKind; uniform vec3 uDrift, uMix, uSunV; uniform float uTime, uPx; varying float vK, vA, vGlow, vTurn;
      float h1(float n) { return fract(sin(n * 91.7 + 3.1) * 43758.5); }
      void main() {
        float k = aKind.x, t = uTime, q = position.x * 40.0 + position.z * 23.0; vec3 box = vec3(22.0, 9.0, 22.0), w, sway = vec3(sin(t * 0.5 + q), sin(t * 0.37 + q * 2.0) * 0.6, cos(t * 0.43 + q));
        if (k < 1.5) w = position * box + uDrift * (k < 0.5 ? 0.35 : 1.0) * (0.75 + 0.5 * aKind.y) + sway * (k < 0.5 ? 0.35 : 0.8);
        else { vec3 c = vec3(h1(aKind.y), 0.42 + 0.14 * h1(aKind.y + 7.0), h1(aKind.y + 13.0)) * box; w = c + (position - 0.5) * vec3(1.3, 0.9, 1.3) + 0.16 * vec3(sin(t * 7.1 + q * 3.0) + sin(t * 3.3 + q), sin(t * 8.3 + q * 5.0), cos(t * 6.7 + q * 2.0) + sin(t * 2.9 + q * 4.0)); }
        vec3 mid = k < 1.5 ? w : vec3(h1(aKind.y), 0.5, h1(aKind.y + 13.0)) * box; w += mod(mid - cameraPosition, box) - box * 0.5 + cameraPosition - mid; // a whole swarm jumps together
        vec4 mvPosition = viewMatrix * vec4(w, 1.0); float d = length(mvPosition.xyz), z = max(0.1, -mvPosition.z), s = max(dot(mvPosition.xyz / max(d, 0.1), uSunV), 0.0);
        float real = (k < 0.5 ? 0.013 : k < 1.5 ? 0.062 : 0.011) * uPx / z, size = clamp(real, k < 0.5 ? 1.8 : 1.5, 30.0), share = k < 0.5 ? uMix.x : k < 1.5 ? uMix.y : uMix.z;
        vGlow = k < 0.5 ? 0.8 + 4.5 * s * s * s * s * (0.5 + 0.5 * sin(t * (1.0 + aKind.y * 2.0) + q * 3.0)) : 0.9 + 1.2 * s * s; vK = k; vTurn = q + t * (0.3 + aKind.y);
        vA = step(k < 1.5 ? fract(q * 7.7) : h1(aKind.y + 3.0), share) * min(1.0, real / size) * smoothstep(0.7, 2.2, d) * (1.0 - smoothstep(7.5, 10.8, d)) * 0.9;
        gl_PointSize = size; gl_Position = vA < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mvPosition; ${FOG_V} }`,
    fragmentShader: `${FOG_FP}
      uniform float uDay; varying float vK, vA, vGlow, vTurn;
      void main() { vec2 p = gl_PointCoord * 2.0 - 1.0; float r = dot(p, p), a; vec3 c;
        if (vK < 0.5) { a = max(0.0, 1.0 - r); c = vec3(1.0, 0.86, 0.52); }
        else if (vK < 1.5) { float w = atan(p.y, p.x) + vTurn, l = sqrt(r); a = (1.0 - smoothstep(0.75, 1.0, l)) * (0.20 + 0.65 * pow(0.5 + 0.5 * cos(w * 9.0), 3.0)) + 0.8 * (1.0 - smoothstep(0.05, 0.22, l)); c = vec3(0.95, 0.94, 0.90); } // a tuft of fine hairs round the seed
        else { a = max(0.0, 1.0 - r * r); c = vec3(0.20, 0.17, 0.12); }
        a *= vA; if (a < 0.004) discard; gl_FragColor = vec4(c * (uAir * 0.75 + uSun * vGlow), a); ${FINISH} }` });
  const mesh = new THREE.Points(g, mat); mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = SEE.particle; mesh.name = 'fx-air'; let cap = max;
  return {
    mesh, setCount(k) { cap = Math.min(max, Math.round(max * 0.625 * k)); g.setDrawRange(0, cap); },
    update(dt, zone, env, wind, cam, px) {
      const m = own.uMix.value, a = AIR[zone] || AIR.highway, dry = Math.max(0, 1 - 1.6 * env.rain) * (env.dark ?? env.night ? 0 : 1) * (1 - 0.8 * env.mist), gusty = Math.min(1.5, 0.6 + 0.4 * (env.wind || 1));
      m.x = damp(m.x, Math.max(a[0], env.dust || 0) * dry, 0.7, dt); m.y = damp(m.y, Math.min(1, a[1] * gusty) * dry, 0.7, dt); m.z = damp(m.z, a[2] * dry, 0.7, dt); mesh.visible = cap > 0 && m.x + m.y + m.z > 0.03;
      const d = own.uDrift.value; d.x += wind.x * 1.1 * dt; d.z += wind.z * 1.1 * dt; d.y += (0.10 * Math.sin(light.shared.uTime.value * 0.4) - 0.06) * dt; own.uPx.value = px / (2 * Math.tan(cam.fov * Math.PI / 360));
    },
  };
}
