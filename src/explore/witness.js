// What was around you: the recorder (src/modes/recorder.js) keeps your own run, this keeps the traffic and the animals near it,
// so a replay shows the same road. Plain numbers in memory, never saved. Ten looks a second, blended in between.
import { lerp, angDiff } from '../core/noise.js';

const W = 14, GAP = 0.095, NEAR = 170, LONG = 30 * 60; // after half an hour it stops, so memory stays small
const ACTS = ['walk', 'edge', 'hold', 'flee', 'leave'], KINDS = ['elephant', 'tiger', 'gaur', 'deer', 'boar', 'peacock', 'tahr', 'cow'], BEAST = 1000;
//        slot x y z h pitch roll lean speed steer brake rpm accLon look
// animals: 1000 + id, x y z h scale gait look speed act call kind rare -

export function createTape(times, starts, data, n, rows, moments) {
  let hint = 0; const get = (r, k) => data[r * W + k], A = new Map();
  const blend = (r, q, f, o) => { o.x = lerp(get(r, 1), get(q, 1), f); o.y = lerp(get(r, 2), get(q, 2), f); o.z = lerp(get(r, 3), get(q, 3), f); o.heading = o.h = get(r, 4) + angDiff(get(q, 4), get(r, 4)) * f; return o; };
  return {
    moments, duration: n ? times[n - 1] : 0,
    /** Calls car(slot, pose) and beast(id, pose) for everything that was near at time t. The pose object is reused */
    at(t, car, beast) {
      if (!n || t > times[n - 1] + 0.5) return; if (times[hint] > t) hint = 0; if (hint + 64 < n && times[hint + 64] < t) { let a = hint, b = n - 1; while (b - a > 1) { const m = (a + b) >> 1; if (times[m] <= t) a = m; else b = m; } hint = a; } while (hint + 1 < n && times[hint + 1] <= t) hint++;
      const i = hint, j = Math.min(n - 1, i + 1), end = (k) => (k + 1 < n ? starts[k + 1] : rows), f = j > i ? Math.min(1, Math.max(0, (t - times[i]) / (times[j] - times[i]))) : 0; A.clear(); for (let r = starts[j]; r < end(j); r++) A.set(get(r, 0), r);
      for (let r = starts[i]; r < end(i); r++) {
        const id = get(r, 0); let q = A.get(id) ?? r; if (Math.hypot(get(q, 1) - get(r, 1), get(q, 3) - get(r, 3)) > 9) q = r; const o = blend(r, q, f, {}), L = (k) => lerp(get(r, k), get(q, k), f);
        if (id < BEAST) { o.pitch = L(5); o.roll = L(6); o.lean = L(7); o.speed = L(8); o.steer = L(9); o.brake = get(r, 10); o.rpm = L(11); o.accLon = L(12); o.look = get(r, 13); car(id, o); }
        else { o.scale = get(r, 5); o.gait = L(6); o.look = L(7); o.speed = L(8); o.act = ACTS[get(r, 9)]; o.call = get(r, 10); o.species = KINDS[get(r, 11)]; o.rare = get(r, 12) === 1; beast(id - BEAST, o); }
      }
    },
  };
}

export function createWitness() {
  let times = [], starts = [], data = new Float32Array(W * 4096), rows = 0, on = false, moments = [], last = null;
  const room = () => { if ((rows + 1) * W > data.length) { const d = new Float32Array(data.length * 2); d.set(data); data = d; } };
  return {
    get last() { return last; },
    start() { times = []; starts = []; rows = 0; moments = []; last = null; on = true; },
    see(t, me, cars, beasts, rare) {
      if (!on || t > LONG || (times.length && t < times[times.length - 1] + GAP)) return; times.push(t); starts.push(rows);
      for (const v of cars) { if (!v.active || Math.abs(v.x - me.x) > NEAR || Math.abs(v.z - me.z) > NEAR) continue; room(); data.set([v.id, v.x, v.y, v.z, v.h, v.pitch, v.roll, v.lean || 0, v.speed, v.steer || 0, v.brake || 0, v.rpm || 0, v.accLon || 0, v.look || 0], rows++ * W); }
      for (const a of beasts || []) { if (!a.active || Math.abs(a.x - me.x) > NEAR || Math.abs(a.z - me.z) > NEAR) continue; room(); data.set([BEAST + a.id, a.x, a.y, a.z, a.h, a.scale, a.gait, a.look || 0, a.speed, Math.max(0, ACTS.indexOf(a.act)), a.call > 0 ? 1 : 0, KINDS.indexOf(a.species), rare ? 1 : 0], rows++ * W); }
    },
    /** Something worth jumping to. Close ones of the same kind count once */
    mark(t, kind, label) { if (on && !moments.some((m) => m.kind === kind && t - m.t < 6)) moments.push({ t, kind, label }); },
    stop() { if (on) { on = false; last = createTape(times, starts, data.slice(0, rows * W), times.length, rows, moments); data = new Float32Array(W * 4096); } return last; },
  };
}
