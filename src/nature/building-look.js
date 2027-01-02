// What makes walls, roofs and windows look lived in: theme colours, mud splashed up from the ground, algae, moss, peeling paint,
// roof tiles that differ, wet surfaces in the rain, rooms and curtains behind the glass, and lamplight on walls after dark.
// It is laid over the shared surface material, at places in three's own shader that the other patches leave alone.
// Attribute aB (whole numbers, see Kit.geometry): colour slot x64, metres above the floor x256, window size, lamplight x1000.
import * as THREE from 'three';
import { palette, SLOTS } from './palette.js';
import { uniforms } from './materials.js';
import { LIFT } from '../core/layers.js';

/** Slots from here on are window panes; the rest of the number is that window's own random value */
export const GLASS = 40;

const VERT = /* glsl */`
attribute vec4 aB; varying vec4 vB; varying vec3 vBw, vBn; uniform vec3 uPal[${SLOTS}];`;
const COLOUR = /* glsl */`
float lay = floor(vSuv.z + 0.5), bH = vB.y, bPane = step(${GLASS - 1}.5, vB.x), bWet = 0.0, bShine = 0.0; vec3 bGlow = vec3(0.0);
#ifdef USE_FOG
  bWet = uAtm[5].y;
#endif
if (bPane > 0.5) { // --- a window: curtain, then a small room drawn by following the view ray into a box
  float seed = (vB.x - ${GLASS}.0) / 8.0, s2 = fract(seed * 17.3), s3 = fract(seed * 41.7); float ph = floor(vB.z / 512.0 + 0.001); vec2 size = vec2((vB.z - ph * 512.0) / 100.0, ph / 20.0), p = vSuv.xy;
  float lampOn = max(0.0, -vSg.y) * uNight; vec3 warm = s3 > 0.72 ? vec3(0.80, 0.92, 1.0) : vec3(1.0, 0.66, 0.30); // one home in four has a tube light
  vec3 wallC = mix(vec3(0.62, 0.72, 0.62), vec3(0.78, 0.66, 0.50), s2), room = wallC * 0.5;
#ifndef BUILDING_LITE
  vec3 N = normalize(vBn), T = normalize(vec3(N.z, 0.0, -N.x)), V = normalize(vBw - cameraPosition); vec3 rd = vec3(dot(V, T), V.y, max(0.02, -dot(V, N))); rd += vec3(1e-4);
  vec3 lo = vec3(-0.8, -1.35, 0.0), hi = vec3(size.x + 0.8, size.y + 0.55, 2.7), ro = vec3(p, 0.0); vec3 tt = (mix(lo, hi, step(0.0, rd)) - ro) / rd; float t = min(tt.x, min(tt.y, tt.z)); vec3 h = ro + rd * t;
  float side = t < tt.z ? 1.0 : 0.0; room = wallC * (side > 0.5 ? (tt.y < tt.x ? (rd.y > 0.0 ? 0.9 : 0.35) : 0.7) : 1.0);
  if (side < 0.5) { vec2 k = abs(h.xy - vec2(size.x * (0.2 + 0.6 * s3), size.y * 0.55)); room *= k.x < 0.28 && k.y < 0.20 ? 0.35 : 1.0; room *= h.x < size.x * s2 && h.y < 0.35 ? 0.45 : 1.0; } // a picture and a cupboard
  room *= 0.55 + 0.9 * exp(-1.4 * length(h - vec3(size.x * 0.5, size.y + 0.4, 1.3)));
#endif
  float half1 = step(0.55, s2), cw = size.x * mix(0.14, 0.30, s3), fold = 0.72 + 0.28 * sin(p.x * 58.0 + sin(p.y * 3.0) * 1.2), cur = half1 > 0.5 ? step(p.y, size.y * 0.55) : max(step(p.x, cw), step(size.x - cw, p.x)); cur *= step(0.16, fract(seed * 7.1));
  vec3 cloth = (s3 < 0.25 ? vec3(0.62, 0.20, 0.16) : s3 < 0.5 ? vec3(0.72, 0.62, 0.42) : s3 < 0.75 ? vec3(0.20, 0.42, 0.40) : vec3(0.70, 0.68, 0.64)) * fold;
  float dust = 0.02 + 0.05 * smoothstep(0.25, 0.0, p.y); diffuseColor.rgb = mix(room * 0.09, cloth * 0.34, cur) + dust; bShine = 1.0;
  bGlow = mix(room, cloth * 0.75, cur) * warm * lampOn * 1.7;
#ifndef BUILDING_LITE
  if (s2 > 0.42 && s2 < 0.55) bGlow *= mix(vec3(1.0), vec3(0.45, 0.75, 1.5), 0.5 + 0.5 * sin(uTime * 7.0 + 3.0 * sin(uTime * 2.3))); // someone is watching television
#endif
} else if (lay > 0.5 && lay < 9.5 && lay != 8.0 && lay != 5.0) {
  float up = clamp(vBn.y, 0.0, 1.0), flat1 = step(0.75, up); vec2 bp = mix(vec2(vBw.x + vBw.z * 0.83, vBw.y), vBw.xz, flat1);
  vec3 k1 = texture2D(uNoise, bp * 0.13).rgb; vec3 B = diffuseColor.rgb;
#ifdef BUILDING_LITE
  vec3 k2 = k1.brg; float near = 0.0, run = k1.g * (1.0 - flat1);
#else
  vec3 k2 = texture2D(uNoise, bp * 0.71 + 0.3).rgb; float near = 1.0 / (1.0 + length(vViewPosition) * 0.03);
  float run = texture2D(uNoise, vec2(bp.x * 0.33, bp.y * 0.03)).g * (1.0 - flat1); // where rain runs down
#endif
  if (lay == 1.0) { // plaster: chalky, patched, flaking down to the older coat and the cement
    float age = texture2D(uNoise, floor(vBw.xz / 9.0) * 0.137).g; B *= mix(0.88, 1.08, k1.r); float flake = k1.b * 0.62 + k2.r * 0.42 - 0.10 + 0.13 * age + 0.06 * smoothstep(0.9, 0.1, bH), old = smoothstep(0.665, 0.685, flake), bare = smoothstep(0.715, 0.735, flake);
    B = mix(B, mix(B, vec3(0.62, 0.60, 0.52), 0.6), old); B = mix(B, vec3(0.30, 0.28, 0.25) * (0.7 + 0.6 * k2.g), bare); B *= 1.0 - 0.35 * near * smoothstep(0.648, 0.668, flake) * (1.0 - old); // the lifted edge
    B *= 1.0 - 0.26 * smoothstep(0.46, 0.80, run) * (0.4 + 0.9 * age);
  } else if (lay == 4.0) B = mix(B, vec3(0.045, 0.050, 0.040), 0.62 * smoothstep(0.44, 0.74, run * 0.75 + k1.g * 0.35)); // black algae on cement
  else if (lay == 3.0) { vec2 c = floor(vSuv.xy * 4.0); float id = fract(sin(dot(c, vec2(12.99, 78.23))) * 43758.5); B *= mix(1.0, mix(0.66, 1.22, id), 0.08 + 0.92 * near) * mix(0.78, 1.14, k1.r); // every tile fired a little differently, and a few replaced
    B = mix(B, B * vec3(1.35, 1.12, 0.95), step(0.95, id) * near); B = mix(B, vec3(0.060, 0.062, 0.030) * (0.7 + 0.8 * k2.g), 0.72 * smoothstep(0.58, 0.76, k1.g * 0.65 + k2.b * 0.4)); }
  else if (lay == 6.0) { B *= mix(0.80, 1.12, k1.r); B = mix(B, vec3(0.20, 0.075, 0.030) * (0.7 + 0.7 * k2.g), 0.7 * smoothstep(0.60, 0.74, k1.b * 0.6 + k2.r * 0.45)); }
  else B *= mix(0.80, 1.14, k1.r);
  if (lay != 3.0 && lay != 6.0) { // red mud thrown up by the rain, and moss where it stays damp
    float foot = bH + (k2.b - 0.5) * 0.5; B = mix(B, vec3(0.185, 0.082, 0.042) * (0.7 + 0.5 * k2.r), 0.55 * smoothstep(0.55, -0.05, foot) * (1.0 - 0.6 * flat1)); float m = smoothstep(0.50, 0.70, k1.g * 0.62 + k2.g * 0.32 + 0.16 * smoothstep(1.0, 0.0, bH)); B = mix(B, vec3(0.045, 0.066, 0.020) * (0.7 + 0.8 * k2.b), m * 0.72 * smoothstep(1.6, 0.2, bH)); }
  float wetness = bWet * (0.35 + 0.65 * up) * smoothstep(0.55, 1.0, bWet + 0.25 * k1.r); B *= 1.0 - 0.34 * wetness; bShine = wetness * 0.55 * step(0.2, up); diffuseColor.rgb = B;
}`;

export function buildingLook(m, tex, noise) {
  if (!noise) { noise = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1); noise.needsUpdate = true; } // no world loaded (dev pages)
  Object.assign(m.userData, { tex, noise });
  const before = m.onBeforeCompile, key = m.customProgramCacheKey?.bind(m);
  m.onBeforeCompile = (sh, r) => {
    before?.call(m, sh, r); Object.assign(sh.uniforms, { uPal: { value: palette }, uNoise: { value: noise }, uTime: uniforms.uTime, uNight: uniforms.uNight });
    sh.vertexShader = sh.vertexShader.replace('#include <uv_pars_vertex>', `#include <uv_pars_vertex>${VERT}`)
      .replace('#include <project_vertex>', `vB = aB / vec4(64.0, 256.0, 1.0, 1000.0); vBw = position; vBn = normal; { int k = int(vB.x + 0.01); if (k > 0 && k < ${SLOTS}) vColor.rgb *= uPal[k]; }\n#include <project_vertex>`);
    const time = /uniform\s+float\s+uTime\b/.test(sh.fragmentShader) ? '' : 'uniform float uTime;';
    sh.fragmentShader = sh.fragmentShader.replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>\nvarying vec4 vB; varying vec3 vBw, vBn; uniform sampler2D uNoise; ${time}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${COLOUR}`)
      .replace('#include <metalnessmap_fragment>', 'roughnessFactor = bPane > 0.5 ? 0.07 : mix(roughnessFactor, 0.22, bShine);\n#include <metalnessmap_fragment>')
      .replace('#include <lights_physical_fragment>', 'if (bPane > 0.5) totalEmissiveRadiance = bGlow; else totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.70, 0.38) * uNight * vB.w;\n#include <lights_physical_fragment>');
  };
  m.customProgramCacheKey = () => `${key?.() ?? ''}-building`; return m;
}
/** Low leaves out the rooms behind windows and the finest layer of wear */
export function setBuildingDetail(list, lite) { for (const m of list) if (!!m.defines?.BUILDING_LITE !== lite) { m.defines = { ...m.defines }; if (lite) m.defines.BUILDING_LITE = 1; else delete m.defines.BUILDING_LITE; m.needsUpdate = true; } }

/** Marks laid on walls, each a small see-through patch painted here: 1 rain marks under a sill, 2 cracks, 3 fallen plaster with laterite blocks showing, 4 shade under the eaves */
export function decalMaterial(tex, noise) {
  const m = new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, roughness: 0.95, metalness: 0, polygonOffset: true, polygonOffsetFactor: LIFT.groundMark, polygonOffsetUnits: LIFT.groundMark });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uTex: { value: tex }, uNoise: { value: noise } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aD; varying vec4 vD; varying vec2 vQ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvD = aD; vQ = uv;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <clipping_planes_pars_fragment>', '#include <clipping_planes_pars_fragment>\nvarying vec4 vD; varying vec2 vQ; uniform sampler2D uNoise; uniform highp sampler2DArray uTex;')
      .replace('#include <map_fragment>', `float k = vD.x, sd = vD.y; vec2 q = vQ, mtr = q * vD.zw; vec3 n = texture2D(uNoise, mtr * 0.23 + sd).rgb, f = texture2D(uNoise, mtr * 0.9 + sd * 3.0).rgb; vec3 C = vec3(0.05); float A = 0.0; float rim = smoothstep(0.0, 0.25, q.x) * smoothstep(1.0, 0.75, q.x);
      vec3 block = texture(uTex, vec3(mtr * 0.8 + sd, 2.0)).rgb;
      if (k < 1.5) { float run = texture2D(uNoise, vec2(mtr.x * 0.45 + sd, mtr.y * 0.03)).g; C = vec3(0.055, 0.052, 0.040); A = 0.5 * smoothstep(0.30, 0.72, run) * pow(q.y, 1.3) * rim; }
      else if (k < 2.5) { float x = (q.x - 0.5) * vD.z + (n.r - 0.5) * 0.5 + (f.g - 0.5) * 0.10, w = 0.006 + 0.010 * f.b, y = (q.x - 0.62) * vD.z - (q.y - 0.5) * 0.7 * vD.w + (n.b - 0.5) * 0.4; float px = fwidth(x) + 0.001; A = 0.8 * max(1.0 - smoothstep(w, w + px, abs(x)), (1.0 - smoothstep(w, w + px, abs(y))) * step(0.5, q.y)) * smoothstep(0.0, 0.15, q.y) * smoothstep(1.0, 0.8, q.y) * rim; C = vec3(0.045, 0.038, 0.030); }
      else if (k < 3.5) { float d = length((q - 0.5) * 2.0) + (n.r - 0.5) * 1.1 + (f.g - 0.5) * 0.35, e = smoothstep(0.66, 0.60, d); C = mix(vec3(0.36, 0.33, 0.28) * (0.7 + 0.6 * f.r), block * 0.85, smoothstep(0.52, 0.46, d)); C *= mix(0.55, 1.0, smoothstep(0.0, 0.10, abs(d - 0.49))); A = e; }
      else { C = vec3(0.020, 0.018, 0.016); A = 0.55 * q.y * q.y; }
      diffuseColor = vec4(C, A); if (A < 0.01) discard;`);
  };
  m.customProgramCacheKey = () => 'nature-decal'; return m;
}
