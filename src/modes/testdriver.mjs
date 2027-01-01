// An ordinary driver for the tests, up or down the hill: late decisions, brakes for bends and queues, stops where told.
import { clamp, angDiff } from '../core/noise.js';
import { makeGame, DT } from '../sim/tests/harness.mjs';
import { createRules } from './rules.js';

export function modeGame(cfg, { vehicle = 'bullet', traffic = 'medium', tune } = {}) {
  const g = makeGame({ vehicle, traffic }), says = []; if (tune) g.core.traffic.tune(tune);
  for (const e of ['stop', 'board', 'alight', 'missed', 'left', 'life', 'hot', 'lap', 'cargo']) g.bus.on(`mode:${e}`, (d) => says.push([e, d]));
  const rules = g.state.rules = createRules(cfg, { road: g.core.road, state: g.state, bus: g.bus, kind: vehicle, carryOn: (s, t) => { g.core.traffic.tune(t); g.core.carryOn(s); }, herd: (k, s) => g.core.wild.start(k, s) });
  g.core.reset({ s: cfg.start, dir: cfg.dir || 1, finish: cfg.goal, vehicle }); g.log.length = 0; return Object.assign(g, { rules, says });
}
export function driver(g, { pace = 1, way = 1, delay = 0.15 } = {}) {
  const { road, traffic } = g.core, { route } = road, q = {}; let table = null, t = 0, next = 0, stuck = 0, o = { steer: 0, go: 0, stop: 0 };
  return () => {
    const b = g.b, S = b.spec, I = g.input; table ||= road.speedTable(S.aSteer * 0.45 * pace * pace, 2.6 * pace, Math.min(S.vmax, 25 * pace)); t += DT;
    if (t >= next) { next = t + delay; const u = Math.max(0.1, b.u), look = Math.max(S.len > 6 ? 8 : 5, u * 0.6), s = clamp(b.s + way * look, 1, road.length - 1); route.pointAt(s, road.laneOff(s, way, S.len), q);
      const px = b.x + b.vx * delay, pz = b.z + b.vz * delay, e = angDiff(Math.atan2(q.x - px, q.z - pz), b.h + b.r * delay * 0.5), need = 2 * Math.sin(e) / Math.hypot(q.x - px, q.z - pz) * u, turn = Math.min(S.aSteer / Math.max(u, 1), u * Math.tan(S.lock * S.turn) / S.wheelbase);
      let want = table.at(b.s + way * u * 0.3, way); const st = g.rules?.stop; if (st && st.state !== 'done') { const d = (st.s - b.s) * way; want = Math.min(want, st.state === 'boarding' || Math.abs(d) < 2 ? 0 : d > 0 ? Math.sqrt(2 * 1.6 * d) : 2); }
      for (const v of [...g.list, ...traffic.extras]) if (v.active) { const d = (v.s - b.s) * way - v.hl - S.hl; if (d > -1 && d < 60 && (v.wild || Math.abs(v.off - b.off) < v.hw + S.hw + 0.3)) want = Math.min(want, Math.max(0, v.sdot * way - (d < 4 ? 1.2 : 0)) + Math.sqrt(2 * 2.5 * Math.max(0, d - 4))); }
      o = { steer: clamp(need / Math.max(0.05, turn), -1, 1), go: b.u < want - 0.2 ? 1 : 0, stop: b.u > want * 1.05 + 0.3 ? clamp((b.u - want) / 3, 0.25, 1) : 0 }; if (want < 0.1 && b.u < 0.5) { o.go = 0; o.stop = b.u > 0.1 ? 0.5 : 0; }
      stuck = b.u < 0.3 && !st ? stuck + delay : 0; if (stuck > 25) { g.bus.emit('cmd:respawn'); traffic.clear(); stuck = 0; } }
    I.steer = o.steer; I.analog = true; I.throttle = o.go; I.brake = o.stop;
  };
}
/** Drive until the rules or the finish line end the ride */
export function play(g, max = 1500, opt = {}) {
  let done = false; const off = g.bus.on('finish', () => { done = true; }), d = driver(g, { way: g.rules.cfg.dir || 1, ...opt }); let time = 0, far = 0, bad = false;
  while (!done && time < max) { d(); g.step(); time += DT; g.state.rideTime = time; far = Math.max(far, Math.abs(g.b.off)); if ((time * 120 | 0) % 240 === 0 && g.bad()) { bad = true; break; } } off();
  return { done, time, bad, far, res: g.rules.result({ vehicle: g.core.kind, hits: g.state.hits, overtakes: g.state.overtakes, time }) };
}
