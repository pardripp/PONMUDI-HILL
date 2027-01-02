// Soft round particles for smoke, dust, spray and mist. One draw call for all of them.
// Each is a camera-facing quad with a torn, cloud-like density map: it is shaded like a ball by the sun, dissolves from
// the edges as it ages, and melts into the ground and into the lens instead of being cut by them.
import * as THREE from 'three';
import { fbm, smoothstep } from '../core/noise.js';
import { FINISH, FOG_FP, FOG_V, FOG_VP } from './light.js';
import { SEE } from '../core/layers.js';

const TILE = 128;
/** Four different puffs in one 2x2 texture. Density reaches zero well inside each tile, so no square can ever show. */
function puffTexture() {
  const N = TILE * 2, d = new Uint8Array(N * N);
  for (let t = 0; t < 4; t++) for (let j = 0; j < TILE; j++) for (let i = 0; i < TILE; i++) {
    const x = (i + 0.5) / TILE * 2 - 1, y = (j + 0.5) / TILE * 2 - 1, r = Math.hypot(x, y);
    let v = 0; if (r < 0.98) { const n = fbm(x * 2.1 + t * 17.3, y * 2.1 - t * 9.1, 4), e = r + n * 0.42; v = smoothstep(0.92, 0.05, e) * (0.78 + 0.5 * fbm(x * 5 + t * 31, y * 5 + 4, 3)) * smoothstep(0.96, 0.68, r); }
    d[((t >> 1) * TILE + j) * N + (t & 1) * TILE + i] = Math.max(0, Math.min(1, v)) * 255;
  }
  const tex = new THREE.DataTexture(d, N, N, THREE.RedFormat); tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.unpackAlignment = 1; tex.needsUpdate = true; return tex;
}

export function createParticles(light, max = 520) {
  const geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); geo.setIndex([0, 1, 2, 0, 2, 3]);
  const at = (n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(n, a); return a; };
  const aPos = at('aPos'), aCol = at('aCol'), aMisc = at('aMisc'); geo.instanceCount = 0;
  const mat = new THREE.ShaderMaterial({
    uniforms: light.uniforms({ tPuff: { value: puffTexture() } }), transparent: true, depthWrite: false, fog: true,
    vertexShader: `${FOG_VP}
      attribute vec4 aPos, aCol, aMisc; varying vec2 vUv, vP; varying vec4 vCol; varying float vY, vAge;
      void main() {
        float c = cos(aMisc.x), s = sin(aMisc.x), tile = floor(aMisc.y); vec2 q = vec2(position.x * c - position.y * s, position.x * s + position.y * c);
        vec4 mvPosition = viewMatrix * vec4(aPos.xyz, 1.0); mvPosition.xy += q * aPos.w; vP = q;
        vUv = (position.xy * 0.5 + 0.5 + vec2(mod(tile, 2.0), floor(tile * 0.5))) * 0.5;
        float up = aPos.y + (viewMatrix[1][0] * q.x + viewMatrix[1][1] * q.y) * aPos.w;
        vY = (up - aMisc.z) / max(aPos.w * 0.55, 0.05); vAge = aMisc.w;
        vCol = aCol; vCol.a *= smoothstep(0.25, 1.6, -mvPosition.z / (aPos.w + 0.25)); // melt away before touching the lens
        gl_Position = projectionMatrix * mvPosition; ${FOG_V}
      }`,
    fragmentShader: `${FOG_FP}
      uniform sampler2D tPuff; varying vec2 vUv, vP; varying vec4 vCol; varying float vY, vAge;
      void main() {
        float d = texture2D(tPuff, vUv).r, a = smoothstep(vAge * 0.55, 1.0 - 0.25 * vAge, d + vAge * 0.12) * vCol.a * smoothstep(0.0, 1.0, vY);
        if (a < 0.003) discard;
        vec3 n = vec3(vP, sqrt(max(0.0, 1.0 - dot(vP, vP)))); float sun = 0.5 + 0.5 * dot(n, uSunV);
        gl_FragColor = vec4(vCol.rgb * (uAir * 0.95 + uSun * sun * sun * (0.35 + 0.65 * d)), a);
        ${FINISH}
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = SEE.particle; mesh.visible = false; mesh.name = 'fx-particles';

  // Pool: plain typed arrays, dead particles are replaced by the last live one
  const F = 20, D = new Float32Array(max * F); let n = 0, cap = max;
  const X = 0, VX = 3, SIZE = 6, GROW = 7, R = 8, ALPHA = 11, AGE = 12, LIFE = 13, ROT = 14, SPIN = 15, TILEI = 16, GROUND = 17, DRAG = 18, RISE = 19;
  return {
    mesh, get count() { return n; }, setCapacity(k) { cap = Math.max(24, Math.min(max, Math.round(max * k))); if (n > cap) n = cap; }, clear() { n = 0; mesh.visible = false; geo.instanceCount = 0; },
    /** o: x,y,z, vx,vy,vz, size (radius in m), grow (m/s), rgb (0..1 albedo), alpha, life, ground (height it stands on), drag, rise (m/s2), spin */
    add(o) {
      if (n >= cap) return; const i = n++ * F; D[i] = o.x; D[i + 1] = o.y; D[i + 2] = o.z; D[i + VX] = o.vx || 0; D[i + 4] = o.vy || 0; D[i + 5] = o.vz || 0; D[i + SIZE] = o.size; D[i + GROW] = o.grow || 0;
      D[i + R] = o.r; D[i + 9] = o.g; D[i + 10] = o.b; D[i + ALPHA] = o.alpha; D[i + AGE] = 0; D[i + LIFE] = o.life; D[i + ROT] = Math.random() * 6.283; D[i + SPIN] = (Math.random() - 0.5) * (o.spin ?? 0.9); D[i + TILEI] = Math.floor(Math.random() * 4); D[i + GROUND] = o.ground ?? -1e4; D[i + DRAG] = o.drag ?? 1.5; D[i + RISE] = o.rise || 0;
    },
    update(dt) {
      const P = aPos.array, C = aCol.array, M = aMisc.array;
      for (let k = 0; k < n; k++) {
        const i = k * F; D[i + AGE] += dt; if (D[i + AGE] >= D[i + LIFE]) { n--; if (k < n) D.copyWithin(i, n * F, n * F + F); k--; continue; }
        const drag = Math.exp(-D[i + DRAG] * dt), t = D[i + AGE] / D[i + LIFE], q = k * 4;
        D[i + 3] *= drag; D[i + 4] = D[i + 4] * drag + D[i + RISE] * dt; D[i + 5] *= drag; D[i] += D[i + 3] * dt; D[i + 1] += D[i + 4] * dt; D[i + 2] += D[i + 5] * dt;
        D[i + SIZE] += D[i + GROW] * dt * (1.4 - t); D[i + ROT] += D[i + SPIN] * dt;
        P[q] = D[i]; P[q + 1] = D[i + 1]; P[q + 2] = D[i + 2]; P[q + 3] = D[i + SIZE]; C[q] = D[i + R]; C[q + 1] = D[i + 9]; C[q + 2] = D[i + 10]; C[q + 3] = D[i + ALPHA] * Math.min(1, t * 9) * (1 - t * t);
        M[q] = D[i + ROT]; M[q + 1] = D[i + TILEI]; M[q + 2] = D[i + GROUND]; M[q + 3] = t;
      }
      mesh.visible = n > 0; geo.instanceCount = n; if (n) for (const a of [aPos, aCol, aMisc]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; }
    },
  };
}
