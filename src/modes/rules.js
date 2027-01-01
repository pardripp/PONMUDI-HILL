// The rules of one ride: stops and timetable, cargo, brake heat, lives, time limits. Runs inside the 120 Hz physics step and
// touches nothing but numbers, so the node tests drive it exactly like the game does. index.js shows what happens here.
import { clamp, smoothstep, noise2, rng } from '../core/noise.js';
import { VEHICLES } from '../core/config.js';
import { CARGO } from './list.js';

/** How much bite is left in brakes this hot (0 cold, 1 glowing) */
export const biteOf = (heat) => 1 - 0.72 * smoothstep(0.55, 1, heat);
/** How fast each vehicle gets through a route, compared with a steady driver: 1 = the 350 cc single */
const paceOf = (kind) => 520 / (VEHICLES[kind]?.par || 540);

/** Level ground on the left of the road, close to `near`, where a bus can stand and people can wait */
export function findStop(road, near) {
  const { route, terrain } = road; let best = null;
  for (let s = near - 110; s <= near + 110; s += 2) {
    if (s < 40 || s > route.length - 30) continue; let cost = Math.abs(s - near) * 0.02;
    for (let d = -12; d <= 12; d += 4) cost += Math.abs(route.curvatureAt(s + d)) * 12 + (route.pinAt(s + d) ? 6 : 0) + (route.onBridge(s + d, 4) ? 6 : 0);
    for (const d of [-2, 0, 2, 4]) { const w = route.halfWidthAt(s + d) + 1.3, q = route.pointAt(s + d, -w), g = terrain.height(q.x, q.z); cost += Math.abs(g - q.y) * 3 + (road.isBarrier(s + d, -1) ? 6 : 0); }
    if (!best || cost < best.cost) best = { s, cost };
  }
  return best.s;
}

/**
 * cfg: see rideFor() in list.js and the chapters in story.js.
 * env: { road, state, bus, core() }. bus gets 'mode:*' events for sound and the display.
 */
export function createRules(cfg, { road, state, bus, carryOn, herd, kind }) {
  const { route } = road, dir = cfg.dir || 1, r = rng(900 + (cfg.start | 0)), pace = (cfg.pace || 10) * paceOf(kind), say = (t, d) => bus.emit(`mode:${t}`, d);
  const R = { cfg, t: 0, over: false, failed: null, fade: 1, heat: 0, hottest: 0, cargo: 100, lives: cfg.lives || 0, mercy: 0, distance: 0, lap: 0, blank: 0, score: 0, close: 0, upset: 0, stop: null, limit: cfg.limit || 0, par: 0 };
  const fail = (why) => { if (R.over) return; R.over = true; R.failed = why; };

  // ---------------------------------------------------------------- bus stops
  const stops = R.stops = (cfg.stops || []).map((q, i, all) => ({ ...q, i, last: i === all.length - 1, s: q.s ?? findStop(road, q.near), wait: 0, off: 0, on: 0, due: 0, at: null, state: 'ahead' }));
  const B = R.busload = { aboard: 0, carried: 0, lost: 0, onTime: 0, served: 0, missed: 0, comfort: 100, doors: false, timer: 0, moving: 0 };
  { let from = cfg.start, due = 0; for (const q of stops) { due += Math.abs(q.s - from) / (pace / paceOf('ksrtc') * paceOf(kind)) + (q.i ? 9 : 4); from = q.s; q.due = Math.ceil(due / 5) * 5; q.wait = q.last ? 0 : 3 + Math.floor(r() * 5); } if (stops.length) R.stop = stops[0]; }
  /** People who want to get off here: everyone at the last stop, a few on the way */
  const leaving = (q) => (q.last ? B.aboard : q.i ? Math.min(B.aboard, Math.floor(r() * 4)) : 0);
  function busStep(dt, b) {
    const q = R.stop; if (!q) return; const d = (q.s - b.s) * dir, inBox = Math.abs(d) < 7.5 && b.off * dir < -0.6, still = Math.abs(b.u) < 0.25;
    if (q.state === 'ahead' && inBox && still) { q.state = 'boarding'; q.at = R.t; q.off = leaving(q); q.on = Math.min(q.wait, 48 - B.aboard + q.off); B.doors = true; B.timer = 0.7; const late = R.t - q.due; if (late <= 5) B.onTime++; B.served++; say('stop', { stop: q, late }); }
    if (q.state === 'boarding') {
      if (Math.abs(b.u) > 0.8) { B.lost += q.on; if (q.on) say('left', { n: q.on }); q.on = 0; q.off = 0; }
      else if ((B.timer -= dt) <= 0) { if (q.off > 0) { q.off--; B.aboard--; B.carried++; B.timer = 0.34; say('alight', q); } else if (q.on > 0) { q.on--; q.wait--; B.aboard++; B.timer = 0.5; say('board', q); } }
      if (q.on <= 0 && q.off <= 0) { q.state = 'done'; B.doors = false; say('doors', { stop: q }); if (q.last) { R.over = true; return; } R.stop = stops[q.i + 1]; }
    } else if (d < -22) { q.state = 'missed'; B.missed++; B.lost += q.wait; say('missed', { stop: q }); if (cfg.needAll) fail('missed'); else if (q.last) { B.lost += B.aboard; R.over = true; } else R.stop = stops[q.i + 1]; }
    // comfort: standing passengers hate hard braking and being thrown about in bends
    const rough = Math.max(0, Math.abs(b.accLat) - 4.4) * 1.1 + Math.max(0, -b.accLon - 5.6) * 1.3; if (B.aboard && rough > 0) B.comfort = Math.max(0, B.comfort - rough * 2.2 * dt);
  }

  // ---------------------------------------------------------------- everything else
  const cargo = cfg.cargo ? CARGO[cfg.cargo] : null;
  const spoil = (n) => { if (!cargo || n <= 0) return; const was = R.cargo; R.cargo = Math.max(0, was - n); if (Math.floor(was / 10) !== Math.floor(R.cargo / 10)) say('cargo', { left: R.cargo }); if (R.cargo <= 0) fail('cargo'); };
  const offs = [bus.on('hit', (e) => {
    if (state.mode !== 'ride' || state.rules !== R || R.over) return;
    if (cargo) spoil(Math.max(0, e.force - 0.8) * cargo.hit); if (stops.length && B.aboard) B.comfort = Math.max(0, B.comfort - Math.max(0, e.force - 1) * 3);
    if (R.lives && e.with !== 'ground' && e.force > 1.6 && R.mercy <= 0) { R.lives--; R.mercy = 2.5; say('life', { left: R.lives }); if (R.lives <= 0) fail('lives'); }
  }), bus.on('overtake', (e) => { if (state.rules === R) R.score += 50 * Math.min(5, e.streak || 1); }), bus.on('close', () => { if (state.rules === R) { R.close++; R.score += 80; } }), bus.on('wild:horn', () => { if (state.rules === R) { R.upset++; if (cfg.noHorn) fail('horn'); } })];

  let wrap = 0, lastS = cfg.start;
  /** The road ends but the ride does not: mist closes in near the top, and it opens again in the village with more traffic */
  function endlessStep(dt, b) {
    const moved = (b.s - lastS) * dir; if (Math.abs(moved) < 5) { R.distance += Math.max(0, moved); R.score += Math.max(0, moved) * (0.5 + Math.abs(b.u) / 30); } lastS = b.s;
    if (!wrap && b.s > route.finishS - 40) wrap = 1; if (wrap === 1) { R.blank = Math.min(1, R.blank + dt / 0.9); if (R.blank >= 1) { wrap = 2; R.lap++; carryOn(START_AGAIN, trafficFor(R.lap)); lastS = START_AGAIN; say('lap', { lap: R.lap }); } } else if (wrap === 2) { R.blank -= dt / 1.4; if (R.blank <= 0) { R.blank = 0; wrap = 0; } }
  }

  let met = false;
  R.step = (dt, b) => {
    if (R.over) return; R.t += dt; R.mercy = Math.max(0, R.mercy - dt);
    if (cfg.brakes) { // heat per kilogram goes in with every metre braked and leaves with the air rushing past
      const S = b.spec, u = Math.abs(b.u), work = (b.brake * S.brake * R.fade + b.hand * 3) * u; R.heat = clamp(R.heat + (work / 480 - R.heat * (0.016 + 0.0016 * u)) * dt, 0, 1); R.hottest = Math.max(R.hottest, R.heat); const was = R.fade; R.fade = biteOf(R.heat); if (R.fade < 0.72 && was >= 0.72) say('hot', {}); if (cfg.keepCool && R.heat >= 0.99) fail('brakes');
    }
    if (cargo) { const a = Math.max(0, Math.abs(b.accLat) - cargo.lat) + Math.max(0, Math.abs(b.accLon) - cargo.lon) + (b.surface === 'road' ? 0 : Math.max(0, Math.abs(b.u) - 5) * 0.16); spoil(a * cargo.rate * dt); if (b.crashed) spoil(40 * dt); }
    if (cfg.herd && !met && (cfg.herd.at - b.s) * dir < 130) { met = true; herd?.(cfg.herd.kind, cfg.herd.at); } // someone is waiting to cross
    if (stops.length) busStep(dt, b); if (cfg.endless) endlessStep(dt, b);
    if (R.limit && R.t > R.limit) fail('time');
  };
  const length = Math.abs((cfg.goal ?? stops.at(-1)?.s ?? 0) - cfg.start); R.par = stops.length ? stops.at(-1).due : cfg.endless ? 0 : length / pace + 4;

  /** Stars and facts for the finish board. base = what main.js counts for every ride */
  R.result = (base) => {
    const late = R.t / R.par; let stars = 1;
    if (stops.length) { const share = B.served / stops.length, punctual = B.onTime / stops.length; stars = 1 + (share >= 0.75 && punctual >= 0.5) + (share === 1 && punctual >= 0.85 && B.comfort >= 70); } else if (cargo) stars = 1 + (R.cargo >= 60 && late < 1.3) + (R.cargo >= 85 && late < 1.08);
    else if (cfg.endless) stars = 1 + (R.score >= 6000) + (R.score >= 15000); else if (cfg.id === 'climb') stars = base.stars; else stars = 1 + (late < 1.2) + (late < 1 && base.hits <= 3);
    if (cfg.rivalTime) { stars = R.t < cfg.rivalTime ? 3 : 0; if (!stars) R.failed ||= 'rival'; }
    if (R.failed && !cfg.endless) stars = 0;
    return { ...base, mode: cfg.id, option: cfg.option || null, time: R.t, failed: R.failed, stars, score: cfg.endless ? Math.round(R.score) : stops.length ? B.carried : cargo ? Math.round(R.cargo) : null, cargo: cargo ? Math.round(R.cargo) : null, load: cfg.cargo || null, distance: Math.round(R.distance), hottest: R.hottest, bus: stops.length ? { ...B, stops: stops.length } : null, close: R.close };
  };
  R.dispose = () => offs.forEach((f) => f());
  return R;
}
const START_AGAIN = 40;
/** Endless traffic: every lap packs the same number of vehicles onto a shorter piece of road */
export const trafficFor = (lap) => ({ ahead: Math.max(330, 470 - 45 * lap), behind: 220, same: Math.min(0.6, 0.5 + 0.03 * lap) });
/** Fog on the night road: thick patches with clearer air between them */
export const nightMist = (s) => 0.0035 + 0.016 * smoothstep(0.42, 0.74, noise2(s * 0.0042, 31.7));
