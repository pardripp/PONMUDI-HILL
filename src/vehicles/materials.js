// Shared materials. One "uber" material paints almost everything on a vehicle in a single draw call:
// colour comes from vertex colours, and clearcoat / roughness / metalness from a tiny lookup texture
// (one texel per finish) addressed by the uv. Only stock three.js materials are used, so fog, shadows,
// environment light and any shader-chunk changes made by the world keep working.
import * as THREE from 'three';

// finish name -> [clearcoat, roughness, metalness]
const TABLE = {
  plastic: [0, 0.62, 0], paint: [1, 0.5, 0.05], metallic: [1, 0.42, 0.45], enamel: [0.35, 0.48, 0], // enamel = brush/roller painted bus and lorry panels
  matt: [0, 0.88, 0], chrome: [0, 0.13, 1], steel: [0, 0.34, 0.95], alloy: [0, 0.46, 0.85], cast: [0, 0.62, 0.6], blackgloss: [0.8, 0.4, 0.1],
  rubber: [0, 0.9, 0], tread: [0, 0.97, 0], leather: [0.12, 0.52, 0], cloth: [0, 0.96, 0], skin: [0, 0.6, 0], wood: [0, 0.82, 0], darkglass: [1, 0.12, 0.1], lens: [1, 0.2, 0],
};
const NAMES = Object.keys(TABLE);
export const FINISH = Object.fromEntries(NAMES.map((n, k) => [n, k]));
export const FINISH_COUNT = 32;

function finishTexture() {
  const d = new Uint8Array(FINISH_COUNT * 4); NAMES.forEach((n, k) => { const f = TABLE[n]; d.set([f[0] * 255, f[1] * 255, f[2] * 255, 255], k * 4); });
  const t = new THREE.DataTexture(d, FINISH_COUNT, 1); t.needsUpdate = true; return t; // nearest filter, linear data
}

// ------------------------------------------------------------------ road life: shade in the corners, dust, scuffs and rain
/** Small tileable noise: r = blotches, g = fine grain, b = streaks that run downwards */
function grimeTexture() {
  const N = 128, d = new Uint8Array(N * N * 4), lat = (n, sy, seed) => { const a = new Float32Array(n * n * sy); for (let i = 0; i < a.length; i++) { const x = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453; a[i] = x - Math.floor(x); } return (u, v) => { const x = u * n, y = v * n * sy, i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, q = f * f * (3 - 2 * f), r = g * g * (3 - 2 * g), A = (a1, b1) => a[(b1 % (n * sy)) * n + a1 % n]; return (A(i, j) * (1 - q) + A(i + 1, j) * q) * (1 - r) + (A(i, j + 1) * (1 - q) + A(i + 1, j + 1) * q) * r; }; };
  const a = lat(6, 1, 1), b = lat(13, 1, 2), c = lat(31, 1, 3), e = lat(64, 1, 4), s1 = lat(40, 0.1, 5), s2 = lat(20, 0.2, 6);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / N, v = y / N, k = (y * N + x) * 4; d[k] = 255 * (a(u, v) * 0.45 + b(u, v) * 0.33 + c(u, v) * 0.22); d[k + 1] = 255 * (c(u, v) * 0.4 + e(u, v) * 0.6); d[k + 2] = 255 * (s1(u, v) * 0.6 + s2(u, v) * 0.4); d[k + 3] = 255; }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
/** uWet: how wet everything is, 0..1. Clothes and coats read it too */
export const ROAD = { uGrime: { value: null }, uWet: { value: 0 } };
/** Adds the road life to a vehicle material. Object space, so the dirt stays where it is when the vehicle moves. */
export function weathered(m, { paint = true } = {}) {
  ROAD.uGrime.value ||= grimeTexture(); m.defines = { ...m.defines, ROAD_LIFE: 1 };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, ROAD);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float shade; varying float vShade; varying vec3 vObj, vObjN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvShade = shade; vObj = position; vObjN = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D uGrime; uniform float uWet; varying float vShade; varying vec3 vObj, vObjN; float gDust = 0.; vec3 gBead = vec3(0.);`)
      .replace('#include <color_fragment>', `#include <color_fragment>
#ifdef ROAD_LIFE
{
  vec3 on = normalize(vObjN); vec2 gp = abs(on.y) > .7 ? vObj.xz : vec2(vObj.z + vObj.x * .8, vObj.y + vObj.x * .17);
  vec3 g1 = texture2D(uGrime, gp * .55).rgb, g2 = texture2D(uGrime, gp * 2.7).rgb;
  float low = smoothstep(.95, .05, vObj.y), up = smoothstep(.55, 1., on.y);
  gDust = low * smoothstep(.34, .8, g1.r + low * .22) * (.35 + .65 * g2.g) * .42;             // thrown up by the wheels
  gDust += up * .16 * g2.r + vShade * .26 * g1.r;                                              // settled on top and in the corners
  gDust += smoothstep(.62, .9, g1.b) * (1. - up) * .13 * step(.2, vObj.y);                     // old rain marks
  gDust = clamp(gDust, 0., .8) * (1. - .45 * uWet);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.20, .125, .078) * (.75 + .5 * g2.g), gDust) * (1. - .30 * uWet * gDust);
  diffuseColor.rgb *= 1. - .42 * vShade;
  if (uWet > .15) { // beads of rain on paint and seats
    vec2 bp = gp * 46., bc = floor(bp), bf = fract(bp) - .5; vec2 h = fract(sin(vec2(dot(bc, vec2(12.99, 78.23)), dot(bc, vec2(39.35, 11.13)))) * 43758.5); bf -= (h - .5) * .5; float br = .1 + .26 * h.x * h.y, bd = length(bf);
    float near = 1. - smoothstep(4., 9., length(vViewPosition)); if (bd < br && h.x > .3) gBead = vec3(bf / br, 1.) * near * uWet * smoothstep(.27, .2, vShade);
  }
}
#endif`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
#ifdef ROAD_LIFE
roughnessFactor = mix(roughnessFactor * (.82 + .36 * texture2D(uGrime, vec2(vObj.z + vObj.x, vObj.y) * 1.3).r), .95, gDust * (1. - .6 * uWet)); roughnessFactor = mix(roughnessFactor, .08, gBead.z * .8);
#endif`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
#ifdef ROAD_LIFE
if (gBead.z > 0.) normal = normalize(normal + (normalize(dFdx(vViewPosition)) * gBead.x - normalize(dFdy(vViewPosition)) * gBead.y) * .55 * gBead.z);
#endif`)
      .replace('#include <clearcoat_normal_fragment_maps>', `#include <clearcoat_normal_fragment_maps>
#if defined(ROAD_LIFE) && defined(USE_CLEARCOAT)
clearcoatNormal = gBead.z > 0. ? normal : clearcoatNormal;
#endif`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
#if defined(ROAD_LIFE) && defined(USE_CLEARCOAT)
material.clearcoat *= 1. - min(1., gDust * 1.5); material.clearcoatRoughness += gDust * .3;
#endif`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
{ float ao = 1. - .78 * vShade; reflectedLight.indirectDiffuse *= ao; reflectedLight.indirectSpecular *= ao * ao;
#ifdef USE_CLEARCOAT
clearcoatSpecularIndirect *= ao * ao;
#endif
}`);
  };
  m.customProgramCacheKey = () => 'road-life'; return m;
}
/** Lamp glass: a silvered bowl behind fluted glass for the headlamps, ribbed plastic for the rest */
function lampGlass(m, head) {
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj;').replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ vec3 rx = normalize(dFdx(vObj) + 1e-6), sideways = normalize(dFdx(vViewPosition) * rx.x + dFdy(vViewPosition) * normalize(dFdy(vObj) + 1e-6).x + 1e-6); float near = 1. - smoothstep(5., 14., length(vViewPosition));
  ${head ? 'normal = normalize(normal + sideways * (.55 * sin(vObj.x * 420.)) * near);' : 'vec2 rb = sin(vObj.xy * 520.); diffuseColor.rgb *= 1. - .28 * near * (rb.x * rb.y); normal = normalize(normal + sideways * .3 * rb.x * near);'} }`);
  };
  m.customProgramCacheKey = () => (head ? 'lamp-head' : 'lamp-rib'); return m;
}

const LEVELS = 10; // lamps fade through this many shared brightness steps
let M = null;
/** The shared material library (built once, lives as long as the page). */
export function materials() {
  if (M) return M;
  const orm = finishTexture();
  const uber = new THREE.MeshPhysicalMaterial({ name: 'veh-uber', vertexColors: true, roughness: 1, metalness: 1, roughnessMap: orm, metalnessMap: orm, clearcoat: 1, clearcoatMap: orm, clearcoatRoughness: 0.07 }); weathered(uber);
  const uberTwo = weathered(uber.clone()); uberTwo.name = 'veh-uber-two-sided'; uberTwo.side = THREE.DoubleSide;
  const glass = new THREE.MeshStandardMaterial({ name: 'veh-glass', color: '#5f7672', roughness: 0.06, metalness: 0.0, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide });
  const tint = glass.clone(); tint.name = 'veh-glass-tinted'; tint.color.set('#18211f'); tint.opacity = 0.66;
  const clear = glass.clone(); clear.name = 'veh-glass-clear'; clear.color.set('#8fa39e'); clear.opacity = 0.13;
  const lampDefs = { head: ['#aeb5b8', '#fff1d2', 5], tail: ['#8e1410', '#ff0a04', 1.25], amber: ['#b4600f', '#ff8a12', 5], rev: ['#d9dcd8', '#f4f6ff', 4] }, lamp = {};
  for (const k in lampDefs) { const [c, e, p] = lampDefs[k]; lamp[k] = Array.from({ length: LEVELS }, (_, n) => lampGlass(new THREE.MeshStandardMaterial({ name: `veh-lamp-${k}-${n}`, color: c, emissive: e, emissiveIntensity: p * (n / (LEVELS - 1)) ** 1.6, roughness: k === 'head' ? 0.12 : 0.2, metalness: k === 'head' ? 0.82 : 0 }), k === 'head')); }
  const dot = glowTexture(), glow = {};
  for (const [k, c] of [['head', '#ffe9c4'], ['tail', '#ff2a14'], ['amber', '#ff8a1a'], ['rev', '#eef2ff']]) glow[k] = Array.from({ length: LEVELS }, (_, n) => new THREE.MeshBasicMaterial({ name: `veh-glow-${k}-${n}`, map: dot, color: c, transparent: true, opacity: 0.75 * (n / (LEVELS - 1)), blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: true, side: THREE.DoubleSide }));
  M = { uber, uberTwo, glass, clear, tint, lamp, glow, orm, LEVELS, extra: [] };
  return M;
}
function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.18, 'rgba(255,255,255,.55)'); r.addColorStop(0.45, 'rgba(255,255,255,.14)'); r.addColorStop(0.9, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** Canvas -> colour texture with mipmaps. */
export function canvasTexture(canvas, { srgb = true, aniso = 8 } = {}) { const t = new THREE.CanvasTexture(canvas); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t; }
/** Opaque painted surface with its own artwork (bus sides, tailboards, clothes). */
export function artMaterial({ map, bump = null, bumpScale = 1, rough = null, roughness = 0.55, clearcoat = 0, side = THREE.FrontSide }) {
  const K = clearcoat ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial, m = new K({ map, bumpMap: bump, bumpScale, roughnessMap: rough, roughness: rough ? 1 : roughness, vertexColors: true, side }); if (clearcoat) { m.clearcoat = clearcoat; m.clearcoatRoughness = 0.15; } materials().extra.push(m); return m;
}
/** Transparent sticker sheet: letters, stripes, plates laid just above the paint. */
export function decalMaterial(map, roughness = 0.5) { const m = new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, roughness }); materials().extra.push(m); return m; }

/** Low quality drops the clearcoat layer (a second specular lobe per pixel). */
export function setMaterialQuality(q) { const m = materials(), on = q?.name !== 'low'; for (const u of [m.uber, m.uberTwo]) { if (!!u.defines.ROAD_LIFE !== on) { if (on) u.defines.ROAD_LIFE = 1; else delete u.defines.ROAD_LIFE; u.needsUpdate = true; } if ((u.clearcoat > 0) !== on) { u.clearcoat = on ? 1 : 0; u.clearcoatMap = on ? m.orm : null; u.needsUpdate = true; } } }
/** Rain makes paint and rubber a little shinier. */
export function setWetness(w) { const m = materials(), r = 1 - 0.3 * w; ROAD.uWet.value = w; m.uber.roughness = m.uberTwo.roughness = r; }
