// Things that are lines to the eye because they move fast: sparks off a barrier, and rain.
// Both are drawn as thin quads stretched along their own movement as seen from the moving camera.
import * as THREE from 'three';
import { rng } from '../core/noise.js';
import { FINISH, FOG_FP, FOG_V, FOG_VP } from './light.js';
import { SEE } from '../core/layers.js';

const quad = (g) => { g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };

/** Sparks: hot points thrown off metal, falling and bouncing, gone in under half a second */
export function createSparks(light, max = 64) {
  const geo = quad(new THREE.InstancedBufferGeometry()), aA = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4), aB = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
  aA.setUsage(THREE.DynamicDrawUsage); aB.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aA', aA); geo.setAttribute('aB', aB); geo.instanceCount = 0;
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide,
    vertexShader: `attribute vec4 aA; attribute vec3 aB; varying vec2 vP; varying float vHeat;
      void main() { vec4 a = viewMatrix * vec4(aA.xyz, 1.0), b = viewMatrix * vec4(aA.xyz - aB * 0.018, 1.0); vec2 d = a.xy - b.xy; float L = max(length(d), 0.0001); d /= L; float w = max(0.006, -a.z * 0.0011);
        vec4 p = mix(b, a, position.y * 0.5 + 0.5); p.xy += vec2(-d.y, d.x) * position.x * w + d * position.y * w; vP = position.xy; vHeat = aA.w; gl_Position = projectionMatrix * p; }`,
    fragmentShader: `varying vec2 vP; varying float vHeat; void main() { float a = max(0.0, 1.0 - vP.x * vP.x) * (1.0 - smoothstep(0.7, 1.0, abs(vP.y))); vec3 c = mix(vec3(1.0, 0.25, 0.04), vec3(1.0, 0.82, 0.5), vHeat * vHeat) * (0.6 + 3.2 * vHeat); gl_FragColor = vec4(c * a * min(1.0, vHeat * 3.0), 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = SEE.spark; mesh.name = 'fx-sparks';
  const S = Array.from({ length: max }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, life: 0, floor: 0 })); let n = 0;
  return {
    mesh, clear() { n = 0; mesh.visible = false; },
    burst(x, y, z, vx, vy, vz, count, floor) { for (let i = 0; i < count && n < max; i++) { const s = S[n++], k = 0.3 + Math.random() * 0.8, a = Math.random() * 6.283, w = 1.2 + Math.random() * 3; Object.assign(s, { x: x + (Math.random() - 0.5) * 0.3, y: y + (Math.random() - 0.5) * 0.2, z: z + (Math.random() - 0.5) * 0.3, vx: vx * k + Math.cos(a) * w, vy: vy * k + 0.6 + Math.random() * 3, vz: vz * k + Math.sin(a) * w, t: 0, life: 0.16 + Math.random() * 0.34, floor }); } },
    update(dt) {
      for (let i = 0; i < n; i++) { const s = S[i]; s.t += dt; if (s.t >= s.life) { n--; S[i] = S[n]; S[n] = s; i--; continue; } s.vy -= 9.8 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; if (s.y < s.floor + 0.02 && s.vy < 0) { s.y = s.floor + 0.02; s.vy *= -0.35; s.vx *= 0.7; s.vz *= 0.7; }
        aA.setXYZW(i, s.x, s.y, s.z, 1 - s.t / s.life); aB.setXYZ(i, s.vx, s.vy, s.vz); }
      mesh.visible = n > 0; geo.instanceCount = n; if (n) { aA.needsUpdate = true; aB.needsUpdate = true; }
    },
  };
}

/** Rain: drops keep their own place in the world (a box of them repeats around the camera), so driving through it looks right */
export function createRain(light, max = 2600) {
  const geo = quad(new THREE.InstancedBufferGeometry()), r = rng(77), s = new Float32Array(max * 4); for (let i = 0; i < max * 4; i++) s[i] = r();
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(s, 4)); const own = { uCam: { value: new THREE.Vector3() }, uFall: { value: new THREE.Vector3() }, uVel: { value: new THREE.Vector3() }, uDrift: { value: new THREE.Vector3() }, uAmount: { value: 0 }, uClear: { value: 0.7 } };
  const mat = new THREE.ShaderMaterial({ uniforms: light.uniforms(own), transparent: true, depthWrite: false, fog: true, side: THREE.DoubleSide,
    vertexShader: `${FOG_VP}
      attribute vec4 aSeed; uniform vec3 uCam, uFall, uVel, uDrift; uniform float uAmount, uClear; varying vec2 vP; varying float vA;
      void main() {
        float back = step(0.6, fract(aSeed.w * 7.13)), reach = 9.0 + 11.0 * back; // near drops, and a thinner field further off
        vec3 box = vec3(2.0, 1.25, 2.0) * reach, w = mod(aSeed.xyz * box + uDrift * (0.88 + 0.24 * aSeed.w) - uCam, box) - box * 0.5 + uCam; // fixed in the world, repeated around the eye
        vec3 rel = (uFall * (0.88 + 0.24 * aSeed.w) - uVel) * 0.028; float len = length(rel); rel *= min(1.0, 0.8 / len); // what the eye smears together
        vec4 a = viewMatrix * vec4(w, 1.0), b = viewMatrix * vec4(w - rel, 1.0); float z = -a.z; vec2 pa = a.xy / max(z, 0.05), pb = b.xy / max(-b.z, 0.05), d = pa - pb; float L = length(d); d = L > 0.0001 ? d / L : vec2(0.0, 1.0);
        float real = 0.0022, wide = max(real, z * 0.0014); vec4 mvPosition = mix(b, a, position.y * 0.5 + 0.5); mvPosition.xy += vec2(-d.y, d.x) * position.x * wide;
        vP = position.xy; vA = (real / wide * 0.6 + 0.4) * smoothstep(uClear, uClear + 0.9, z) * (1.0 - smoothstep(reach * 0.6, reach, length(w - uCam))) * step(aSeed.w, uAmount * 1.2);
        gl_Position = vA <= 0.001 || -b.z < 0.1 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mvPosition; ${FOG_V}
      }`,
    fragmentShader: `${FOG_FP}
      varying vec2 vP; varying float vA; void main() { /* multisampling can push vP past the edge, hence max() */ float a = max(0.0, 1.0 - vP.x * vP.x) * (1.0 - smoothstep(0.35, 1.0, abs(vP.y))) * vA * 0.85; gl_FragColor = vec4(uAir * 1.7 + uSun * 0.15, a); ${FINISH} }` });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = SEE.rain; mesh.name = 'fx-rain'; const prev = new THREE.Vector3(1e9, 0, 0), v = new THREE.Vector3();
  return {
    mesh, setCount(k) { geo.instanceCount = Math.min(max, Math.round(max * k)); },
    update(dt, amount, cam, wind, clear) {
      own.uAmount.value = amount; own.uClear.value = clear; mesh.visible = amount > 0.02; const p = v.setFromMatrixPosition(cam.matrixWorld);
      if (dt > 0) { const jump = p.distanceTo(prev); if (jump > 4) own.uVel.value.set(0, 0, 0); else { const k = 1 - Math.exp(-dt * 12), e = own.uVel.value; e.x += ((p.x - prev.x) / dt - e.x) * k; e.y += ((p.y - prev.y) / dt - e.y) * k; e.z += ((p.z - prev.z) / dt - e.z) * k; }
        own.uFall.value.set(wind.x * 1.2, -8.6, wind.z * 1.2); own.uDrift.value.addScaledVector(own.uFall.value, dt); prev.copy(p); }
      own.uCam.value.copy(p);
    },
  };
}
