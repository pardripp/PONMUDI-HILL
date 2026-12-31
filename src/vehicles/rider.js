// A 1.70 m person as one smooth skinned body. Hands and feet are given as targets and the limbs follow with
// two-bone inverse kinematics, so a hand can never leave its grip however the bars turn or the bike leans.
//
// The rest pose stands upright with arms hanging; every bone matrix is written directly (no hierarchy).
import * as THREE from 'three';
import { Mesher, loft, tube, ball, rbox, hull, surf, oval, place, lathe } from './parts.js';
import { materials } from './materials.js';
import { shirtMaterial } from './art.js';
import { face } from './face.js';
import { PEOPLE, personParts, openHands } from './people.js';

export const BONE = { pelvis: 0, chest: 1, head: 2, armL: 3, armR: 4, foreL: 5, foreR: 6, handL: 7, handR: 8, thighL: 9, thighR: 10, shinL: 11, shinR: 12, footL: 13, footR: 14 }; const B = BONE, COUNT = 15;
const SH = [0.18, 1.345, -0.005], ELBOW = 1.085, WRIST = 0.835, HIP = [0.095, 0.9, 0], KNEE = 0.48, ANKLE = 0.085, WAIST = 1.08, NECK = 1.45;
const UPPER = SH[1] - ELBOW, FORE = ELBOW - WRIST, THIGH = HIP[1] - KNEE, SHIN = KNEE - ANKLE;
const REACH_MAX = UPPER + FORE + 0.07; // shoulder to grip with a nearly straight arm
const WR = new THREE.Vector3(0, 0.026, -0.092); // wrist seen from the centre of the grip
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Mesher that also stores two bone weights per vertex. weight: (x, y, z) => [boneA, boneB, share of B]. */
class BodyMesher extends Mesher {
  constructor(cloth) { super(); this.si = []; this.sw = []; this.w = () => [0, 0, 0]; this.cloth = cloth; }
  on(w) { this.w = typeof w === 'function' ? w : () => [w, w, 0]; return this; }
  push(q, rect) { for (let k = 0; k < q.p.length; k += 3) { const [a, b, s] = this.w(q.p[k], q.p[k + 1], q.p[k + 2]); this.si.push(a, b, 0, 0); this.sw.push(1 - s, s, 0, 0); } super.push(q, rect); }
  build() {
    const g = super.build(); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4));
    if (this.cloth) { const u = g.attributes.uv, p = this.p; for (let k = 0; k < u.count; k++) { const x = p[k * 3], y = p[k * 3 + 1], z = p[k * 3 + 2]; u.setXY(k, (x + z * 0.75 * Math.sign(x || 1)) * 2.4, y * 2.4); } }
    return g;
  }
}

/** Ellipsoid patch around the head: a = angle from the front (+ = left), t = angle from the crown. */
const headPatch = (a0, a1, t0, t1, nu, nv, R, k = 1, warp = null) => surf((u, v) => { const a = a0 + (a1 - a0) * u, t = t1 + (t0 - t1) * v; let x = Math.sin(t) * Math.sin(a) * R[0] * k, y = Math.cos(t) * R[1] * k, z = Math.sin(t) * Math.cos(a) * R[2] * k; if (warp) [x, y, z] = warp(x, y, z, a, t); return [x, 1.6 + y, 0.012 + z]; }, nu, nv, { crease: 60 });

function buildBody(look, hi) {
  const m = new BodyMesher(), shirt = look.cloth !== undefined ? new BodyMesher(true) : m, S = hi ? 20 : 9, rs = hi ? 14 : 7;
  const head = look.split ? new BodyMesher() : m, hips = look.split === 2 ? head : m, core = look.helmetOnly ? new BodyMesher() : look.split ? head : m, coat = look.split === 2 ? head : look.split ? new BodyMesher(true) : shirt, skin = look.skin || '#8d5a3c', trouser = look.pants || '#2f4058', mundu = look.mundu;
  const ringY = (y, w, d, z = 0, e = 1) => oval(w * 2, d * 2, S, e).map(([a, b]) => [a, y, z - b]);
  const torsoW = (x, y) => [B.pelvis, B.chest, ss(0.97, 1.17, y)];
  // hips
  hips.on(torsoW).ink(mundu ? '#e4dfd0' : trouser, 'cloth').add(loft([ringY(0.8, 0.07, 0.07), ringY(0.825, 0.13, 0.1, -0.01), ringY(0.87, 0.168, 0.122, -0.012), ringY(0.93, 0.165, 0.12, -0.008), ringY(1.0, 0.15, 0.105)], { crease: 70 }));
  // shirt body with a loose hem; the seat side hangs lower
  const T = [[0.905, 0.176, 0.134, -0.012], [0.95, 0.172, 0.13, -0.01], [1.02, 0.163, 0.12, -0.004], [1.09, 0.16, 0.115, 0], [1.17, 0.17, 0.121, 0.002], [1.25, 0.181, 0.124, -0.002], [1.31, 0.19, 0.119, -0.006], [1.35, 0.2, 0.102, -0.009], [1.378, 0.186, 0.085, -0.011], [1.402, 0.142, 0.074, -0.011], [1.42, 0.098, 0.067, -0.009], [1.43, 0.075, 0.066, -0.008], [1.437, 0.06, 0.058, -0.006]];
  const white = shirt !== m, shirtC = white ? '#ffffff' : look.shirt || '#c9c3b4';
  coat.on(torsoW).ink(shirtC, 'cloth').add(loft(T.map(([y, w, d, z], k) => ringY(y, w, d, z, 0.88).map((q, j) => (k ? q : [q[0], q[1] + (q[2] > 0 ? 0.03 : -0.012), q[2]]))), { crease: 75, caps: [false, true] }));
  if (hi) { coat.add(tube(Array.from({ length: 13 }, (_, k) => { const a = k / 12 * Math.PI * 1.7 + Math.PI * 0.65; return [Math.sin(a) * 0.064, 1.437 + Math.cos(a) * -0.012, -0.004 + Math.cos(a) * 0.06]; }), 0.013, { rad: 6, flat: [0.5, 1.5] })); } // collar
  // neck
  core.on((x, y) => [B.chest, B.head, ss(1.41, 1.49, y)]).ink(skin, 'skin').add(loft([ringY(1.37, 0.06, 0.055, -0.01), ringY(1.43, 0.053, 0.052, -0.006), ringY(1.49, 0.05, 0.052, 0.002), ringY(1.55, 0.05, 0.055, 0.008)], { crease: 80 }));
  // limbs
  for (const s of [1, -1]) {
    const L = s > 0, arm = L ? B.armL : B.armR, fore = L ? B.foreL : B.foreR, hand = L ? B.handL : B.handR, thigh = L ? B.thighL : B.thighR, shin = L ? B.shinL : B.shinR, foot = L ? B.footL : B.footR;
    const armW = (x, y) => (y > ELBOW - 0.09 ? [arm, fore, 1 - ss(ELBOW - 0.045, ELBOW + 0.045, y)] : [fore, hand, 1 - ss(WRIST + 0.005, WRIST + 0.045, y)]);
    const limb = (who, w, keys, cx, seg) => { if (!hi) keys = keys.filter((_, k) => k % 2 === 0 || k > keys.length - 3); // fewer rings far away
      const f = (k) => keys[k]; who.on(w).add(loft(keys.map((_, k) => f(keys.length - 1 - k)).map(([y, r, rz, z = 0, x = 0]) => oval(r * 2, (rz || r) * 2, seg).map(([a, b]) => [cx + s * x + a, y, z - b])), { crease: 80 })); };
    const cuff = look.sleeve ?? 0.99;
    shirt.ink(shirtC, 'cloth'); limb(shirt, armW, [[SH[1] + 0.036, 0.008, 0.008, 0, -0.022], [SH[1] + 0.03, 0.027, 0.03, 0, -0.02], [SH[1] + 0.014, 0.042, 0.045, 0, -0.012], [SH[1] - 0.012, 0.05, 0.054, 0, -0.006], [SH[1] - 0.045, 0.054, 0.058, 0, 0], [1.27, 0.055, 0.059], [1.2, 0.054, 0.058], [1.15, 0.052, 0.055], [1.115, 0.05, 0.053], [ELBOW, 0.049, 0.052, -0.002], [1.05, 0.049, 0.051], [1.02, 0.05, 0.051], [cuff + 0.006, 0.05, 0.051], [cuff, 0.05, 0.051], [cuff + 0.002, 0.036, 0.036]].filter((q) => q[0] >= cuff), s * SH[0], rs);
    m.ink(skin, 'skin'); limb(m, armW, [[1.08, 0.04, 0.042], [1.04, 0.043, 0.044], [1.0, 0.044, 0.043], [0.95, 0.04, 0.038], [0.9, 0.033, 0.03], [0.86, 0.028, 0.024], [WRIST, 0.027, 0.021], [WRIST - 0.018, 0.026, 0.02]], s * SH[0], rs);
    if (hi && L) m.on(armW).ink('#2a2523', 'leather').add(lathe([[0.03, -0.01], [0.0325, -0.008], [0.0325, 0.008], [0.03, 0.01]], 16), { at: [s * SH[0], 0.868, 0], scale: [1, 1, 0.9] }).ink('#c9cacb', 'steel').add(rbox(0.03, 0.032, 0.008, 0.004), { at: [s * SH[0], 0.868, 0.028] });
    // hand, built around the grip and turned into the hanging rest pose
    const R = new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, -1, 0)), gp = new THREE.Vector3(s * SH[0], WRIST, 0).sub(WR.clone().applyMatrix4(R)); R.setPosition(gp);
    m.on(hand).ink(skin, 'skin'); const H = (p) => m.add(place(p, R));
    H(hull([[-0.1, 0.042, 0.004, 0.044, 0.8], [-0.075, 0.056, 0.004, 0.042, 0.7], [-0.045, 0.078, 0.004, 0.038, 0.6], [-0.01, 0.086, 0.01, 0.036, 0.6], [0.006, 0.084, 0.014, 0.033, 0.7]], { n: hi ? 6 : 3, seg: hi ? 14 : 6 }));
    if (!hi) H(hull([[-0.012, 0.086, -0.03, 0.034, 0.7], [0.034, 0.08, -0.026, 0.026, 0.8]], { n: 2, seg: 7, round: [0, 0.02] })); // closed fist
    if (hi) for (let k = 0; k < 4; k++) { const x = -0.0325 + k * 0.0215, l = [0.92, 1, 0.98, 0.86][s > 0 ? k : 3 - k]; H(tube([[x, 0.026, -0.004], [x, 0.0275 * l, 0.02], [x, 0.008, 0.031 * l], [x, -0.016, 0.026 * l], [x, -0.026, 0.004]], (t) => 0.0112 - 0.002 * t, { n: hi ? 8 : 3, rad: hi ? 7 : 4 })); }
    if (hi) H(tube([[-s * 0.03, 0.012, -0.06], [-s * 0.047, -0.004, -0.032], [-s * 0.044, -0.022, -0.004], [-s * 0.026, -0.03, 0.016]], (t) => 0.0145 - 0.004 * t, { n: hi ? 8 : 3, rad: hi ? 7 : 4 }));
    // legs
    const legW = (x, y) => (y > KNEE - 0.1 ? [thigh, shin, 1 - ss(KNEE - 0.055, KNEE + 0.055, y)] : [shin, foot, 1 - ss(ANKLE - 0.01, ANKLE + 0.03, y)]);
    if (mundu) { m.ink('#e4dfd0', 'cloth'); limb(m, legW, [[0.97, 0.03], [0.95, 0.07, 0.08], [0.9, 0.094, 0.1], [0.8, 0.1, 0.102], [0.66, 0.096, 0.1], [0.55, 0.092, 0.098], [KNEE, 0.092, 0.095], [0.42, 0.098, 0.1], [0.36, 0.1, 0.104], [0.355, 0.05, 0.05]], s * HIP[0], rs); m.ink(skin, 'skin'); limb(m, legW, [[0.45, 0.05], [0.36, 0.052, 0.056, -0.012], [0.25, 0.044, 0.048, -0.008], [0.14, 0.033, 0.036], [0.08, 0.034, 0.038]], s * HIP[0], rs); } else {
      m.ink(trouser, 'cloth'); limb(m, legW, [[0.975, 0.02], [0.965, 0.05, 0.06], [0.93, 0.08, 0.09, -0.004], [0.87, 0.09, 0.098, -0.004], [0.78, 0.084, 0.09], [0.66, 0.073, 0.078], [0.57, 0.066, 0.07], [0.53, 0.064, 0.068], [KNEE + 0.02, 0.063, 0.068, 0.002], [KNEE - 0.02, 0.062, 0.067, 0.002], [0.43, 0.061, 0.066], [0.36, 0.06, 0.067, -0.008], [0.26, 0.056, 0.061, -0.006], [0.16, 0.052, 0.056], [0.09, 0.054, 0.06, 0.004], [0.062, 0.056, 0.063, 0.006], [0.064, 0.035, 0.04]], s * HIP[0], rs);
    }
    const an = [s * HIP[0], ANKLE, 0]; m.on(foot).ink(mundu ? skin : look.shoes || '#3a2a20', mundu ? 'skin' : 'leather').add(hull([[-0.072, 0.06, -0.072, -0.01, 0.8], [-0.03, 0.074, -0.072, 0.03, 0.8], [0.03, 0.08, -0.072, 0.012, 0.8], [0.09, 0.094, -0.072, -0.022, 0.75], [0.15, 0.09, -0.07, -0.038, 0.8], [0.195, 0.06, -0.064, -0.045, 0.9]], { n: hi ? 12 : 5, seg: hi ? 14 : 7, round: [0.03, 0.05] }), { at: an });
    m.ink(mundu ? '#4a3020' : '#d2cbbb', 'rubber').add(hull([[-0.076, 0.066, -0.085, -0.068, 0.4], [0.03, 0.084, -0.085, -0.068, 0.4], [0.1, 0.1, -0.085, -0.066, 0.4], [0.2, 0.066, -0.08, -0.058, 0.4]], { n: hi ? 10 : 4, seg: hi ? 12 : 6, round: [0.03, 0.05] }), { at: an });
  }
  // head
  head.on(B.head); const hs = hi ? 28 : 12, ht = hi ? 14 : 6;
  if (look.helmet) {
    const R = [0.124, 0.138, 0.15], chin = (x, y, z, a, t) => { const f = Math.max(0, Math.cos(a)) ** 1.5 * ss(1.55, 2.25, t); return [x * (1 - 0.06 * f), y - 0.012 * f, z + 0.026 * f - 0.012 * Math.max(0, -Math.cos(a)) * ss(1.8, 2.2, t)]; };
    head.ink(look.helmet, 'paint').add(headPatch(-Math.PI, Math.PI, 0.001, 2.18, hs, ht, R, 1, chin));
    head.ink('#232426', 'rubber').add(headPatch(-Math.PI, Math.PI, 2.13, 2.27, hs, 2, R, 1.012, chin)); // bottom trim
    head.ink('#26272a', 'rubber').add(headPatch(-1.5, 1.5, 1.12, 1.86, hi ? 20 : 8, hi ? 6 : 3, R, 1.008, chin)); // visor seal
    head.ink(look.visor || '#20262a', 'darkglass').add(headPatch(-1.4, 1.4, 1.17, 1.81, hi ? 20 : 8, hi ? 6 : 3, R, 1.022, chin));
    if (look.stripe) { const s = look.stripe; for (const a of hi ? [-0.34, 0.34] : []) head.ink(s, 'paint').add(surf((u, v) => { const t = -1.05 + 3.0 * v, w = a + (u - 0.5) * 0.16; const x = Math.sin(w) * R[0] * 1.006, c = Math.cos(w); return [x, 1.6 + Math.cos(t) * c * R[1] * 1.006, 0.012 - Math.sin(t) * c * R[2] * 1.006]; }, 2, 18, { crease: 60 })); }
    if (hi) for (const s of [1, -1]) head.ink('#2c2d30', 'plastic').add(ball(0.014, 0.022, 0.022, 14, 8), { at: [s * 0.123, 1.607, 0.03] });
    head.ink('#2a2725', 'cloth').add(ball(0.1, 0.09, 0.115, hi ? 14 : 8, 6), { at: [0, 1.56, 0.01] });
  } else {
    face(head, { at: [0, 1.587, 0.008], skin, woman: !!look.bun, grey: look.hair === '#8d8882', hair: look.hair, moustache: look.moustache !== false && !look.bun, beard: !!look.beard, lod: hi ? 2 : 0 });
  }
  const o = []; const add = (w, mat, name) => { if (w.p.length) o.push({ geo: w.build(), mat, name }); }; const M = materials();
  add(m, M.uber, 'body'); if (shirt !== m) add(shirt, shirtMaterial(look.cloth), 'shirt'); if (coat !== shirt && coat !== head) add(coat, shirtMaterial(look.cloth), 'coat'); if (head !== m) add(head, M.uber, 'head'); return o;
}

const helmet = (look, hi) => buildBody({ ...look, person: null, split: 1, helmetOnly: true }, hi).filter((q) => q.name === 'head');
const cache = new Map(), REACH = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 2.4); // generous culling sphere, also covers a fall
const rest = (() => { const o = Array.from({ length: COUNT }, () => new THREE.Matrix4()), T = (i, x, y, z) => o[i].makeTranslation(x, y, z); T(B.pelvis, 0, 0.93, 0); T(B.chest, 0, WAIST, 0); T(B.head, 0, NECK, -0.005); for (const s of [1, -1]) { const k = s > 0 ? 0 : 1; T(B.armL + k, s * SH[0], SH[1], SH[2]); T(B.foreL + k, s * SH[0], ELBOW, 0); T(B.thighL + k, s * HIP[0], HIP[1], 0); T(B.shinL + k, s * HIP[0], KNEE, 0); T(B.footL + k, s * HIP[0], ANKLE, 0); const R = o[B.handL + k].makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, -1, 0)); const w = WR.clone().applyMatrix4(R); R.setPosition(s * SH[0] - w.x, WRIST - w.y, -w.z); } return o; })();

/** Rest pose of people whose hands hang open, palms to the thighs */
const restOpen = rest.map((r) => r.clone()); for (const s of [1, -1]) { const m = restOpen[s > 0 ? B.handL : B.handR], y = new THREE.Vector3(s, 0, 0.25).normalize(), z = new THREE.Vector3(0, -1, 0); m.makeBasis(new THREE.Vector3().crossVectors(y, z), y, z); const w = WR.clone().applyMatrix4(m); m.setPosition(s * SH[0] - w.x, WRIST - w.y, -w.z); }

const S0 = new THREE.Vector3(), T0 = new THREE.Vector3(), D = new THREE.Vector3(), P = new THREE.Vector3(), E = new THREE.Vector3(), F = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), eu = new THREE.Euler();

/** Pose inputs live in `rider.t` (targets, in the space of rider.root); call solve() after changing them. */
export class Rider {
  constructor(look, hi = true) {
    const real = look.person && PEOPLE.ready, open = look.open || (real && openHands(look.person)), rest_ = open ? restOpen : rest, key = JSON.stringify([look, hi]); let parts = look.poseOnly ? [] : real ? [...personParts(look, hi), ...(look.helmet ? cache.get(key) || (cache.set(key, helmet(look, hi)), cache.get(key)) : [])] : cache.get(key); if (!parts) cache.set(key, parts = buildBody(look, hi)); this.real = !!real;
    this.root = new THREE.Group(); this.bones = rest_.map((r) => { const b = new THREE.Bone(); b.matrixAutoUpdate = false; b.matrix.copy(r); this.root.add(b); return b; });
    this.skeleton = new THREE.Skeleton(this.bones, rest_.map((r) => r.clone().invert())); this.meshes = {};
    for (const q of parts) { const s = new THREE.SkinnedMesh(q.geo, q.mat); s.bind(this.skeleton, new THREE.Matrix4()); s.castShadow = s.receiveShadow = true; if (q.geo.morphAttributes.position) { s.morphTargetInfluences = [0, 0]; this.face = s.morphTargetInfluences; } if (look.far || look.cab) s.frustumCulled = false; else s.boundingSphere = REACH; this.root.add(s); this.meshes[q.name] = s; }
    const v = () => new THREE.Vector3();
    this.t = { hip: v(), pitch: 0, roll: 0, yaw: 0, pelvisPitch: -0.12, headPitch: 0, headRoll: 0, headYaw: 0, gripL: v(), gripR: v(), fingersL: v(), fingersR: v(), axisL: new THREE.Vector3(1, 0, 0), axisR: new THREE.Vector3(1, 0, 0), ankleL: v(), ankleR: v(), footPitchL: 0, footPitchR: 0, footYawL: 0, footYawR: 0, kneeL: new THREE.Vector3(0.22, 0.5, 0.85), kneeR: new THREE.Vector3(-0.22, 0.5, 0.85), elbowL: new THREE.Vector3(0.55, -0.7, -0.35), elbowR: new THREE.Vector3(-0.55, -0.7, -0.35), handTilt: 0.25 };
    this.eye = v();
  }
  _set(i, o, x, y, z) { const b = this.bones[i]; b.matrix.makeBasis(x, y, z).setPosition(o); b.matrixWorldNeedsUpdate = true; }
  /** Segment from a to b whose front faces `front`; stretches slightly if needed so joints always meet. */
  _seg(i, a, b, front, len) { Y.subVectors(a, b); const l = Y.length() || 1e-6; Y.multiplyScalar(1 / l); Z.copy(front).addScaledVector(Y, -front.dot(Y)).normalize(); X.crossVectors(Y, Z); const k = l / len; if (Math.abs(k - 1) > 1e-3) Y.multiplyScalar(k); this._set(i, a, X, Y, Z); }
  _limb(i0, i1, S, T, l0, l1, pole, sign) {
    D.subVectors(T, S); const d = D.length() || 1e-6; D.multiplyScalar(1 / d); P.copy(pole).addScaledVector(D, -pole.dot(D)).normalize(); const L = l0 + l1;
    if (d >= L * 0.9995) E.copy(S).addScaledVector(D, d * l0 / L); else { const dd = Math.max(d, Math.abs(l0 - l1) + 0.01), a = (l0 * l0 - l1 * l1 + dd * dd) / (2 * dd), h = Math.sqrt(Math.max(0, l0 * l0 - a * a)); E.copy(S).addScaledVector(D, a).addScaledVector(P, h); }
    F.copy(P).multiplyScalar(sign); this._seg(i0, S, E, F, l0); this._seg(i1, E, T, F, l1);
  }
  solve() {
    const t = this.t, b = this.bones, pel = b[B.pelvis], ch = b[B.chest], hd = b[B.head];
    pel.matrix.makeRotationFromEuler(eu.set(t.pelvisPitch, t.yaw * 0.3, t.roll * 0.35, 'YXZ')).setPosition(t.hip); pel.matrixWorldNeedsUpdate = true;
    S0.set(0, WAIST - 0.93, 0).applyMatrix4(pel.matrix); let bend = t.pitch, turn = t.yaw;
    for (let k = 0; ; k++) { // bend and turn from the waist when a hand would be out of reach
      ch.matrix.makeRotationFromEuler(eu.set(bend, turn, t.roll, 'YXZ')).setPosition(S0); if (k === 3) break;
      const l = Math.max(0, T0.set(SH[0], SH[1] - WAIST, SH[2]).applyMatrix4(ch.matrix).distanceTo(t.gripL) - REACH_MAX), r = Math.max(0, T0.set(-SH[0], SH[1] - WAIST, SH[2]).applyMatrix4(ch.matrix).distanceTo(t.gripR) - REACH_MAX); if (l + r === 0) break;
      bend = Math.min(bend + (l + r) * 2.2, t.pitch + 0.55); turn = Math.max(t.yaw - 0.5, Math.min(t.yaw + 0.5, turn + (r - l) * 2.4));
    }
    ch.matrixWorldNeedsUpdate = true;
    S0.set(0, NECK - WAIST, -0.005).applyMatrix4(ch.matrix); hd.matrix.makeRotationFromEuler(eu.set(t.headPitch, t.headYaw, t.headRoll, 'YXZ')).setPosition(S0); hd.matrixWorldNeedsUpdate = true; this.eye.set(0, 0.15, 0.1).applyMatrix4(hd.matrix);
    for (let k = 0; k < 2; k++) {
      const s = k ? -1 : 1, grip = k ? t.gripR : t.gripL, axis = k ? t.axisR : t.axisL, pole = k ? t.elbowR : t.elbowL;
      S0.set(s * SH[0], SH[1] - WAIST, SH[2]).applyMatrix4(ch.matrix);
      // hand frame: x along the grip, z the way the forearm points, flattened a little
      X.copy(axis).normalize(); const fz = k ? t.fingersR : t.fingersL; if (fz.x || fz.y || fz.z) Z.copy(fz); else { Z.subVectors(grip, S0).normalize(); Z.y += t.handTilt; } Z.addScaledVector(X, -Z.dot(X)).normalize(); Y.crossVectors(Z, X); this._set(B.handL + k, grip, X, Y, Z);
      T0.copy(WR).applyMatrix4(b[B.handL + k].matrix); this._limb(B.armL + k, B.foreL + k, S0, T0, UPPER, FORE, pole, -1);
      const an = k ? t.ankleR : t.ankleL; S0.set(s * HIP[0], HIP[1] - 0.93, 0).applyMatrix4(pel.matrix);
      this._limb(B.thighL + k, B.shinL + k, S0, an, THIGH, SHIN, k ? t.kneeR : t.kneeL, 1);
      b[B.footL + k].matrix.makeRotationFromEuler(eu.set(k ? t.footPitchR : t.footPitchL, k ? t.footYawR : t.footYawL, 0, 'YXZ')).setPosition(an); b[B.footL + k].matrixWorldNeedsUpdate = true;
    }
  }
  /** Freeze the current pose into a plain part list (pillions, passengers): adds the skinned vertices to a mesher. */
  static bake(mesher, look, setPose, { hi = false, at = null } = {}) {
    const r = new Rider(look, hi); setPose(r.t); r.solve(); const v = new THREE.Vector3(), n = new THREE.Vector3(), mats = r.bones.map((b, i) => new THREE.Matrix4().multiplyMatrices(b.matrix, r.skeleton.boneInverses[i]));
    for (const name in r.meshes) {
      const g = r.meshes[name].geometry, a = g.attributes, p = [], q = [], base = mesher.p.length / 3, tp = new THREE.Vector3(), tn = new THREE.Vector3();
      for (let k = 0; k < a.position.count; k++) { tp.set(0, 0, 0); tn.set(0, 0, 0); for (let j = 0; j < 2; j++) { const w = a.skinWeight.array[k * 4 + j]; if (!w) continue; const M = mats[a.skinIndex.array[k * 4 + j]]; tp.addScaledVector(v.fromBufferAttribute(a.position, k).applyMatrix4(M), w); tn.addScaledVector(n.fromBufferAttribute(a.normal, k).transformDirection(M), w); } tn.normalize(); if (at) tp.applyMatrix4(at), tn.transformDirection(at); p.push(tp.x, tp.y, tp.z); q.push(tn.x, tn.y, tn.z); }
      for (const x of p) mesher.p.push(x); for (const x of q) mesher.n.push(x); for (const x of a.color.array) mesher.c.push(x); for (const x of a.uv.array) mesher.t.push(x); for (const x of g.index.array) mesher.i.push(x + base);
    }
    r.dispose();
  }
  /** Point a hand: sg +1 left, -1 right; the way the fingers point, and the way the back of the hand faces (both for the left hand, mirrored) */
  hand(sg, fx, fy, fz, bx, by, bz) { const t = this.t, f = sg > 0 ? t.fingersL : t.fingersR, a = sg > 0 ? t.axisL : t.axisR; f.set(sg * fx, fy, fz).normalize(); a.crossVectors(Y.set(sg * bx, by, bz), f).normalize(); }
  /** Back to neutral targets (for a solver that poses many people in turn) */
  reset() { const t = this.t; t.fingersL.set(0, 0, 0); t.fingersR.set(0, 0, 0); t.pitch = t.roll = t.yaw = t.headPitch = t.headRoll = t.headYaw = t.footPitchL = t.footPitchR = t.footYawL = t.footYawR = 0; t.pelvisPitch = -0.12; t.handTilt = 0.25; t.axisL.set(1, 0, 0); t.axisR.set(1, 0, 0); t.kneeL.set(0.22, 0.5, 0.85); t.kneeR.set(-0.22, 0.5, 0.85); t.elbowL.set(0.55, -0.7, -0.35); t.elbowR.set(-0.55, -0.7, -0.35); }
  /** First-person view: head and torso step aside, arms and legs stay. */
  firstPerson(on) { const m = this.meshes; if (m.person) { const g = m.person.geometry, u = g.userData, all = u.limbs + u.torso + u.head + (m.head ? 0 : u.hair); g.setDrawRange(0, on ? u.limbs : all); } if (m.head) m.head.visible = !on; if (m.coat) m.coat.visible = !on; }
  dispose() { this.skeleton.dispose(); }
}

