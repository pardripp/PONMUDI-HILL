// Other road users. Each one rides on road coordinates (s, off) and decides like a hill driver: keep left, follow at a
// safe gap, slow for bends, sound the horn before a blind hairpin, squeeze over for trouble, overtake only when clear.
//
// Two promises hold by construction, whatever the player does:
//   1. a move that would make two boxes touch is never carried out, so nothing overlaps
//   2. vehicles only appear and disappear where the camera cannot see them
import { TRAFFIC_KINDS } from '../core/config.js';
import { rng, clamp, damp, noise2 } from '../core/noise.js';
import { TRAFFIC_MASS } from './specs.js';
import { boxOverlap } from './collisions.js';

/** Which vehicle sits in each pool slot. Any first N of the list is a believable mix. */
export const POOL = ['car', 'bike', 'auto', 'lorry', 'car', 'jeep', 'bike', 'bus', 'van', 'pickup', 'car', 'auto', 'tanker', 'bike', 'car', 'tractor',
  'jeep', 'pickup', 'ambulance', 'bike', 'car', 'lorry', 'van', 'auto', 'car', 'bus'];
export const POOL_SIZE = { low: 12, medium: 19, high: 26 };
const big = (v) => v.len > 6;

export function createTraffic(road, { state, seed = 7 }) {
  const { route } = road, LEN = road.length, list = state.traffic, me = { s: -999, off: 0, x: 1e6, z: 1e6, h: 0, hl: 1, hw: 0.5, len: 2, wid: 1, dir: 1, speed: 0, sdot: 0, on: false, isPlayer: true, big: false, still: 0, id: -1, lo: 0, hi: 0, active: true };
  const tables = { big: road.speedTable(2.3, 1.8, 40), mid: road.speedTable(3.3, 2.4, 40), bike: road.speedTable(3.9, 2.8, 40) };
  const pins = Array.from({ length: 23 }, () => ({ dir: 0, n: 0 })); // which way long vehicles are moving through each hairpin
  const extras = []; // anything else standing in the road (a herd of elephants)
  let AHEAD = 600, BEHIND = 300, SAME = 0.42; // metres of road kept populated around the player, and the share going the player's way
  let rand = rng(seed), mix = 0, trip = 0; // mix = the seed the player chose, 0 = the usual traffic
  let want = 0, clock = 0, spawnT = 0, view = null; const stats = { spawns: 0, recycled: 0, blockedMoves: 0 };

  function makeVehicle(kind, id) {
    const c = TRAFFIC_KINDS[kind], r = rng(1000 + id * 77 + mix * 9973);
    return { id, kind, look: 0, active: false, dir: 1, len: c.len, wid: c.wid, hl: c.len / 2, hw: c.wid / 2, mass: TRAFFIC_MASS[kind], cruise: c.vmax * (0.86 + 0.2 * r()), nerve: 0.8 + 0.5 * r(), bikeKind: c.bike, wb: c.len * 0.58, table: c.bike ? tables.bike : c.len > 6 ? tables.big : tables.mid,
      s: 0, off: 0, x: 0, y: 0, z: 0, h: 0, heading: 0, pitch: 0, roll: 0, lean: 0, speed: 0, sdot: 0, accLon: 0, accLat: 0, steer: 0, throttle: 0, brake: 0, reverse: false, rpm: 0.2, gear: 1, wheelAngle: 0, slip: 0, bump: 0, airborne: false, crashed: false, surface: 'road', headlights: false, horn: false, indicate: 0, model: null,
      acc: 0, accWant: 0, aim: 0, lat: 0, yaw: 0, pause: 0, still: 0, impatient: 0, hornT: 0, hornGap: 0, giveWay: 0, pass: null, passT: 0, pin: 0, wait: null, thinkT: 0, squeeze: 0, back: 0, knock: 0, tail: 0, calm: 0, lo: 0, hi: 0, px: 0, py: 0, pz: 0, ph: 0, pp: 0, pr: 0, pl: 0 };
  }

  /** Sideways space a vehicle covers on the road, including the overhang of a long body in a bend. After standing nose to nose for a while, drivers accept a tighter squeeze */
  function span(o, off = o.off) {
    if (o.wild) { o.lo = -9; o.hi = 9; return o; }
    const k = route.curvatureAt(o.s), bulge = (o.still > 4 ? 0.3 : 1) * o.hl * o.hl * Math.abs(k) * 0.5 / Math.max(0.4, 1 + off * k), tilt = o.isPlayer ? Math.abs(Math.sin(o.h - route.headingAt(o.s))) : 0, w = o.hw + o.hl * tilt;
    o.lo = off - w - (k < 0 ? bulge : 0); o.hi = off + w + (k > 0 ? bulge : 0); return o;
  }
  const box = { x: 0, z: 0, h: 0, hl: 0, hw: 0 }, q = {};
  function poseAt(v, s, off, yaw, out) { route.pointAt(s, off, q); out.x = q.x; out.z = q.z; out.h = q.h + (v.dir < 0 ? Math.PI : 0) + yaw; out.hl = v.hl; out.hw = v.hw; return out; }
  function writePose(v) {
    poseAt(v, v.s, v.off, v.yaw, box); v.x = box.x; v.z = box.z; v.h = box.h; v.y = route.surfaceY(v.s, v.off);
    const yf = route.surfaceY(v.s + v.dir * v.wb / 2, v.off), yr = route.surfaceY(v.s - v.dir * v.wb / 2, v.off); v.y = (yf + yr) / 2; v.pitch = Math.atan((yf - yr) / v.wb); v.roll = -v.dir * Math.atan(route.bankAt(v.s));
  }
  /** Would this vehicle touch anything at (s, off)? Returns the other vehicle or null. Already touching but moving apart is fine. */
  function blocker(v, s, off, yaw) {
    poseAt(v, s, off, yaw, box);
    const test = (o) => { if (Math.abs(o.s - s) > o.hl + v.hl + 3) return false; const d = boxOverlap(box, o, undefined, 0.06); if (d <= 0) return false; const old = Math.max(0, boxOverlap(v, o, undefined, 0.06)); return d > 0.045 ? d > old + 2e-6 : d > old + 3e-4; }; // boxes carry 6 cm of padding: brushing past inside it is fine, getting closer than 1.5 cm is not
    if (me.on && test(me)) return me;
    for (const o of list) if (o !== v && o.active && test(o)) return o;
    for (const o of extras) if (o.active && test(o)) return o;
    return null;
  }

  // ---------------------------------------------------------------- what the camera can see
  /** True if a vehicle at this spot could be seen. view = { x, y, z, fx, fz } (unit forward on the ground) */
  function visible(x, y, z) {
    if (!view) return false; const dx = x - view.x, dz = z - view.z, d = Math.hypot(dx, dz);
    if (d < 30) return true; if (d > 900) return false; if ((dx * view.fx + dz * view.fz) / d < 0.5) return false; // outside a +-60 degree cone
    const n = Math.min(48, Math.ceil(d / 9)), T = road.terrain, top = y + 2.4; let wood = 0;
    for (let i = 1; i < n; i++) {
      const t = i / n, X = view.x + dx * t, Z = view.z + dz * t, Y = view.y + (top - view.y) * t, g = T.gridHeight(X, Z);
      if (g > Y + 0.4 && T.roadDistance(X, Z) > 7) return false; // a hill in the way
      if (Y - g < 5 && T.roadDistance(X, Z) > 14) { wood += d / n; if (wood > 60 && route.nearest(X, Z)?.s < 5100) return false; } // deep trees (the top of the mountain is open grass)
    }
    return true;
  }
  const seen = (v) => visible(v.x, v.y, v.z);

  // ---------------------------------------------------------------- coming and going
  function put(v, s, dir) {
    v.dir = dir; v.s = s; v.off = v.aim = road.laneOff(s, dir, v.len); v.yaw = v.lat = v.knock = 0; v.speed = Math.min(v.cruise, v.table.at(s, dir)); v.sdot = dir * v.speed; v.acc = v.accWant = 0;
    v.pause = v.still = v.impatient = v.hornT = v.giveWay = v.passT = v.squeeze = v.back = v.tail = v.calm = 0; v.hornGap = 2; v.pass = null; v.wait = null; v.pin = 0; v.lean = v.accLon = v.accLat = 0; v.thinkT = rand() * 0.03;
    v.look = Math.floor(rng(mix * 7919 + v.id * 131 + ++trip * 17)() * 16777215); writePose(v); snap(v); // look: this trip's paint, dirt and load, for the model
  }
  function snap(v) { v.px = v.x; v.py = v.y; v.pz = v.z; v.ph = v.h; v.pp = v.pitch; v.pr = v.roll; v.pl = v.lean; }
  function freeAt(s, dir, len, gap) {
    if (s < 8 || s > LEN - (dir > 0 ? 480 : 40)) return false; if (len > 6) for (let p = 1; p <= 22; p++) if (s > route.pinStart[p] - 30 && s < route.pinEnd[p] + 30) return false; // long vehicles never appear inside a hairpin
    if (me.on && Math.abs(me.s - s) < gap + me.hl + len) return false;
    for (const o of list) if (o.active && Math.abs(o.s - s) < (o.dir === dir ? gap : 9) + o.hl + len / 2) return false;
    for (const o of extras) if (Math.abs(o.s - s) < 40 + len) return false; return true;
  }
  function leavePin(v) { if (v.pin) { const p = pins[v.pin]; if (--p.n <= 0) { p.n = 0; p.dir = 0; } v.pin = 0; } }
  function retire(v) { leavePin(v); v.active = false; v.horn = false; v.pass = null; for (const o of list) { if (o.pass === v) o.pass = null; if (o.wait === v) o.wait = null; } }
  function pickIdle() { let n = 0, r = null; for (const v of list) if (!v.active && v.id < want) { n++; if (rand() * n < 1) r = v; } return r; }
  function trySpawn() {
    const v = pickIdle(); if (!v) return; let same = 0; for (const o of list) if (o.active && o.dir === me.dir) same++;
    for (let i = 0; i < 6; i++) {
      const along = same < want * SAME && rand() < 0.6, back = along && rand() < 0.45, d = back ? -(120 + rand() * (BEHIND - 140)) : 130 + rand() * (AHEAD - 150), s = me.s + me.dir * d, dir = along ? me.dir : -me.dir;
      if (!freeAt(s, dir, v.len, 24)) continue; route.pointAt(s, road.laneOff(s, dir, v.len), q); const x = q.x, y = q.y, z = q.z;
      if (Math.hypot(x - me.x, z - me.z) < 55 || visible(x, y, z)) continue;
      put(v, s, dir); v.active = true; stats.spawns++; api.onSpawn?.(v); return;
    }
  }
  function recycle() {
    for (const v of list) if (v.active) {
      const d = (v.s - me.s) * me.dir, gone = v.dir === me.dir ? d > AHEAD + 90 || d < -BEHIND - 30 : d < -150 || d > AHEAD + 90;
      if ((gone || v.id >= want || (v.still > 14 && Math.abs(d) > 60)) && !seen(v)) { retire(v); stats.recycled++; } else if (v.dir < 0 ? v.s < 4 : v.s > LEN - 7) retire(v); // drove off either end of the road
    }
  }
  /** Fresh start: fill the road around the player at once */
  function populate() {
    for (const v of list) retire(v); for (const p of pins) p.n = p.dir = 0; spawnT = 0;
    for (const v of list) if (v.id < want) for (let i = 0; i < 24; i++) {
      const dir = rand() < SAME ? me.dir : -me.dir, d = dir === me.dir && rand() < 0.25 ? -(40 + rand() * 220) : 45 + rand() * (AHEAD - 70), s = me.s + me.dir * d; if (!freeAt(s, dir, v.len, 26)) continue;
      put(v, s, dir); if (blocker(v, v.s, v.off, 0)) continue; v.active = true; break;
    }
  }

  // ---------------------------------------------------------------- deciding
  /** IDM: how hard to press the pedal for a gap (m) to something moving at vo (along my direction) */
  function idm(v, vDes, gap, vo, a, b, s0) { const f = 1 - Math.pow(v.speed / Math.max(0.5, vDes), 4); if (gap === Infinity) return a * f; const dv = v.speed - vo, st = s0 + Math.max(0, v.speed * 1.15 + v.speed * dv / (2 * Math.sqrt(a * b))); return a * (f - (st / Math.max(0.3, gap)) ** 2); }
  const each = (f) => { if (me.on) f(me); for (const o of list) if (o.active) f(o); for (const o of extras) if (o.active) f(o); };

  /** Is it safe to pull out around `o`? Needs a straight view, no one coming, and a gap to come back into. */
  function clearToPass(v, o, vPass, bold = 0) { // bold 1 = counts only who is really there, 2 = also skips the sightline (the menu driver)
    const gap = v.dir * (o.s - v.s) - v.hl - o.hl, run = gap + o.len + v.len + 9, vo = Math.max(0, v.dir * o.sdot), dv = Math.max(2.2, vPass - vo), a = v.passAcc || (big(v) ? 0.9 : 1.4), slowStart = Math.max(0, vPass - v.speed) / a * 0.5, T = run / dv + slowStart + 0.5, travel = v.len + run + vo * T, see = travel + T * 13 + 12, end = v.s + v.dir * travel;
    if (end < 12 || end > LEN - 60) return false;
    const h0 = route.headingAt(v.s); for (let d = 0; d < see; d += 8) { const s = v.s + v.dir * d; if (s < 0 || s > LEN) break; if (Math.abs(route.headingAt(s) - h0) > (d < travel ? 0.5 : 0.75) && bold < 2 || (d < travel + 14 && route.pinAt(s))) return false; }
    let ok = true; each((x) => {
      if (x === v || x === o || !ok) return; const rel = v.dir * (x.s - v.s), vx = v.dir * x.sdot; if (x.wild) { if (rel > 0 && rel < travel + 45) ok = false; return; }
      if (x.pass && Math.abs(rel) < 70) ok = false; // one at a time
      if (vx < -0.5 ? rel > -6 && rel < (bold ? travel - vx * T + 8 : see) : rel > 0 && rel < travel + v.len + 8 && Math.abs(x.s - o.s) < o.hl + x.hl + v.len + 14 + vo && rel > gap) ok = false;
      if (rel > -4 - v.hl && rel < travel && x.off * -v.dir < 0 && vx > -0.5 && x !== o) ok = false; // parked or slow on the far side
    }); return ok;
  }
  /** Pull-out line around o: clear of its side, on the far half of the road */
  function passLine(v, o) { span(o); const w = route.halfWidthAt(o.s) + 0.3 - v.hw, off = v.dir > 0 ? o.hi + v.hw + 0.55 : o.lo - v.hw - 0.55; return Math.abs(off) <= w ? off : NaN; }

  function think(v, dt) {
    const { dir } = v, w = route.halfWidthAt(v.s), lim = w + 0.35 - v.hw, a = big(v) ? 1.1 : v.bikeKind ? 2.2 : 1.7, bk = big(v) ? 1.8 : 2.4; let vDes = Math.min(v.cruise * (v.pass ? 1.2 : 1), v.table.at(v.s, dir) * (v.dir < 0 ? 0.94 : 1)); v.wait = null;
    // The player has been sitting behind me, or honked: hug the edge and slow down so they can get by
    const behind = me.on && me.dir === dir && !v.pass ? dir * (v.s - me.s) - v.hl - me.hl : -1; v.tail = behind > 0 && behind < 20 && me.speed > v.speed - 2 && me.speed > 2 ? v.tail + dt : Math.max(0, v.tail - dt); if (v.tail > 2.5) v.giveWay = Math.max(v.giveWay, 1.5);
    if (v.giveWay > 0 && road.pinBlend(v.s) < 0.2) vDes *= 0.7;
    let aim = road.laneOff(v.s + dir * clamp(v.speed * 0.8, 0, 9), dir, v.len); if (v.giveWay > 0) aim = -dir * Math.min(lim, Math.abs(aim) + 0.7);

    // --- finish or give up an overtake
    if (v.pass) {
      const o = v.pass, rel = dir * (o.s - v.s); v.passT += dt;
      if (!o.active || rel < -(o.hl + v.hl + 2.5 + v.speed * 0.15) || rel > 60) v.pass = null; else { const line = passLine(v, o); if (Number.isNaN(line)) v.pass = null; else aim = line; }
      if (v.pass && v.passT > 14 && v.speed < 1) v.pass = null; if (!v.pass) v.passT = 0;
    }

    // --- people in the wrong half: lean away from anyone coming at us, as far as the verge allows
    let sq = 0; const lane = aim;
    if (!v.pass) each((o) => {
      if (o === v || o.wild) return; const rel = dir * (o.s - v.s); if (rel < -o.hl - v.hl || rel > 70) return; const vo = dir * o.sdot; if (vo > 1.5 && o.dir === dir && !o.pass) return; span(o); span(v, lane);
      const margin = 0.35, need = dir > 0 ? v.hi - (o.lo - margin) : o.hi + margin - v.lo; // how far we must move outward
      // Moving over only helps if it clears a stopped obstacle completely; for someone driving at us, every bit helps
      if (need > 0 && need < 3 && (vo < -0.5 || v.still > 5 || (rel < 45 && Math.abs(lane) + need <= lim))) sq = Math.max(sq, need);
    });
    v.squeeze = sq > 0 ? Math.max(sq, v.squeeze - dt * 0.4) : Math.max(0, v.squeeze - dt * 1.2); if (v.squeeze > 0) aim = -dir * Math.min(lim, Math.abs(lane) + v.squeeze); v.aim = clamp(aim, -lim, lim);

    // --- who is in front of me, in the strip I am using and the strip I am moving into?
    span(v, v.off); let lo = v.lo, hi = v.hi; span(v, v.aim); lo = Math.min(lo + (v.aim > v.off ? 0.25 : 0), v.lo); hi = Math.max(hi - (v.aim < v.off ? 0.25 : 0), v.hi);
    let acc = idm(v, vDes, Infinity, 0, a, bk, 0), lead = null, leadGap = 1e9;
    each((o) => {
      if (o === v) return; const rel = dir * (o.s - v.s); if (rel <= 0 || rel > 95) return; span(o); if (o.hi < lo - 0.12 || o.lo > hi + 0.12) return;
      const gap = rel - v.hl - o.hl, vo = dir * o.sdot; if (o === v.pass && gap < 0) return;
      // (leave more room behind anything parked, so there is space to pull out)
      const ai = idm(v, vDes, gap, vo, a, bk, o === v.pass ? 0.4 : o.wild ? 5 : vo < -0.5 ? 3 : Math.abs(vo) < 0.4 && o.still > 1 ? (big(v) ? 6 : 4) : 1.7); if (ai < acc) acc = ai; if (gap < leadGap) { leadGap = gap; lead = o; }
    });
    if (lead && leadGap < 14) v.wait = lead;

    // --- long vehicles take turns in the hairpins, and always let the player's bus go first
    if (big(v)) {
      const next = dir > 0 ? nextPinUp(v.s) : nextPinDown(v.s);
      if (v.pin && (dir > 0 ? v.s > route.pinEnd[v.pin] + v.hl + 5 : v.s < route.pinStart[v.pin] - v.hl - 5)) leavePin(v);
      if (next && !v.pin) {
        const line = dir > 0 ? route.pinStart[next] - 9 - v.hl : route.pinEnd[next] + 9 + v.hl, d = dir * (line - v.s), P = pins[next];
        if (d < 42 && d > -4) {
          const mine = me.on && me.big && me.still < 6 && me.dir !== dir && me.s > route.pinStart[next] - 48 && me.s < route.pinEnd[next] + 48 && (me.dir > 0 ? me.s < route.pinEnd[next] + me.hl + 4 : me.s > route.pinStart[next] - me.hl - 4);
          // (a long vehicle stuck in there behind a parked player does not hold everyone up: there is just room to creep past)
          const taken = P.n > 0 && P.dir !== dir && list.some((o) => o.active && o.pin === next && o.dir !== dir && o.still < 6);
          if (taken || mine) { const ai = idm(v, vDes, Math.max(0.35, d), 0, a, bk, 0.8); if (ai < acc) acc = ai; if (d < 6) v.wait = mine ? me : list.find((o) => o.active && o.pin === next) || null; } else if (d < 30) { P.dir = dir; P.n++; v.pin = next; }
        }
      }
    }

    // --- stuck behind something slow: get impatient, sound the horn, then overtake if the road is clear
    if (!v.pass && lead && !lead.wild && leadGap < 22 && v.pause <= 0) {
      const vo = dir * lead.sdot, slow = vo > -0.5 && vo < Math.min(v.cruise, 11) * (lead.isPlayer || vo < 1 ? 0.72 : 0.62);
      v.impatient = slow ? v.impatient + dt : Math.max(0, v.impatient - dt);
      if (v.impatient > 2.5 / v.nerve && slow && !(lead.pause > 0) && (!big(v) || vo < 1.5) && Math.abs(v.off - road.laneOff(v.s, dir, v.len)) < 0.8) {
        const line = passLine(v, lead);
        if (!Number.isNaN(line) && clearToPass(v, lead, Math.min(v.cruise * 1.1, 13), v.impatient > 8 ? 1 : 0)) {
          if (vo < 0.5 && leadGap < Math.abs(line - v.off) * 1.2) { if (v.calm <= 0) { v.back = 1.4; v.calm = 15; } } // too close to swing out: ease back first
          else { v.pass = lead; v.passT = 0; v.impatient = 0; v.hornT = 0.35; }
        }
      }
      if (slow && v.impatient > 5 && v.hornGap <= 0 && lead.isPlayer) { v.hornT = 0.25 + rand() * 0.5; v.hornGap = 5 + rand() * 7; }
    } else v.impatient = Math.max(0, v.impatient - dt * 0.5);
    // Someone is overtaking me: lift off and let them in
    for (const o of list) if (o.active && o.pass === v) { const rel = dir * (o.s - v.s); if (rel > -v.hl - 2) acc = Math.min(acc, v.speed > v.cruise * 0.55 ? -0.6 : 0.1); if (o.wait && o.passT > 4) acc = Math.min(acc, -1.5); }
    // Horn at a player coming straight at us, and before blind hairpins
    if (lead?.isPlayer && dir * lead.sdot < -2 && leadGap < 45 && v.hornGap <= 0) { v.hornT = 0.7; v.hornGap = 4; }
    const np = dir > 0 ? nextPinUp(v.s) : nextPinDown(v.s); if (np && v.hornGap <= 0) { const d = dir > 0 ? route.pinStart[np] - v.s : v.s - route.pinEnd[np]; if (d > 4 && d < 26 && v.speed > 2) { v.hornGap = 9; if (rand() < (big(v) ? 0.8 : 0.35)) v.hornT = 0.3 + rand() * 0.4; } }
    if (v.pause > 0) acc = Math.min(acc, v.speed > 0.05 ? -3.5 : 0);
    v.accWant = clamp(acc, -7.5, a); if (v.pause > 0 && v.speed < 0.05) v.accWant = 0;

    // --- nose to nose with the player, both standing: reverse a little and keep to the edge, so there is room to steer out
    if (lead?.isPlayer && me.dir !== dir && me.still > 5 && v.still > 5 && leadGap < 5 && v.pause <= 0 && v.back <= 0) { v.back = 4; v.pass = null; v.still = 0; v.giveWay = 12; }
    // --- deadlock breaker: nose to nose with nobody moving. The one out of its lane backs up behind what it was passing.
    if (v.still > 7 && v.pause <= 0 && lead && !chainToPlayer(v)) { if (v.off * -dir < 0.2 || (big(v) ? v.still > 16 : v.still > 11)) { v.back = 4; v.pass = null; v.still = 0; } }
  }
  const nextPinUp = (s) => { for (let p = 1; p <= 22; p++) if (s < route.pinEnd[p]) return p; return 0; }, nextPinDown = (s) => { for (let p = 22; p >= 1; p--) if (s > route.pinStart[p]) return p; return 0; };
  /** Does the queue this vehicle stands in end at the player? */
  function chainToPlayer(v) { let o = v.wait; for (let i = 0; i < 16 && o; i++) { if (o.isPlayer || o.wild) return true; o = o.wait; } return false; }

  // ---------------------------------------------------------------- moving
  function move(v, dt) {
    v.hornT -= dt; v.hornGap -= dt; v.giveWay -= dt; v.pause -= dt; v.calm -= dt; v.horn = v.hornT > 0; v.indicate = v.back > 0 || v.still > 9 ? 2 : v.pass ? -1 : v.giveWay > 0 || v.squeeze > 0.3 ? 1 : 0; // turn signals: 1 left, -1 right, 2 both
    v.thinkT -= dt; if (v.thinkT <= 0) { think(v, 1 / 30); v.thinkT += 1 / 30; }
    const was = v.speed; let target = v.accWant;
    if (v.back > 0) { v.back -= dt; v.acc = 0; v.speed = damp(v.speed, v.back > 0.4 ? -1.6 : 0, 3, dt); } else {
      v.acc += clamp(target - v.acc, -26 * dt, 9 * dt); v.speed += v.acc * dt; if (v.speed < 0) { v.speed = Math.min(0, was + 7 * dt); v.acc = Math.max(0, v.acc); } if (v.speed < 0.02 && target <= 0) v.speed = 0;
    }
    if (v.knock) { v.knock = Math.abs(v.knock) < 0.05 ? 0 : damp(v.knock, 0, 3.5, dt); }
    // Sideways: eased, never faster than the wheels could manage
    const cap = Math.min(big(v) ? 1.1 : 1.6, (v.pass ? 0.6 : 0.24) * Math.max(0, v.speed)); const latWant = clamp((v.aim - v.off) * 1.6, -cap, cap); v.lat = damp(v.lat, latWant, 5, dt);
    const k = route.curvatureAt(v.s), sdot = v.dir * v.speed / Math.max(0.4, 1 + v.off * k), lim = route.halfWidthAt(v.s) + 0.45 - v.hw, ns = clamp(v.s + sdot * dt, 1, LEN - 1), no = clamp(v.off + (v.lat + v.knock) * dt, -Math.max(lim, Math.abs(v.off)), Math.max(lim, Math.abs(v.off)));
    const yawWant = v.speed > 0.2 ? -v.dir * Math.atan(v.lat / Math.max(2.5, v.speed)) : v.yaw, ny = damp(v.yaw, yawWant, 6, dt);
    if (ns !== v.s || no !== v.off || Math.abs(ny - v.yaw) > 1e-5) {
      const hit = blocker(v, ns, no, ny);
      if (!hit) { v.s = ns; v.off = no; v.yaw = ny; } else {
        stats.blockedMoves++; v.wait = hit; // never move into anyone: try straight on, else stop
        if (!blocker(v, ns, v.off, v.yaw)) v.s = ns; else { v.speed = 0; v.acc = Math.min(0, v.acc); v.back = Math.min(v.back, 0.3); } v.lat = v.knock = 0;
        if (v.still > 1.5) { const away = v.off + (v.off < hit.off ? -0.35 : 0.35) * dt; if (Math.abs(away) <= lim && !blocker(v, v.s, away, v.yaw)) v.off = away; } // shuffle apart
      }
    }
    v.sdot = sdot * (v.speed === 0 ? 0 : 1); v.still = Math.abs(v.speed) < 0.25 ? v.still + dt : 0; if (v.still === 0 && Math.abs(v.speed) > 1) v.stuck = 0;
    writePose(v);
    // --- for the model and the sound
    const kk = route.curvatureAt(v.s) * v.dir; v.accLon = damp(v.accLon, (v.speed - was) / dt, 7, dt); v.accLat = v.speed * v.speed * kk; v.steer = clamp(Math.atan(v.wb * kk) / 0.5 + (v.speed > 0.2 ? -v.dir * v.lat * 0.12 : 0), -1, 1);
    v.throttle = clamp(v.acc / 1.6 + 0.2, 0, 1) * (v.speed > 0.1 || v.acc > 0 ? 1 : 0); v.brake = v.acc < -0.35 || v.speed < 0.05 ? clamp(-v.acc / 4, 0.25, 1) : 0; v.reverse = v.speed < -0.2;
    v.wheelAngle += v.speed * dt / (big(v) ? 0.48 : 0.3); v.bump = (noise2(v.s * 0.9, v.id * 9.1) - 0.5) * 0.8 * clamp(v.speed / 9, 0, 1.3); v.slip = v.brake > 0.9 && v.speed > 4 ? 0.4 : 0;
    const g = clamp(Math.floor(v.speed / v.cruise * 4.5) + 1, 1, 5), r0 = (g - 1) / 4.5 * v.cruise; v.gear = g; v.rpm = damp(v.rpm, 0.18 + 0.4 * clamp((v.speed - r0) / (v.cruise / 4.5), 0, 1) + 0.25 * v.throttle, 6, dt);
    v.lean = v.bikeKind ? damp(v.lean, clamp(Math.atan(v.accLat / 9.81) * 1.1 - v.dir * v.lat * 0.07, -0.6, 0.6), 7, dt) : 0; v.headlights = v.bikeKind || !!state.env.night || state.env.lamps > 0.5 || state.env.mist > 0.3 || state.env.rain > 0.4;
  }

  /** Which kind sits in a slot. Another seed shuffles the list eight at a time, so any first N is still a believable mix */
  const slotKind = (id) => { if (!mix) return POOL[id]; const a = id - id % 8, k = POOL.slice(a, a + 8), r = rng(mix * 31 + a); for (let i = k.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [k[i], k[j]] = [k[j], k[i]]; } return k[id - a]; };
  const api = {
    /** Other traffic: a whole number, 0 = the usual. drop(v) gets every old vehicle, so its model can be removed. Call setCount() and populate() after it */
    reseed(n, drop) { for (const v of list) { retire(v); drop?.(v); } list.length = 0; mix = Math.max(0, n | 0); rand = rng(seed + mix * 101); trip = 0; }, get seed() { return mix; },
    list, me, stats, extras, addExtra(o) { extras.push(o); }, visible, chainToPlayer, clearToPass, passLine, span, idm, each, blocker,
    /** Grow the pool; makeModel(kind, id) may attach a model */
    setCount(n, makeModel) { want = Math.min(n, POOL.length); while (list.length < want) { const v = makeVehicle(slotKind(list.length), list.length); if (makeModel) v.model = makeModel(v); list.push(v); } for (const v of list) if (v.id >= want && v.active && !seen(v)) retire(v); },
    /** Busier or quieter: the same vehicles on a shorter or longer stretch. Call before populate(). No argument = normal */
    tune({ ahead = 600, behind = 300, same = 0.42 } = {}) { AHEAD = ahead; BEHIND = behind; SAME = same; },
    /** Tell traffic where the player is. Call every step before step(). */
    setPlayer(b, moving, isBig) {
      const S = b.spec, h = route.headingAt(b.s), along = Math.cos(b.h - h); me.on = true; me.x = b.x; me.z = b.z; me.h = b.h; me.hl = S.hl; me.hw = S.hw; me.len = S.len; me.wid = S.wid; me.s = b.s; me.off = b.off; me.big = isBig;
      me.sdot = b.vx * Math.sin(h) + b.vz * Math.cos(h); me.speed = Math.abs(b.u); if (Math.abs(me.sdot) > 1.5) me.dir = me.sdot > 0 ? 1 : -1; else if (Math.abs(along) > 0.5 && me.speed < 0.3) me.dir = along > 0 ? 1 : -1; me.still = me.speed < 0.4 ? me.still + moving : 0;
    },
    setView(v) { view = v; }, populate,
    clear() { for (const v of list) retire(v); for (const p of pins) p.n = p.dir = 0; },
    /** Honking works: whoever is just ahead in the player's direction moves over */
    honk() { for (const v of list) if (v.active && v.dir === me.dir) { const d = (v.s - me.s) * me.dir; if (d > 0 && d < 45) v.giveWay = 4; } },
    /** Clear a landing spot (respawn, teleport) */
    makeRoom(s, off, hl, hw) { for (const v of list) if (v.active && Math.abs(v.s - s) < hl + v.hl + 4 && Math.abs(v.off - off) < hw + v.hw + 0.5) retire(v); },
    occupied(s, off, hl, hw) { return list.some((v) => v.active && Math.abs(v.s - s) < hl + v.hl + 5 && Math.abs(v.off - off) < hw + v.hw + 0.5); },
    snapAll() { for (const v of list) if (v.active) snap(v); },
    step(dt) {
      clock += dt; for (const v of list) if (v.active) { snap(v); move(v, dt); }
      spawnT -= dt; if (spawnT <= 0) { spawnT = 0.2; recycle(); trySpawn(); }
    },
  };
  return api;
}
