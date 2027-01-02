// Life beside the road. Every person has a place, a character and a manner; the nearest ones get a full body that breathes,
// shifts its weight, looks at you, talks with its hands, waves when you sound the horn, or walks along the verge.
import * as THREE from 'three';
import { Rider } from '../vehicles/rider.js';
import { createAnimal, animalsReady, setAnimalQuality } from '../vehicles/animals.js';
import { PEOPLE, hairOf, dyeable, clothesOf, setPeopleQuality } from '../vehicles/people.js';
import { CARRY } from '../props/make.js';
import { propMaterial, setPropQuality } from '../props/kit.js';
import { rng } from '../core/noise.js';

import { PHONE, RICH } from '../core/device.js';

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const POOL_PHONE = { high: 9, medium: 6, low: 4 }, POOL_PC = { high: 14, medium: 9, low: 5 }, REACH = { high: 120, medium: 90, low: 60 };
/** Who fits the part. n picks between them, so neighbours differ */
function casting(o, n) {
  if (o.who) return o.who; if (o.pose === 'pluck') return 'picker'; if (o.wear === 'sari') return ['amma', 'chechi', 'ammumma'][n % 3]; if (o.wear === 'fold') return n % 2 ? 'chettan' : 'chaya'; if (o.wear === 'trousers') return ['sir', 'student', 'kutty', 'student'][n % 4]; return o.grey || n % 2 ? 'ammavan' : 'chettan';
}
const HEIGHT = { amma: 0.94, ammumma: 0.90, chechi: 0.955, kutty: 0.96, picker: 0.92, ammavan: 0.965, chettan: 1.0, chaya: 0.98, sir: 1.02, student: 1.03 };

/** What people have with them. on: where it sits (a bone, or the left or right hand, where it stays upright); far: how near you must be to see it */
const THINGS = {
  basket: { make: () => CARRY.basket(), on: 1, at: [0, 0.16, -0.02], far: 55 }, school: { make: (i) => CARRY.school(i), on: 1, at: [0, 0.27, -0.075], far: 45 }, specs: { make: () => CARRY.specs(), on: 2, at: [0, 0.15, 0.098], far: 14 },
  bag: { make: (i) => CARRY.bag(i), on: 'L', at: [0, -0.01, 0], far: 40 }, umbrella: { make: (i) => CARRY.umbrella(i), on: 'R', at: [0, 0, 0], far: 70 }, phone: { make: () => CARRY.phone(), on: 'R', at: [0.02, 0.01, -0.01], far: 14 }, glass: { make: () => CARRY.glass(), on: 'R', at: [0, 0, 0], far: 14 },
};
const ALWAYS = { picker: ['basket'], sir: ['specs'], ammavan: ['specs'] }, BAGS = new Set(['amma', 'chechi', 'chettan', 'ammumma']);
/** What this person has in hand now: an umbrella when it rains, a phone, a glass of tea, or shopping on the way home */
function carried(p, rain) {
  const n = p.seed % 1, out = [...(ALWAYS[p.who] || [])]; if (p.who === 'student' && (p.pose === 'walk' || n > 0.5)) out.push('school'); if (p.pose === 'phone') out.push('phone');
  const free = !p.sit && (p.pose === 'walk' || p.pose === 'stand' || p.pose === 'listen'); if (free && rain > 0.15 && n < 0.85) out.push('umbrella'); else if (p.pose === 'stand' && !p.sit && n > 0.55 && p.who !== 'picker') out.push('glass'); if (p.pose === 'walk' && BAGS.has(p.who)) out.push('bag'); return out;
}

export function createCrowd(ctx, placed, grazing = []) {
  const { scene, state, camera, route, terrain, bus } = ctx, r = rng(77), all = []; let quality = ctx.quality?.name || 'high';
  placed.forEach((p, i) => all.push({ ...p, who: casting(p.o, i), pose: p.o.pose || 'stand', seed: r() * 100, sit: p.o.pose === 'sit' }));
  // more company: small groups that belong to the lived-in stretches, and people on foot along the verge
  const spot = (s, side, d) => { const q = route.pointAt(s, side * (route.halfWidthAt(s) + d)), y = Math.max(terrain.height(q.x, q.z), terrain.height(q.x + 0.2, q.z)); return { x: q.x, y, z: q.z, h: q.h }; }, flat = (s, side, d) => Math.abs(spot(s, side, d).y - route.pointAt(s, 0).y) < 0.9 && Math.abs(spot(s, side, d + 0.5).y - spot(s, side, Math.max(0.3, d - 0.5)).y) < 0.4;
  const add = (s, side, d, who, pose, turn = 0) => { if (!flat(s, side, d)) return; const p = spot(s, side, d); all.push({ x: p.x, y: p.y, z: p.z, yaw: p.h - side * Math.PI / 2 + turn, who, pose, seed: r() * 100, o: {} }); };
  for (const [s, side, list] of [[235, -1, ['chettan', 'sir']], [410, 1, ['kutty', 'chechi']], [545, -1, ['ammavan', 'chaya']], [850, 1, ['student', 'sir']], [905, -1, ['amma', 'ammumma']], [1010, 1, ['chettan', 'ammavan']], [2985, 1, ['picker', 'ammumma']], [6330, 1, ['kutty', 'student']], [6720, -1, ['sir', 'amma']]]) list.forEach((w, i) => add(s + i * 1.05, side, 1.7 + 0.25 * i, w, i ? 'talk' : 'listen', side * (i ? 1.0 : -1.0)));
  const walkers = []; for (const [s, side, who, dir] of [[150, -1, 'sir', 1], [330, 1, 'amma', -1], [480, 1, 'student', 1], [640, -1, 'chechi', 1], [780, 1, 'chettan', -1], [960, -1, 'ammavan', 1], [2900, -1, 'picker', 1], [3120, 1, 'picker', -1], [5650, 1, 'student', 1], [6380, -1, 'kutty', -1]]) { const w = { who, pose: 'walk', s, home: s, side, dir, seed: r() * 100, x: 0, y: 0, z: 0, yaw: 0, o: {}, gait: 0, pace: who === 'ammavan' ? 0.85 : 1.25 }; place(w); walkers.push(w); all.push(w); }
  function place(w) { const p = spot(w.s, w.side, 0.75), g = route.pointAt(w.s, w.side * (route.halfWidthAt(w.s) + 0.75)); w.x = p.x; w.z = p.z; w.y = Math.max(p.y, g.y - 0.12); w.yaw = p.h + (w.dir > 0 ? 0 : Math.PI); }

  const ware = propMaterial(), at = new THREE.Matrix4(), up = new THREE.Matrix4(), sized = (q) => { setPeopleQuality(q); setPropQuality(q); setAnimalQuality(q); }; let rain = 0, clothes = PEOPLE.wardrobe; sized(ctx.quality); bus?.on('quality', sized);
  const bodies = new Map(), free = new Map(); // person -> body, spare bodies by name
  let honk = 0; bus?.on('horn', (e) => { if (e.on) honk = 2.6; });
  function dress(p) { const list = free.get(p.who); let b = list?.pop(); if (!b) { b = { near: new Rider({ person: p.who, lod: 0 }, true), far: new Rider({ person: p.who, lod: 1 }, true), object: new THREE.Group() }; for (const k of ['near', 'far']) { b.object.add(b[k].root); for (const n in b[k].meshes) b[k].meshes[n].boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.35); } const [mat, dye] = dyeable(p.who); b.dye = dye; b.hair = hairOf(p.who); b.things = {}; for (const k of ['near', 'far']) if (b[k].meshes.person) b[k].meshes.person.material = mat; scene.add(b.object); } b.dye(...clothesOf(p.who, Math.floor(p.seed * 13.7))); const h = HEIGHT[p.who] * (0.985 + 0.03 * ((p.seed * 7) % 1)); b.object.scale.setScalar(h); b.object.visible = true; p.b = b; p.mood = p.mood || { look: 0, tilt: 0, wave: 0, talk: 0, shift: 0, notice: 0 }; bodies.set(p, b); }
  function undress(p) { const b = p.b; b.object.visible = false; if (!free.has(p.who)) free.set(p.who, []); free.get(p.who).push(b); p.b = null; bodies.delete(p); }

  function act(p, R, dt, d, hi) {
    const t = R.t, m = p.mood, T = time + p.seed, me = state.player, dx = me.x - p.x, dz = me.z - p.z, dist = Math.hypot(dx, dz); R.reset(); const s0 = Math.sin(T * 0.21), side = s0 > 0 ? 1 : -1, sway = ss(0.05, 0.4, Math.abs(s0)) * side; m.shift = damp(m.shift, sway, 1.5, dt);
    // attention: people glance up as something comes near, then follow it with their eyes and head
    const want = dist < 34 && state.mode !== 'menu' ? 1 : 0; m.notice = damp(m.notice, want, want ? 3.5 : 1.2, dt); const yawTo = clamp(wrap(Math.atan2(dx, dz) - p.yaw), -1.5, 1.5), idle = 0.35 * Math.sin(T * 0.33) * ss(0, 0.5, Math.sin(T * 0.17)); m.look = damp(m.look, m.notice * yawTo + (1 - m.notice) * idle, 4, dt);
    const waves = honk > 0 && dist < 38 && Math.abs(yawTo) < 1.3 && p.seed % 1 > 0.25 && !p.sit; m.wave = damp(m.wave, waves ? 1 : 0, 5, dt); const breath = Math.sin(T * 1.45), w = m.shift, hang = (q, sg, sw = 0) => { t['grip' + q].set(sg * (0.235 + 0.012 * breath) + w * 0.03, 0.80, 0.045 + sw); t['axis' + q].set(0.30, 0, -sg * 0.95); t['elbow' + q].set(sg * 0.35, -0.2, -1); };
    t.hip.set(w * 0.035, 0.921 - Math.abs(w) * 0.008, 0); t.roll = -w * 0.030; t.pelvisPitch = 0; t.pitch = 0.012 * breath + 0.015; t.yaw = m.look * 0.22; t.headYaw = m.look * 0.80; t.headPitch = 0.04 + 0.03 * Math.sin(T * 0.47) - 0.02 * m.notice; t.headRoll = 0.05 * Math.sin(T * 0.29) + w * 0.03; t.handTilt = 0;
    t.ankleL.set(0.105, 0.085, 0.02); t.ankleR.set(-0.105, 0.085, -0.015); t.footYawL = 0.18; t.footYawR = -0.2; t.kneeL.set(0.12, 0.3, 1); t.kneeR.set(-0.12, 0.3, 1); hang('L', 1); hang('R', -1);
    if (w > 0) { t.ankleR.z += 0.05 * w; t.ankleR.x -= 0.03 * w; } else { t.ankleL.z -= 0.05 * w; t.ankleL.x -= 0.03 * w; }
    // hands: where, which way the fingers point, which way the back of the hand faces (left hand; the right one mirrors it)
    let talk = 0; const G = (q, sg, x, y, z, k, f = [-0.3, 0.3, 0.9], b = [0.75, -0.6, 0.1]) => { if (k <= 0.001) return; const g = t['grip' + q], m1 = 1 - k; g.x += (sg * x - g.x) * k; g.y += (y - g.y) * k; g.z += (z - g.z) * k; R.hand(sg, f[0] * k, f[1] * k - m1, f[2] * k, b[0] * k + m1, b[1] * k, b[2] * k + 0.25 * m1); t['elbow' + q].set(sg * 0.38, -0.9, -0.45); };
    if (p.pose === 'talk') { const e = ss(-0.2, 0.5, Math.sin(T * 0.7) + 0.4 * Math.sin(T * 1.9)), u = Math.sin(T * 3.4), v = Math.sin(T * 2.1); talk = e; G('R', -1, 0.20 + 0.06 * Math.sin(T * 2.7), 1.12 + 0.07 * u, 0.32 + 0.04 * v, e, [-0.25, 0.35 + 0.25 * u, 0.9], [0.7 + 0.3 * v, -0.6, 0.1]); G('L', 1, 0.20 + 0.04 * Math.sin(T * 2.2 + 1), 1.06 + 0.05 * Math.sin(T * 2.9 + 2), 0.30, e * ss(0.2, 0.8, Math.sin(T * 0.31))); t.headPitch += 0.05 * Math.sin(T * 3.1) * e; }
    else if (p.pose === 'listen') { const e = ss(-0.7, 0, Math.sin(T * 0.13 + 2)); if (p.seed % 1 > 0.6) { G('L', 1, 0.235, 1.04, 0.045, e, [-0.55, -0.55, 0.62], [0.72, -0.1, 0.62]); t.elbowL.set(0.9, -0.2, -0.75); } else G('L', 1, 0.045, 0.93, 0.205, e, [-0.8, -0.6, 0.12], [0.15, 0.1, 1]); if (p.seed % 1 <= 0.6) G('R', -1, 0.035, 0.915, 0.235, e, [-0.8, -0.6, 0.12], [0.15, 0.1, 1]); t.headPitch += 0.05 * ss(0.6, 1, Math.sin(T * 0.9)) * Math.sin(T * 6); }
    else if (p.pose === 'phone') { G('R', -1, 0.125, 1.50, 0.075, 1, [-0.05, 0.95, -0.25], [1, 0, 0.15]); t.elbowR.set(-0.7, -0.8, 0.1); t.headRoll -= 0.09; talk = ss(0.1, 0.6, Math.sin(T * 0.8)); }
    else if (p.pose === 'pluck') { const a = Math.sin(T * 3.2), c = Math.cos(T * 3.2); t.pitch = 0.42; t.hip.z -= 0.05; t.headPitch = -0.10 + (1 - m.notice) * 0.25; G('L', 1, 0.16, 0.95 + 0.06 * a, 0.50 + 0.04 * c, 1, [-0.2, -0.5, 0.8], [0.3, 0.8, 0.5]); G('R', -1, 0.16, 0.95 - 0.06 * a, 0.50 - 0.04 * c, 1, [-0.2, -0.5, 0.8], [0.3, 0.8, 0.5]); }
    else if (p.pose === 'shout') { const e = ss(-0.3, 0.3, Math.sin(T * 0.6)); G('L', 1, 0.085, 1.47, 0.17, e, [-0.25, 0.9, 0.3], [1, 0, -0.1]); G('R', -1, 0.085, 1.47, 0.17, e, [-0.25, 0.9, 0.3], [1, 0, -0.1]); t.pitch -= 0.08 * e; t.headPitch -= 0.16 * e; talk = e; }
    if (p.sit) { t.hip.set(0, 0.56, 0); t.roll = 0; t.pitch = 0.10 + 0.012 * breath; for (const [q, sg] of [['L', 1], ['R', -1]]) { t['ankle' + q].set(sg * 0.13, 0.09, 0.42 + 0.04 * (sg * w)); t['knee' + q].set(sg * 0.25, 1, 0.3); t['grip' + q].set(sg * 0.12, 0.70, 0.34); R.hand(sg, -0.2, -0.25, 1, 0.1, 1, 0.25); t['elbow' + q].set(sg * 0.7, -0.7, -0.3); } }
    if (p.pose === 'walk') { const c = p.gait * 2 * Math.PI, step = 0.31 * clamp(p.pace, 0.7, 1.4); t.hip.set(0.018 * Math.sin(c), 0.899 + 0.021 * Math.cos(2 * c - 3.77), 0); t.pitch = 0.045; t.roll = 0.02 * Math.sin(c); t.yaw = 0.07 * Math.sin(c + 1.57) + m.look * 0.12; for (const [q, sg, o] of [['L', 1, 0], ['R', -1, 0.5]]) { const f = (p.gait + o) % 1; let z, y = 0, a; if (f < 0.6) { z = step * (1 - 2 * f / 0.6); a = f < 0.1 ? -0.25 * (1 - f / 0.1) : 0.65 * ss(0.38, 0.6, f); y = 0.10 * ss(0.36, 0.6, f); } else { const g = (f - 0.6) / 0.4; z = step * (-1 + 2 * (g - Math.sin(g * 6.283) / 6.283 * 0.5)); y = 0.10 * (1 - g) + 0.085 * Math.sin(Math.PI * g); a = 0.65 * (1 - g) ** 1.3 - 0.25 * g * g; } t['ankle' + q].set(sg * 0.085, 0.085 + y, z); t['footPitch' + q] = a; t['footYaw' + q] = sg * 0.08; hang(q, sg, 0.02 - z * 0.62); t['grip' + q].y += 0.05 * Math.abs(z / step); } }
    const has = p.has || []; p.sip = 0; if (has.includes('umbrella')) { G('R', -1, 0.17, 1.13, 0.20, 1, [-0.35, 0.15, 0.9], [0.9, -0.2, 0.35]); t.elbowR.set(-0.6, -0.9, -0.3); }
    else if (has.includes('glass')) { const e = p.sip = ss(0.86, 0.97, Math.sin(T * 0.37)); G('R', -1, 0.15 - 0.10 * e, 1.13 + 0.325 * e, 0.25 - 0.085 * e, 1, [-0.45, 0.15 + 0.3 * e, 0.85], [0.85, -0.15, 0.4]); t.headPitch -= 0.12 * e; }
    else if (p.pose === 'stand' && !p.sit) { const e = ss(0.93, 0.985, Math.sin(T * 0.23 + 1)); if (e > 0) G('R', -1, 0.075, 1.63, 0.145, e, [-0.95, 0.15, 0.1], [0.1, 0.95, 0.3]); } // a hand up against the sun
    if (m.wave > 0.01 && !has.includes('umbrella')) { G('R', -1, 0.33 + 0.07 * Math.sin(T * 9.5), 1.60, 0.16, m.wave, [0.25 * Math.sin(T * 9.5), 1, 0.05], [0.1, 0.05, -1]); t.elbowR.set(-0.9, -0.5, -0.1); talk = Math.max(talk, 0.5 * m.wave); }
    m.talk = damp(m.talk, talk * (0.35 + 0.65 * Math.abs(Math.sin(T * 9.1) * Math.sin(T * 5.3 + 1))), 18, dt); if (R.face) { const bl = (T * 0.27 + p.seed) % 1; R.face[0] = bl < 0.045 ? Math.sin(bl / 0.045 * Math.PI) : 0; R.face[1] = m.talk; }
    R.solve();
  }
  /** Put what they carry where the pose has just left their hands, back and face */
  function hold(p, b, R, d) {
    const low = quality === 'low', has = p.has ||= carried(p, rain); for (const k in b.things) if (!has.includes(k)) b.things[k].visible = false;
    for (const k of has) { const w = THINGS[k], on = d < w.far * (low ? 0.5 : 1) && !(low && w.far < 20); let m = b.things[k]; if (!on) { if (m) m.visible = false; continue; } if (!m) { m = b.things[k] = new THREE.Mesh(w.make(Math.floor(p.seed * 3.1)), ware); m.matrixAutoUpdate = false; m.receiveShadow = true; b.object.add(m); } m.visible = true; m.castShadow = !low && d < 22 && w.far > 20;
      if (typeof w.on === 'number') m.matrix.copy(R.bones[w.on].matrix).multiply(at.makeTranslation(...w.at)); else { const g = R.t['grip' + w.on], T = time + p.seed, walk = p.pose === 'walk' ? Math.sin(p.gait * 6.283) : 0; up.makeRotationFromEuler(lean.set(k === 'bag' ? 0.16 * walk : k === 'umbrella' ? 0.1 + 0.03 * Math.sin(T * 1.3) : k === 'glass' ? -0.7 * (p.sip || 0) : 0, k === 'bag' ? Math.PI / 2 : 0, k === 'umbrella' ? -0.14 + 0.03 * Math.sin(T * 1.7) : 0)); m.matrix.makeTranslation(g.x + w.at[0], g.y + w.at[1], g.z + w.at[2]).multiply(up); } m.matrixWorldNeedsUpdate = true; }
  }
  const lean = new THREE.Euler(), tmp = new THREE.Vector3(), order = []; let time = 0, scan = 0;
  function update(dt) {
    dt = Math.min(dt, 0.1); time += dt; honk = Math.max(0, honk - dt); quality = ctx.quality?.name || quality; const cx = camera.position.x, cz = camera.position.z, reach = REACH[quality] || 90;
    for (const w of walkers) { if (dt > 0) { w.s += w.dir * w.pace * dt; w.gait = (w.gait + w.pace * dt / (1.24 * clamp(w.pace, 0.7, 1.4))) % 1; if (Math.abs(w.s - w.home) > 70 || !flat(w.s + w.dir * 1.5, w.side, 0.75)) w.dir = w.s > w.home ? -1 : 1; } if (Math.abs(w.x - cx) + Math.abs(w.z - cz) < 260) { const y = w.yaw; place(w); w.yaw = y + wrap(w.yaw - y) * (1 - Math.exp(-dt * 3)); } }
    // cattle, goats, the village dog and the elephants at the forest edge
    if (animalsReady()) for (const q of grazing) { const d = Math.hypot(q.x - cx, q.z - cz), on = d < reach * 1.7; if (!on) { if (q.m) q.m.object.visible = false; continue; } if (!q.m) { q.m = createAnimal(q.species, q.i); q.m.object.position.set(q.x, q.y, q.z); q.m.object.rotation.y = q.yaw; q.m.object.scale.setScalar(q.scale); scene.add(q.m.object); q.vs = { speed: 0, gait: 0, look: 0, act: q.species === 'elephant' || q.species === 'dog' ? 'walk' : 'edge', call: 0 }; } q.m.object.visible = true; const a = wrap(Math.atan2(state.player.x - q.x, state.player.z - q.z) - q.yaw); q.vs.look = d < 40 && Math.abs(a) < 1.9 ? clamp(a, -1, 1) : 0; if (d < 80 || (q.skip = !q.skip)) q.m.update(d < 80 ? dt : dt * 2, q.vs, camera.position); }
    if ((scan -= dt) <= 0) { scan = 0.35; const wet = state.env?.rain || 0; if (wet > 0.15 !== rain > 0.15) for (const p of all) p.has = null; rain = wet; if (clothes !== PEOPLE.wardrobe) { clothes = PEOPLE.wardrobe; for (const p of [...bodies.keys()]) undress(p); } order.length = 0; for (const p of all) { p.d = Math.hypot(p.x - cx, p.z - cz); if (p.d < reach) order.push(p); } order.sort((a, b) => a.d - b.d); order.length = Math.min(order.length, (PHONE && !RICH.ultra ? POOL_PHONE : POOL_PC)[quality] || 9); for (const p of [...bodies.keys()]) if (!order.includes(p)) undress(p); for (const p of order) if (!p.b) dress(p); }
    for (const [p, b] of bodies) { const d = Math.hypot(p.x - cx, p.z - cz), hi = d < (PHONE && !RICH.ultra ? 7 : 20) && quality !== 'low', R = hi ? b.near : b.far; b.near.root.visible = hi; b.far.root.visible = !hi; if (b.hair && !hi) { const g = d < (quality === 'low' ? 9 : 25) ? b.hair.full : b.hair.plain, m = b.far.meshes.person; if (m.geometry !== g) m.geometry = g; } b.object.position.set(p.x, p.y, p.z); b.object.rotation.y = p.yaw; if (d < 60 || (p.skip = !p.skip)) { act(p, R, dt, d, hi); hold(p, b, R, d); } }
  }
  return { update, all, get active() { return bodies.size; } };
}
