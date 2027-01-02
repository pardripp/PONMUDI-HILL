// Builds small things out of turned, bent and bevelled parts, each with its own surface from art.js, and joins them into one mesh.
// One shared material draws them all, so a tray of eggs or a brass lamp costs a single draw call.
//   new Prop().add(box(0.4, 0.3, 0.4), { tex: 'timber', col: '#b98a54', rep: 2, at: [0, 0.15, 0] }).build()
import * as THREE from 'three';
import { P, PROPS, FEEL, ART_SIZE, propArt } from './art.js';

const TAU = Math.PI * 2, V = THREE.Vector3, c0 = new THREE.Color(), m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), eu = new THREE.Euler(), p3 = new V(), s3 = new V(), v3 = new V(), n3 = new V(), nm = new THREE.Matrix3();

export class Prop {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.m = []; this.i = []; }
  /** rep: how often the surface repeats over the part's own 0..1 (or metres, for boxes, tubes and flat cuts): a number or [across, along].
   *  shade(x, y, z) -> 0..1.2 darkens corners; at, rot and scale place the part */
  add(g, { tex = 'paint', col = '#ffffff', rough, metal, glow = 0, rep = 1, at = [0, 0, 0], rot = [0, 0, 0], scale = 1, shade = null } = {}) {
    const a = g.attributes, [ru, rv] = Array.isArray(rep) ? rep : [rep, rep], F = FEEL[tex], base = this.p.length / 3, S = Array.isArray(scale) ? scale : [scale, scale, scale]; if (!F) throw new Error(`no surface called ${tex}`);
    c0.set(col); m4.compose(p3.set(...at), q4.setFromEuler(eu.set(rot[0], rot[1], rot[2], 'YXZ')), s3.set(...S)); nm.getNormalMatrix(m4);
    for (let k = 0; k < a.position.count; k++) { v3.fromBufferAttribute(a.position, k); const s = shade ? shade(v3.x, v3.y, v3.z) : 1; v3.applyMatrix4(m4); n3.fromBufferAttribute(a.normal, k).applyMatrix3(nm).normalize(); this.p.push(v3.x, v3.y, v3.z); this.n.push(n3.x, n3.y, n3.z); this.u.push((a.uv ? a.uv.getX(k) : a.position.getX(k)) * ru, (a.uv ? a.uv.getY(k) : a.position.getY(k)) * rv); this.c.push(c0.r * s, c0.g * s, c0.b * s); this.m.push(P[tex], rough ?? F[0], metal ?? F[1], glow); }
    const flip = S[0] * S[1] * S[2] < 0, n = g.index ? g.index.count : a.position.count, at3 = (k) => base + (g.index ? g.index.getX(k) : k); for (let k = 0; k < n; k += 3) this.i.push(at3(k), at3(flip ? k + 2 : k + 1), at3(flip ? k + 1 : k + 2)); return this;
  }
  /** Put a finished thing inside this one */
  put(g, { at = [0, 0, 0], rot = [0, 0, 0], scale = 1 } = {}) { const a = g.attributes, base = this.p.length / 3; m4.compose(p3.set(...at), q4.setFromEuler(eu.set(rot[0], rot[1], rot[2], 'YXZ')), s3.setScalar(scale)); for (let k = 0; k < a.position.count; k++) { v3.fromBufferAttribute(a.position, k).applyMatrix4(m4); n3.fromBufferAttribute(a.normal, k).applyQuaternion(q4); this.p.push(v3.x, v3.y, v3.z); this.n.push(n3.x, n3.y, n3.z); } for (const [l, n] of [['u', 'uv'], ['c', 'color'], ['m', 'mat']]) for (const x of a[n].array) this[l].push(x); for (const x of g.index.array) this.i.push(x + base); return this; }
  build() { const g = new THREE.BufferGeometry(), A = (n, a, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, s)); A('position', this.p, 3); A('normal', this.n, 3); A('uv', this.u, 2); A('color', this.c, 3); A('mat', this.m, 4); g.setIndex(this.i); return g; }
}

// ------------------------------------------------------------------ parts. Texture coordinates of boxes, tubes and cuts are in metres
const grid = (P_, N_, U_, I_) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P_, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N_, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U_, 2)); g.setIndex(I_); return g; };
/** A box whose edges are rounded off by r, so they catch the light. r = 0 leaves them square: a tenth of the triangles, for anything thumb-sized */
export function box(w, h, d, r = Math.min(w, h, d) * 0.12) {
  if (r <= 0) { const g = new THREE.BoxGeometry(w, h, d), u = g.attributes.uv, a = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < u.count; i++) { const s = Math.abs(n.getX(i)) > 0.5; u.setXY(i, s ? a.getZ(i) : a.getX(i), Math.abs(n.getY(i)) > 0.5 ? a.getZ(i) : a.getY(i)); } return g; }
  const H = [w / 2, h / 2, d / 2], P_ = [], N_ = [], U_ = [], I_ = []; r = Math.min(r, ...H);
  for (const [a, b, c] of [[0, 1, 2], [1, 2, 0], [2, 0, 1]]) for (const s of [1, -1]) {
    const o = P_.length / 3, A = [-H[a], r - H[a], H[a] - r, H[a]], B = [-H[b], r - H[b], H[b] - r, H[b]], flat = a === 1 || (b !== 1 && c === 1); // keep the grain upright
    for (const y of B) for (const x of A) { const p = [0, 0, 0]; p[a] = x; p[b] = y; p[c] = s * H[c]; const k = p.map((t, i) => Math.max(r - H[i], Math.min(H[i] - r, t))), e = p.map((t, i) => t - k[i]), l = Math.hypot(...e) || 1; for (let i = 0; i < 3; i++) { P_.push(k[i] + e[i] / l * r); N_.push(e[i] / l); } U_.push(flat ? y : x, flat ? x : y); }
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { const k = o + j * 4 + i; s > 0 ? I_.push(k, k + 1, k + 5, k, k + 5, k + 4) : I_.push(k, k + 5, k + 1, k, k + 4, k + 5); }
  } return grid(P_, N_, U_, I_);
}
/** Turned on a wheel: [[radius, y], ...]. Corners sharper than 40 degrees stay crisp */
export function turn(prof, seg = 24) {
  const P_ = [], N_ = [], U_ = [], I_ = []; let along = 0; const all = prof.reduce((l, p, i) => l + (i ? Math.hypot(p[0] - prof[i - 1][0], p[1] - prof[i - 1][1]) : 0), 0) || 1, dir = (i) => { const a = prof[i], b = prof[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, (a[0] - b[0]) / l]; }, ring = (p, n, v) => { const o = P_.length / 3; for (let j = 0; j <= seg; j++) { const a = j / seg * TAU, c = Math.cos(a), s = Math.sin(a); P_.push(s * p[0], p[1], c * p[0]); N_.push(s * n[0], n[1], c * n[0]); U_.push(j / seg, v); } return o; };
  const join = (a, b) => { const l = Math.hypot(a[0] + b[0], a[1] + b[1]) || 1; return [(a[0] + b[0]) / l, (a[1] + b[1]) / l]; };
  for (let i = 0; i + 1 < prof.length; i++) { const d = dir(i), a = i ? dir(i - 1) : d, b = i + 2 < prof.length ? dir(i + 1) : d, soft = (e) => e[0] * d[0] + e[1] * d[1] > 0.76, l = Math.hypot(prof[i + 1][0] - prof[i][0], prof[i + 1][1] - prof[i][1]), o = ring(prof[i], soft(a) ? join(a, d) : d, along / all); along += l; const q = ring(prof[i + 1], soft(b) ? join(d, b) : d, along / all); for (let j = 0; j < seg; j++) I_.push(o + j, o + j + 1, q + j, o + j + 1, q + j + 1, q + j); }
  return grid(P_, N_, U_, I_);
}
/** A round bar through points; r is one radius, or one for each point. flat squashes it */
export function tube(pts, r, seg = 8, flat = 1) {
  const C = pts.map((p) => new V(...p)), P_ = [], N_ = [], U_ = [], I_ = [], t = new V(); let ref = new V(0.31, 0.13, 0.93).normalize(), along = 0;
  C.forEach((c, i) => { t.copy(C[Math.min(C.length - 1, i + 1)]).sub(C[Math.max(0, i - 1)]).normalize(); if (Math.abs(ref.dot(t)) > 0.95) ref.set(0.1, 0.98, -0.2); const x = ref.clone().addScaledVector(t, -ref.dot(t)).normalize(), y = t.clone().cross(x), rr = Array.isArray(r) ? r[i] : r; ref = x.clone(); if (i) along += c.distanceTo(C[i - 1]); for (let j = 0; j <= seg; j++) { const a = j / seg * TAU, n = x.clone().multiplyScalar(Math.cos(a)).addScaledVector(y, Math.sin(a) * flat); P_.push(c.x + n.x * rr, c.y + n.y * rr, c.z + n.z * rr); n.normalize(); N_.push(n.x, n.y, n.z); U_.push(j / seg, along); } });
  for (let i = 0; i + 1 < C.length; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j, b = a + seg + 1; I_.push(a, a + 1, b, a + 1, b + 1, b); } return grid(P_, N_, U_, I_);
}
export const ball = (r, seg = 14, n = 10) => new THREE.SphereGeometry(r, seg, n);
/** Cut from a sheet, thickness d, with softened edges. The cut is centred on z = 0 */
export function cut(points, d, bevel = d * 0.25) { const s = new THREE.Shape(); points.forEach(([x, y], i) => s[i ? 'lineTo' : 'moveTo'](x, y)); const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(1e-4, d - 2 * bevel), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1, steps: 1 }); return g.translate(0, 0, bevel - d / 2); }
export const starPoints = (r, k, n = 5) => Array.from({ length: n * 2 }, (_, i) => { const q = i % 2 ? r * k : r, a = i / (n * 2) * TAU + Math.PI / 2; return [Math.cos(a) * q, Math.sin(a) * q]; });
/** One petal or leaf lying along +z from the origin: cupped across, curled at the tip. Both sides show */
export function leaf(len, wid, { cup = 0.3, curl = 0.4, n = 5, tip = 0.5 } = {}) {
  const P_ = [], U_ = [], I_ = []; for (let i = 0; i <= n; i++) { const v = i / n, w = wid * Math.pow(Math.sin(Math.PI * Math.min(1, 0.06 + v * 0.94) ** (1 + tip * 0.5)), 0.75) / 2; for (let j = 0; j <= 4; j++) { const u = j / 2 - 1; P_.push(u * w, cup * w * u * u + curl * len * v * v * 0.5, len * v * (1 - 0.15 * curl * v)); U_.push(j / 4, v); } }
  for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) { const a = i * 5 + j; I_.push(a, a + 5, a + 1, a + 1, a + 5, a + 6); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P_, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U_, 2)); g.setIndex(I_); g.computeVertexNormals(); return g;
}
/** The cheap petal, eight triangles: blunt tip, cupped. For flowers made of hundreds */
export function flake(len, wid, cup = 0.5, curl = 0.4) { return sheet((u, v) => { const q = u * 2 - 1, w = wid / 2 * (v < 0.1 ? 0.35 : v > 0.9 ? 0.62 : 1); return [-q * w, cup * w * q * q + curl * len * v * v * 0.5, len * (v > 0.9 ? 1 - 0.12 * q * q : v === 0 ? 0 : 0.62)]; }, 2, 2); }
/** A sheet from a function (u, v) -> [x, y, z], u and v 0..1 */
export function sheet(f, nu, nv) { const P_ = [], U_ = [], I_ = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { P_.push(...f(i / nu, j / nv)); U_.push(i / nu, j / nv); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; I_.push(a, a + 1, b + 1, a, b + 1, b); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P_, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U_, 2)); g.setIndex(I_); g.computeVertexNormals(); return g; }

// ------------------------------------------------------------------ the one material
/** uFine: 1 draws relief, 0 (Low) leaves it out */
export const propUniforms = { uFine: { value: 1 }, uPropArt: { value: null } };
export const setPropQuality = (q) => { propUniforms.uFine.value = q?.name === 'low' ? 0 : 1; };
let art = null;
function picture() { if (art) return art; const A = propArt(), s = ART_SIZE * ART_SIZE * 4, all = new Uint8Array(s * PROPS.length); PROPS.forEach((n, i) => all.set(A[n], i * s)); art = new THREE.DataArrayTexture(all, ART_SIZE, ART_SIZE, PROPS.length); art.format = THREE.RGBAFormat; art.colorSpace = THREE.SRGBColorSpace; art.wrapS = art.wrapT = THREE.RepeatWrapping; art.generateMipmaps = true; art.minFilter = THREE.LinearMipmapLinearFilter; art.magFilter = THREE.LinearFilter; art.anisotropy = 4; art.needsUpdate = true; return art; }
const THIN = ['petal', 'leafy', 'paper', 'cloth'].map((n) => `step(abs(vMat.x - ${P[n]}.), .5)`).join(' + ');
const made = {};
/** kind '' is the shared one; any other name gives its own copy (with o on top) that can be changed without touching the rest */
export function propMaterial(kind = '', o = {}) {
  if (made[kind]) return made[kind]; propUniforms.uPropArt.value = picture(); const m = made[kind] = new THREE.MeshStandardMaterial({ name: 'prop' + (kind && '-' + kind), vertexColors: true, side: THREE.DoubleSide, ...o });
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, propUniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 mat; varying vec4 vMat; varying vec2 vPuv;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMat = mat; vPuv = uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform highp sampler2DArray uPropArt; uniform float uFine; varying vec4 vMat; varying vec2 vPuv;')
      .replace('#include <map_fragment>', 'vec3 puv = vec3(vPuv, floor(vMat.x + .5)); vec4 ptx = texture(uPropArt, puv); diffuseColor.rgb *= ptx.rgb;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vMat.y + (.62 - ptx.a) * .22, .06, 1.);') // hollows hold dust, high spots are rubbed smooth
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMat.z * smoothstep(.2, .5, dot(ptx.rgb, vec3(.4)));')
      .replace('#include <normal_fragment_maps>', `if (uFine > .5) { vec2 bx = dFdx(vPuv), by = dFdy(vPuv); float hx = texture(uPropArt, vec3(puv.xy + bx, puv.z)).a - ptx.a, hy = texture(uPropArt, vec3(puv.xy + by, puv.z)).a - ptx.a;
  vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1) * faceDirection, step_ = length(px) + length(py); normal = normalize(abs(det) * normal - sign(det) * min(step_ * .8, .0035) * (hx * r1 + hy * r2)); }`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * vMat.w;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        float thin = ${THIN}; reflectedLight.indirectDiffuse *= 1. + thin * .5; // petals, leaves, paper and cloth let light through
        #if NUM_DIR_LIGHTS > 0
          reflectedLight.directDiffuse += thin * .17 * (.35 + .65 * saturate(-dot(normal, directionalLights[0].direction))) * diffuseColor.rgb * directionalLights[0].color;
        #endif`); };
  m.customProgramCacheKey = () => 'prop'; return m;
}
