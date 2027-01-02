// Drivers for the tests, up or down the hill. They see only what a player sees and act late, like a player.
// keys: brakes are on or off, as on a keyboard or a touch pedal.
//   calm: keeps to the lane, follows queues.   good: brakes later, uses boost and overtakes where the road ahead is clear.
import { clamp, angDiff, damp } from '../core/noise.js';
import { makeGame, DT } from '../sim/tests/harness.mjs';
import { createRules } from './rules.js';

export function modeGame(cfg, { vehicle = 'bullet', traffic = 'medium', tune } = {}) {
  const g = makeGame({ vehicle, traffic }), says = []; if (tune) g.core.traffic.tune(tune);
  for (const e of ['stop', 'board', 'alight', 'missed', 'left', 'life', 'hot', 'lap', 'cargo', 'check', 'ask', 'answer', 'lamp']) g.bus.on(`mode:${e}`, (d) => says.push([e, d]));
  const rules = g.state.rules = createRules(cfg, { road: g.core.road, state: g.state, bus: g.bus, kind: vehicle, carryOn: (s, t) => { g.core.traffic.tune(t); g.core.carryOn(s); }, herd: (k, s) => g.core.wild.start(k, s) });
  g.core.reset({ s: cfg.start, dir: cfg.dir || 1, finish: cfg.goal, vehicle }); g.log.length = 0; return Object.assign(g, { rules, says });
}
export const SKILL = { calm: { pace: 1, lat: 0.45, slow: 2.6, top: 25, pass: false }, good: { pace: 1, lat: 0.62, slow: 4.4, top: 32, pass: true } };
export function driver(g, { pace = 1, way = 1, delay = 0.15, skill = 'calm', keys = true } = {}) {
  const K = SKILL[skill], { road, traffic } = g.core, { route } = road, q = {}; let table = null, t = 0, next = 0, stuck = 0, out = 0, wantOut = 0, o = { steer: 0, go: 0, stop: 0, boost: false };
  return () => {
    const b = g.b, S = b.spec, I = g.input; table ||= road.speedTable(S.aSteer * K.lat * pace * pace, K.slow * pace, Math.min(S.vmax * (K.pass ? 1.25 : 1), K.top * pace)); t += DT; out = damp(out, wantOut, 3, DT);
    if (t >= next) { next = t + delay; const u = Math.max(0.1, b.u), look = Math.max(S.len > 6 ? 8 : 5, u * 0.6), s = clamp(b.s + way * look, 1, road.length - 1), all = [...g.list, ...traffic.extras].filter((v) => v.active), base = road.laneOff(s, way, S.len);
      const st = g.rules?.stop && g.rules.stop.state !== 'done' ? g.rules.stop : null, bite = g.rules?.fade ?? 1, hot = g.rules?.cfg.brakes ? g.rules.heat : 0, free = table.at(b.s + way * u * 0.3, way) * (1 - 0.35 * clamp((hot - 0.35) / 0.4, 0, 1)), grab = (K.pass ? 4 : 2.5) * bite; let want = free, lead = null, leadD = 1e9, oncoming = 1e9;
      if (st) { const d = (st.s - b.s) * way; want = Math.min(want, st.state === 'boarding' || Math.abs(d) < 2 ? 0 : d > 0 ? Math.sqrt(2 * (K.pass ? 2.4 : 1.6) * d) : 2); }
      const lamp = g.rules?.lamp; if (lamp) { const d = (lamp.s - b.s) * way; if (d < 60) want = Math.min(want, Math.sqrt(49 + 2 * 3 * Math.max(0, d - 4))); }
      for (const v of all) { const d = (v.s - b.s) * way - v.hl - S.hl; if (v.wild) { if (d > -1 && d < 60) want = Math.min(want, Math.sqrt(2 * 2.5 * Math.max(0, d - 6))); continue; } if (v.dir === way) { if (d > -1 && d < leadD && (v.off - b.off) * way < 1.2) { lead = v; leadD = d; } } else if (d > -2 && d < oncoming) oncoming = d; }
      // overtake: a slower leader, no hairpin near, and nobody coming for as long as it takes
      let blind = false; for (let d = 0; d < 70; d += 10) if (route.pinAt(clamp(b.s + way * d, 0, route.length)) || Math.abs(route.curvatureAt(clamp(b.s + way * d, 0, route.length))) > 0.022) blind = true;
      const passing = wantOut > 0, room = lead ? (leadD + 2 * lead.hl + S.len + 8) / Math.max(1.5, Math.min(free, S.vmax) - Math.abs(lead.sdot)) : 0, need = (room * (u + 11) + 20) * 1.25;
      if (K.pass && lead && leadD < 22 && Math.abs(lead.sdot) < free - 2.5 && !st && !blind && (passing ? oncoming > 25 : oncoming > need)) wantOut = 1; else if (passing && (!lead || leadD > 22 || oncoming < 45 || blind) ) wantOut = 0;
      const mid = base + (way * (S.hw + (lead?.hw || 0.9) + 0.55) + (lead ? lead.off - base : 0)) * out; route.pointAt(s, clamp(mid, -3.1 + S.hw * 0.4, 3.1 - S.hw * 0.4), q);
      for (const v of all) if (!v.wild) { const d = (v.s - b.s) * way - v.hl - S.hl; if (d > -1 && d < 60 && Math.abs(v.off - b.off) < v.hw + S.hw + 0.3) want = Math.min(want, Math.max(0, v.sdot * way - (d < 5 ? 1.5 : 0)) + Math.sqrt(2 * grab * Math.max(0, d - 5))); }
      const px = b.x + b.vx * delay, pz = b.z + b.vz * delay, e = angDiff(Math.atan2(q.x - px, q.z - pz), b.h + b.r * delay * 0.5), turnNeed = 2 * Math.sin(e) / Math.hypot(q.x - px, q.z - pz) * u, turn = Math.min(S.aSteer / Math.max(u, 1), u * Math.tan(S.lock * S.turn) / S.wheelbase);
      o = { steer: clamp(turnNeed / Math.max(0.05, turn), -1, 1), go: b.u < want - 0.2 ? 1 : 0, stop: b.u > want * 1.05 + 0.3 ? (keys ? 1 : clamp((b.u - want) / 3, 0.25, 1)) : 0, boost: K.pass && b.u < want - 3 && (out > 0.3 || b.fuel > 0.6) }; if (want < 0.1 && b.u < 0.5) { o.go = 0; o.stop = b.u > 0.1 ? 0.5 : 0; }
      stuck = b.u < 0.3 && !st ? stuck + delay : 0; if (stuck > 25) { g.bus.emit('cmd:respawn'); traffic.clear(); stuck = 0; } }
    I.steer = o.steer; I.analog = true; I.throttle = o.go; I.brake = o.stop; I.boost = !!o.boost;
  };
}
/** Drive until the rules or the finish line end the ride */
export function play(g, max = 1500, opt = {}) {
  let done = false; const off = g.bus.on('finish', () => { done = true; }), d = driver(g, { way: g.rules.cfg.dir || 1, ...opt }); let time = 0, far = 0, bad = false;
  while (!done && time < max) { d(); g.step(); time += DT; g.state.rideTime = time; far = Math.max(far, Math.abs(g.b.off)); if ((time * 120 | 0) % 240 === 0 && g.bad()) { bad = true; break; } } off();
  return { done, time, bad, far, res: g.rules.result({ vehicle: g.core.kind, hits: g.state.hits, overtakes: g.state.overtakes, time }) };
}
