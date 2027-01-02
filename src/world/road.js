// The road: a smooth ribbon on route.surfaceY, with everything painted in one shader so nothing can z-fight.
// Asphalt with aggregate, wheel tracks, patches, cracks, broken edges, worn lines, damp sheen and puddles, then a gravel
// and laterite shoulder that uses the terrain's own shader code so the seam is invisible.
import * as THREE from 'three';
import { route } from '../core/route.js';
import { STATIONS, SHOULDER, DRAIN_LIP, hasDrain, verge, solidLine, roadNormal } from './stations.js';
import { markAt, pavedAt } from './road-plan.js';
import { GROUND_GLSL, surfaceMaterial } from './ground-shader.js';
import { SOLID } from '../core/layers.js';

const SURFACE = /* glsl */`
  float tarShine = 0.0;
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
#ifndef GROUND_LITE
    T *= mix(0.80, 1.16, smoothstep(0.25, 0.75, q2.b * 0.6 + A.g * 0.5)); // stones polished pale among the tar
    { // tar poured into long cracks, rubber scrubbed off in the bends, and joints where one day's laying met the next
      vec2 sv = vec2(o * 0.11, s * 0.019); float sn = texture2D(gNoise, sv + 0.55).r - 0.5 + (q2.r - 0.5) * 0.03, sw = 0.0055 + fwidth(sn) * 0.5, seal = (1.0 - smoothstep(sw * 0.6, sw, abs(sn))) * smoothstep(0.50, 0.62, q0.r) * near;
      T = mix(T, vec3(0.018), seal * 0.85); tarShine = seal; float scrub = smoothstep(0.010, 0.040, rK.w) * smoothstep(0.50, 0.72, texture2D(gNoise, vec2(o * 0.42, s * 0.011) + 0.2).g); T *= 1.0 - 0.5 * scrub;
      float jt = abs(mod(s + 31.0, 127.0) - 60.0 - (q2.r - 0.5) * 0.3); T *= 1.0 - 0.45 * (1.0 - smoothstep(0.03, 0.06 + fwidth(s), jt)) * near; T *= step(60.0, mod(s + 31.0, 127.0)) > 0.5 ? 1.06 : 0.95; }
#endif
    T *= 1.0 - 0.17 * track - 0.10 * oil * q1.b; T = mix(T, T * vec3(0.60, 0.60, 0.62), mk.g * 0.85 * smoothstep(0.35, 0.6, q0.g)); T *= 1.0 - 0.62 * mk.r * mix(0.55, 1.0, near);
    float dust = smoothstep(w - 1.0, w + 0.1, ao) * (0.25 + 0.6 * q1.g) + smoothstep(0.62, 0.85, q0.b) * 0.12; T = mix(T, vec3(0.150, 0.092, 0.060) * (0.7 + 0.6 * q2.r), dust * 0.62);
#ifndef GROUND_LITE
    { // weeds and moss rooted in the cracks and along the crumbling edge, where no wheel keeps them down
      float calm = smoothstep(w - 1.2, w - 0.5, ao) * (1.0 - step(0.5, rK.z)), leaf = smoothstep(0.36, 0.60, q2.g * 0.6 + A.g * 0.9), rim = broken - ao, seam = abs(ao - w + 0.40 + (q1.g - 0.5) * 0.30);
      float root = max(smoothstep(0.08, 0.30, mk.r), max(smoothstep(0.30, 0.04, rim + (q2.b - 0.5) * 0.35), smoothstep(0.055, 0.015, seam + (q2.r - 0.5) * 0.06))), where = smoothstep(0.44, 0.56, q1.b * 0.5 + q0.g * 0.5);
      T = mix(T, mix(vec3(0.026, 0.044, 0.010), vec3(0.085, 0.130, 0.030), leaf), calm * root * where * mix(0.55, 0.95, leaf) * near); }
#endif
    // --- worn paint, box-filtered against the pixel size so far lines neither flicker nor swell
    float fo = max(fwidth(ao), 0.0005), fs = max(fwidth(s), 0.0005);
    #define LINE(x, hw) (clamp((hw + fo * 0.5 - abs(x)) / fo, 0.0, 1.0) * min(1.0, 2.0 * hw / fo))
    float edgeL = LINE(ao - (w - 0.24), 0.045), dbl = LINE(ao - 0.115, 0.045), one = LINE(o, 0.05);
    float ph = mod(s, 9.0), dash = fs > 4.0 ? 0.33 : clamp((1.5 + fs * 0.5 - abs(ph - 1.5)) / fs, 0.0, 1.0);
    
    float pav = step(0.5, rK.z); if (pav > 0.5) { // interlocking blocks in two greys and a brick red, sunk a little under the wheels, with a concrete edge
      vec2 pq = vec2(o / 0.225 + 0.16 * sin(s * 27.93), s / 0.1125); pq.x += 0.5 * mod(floor(pq.y), 2.0); vec2 pc = floor(pq), pf = abs(fract(pq) - 0.5); float pid = fract(sin(dot(pc, vec2(12.99, 78.23))) * 43758.5), fine = 1.0 - smoothstep(0.35, 1.1, max(fwidth(pq.x), fwidth(pq.y)));
      float gap = max(smoothstep(0.42, 0.49, pf.x), smoothstep(0.38, 0.49, pf.y)) * fine, rowC = max(clamp((ao - w + 1.02) / fo + 0.5, 0.0, 1.0), step(0.86, pid) * fine); vec3 red = vec3(0.235, 0.098, 0.066), grey = vec3(0.205, 0.198, 0.182);
      vec3 P = mix(grey, red, rowC * 0.9) * mix(1.0, mix(0.74, 1.24, pid), fine) * (0.80 + 0.45 * A.g) * mix(0.82, 1.12, q0.r); P *= 1.0 - 0.72 * gap; P = mix(P, vec3(0.050, 0.064, 0.022), gap * smoothstep(0.45, 0.7, q1.g) * 0.8);
      P = mix(P, vec3(0.24, 0.235, 0.215) * (0.75 + 0.5 * A.g), smoothstep(w - 0.34, w - 0.32, ao)); T = mix(P * (1.0 - 0.22 * track), vec3(0.150, 0.092, 0.060), dust * 0.45); tarShine = 0.0; }
    float line = max(edgeL * 0.8, mix(one * dash, dbl, step(0.5, rL))), wear = smoothstep(0.24, 0.60, q2.r * 0.55 + q1.g * 0.35 + An.b * 0.35) * (1.0 - 0.7 * mk.r);
    T = mix(T, vec3(0.56, 0.55, 0.50) * (0.78 + 0.5 * A.g), line * wear * mix(0.86, 0.72, wet));
    // --- crossings, strips and words, thick paint that wears off first under the wheels
    if (rK.x > 0.5) { vec2 wu = (vec2(o, rK.y) + vec2(o < 0.0 ? 1.95 : -1.95, 0.0)) * (o < 0.0 ? 1.0 : -1.0), wd = vec2(fo, 0.0), we = vec2(0.0, fs); // x to the driver's right, y ahead
      float t = rK.y, paint = 0.0; vec3 pc = vec3(0.60, 0.59, 0.54);
      if (rK.x < 1.5) { float bar = abs(fract(o + 0.5) - 0.5); paint = clamp((0.27 - bar) / fo + 0.5, 0.0, 1.0) * LINE(t, 1.5) * step(ao, w - 0.35); paint = max(paint, LINE(wu.y + 3.2, 0.15) * step(ao, w - 0.3) * step(0.15, ao)); }
      else if (rK.x < 2.5) { float g = abs(mod(t + 0.3, 0.6) - 0.3); paint = clamp((0.09 - g) / fs + 0.5, 0.0, 1.0) * step(min(abs(t), abs(abs(t) - 4.5)), 1.2) * step(ao, w - 0.35); paint = mix(paint, 0.3, smoothstep(0.3, 1.0, fs) * step(0.01, paint)); }
      else { vec2 cell = vec2(wu.x / 2.5 + 0.5, wu.y / 6.4 + 0.5); if (cell.x > 0.0 && cell.x < 1.0 && cell.y > 0.0 && cell.y < 1.0) paint = textureGrad(rPaint, vec2((cell.x + rK.x - 3.0) / 3.0, cell.y), wd / vec2(7.5, 1.0), we / vec2(1.0, 6.4)).r; }
      line *= rK.x < 1.5 ? step(6.0, abs(t)) : 1.0; float keep = smoothstep(0.16, 0.50, q2.r * 0.5 + q1.b * 0.3 + An.b * 0.4 - 0.10 * track) * (1.0 - 0.6 * mk.r); T = mix(T, pc * (0.72 + 0.5 * A.g), paint * keep * mix(0.90, 0.74, wet)); }
    // --- reflector studs: a small bright block by day, lit by your own lamps at night
#ifndef GROUND_LITE
    { float sp = abs(mod(s, 9.0) - 6.0), hs = max(0.05, fs * 0.5), ho = max(0.055, fo * 0.5), mid = step(ao, 0.6), edge = ao - (w - 0.42), box = step(sp, hs) * max(step(abs(rL > 0.5 ? ao : o), ho) * mid, step(abs(edge), ho)) * (1.0 - pav * mid) * smoothstep(150.0, 90.0, dist);
      if (box > 0.5) { float face = step(0.3, fract((mod(s, 9.0) - 5.95) / 0.1)); T = mix(vec3(0.34, 0.33, 0.30), mid > 0.5 ? vec3(0.50, 0.50, 0.46) : vec3(0.55, 0.20, 0.03), face) * min(1.0, 0.05 / hs + 0.35); studGlow = (mid > 0.5 ? vec3(1.0, 0.94, 0.78) : vec3(1.0, 0.42, 0.06)) * uAtm[7].x * smoothstep(95.0, 55.0, dist) * (1.0 + 4.0 * smoothstep(4.0, 16.0, dist)); } }
#endif
    // --- water: a damp film everywhere, puddles only in the hollows and wheel ruts
    vec3 q3 = texture2D(gNoise, vec2(o * 0.040, s * 0.017) + 0.15, 2.5 * gFar).rgb; float low = q3.r * 0.74 + q3.g * 0.10 + q1.r * 0.13 / (1.0 + dist * 0.03) + 0.065 * gFar + track * 0.055 - An.b * 0.05 * near, pud = smoothstep(0.725 - 0.085 * wet, 0.80 - 0.085 * wet + 0.11 * gFar, low) * smoothstep(0.35, 0.65, wet) * (1.0 - 0.5 * gFar);
    float damp = wet * clamp(0.50 + 0.6 * (q1.b - 0.35) + smoothstep(0.50, 0.68, low) * 0.6, 0.0, 1.0), r = 0.93 - 0.10 * track - (0.56 + 0.10 * uAtm[5].z) * damp; T *= 1.0 - 0.46 * damp;
    vec3 tn = N + vec3(An.x * 2.0 - 1.0, 0.0, 1.0 - An.y * 2.0) * 0.85 * near * (1.0 - 0.55 * damp); r = min(1.0, r + 0.10 * (1.0 - near) * (1.0 - wet));
    vec2 rp = vec2(0.0); if (uAtm[5].z > 0.02 && dist < 30.0) { vec2 c = floor(gP.xz * 3.0), f = fract(gP.xz * 3.0) - 0.5; float h = fract(sin(dot(c, vec2(12.99, 78.23))) * 43758.5), t = fract(uAtm[5].x * 1.4 + h), d = length(f); rp = f / max(d, 0.01) * sin((d - t * 0.5) * 60.0) * exp(-abs(d - t * 0.5) * 22.0) * (1.0 - t) * uAtm[5].z * 0.5; }
    tn += vec3(rp.x, 0.0, rp.y) * 0.5 * damp; r = mix(r, 0.2, 0.5 * length(rp) * damp); // drops land on the wet tar too
    if (pud > 0.0) { T *= mix(1.0, 0.50, pud); r = mix(r, mix(0.07, 0.42, gFar), pud); tn = mix(tn, N + vec3(rp.x, 0.0, rp.y), pud); }
    r = mix(r, 0.38, tarShine * 0.7); C = mix(C, T, tar); R = mix(R, r, tar); Nw = mix(Nw, tn, tar); AO = mix(1.0, 0.92, tar); SP = mix(SP, max(0.32 + (0.38 + 0.40 * uAtm[5].z) * damp, pud), tar);
  }
  Nw = normalize(Nw);
`;

/** The words on the tar, drawn tall because a driver sees them from a low angle. Three cells side by side */
function paintWords() {
  const c = document.createElement('canvas'); c.width = 768; c.height = 512; const g = c.getContext('2d'), t = new THREE.CanvasTexture(c); t.anisotropy = 8;
  const draw = () => { g.fillStyle = '#000'; g.fillRect(0, 0, 768, 512); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    [['SLOW', 'പതുക്കെ'], ['SCHOOL', 'സ്കൂൾ'], ['BUS', 'ബസ്']].forEach((w, i) => w.forEach((text, j) => { g.save(); g.translate(128 + i * 256, j ? 392 : 130); g.font = "700 100px 'Anek Malayalam','Noto Sans Malayalam','Nirmala UI',sans-serif"; const m = g.measureText(text).width; g.scale(232 / m, 2.05); g.fillText(text, 0, 6); g.restore(); })); t.needsUpdate = true; };
  draw(); document.fonts?.load("700 100px 'Anek Malayalam'", 'പതുക്കെ SLOW').then(draw, () => {}); return t;
}

export function createRoad(ctx, tex) {
  const uniforms = { gCol: { value: tex.ground }, gNrm: { value: tex.groundN }, gNoise: { value: tex.noise }, rCol: { value: tex.asphalt }, rNrm: { value: tex.asphaltN }, rMask: { value: tex.roadmask }, rPaint: { value: paintWords() } };
  const material = surfaceMaterial({ key: 'w-road', uniforms, surface: SURFACE,
    vertexPars: 'attribute vec4 aR, aK; attribute float aV; varying vec4 rR, rK; varying float rV, rL; varying vec3 gP, gN;', vertexMain: 'gP = position; gN = normal; rR = aR; rK = aK; rL = aR.w; rV = aV;',
    pars: `varying vec4 rR, rK; vec3 studGlow = vec3(0.0); uniform sampler2D rPaint; varying float rV, rL; varying vec3 gN; uniform sampler2D rCol, rNrm, rMask;\n${GROUND_GLSL}` });
  const patched = material.onBeforeCompile; material.onBeforeCompile = (sh, r) => { patched(sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += studGlow;'); };
  material.name = 'road';
  const group = new THREE.Group(); group.name = 'road'; let pos, nor, aR, aK, aV, idx; const p = {}, n = {};
  const start = () => { pos = []; nor = []; aR = []; aK = []; aV = []; idx = []; };
  const flush = () => { if (!idx.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aR', new THREE.Float32BufferAttribute(aR, 4)); g.setAttribute('aK', new THREE.Float32BufferAttribute(aK, 4)); g.setAttribute('aV', new THREE.Float32BufferAttribute(aV, 1)); g.setIndex(idx); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, material); m.receiveShadow = true; m.matrixAutoUpdate = false; m.renderOrder = SOLID.road; m.name = 'road'; group.add(m); start(); };
  const row = (s, dl, dr, mk, paved) => { // one cross-section; dl/dr = is there a drain just after s on the left / right
    const w = route.halfWidthAt(s), L = w + (dl ? DRAIN_LIP : SHOULDER), Rr = w + (dr ? DRAIN_LIP : SHOULDER), line = solidLine(s), v = verge(s), bend = Math.abs(route.curvatureAt(s));
    for (const off of [-L, -w * 0.98, -w * 0.5, 0, w * 0.5, w * 0.98, Rr]) { route.pointAt(s, off, p); roadNormal(s, Math.abs(off) < 0.1 ? 0 : off, n); pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); aR.push(s, off, w, line); aK.push(mk ? mk.kind : 0, mk ? s - mk.s : 0, paved ? 1 : 0, bend); aV.push(v); }
  };
  start(); let from = 0;
  for (let i = 0; i < STATIONS.length - 1; i++) {
    const a = STATIONS[i], b = STATIONS[i + 1], dl = hasDrain(a, -1), dr = hasDrain(a, 1), h = (a + b) / 2, was = i ? (STATIONS[i - 1] + a) / 2 : 0, mk = markAt(h), paved = pavedAt(h);
    // a new row pair whenever the profile or paint changes, so nothing is smeared between two states
    const fresh = !pos.length || dl !== hasDrain(a - 0.5, -1) || dr !== hasDrain(a - 0.5, 1) || solidLine(a) !== solidLine(STATIONS[i - 1] ?? 0) || mk !== markAt(was) || paved !== pavedAt(was); if (fresh) row(a, dl, dr, mk, paved);
    const solid = solidLine(a); row(b, dl, dr, mk, paved); if (solidLine(b) !== solid) for (let k = aR.length - 25; k < aR.length; k += 4) aR[k] = solid;
    const q = pos.length / 3 - 14; for (let k = 0; k < 6; k++) { const c = q + k; idx.push(c, c + 1, c + 7, c + 1, c + 8, c + 7); }
    if (b - from > 380) { flush(); from = b; }
  }
  flush(); ctx.scene.add(group); return { group, material };
}
