// A run nobody drove: a steady rider on the racing side of their own lane, at a set pace. Used for the race in the story.
import { createTrack, FIELDS } from './recorder.js';
import { clamp } from '../core/noise.js';

/** pace 1 = a good rider on an empty road; time = scale the whole run to take this many seconds */
export function rivalTrack(road, { start, goal, vehicle, time }) {
  const { route } = road, dir = goal > start ? 1 : -1, W = FIELDS.length, rows = [], table = road.speedTable(4.4, 3.6, 30), a = {}, b = {}; let s = start, u = 0, t = 0, n = 0; const dt = 0.1;
  while ((goal - s) * dir > 0 && n < 12000) {
    const want = table.at(s, dir); u += clamp(want - u, -3.6 * dt, 2.6 * dt); u = Math.max(0.5, u); const off = road.laneOff(s, dir, 2.2); route.pointAt(s, off, a); route.pointAt(clamp(s + dir * 1.5, 0, route.length), road.laneOff(s + dir * 1.5, dir, 2.2), b);
    const bend = route.curvatureAt(s) * dir, run = Math.hypot(b.x - a.x, b.z - a.z) || 1; rows.push([t, a.x, a.y, a.z, s, u, Math.atan2(b.x - a.x, b.z - a.z), Math.atan2(b.y - a.y, run), 0, clamp(Math.atan(u * u * bend / 9.81), -0.7, 0.7), clamp(bend * 6, -1, 1), want > u ? 0.7 : 0.2, want < u - 1 ? 0.5 : 0, 0]); s += dir * u * dt; t += dt; n++;
  }
  const k = time ? time / t : 1, d = new Float32Array(rows.length * W); rows.forEach((r, i) => { r[0] *= k; r[5] /= k; d.set(r, i * W); }); return createTrack({ vehicle, mode: 'story', dir }, d, rows.length);
}
