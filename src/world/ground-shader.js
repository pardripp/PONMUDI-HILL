// GLSL shared by the terrain and the road shoulder: both must paint gravel, grass and mud identically where they meet.
import * as THREE from 'three';

export const GROUND_GLSL = /* glsl */`
uniform mediump sampler2DArray gCol, gNrm; uniform sampler2D gNoise;
varying vec3 gP;
//                              grass shola litter soil gravel moss laterite rock
const float gScale[8] = float[8](0.40, 0.30, 0.42, 0.40, 0.50, 0.40, 0.26, 0.17);
const vec3 gTint[8] = vec3[8](vec3(0.86, 0.99, 0.72), vec3(1.10, 1.04, 0.80), vec3(0.60, 0.66, 0.54), vec3(0.62, 0.58, 0.56), vec3(0.80, 0.76, 0.72), vec3(0.84, 0.95, 0.74), vec3(0.62, 0.72, 0.82), vec3(0.58, 0.60, 0.58));
const float gRough[8] = float[8](0.86, 0.88, 0.84, 0.90, 0.86, 0.88, 0.92, 0.72);
struct Ground { vec3 c, n; float r, w; };
float gFar, gCalm; vec2 gWarp;
void gStart(float dist) { gFar = smoothstep(12.0, 70.0, dist); gCalm = mix(0.55, 0.97, smoothstep(35.0, 120.0, dist)); gWarp = (textureLod(gNoise, gP.xz * 0.0031, 4.0).rg - 0.5) * 0.7; }
// One projected sample; far away a larger, rotated, calmer copy takes over so the tiling can never be seen. Plain texture()
// keeps anisotropic filtering; the branches around it only ever switch where a layer's weight is practically zero.
void gTap(int i, vec2 uv, out vec3 c, out vec3 n) {
  float l = float(i); c = vec3(0.0); n = vec3(0.0); const mat2 R = mat2(0.8, 0.6, -0.6, 0.8);
  if (gFar < 0.99) { c = texture(gCol, vec3(uv, l)).rgb * (1.0 - gFar); n = texture(gNrm, vec3(uv, l)).rgb * (1.0 - gFar); }
  if (gFar > 0.01) { vec2 u2 = R * uv * 0.41 + gWarp; c += mix(texture(gCol, vec3(u2, l)).rgb, textureLod(gCol, vec3(u2, l), 7.0).rgb, gCalm) * gFar;
#ifdef GROUND_LITE
    n += vec3(0.5) * gFar;
#else
    n += mix(vec3(0.5), texture(gNrm, vec3(u2, l)).rgb, vec3(vec2(1.0 - gCalm) * 1.3, 1.0 - gCalm)) * gFar;
#endif
  }
}
void gMix(inout Ground g, int i, float w, vec3 c, vec3 dn, float h) { float k = w * (0.18 + h * 1.4); k = k * k * k; g.c += c * gTint[i] * k; g.n += dn * k; g.r += gRough[i] * k; g.w += k; }
void gFlat(inout Ground g, int i, float w) {
  if (w < 0.012) return; float s = gScale[i]; vec3 c, n; gTap(i, gP.xz * s + float(i) * 0.37, c, n);
  gMix(g, i, w, c, vec3(n.x * 2.0 - 1.0, 0.0, 1.0 - n.y * 2.0), n.z);
}
// laterite and rock also project from the side, so cuttings do not smear
void gSteep(inout Ground g, int i, float w, vec3 N) {
  if (w < 0.012) return; float s = gScale[i]; vec3 a = abs(N); a = max(a - vec3(0.25, 0.45, 0.25), 0.0); a = a * a; a /= a.x + a.y + a.z + 0.0001; vec3 C = vec3(0.0), D = vec3(0.0), c, n; float h = 0.0;
  if (a.y > 0.02) { gTap(i, gP.xz * s, c, n); C += c * a.y; h += n.z * a.y; D += vec3(n.x * 2.0 - 1.0, 0.0, 1.0 - n.y * 2.0) * a.y; }
  if (a.x > 0.02) { gTap(i, vec2(gP.z, -gP.y) * s, c, n); C += c * a.x; h += n.z * a.x; D += vec3(0.0, n.y * 2.0 - 1.0, n.x * 2.0 - 1.0) * a.x; }
  if (a.z > 0.02) { gTap(i, vec2(gP.x, -gP.y) * s, c, n); C += c * a.z; h += n.z * a.z; D += vec3(n.x * 2.0 - 1.0, n.y * 2.0 - 1.0, 0.0) * a.z; }
  gMix(g, i, w, C, D, h);
}
// patchiness a few metres wide; it repeats every 37 m, so it bows out before that could show as a pattern
vec3 gPatch(float dist) { return mix(texture(gNoise, gP.zx * 0.027 + 0.3).rgb, texture(gNoise, vec2(gP.x * 0.6 + gP.z * 0.8, gP.z * 0.6 - gP.x * 0.8) * 0.0061).rgb, smoothstep(35.0, 120.0, dist)); }
// broad drifts of tone and hue, metres to hundreds of metres wide
vec3 gMacro(vec3 c, vec3 n1, vec3 n2) { return c * mix(0.74, 1.26, n1.r) * mix(0.84, 1.16, n2.g) * mix(vec3(1.08, 1.02, 0.80), vec3(0.88, 1.02, 0.94), clamp(n2.r * 0.7 + n1.g * 0.6 - 0.15, 0.0, 1.0)); }
`;

/** A MeshStandardMaterial whose colour, normal, roughness and occlusion come from `surface` (GLSL that fills C, Nw, R, AO and SP, the strength of its shine) */
export function surfaceMaterial({ uniforms, vertexPars = '', vertexMain = '', pars = '', surface, params = {}, key }) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, ...params }); m.userData.uniforms = uniforms;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${vertexPars}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${vertexMain}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>\n${pars}`)
      .replace('#include <map_fragment>', `vec3 C = diffuseColor.rgb, Nw = vec3(0.0, 1.0, 0.0); float R = roughness, AO = 1.0, SP = 1.0;\n${surface}\ndiffuseColor.rgb = C;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = R;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(Nw, 0.0)).xyz);')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= AO; reflectedLight.indirectSpecular *= AO * AO * SP; reflectedLight.directSpecular *= SP; reflectedLight.directDiffuse *= mix(1.0, AO, 0.35);');
  };
  m.customProgramCacheKey = () => key; return m;
}
