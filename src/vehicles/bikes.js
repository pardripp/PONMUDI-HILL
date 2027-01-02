// Two-wheelers in motion: lean about the tyre contact, suspension, steering, falling over, and the rider who goes along.
//
//   object (placed by the sim)
//     tilt   leans the whole machine about the ground line
//       body   springs: heave and pitch;  > swing arm, head tube > steer > sliding fork legs > front wheel
//       rear wheel (stays on the road)
//       rider  skinned body, solved after the machine has moved
import * as THREE from 'three';
import { materials, ownCoat } from './materials.js';
import { LOOKS, varied, signals } from './vary.js';
import { bullet, commuter, scooter } from './bikemodels.js';
import { Rider } from './rider.js';
import { PEOPLE, personParts, bakePeople, windy } from './people.js';
import { SWEEP } from './art.js';
import { Mesher, rod, detail, append } from './parts.js';
import { Spring, Lamp, clamp, lerp, ease, follow, wobble } from './anim.js';

const V = (a) => new THREE.Vector3(...a);
const RIDERS = [
  { helmet: '#8f2a1f', stripe: '#d9cdb2', cloth: 0, pants: '#33465f', shoes: '#4a3020', split: 1 },
  { helmet: '#2f4a5f', stripe: '#d98f2f', cloth: 1, pants: '#4a4438', shoes: '#2f2a28', split: 1 },
  { helmet: '#d0d2cf', stripe: '#b8402c', cloth: 2, pants: '#3a4a60', shoes: '#5a4030', split: 1 },
];
const COMMUTERS = [
  { color: '#22252b', stripe: '#b3271f', stripe2: '#c9ccd0', plate: 's3' }, { color: '#7a1a1c', stripe: '#d6b25a', stripe2: '#26272a', plate: 's0' }, { color: '#1f3f6b', stripe: '#c4c9cf', stripe2: '#d8772a', plate: 's4' }, { color: '#3b4a3d', stripe: '#c9a64a', stripe2: '#dcdcd4', plate: 's6' }, { color: '#5e6267', stripe: '#b3471f', stripe2: '#22252b', plate: 's7' },
];
const TRAFFIC_RIDERS = [
  { helmet: '#26282b', shirt: '#c9c4b2', pants: '#3a3f4a' }, { helmet: '#8b2320', shirt: '#4e7a94', mundu: true, sleeve: 1.13 }, { shirt: '#b9794a', pants: '#39414f' }, { helmet: '#2f5a7a', shirt: '#7c8f5a', pants: '#5a5142' }, { helmet: '#c9c9c2', shirt: '#8a4a55', mundu: true, sleeve: 1.13 }, { helmet: '#3c3f42', shirt: '#d8d5c8', pants: '#2d3444' },
];
const PILLIONS = [{ shirt: '#8a2f4a', pants: '#d6c9a6', hair: '#1f1714', bun: true, moustache: false, skin: '#96633f' }, { helmet: '#5a5d60', shirt: '#4f6b8a', pants: '#3a3a40' }, { shirt: '#c98f35', pants: '#2f4a44', bun: true, moustache: false }];

const models = new Map();
/** Merged geometries of one variant, moved into the space of the group that carries them (cached). */
function model(key, make) {
  if (models.has(key)) return models.get(key); const m = make(), g = m.geo, inv = new THREE.Matrix4().makeRotationX(-g.rake).setPosition(...g.A).invert(), o = { ...g, seat: m.seat, artMat: m.artMat, g: {} };
  const put = (name, mesher, mat) => { if (!mesher.p.length) return; const q = mesher.build(); if (mat) q.applyMatrix4(mat); o.g[name] = q; }, back = (p) => new THREE.Matrix4().makeTranslation(-p[0], -p[1], -p[2]);
  put('body', m.body); put('art', m.art); put('tail', m.tail); put('amberR', m.amberR); put('tailHalo', m.tailHalo); put('swing', m.swing, back(g.swing)); for (const n of ['fork', 'lower', 'forkArt', 'head', 'amberF', 'headHalo']) put(n, m[n], inv);
  put('wf', m.wf); put('wr', m.wr); o.inv = inv; if (m.after) m.after(o); const nd = new Mesher(); nd.ink('#e8542c', 'plastic').add(rod([-0.2, 0, 0], [0.8, 0, 0], 0.028, 4, 0.012)); o.g.needle = nd.build(); models.set(key, o); return o;
}

const v = new THREE.Vector3(), v2 = new THREE.Vector3(), M = new THREE.Matrix4();
const swing = (p, a) => { const c = Math.cos(a), s = Math.sin(a), x = p.x * c - p.y * s; p.y = p.x * s + p.y * c; p.x = x; return p; }; // turn about the travel axis

const pillionPose = (t) => { t.hip.set(0, 0.965, -0.56); t.pitch = 0.06; t.headYaw = 0.35; for (const s of [1, -1]) { const q = s > 0 ? 'L' : 'R'; t['grip' + q].set(s * 0.13, 1.06, -0.24); t['ankle' + q].set(s * 0.19, 0.47, -0.44); t['knee' + q].set(s * 0.45, 0.4, 0.8); } t.axisL.set(1, 0, 0); t.axisR.set(1, 0, 0); }, pillions = new Map();
export function createBike(kind, { player = false, seed = 1, ctx = null } = {}) {
  let m, look, lite = false, own = null, lib = materials();
  if (kind === 'bullet') { m = model('bullet', bullet); look = RIDERS[0]; } else if (kind === 'splendor') { m = model('splendor', () => commuter({ hi: true })); look = RIDERS[1]; } else if (kind === 'scooty') { m = model('scooty', () => scooter({})); look = RIDERS[2]; } else {
    lite = true; own = ownCoat(); lib = { ...lib, uber: own.material }; const scoot = seed % 13 > 6, c = seed % COMMUTERS.length, pil = !scoot && seed % 3 === 0 ? (seed / 3 | 0) % PILLIONS.length : -1; look = TRAFFIC_RIDERS[(seed * 7 + 1) % TRAFFIC_RIDERS.length];
    m = model(scoot ? 'scooter' : `bike${c}/${pil}`, () => detail(0.5, () => { const k = scoot ? scooter({ color: 'tint', hi: false }) : commuter({ ...COMMUTERS[c], color: 'tint', hi: false, guard: pil >= 0 }); append(k.body, k.swing); k.swing = new Mesher(); append(k.fork, k.lower); k.lower = new Mesher(); const am = k.amberR; for (let i = 0; i < am.c.length; i += 3) { am.c[i] = 0.45; am.c[i + 1] = 0.12; am.c[i + 2] = 0.01; } append(k.body, am); k.amberR = new Mesher(); k.forkArt = new Mesher(); if (pil >= 0 && !PEOPLE.ready) Rider.bake(k.body, PILLIONS[pil], pillionPose); return k; }));
  }
  let pilGeo = null; if (lite && PEOPLE.ready && seed % 3 === 0 && seed % 13 <= 6) { const w = ['amma', 'chechi', 'kutty', 'sir'][(seed / 3 | 0) % 4]; pilGeo = pillions.get(w); if (!pilGeo) pillions.set(w, pilGeo = bakePeople([{ person: w, lod: 1, pose: (t) => { pillionPose(t); t.axisL.set(0.24, 0, -0.97); t.axisR.set(0.24, 0, 0.97); } }])); }
  const object = new THREE.Group(), tilt = new THREE.Group(), body = new THREE.Group(), pivot = new THREE.Group(), steer = new THREE.Group(), slide = new THREE.Group(), arm = new THREE.Group();
  object.add(tilt); tilt.add(body); body.add(pivot, arm); pivot.add(steer); steer.add(slide); pivot.position.set(...m.A); pivot.rotation.x = -m.rake; arm.position.set(...m.swing);
  const mesh = (g, mat, parent, shadow = true) => { if (!g) return null; const o = new THREE.Mesh(g, mat); o.castShadow = shadow; o.receiveShadow = true; parent.add(o); return o; }, G = m.g;
  if (pilGeo) mesh(pilGeo, PEOPLE.crowd, body); mesh(G.body, lib.uber, body); mesh(G.art, m.artMat, body, false); mesh(G.swing, lib.uber, arm, !lite); mesh(G.fork, lib.uber, steer); mesh(G.forkArt, m.artMat, steer, false); mesh(G.lower, lib.uber, slide, !lite);
  const wf = mesh(G.wf, lib.uber, slide), wr = mesh(G.wr, lib.uber, tilt); wf.position.set(0, m.R, m.zf).applyMatrix4(m.inv); wf.userData.wheel = wr.userData.wheel = 1; wf.rotation.order = 'YXZ'; const spinF = new THREE.Group(); slide.add(spinF); spinF.position.copy(wf.position); spinF.rotation.x = m.rake; wf.position.set(0, 0, 0); spinF.add(wf); wr.position.set(0, m.R, m.zr);
  const lampH = new Lamp('head', G.head, G.headHalo, steer), lampT = new Lamp('tail', G.tail, G.tailHalo, body), lampA = lite ? null : [new Lamp('amber', G.amberF, null, steer), new Lamp('amber', G.amberR, null, body)];
  let needle = null; if (!lite) { const d = m.needle, hub = new THREE.Group(); hub.matrixAutoUpdate = false; hub.matrix.makeBasis(new THREE.Vector3(-1, 0, 0), V(d.up), V(d.n)).setPosition(d.c[0] + d.n[0] * 0.004, d.c[1] + d.n[1] * 0.004, d.c[2] + d.n[2] * 0.004).premultiply(m.inv); hub.matrix.scale(v.set(d.r, d.r, d.r * 0.5)); steer.add(hub); needle = mesh(G.needle, lib.uber, hub, false); }
  const rider = new Rider({ ...look, person: kind === 'bullet' ? 'rider1' : kind === 'splendor' ? 'rider2' : seed % 2 ? 'rider1' : 'rider2' }, !lite); object.add(rider.root); const t = rider.t, S = m.seat; let air = null; if (player && rider.meshes.person) { const [own, w] = windy(rider.meshes.person.material); own.name = rider.meshes.person.material.name; rider.meshes.person.material = own; air = w; }

  const grip = V(S.grip).applyMatrix4(m.inv), axis = V(S.grip).sub(V(S.grip2)).normalize(), rot = new THREE.Matrix4().makeRotationX(m.rake); axis.applyMatrix4(rot);
  const gripR = grip.clone().setX(-grip.x), axisR = axis.clone().setX(-axis.x).negate(); // both axes point to the left
  const fp = S.footPitch, ankle = new THREE.Vector3(S.peg[0], S.peg[1] + 0.09, S.peg[2] - 0.1), hip = V(S.hip);
  const eyeRest = new THREE.Vector3(0, S.hip[1] + 0.59, S.hip[2] + 0.01);

  // state
  const heave = new Spring(2.1, 0.32), pitch = new Spring(1.7, 0.42), torso = new Spring(1.5, 0.75), hop = new Spring(2.6, 0.4), side = new Spring(1.6, 0.7), look1 = new Spring(1.3, 0.85); let leanV = 0, steerV = 0, foot = 0, tuck = 0, sit = 0, fall = 0, fallDir = 1, time = (seed * 1.37) % 9, blink = 0, wasCrashed = false;
  const anchors = { cab: eyeRest.clone(), exhaust: [V(m.exhaust)], headlights: [V(m.lampF)], tails: [V(m.lampR)] }, rest = { e: V(m.exhaust), h: V(m.lampF), t: V(m.lampR) };

  const signal = lite ? signals({ head: m.lampF, tail: m.lampR }, { wid: 0.52 }, body) : null;
  function update(dt, vs) {
    if (!(dt > 0)) dt = 0; dt = Math.min(dt, 0.1); time += dt; const sp = vs.speed || 0, as = Math.abs(sp), bump = clamp(vs.bump || 0, -40, 40), k = (n) => 1 - Math.exp(-n * dt);
    // fall over and get up again
    if (vs.crashed && !wasCrashed) fallDir = (vs.lean || 0) < -0.02 ? -1 : (vs.lean || 0) > 0.02 ? 1 : (vs.steer || 0) < 0 ? -1 : 1; wasCrashed = !!vs.crashed; if (vs.crashed && Math.abs(vs.lean || 0) > 0.6) fallDir = Math.sign(vs.lean); fall = clamp(fall + (vs.crashed ? dt / 0.55 : -dt / 0.8)); const c = vs.crashed ? 1 - (1 - fall) * (1 - fall) * (1 + 1.2 * fall) : ease(fall);
    leanV += ((vs.lean || 0) - leanV) * k(20); steerV += (clamp(vs.steer || 0, -1, 1) - steerV) * k(14);
    foot = follow(foot, as < 0.9 && !vs.crashed ? 1 : 0, as < 0.9 ? 5 : 9, dt); tuck = follow(tuck, clamp(vs.throttle || 0) * clamp(as / 14), 2.2, dt); sit = follow(sit, clamp(vs.brake || 0) * clamp(as / 5), 5, dt);
    const lean = lerp(leanV * 0.98 + foot * 0.08, fallDir * 1.24, c), crown = m.wf * 0.45;
    tilt.rotation.z = -lean; tilt.position.y = crown * (1 - Math.cos(lean)) + 0.06 * c * c; tilt.position.x = 0;
    // springs
    const idle = m.shake * 0.0011 * (1 - clamp(as / 12) * 0.6), rev = 60 + 90 * (vs.rpm || 0), buzz = Math.sin(time * rev) * idle * (1 - c);
    const h = clamp(heave.step(-0.012 * clamp(as / 20), dt, -bump * 0.55), -0.05, 0.045), p = clamp(pitch.step(clamp(-(vs.accLon || 0) * 0.0062, -0.045, 0.06), dt, bump * 0.12), -0.07, 0.08);
    body.position.set(buzz * 0.5, h + buzz, 0); body.rotation.x = p; arm.rotation.x = clamp(-(h - p * m.zr) / 0.42, -0.2, 0.2); slide.position.y = -(h - p * m.zf) / Math.cos(m.rake);
    // steering: big at walking pace, tiny when fast (the bike turns by leaning)
    const st = steerV * lerp(0.4, 0.06, clamp(as / 9)) + (vs.slip || 0) * -clamp(leanV * 4, -1, 1) * 0.08 + c * fallDir * 0.45; steer.rotation.y = st; const wa = vs.wheelAngle || 0; wf.rotation.x = wa % (Math.PI * 2); wr.rotation.x = wa % (Math.PI * 2);
    // lamps
    lampH.set(vs.headlights ? 0.85 : 0.22 * (lite ? 0 : 1), dt); signal?.(vs.indicate || 0, time); lampT.set(vs.brake > 0.08 ? 1 : vs.headlights ? 0.4 : lite ? 0 : 0.12, dt); if (lampA) { blink = vs.indicate || vs.crashed ? (blink + dt) % 0.72 : 0; const on = (vs.indicate || vs.crashed) && blink < 0.38 ? 1 : 0; lampA[0].set(on, dt); lampA[1].set(on, dt); }
    if (needle) needle.rotation.z = -(SWEEP.from + (SWEEP.to - SWEEP.from) * clamp(as * 3.6 / (kind === 'bullet' ? 120 : 100)) + buzz * 900) * Math.PI / 180;

    // ---- rider, solved in "upright" space: tilt space while riding, turning to world-up as he comes off
    const rr = lean * c; rider.root.rotation.z = -(lean - rr); rider.root.position.copy(tilt.position).multiplyScalar(1 - c); object.updateMatrix(); body.updateMatrix(); pivot.updateMatrix(); steer.updateMatrix();
    if (air) { air.x = follow(air.x, clamp(as / 20) * (1 - c), 3, dt); air.y = (air.y + dt * (9 + as * 1.4)) % (Math.PI * 200); }
    const wave = wobble(time * 1.3), wind = clamp(as / 24), by = clamp(hop.step(0, dt, -bump * 0.7), -0.05, 0.07), into = side.step(leanV, dt), gaze = look1.step(clamp(leanV * 0.75 + steerV * 0.45, -0.7, 0.7), dt);
    t.hip.copy(hip); t.hip.x += into * 0.05 + 0.035 * foot; t.hip.y += h + by * 0.7 - 0.03 * foot; t.hip.z += -0.045 * tuck + 0.03 * sit + p * 0.3; swing(t.hip, -rr);
    t.pitch = torso.step(S.pitch + 0.2 * tuck - 0.13 * sit + 0.05 * wind, dt) + by * 0.6 + 0.008 * wave; t.yaw = st * 0.35 + into * 0.12; t.roll = -into * 0.16 + 0.006 * wobble(time, 4); t.pelvisPitch = -0.16 + t.pitch * 0.35;
    t.headYaw = gaze; t.headPitch = 0.1 + tuck * 0.06 - sit * 0.03 + by * 1.2 + 0.01 * wave * (1 + wind); t.headRoll = into * 0.45;
    M.multiplyMatrices(body.matrix, pivot.matrix).multiply(steer.matrix); swing(t.gripL.copy(grip).applyMatrix4(M), -rr); swing(t.gripR.copy(gripR).applyMatrix4(M), -rr); swing(t.axisL.copy(axis).transformDirection(M), -rr); swing(t.axisR.copy(axisR).transformDirection(M), -rr); t.handTilt = S.tilt;
    swing(t.ankleL.copy(ankle).applyMatrix4(body.matrix), -rr); v.copy(ankle).setX(-ankle.x).applyMatrix4(body.matrix); swing(t.ankleR.copy(v), -rr); t.footPitchL = t.footPitchR = fp + sit * 0.08; t.footYawL = 0.1; t.footYawR = -0.1;
    t.kneeL.set(0.16 + Math.max(0, into) * 1.1, 0.5, 0.85); t.kneeR.set(-0.16 + Math.min(0, into) * 1.1, 0.5, 0.85); t.elbowL.set(0.62, -0.62, -0.35); t.elbowR.set(-0.62, -0.62, -0.35);
    if (foot > 0.002) { const f = ease(foot) * (1 - c); v.set(0.27, 0.135, S.hip[2] + 0.12); swing(v, lean); v.y += 0.12 * Math.sin(f * Math.PI); t.ankleL.lerp(v, f); t.footPitchL = lerp(t.footPitchL, 0.5, f); // up on the ball of the foot
      t.footYawL = 0.1 + 0.25 * f; t.kneeL.x += 0.35 * f; }
    if (c > 0.002) pose(c, fallDir, time); rider.solve();
    if (!lite) rider.firstPerson(inHead(ctx, object, rider, vs, c));
    // lamps and exhaust anchors lean with the machine; `cab` stays upright because the camera adds the lean itself
    swing(anchors.exhaust[0].copy(rest.e), -lean); swing(anchors.headlights[0].copy(rest.h), -lean); swing(anchors.tails[0].copy(rest.t), -lean);
  }
  /** Sitting on the road beside the bike, propped on one hand. d = side the bike fell to. */
  function pose(c, d, time) {
    const up = Math.sin(c * Math.PI) * 0.25, mix = (a, x, y, z) => a.lerp(v2.set(x, y, z), c); mix(t.hip, d * 1.2, 0.15 + up, -0.55); t.pitch = lerp(t.pitch, -0.22, c); t.pelvisPitch = lerp(t.pelvisPitch, -0.35, c); t.roll = lerp(t.roll, -d * 0.08, c); t.yaw = lerp(t.yaw, d * 0.25, c); t.headPitch = lerp(t.headPitch, 0.28 + 0.04 * Math.sin(time * 2), c); t.headYaw = lerp(t.headYaw, -d * 0.5, c); t.headRoll = lerp(t.headRoll, 0, c);
    mix(t.gripL, d * 1.2 + 0.36, 0.055 + up, -0.86); mix(t.gripR, d * 1.2 - 0.2, 0.52 + up, -0.08); mix(t.ankleL, d * 1.2 + 0.22, 0.09 + up * 0.5, 0.02); mix(t.ankleR, d * 1.2 - 0.14, 0.09 + up * 0.5, -0.12); t.footPitchL = lerp(t.footPitchL, -0.25, c); t.footPitchR = lerp(t.footPitchR, -0.05, c); mix(t.kneeL, 0.3, 0.9, 0.2); mix(t.kneeR, -0.2, 0.95, 0.2); mix(t.elbowL, 0.5, 0.1, -0.7);
  }
  update(1 / 60, IDLE); torso.x = S.pitch;
  const suit = lite && rider.meshes.person, full = suit && suit.geometry, plain = suit && personParts({ person: suit.material.name.replace('person-', ''), lod: 2, helmet: !!look.helmet }, false)[0].geo;
  /** Far away the rider is the simple figure too */
  const riderDetail = suit ? (far) => { suit.geometry = far ? plain : full; } : null;
  const vary = own ? varied(LOOKS[seed % 13 > 6 ? 'scooter' : 'bike'], own) : null;
  return { object, anchors, update, rider, tilt, riderDetail, vary, dispose() { own?.drop(); rider.dispose(); object.clear(); } };
}
const IDLE = { speed: 0 };
const w0 = new THREE.Vector3();
/** True while the camera sits in this person's head: his own head and collar must not block the view. */
export function inHead(ctx, object, rider, vs, c = 0) { if (c > 0.3) return false; if (vs.cab) return true; const cam = ctx?.camera; if (!cam) return false; w0.copy(rider.eye).applyMatrix4(rider.root.matrixWorld); return w0.distanceToSquared(cam.position) < 0.25; }
