// The three materials of this folder. All are MeshStandardMaterial with small patches, so lights, shadows, fog and tone mapping keep working.
//   foliage   leaves, bark, rocks: one texture array, wind, distance cross-fade
//   surface   buildings, people, signs posts: tinted texture array with relief
//   impostor  far trees: a picture that turns towards the camera
import * as THREE from 'three';
import { FOLIAGE, SURFACE, SOLID, CELLS, BAKED, T } from './layers.js';
import { propArt, ART_SIZE } from '../props/art.js';

const A = (f) => new URL('../../assets/nature/' + f, import.meta.url).href;
/** Shared by every patched shader. `uEye` is the player's camera, also during the shadow pass. */
export const uniforms = { uTime: { value: 0 }, uEye: { value: new THREE.Vector3() }, uWind: { value: 1 }, uNight: { value: 0 } };

async function pixels(url) {
  const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status);
  const b = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none' }), c = new OffscreenCanvas(b.width, b.height), g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(b, 0, 0); b.close(); return g.getImageData(0, 0, c.width, c.height);
}

/** Cuts a grid picture (4 columns of 512 px) into layers; the grey picture becomes the fourth channel. */
async function textureArray(colour, fourth, count, aniso, extra = null) {
  const N = 512, [a, b] = await Promise.all([pixels(A(colour)), pixels(A(fourth))]), W = a.width;
  const src = new Uint32Array(a.data.buffer), alpha = b.data, out = new Uint32Array(N * N * (count + (extra?.length || 0)));
  for (let l = 0; l < count; l++) {
    const ox = (l % 4) * N, oy = (l >> 2) * N;
    for (let y = 0; y < N; y++) { let q = (oy + N - 1 - y) * W + ox, o = (l * N + y) * N; for (let x = 0; x < N; x++, q++, o++) out[o] = (src[q] & 0xffffff) | (alpha[q * 4] << 24); }
    if (l % 6 === 5) await new Promise((r) => setTimeout(r));
  }
  if (extra) extra.forEach((art, k) => { const l = k ? count + k - 1 : 0, s = new Uint32Array(art.buffer), M = ART_SIZE; for (let y = 0; y < N; y++) { const row = s.subarray((y % M) * M, (y % M) * M + M), o = (l * N + y) * N; for (let x = 0; x < N; x += M) out.set(row, o + x); } }); // the first one takes the place of 'plain'
  return finish(new THREE.DataArrayTexture(new Uint8Array(out.buffer), N, N, out.length / (N * N)), aniso);
}
function finish(t, aniso) {
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = aniso; t.needsUpdate = true; return t;
}
async function atlas(colour, alpha) {
  const [a, b] = await Promise.all([pixels(A(colour)), pixels(A(alpha))]), W = a.width, H = a.height, src = new Uint32Array(a.data.buffer), out = new Uint32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0, q = (H - 1 - y) * W, o = y * W; x < W; x++, q++, o++) out[o] = (src[q] & 0xffffff) | (b.data[q * 4] << 24);
  const t = finish(new THREE.DataTexture(new Uint8Array(out.buffer), W, H), 2); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
}
export async function loadTextures(aniso = 4, { far = true } = {}) {
  const [foliage, surface, impostors] = await Promise.all([textureArray('foliage.webp', 'foliage-alpha.webp', FOLIAGE.length, aniso), textureArray('surface.webp', 'surface-height.webp', BAKED, aniso, ['paint', ...SURFACE.slice(BAKED)].map((n) => propArt()[n])), far ? atlas('impostors.webp', 'impostors-alpha.webp') : null]);
  return { foliage, surface, impostors };
}

// ---------------------------------------------------------------- foliage
const VERT_DECL = /* glsl */`
attribute vec4 aFx;   // texture layer, ambient shade 0..1, how much it bends, 1 = leaf
attribute vec4 iFx;   // hue shift -1..1, brightness, wind phase, free
varying vec3 vFuv; varying vec4 vFt; varying vec2 vFade;
uniform float uTime, uWind; uniform vec3 uEye; uniform vec4 uRange;`;
// Wind: slow sway of the whole plant plus a quick flutter of the leaves. The world-space push is turned back into instance space.
const VERT_MOVE = /* glsl */`
vec3 wpos0 = instanceMatrix[3].xyz; float s2 = max(dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz), 1e-4);
float ph = iFx.z * 6.283 + wpos0.x * 0.045 + wpos0.z * 0.03, gust = 0.6 + 0.4 * sin(uTime * 0.31 + wpos0.x * 0.012);
float sway = aFx.z * uWind * gust;
vec3 push = vec3(sin(uTime * 0.9 + ph) + 0.35 * sin(uTime * 2.3 + ph * 1.7), 0.0, 0.6 * cos(uTime * 0.77 + ph * 1.3)) * sway * 0.22;
push += aFx.w * uWind * 0.035 * vec3(sin(uTime * 3.1 + position.x * 2.1 + ph), sin(uTime * 3.7 + position.z * 2.3 + ph), cos(uTime * 2.9 + position.y * 1.7));
transformed += (vec4(push, 0.0) * instanceMatrix).xyz / s2;
float eyeD = distance(wpos0, uEye);
vFade = vec2(smoothstep(uRange.x, uRange.y, eyeD), smoothstep(uRange.z, uRange.w, eyeD));
#ifdef SHRINK
transformed.y *= 1.0 - vFade.y; if (vFade.y > 0.98) transformed *= 0.0;
#endif
vFuv = vec3(uv, aFx.x); vFt = vec4(aFx.y, aFx.w, iFx.x, iFx.y);`;
// Trees in flower carry a hue of 2 (scarlet gulmohar), 3 (golden konna) or 4 (pink poomaruthu): most leaves turn to petals
const BLOOM = /* glsl */`vec3 bloom(vec3 leaf, float hue, vec2 p) {
  if (hue < 1.5) return leaf; float l = dot(leaf, vec3(0.3, 0.6, 0.1)), spot = 0.5 + 0.5 * sin(p.x * 23.0 + 2.0 * sin(p.y * 17.0)) * sin(p.y * 21.0);
  vec3 petal = hue < 2.5 ? vec3(3.4, 0.42, 0.14) : hue < 3.5 ? vec3(3.5, 2.3, 0.18) : vec3(2.8, 0.95, 1.9); return mix(leaf, petal * l, smoothstep(0.15, 0.45, spot) * 0.92);
}`;
const FRAG_DECL = /* glsl */`
${BLOOM}
uniform highp sampler2DArray uTex; varying vec3 vFuv; varying vec4 vFt; varying vec2 vFade;
float ditherF(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }`;
// Alpha is sharpened by mip level so far leaves neither vanish nor turn into solid cards. The two sides of a cross-fade use the same pattern.
const FRAG_SAMPLE = /* glsl */`
vec2 fdx = dFdx(vFuv.xy) * 512.0, fdy = dFdy(vFuv.xy) * 512.0; float flod = max(0.0, 0.5 * log2(max(dot(fdx, fdx), dot(fdy, fdy))));
vec4 ftx = texture(uTex, vec3(vFuv.xy, floor(vFuv.z + 0.5)));
float leafy = step(0.5, vFt.y), fd = ditherF(gl_FragCoord.xy);
#ifndef SHRINK
if (fd > vFade.x || fd < vFade.y) discard;
#endif
#ifdef SHRINK
float grow = 0.12; ftx.rgb *= 0.68; // grass: keep the gaps between blades, sit quietly on the ground colour
#else
float grow = 0.15;
#endif
diffuseColor.a = mix(1.0, ftx.a * (1.0 + flod * grow), step(0.25, vFt.y));`;
const FRAG_COLOUR = /* glsl */`
float hz = vFt.z > 1.5 ? 0.0 : vFt.z; vec3 leafCol = ftx.rgb * vec3(1.0 + hz * 0.34, 1.0 + hz * 0.07, 1.0 - hz * 0.22);
leafCol = mix(vec3(dot(leafCol, vec3(0.25, 0.62, 0.13))), leafCol, 0.86); leafCol = bloom(leafCol, vFt.z, vFuv.xy);
diffuseColor.rgb *= mix(ftx.rgb * mix(1.0, vFt.w, 0.5), leafCol * vFt.w, leafy);`;

function patchFoliage(m, tex, range, { depth = false, shrink = false } = {}) {
  if (shrink) m.defines = { ...m.defines, SHRINK: 1 };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms, { uTex: { value: tex }, uRange: { value: range } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + VERT_DECL).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VERT_MOVE);
    let f = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG_DECL).replace('#include <map_fragment>', FRAG_SAMPLE + (depth ? '' : FRAG_COLOUR));
    if (!depth) f = f
      // leaves keep their outward normal on both sides, and lean a little to the sun: soft, thin-looking foliage
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        if (leafy > 0.5) { normal *= faceDirection;
        #if NUM_DIR_LIGHTS > 0
          normal = normalize(normal + directionalLights[0].direction * 0.35);
        #endif
        }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.93, 0.62, leafy);')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
          float through = pow(saturate(0.5 - 0.5 * dot(geometryViewDir, directionalLights[0].direction)), 4.0) * leafy * vFt.x;
          #ifdef SHRINK
          through *= 0.25;
          #endif
          reflectedLight.directDiffuse += through * 0.19 * diffuseColor.rgb * directionalLights[0].color * vec3(1.15, 1.1, 0.45);
        #endif
        reflectedLight.directDiffuse *= mix(0.45, 1.0, vFt.x); reflectedLight.indirectDiffuse *= vFt.x; reflectedLight.directSpecular *= vFt.x * mix(1.0, 0.55, leafy);
        #ifdef SHRINK
        reflectedLight.directSpecular *= 0.15;
        #endif
        reflectedLight.indirectSpecular *= vFt.x * 0.6;`);
    sh.fragmentShader = f;
  };
  m.customProgramCacheKey = () => 'nature-foliage' + (depth ? 'D' : '') + (shrink ? 'S' : '');
  return m;
}
/** range = Vector4(fade-in start, fade-in end, fade-out start, fade-out end) in metres from the camera; change it live. */
export function foliageMaterial(tex, range, opt = {}) {
  const m = patchFoliage(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, alphaTest: 0.5, alphaToCoverage: true, roughness: 0.7, metalness: 0 }), tex, range, opt);
  m.shadowSide = THREE.DoubleSide; const depth = patchFoliage(new THREE.MeshDepthMaterial({ side: THREE.DoubleSide, alphaTest: 0.5, depthPacking: THREE.RGBADepthPacking }), tex, range, { ...opt, depth: true });
  return { material: m, depth };
}

// ---------------------------------------------------------------- far trees
export const GRID = [CELLS.length, 4]; // kinds x views
export function impostorMaterial(tex, range, sizes) {
  const m = new THREE.MeshStandardMaterial({ alphaTest: 0.5, alphaToCoverage: true, roughness: 0.95, metalness: 0, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms, { uTex: { value: tex }, uRange: { value: range }, uSize: { value: sizes } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 iFx; varying vec2 vIuv; varying vec3 vIt; varying vec2 vQ; uniform vec3 uEye; uniform vec4 uRange; uniform vec2 uSize[${CELLS.length}];`)
      .replace('#include <begin_vertex>', `
      vec3 o = instanceMatrix[3].xyz, toEye = uEye - o; float eyeD = length(toEye); vec2 f = normalize(toEye.xz + 1e-4);
      float cell = floor(iFx.w), view = floor(fract(iFx.w) * 4.0 + 0.01); vec2 size = uSize[int(cell)];
      vec3 side = vec3(f.y, 0.0, -f.x), front = vec3(f.x, 0.0, f.y);
      vec3 wo = side * position.x * size.x * length(instanceMatrix[0].xyz) + vec3(0.0, position.y * size.y * length(instanceMatrix[1].xyz), 0.0);
      vec3 transformed = inverse(mat3(instanceMatrix)) * wo;
      vIuv = vec2((cell + 0.5 + position.x * 0.985) / ${GRID[0]}.0, (view + 0.0075 + position.y * 0.985) / 4.0); vIt = vec3(iFx.x, iFx.y, smoothstep(uRange.x, uRange.y, eyeD)); vQ = vec2(position.x * 2.0, position.y);
      vec3 wn = normalize(side * position.x * 1.7 + vec3(0.0, position.y * 1.3 - 0.25, 0.0) + front * 0.65);`)
      .replace('#include <fog_vertex>', '#include <fog_vertex>\nvNormal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
${BLOOM}
      uniform sampler2D uTex; varying vec2 vIuv; varying vec3 vIt; varying vec2 vQ; float ditherF(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }`)
      .replace('#include <map_fragment>', `vec4 tx = texture2D(uTex, vIuv); vec2 q1 = dFdx(vIuv) * vec2(2048.0, 1024.0), q2 = dFdy(vIuv) * vec2(2048.0, 1024.0); float il = max(0.0, 0.5 * log2(max(dot(q1, q1), dot(q2, q2))));
      if (ditherF(gl_FragCoord.xy) > vIt.z) discard; diffuseColor.a = tx.a * (1.0 + il * 0.3);
      float hz = vIt.x > 1.5 ? 0.0 : vIt.x; vec3 lc = bloom(tx.rgb * vec3(1.0 + hz * 0.34, 1.0 + hz * 0.07, 1.0 - hz * 0.22), vQ.y > 0.3 ? vIt.x : 0.0, vQ * 1.5); diffuseColor.rgb *= lc * vIt.y;`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        normal *= faceDirection;
        #if NUM_DIR_LIGHTS > 0
          normal = normalize(normal + directionalLights[0].direction * 0.35);
        #endif`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectSpecular *= 0.4; reflectedLight.directSpecular *= 0.4;');
  };
  m.customProgramCacheKey = () => 'nature-impostor'; return m;
}

// ---------------------------------------------------------------- buildings, people, props
/** Vertex colour tints the picture. aFx = layer, roughness, sway, glow */
export function surfaceMaterial(tex) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms, { uTex: { value: tex } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aFx; varying vec3 vSuv; varying vec2 vSg; uniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        float ph = instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 1.3;
      #else
        float ph = floor(position.x * 0.1) * 0.7 + floor(position.z * 0.1);
      #endif
      transformed.x += aFx.z * (sin(uTime * 1.1 + ph) * 0.03 + sin(uTime * 0.43 + ph * 2.0) * 0.03); transformed.z += aFx.z * sin(uTime * 0.8 + ph * 1.7) * 0.04;
      vSuv = vec3(uv, aFx.x); vSg = vec2(aFx.y, aFx.w);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform highp sampler2DArray uTex; uniform float uNight; varying vec3 vSuv; varying vec2 vSg;')
      .replace('#include <map_fragment>', 'vec3 suv = vec3(vSuv.xy, floor(vSuv.z + 0.5)); vec4 stx = texture(uTex, suv); diffuseColor.rgb *= stx.rgb;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vSg.x;')
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = (step(abs(suv.z - ${T.brass}.), .5) * .85 + step(abs(suv.z - ${T.iron}.), .5) * .3) * smoothstep(.2, .5, dot(stx.rgb, vec3(.4)));`)
      .replace('#include <normal_fragment_maps>', `
        vec2 bx = dFdx(vSuv.xy), by = dFdy(vSuv.xy); float hx = texture(uTex, vec3(suv.xy + bx, suv.z)).a - stx.a, hy = texture(uTex, vec3(suv.xy + by, suv.z)).a - stx.a;
        vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1) * faceDirection;
        normal = normalize(abs(det) * normal - sign(det) * 0.022 * (hx * r1 + hy * r2));`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vSg.y < 0.0 ? vec3(1.0, 0.60, 0.24) * uNight * -vSg.y : diffuseColor.rgb * vSg.y;');
  };
  m.customProgramCacheKey = () => 'nature-surface'; return m;
}
export const isSolid = (name) => SOLID.has(name);
