// The whole driving simulation without any drawing: owns the player, the traffic and the rules of the ride.
// index.js adds models, cameras and the browser; the tests run this file directly in node.
import { clamp, lerp, angDiff } from '../core/noise.js';
import { createRoad } from './road.js';
import { createPlayer } from './player.js';
import { createTraffic, POOL_SIZE } from './traffic.js';
import { createAutopilot } from './autopilot.js';
import { createWildlife } from './wildlife.js';
import { createBarrierSolver, createTrafficSolver } from './collisions.js';

const IDLE_INPUT = { steer: 0, throttle: 0, brake: 0, handbrake: 0, boost: false, horn: false };

export function createCore({ route, terrain, state: st, bus, settings, input, sample = () => input }) {
  const road = createRoad(route, terrain), player = createPlayer(road), b = player.body, traffic = createTraffic(road, { state: st }), pilot = createAutopilot(road, traffic);
  const walls = createBarrierSolver(road), cars = createTrafficSolver(), wild = createWildlife(road, traffic, { state: st, bus });
  const prev = { x: 0, y: 0, z: 0, h: 0, pitch: 0, roll: 0, lean: 0, wheelAngle: 0 }, ctl = { steer: 0, throttle: 0, brake: 0, handbrake: 0, boost: false, reverse: false, analog: false, sens: 1, locked: false, auto: null };
  const p = st.player = { kind: '', s: 0, off: 0, x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0, lean: 0, speed: 0, accLon: 0, accLat: 0, steer: 0, throttle: 0, brake: 0, reverse: false, rpm: 0.13, gear: 1, wheelAngle: 0, slip: 0, bump: 0, airborne: false, crashed: false, surface: 'road', headlights: false, horn: false, boost: 0, boosting: false, fuel: 1, streak: 0, model: null, len: 0, wid: 0 };
  let streakT = 0, overtakes = 0;
  let auto = false, time = 0, lastPin = 0, finished = false, stuckT = 0, farT = 0, stuckS = 0, stuckOff = 0, pushT = -9, stopAt = 0, kindNow = null, tuneNow = '', jump = 0; const touch = new Map(); // contact id -> time last touched
  let way = 1, goal = route.finishS; // way: +1 up the hill, -1 down. goal: where the ride ends, or null when the rules of the mode decide
  const riding = () => st.mode === 'ride', lane = () => -way * route.laneOff;

  const copyPrev = () => { prev.x = b.x; prev.y = b.y; prev.z = b.z; prev.h = b.h; prev.pitch = b.pitch; prev.roll = b.roll; prev.lean = b.lean; prev.wheelAngle = b.wheelAngle; };
  const tellTraffic = (dt) => traffic.setPlayer(b, dt, b.spec.len > 6);
  function teleported() { copyPrev(); tellTraffic(0); stuckT = farT = 0; stuckS = b.s; stuckOff = b.off; touch.clear(); pilot.reset(b); jump++; }

  function setKind(kind) {
    const up = st.upgrades?.(kind) || null, key = kind + JSON.stringify(up); if (key === tuneNow) return; tuneNow = key; kindNow = kind; player.setKind(kind, up); b.hl = b.spec.hl; b.hw = b.spec.hw; p.kind = kind; p.len = b.spec.len; p.wid = b.spec.wid;
  }
  function setVehicle(kind) { if (kind === kindNow) return; setKind(kind); traffic.makeRoom(b.s, b.off, b.hl, b.hw); player.place(b.s, lane(), Math.min(b.u, b.spec.vmax * 0.4), way); teleported(); publish(1); }

  /** dir -1 drives down the hill. finish null = no finish line (see st.rules) */
  function reset({ s, dir = 1, finish = dir > 0 ? route.finishS : 30, off, vehicle, auto: a = false, speed }) {
    setKind(vehicle || st.vehicle); auto = !!a; way = dir; goal = finish; s = clamp(s, 2 + b.spec.hl, route.length - 2 - b.spec.hl);
    player.place(s, off ?? lane(), speed ?? 0, way); input.reverseGear = false; finished = s >= route.finishS && way > 0; lastPin = route.nextPin(s) - (way > 0 ? 1 : 0); st.pinsDone = way > 0 ? lastPin : 0; time = 0;
    player.body.fuel = 1; p.streak = overtakes = 0; st.overtakes = 0; streakT = 0; wild.reset(); teleported(); traffic.populate(); publish(1);
  }

  /** Put the player back in the lane, standing still, on the nearest free bit of road behind */
  function respawn() {
    const off = lane(), lo = 3 + b.hl, hi = way > 0 ? route.finishS - 4 : route.length - 3 - b.hl; let s = clamp(b.s - way, lo, hi); const s0 = s;
    for (let i = 0; i < 14 && traffic.occupied(s, off, b.hl, b.hw); i++) s = clamp(s0 - way * i * 5, lo, hi);
    if (traffic.occupied(s, off, b.hl, b.hw)) { s = s0; traffic.makeRoom(s, off, b.hl, b.hw); }
    player.place(s, off, 0, way); input.reverseGear = false; teleported(); bus.emit('respawn', { s });
  }
  /** Carry on at another place at the same speed (the endless ride, hidden by mist) */
  function carryOn(s) { player.place(s, lane(), Math.max(0, b.u), way); lastPin = route.nextPin(s) - (way > 0 ? 1 : 0); wild.leave(); teleported(); traffic.populate(); publish(1); }
  bus.on('cmd:respawn', () => { if (riding()) respawn(); });
  bus.on('cmd:reverse', () => { if (riding()) input.reverseGear = !input.reverseGear; });
  bus.on('mode', ({ mode, prev: was }) => { if (mode === 'finished') { stopAt = way > 0 ? Math.min(route.length - 24, Math.max(b.s + 12, (goal ?? b.s) + 45)) : Math.max(24, b.s - 45); pilot.reset(b); } if (mode === 'ride' && was === 'countdown') input.reverseGear = false; });

  function report(id, force, x, z, withWhat, floor) {
    const last = touch.get(id) ?? -9; touch.set(id, time); if (time - last < 0.7 || force < floor) return false; // one event per contact
    if (riding()) st.hits++; bus.emit('hit', { x, y: b.y + 0.7, z, force, with: withWhat }); return true;
  }

  /** Reward passing people: every vehicle you overtake tops up the boost, more so in a quick run of them */
  function scoreOvertakes(dt) {
    if (streakT > 0 && (streakT -= dt) <= 0) p.streak = 0; const me = traffic.me;
    for (const v of traffic.list) {
      if (!v.active) { v.rel = 0; continue; } const rel = me.dir * (v.s - me.s), was = v.rel; v.rel = rel; if (!was || Math.abs(rel - was) > 5) continue;
      if (v.dir === me.dir && was > 0 && rel <= 0 && b.u > 3 && !b.crashed) { p.streak++; streakT = 9; st.overtakes = ++overtakes; b.fuel = Math.min(1, b.fuel + 0.2 + 0.05 * Math.min(4, p.streak)); bus.emit('overtake', { streak: p.streak, kind: v.kind }); }
      else if (v.dir !== me.dir && was > 0 && rel <= 0 && b.u > 12 && time - pushT > 1.5) { const gap = Math.abs(v.off - b.off) - v.hw - b.hw; if (gap < 0.55) { b.fuel = Math.min(1, b.fuel + 0.15); bus.emit('close', { gap }); } }
    }
  }

  function step(dt) {
    time += dt; copyPrev(); const mode = st.mode, driveSelf = auto || mode === 'menu' || mode === 'demo' || mode === 'finished', inp = mode === 'ride' || mode === 'countdown' ? sample() : IDLE_INPUT;
    // traffic moves first, around where the player is now
    tellTraffic(dt); wild.step(dt, riding() || mode === 'demo'); traffic.step(dt);

    ctl.locked = mode === 'countdown'; ctl.auto = driveSelf && !ctl.locked && !b.crashed ? (way < 0 && mode === 'finished' ? pilot.rollOut(b, way, stopAt) : pilot.drive(b, dt, { stopAt: mode === 'finished' ? stopAt : null })) : null;
    ctl.steer = inp.steer; ctl.throttle = inp.throttle; ctl.brake = inp.brake; ctl.handbrake = inp.handbrake; ctl.boost = !!inp.boost && riding(); ctl.analog = !!inp.analog; ctl.reverse = !!input.reverseGear && riding(); ctl.sens = settings?.steer ?? 1; ctl.fade = riding() ? st.rules?.fade ?? 1 : 1;
    player.step(dt, ctl, st.env.slick ?? st.env.wet ?? 0);
    if (b.shifted) bus.emit('gear', b.gear);

    // solid things
    let w = walls.solve(b, dt), hitForce = w.force, side = w.side, real = w.barrier, hx = w.x, hz = w.z;
    const carHit = (v, force, x, z, dv) => {
      pushT = time;
      if (force > 0.6 && v.calm <= 0) { v.pause = 3; v.calm = 12; v.giveWay = 7; v.pass = null; v.back = 0; v.acc = 0; v.hornT = 0.5; } // stops for a moment, then moves over; further nudges do not hold it up again
      if (report('v' + v.id, force, x, z, 'traffic', 0.8) && b.spec.bike && force > 10 && dv > 7) player.crash(v.off > b.off ? 1 : -1);
    };
    if (cars.solve(b, traffic.list, prev, carHit)) {
      w = walls.solve(b, dt); for (const v of traffic.list) if (v.active && w.touch) { cars.solve(b, traffic.list, prev, () => {}); break; }
    }
    if (wild.event) { // big animals are solid, and offended
      if (cars.solve(b, wild.list.filter((a) => a.active && a.solid), prev, (a, force, x, z, dv) => { pushT = time; if (report('a' + a.id, force, x, z, 'animal', 0.8)) { wild.touched(a); if (b.spec.bike && force > 10 && dv > 7) player.crash(1); } })) walls.solve(b, dt);
    }
    if (hitForce > 0 && report(side === 2 ? 'end' : 'w' + side, hitForce, hx, hz, real ? 'barrier' : 'ground', real ? 1.3 : 3) && b.spec.bike && hitForce > (real ? 9 : 12)) player.crash(-side);
    player.settle(0); // refresh height and road position after any push

    // --- rules of the ride
    if (riding()) { st.topSpeed = Math.max(st.topSpeed, Math.abs(b.u)); }
    const horn = !!inp.horn && !ctl.auto; if (horn !== p.horn) { p.horn = horn; bus.emit('horn', { on: horn }); } if (horn) { traffic.honk(); wild.honk(); }
    if (riding()) scoreOvertakes(dt);
    if (mode === 'ride' || mode === 'demo') {
      const pin = route.pinAt(b.s); if (pin && (pin - lastPin) * way > 0) { lastPin = pin; bus.emit('pin', route.pins[pin - 1]); }
      if (way > 0) { if (lastPin > st.pinsDone && b.s > route.pinEnd[lastPin]) st.pinsDone = lastPin; } else if (lastPin <= 22 && b.s < route.pinStart[lastPin]) st.pinsDone = Math.max(st.pinsDone, 23 - lastPin);
      if (riding()) st.rules?.step(dt, b);
      if (!finished && ((goal !== null && (b.s - goal) * way >= 0) || (riding() && st.rules?.over))) { finished = true; bus.emit('finish'); return; }
    }
    if (riding()) {
      const moved = Math.hypot(b.s - stuckS, b.off - stuckOff) > 1.2, trying = Math.max(inp.throttle, inp.brake) > 0.4 && !inp.handbrake && !b.crashed;
      if (moved || !trying) { stuckT = 0; stuckS = b.s; stuckOff = b.off; } else stuckT += dt;
      farT = Math.abs(b.off) > route.halfWidthAt(b.s) + 9 ? farT + dt : 0;
      if ((b.crashed && b.crashT > 2) || stuckT > (time - pushT < 1 ? 9 : 4) || farT > 0.8) respawn();
    } else if (b.crashed && b.crashT > 2) respawn();
  }

  /** Copy the simulation into the shared state, blended between the last two steps */
  function publish(a) {
    p.x = lerp(prev.x, b.x, a); p.y = lerp(prev.y, b.y, a); p.z = lerp(prev.z, b.z, a); p.heading = b.h - angDiff(b.h, prev.h) * (1 - a); p.pitch = lerp(prev.pitch, b.pitch, a); p.roll = lerp(prev.roll, b.roll, a); p.lean = lerp(prev.lean, b.lean, a); p.wheelAngle = lerp(prev.wheelAngle, b.wheelAngle, a);
    p.s = b.s; p.off = b.off; p.speed = Math.abs(b.u) < 0.02 ? 0 : b.u; p.accLon = b.accLon; p.accLat = b.accLat; p.steer = b.steer; p.throttle = b.throttle; p.brake = b.brake; p.reverse = b.reverse; p.rpm = b.rpm; p.gear = b.gear; p.slip = b.slip; p.bump = b.bump; p.surface = b.surface; p.crashed = b.crashed; p.boost = b.boost; p.boosting = b.boosting; p.fuel = b.fuel;
    p.headlights = b.spec.bike || !!st.env.night || st.env.lamps > 0.5 || st.env.mist > 0.3 || st.env.rain > 0.4;
  }

  return { road, player, body: b, traffic, wild, pilot, step, reset, setVehicle, respawn, carryOn, get way() { return way; }, get goal() { return goal; }, publish, setTraffic: (name, make) => traffic.setCount(POOL_SIZE[name] ?? 26, make), get jumps() { return jump; }, get kind() { return kindNow; } };
}
