// Wild animals. Every so often something walks out of the trees ahead of you, stands in the road for a few
// seconds while the traffic queues up on both sides, and wanders off again.
//
//   - they step out well ahead, so there is always time to brake
//   - big ones (elephant, gaur, cattle) are solid and in no hurry; the rest run if you come too close, so nothing is ever hurt
//   - sounding the horn hurries cattle and deer along. Elephants take it badly and stay longer
import { rng, clamp, damp, angDiff } from '../core/noise.js';
import { barrierAt } from '../world/barriers.js';
import { ZONES } from '../core/route.js';
import { RARE, RARE_CHANCE } from '../explore/rare.js';

/** n = how many, walk/run in m/s, gap = metres between them, solid = stops a bus, hold = seconds they stay once you are waiting */
export const SPECIES = {
  elephant: { name: 'Elephant',     mal: 'ആന',     n: [2, 3], walk: 2.1, run: 3.4, gap: 4.6, solid: true, hold: 2.2, len: 3.9, wid: 1.7, mass: 4000, step: 0.625, calf: true, line: 'Give them room. No horn!' },
  tiger:    { name: 'Tiger',        mal: 'കടുവ',   n: [1, 1], walk: 1.7, run: 10,  gap: 0,   hold: 4.2, len: 2.3, wid: 0.6, line: 'Stay in your seat' },
  gaur:     { name: 'Gaur',         mal: 'കാട്ടുപോത്ത്', n: [2, 2], walk: 1.6, run: 5, gap: 3.4, solid: true, hold: 2.2, len: 2.7, wid: 0.95, mass: 900, step: 0.44, line: 'Heavier than your car' },
  deer:     { name: 'Spotted deer', mal: 'പുള്ളിമാൻ', n: [3, 4], walk: 2.0, run: 9, gap: 1.7, hold: 3.2, len: 1.5, wid: 0.45, line: 'Where there is one, there are more' },
  boar:     { name: 'Wild boar',    mal: 'കാട്ടുപന്നി', n: [3, 4], walk: 2.2, run: 7, gap: 1.3, hold: 3.0, len: 1.3, wid: 0.45, line: 'Family crossing' },
  peacock:  { name: 'Peacock',      mal: 'മയിൽ',   n: [1, 2], walk: 1.2, run: 6,  gap: 2.6, hold: 4.2, len: 1.0, wid: 0.5, line: 'Wait for the show' },
  tahr:     { name: 'Nilgiri tahr', mal: 'വരയാട്', n: [3, 4], walk: 1.8, run: 8,  gap: 1.6, hold: 3.2, len: 1.4, wid: 0.45, line: 'Only found in these hills' },
  cow:      { name: 'Cow',          mal: 'പശു',    n: [1, 2], walk: 1.5, run: 2.4, gap: 2.6, solid: true, hold: 2.0, len: 2.2, wid: 0.75, mass: 450, line: 'Owns the road' },
};
const HOMES = { highway: ['cow', 'peacock'], village: ['cow'], river: ['peacock', 'boar'], forest: ['elephant', 'deer', 'boar', 'elephant', 'tiger'], tea: ['gaur', 'elephant', 'deer', 'tiger'], mist: ['elephant', 'gaur', 'boar'], pine: ['deer', 'tiger', 'gaur'], grassland: ['tahr', 'gaur', 'tiger'], summit: ['tahr'] };
const MAX = 4;

export function createWildlife(road, traffic, { state, bus, seed = 11 }) {
  const { route } = road, rand = rng(seed), me = traffic.me, tmp = {}, q = {}, met = {};
  const list = state.animals = Array.from({ length: MAX }, (_, id) => ({ id, active: false, species: null, solid: false, s: 0, off: 0, x: 0, y: 0, z: 0, h: 0, heading: 0, hl: 1, hw: 0.4, mass: 500, dir: 1, speed: 0, lat: 0, knock: 0, calm: 9, act: 'walk', gait: 0, look: 0, scale: 1, wait: 0, aim: 0, px: 0, pz: 0, ph: 0, call: 0 }));
  const zoneAt = (s) => { let z = ZONES[0].id; for (const o of ZONES) if (s >= o.from) z = o.id; return z; };

  // What the traffic sees: one closed gate across the whole road while anything is on it
  const gate = { wild: true, active: false, id: -2, s: 0, off: 0, x: 1e6, y: 0, z: 1e6, h: 0, hl: 3, hw: 6, len: 6, wid: 12, dir: 1, speed: 0, sdot: 0, still: 0, lo: -9, hi: 9 };
  traffic.addExtra(gate);

  // Places to walk out: no wall on the side they come from, not in a hairpin, not on the bridge
  const open = [new Uint8Array(route.length + 1), new Uint8Array(route.length + 1)];
  for (const j of [0, 1]) for (let s = 60; s < route.finishS - 60; s++) {
    let ok = !route.pinAt(s) && !route.onBridge(s, 25); for (let d = -7; ok && d <= 7; d += 1) if (barrierAt(s + d, j ? 1 : -1, tmp)) ok = false; open[j][s] = ok ? 1 : 0;
  }

  let ev = null, wait = 24, lastKind = null;
  function begin(kind, s, from, to, rare = null) {
    const S = SPECIES[kind], usual = Math.min(MAX, S.n[0] + Math.floor(rand() * (S.n[1] - S.n[0] + 1))), n = rare ? rare.n : usual; ev = { kind, S, rare, s, from, to, t: 0, near: 0, state: 'edge', n, hold: S.hold, told: false, spread: (n - 1) * S.gap / 2, honked: false };
    gate.s = s; gate.hl = ev.spread * 0.6 + S.len * 0.5 + 0.8; gate.hw = route.halfWidthAt(s) + 1.2; route.pointAt(s, 0, q); gate.x = q.x; gate.z = q.z; gate.y = q.y; gate.h = q.h;
    for (let i = 0; i < MAX; i++) {
      const a = list[i]; a.active = i < n; if (!a.active) continue; const calf = S.calf && i === 1; a.species = kind; a.solid = !!S.solid; a.scale = calf ? 0.52 : 0.94 + rand() * 0.12; if (rare) a.scale = rare.scale[i]; a.hl = S.len * a.scale / 2; a.hw = S.wid * a.scale / 2; a.mass = (S.mass || 100) * a.scale;
      a.s = s + (i - (n - 1) / 2) * S.gap * 0.62; const w = route.halfWidthAt(a.s); a.off = from * (w + 2.4 + i * S.gap * 0.55 + rand()); a.wait = i * 0.35;
      a.aim = from * ((n > 1 ? (i / (n - 1) - 0.5) * -3.4 : 0)) + (rand() - 0.5) * 0.5; a.speed = 0; a.act = 'edge'; a.gait = rand() * 6; a.look = 0; a.call = 0; pose(a, from > 0 ? -1 : 1); a.px = a.x; a.pz = a.z; a.ph = a.h;
    }
  }
  /** way: +1 walking toward +off (the road's right), -1 toward the left */
  function pose(a, way) { route.pointAt(a.s, a.off, q); a.x = q.x; a.z = q.z; a.y = road.groundY(q.x, q.z, a.s, a.off); a.way = way; a.h = q.h - way * Math.PI / 2; a.heading = a.h; }

  function tryBegin() {
    if (state.wildReady === false) return false;
    const far = clamp(me.speed * 7 + 40, 90, 200);
    for (let i = 0; i < 10; i++) {
      const s = Math.round(me.s + me.dir * (far + rand() * 60)); if (s < 80 || s > route.finishS - 70) continue; const L = open[0][s], R = open[1][s]; if (!L && !R) continue;
      if (Math.abs(route.curvatureAt(s)) > 0.02) continue;
      const zone = HOMES[zoneAt(s)], pool = zone.filter((k) => k !== lastKind); if (!pool.length) continue; let kind = pool[Math.floor(rand() * pool.length)]; for (const k of pool) if ((met[k] || 0) < (met[kind] || 0)) kind = k; // favour what has not been seen yet
      const from = L && R ? (rand() < 0.5 ? 1 : -1) : R ? 1 : -1, to = L && R ? -from : from; route.pointAt(s, from * (route.halfWidthAt(s) + 3), q); if (traffic.visible(q.x, q.y, q.z) && Math.abs(s - me.s) < 130) continue;
      begin(kind, s, from, to, (state.luck || Math.random)() < RARE_CHANCE ? RARE[kind] : null); lastKind = kind; return true;
    } return false;
  }
  const clearRoad = () => { for (const v of traffic.list) if (v.active && Math.abs(v.s - ev.s) < gate.hl + v.hl + 2 + Math.max(0, (ev.s - v.s) * v.dir > 0 ? v.speed * 1.6 : 0)) return false; return Math.abs(me.s - ev.s) > gate.hl + me.hl + 6; };

  function end() { for (const a of list) a.active = false; gate.active = false; ev = null; wait = 38 + rand() * 32; }

  function move(a, dt) {
    const S = ev.S, w = route.halfWidthAt(a.s), dNear = Math.hypot(me.x - a.x, me.z - a.z); a.px = a.x; a.pz = a.z; a.ph = a.h; let v = 0, way = a.way, goal = a.off;
    if (a.act === 'walk') { goal = a.aim; way = Math.sign(goal - a.off) || way; a.wait -= dt; if (a.wait <= 0) v = S.walk; if (Math.abs(goal - a.off) < 0.12) { a.act = 'hold'; v = 0; } }
    else if (a.act === 'leave' || a.act === 'flee') { goal = ev.to * (w + 16); way = ev.to; a.wait -= dt; v = a.act === 'flee' ? S.run : a.wait <= 0 ? S.walk * 1.6 : 0; if (Math.abs(a.off) > w + 9 && Math.sign(a.off) === ev.to) a.active = false; }
    if (!S.solid && a.act !== 'edge' && a.act !== 'flee' && me.speed > 3 && me.speed * me.speed / (2 * Math.max(0.3, dNear - me.hl - 2.5)) > 8) { a.act = 'flee'; a.wait = 0; ev.state = 'leave'; for (const o of list) if (o.active && o !== a && o.act !== 'flee') { o.act = 'flee'; o.wait = 0; } }
    a.speed = damp(a.speed, v, a.act === 'flee' ? 9 : 3, dt); { const f = S.step, g0 = a.gait; a.gait += a.speed * dt; if (f && Math.floor(a.gait / f / a.scale) !== Math.floor(g0 / f / a.scale)) bus.emit('footfall', { species: ev.kind, x: a.x, y: a.y, z: a.z, h: a.h, foot: Math.floor(a.gait / f / a.scale) % 4, scale: a.scale, force: S.mass / 4000 * a.scale * (0.7 + 0.3 * a.speed / S.walk) }); } const step = clamp(goal - a.off, -a.speed * dt, a.speed * dt); a.off += step; pose(a, way);
    // turn smoothly instead of snapping round; while holding, face half toward whoever is waiting
    let want = a.h; if (a.act === 'hold' && !S.solid) want = a.h + clamp(angDiff(Math.atan2(me.x - a.x, me.z - a.z), a.h), -0.9, 0.9); a.h = a.ph + angDiff(want, a.ph) * (1 - Math.exp(-dt * (a.act === 'flee' ? 8 : 2.6))); a.heading = a.h;
    a.look = damp(a.look, a.act === 'hold' || a.act === 'walk' ? clamp(angDiff(Math.atan2(me.x - a.x, me.z - a.z), a.h), -1, 1) : 0, 2.2, dt); a.call = Math.max(0, a.call - dt);
  }
  const call = (a) => { if (!a || a.call > 0) return; a.call = 1.8; bus.emit('animal', { species: ev.kind, x: a.x, y: a.y + 1, z: a.z }); };

  return {
    list, gate, met, get event() { return ev; }, open,
    reset() { if (ev) end(); for (const k in met) delete met[k]; wait = 14 + rand() * 12; },
    /** everyone back to the trees, keeping the log of this ride */ leave() { if (ev) end(); },
    /** for tests and screenshots */ start(kind, s, from = 1, to = -1, rare = false) { if (ev) end(); begin(kind, s, from, to, rare ? RARE[kind] : null); },
    honk() { if (!ev || ev.honked || Math.abs(me.s - ev.s) > 60) return; ev.honked = true; if (ev.kind === 'elephant') { ev.hold += 2.5; call(list[0]); bus.emit('wild:horn', ev.kind); } else if (ev.state === 'hold') ev.near = ev.hold - 0.4; },
    touched(a) { call(a); },
    step(dt, riding) {
      if (!ev) { if (riding && me.speed > 4) { wait -= dt; if (wait <= 0 && !tryBegin()) wait = 2.5; } return; }
      ev.t += dt; const d = Math.abs(me.s - ev.s), passed = (ev.s - me.s) * me.dir < -14;
      if (ev.state === 'edge') { if (clearRoad()) { ev.state = 'walk'; gate.active = true; gate.still = 0; for (const a of list) if (a.active) a.act = 'walk'; } else if (ev.t > 12 || passed) { end(); wait = 6; return; } }
      if (!ev.told && ev.state !== 'edge' && d < 95) { ev.told = true; met[ev.kind] = (met[ev.kind] || 0) + 1; { const o = ev.rare || ev.S; bus.emit('wild', { kind: ev.kind, rare: ev.rare?.id || null, name: o.name, mal: o.mal, line: o.line }); } }
      let on = false, all = true; for (const a of list) if (a.active) { move(a, dt); if (!a.active) continue; if (Math.abs(a.off) < route.halfWidthAt(a.s) + 0.9) on = true; if (a.act !== 'hold') all = false; }
      gate.active = ev.state !== 'edge' && (on || ev.state === 'walk'); gate.still += dt;
      if (ev.state === 'walk' && all) { ev.state = 'hold'; ev.held = 0; call(list[0]); }
      if (ev.state === 'walk' || ev.state === 'hold') if (d < 45 || traffic.list.some((v) => v.active && v.wait === gate && v.speed < 1 && d < 90)) ev.near += dt;
      if (ev.state === 'hold') { ev.held += dt; if (ev.near > ev.hold || ev.held > 16 || passed) { ev.state = 'leave'; let i = 0; for (const a of list) if (a.active) { a.act = 'leave'; a.wait = 0.3 * i++; } } }
      if (!list.some((a) => a.active) || ev.t > 60 || d > 420) end();
    },
  };
}
