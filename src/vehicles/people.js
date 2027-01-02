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
      const mat = new THREE.MeshStandardMaterial({ name: 'person-' + n, map, normalMap: nrm, normalScale: new THREE.Vector2(0.8, 0.8), roughness: 0.7, alphaTest: 0.42, side: THREE.DoubleSide }); skinGlow(mat);
      PEOPLE[n] = { mat, tile: index[n].tile, lods: index[n].lod.map((m) => geometry(bin, m)) };
    })); PEOPLE.ready = true;
  })().catch((e) => console.error('[people] could not load, using simple figures', e));
}
/** Skin lets a little red light through where it turns away from the sun. Warm tones only, so cloth stays cloth. */
function skinGlow(m) {
  m.onBeforeCompile = (s) => { living(s); s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n{ float warm = smoothstep(.06, .22, diffuseColor.r - diffuseColor.b) * smoothstep(.9, .5, diffuseColor.r); float rim = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 2.5);\n#ifdef USE_FOG\n warm *= 1.0 - 0.96 * uAtm[7].x; // blood under the skin needs daylight\n#endif\n reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(.20, .06, .035) * warm * (.25 + .7 * rim); }'); }; m.customProgramCacheKey = () => 'person';
}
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
uniform float uWet; varying vec2 vPart; varying vec3 vRest; float gCloth = 0., gHair = 0., gEye = 0.;
float fold(vec3 p) { return .55 * sin(p.y * 34. + 2.6 * sin(p.x * 13. + p.z * 9.) + 1.7 * sin(p.y * 7.)) + .3 * sin(p.y * 61. - p.x * 27. + 2. * sin(p.z * 21.)) + .25 * sin(p.x * 47. + 3. * sin(p.y * 9.)); }`)
    .replace('#include <alphatest_fragment>', `#include <alphatest_fragment>
{ float warmth = smoothstep(.05, .16, diffuseColor.r - diffuseColor.b) * step(diffuseColor.b, diffuseColor.g + .03); bool limb = vPart.x < .2;
  gCloth = limb ? 1. - warmth : (vPart.x < .5 ? 1. : 0.); gHair = step(.9, vPart.x); gEye = vPart.y * (1. - warmth) * (1. - gHair);
  if (limb && warmth > .5 && diffuseColor.g < .46 * diffuseColor.r && vRest.y < .11) { vec2 f = vec2(abs(vRest.x) - .1, vRest.z); float strap = step(.02, f.y) * step(f.y, .135) * step(.028, vRest.y) * (1. - smoothstep(.009, .013, abs(abs(f.x) - (.135 - f.y) * .42)));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.018, .04, .1), max(strap, 1. - smoothstep(.013, .018, vRest.y))); gCloth = max(gCloth, strap * .3); }
  float hs = sin(vRest.x * 900. + 9. * sin(vRest.y * 60.)) * sin(vRest.z * 700. + vRest.y * 90.); diffuseColor.rgb *= 1. + gHair * .28 * hs;
  diffuseColor.rgb *= 1. - .34 * uWet * max(gCloth, gHair * .6); diffuseColor.rgb *= 1. - .38 * smoothstep(1.5, 1.43, vRest.y) * smoothstep(1.36, 1.43, vRest.y) * step(.5, vPart.x); }`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = mix(mix(.6 + .07 * sin(vRest.x * 260.) * sin(vRest.y * 240.), .88, gCloth), .6 + .12 * sin(vRest.x * 500. + 9. * sin(vRest.y * 60.)), gHair); roughnessFactor = mix(roughnessFactor, .07, gEye); roughnessFactor *= 1. - .4 * uWet * (1. - gCloth * .5);`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ float d = length(vViewPosition), k = gCloth * (1. - smoothstep(6., 16., d)); if (k > .01) {
  float h = fold(vRest) * .015;
  vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1) * faceDirection;
  normal = normalize(abs(det) * normal - k * sign(det) * (clamp(dFdx(h), -.03, .03) * r1 + clamp(dFdy(h), -.03, .03) * r2)); } }`);
}
/** A rider's own copy of the material whose clothes move in the wind. wind.value = [strength 0..1, phase] */
export function windy(mat) { const u = { value: new THREE.Vector2() }, m = mat.clone(), base = mat.onBeforeCompile; m.defines = { ...m.defines, WIND: 1 }; m.onBeforeCompile = (s, r) => { base(s, r); s.uniforms.uWind = u; }; m.customProgramCacheKey = () => 'person-wind'; return [m, u.value]; }
function geometry(buf, [off, n, a, b, c, d, nm]) {
  let p = off; const take = (C, k) => { const x = new C(buf, p, n * k); p += x.byteLength; return x; }, g = new THREE.BufferGeometry(), P = take(Int16Array, 4), f = new Float32Array(n * 3), N = take(Int8Array, 4), nn = new Float32Array(n * 3); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { f[i * 3 + k] = P[i * 4 + k] / 10000; nn[i * 3 + k] = N[i * 4 + k] / 127; }
  g.setAttribute('position', new THREE.BufferAttribute(f, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nn, 3)); g.setAttribute('uv', new THREE.BufferAttribute(take(Uint16Array, 2), 2, true)); g.setAttribute('skinIndex', new THREE.BufferAttribute(take(Uint8Array, 4), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(take(Uint8Array, 4), 4, true));
  const ni = a + b + c + d; g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, p, ni), 1)); p += (ni + (ni % 2)) * 2;
  if (nm) { const ix = new Uint32Array(buf, p, nm); p += nm * 4; const M = new Int16Array(buf, p, nm * 6), blink = new Float32Array(n * 3), talk = new Float32Array(n * 3); for (let i = 0; i < nm; i++) for (let k = 0; k < 3; k++) { blink[ix[i] * 3 + k] = M[i * 6 + k] / 10000; talk[ix[i] * 3 + k] = M[i * 6 + 3 + k] / 10000; } g.morphAttributes.position = [new THREE.BufferAttribute(blink, 3), new THREE.BufferAttribute(talk, 3)]; g.morphTargetsRelative = true; }
  const part = new Uint8Array(n * 2), ix = g.index.array, eye = new THREE.Box3(), e = new THREE.Vector3(); [0, 85, 170, 255].reduce((from, v, q) => { const to = from + [a, b, c, d][q]; for (let k = from; k < to; k++) part[ix[k] * 2] = v; return to; }, 0);
  if (nm) { const bl = g.morphAttributes.position[0].array; for (let i = 0; i < n; i++) if (f[i * 3] > 0 && Math.abs(bl[i * 3 + 1]) > 0.002) eye.expandByPoint(e.fromArray(f, i * 3)); if (!eye.isEmpty()) for (let i = 0; i < n; i++) { e.fromArray(f, i * 3); e.x = Math.abs(e.x); if (part[i * 2] === 170 && eye.containsPoint(e)) part[i * 2 + 1] = 255; } }
  g.setAttribute('part', new THREE.BufferAttribute(part, 2, true)); g.userData = { limbs: a, torso: b, head: c, hair: d }; return g;
}
/** Same vertices, own draw range: lets one figure hide its head without touching the others */
function view(g) { const v = new THREE.BufferGeometry(); for (const k in g.attributes) v.setAttribute(k, g.attributes[k]); v.setIndex(g.index); v.morphAttributes = g.morphAttributes; v.morphTargetsRelative = g.morphTargetsRelative; v.userData = g.userData; return v; }
/** Mesh parts for Rider: [{ geo, mat, name }] */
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
