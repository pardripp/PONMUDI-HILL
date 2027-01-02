// The cast: fourteen realistic people (bodies and skins from MakeHuman's CC0 data, clothes draped in Blender; see
// assets/people). Every figure in the game is one of them: riders, drivers, passengers and everybody beside the road.
import * as THREE from 'three';
import { PHONE, RICH, smallBitmap } from '../core/device.js';
import { Rider, BONE } from './rider.js';
import { ROAD } from './materials.js';

const DIR = new URL('../../assets/people/', import.meta.url), GRIP = new Set(['rider1', 'rider2', 'driver', 'kaadan']);
export const PEOPLE = { ready: false }; let loading = null;
export const MEN = ['sir', 'student', 'chettan', 'ammavan', 'chaya'], WOMEN = ['amma', 'chechi', 'kutty', 'ammumma', 'picker'];

export function loadPeople() {
  const T = new THREE.TextureLoader(), tex = (f, srgb) => (PHONE ? smallBitmap(new URL(f, DIR).href, f === 'crowd.webp' || RICH.hd ? 1024 : 512).then((b) => { const t = new THREE.Texture(b); t.needsUpdate = true; return t; }) : T.loadAsync(new URL(f, DIR).href)).then((t) => { t.flipY = false; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 6; return t; });
  return loading ||= (async () => {
    const index = await (await fetch(new URL('index.json', DIR))).json(), crowd = await tex('crowd.webp', true); PEOPLE.crowd = new THREE.MeshStandardMaterial({ name: 'crowd', map: crowd, roughness: 0.78, alphaTest: 0.4, side: THREE.DoubleSide });
    await Promise.all(Object.keys(index).map(async (n) => {
      const [bin, map, nrm] = await Promise.all([fetch(new URL(`${n}.bin`, DIR)).then((r) => r.arrayBuffer()), tex(`${n}.webp`, true), tex(`${n}_n.webp`)]);
      const mat = new THREE.MeshStandardMaterial({ name: 'person-' + n, map, normalMap: nrm, normalScale: new THREE.Vector2(0.8, 0.8), roughness: 0.7, alphaTest: 0.42, side: THREE.DoubleSide }); skinGlow(mat, n);
      if (LITE) mat.defines.LITE = 1; PEOPLE[n] = { name: n, mat, tile: index[n].tile, lods: index[n].lod.map((m) => geometry(bin, m)) }; if (LOCKS.has(n)) PEOPLE[n].loose = withHair(PEOPLE[n].lods[1], PEOPLE[n].lods[0]);
    })); PEOPLE.ready = true;
  })().catch((e) => console.error('[people] could not load, using simple figures', e));
}
/** How each one is dressed, so the finish can follow the cut. Heights in metres on the standing body.
 *  cut: [end of the sleeve, lowest hem, where the top ends, 1 = buttons down the front]; knit: [silk 0..1, denim or twill, shoes] */
const DRESS = {
  amma: { cut: [1.2, 0.03, 1.02, 0], knit: [0.9, 0, 0], saree: true }, ammumma: { cut: [1.2, 0.03, 1.02, 0], knit: [0.35, 0, 0] }, chechi: { cut: [1.19, 0.12, 0.47, 0], knit: [0.25, 0, 0] }, kutty: { cut: [1.19, 0.07, 0.945, 0], knit: [0, 1, 1] }, picker: { cut: [1.18, 0.13, 1.0, 0], knit: [0, 0, 0] },
  sir: { cut: [0.86, 0.07, 0.9, 1], knit: [0, 0.6, 1] }, student: { cut: [1.25, 0.07, 0.915, 0], knit: [0, 1, 1] }, chettan: { cut: [0.86, 0.43, 1.0, 1], knit: [0, 0, 0] }, ammavan: { cut: [0.86, 0.05, 1.0, 1], knit: [0.2, 0, 0] }, chaya: { cut: [1.25, 0.43, 1.0, 0], knit: [0, 0, 0] },
};
/** Colours that suit each of them, [top, below the waist]; null keeps the cloth as it was woven. The first is the original.
 *  Another list can be given to setWardrobe(), for example from the settings. */
export const WARDROBE = {
  amma: [[null, null], ['#1f5f5a', '#1f5f5a'], ['#6a2a6e', '#6a2a6e'], ['#b5651d', '#b5651d']], chechi: [[null, null], ['#8a2f4f', null], ['#3b5f9a', null], ['#5f7a2c', null]], kutty: [[null, null], ['#e9e4d4', null], ['#5aa0a8', null], ['#8f6ab0', '#3a3f4a']],
  ammumma: [[null, null], ['#efe2c6', '#efe2c6'], ['#dfe3da', '#dfe3da']], picker: [[null, null], ['#b0503a', '#2c4f7c'], ['#6f9a8a', '#7a2c3a'], ['#d8cbb0', '#5a3f78']],
  sir: [[null, null], ['#cfe0c8', '#4a4438'], ['#f0d9c0', '#2c3444'], ['#b9a7c8', null]], student: [[null, null], ['#2f5f8a', null], ['#c9c5ba', '#2f3138'], ['#8c2f2a', null], ['#3f6a48', '#5a4f40']], chettan: [[null, null], ['#c07a52', '#2c5a48'], ['#a8ac70', '#5a2c34'], ['#b9b2a6', null]],
  ammavan: [[null, null], ['#e6d8b8', null], ['#c9d6dc', null]], chaya: [[null, null], [null, '#2c4a6c'], [null, '#2f5a3c']],
};
const HAIR = { ammumma: '#c9c6bf', ammavan: '#c9c6bf', chaya: '#55524e' }; // the scalp under it, seen where the simpler bodies have fewer locks
let wardrobe = WARDROBE, LITE = false;
/** list = { name: [[top, below], ...] }; people who are not in it keep the usual ones. Nothing = the usual ones for all */
export function setWardrobe(list) { wardrobe = { ...WARDROBE, ...list }; PEOPLE.wardrobe = (PEOPLE.wardrobe || 0) + 1; }
export const clothesOf = (name, n = 0) => { const w = wardrobe[name]; return w?.length ? w[n % w.length] : [null, null]; };
/** What the cloth looks like most of the time above and below the waist: the colour a dye takes the place of */
function wovenOf(q) {
  if (q.woven) return q.woven; const i = q.mat.map.image, N = 256, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(i, 0, 0, N, N); const d = g.getImageData(0, 0, N, N).data, a = q.lods.at(-1).attributes, cut = DRESS[q.name]?.cut || [0, 0, 0.95], out = [[], []], k = new THREE.Color();
  for (let v = 0; v < a.position.count; v++) { const y = a.position.getY(v), low = y < cut[2] - 0.03, x = a.part.getX(v); if (x > 0.5 || a.part.getY(v) > 0.3 || (x < 0.2 && (y < Math.max(0.5, cut[1]) || y > 1.1))) continue; const o = (Math.min(N - 1, a.uv.getY(v) * N | 0) * N + Math.min(N - 1, a.uv.getX(v) * N | 0)) * 4; if (d[o + 3] > 128) out[+low].push([d[o], d[o + 1], d[o + 2]]); }
  if (DRESS[q.name]?.saree) out[0] = out[1]; return q.woven = out.map((l) => { l.sort((p, r) => p[0] + p[1] + p[2] - r[0] - r[1] - r[2]); const m = l[l.length >> 1] || [200, 200, 200], near = l.filter((p) => Math.abs(p[0] - m[0]) + Math.abs(p[1] - m[1]) + Math.abs(p[2] - m[2]) < 70); const s = near.reduce((t, p) => t.map((x, j) => x + p[j]), [0, 0, 0]).map((x) => x / near.length / 255); return k.setRGB(...s, THREE.SRGBColorSpace).toArray(); });
}
/** A body's own copy of the material, sharing its pictures, whose clothes can be dyed: dye(top, below), each a colour or null */
export function dyeable(name) {
  const q = PEOPLE[name], u = { uTop: { value: new THREE.Vector4(0, 0, 0, 0) }, uLow: { value: new THREE.Vector4(0, 0, 0, 0) }, uTopB: { value: new THREE.Vector3() }, uLowB: { value: new THREE.Vector3() } }, m = q.mat.clone(), base = q.mat.onBeforeCompile, c = new THREE.Color(); m.defines = { ...q.mat.defines }; fine.add(m); m.onBeforeCompile = (s, r) => { base(s, r); Object.assign(s.uniforms, u); }; m.customProgramCacheKey = q.mat.customProgramCacheKey;
  const set = (t, hex) => { if (hex) { c.set(hex); t.value.set(c.r, c.g, c.b, 1); } else t.value.w = 0; }; return [m, (top, low) => { if (top || low) { const [a, b] = wovenOf(q); u.uTopB.value.fromArray(a); u.uLowB.value.fromArray(b); } set(u.uTop, top); set(u.uLow, low); }];
}
const fine = new Set();
/** Low draws clothes, hair and shoes without the close-up finish */
export function setPeopleQuality(q) { const lite = q?.name === 'low' || q?.detail === 'light'; if (lite === LITE) return; LITE = lite; for (const m of [...Object.values(PEOPLE).map((x) => x?.mat), ...fine]) if (m) { if (lite) m.defines.LITE = 1; else delete m.defines.LITE; m.needsUpdate = true; } }

/** Skin lets a little red light through where it turns away from the sun. Warm tones only, so cloth stays cloth. */
function skinGlow(m, name) {
  const D = DRESS[name] || { cut: [9, 9, 0.95, 0], knit: [0, 0, 0] }, own = { uCut: { value: new THREE.Vector4(...D.cut) }, uKnit: { value: new THREE.Vector3(...D.knit) }, uScalp: { value: new THREE.Color(HAIR[name] || '#15100d') }, uTop: { value: new THREE.Vector4(0, 0, 0, 0) }, uLow: { value: new THREE.Vector4(0, 0, 0, 0) }, uTopB: { value: new THREE.Vector3(1, 1, 1) }, uLowB: { value: new THREE.Vector3(1, 1, 1) } };
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, own); living(s); s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n{ float warm = smoothstep(.06, .22, diffuseColor.r - diffuseColor.b) * smoothstep(.9, .5, diffuseColor.r); float rim = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 2.5);\n#ifdef USE_FOG\n warm *= 1.0 - 0.96 * uAtm[7].x; // blood under the skin needs daylight\n#endif\n reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(.20, .06, .035) * warm * (.25 + .7 * rim) * (1. - gCloth);\n' + SHINE); }; m.customProgramCacheKey = () => 'person';
}
// light on cloth and hair: the soft bloom of cotton at a glancing angle, the glow along the threads of silk, the bright band across combed hair
const SHINE = /* glsl */`#ifndef LITE
 reflectedLight.indirectDiffuse += diffuseColor.rgb * gCloth * (.10 + .30 * uKnit.x) * pow(1. - saturate(dot(normal, normalize(vViewPosition))), 2.);
 #if NUM_DIR_LIGHTS > 0
 { vec3 T = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz + .18 * normal), H = normalize(normalize(vViewPosition) + directionalLights[0].direction); float th = dot(T, H), band = sqrt(max(0., 1. - th * th)), lit = saturate(dot(normal, directionalLights[0].direction) + .25);
   reflectedLight.directSpecular += directionalLights[0].color * lit * (gHair * (.016 + .05 * diffuseColor.r) * pow(band, 70.) * (.6 + .4 * sin(vRest.x * 700. + 5. * sin(vRest.y * 40.))) + gCloth * uKnit.x * .05 * diffuseColor.rgb * pow(band, 14.)); }
 #endif
#endif
}`;
/** What is skin, cloth, hair and eye comes with the model (attribute `part`), so each can answer the light in its own way:
 *  wrinkled cloth, skin with a little oil, strands in the hair, wet eyes, rubber slippers on bare feet. */
function living(s) {
  s.uniforms.uWet = ROAD.uWet; s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute vec2 part; varying vec2 vPart; varying vec3 vRest;
#ifdef WIND
uniform vec2 uWind;
#endif`).replace('#include <begin_vertex>', `#include <begin_vertex>
vPart = part; vRest = position;
#ifdef WIND
if (part.x > .2 && part.x < .5) { // the shirt fills with air behind the rider and its hem flaps
  float back = smoothstep(.03, -.08, position.z), hem = smoothstep(1.36, .95, position.y);
  transformed.z -= uWind.x * back * (.028 * sin(hem * 3.1) + .016 * hem * (1. + sin(position.y * 24. + uWind.y + position.x * 11.)));
  transformed.x += uWind.x * .006 * hem * sin(position.y * 31. + uWind.y * 1.3 + position.z * 20.);
}
#endif`);
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform float uWet; uniform vec4 uCut, uTop, uLow; uniform vec3 uScalp, uKnit, uTopB, uLowB; varying vec2 vPart; varying vec3 vRest; float gCloth = 0., gHair = 0., gEye = 0., gShoe = 0., gSeam = 0.;
// a dye keeps the light and dark of the weave, and leaves borders and prints of another hue alone
float hued(vec3 c, vec3 b) { return length(c / (c.r + c.g + c.b + .02) - b / (b.r + b.g + b.b + .02)) + .1 * abs(dot(c - b, vec3(.33))); }
vec3 dyed(vec3 c, vec4 d, vec3 b) { vec3 p = c / (c.r + c.g + c.b + .02), q = b / (b.r + b.g + b.b + .02); float l = dot(c, vec3(.3, .59, .11)) / max(.02, dot(b, vec3(.3, .59, .11))); return mix(c, d.rgb * pow(clamp(l, .1, 2.6), .8), d.a * (1. - smoothstep(.13, .24, length(p - q)))); }
float fold(vec3 p) { // narrow creases that run down from the shoulders and gather at the waist, not an even ripple
  float a = pow(.5 + .5 * sin(p.y * 21. + p.x * 9. * sign(p.x) + 2.2 * sin(p.x * 8. + p.z * 6.) + 1.3 * sin(p.y * 7.)), 3.) * smoothstep(.25, .9, .5 + .5 * sin(p.x * 8.3 + p.y * 9.1 + p.z * 5.));
  return .8 * a + .45 * pow(.5 + .5 * sin(p.x * 34. + p.z * 26. + 3. * sin(p.y * 5.)), 4.) * smoothstep(1.25, .9, p.y); }`)
    .replace('#include <alphatest_fragment>', `if (vPart.x > .9) { vec2 q = vMapUv * vec2(textureSize(map, 0)), qx = dFdx(q), qy = dFdy(q); diffuseColor.a *= 1. + .4 * clamp(.5 * log2(max(dot(qx, qx), dot(qy, qy))), 0., 5.); } // hair keeps its thickness when the picture shrinks with distance
#include <alphatest_fragment>
{ float warmth = smoothstep(.05, .16, diffuseColor.r - diffuseColor.b) * step(diffuseColor.b, diffuseColor.g + .03); bool limb = vPart.x < .2, arm = limb && vPart.y > .25;
  gCloth = limb ? max(1. - warmth, step(diffuseColor.g, .17 * (diffuseColor.r + diffuseColor.g + diffuseColor.b))) : (vPart.x < .5 ? 1. : 0.); gHair = step(.9, vPart.x); gEye = (vPart.x > .5 ? vPart.y : 0.) * (1. - warmth) * (1. - gHair);
  if (vPart.x > .5 && gHair < .5) diffuseColor.rgb = mix(diffuseColor.rgb, uScalp, smoothstep(-.012, .012, vRest.y - 1.615 - .75 * vRest.z));
  if (limb) { gShoe = arm ? 0. : uKnit.z * step(vRest.y, uCut.y + .015); gCloth = max(gCloth, arm ? step(uCut.x, vRest.y) : step(uCut.y, vRest.y)); gCloth *= 1. - gShoe; }
  if (arm && uTop.a > .5 && abs(vRest.y - uCut.x) < .07 && hued(diffuseColor.rgb, uTopB) < .07) gCloth = 1.;
  if (gCloth > .5) { bool up = arm || vRest.y > uCut.z; if (!arm && abs(vRest.y - uCut.z) < .045 && uTop.a + uLow.a > .5) up = hued(diffuseColor.rgb, uTopB) < hued(diffuseColor.rgb, uLowB); /* the hem is not quite level */ diffuseColor.rgb = dyed(diffuseColor.rgb, up ? uTop : uLow, up ? uTopB : uLowB); }
#ifndef LITE
  { float d = length(vViewPosition), near = 1. - smoothstep(5., 11., d); if (near > 0. && gCloth > .5) { // side seams, hems and the button strip, each with its row of stitches
    float side = (1. - smoothstep(.0012, .003, abs(vRest.z + .004))) * step(.085, abs(vRest.x)) * (arm ? 0. : 1.), hemAt = arm ? uCut.x : vRest.y < .7 ? uCut.y : uCut.z, hem = 1. - smoothstep(.0008, .0022, abs(vRest.y - hemAt - .019)), st = mix(step(.45, fract((side > hem ? vRest.y : vRest.x + vRest.z) * 170.)), .55, smoothstep(.002, .005, fwidth(vRest.x + vRest.z)));
    gSeam = max(side * .8 * st, hem * .45); if (uCut.w > .5 && !arm && vRest.z > .03 && vRest.y > uCut.z && vRest.y < 1.37) { gSeam = max(gSeam, (1. - smoothstep(.0008, .002, abs(abs(vRest.x) - .014))) * .6); vec2 b = vec2(vRest.x, mod(vRest.y - 1.02, .085) - .042); float r = length(b); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .58, .5) * (r < .002 ? .25 : 1.), near * (1. - smoothstep(.0048, .0058, r))); }
    gSeam *= near; diffuseColor.rgb *= 1. - .34 * gSeam;
    vec2 yarn = uKnit.y > .5 && !arm && vRest.y < uCut.z ? vec2((vRest.x + vRest.z) * 1500. + vRest.y * 1900., vRest.y * 500.) : vec2((vRest.x + vRest.z) * 2100., vRest.y * 2100.); float seen = 1. - smoothstep(.7, 2., max(fwidth(yarn.x), fwidth(yarn.y))); diffuseColor.rgb *= 1. + .11 * seen * sin(yarn.x) * (uKnit.y > .5 && !arm && vRest.y < uCut.z ? 1. : sin(yarn.y)); }
    if (gShoe > .5) { float sole = 1. - smoothstep(.016, .02, vRest.y); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.5, .47, .41), sole * .75) * (1. - .5 * (1. - smoothstep(.001, .003, abs(vRest.y - .021)))) * (1. - .22 * sole * step(.5, fract((vRest.x + vRest.z) * 90.))); } }
#endif
  if (limb && warmth > .5 && diffuseColor.g < .46 * diffuseColor.r && vRest.y < .11) { vec2 f = vec2(abs(vRest.x) - .1, vRest.z); float strap = step(.02, f.y) * step(f.y, .135) * step(.028, vRest.y) * (1. - smoothstep(.009, .013, abs(abs(f.x) - (.135 - f.y) * .42)));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.018, .04, .1), max(strap, 1. - smoothstep(.013, .018, vRest.y))); gCloth = max(gCloth, strap * .3); }
  float hs = sin(vRest.x * 900. + 9. * sin(vRest.y * 60.)) * sin(vRest.z * 700. + vRest.y * 90.); diffuseColor.rgb *= 1. + gHair * .28 * hs;
  diffuseColor.rgb *= 1. - .34 * uWet * max(gCloth, gHair * .6); diffuseColor.rgb *= 1. - .38 * smoothstep(1.5, 1.43, vRest.y) * smoothstep(1.36, 1.43, vRest.y) * step(.5, vPart.x); }`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = mix(mix(.6 + .07 * sin(vRest.x * 260.) * sin(vRest.y * 240.), .88, gCloth), .6 + .12 * sin(vRest.x * 500. + 9. * sin(vRest.y * 60.)), gHair); roughnessFactor = mix(roughnessFactor - .3 * uKnit.x * gCloth, .42, gShoe); roughnessFactor = mix(roughnessFactor, .07, gEye); roughnessFactor *= 1. - .4 * uWet * (1. - gCloth * .5);`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
#ifndef LITE
{ float d = length(vViewPosition), k = gCloth * (1. - smoothstep(6., 16., d)); if (k > .01) {
  float h = fold(vRest) * .013 - gSeam * .0012;
  vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1) * faceDirection;
  normal = normalize(abs(det) * normal - k * sign(det) * (clamp(dFdx(h), -.03, .03) * r1 + clamp(dFdy(h), -.03, .03) * r2)); } }
#endif`);
}
/** A rider's own copy of the material whose clothes move in the wind. wind.value = [strength 0..1, phase] */
export function windy(mat) { const u = { value: new THREE.Vector2() }, m = mat.clone(), base = mat.onBeforeCompile; m.defines = { ...mat.defines, WIND: 1 }; fine.add(m); m.onBeforeCompile = (s, r) => { base(s, r); s.uniforms.uWind = u; }; m.customProgramCacheKey = () => 'person-wind'; return [m, u.value]; }
function geometry(buf, [off, n, a, b, c, d, nm]) {
  let p = off; const take = (C, k) => { const x = new C(buf, p, n * k); p += x.byteLength; return x; }, g = new THREE.BufferGeometry(), P = take(Int16Array, 4), f = new Float32Array(n * 3), N = take(Int8Array, 4), nn = new Float32Array(n * 3); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { f[i * 3 + k] = P[i * 4 + k] / 10000; nn[i * 3 + k] = N[i * 4 + k] / 127; }
  g.setAttribute('position', new THREE.BufferAttribute(f, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nn, 3)); g.setAttribute('uv', new THREE.BufferAttribute(take(Uint16Array, 2), 2, true)); g.setAttribute('skinIndex', new THREE.BufferAttribute(take(Uint8Array, 4), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(take(Uint8Array, 4), 4, true));
  const ni = a + b + c + d; g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, p, ni), 1)); p += (ni + (ni % 2)) * 2;
  if (nm) { const ix = new Uint32Array(buf, p, nm); p += nm * 4; const M = new Int16Array(buf, p, nm * 6), blink = new Float32Array(n * 3), talk = new Float32Array(n * 3); for (let i = 0; i < nm; i++) for (let k = 0; k < 3; k++) { blink[ix[i] * 3 + k] = M[i * 6 + k] / 10000; talk[ix[i] * 3 + k] = M[i * 6 + 3 + k] / 10000; } g.morphAttributes.position = [new THREE.BufferAttribute(blink, 3), new THREE.BufferAttribute(talk, 3)]; g.morphTargetsRelative = true; }
  const part = new Uint8Array(n * 2), ix = g.index.array, eye = new THREE.Box3(), e = new THREE.Vector3(); [0, 85, 170, 255].reduce((from, v, q) => { const to = from + [a, b, c, d][q]; for (let k = from; k < to; k++) part[ix[k] * 2] = v; return to; }, 0);
  if (nm) { const bl = g.morphAttributes.position[0].array; for (let i = 0; i < n; i++) if (f[i * 3] > 0 && Math.abs(bl[i * 3 + 1]) > 0.002) eye.expandByPoint(e.fromArray(f, i * 3)); if (!eye.isEmpty()) for (let i = 0; i < n; i++) { e.fromArray(f, i * 3); e.x = Math.abs(e.x); if (part[i * 2] === 170 && eye.containsPoint(e)) part[i * 2 + 1] = 255; } }
  const si = g.attributes.skinIndex.array, sw = g.attributes.skinWeight.array; for (let i = 0; i < n; i++) if (!part[i * 2]) { let arm = 0, all = 0; for (let j = 0; j < 4; j++) { const w = sw[i * 4 + j], b = si[i * 4 + j]; all += w; if (b >= 3 && b <= 8) arm += w; } if (arm * 2 > all) part[i * 2 + 1] = 128; } // an arm, so a sleeve is never taken for a skirt
  g.setAttribute('part', new THREE.BufferAttribute(part, 2, true)); g.userData = { limbs: a, torso: b, head: c, hair: d }; return g;
}
/** Same vertices, own draw range: lets one figure hide its head without touching the others */
/** Loose hair made of separate locks falls apart in the simpler body, so these three keep the full hair when the crowd stands close (2,000 triangles more) */
const LOCKS = new Set(['amma', 'chechi', 'student']);
function withHair(body, full) {
  const u = body.userData, w = full.userData, keep = u.limbs + u.torso + u.head, from = w.limbs + w.torso + w.head, src = full.index.array.subarray(from, from + w.hair), ids = [...new Set(src)], n = body.attributes.position.count, to = new Map(ids.map((v, i) => [v, n + i])), g = new THREE.BufferGeometry();
  for (const k in body.attributes) { const a = body.attributes[k], b = full.attributes[k], z = a.itemSize, out = new a.array.constructor((n + ids.length) * z); out.set(a.array); ids.forEach((v, i) => { for (let q = 0; q < z; q++) out[(n + i) * z + q] = b.array[v * z + q]; }); g.setAttribute(k, new THREE.BufferAttribute(out, z, a.normalized)); }
  const ix = new Uint16Array(keep + src.length); ix.set(body.index.array.subarray(0, keep)); src.forEach((v, i) => { ix[keep + i] = to.get(v); }); g.setIndex(new THREE.BufferAttribute(ix, 1)); g.userData = { ...u, hair: src.length }; return g;
}
function view(g) { const v = new THREE.BufferGeometry(); for (const k in g.attributes) v.setAttribute(k, g.attributes[k]); v.setIndex(g.index); v.morphAttributes = g.morphAttributes; v.morphTargetsRelative = g.morphTargetsRelative; v.userData = g.userData; return v; }
/** Mesh parts for Rider: [{ geo, mat, name }] */
/** The simpler body with and without the full hair; null for those whose hair holds together anyway */
export const hairOf = (name) => (PEOPLE[name].loose ? { full: view(PEOPLE[name].loose), plain: view(PEOPLE[name].lods[1]) } : null);
export function personParts(look, hi) { const q = PEOPLE[look.person], g = view(q.lods[look.lod ?? (hi ? 0 : 1)]), u = g.userData; if (look.helmet) g.setDrawRange(0, u.limbs + u.torso + u.head); return [{ geo: g, mat: q.mat, name: 'person' }]; }
export const openHands = (name) => !GRIP.has(name);

// ------------------------------------------------------------------ poses, written into a Rider's targets
const V = THREE.Vector3, AX = new V(0.24, 0, -0.97), AXR = new V(0.24, 0, 0.97);
/** hand direction for the solver-less helpers: palm down on the lap */
const palmDown = (t, sg) => { const f = sg > 0 ? t.fingersL : t.fingersR, a = sg > 0 ? t.axisL : t.axisR; f.set(-sg * 0.35, -0.22, 0.9).normalize(); a.crossVectors(new V(sg * 0.15, 1, 0.2), f).normalize(); };
export const POSE = {
  /** seated at a wheel: hands at height wy, reach metres in front of the hips */
  drive(t, x, y, z, wy, reach = 0.42) { t.hip.set(x, y, z); t.pelvisPitch = -0.15; t.pitch = 0.05; t.headPitch = 0.03; for (const s of [1, -1]) { const q = s > 0 ? 'L' : 'R'; t['grip' + q].set(x + s * 0.17, wy, z + reach); t['axis' + q].set(1, 0, 0); t['ankle' + q].set(x + s * 0.12, y - 0.36, z + 0.50); t['knee' + q].set(s * 0.25, 0.9, 0.5); t['elbow' + q].set(s * 0.5, -0.8, -0.3); } t.handTilt = 0.15; },
  /** seated passenger, hands on the lap. r = 0..1 picks a manner */
  ride(t, x, y, z, r = 0) { t.hip.set(x, y, z); t.pelvisPitch = -0.12; t.pitch = 0.02 + 0.08 * ((r * 7) % 1); t.headYaw = (r - 0.5) * 1.5; t.headPitch = 0.12 * ((r * 13) % 1) - 0.02; t.headRoll = ((r * 5) % 1 - 0.5) * 0.16; for (const s of [1, -1]) { const q = s > 0 ? 'L' : 'R'; t['grip' + q].set(x + s * (0.05 + 0.08 * ((r * 11) % 1)), y + 0.13, z + 0.30); palmDown(t, s); t['ankle' + q].set(x + s * 0.11, y - 0.40, z + 0.42); t['knee' + q].set(s * 0.2, 0.9, 0.5); t['elbow' + q].set(s * 0.7, -0.6, -0.3); } t.handTilt = 0; },
};

/** Freeze a group of people into one textured mesh. list: [{ person, lod, pose(t), helmet }] */
export function bakePeople(list) {
  const P = [], N = [], U = [], I = [], solver = { free: null, grip: null }, v = new V(), n = new V(), tp = new V(), tn = new V();
  for (const q of list) {
    const H = PEOPLE[q.person]; if (!H) continue; const open = openHands(q.person), R = solver[open ? 'free' : 'grip'] ||= new Rider({ poseOnly: true, open }, false), g = H.lods[q.lod ?? 2], a = g.attributes, base = P.length / 3; R.reset(); q.pose(R.t); R.solve(); const M = R.bones.map((b, i) => new THREE.Matrix4().multiplyMatrices(b.matrix, R.skeleton.boneInverses[i])), tx = (H.tile % 4) / 4, ty = (H.tile >> 2) / 4;
    for (let k = 0; k < a.position.count; k++) { tp.set(0, 0, 0); tn.set(0, 0, 0); for (let j = 0; j < 4; j++) { const w = a.skinWeight.array[k * 4 + j] / 255; if (!w) continue; const m = M[a.skinIndex.array[k * 4 + j]]; tp.addScaledVector(v.fromBufferAttribute(a.position, k).applyMatrix4(m), w); tn.addScaledVector(n.fromBufferAttribute(a.normal, k).transformDirection(m), w); } tn.normalize(); P.push(tp.x, tp.y, tp.z); N.push(tn.x, tn.y, tn.z); U.push(tx + a.uv.array[k * 2] / 65535 / 4, ty + a.uv.array[k * 2 + 1] / 65535 / 4); }
    for (const i of g.index.array) I.push(i + base);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return g;
}
