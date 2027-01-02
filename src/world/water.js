// Kallar river: a flowing sheet along the channel, foam at the banks and over the shallows, sky reflected from the environment map.
import * as THREE from 'three';
import { river } from '../core/river.js';
import { surfaceMaterial } from './ground-shader.js';
import { SEE } from '../core/layers.js';

export function createWater(ctx, tex) {
  const { terrain, scene } = ctx, pos = [], uv = [], dep = [], idx = [], COL = 14, half = 13; let rows = 0;
  for (let t = -330; t <= 330; t += 3) {
    const c = river.pointAt(t), a = river.pointAt(t - 1), b = river.pointAt(t + 1); let nx = -(b.z - a.z), nz = b.x - a.x; const l = Math.hypot(nx, nz); nx /= l; nz /= l;
    for (let j = 0; j <= COL; j++) { const o = (j / COL * 2 - 1) * half, x = c.x + nx * o, z = c.z + nz * o; pos.push(x, c.y, z); uv.push(o, t); dep.push(c.y - terrain.height(x, z)); }
    if (rows++) for (let j = 0; j < COL; j++) { const q = (rows - 1) * (COL + 1) + j, p = q - COL - 1; idx.push(p, p + 1, q, q, p + 1, q + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aF', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aD', new THREE.Float32BufferAttribute(dep, 1)); g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere();
  if (g.attributes.normal.getY(0) < 0) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; } g.computeVertexNormals(); }
  const m = surfaceMaterial({ key: 'w-water', uniforms: { gNoise: { value: tex.noise } }, params: { transparent: true, roughness: 0.1 },
    vertexPars: 'attribute vec2 aF; attribute float aD; varying vec2 wF; varying float wD; varying vec3 wP;', vertexMain: 'wF = aF; wD = aD; wP = position;', pars: 'varying vec2 wF; varying float wD; varying vec3 wP; uniform sampler2D gNoise;',
    surface: /* glsl */`
      float t = uAtm[5].x, dist = length(vViewPosition); vec2 f = wF; float calm = 1.0 / (1.0 + dist * 0.02);
      // two copies of the ripples slide downstream out of step and cross-fade, so the flow never visibly resets
      vec3 a = texture2D(gNoise, vec2(f.x * 0.13, f.y * 0.055 - t * 0.075)).rgb, b = texture2D(gNoise, vec2(f.x * 0.21 + 0.4, f.y * 0.11 - t * 0.16)).rgb, c = texture2D(gNoise, vec2(f.x * 0.47, f.y * 0.29 - t * 0.33)).rgb, bed = texture2D(gNoise, f * 0.045 + 0.2).rgb;
      float rip = 0.35 + 0.65 * calm; Nw = normalize(vec3(((a.g - 0.5) * 0.13 + (b.b - 0.5) * 0.10 + (c.g - 0.5) * 0.07 * calm) * rip, 1.0, ((a.b - 0.5) * 0.13 + (b.g - 0.5) * 0.10 + (c.b - 0.5) * 0.07 * calm) * rip));
      float depth = wD + (bed.r - 0.5) * 0.9, shore = smoothstep(0.55, 0.0, depth), rapid = smoothstep(0.60, 0.78, bed.g * 0.65 + a.r * 0.45);
      vec3 e = texture2D(gNoise, vec2(f.x * 0.34 + 0.3, f.y * 0.050 - t * 0.12)).rgb; // long streaks drawn out by the current
      float foam = clamp(shore * smoothstep(0.40, 0.80, e.r * 0.55 + c.r * 0.5) * 0.75 + rapid * smoothstep(0.60, 0.86, e.g * 0.6 + b.b * 0.45) * 0.45, 0.0, 1.0);
      C = mix(vec3(0.085, 0.080, 0.042), vec3(0.018, 0.040, 0.030), smoothstep(0.1, 1.5, depth)); C = mix(C, vec3(0.62, 0.65, 0.64), foam); R = mix(0.07 + 0.1 * (1.0 - calm), 0.8, foam);
      diffuseColor.a = max(foam * 0.9, mix(0.55, 0.94, smoothstep(0.0, 1.1, depth))) * smoothstep(-0.05, 0.10, wD);` });
  const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.renderOrder = SEE.river; mesh.matrixAutoUpdate = false; mesh.name = 'river'; scene.add(mesh); return { mesh };
}
