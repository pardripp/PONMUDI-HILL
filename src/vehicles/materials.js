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
  coat: [1, 0.42, 0.45], flat: [0.35, 0.48, 0], // passing traffic: built in white, each vehicle brings its own colour
};
const NAMES = Object.keys(TABLE);
export const FINISH = Object.fromEntries(NAMES.map((n, k) => [n, k]));
export const FINISH_COUNT = 32;

function finishTexture() {
  const d = new Uint8Array(FINISH_COUNT * 4); NAMES.forEach((n, k) => { const f = TABLE[n]; d.set([f[0] * 255, f[1] * 255, f[2] * 255, 255], k * 4); });
  const t = new THREE.DataTexture(d, FINISH_COUNT, 1); t.needsUpdate = true; return t; // nearest filter, linear data
}

// ------------------------------------------------------------------ road life: shade in the corners, dust, scuffs and rain
/** Small tileable noise: r = blotches, g = fine grain, b = streaks that run downwards, a = fine scratches */
function grimeTexture() {
  const N = 128, d = new Uint8Array(N * N * 4), lat = (n, sy, seed) => { const a = new Float32Array(n * n * sy); for (let i = 0; i < a.length; i++) { const x = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453; a[i] = x - Math.floor(x); } return (u, v) => { const x = u * n, y = v * n * sy, i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, q = f * f * (3 - 2 * f), r = g * g * (3 - 2 * g), A = (a1, b1) => a[(b1 % (n * sy)) * n + a1 % n]; return (A(i, j) * (1 - q) + A(i + 1, j) * q) * (1 - r) + (A(i, j + 1) * (1 - q) + A(i + 1, j + 1) * q) * r; }; };
  const a = lat(6, 1, 1), b = lat(13, 1, 2), c = lat(31, 1, 3), e = lat(64, 1, 4), s1 = lat(40, 0.1, 5), s2 = lat(20, 0.2, 6);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / N, v = y / N, k = (y * N + x) * 4; d[k] = 255 * (a(u, v) * 0.45 + b(u, v) * 0.33 + c(u, v) * 0.22); d[k + 1] = 255 * (c(u, v) * 0.4 + e(u, v) * 0.6); d[k + 2] = 255 * (s1(u, v) * 0.6 + s2(u, v) * 0.4); d[k + 3] = 0; }
  for (let i = 0, q = 1; i < 46; i++) { const r = () => (q = (q * 16807) % 2147483647) / 2147483647, a = r() * 0.5 - 0.25 + (r() < 0.25 ? 1.3 : 0), L = 10 + 60 * r(), x = r() * N, y = r() * N, e = 90 + 165 * r(); for (let j = 0; j < L; j++) { const X = (Math.round(x + Math.cos(a) * j) + N * 2) % N, Y = (Math.round(y + Math.sin(a) * j) + N * 2) % N, k = (Y * N + X) * 4 + 3; d[k] = Math.max(d[k], e * Math.sin((j + 1) / (L + 1) * Math.PI)); } }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
/** uWet: how wet everything is, 0..1. Clothes and coats read it too. uLife: dust, mud, wet, washed by rain (dirt.js) */
export const ROAD = { uGrime: { value: null }, uWet: { value: 0 }, uLife: { value: new THREE.Vector4(0.5, 0, 0, 0) }, uLift: { value: 0 }, uCoat: { value: new THREE.Vector4(-1, 0, 0, 0) }, uEdge: { value: new THREE.Vector4(0, 0, 0, 0) }, uStripe: { value: new THREE.Vector4() }, uStripeC: { value: new THREE.Color() }, uShape: { value: 0 }, uRim: { value: new THREE.Vector4(0, 0, 0, 0) }, uRimM: { value: new THREE.Vector2() }, uGlow: { value: new THREE.Color(0) }, uTint: { value: new THREE.Color(1, 1, 1) }, uWheel: { value: 0 } };
const SET = Object.keys(ROAD).filter((k) => k !== 'uWet'), fresh = () => Object.fromEntries(SET.map((k) => [k, k === 'uGrime' ? ROAD[k] : { value: ROAD[k].value?.clone?.() ?? ROAD[k].value }]));
/** The same for the vehicle you drive, which gets dirty as it goes */
const MINE = fresh(); MINE.uLife.value.set(0.35, 0, 0, 0);
/** Adds the road life to a vehicle material. Object space, so the dirt stays where it is when the vehicle moves. */
export function weathered(m, road = ROAD) {
  ROAD.uGrime.value ||= grimeTexture(); m.defines = { ...m.defines, ROAD_LIFE: 1 };
  m.onBeforeCompile = (s) => {
    for (const k of SET) s.uniforms[k] = road[k];
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float shade; uniform float uLift; varying float vShade; varying vec3 vObj, vObjN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvShade = shade; vObj = position; vObj.y += uLift; vObjN = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D uGrime; uniform vec4 uLife; varying float vShade; varying vec3 vObj, vObjN; float gDust = 0., gMud = 0., gPaint = 0., gRim = 0., gScratch = 0., gFlake = 0.; vec3 gBead = vec3(0.);
uniform vec4 uCoat, uEdge, uStripe, uRim; uniform vec3 uStripeC, uGlow, uTint; uniform vec2 uRimM; uniform float uShape, uWheel;
float band(float d, float w) { float e = fwidth(d); return 1. - smoothstep(w - e, w + e, abs(d)); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
#ifdef USE_ROUGHNESSMAP
{ // what was fitted in the garage: the finish number in the uv tells paint from rubber
  float fin = floor(vRoughnessMapUv.x * ${FINISH_COUNT}.);
  gPaint = (1. - uWheel) * (fin == ${FINISH.paint}. || fin == ${FINISH.metallic}. || fin == ${FINISH.enamel}. || fin == ${FINISH.coat}. || fin == ${FINISH.flat}. ? 1. : 0.);
  gFlake = gPaint * max(fin == ${FINISH.metallic}. ? .55 : fin == ${FINISH.coat}. ? .3 : 0., uCoat.w);
  if (uCoat.x >= 0.) gFlake = gPaint * uCoat.w; gRim = uWheel * uRim.w * (fin == ${FINISH.alloy}. || fin == ${FINISH.steel}. || fin == ${FINISH.chrome}. || fin == ${FINISH.enamel}. || fin == ${FINISH.paint}. || fin == ${FINISH.cast}. ? 1. : 0.);
  if (fin >= ${FINISH.coat}.) diffuseColor.rgb *= uTint;
  diffuseColor.rgb = mix(diffuseColor.rgb, uRim.rgb, gRim);
  if (uShape > .5 && gPaint > .5) { // uStripe: twin offset, line half width, height of the side line, its half height
    vec3 sn = normalize(vObjN); float top = 1. - smoothstep(.6, .8, abs(sn.x)), flank = smoothstep(.45, .6, abs(sn.x)), y = vObj.y - uStripe.z, w = uStripe.y, q = uStripe.w, on = 0.;
    if (uShape < 1.5) on = top * band(abs(vObj.x) - uStripe.x, w); else if (uShape < 2.5) on = top * max(band(vObj.x, w * 1.3), band(abs(vObj.x) - w * 2., w * .18));
    else if (uShape < 3.5) on = flank * band(y, q); else if (uShape < 4.5) on = flank * max(band(y, q), max(band(y + q * 1.9, q * .32), band(y - q * 1.9, q * .32)));
    else if (uShape < 5.5) on = flank * max(band(y + q * .5, q * 1.1), band(y - q * 1.25, q * .22)); else if (uShape > 6.5) { float c = q * .9; on = flank * band(y, c * 2.) * step(.25, fract((floor(vObj.z / c) + floor(y / c)) * .5)); } else { float u = vObj.z + y * .8; on = flank * max(band(u, q * 2.2), max(band(u + q * 4., q * .9), band(u + q * 6., q * .4))); }
    diffuseColor.rgb = mix(diffuseColor.rgb, uStripeC, on * .96);
  }
}
#endif
#ifdef ROAD_LIFE
{
  vec3 on = normalize(vObjN); vec2 gp = abs(on.y) > .7 ? vObj.xz : vec2(vObj.z + vObj.x * .8, vObj.y + vObj.x * .17);
  vec3 g1 = texture2D(uGrime, gp * .55).rgb, g2 = texture2D(uGrime, gp * 2.7).rgb; gScratch = texture2D(uGrime, gp * 1.9 + .13).a * gPaint * smoothstep(.25, .6, g1.g) * (1. - smoothstep(6., 14., length(vViewPosition)));
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * .8 + .07, gScratch * .5);
  float uWet = uLife.z, d = uLife.x * 2., more = max(uLife.x - .5, 0.), up = smoothstep(.55, 1., on.y), low = smoothstep(.95 + more * 1.1, .05, vObj.y), open = smoothstep(.43, .34, vShade);
  float back = smoothstep(.5, .9, -on.z) * smoothstep(-.5, -1., vObj.z) * smoothstep(2.6, .6, vObj.y) * open;                   // the dust cloud behind settles on the tail
  gDust = low * smoothstep(.34 - more * .5, .8 - more * .4, g1.r + low * .22) * (.35 + .65 * g2.g) * (.42 * d + more * .5); // thrown up by the wheels
  gDust += back * (.3 + .7 * g1.r) * more * 1.1 + (up * (.16 + more * .3) * g2.r + vShade * .26 * g1.r) * min(d, 1.3); // settled on the tail, on top and in the corners
  gDust += smoothstep(.62, .9, g1.b) * (1. - up) * .13 * step(.2, vObj.y);                                            // old rain marks
  gDust *= 1. - .75 * uLife.w * smoothstep(.35, .6, g1.b) * (1. - up) * open;                                         // rain runs down in streaks and takes the dust along
  gDust = clamp(gDust, 0., .86) * (1. - .45 * uWet);
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.20, .125, .078), vec3(.25, .122, .060), min(1., more * 2.)) * (.75 + .5 * g2.g), gDust) * (1. - .30 * uWet * gDust);
  if (uLife.y > .01) { // mud: thick near the wheels, flying drops higher up, darker while wet
    vec3 g3 = texture2D(uGrime, gp * 6.1 + .37).rgb; float h = smoothstep(1.3, .05, vObj.y + (g1.r - .5) * 1.1) + back * .3, drops = g2.r * .34 + g3.r * .4 + g3.g * .26;
    drops = mix(drops, drops * .5 + g1.b * .5, uLife.w * .7); float cut = .8 - pow(uLife.y, .6) * (.05 + .5 * h);
    gMud = smoothstep(cut, cut + .12, drops) * open * step(.02, h) * (.72 + .28 * smoothstep(cut + .05, cut + .3, drops)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.135, .070, .037) * (.5 + .9 * g3.r) * (1. - .42 * uWet), gMud);
  }
  diffuseColor.rgb *= 1. - .42 * vShade;
  if (uWet > .15) { // beads of rain on paint and seats
    vec2 bp = gp * 46., bc = floor(bp), bf = fract(bp) - .5; vec2 h = fract(sin(vec2(dot(bc, vec2(12.99, 78.23)), dot(bc, vec2(39.35, 11.13)))) * 43758.5); bf -= (h - .5) * .5; float br = .1 + .26 * h.x * h.y, bd = length(bf);
    float near = 1. - smoothstep(4., 9., length(vViewPosition)); if (bd < br && h.x > .3) gBead = vec3(bf / br, 1.) * near * uWet * smoothstep(.27, .2, vShade);
  }
}
#endif`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
if (uCoat.x >= 0.) roughnessFactor = mix(roughnessFactor, uCoat.x, gPaint); roughnessFactor = mix(roughnessFactor, uRimM.x, gRim);
#ifdef ROAD_LIFE
roughnessFactor = mix(roughnessFactor * (.82 + .36 * texture2D(uGrime, vec2(vObj.z + vObj.x, vObj.y) * 1.3).r), .95, gDust * (1. - .6 * uLife.z)); roughnessFactor = mix(roughnessFactor, .9 - .5 * uLife.z, gMud); roughnessFactor = mix(roughnessFactor, .08, gBead.z * .8); roughnessFactor = mix(roughnessFactor, .8, gScratch * .5);
#endif`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
if (uCoat.x >= 0.) metalnessFactor = mix(metalnessFactor, uCoat.y, gPaint); metalnessFactor = mix(metalnessFactor, uRimM.y, gRim);
#ifdef ROAD_LIFE
metalnessFactor *= 1. - gMud;
#endif`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
#ifdef ROAD_LIFE
if (gBead.z > 0.) normal = normalize(normal + (normalize(dFdx(vViewPosition)) * gBead.x - normalize(dFdy(vViewPosition)) * gBead.y) * .55 * gBead.z);
if (gFlake > .01) { // metal flakes under the clear coat: every speck faces its own way and catches the light alone
  vec3 fw = fwidth(vObj); float fn = gFlake * (1. - smoothstep(.45, 1.3, max(fw.x, max(fw.y, fw.z)) * 640.)) * (1. - gDust) * (1. - gMud); if (fn > .01) { vec3 fc = floor(vObj * 640.); vec3 fh = fract(sin(vec3(dot(fc, vec3(12.99, 78.23, 37.72)), dot(fc, vec3(39.35, 11.13, 83.15)), dot(fc, vec3(73.16, 52.24, 9.15)))) * 43758.5); normal = normalize(normal + (fh - .5) * .2 * fn); }
}
#endif
if (uEdge.w > 0. && gPaint > .5) { float q = 1. - abs(dot(normal, normalize(vViewPosition))); diffuseColor.rgb = mix(diffuseColor.rgb, uEdge.rgb, uEdge.w * q * q * (1. - gDust) * (1. - gMud)); }
totalEmissiveRadiance += uGlow * diffuseColor.rgb * smoothstep(.75, .05, vObj.y) * (1. - uWheel);`)
      .replace('#include <clearcoat_normal_fragment_maps>', `#include <clearcoat_normal_fragment_maps>
#if defined(ROAD_LIFE) && defined(USE_CLEARCOAT)
clearcoatNormal = gBead.z > 0. ? normal : clearcoatNormal;
#endif`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
#ifdef USE_CLEARCOAT
if (uCoat.x >= 0.) material.clearcoat = mix(material.clearcoat, uCoat.z, gPaint);
#endif
#if defined(ROAD_LIFE) && defined(USE_CLEARCOAT)
material.clearcoat *= 1. - min(1., gDust * 1.5 + gMud + gScratch * .7); material.clearcoatRoughness += gDust * .3;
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

/**
 * The player's own copy of a shared vehicle material, painted with the player's dirt. Glass, lamps, people and woven cloth stay shared.
 * lift = how high the part's own zero sits above the ground, so a handlebar is not taken for a bumper.
 */
export function mine(m, lift = 0, wheel = 0) {
  const lib = materials(), paint = m === lib.uber || m === lib.uberTwo; if (!paint && (!lib.extra.includes(m) || m.bumpMap)) return m;
  lift = lift < 0.45 ? 0 : Math.round(lift * 5) / 5; if (!lib.mine.has(m)) lib.mine.set(m, new Map()); const at = lib.mine.get(m), key = lift + wheel * 100; let c = at.get(key);
  if (!c) { c = weathered(m.clone(), { ...MINE, uLift: { value: lift }, uWheel: { value: wheel } }); if (!lib.uber.defines.ROAD_LIFE) delete c.defines.ROAD_LIFE; at.set(key, c); lib.owned.push(c); } return c;
}
/** How dirty the player's vehicle is now: a dirt.js state */
export function showDirt(d) { MINE.uLife.value.set(d.dust, d.mud, d.wet, d.wash); for (const c of materials().owned) if (c.name.startsWith('veh-uber')) c.roughness = 1 - 0.3 * d.wet; }

const rgb = (c) => new THREE.Color(c);
/** What was fitted on the player's vehicle: a lookOf() from look.js. line = [twin offset, half width, side height, half height] in metres. night 0..1 brings the underglow up */
export function showLook(L, line, night = 0) {
  const c = L.finish.coat, e = L.finish.edge, q = L.rims; MINE.uCoat.value.set(...(c || [-1, 0, 0, 0])); if (e) { const k = rgb(e); MINE.uEdge.value.set(k.r, k.g, k.b, 0.75); } else MINE.uEdge.value.w = 0;
  MINE.uShape.value = L.stripes; MINE.uStripe.value.set(...line); MINE.uStripeC.value.set(L.stripeColour); if (q.c) { const k = rgb(q.c); MINE.uRim.value.set(k.r, k.g, k.b, 1); MINE.uRimM.value.set(...q.metal); } else MINE.uRim.value.w = 0;
  glowBy(L, night);
}
export const glowBy = (L, night) => { if (L.glow) MINE.uGlow.value.set(L.glow).multiplyScalar(0.12 + 1.73 * night); else MINE.uGlow.value.setRGB(0, 0, 0); };
/** Headlamps in another colour: the same brightness steps as materials().lamp.head and glow.head */
const dyed = new Map();
export function headlamps(c) {
  const lib = materials(); if (!c) return { lamp: lib.lamp.head, glow: lib.glow.head }; if (dyed.has(c)) return dyed.get(c);
  const k = { lamp: lib.lamp.head.map((m) => { const q = lampGlass(m.clone(), true); q.emissive.set(c); return q; }), glow: lib.glow.head.map((m) => { const q = m.clone(); q.color.set(c); return q; }) }; dyed.set(c, k); return k;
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
  M = { uber, uberTwo, glass, clear, tint, lamp, glow, orm, LEVELS, extra: [], mine: new Map(), owned: [], coats: [] };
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
export function setMaterialQuality(q) {
  const m = materials(), on = q?.name !== 'low';
  for (const u of [m.uber, m.uberTwo, ...m.owned, ...m.coats.map((c) => c.material)]) {
    if (!!u.defines.ROAD_LIFE !== on) { if (on) u.defines.ROAD_LIFE = 1; else delete u.defines.ROAD_LIFE; u.needsUpdate = true; }
    if (u.name.startsWith('veh-uber') && (u.clearcoat > 0) !== on) { u.clearcoat = on ? 1 : 0; u.clearcoatMap = on ? m.orm : null; u.needsUpdate = true; }
  }
}
/** Rain makes paint and rubber a little shinier. */
export function setWetness(w) { const m = materials(), r = 1 - 0.3 * w; ROAD.uWet.value = ROAD.uLife.value.z = w; m.uber.roughness = m.uberTwo.roughness = r; for (const c of m.coats) { c.material.roughness = r; c.life.z = w; } }
/** A passing vehicle's own copy of the main material: its paint colour (on parts built with 'tint') and its dirt can change with every trip */
export function ownCoat() {
  const m = materials(), u = fresh(), material = weathered(m.uber.clone(), u), life = u.uLife.value, me = { material, life, paint(c) { u.uTint.value.set(c); }, dirt(dust, mud) { life.x = dust; life.y = mud; }, drop() { m.coats.splice(m.coats.indexOf(me), 1); material.dispose(); } };
  material.name = 'veh-uber-coat'; if (!m.uber.defines.ROAD_LIFE) delete material.defines.ROAD_LIFE; life.z = ROAD.uWet.value; m.coats.push(me); return me;
}
