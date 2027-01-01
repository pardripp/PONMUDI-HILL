// Shared set-up for the driving tests: the real route, terrain and barriers, no browser.
import { route } from '../../core/route.js';
import { loadTerrain } from '../../core/terrain.js';
import { createBus } from '../../core/bus.js';
import { createCore } from '../core.js';
import { boxOverlap } from '../collisions.js';

export const terrain = await loadTerrain(); export { route };
export const DT = 1 / 120;

export function makeGame({ vehicle = 'ksrtc', traffic = 'high', s = route.startS, mode = 'ride', auto = false, steer = 1 } = {}) {
  const bus = createBus(), state = { mode, vehicle, traffic: [], hits: 0, topSpeed: 0, pinsDone: 0, env: { mist: 0, rain: 0, wet: 0 }, rideTime: 0, luck: () => 1 }, log = [];
  const input = { steer: 0, throttle: 0, brake: 0, handbrake: 0, boost: false, horn: false, reverseGear: false };
  for (const e of ['pin', 'finish', 'hit', 'respawn', 'gear', 'horn', 'overtake', 'close', 'wild', 'animal']) bus.on(e, (d) => log.push([e, d, state.time]));
  const core = createCore({ route, terrain, state, bus, settings: { steer }, input });
  if (traffic) core.setTraffic(traffic); core.reset({ s, vehicle, auto });
  const view = { x: 0, y: 0, z: 0, fx: 0, fz: 1 }; state.time = 0;
  const g = { core, bus, state, input, log, b: core.body, list: state.traffic, view,
    step() { state.time += DT; const b = core.body; view.fx = Math.sin(b.h); view.fz = Math.cos(b.h); view.x = b.x - view.fx * 9; view.z = b.z - view.fz * 9; view.y = b.y + 4; if (traffic) core.traffic.setView(view); core.step(DT); },
    run(sec, each) { for (let t = 0; t < sec; t += DT) { each?.(t); g.step(); } },
    count: (n) => log.filter((l) => l[0] === n).length,
    /** deepest overlap between any two boxes right now */
    overlap() { let m = 0, who = null; const A = [core.body, ...state.traffic.filter((v) => v.active)]; for (let i = 0; i < A.length; i++) for (let j = i + 1; j < A.length; j++) { const d = boxOverlap(A[i], A[j]); if (d > m) { m = d; who = [i ? A[i].kind + A[i].id : 'player', A[j].kind + A[j].id]; } } return { depth: m, who }; },
    bad() { const b = core.body; return ![b.x, b.y, b.z, b.h, b.vx, b.vz, b.r, b.s, b.off, b.pitch, b.roll, b.lean, b.rpm].every(Number.isFinite) || state.traffic.some((v) => v.active && ![v.x, v.y, v.z, v.h, v.s, v.off, v.speed, v.rpm, v.lean].every(Number.isFinite)); },
  };
  return g;
}

/** An ordinary keyboard player: keys are fully on or fully off, every decision arrives late, brakes for bends and queues */
export function crudeHuman(g, { delay = 0.2, tap = 0.06, pace = 1 } = {}) {
  const queue = [], q = {}; let t = 0, next = 0, table = null, kind = null, stood = 0;
  return () => {
    stood = Math.abs(g.b.u) < 0.4 ? stood + DT : Math.max(0, stood - DT * 3); if (stood > 25) { stood = 0; g.bus.emit('cmd:respawn'); } // nose to nose with a lorry: anyone would press T
    t += DT; const b = g.b, I = g.input, S = b.spec; if (kind !== S.kind) { kind = S.kind; table = g.core.road.speedTable(S.aSteer * 0.42 * pace, S.brake * 0.3, S.vmax); }
    if (t >= next) {
      next = t + tap; const u = Math.abs(b.u), look = Math.max(S.len > 6 ? 7 : 4.5, u * 0.55), px = b.x + b.vx * delay, pz = b.z + b.vz * delay, ph = b.h + b.r * delay, s = b.s + b.u * delay + look; route.pointAt( // people steer for where they will be
        s, S.len > 6 ? -1.6 : -1.75, q);
      // steer = how hard the bend ahead needs turning, compared with what full lock gives now
      let e = Math.atan2(q.x - px, q.z - pz) - ph; e = Math.atan2(Math.sin(e), Math.cos(e)); const need = 2 * Math.sin(e) / Math.hypot(q.x - px, q.z - pz) * u, turn = Math.min(S.aSteer / Math.max(u, 1), u * Math.tan(S.lock) / S.wheelbase); // turn rate wanted, available
      let gap = 1e9, vo = 0; for (const v of [...g.list, ...g.core.traffic.extras]) { if (!v.active) continue; const d = v.s - b.s - v.hl - S.hl; if (d > -1 && d < gap && (v.wild || Math.abs(v.off - b.off) < v.hw + S.hw + (stood > 5 ? 0.05 : 0.4))) { gap = d; vo = v.sdot; } }
      const safe = Math.min(table.at(b.s + u * (delay + 0.25), 1), Math.max(0, vo) + Math.sqrt(2 * S.brake * 0.35 * Math.max(0, gap - 4 - u * delay)));
      queue.push([t + delay, Math.max(-1, Math.min(1, need / Math.max(0.05, turn))), u > safe * 1.06 + 0.3 ? -1 : u < safe ? 1 : 0]);
    }
    // the finger taps: a wanted half turn is the key held half of the time
    while (queue.length && queue[0][0] <= t) { const o = queue.shift(); I.want = o[1]; I.throttle = o[2] > 0 ? 1 : 0; I.brake = o[2] < 0 && b.u > 0.5 ? 1 : 0; }
    const phase = (t * 7) % 1, w = I.want || 0; I.steer = Math.abs(w) < 0.06 ? 0 : phase < Math.abs(w) ? Math.sign(w) : 0;
  };
}
