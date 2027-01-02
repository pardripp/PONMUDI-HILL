// Wild animals. The bodies are sculpted from muscle and bone volumes (see assets/wild and docs), skinned to a skeleton and
// walked with foot placement: a foot on the ground stays where it is while the body passes over it. Fur is drawn as thin
// shells of strands over the coat. createAnimal(species, index) -> { object, update(dt, state) }; state is sim/wildlife.js'.
import * as THREE from 'three';
import { PHONE, RICH, smallBitmap } from '../core/device.js';
import { ROAD } from './materials.js';

const DIR = new URL('../../assets/wild/', import.meta.url), clamp = (x, a, b) => (x < a ? a : x > b ? b : x), damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const LIB = { quality: 'high' }; let loading = null;

/** stride: metres per full step cycle at a walk. fur: strand length in metres. fold: how far the lower leg folds back in the swing. tone: takes the edge off a bright coat */
const KIND = {
  elephant: { stride: 2.5, duty: 0.70, lift: 0.16, fold: 0.55, fur: 0, eye: ['#2a1608', '#6b4018'], rough: 0.86, bump: 1 },
  tiger: { stride: 1.45, duty: 0.63, lift: 0.10, fold: 0.85, fur: 0.008, eye: ['#8c5a16', '#bd8a34'], rough: 0.8, bump: 1, stalk: 0.22, tone: [0.84, 0.70, 0.60] },
  gaur: { stride: 1.75, duty: 0.64, lift: 0.14, fold: 0.9, fur: 0, eye: ['#1c0f07', '#3a2412'], rough: 0.66, bump: 1 },
  cow: { stride: 1.4, duty: 0.65, lift: 0.11, fold: 0.85, fur: 0.0035, eye: ['#1c0f07', '#3a2412'], rough: 0.78, bump: 1 },
  deer: { stride: 1.15, duty: 0.6, lift: 0.12, fold: 1.1, fur: 0.0045, eye: ['#160b05', '#331d0c'], rough: 0.76, bump: 1, tone: [0.74, 0.68, 0.64] },
  tahr: { stride: 1.0, duty: 0.62, lift: 0.10, fold: 0.95, fur: 0.013, eye: ['#4a2c10', '#8a5a24'], rough: 0.84, bump: 1 },
  boar: { stride: 0.85, duty: 0.6, lift: 0.08, fold: 0.9, fur: 0.022, eye: ['#160b05', '#2c1a0c'], rough: 0.88, bump: 1 },
  goat: { stride: 1.0, duty: 0.62, lift: 0.10, fold: 0.95, fur: 0.006, eye: ['#8a6a2c', '#c09a4a'], rough: 0.84, bump: 1 },
  dog: { stride: 0.8, duty: 0.6, lift: 0.10, fold: 0.9, fur: 0.006, eye: ['#2a1608', '#5a3416'], rough: 0.8, bump: 1 },
  peacock: { stride: 0.55, duty: 0.6, lift: 0.07, fold: 1.2, fur: 0, eye: ['#1a1008', '#4a3018'], rough: 0.42, bump: 1, metal: 0.25 },
};
const FILES = ['tiger', 'elephant', 'cowele', 'gaur', 'cow', 'deer', 'hind', 'tahr', 'boar', 'peacock', 'goat', 'dog'];
const PARENT = { neck: 'spine', head: 'neck', armU: 'spine', armL: 'armU', armC: 'armL', armF: 'armC', legU: 'spine', legL: 'legU', legC: 'legL', legF: 'legC', ear: 'head', tail0: 'spine', trunk0: 'head', neck0: 'spine' };

/** Fetch every model once. Called from the vehicles' preload. */
export function loadAnimals(q) {
  if (q) LIB.quality = q; const T = new THREE.TextureLoader(), tex = (f, srgb) => (PHONE ? smallBitmap(new URL(f, DIR).href, RICH.hd ? 1024 : 512).then((b) => { const t = new THREE.Texture(b); t.needsUpdate = true; return t; }) : T.loadAsync(new URL(f, DIR).href)).then((t) => { t.flipY = false; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 6; return t; });
  return loading ||= (async () => {
    const index = await (await fetch(new URL('index.json', DIR))).json();
    await Promise.all(FILES.map(async (n) => { const [bin, map, normal] = await Promise.all([fetch(new URL(`${n}.bin`, DIR)).then((r) => r.arrayBuffer()), tex(`${n}.webp`, true), tex(`${n}_n.webp`)]); LIB[n] = { ...index[n], map, normal, geo: index[n].lod.map((m) => geometry(bin, m)) }; }));
    LIB.fan = await (PHONE ? T.loadAsync(new URL('fan.webp', DIR).href).then((t) => { t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; return t; }) : tex('fan.webp', true)); LIB.ready = true;
  })().catch((e) => { loading = null; console.warn('[animals] not loaded yet', e.message); });
}
function geometry(buf, [off, n, ni]) {
  let p = off; const take = (C, k) => { const a = new C(buf, p, n * k); p += a.byteLength; return a; }, g = new THREE.BufferGeometry(), P = take(Int16Array, 4), f = new Float32Array(n * 3); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) f[i * 3 + k] = P[i * 4 + k] / 8000;
  const N = take(Int8Array, 4), nn = new Float32Array(n * 3), fur = new Float32Array(n); for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) nn[i * 3 + k] = N[i * 4 + k] / 127; fur[i] = N[i * 4 + 3] / 127; }
  g.setAttribute('position', new THREE.BufferAttribute(f, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nn, 3)); g.setAttribute('fur', new THREE.BufferAttribute(fur, 1)); g.setAttribute('uv', new THREE.BufferAttribute(take(Uint16Array, 2), 2, true)); g.setAttribute('skinIndex', new THREE.BufferAttribute(take(Uint8Array, 4), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(take(Uint8Array, 4), 4, true)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, p, ni), 1)); return g;
}

export const animalsReady = () => !!LIB.ready;

// ------------------------------------------------------------------ materials
const mats = new Map();
/** Nearly white animals: the same coat with its colour taken out and lifted */
const fade = (s, pale) => { if (pale) s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>\n{ float lum = dot(diffuseColor.rgb, vec3(.3, .6, .1)); diffuseColor.rgb = mix(diffuseColor.rgb, diffuse * vec3(.97, .95, .91) * (.34 + .6 * pow(lum, .36)), ${pale.toFixed(2)}); }`); };
/** Ribs that move with the breath, a darker belly, wet hide in the rain, and for elephants the red earth they dust themselves with */
const LIFE = { uBreath: { value: 0 } };
const HOOVED = new Set(['gaur', 'cow', 'deer', 'tahr', 'boar', 'goat'].map((n) => KIND[n]));
let LITE = false; const lite = (m) => { if (LITE) m.defines = { ...m.defines, LITE: 1 }; else if (m.defines) delete m.defines.LITE; m.needsUpdate = true; };
/** Low leaves out the sunlit edge */
export function setAnimalQuality(q) { const on = q?.name === 'low' || q?.detail === 'light'; if (on === LITE) return; LITE = on; for (const m of mats.values()) lite(m); }
function hide(s, L, K, pale, shellOnly = false) {
  s.uniforms.uBreath = LIFE.uBreath; s.uniforms.uWet = ROAD.uWet; const [lo, hi] = L.box ||= (() => { const g = L.geo[0]; g.computeBoundingBox(); return [g.boundingBox.min, g.boundingBox.max]; })(), h = hi.y - lo.y, ele = K === KIND.elephant, len = hi.z - lo.z;
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uBreath; varying vec3 vHide, vHideN;').replace('#include <begin_vertex>', `#include <begin_vertex>
vHide = position; vHideN = normal; { float ribs = smoothstep(${(len * 0.3).toFixed(3)}, ${(len * 0.06).toFixed(3)}, abs(position.z)) * smoothstep(${(h * 0.28).toFixed(3)}, ${(h * 0.42).toFixed(3)}, position.y); transformed += normal * vec3(1., .3, .2) * ribs * ${(h * 0.0075).toFixed(4)} * sin(uBreath + modelMatrix[3].x * 1.7); }`);
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform float uWet; varying vec3 vHide, vHideN; float gHorn = 0.; float hv(vec3 p) { return .5 + .25 * sin(p.x * 3.1 + 2. * sin(p.z * 1.7)) + .25 * sin(p.z * 4.3 + p.y * 2.9 + 1.5 * sin(p.x * 2.3)); }`)
    .replace('#include <alphatest_fragment>', `#include <alphatest_fragment>
{ vec3 n = normalize(vHideN); float under = smoothstep(.1, -.9, n.y) * smoothstep(${(h * 0.16).toFixed(3)}, ${(h * 0.34).toFixed(3)}, vHide.y); diffuseColor.rgb *= 1. - .45 * under;
  ${ele && !pale ? `float dust = smoothstep(.15, .95, n.y) * smoothstep(.35, .8, hv(vHide * 1.6)) * .62 + smoothstep(${(h * 0.3).toFixed(2)}, 0., vHide.y) * .45 * hv(vHide * 3.); diffuseColor.rgb = mix(diffuseColor.rgb * vec3(.60, .60, .63), vec3(.23, .115, .065), clamp(dust, 0., .7) * (1. - .7 * uWet));` : `${K === KIND.deer ? 'float spot = smoothstep(.22, .42, diffuseColor.g) * step(.5, vHide.y) * step(vHide.y, 1.05) * step(-.35, n.y); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.36, .125, .05), spot * smoothstep(.35, .6, .5 + .5 * sin(vHide.z * 37. + 3. * sin(vHide.y * 23.)) * sin(vHide.y * 31. + 2. * sin(vHide.z * 19.))));' : ''}${K.tone && !pale ? `diffuseColor.rgb *= vec3(${K.tone.map((x) => x.toFixed(2))});` : ''}diffuseColor.rgb *= .9 + .2 * hv(vHide * 2.2); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.62, .5, .42), smoothstep(${(h * 0.14).toFixed(3)}, 0., vHide.y) * .7);`}
  diffuseColor.rgb *= 1. - .35 * uWet;
  ${HOOVED.has(K) ? `gHorn = smoothstep(${(h * 0.045).toFixed(3)}, ${(h * 0.038).toFixed(3)}, vHide.y); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.035, .027, .021) * (.8 + .4 * sin(vHide.y * 420.)), gHorn * .85);` : ''} }`);
  if (!shellOnly) s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor *= (1. - .45 * uWet) * (.9 + .2 * hv(vHide * 5.)) * (1. - .5 * gHorn);')
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
#if !defined(LITE) && NUM_DIR_LIGHTS > 0
{ float e = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 3.); reflectedLight.directDiffuse += directionalLights[0].color * diffuseColor.rgb * e * .22 * saturate(dot(normal, directionalLights[0].direction) + .35); } // the sun catches the edge of the coat
#endif`);
}
function coat(file, K, tint, pale = 0) {
  const key = file + tint + (pale || ''); let m = mats.get(key); if (m) return m; const L = LIB[file];
  m = new THREE.MeshStandardMaterial({ name: 'coat-' + file, map: L.map, normalMap: L.normal, normalScale: new THREE.Vector2(K.bump, K.bump), roughness: K.rough, metalness: pale ? 0 : K.metal || 0, color: tint }); m.onBeforeCompile = (s) => { if (pale) fade(s, pale); hide(s, L, K, pale); }; m.customProgramCacheKey = () => `hide-${file}-${pale}`; if (LITE) lite(m); mats.set(key, m); return m;
}
/** One layer of fur, h = 0..1 from skin to tip. Strands lie back along the body and thin out towards the tip. */
function shell(file, K, tint, h, pale = 0) {
  const key = file + tint + h + (pale ? 'p' + pale : ''); let m = mats.get(key); if (m) return m; const L = LIB[file];
  m = new THREE.MeshStandardMaterial({ name: 'fur-' + file, map: L.map, roughness: 0.92, color: tint, alphaTest: 0.5 }); const U = { uH: { value: h }, uLen: { value: K.fur } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float fur; uniform float uH, uLen; varying float vFur;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvec3 lie = vec3(0., -.5, -.86); lie = normalize(lie - normal * dot(lie, normal) + 1e-4); float fl = uLen * fur; vFur = fur; transformed += normal * fl * uH * (1. - .35 * uH) + lie * fl * uH * uH * 1.5;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uH; varying float vFur; float hs(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }')
      .replace('#include <alphatest_fragment>', 'vec2 fq = vMapUv * 900.; vec2 fc = floor(fq); float fr = hs(fc), fe = length(fract(fq) - .5 - (vec2(hs(fc + 7.), hs(fc + 19.)) - .5) * .5); if (vFur < .05 || fr < uH * .92 || fe > .62 * (1. - uH * .75)) discard;\ndiffuseColor.rgb *= .78 + .32 * uH;\n#include <alphatest_fragment>'); fade(s, pale); hide(s, L, K, pale, true);
  };
  m.customProgramCacheKey = () => `fur-${file}-${pale}`; mats.set(key, m); return m;
}
const eyeGeo = new Map();
function eyeball(K) { // dark rim, iris and pupil painted on the ball
  const key = K.eye.join(); let g = eyeGeo.get(key); if (g) return g; g = new THREE.SphereGeometry(1, 20, 14).rotateZ(-Math.PI / 2); const P = g.attributes.position, c = new Float32Array(P.count * 3), a = new THREE.Color(K.eye[0]), b = new THREE.Color(K.eye[1]), k = new THREE.Color();
  for (let i = 0; i < P.count; i++) { const t = Math.acos(clamp(P.getX(i), -1, 1)); k.set('#0a0705'); if (t > 0.36 && t < 0.95) k.copy(b).lerp(a, ss(0.4, 0.95, t)); c.set([k.r, k.g, k.b], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); eyeGeo.set(key, g); return g;
}
const eyeMat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 });

// ------------------------------------------------------------------ skeleton
class Rig {
  constructor(L) {
    this.b = {}; this.a = {}; this.c = {}; this.list = []; this.rq = {}; for (const [n, a, c] of L.bones) { const b = new THREE.Bone(); b.name = n; b.rotation.order = 'YXZ'; this.b[n] = b; this.a[n] = new THREE.Vector3(...a); this.c[n] = new THREE.Vector3(...c); this.list.push(b); }
    this.root = new THREE.Group(); for (const [n] of L.bones) { const side = /\.[LR]$/.test(n) ? n.slice(-2) : '', base = side ? n.slice(0, -2) : n, m = /^(tail|trunk|neck)([1-9])$/.exec(base); let p = m ? m[1] + (m[2] - 1) : PARENT[base]; if (base === 'head' && this.b.neck2) p = 'neck2'; const q = p && (this.b[p + side] || this.b[p]); if (q) { q.add(this.b[n]); this.b[n].position.copy(this.a[n]).sub(this.a[q.name]); } else { this.root.add(this.b[n]); this.b[n].position.copy(this.a[n]); } }
    this.root.updateMatrixWorld(true); this.skeleton = new THREE.Skeleton(this.list);
    // leg geometry in the side plane, from the rest pose
    this.legs = []; for (const [u, l, c, f, front] of [['armU', 'armL', 'armC', 'armF', 1], ['legU', 'legL', 'legC', 'legF', 0]]) for (const s of ['.L', '.R']) {
      if (!this.b[u + s]) continue; const A = this.a[u + s], B = this.a[l + s], C = this.a[c + s], F = this.a[f + s], len = (p, q) => Math.hypot(p.y - q.y, p.z - q.z), ang = (p, q) => Math.atan2(q.z - p.z, q.y - p.y), h = { bones: [this.b[u + s], this.b[l + s], this.b[c + s], this.b[f + s]], front: !!front, s, A, F, U: len(A, B), L: len(B, C), C: len(C, F), ru: ang(A, B), rl: ang(B, C), rc: ang(C, F) };
      const d = Math.hypot(C.y - A.y, C.z - A.z); h.bend = Math.sign(Math.sin(h.rl - h.ru)) || 1; h.reach = h.U + h.L; this.legs.push(h);
    }
  }
  /** Put a foot dz ahead and dy above its rest place with the lower leg tilted by g, hoof pitched by p */
  foot(h, dz, dy, g, p, bodyY, bodyZ = 0) {
    const Fy = h.F.y + dy - bodyY, Fz = h.F.z + dz - bodyZ, rc = h.rc + g, Cy = Fy - Math.cos(rc) * h.C, Cz = Fz - Math.sin(rc) * h.C; let y = Cy - h.A.y, z = Cz - h.A.z, d = Math.hypot(y, z); const m = h.reach * 0.9995; if (d > m) { y *= m / d; z *= m / d; d = m; } d = Math.max(d, Math.abs(h.U - h.L) + 1e-3);
    const base = Math.atan2(z, y), al = Math.acos(clamp((h.U * h.U + d * d - h.L * h.L) / (2 * h.U * d), -1, 1)), au = base - h.bend * al, ey = Math.cos(au) * h.U, ez = Math.sin(au) * h.U, a2 = Math.atan2(z - ez, y - ey), wr = (x) => Math.atan2(Math.sin(x), Math.cos(x)), a = wr(au - h.ru), b = wr(a2 - h.rl), c = wr(rc - h.rc);
    h.bones[0].rotation.x = a; h.bones[1].rotation.x = b - a; h.bones[2].rotation.x = c - b; h.bones[3].rotation.x = p - c;
  }
}

/** One leg's place in its step. ph 0..1; returns [forward offset, height, fold, toe] in shares of the stride and lift */
function stepOf(ph, duty, out) { const p = ph - Math.floor(ph); if (p < duty) { out[0] = duty * (0.5 - p / duty); out[1] = 0; out[2] = 0; out[3] = -0.35 * ss(0.82, 1, p / duty); } else { const q = (p - duty) / (1 - duty), e = q - Math.sin(q * Math.PI * 2) / (Math.PI * 2) * 0.6; out[0] = duty * (e - 0.5); out[1] = Math.sin(Math.PI * Math.pow(q, 0.85)); out[2] = Math.sin(Math.PI * Math.min(1, q * 1.12)) ** 1.2; out[3] = -0.35 * (1 - q) - 0.35 * Math.sin(Math.PI * q) + 0.12 * ss(0.8, 1, q); } return out; }
const WALK = { '.L0': 0, '.L1': 0.22, '.R0': 0.5, '.R1': 0.72 }, GALLOP = { '.L0': 0, '.R0': 0.12, '.L1': 0.5, '.R1': 0.62 };

/** Which model, size and colour the i-th animal of a group gets */
function pick(species, i) {
  if (species === 'elephant') return i === 0 ? ['elephant', 1, '#ffffff'] : i === 1 ? ['cowele', 0.5, '#f4e6da'] : ['cowele', 0.9, '#e8e4e0'];
  if (species === 'deer') return i === 0 ? ['deer', 1.06, '#ffffff'] : ['hind', 0.96 - 0.05 * (i % 2), i % 2 ? '#fff4e6' : '#f2e6da'];
  if (species === 'cow') return ['cow', 1, i % 2 ? '#a8785a' : '#ffffff']; if (species === 'boar') return i > 1 ? ['boar', 0.5, '#ffd9a8'] : ['boar', i ? 0.92 : 1.05, i ? '#ffe9d0' : '#ffffff'];
  if (species === 'peacock') return ['peacock', i ? 0.86 : 1, i ? '#c9a27c' : '#ffffff']; if (species === 'gaur') return ['gaur', i ? 0.88 : 1.04, i ? '#ffe2c4' : '#ffffff']; if (species === 'goat') return ['goat', 0.64 + 0.05 * (i % 3), ['#ffffff', '#a08068', '#5a5250', '#f0d8b8'][i % 4]]; if (species === 'dog') return ['dog', 1, i % 2 ? '#8a7a70' : '#ffffff']; return [species, 1 - 0.07 * (i % 3), i % 2 ? '#fff0dc' : '#ffffff'];
}

/** special = { tint, pale }: a rare one (explore/rare.js) */
export function createAnimal(species, i = 0, special = null) {
  const object = new THREE.Group(); if (!LIB.ready) return { object, update() {} };
  const [file, size, usual] = pick(species, i), tint = special?.tint || usual, pale = special?.pale || 0, K = KIND[species], L = LIB[file], rig = new Rig(L), B = rig.b, inner = new THREE.Group(); object.add(inner); inner.scale.setScalar(size); inner.add(rig.root); const sphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 3.4);
  const layers = [], put = (g, mat, cast) => { const m = new THREE.SkinnedMesh(g, mat); m.bind(rig.skeleton, new THREE.Matrix4()); m.boundingSphere = sphere; m.castShadow = cast; m.receiveShadow = true; inner.add(m); return m; }, base = L.geo.map((g) => put(g, coat(file, K, tint, pale), true));
  const hi = LIB.quality === 'high' ? (PHONE && !RICH.ultra ? 4 : 9) : LIB.quality === 'medium' ? (PHONE ? 0 : 5) : 0; if (K.fur) for (const [lod, n] of [[0, hi], [1, Math.min(4, hi)]]) for (let k = 1; k <= n; k++) { const m = put(L.geo[lod], shell(file, K, tint, +(k / n).toFixed(3), pale), false); m.userData.lod = lod; layers.push(m); }
  const eyes = []; for (const [e, r] of L.eyes) for (const s of [1, -1]) { const m = new THREE.Mesh(eyeball(K), eyeMat); m.scale.setScalar(r); m.position.set(e[0] * s, e[1], e[2]).sub(rig.a.head); m.rotation.set(0, s > 0 ? -0.75 : Math.PI + 0.75, 0); if (species === 'tiger') m.rotation.y = s > 0 ? -1.15 : Math.PI + 1.15; B.head.add(m); m.userData.r = r; eyes.push(m); }
  // the peacock's train: folded behind it, opened as a fan
  let fan = null; if (species === 'peacock') { const g = new THREE.PlaneGeometry(1, 1, 24, 12), P = g.attributes.position; for (let k = 0; k < P.count; k++) { const x = P.getX(k) * 2, y = P.getY(k) + 0.5; g.attributes.uv.setY(k, 1 - g.attributes.uv.getY(k)); P.setXYZ(k, x * 1.12, y * 1.22 - 0.055, 0.26 * (x * x * 0.6 + y * y * 0.5)); } g.computeVertexNormals(); fan = new THREE.Group(); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: LIB.fan, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.55, metalness: pale ? 0 : 0.15 })); if (pale) { m.material.onBeforeCompile = (s) => fade(s, pale); m.material.customProgramCacheKey = () => `pale${pale}`; } m.castShadow = m.receiveShadow = true; fan.add(m); fan.position.set(0, 0.03, -0.13); B.spine.add(fan); if (i) fan.visible = false; }

  let t = i * 1.9, amp = 0, run = 0, call = 0, look = 0, hold = 0, open = 0, blink = 0, lodNow = -1, px = 0; const st = [0, 0, 0, 0], legLen = rig.legs[0].reach + rig.legs[0].C, ele = species === 'elephant', tails = rig.list.filter((b) => b.name.startsWith('tail')), trunk = rig.list.filter((b) => b.name.startsWith('trunk')), wp = new THREE.Vector3();
  function lod(d) { const lite = PHONE && !RICH.ultra, k = d < (lite ? 9 : 17) ? 0 : d < (lite ? 30 : 48) ? 1 : 2; if (k === lodNow) return; lodNow = k; base.forEach((m, j) => { m.visible = j === k; }); for (const m of layers) m.visible = m.userData.lod === k; }
  function update(dt, v, cam) {
    t += dt; LIFE.uBreath.value = (performance.now() / 1000 * 1.9) % (Math.PI * 2); blink = (t * 0.19 + i * 0.37) % 1; const lid = blink < 0.03 ? 1 - 0.92 * Math.sin(blink / 0.03 * Math.PI) : 1; for (const e of eyes) e.scale.y = e.userData.r * lid; const sp = v.speed / size; amp = damp(amp, clamp(sp / 0.35, 0, 1), 5, dt); run = damp(run, ss(3.2, 5.2, sp), 4, dt); call = damp(call, v.call > 0 ? 1 : 0, 4.5, dt); look = damp(look, v.look || 0, 3, dt); hold = damp(hold, v.act === 'hold' ? 1 : 0, 2, dt);
    const S = K.stride * (1 + 1.5 * run), duty = K.duty - 0.24 * run, ph = v.gait / size / S, w2 = Math.PI * 2, breathe = Math.sin(t * 1.7);
    // the body rises over each planted pair, dips when it runs, sinks a little when stalking
    const bob = amp * ((ele ? 0.022 : 0.012) * legLen * Math.cos(ph * 2 * w2 + 0.6) + run * 0.10 * legLen * Math.sin(ph * w2)) - legLen * (0.012 * amp + (K.stalk ? 0.05 * amp * (1 - run) : 0)) + breathe * 0.0018 * legLen;
    const sway = amp * (1 - run) * 0.018 * legLen * Math.sin(ph * w2); B.spine.position.set(rig.a.spine.x + sway, rig.a.spine.y + bob, rig.a.spine.z); B.spine.rotation.set(run * amp * 0.10 * Math.cos(ph * w2), amp * 0.022 * Math.sin(ph * w2 + 0.8), amp * (1 - run) * 0.03 * Math.sin(ph * w2 + 0.3) + (1 - amp) * 0.006 * Math.sin(t * 0.5));
    for (const h of rig.legs) { const k = h.s + (h.front ? 1 : 0), p = ph + WALK[k] + (GALLOP[k] - WALK[k]) * run; stepOf(p, duty, st); const z = st[0] * S * amp, y = st[1] * K.lift * (1 + 1.6 * run) * legLen * amp * 1.15, g = -(st[2] * K.fold * (1 + 0.35 * run) * (h.front ? 1 : 0.62)) * amp + z / legLen * (h.front ? 0.28 : 0.34); rig.foot(h, z, y, g, -st[3] * amp * (ele ? 0.4 : 1), bob); }
    // head: looks at you, nods with the walk, grazes or listens when it stands
    const graze = v.act === 'edge' || (hold > 0.5 && i % 2 && !ele && species !== 'tiger') ? ss(0.35, 0.75, Math.sin(t * 0.23 + i * 2)) * (1 - amp) * (1 - run) : 0, nod = amp * 0.05 * Math.sin(ph * 2 * w2 + 1.1), low = K.stalk ? K.stalk * amp * (1 - run) : 0, idle = Math.sin(t * 0.61 + i) * 0.03;
    if (B.neck) { B.neck.rotation.set(nod + low + graze * 0.75 - call * 0.12 - run * 0.12 + idle, look * 0.42 * (1 - graze), 0); B.head.rotation.set(-nod * 0.6 - low * 0.7 + graze * 0.25 - call * (ele ? 0.22 : 0.3) + run * 0.1, look * 0.55 * (1 - graze) + Math.sin(t * 0.37 + i * 3) * 0.05, look * 0.06); } else { const bobN = amp * 0.22 * Math.sin(ph * 2 * w2); B.neck0.rotation.x = bobN * 0.8; B.neck1.rotation.x = -bobN * 0.5 + idle; B.neck2.rotation.x = -bobN * 0.3; B.head.rotation.set(-0.05 + call * -0.35, look * 0.9 + 0.3 * Math.sin(Math.floor(t * 1.3) * 2.1), 0); }
    for (const s of ['.L', '.R']) if (B['ear' + s]) { const q = s === '.L' ? 1 : -1, tw = ele ? 0.10 + 0.20 * Math.max(0, Math.sin(t * 1.9 + i)) + call * 0.55 + hold * 0.12 : 0.18 * Math.max(0, Math.sin(t * 2.3 + q * 1.4 + i)) ** 6 * Math.sin(t * 24) - run * 0.3; B['ear' + s].rotation.set(0, q * tw * (ele ? 1 : 0.8), ele ? q * 0.05 * Math.sin(t * 1.9 + 0.6 + i) : q * tw * 0.4); }
    for (let k = 0; k < tails.length; k++) { const b = tails[k], sw = Math.sin(t * (species === 'tiger' ? 1.5 + hold : 2.1) - k * 0.75 + i) * (species === 'tiger' ? 0.10 + 0.10 * hold : 0.09 + 0.05 * k); b.rotation.set(species === 'tiger' ? (k ? 0 : 0.25 * amp) + run * 0.18 : -run * 0.5 * (k === 0), 0, sw); }
    for (let k = 0; k < trunk.length; k++) { const up = [-0.95, -0.55, -0.42, -0.36, -0.30, -0.15, 0.15][k], curl = [0, 0.03, 0.06, 0.05, 0.0, -0.12, -0.18][k] * (0.6 + 0.4 * Math.sin(t * 0.7 + k * 0.3)); trunk[k].rotation.set(curl + (up - curl) * call + Math.sin(t * 0.9 - k * 0.5 + i) * 0.035 + amp * 0.03 * Math.sin(ph * 2 * w2 - k * 0.4), 0, Math.sin(t * 0.62 - k * 0.42 + i * 2) * 0.055 + amp * 0.045 * Math.sin(ph * w2 - k * 0.45)); }
    if (fan && !i) { open = damp(open, v.act === 'hold' ? 1 : 0, 2.4, dt); fan.rotation.x = -1.72 + 1.50 * open; fan.scale.set(0.15 + 0.85 * open, 0.95 + 0.05 * open, 0.3 + 0.7 * open); fan.rotation.z = 0.010 * open * Math.sin(t * 24) + 0.03 * Math.sin(t * 0.8); fan.position.y = 0.05 * open; }
    if (cam) lod(object.getWorldPosition(wp).distanceTo(cam)); else if (lodNow < 0) lod(0);
  }
  update(1 / 60, { speed: 0, gait: 0, look: 0, act: 'walk', call: 0 }); return { object, update, lod, legs: rig.legs };
}
