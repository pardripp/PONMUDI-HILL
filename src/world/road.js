// The road: a smooth ribbon on route.surfaceY, with everything painted in one shader so nothing can z-fight.
// Asphalt with aggregate, wheel tracks, patches, cracks, broken edges, worn lines, damp sheen and puddles, then a gravel
// and laterite shoulder that uses the terrain's own shader code so the seam is invisible.
import * as THREE from 'three';
import { route } from '../core/route.js';
import { STATIONS, SHOULDER, DRAIN_LIP, hasDrain, verge, solidLine, roadNormal } from './stations.js';
import { GROUND_GLSL, surfaceMaterial } from './ground-shader.js';
import { SOLID } from '../core/layers.js';

const SURFACE = /* glsl */`
  float dist = length(vViewPosition); gStart(dist); vec3 N = normalize(gN); float s = rR.x, o = rR.y, w = rR.z, ao = abs(o), wet = uAtm[5].y;
  vec2 rd = vec2(o, s); vec3 q1 = texture2D(gNoise, rd * 0.105).rgb, q2 = texture2D(gNoise, rd * 0.63 + 0.4).rgb, q0 = texture2D(gNoise, rd * 0.021 + 0.7).rgb;
  // --- shoulder: same layers, same code as the terrain that continues it
  Ground g = Ground(vec3(0.0), vec3(0.0), 0.0, 0.0001); float broken = w + 0.02 + (q1.r - 0.5) * 0.55 + (q2.g - 0.5) * 0.24, tar = 1.0 - smoothstep(-0.03, 0.05 + fwidth(ao), ao - broken);
  if (tar < 0.995) { gFlat(g, 4, 1.0 - rV); gFlat(g, 0, rV); vec3 n1 = texture2D(gNoise, gP.xz * 0.0043).rgb, n2 = gPatch(dist); C = gMacro(g.c / g.w, n1, n2); R = g.r / g.w; Nw = N + g.n / g.w * (1.15 / (1.0 + dist * 0.012));
    C *= 1.0 - 0.30 * wet * (0.35 + 0.65 * (1.0 - rV)); R = clamp(R - 0.22 * wet * (1.0 - rV), 0.35, 1.0); }
  else { C = vec3(0.0); Nw = N; }
  SP = 0.16 + 0.25 * (1.0 - rV);
  // --- asphalt
  if (tar > 0.005) {
    vec2 ua = gP.xz * 0.95; vec3 A = texture2D(rCol, ua).rgb, An = texture2D(rNrm, ua).rgb, A2 = texture2D(rCol, mat2(0.8, 0.6, -0.6, 0.8) * ua * 0.23).rgb; vec3 mk = texture2D(rMask, rd / 9.2 + vec2(0.13, 0.0)).rgb; float mk2 = texture2D(rMask, vec2(o + 3.1, s) / 23.0).b;
    vec3 T = mix(A, mix(A2, textureLod(rCol, ua, 8.0).rgb, 0.7), 0.25 + 0.5 * gFar) * vec3(0.58, 0.61, 0.65); T *= mix(0.80, 1.22, q0.r) * mix(0.90, 1.10, mk2);
    float near = 1.0 / (1.0 + dist * 0.035), track = exp(-pow((ao - 1.10) / 0.30, 2.0)) + exp(-pow((ao - 2.62) / 0.30, 2.0)), oil = exp(-pow((ao - 1.86) / 0.22, 2.0));
    T *= 1.0 - 0.17 * track - 0.10 * oil * q1.b; T = mix(T, T * vec3(0.60, 0.60, 0.62), mk.g * 0.85 * smoothstep(0.35, 0.6, q0.g)); T *= 1.0 - 0.62 * mk.r * mix(0.55, 1.0, near);
    float dust = smoothstep(w - 1.0, w + 0.1, ao) * (0.25 + 0.6 * q1.g) + smoothstep(0.62, 0.85, q0.b) * 0.12; T = mix(T, vec3(0.150, 0.092, 0.060) * (0.7 + 0.6 * q2.r), dust * 0.62);
    // --- worn paint, box-filtered against the pixel size so far lines neither flicker nor swell
    float fo = max(fwidth(ao), 0.0005), fs = max(fwidth(s), 0.0005);
    #define LINE(x, hw) (clamp((hw + fo * 0.5 - abs(x)) / fo, 0.0, 1.0) * min(1.0, 2.0 * hw / fo))
    float edgeL = LINE(ao - (w - 0.24), 0.045), dbl = LINE(ao - 0.115, 0.045), one = LINE(o, 0.05);
    float ph = mod(s, 9.0), dash = fs > 4.0 ? 0.33 : clamp((1.5 + fs * 0.5 - abs(ph - 1.5)) / fs, 0.0, 1.0);
    float line = max(edgeL * 0.8, mix(one * dash, dbl, step(0.5, rL))), wear = smoothstep(0.26, 0.58, q2.r * 0.55 + q1.g * 0.35 + An.b * 0.35) * (1.0 - 0.7 * mk.r);
    T = mix(T, vec3(0.56, 0.55, 0.50) * (0.78 + 0.5 * A.g), line * wear * mix(0.86, 0.72, wet));
    // --- water: a damp film everywhere, puddles only in the hollows and wheel ruts
    vec3 q3 = texture2D(gNoise, vec2(o * 0.040, s * 0.017) + 0.15, 2.5 * gFar).rgb; float low = q3.r * 0.74 + q3.g * 0.10 + q1.r * 0.13 / (1.0 + dist * 0.03) + 0.065 * gFar + track * 0.055 - An.b * 0.05 * near, pud = smoothstep(0.725 - 0.085 * wet, 0.80 - 0.085 * wet + 0.11 * gFar, low) * smoothstep(0.35, 0.65, wet) * (1.0 - 0.5 * gFar);
    float damp = wet * clamp(0.50 + 0.6 * (q1.b - 0.35) + smoothstep(0.50, 0.68, low) * 0.6, 0.0, 1.0), r = 0.93 - 0.10 * track - (0.56 + 0.10 * uAtm[5].z) * damp; T *= 1.0 - 0.46 * damp;
    vec3 tn = N + vec3(An.x * 2.0 - 1.0, 0.0, 1.0 - An.y * 2.0) * 0.85 * near * (1.0 - 0.55 * damp); r = min(1.0, r + 0.10 * (1.0 - near) * (1.0 - wet));
    vec2 rp = vec2(0.0); if (uAtm[5].z > 0.02 && dist < 30.0) { vec2 c = floor(gP.xz * 3.0), f = fract(gP.xz * 3.0) - 0.5; float h = fract(sin(dot(c, vec2(12.99, 78.23))) * 43758.5), t = fract(uAtm[5].x * 1.4 + h), d = length(f); rp = f / max(d, 0.01) * sin((d - t * 0.5) * 60.0) * exp(-abs(d - t * 0.5) * 22.0) * (1.0 - t) * uAtm[5].z * 0.5; }
    tn += vec3(rp.x, 0.0, rp.y) * 0.5 * damp; r = mix(r, 0.2, 0.5 * length(rp) * damp); // drops land on the wet tar too
    if (pud > 0.0) { T *= mix(1.0, 0.50, pud); r = mix(r, mix(0.07, 0.42, gFar), pud); tn = mix(tn, N + vec3(rp.x, 0.0, rp.y), pud); }
    C = mix(C, T, tar); R = mix(R, r, tar); Nw = mix(Nw, tn, tar); AO = mix(1.0, 0.92, tar); SP = mix(SP, max(0.32 + (0.38 + 0.40 * uAtm[5].z) * damp, pud), tar);
  }
  Nw = normalize(Nw);
`;

export function createRoad(ctx, tex) {
  const uniforms = { gCol: { value: tex.ground }, gNrm: { value: tex.groundN }, gNoise: { value: tex.noise }, rCol: { value: tex.asphalt }, rNrm: { value: tex.asphaltN }, rMask: { value: tex.roadmask } };
  const material = surfaceMaterial({ key: 'w-road', uniforms, surface: SURFACE,
    vertexPars: 'attribute vec4 aR; attribute float aV; varying vec4 rR; varying float rV, rL; varying vec3 gP, gN;', vertexMain: 'gP = position; gN = normal; rR = aR; rL = aR.w; rV = aV;',
    pars: `varying vec4 rR; varying float rV, rL; varying vec3 gN; uniform sampler2D rCol, rNrm, rMask;\n${GROUND_GLSL}` });
  material.name = 'road';
  const group = new THREE.Group(); group.name = 'road'; let pos, nor, aR, aV, idx; const p = {}, n = {};
  const start = () => { pos = []; nor = []; aR = []; aV = []; idx = []; };
  const flush = () => { if (!idx.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aR', new THREE.Float32BufferAttribute(aR, 4)); g.setAttribute('aV', new THREE.Float32BufferAttribute(aV, 1)); g.setIndex(idx); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, material); m.receiveShadow = true; m.matrixAutoUpdate = false; m.renderOrder = SOLID.road; m.name = 'road'; group.add(m); start(); };
  const row = (s, dl, dr) => { // one cross-section; dl/dr = is there a drain just after s on the left / right
    const w = route.halfWidthAt(s), L = w + (dl ? DRAIN_LIP : SHOULDER), Rr = w + (dr ? DRAIN_LIP : SHOULDER), line = solidLine(s), v = verge(s);
    for (const off of [-L, -w * 0.98, -w * 0.5, 0, w * 0.5, w * 0.98, Rr]) { route.pointAt(s, off, p); roadNormal(s, Math.abs(off) < 0.1 ? 0 : off, n); pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); aR.push(s, off, w, line); aV.push(v); }
  };
  start(); let from = 0;
  for (let i = 0; i < STATIONS.length - 1; i++) {
    const a = STATIONS[i], b = STATIONS[i + 1], dl = hasDrain(a, -1), dr = hasDrain(a, 1);
    // a new row pair whenever the profile or paint changes, so nothing is smeared between two states
    const fresh = !pos.length || dl !== hasDrain(a - 0.5, -1) || dr !== hasDrain(a - 0.5, 1) || solidLine(a) !== solidLine(STATIONS[i - 1] ?? 0); if (fresh) row(a, dl, dr);
    const solid = solidLine(a); row(b, dl, dr); if (solidLine(b) !== solid) for (let k = aR.length - 25; k < aR.length; k += 4) aR[k] = solid;
    const q = pos.length / 3 - 14; for (let k = 0; k < 6; k++) { const c = q + k; idx.push(c, c + 1, c + 7, c + 1, c + 8, c + 7); }
    if (b - from > 380) { flush(); from = b; }
  }
  flush(); ctx.scene.add(group); return { group, material };
}
