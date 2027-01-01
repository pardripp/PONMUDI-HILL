// Drives the player's vehicle in the menu, in demo mode and after the finish: pure pursuit along the lane,
// speed from the bend table, and the same road manners as the traffic.
import { clamp, angDiff } from '../core/noise.js';
import { G, ROLL } from './specs.js';

export function createAutopilot(road, traffic) {
  const { route } = road, out = { delta: 0, throttle: 0, brake: 0 }; let kind = null, table = null, line = 0, pass = null, slowT = 0, passT = 0;
  const q = {};
  function reset(b) { line = b ? b.off : -route.laneOff; pass = null; slowT = passT = 0; }

  /** pace 1 = relaxed. stopAt = road position to stop at, or null */
  function drive(b, dt, { pace = 1, stopAt = null } = {}) {
    const S = b.spec, me = traffic.me; if (kind !== S.kind + pace) { kind = S.kind + pace; table = road.speedTable(S.autoLat * pace * pace, S.bike ? 2.8 : 1.8, Math.min(S.vmax * 0.92, S.len > 6 ? 20 : 25)); }
    const u = b.u, big = S.len > 6; me.passAcc = S.acc * 0.6; let vDes = table.at(b.s + u * 0.15, 1), acc = 9; // acc = most acceleration traffic ahead allows

    // --- where across the road
    let aim = road.laneOff(b.s + clamp(u * 0.7, 0, 12), 1, S.len); const w = route.halfWidthAt(b.s), lim = w + 0.2 - S.hw; let sq = 0;
    if (pass) { passT += dt; const rel = pass.s - b.s; if (!pass.active || rel < -(pass.hl + S.hl + 3) || rel > 70 || passT > 16) { pass = null; passT = 0; } else { const l = traffic.passLine(me, pass); if (Number.isNaN(l)) pass = null; else aim = l; } }
    traffic.span(me, b.off); const lo0 = me.lo, hi0 = me.hi; traffic.span(me, aim); const loA = me.lo, hiA = me.hi;
    let lead = null, leadGap = 1e9;
    for (const o of traffic.extras) if (o.active) { const gap = o.s - b.s - S.hl - o.hl; if (gap > -2 && gap < 110) { const st = 5 + Math.max(0, u * 1.1 + u * u / 4.2); acc = Math.min(acc, 2 * (1 - (u / Math.max(vDes, 1)) ** 4 - (st / Math.max(0.3, gap)) ** 2)); if (gap < 40) slowT = 0; } }
    for (const o of traffic.list) {
      if (!o.active) continue; const rel = o.s - b.s; if (rel < -o.hl - S.hl || rel > 110) continue; traffic.span(o);
      if (!pass && o.sdot < 0.5 && o.dir < 0) { const need = hiA - (o.lo - 0.35); if (need > 0 && need < 2.5 && rel < 60) sq = Math.max(sq, need); }
      if (rel <= 0 || Math.max(hi0, hiA - 0.2) + 0.1 < o.lo || Math.min(lo0, loA + 0.2) - 0.1 > o.hi) continue;
      const gap = rel - S.hl - o.hl; if (o === pass && gap < 0) continue; const vo = o.sdot, dv = u - vo, st = (vo < -0.5 ? 3 : 2) + Math.max(0, u * 1.1 + u * dv / 4.2);
      acc = Math.min(acc, 2 * (1 - (u / Math.max(vDes, 1)) ** 4 - (st / Math.max(0.3, gap)) ** 2)); if (gap < leadGap) { leadGap = gap; lead = o; }
    }
    if (big) for (let p = 1; p <= 22; p++) if (b.s < route.pinStart[p] + 2) { // do not meet another long vehicle inside a hairpin
      const stop = route.pinStart[p] - 8 - S.hl, d = stop - b.s; if (d < 45 && d > -3 && traffic.list.some((o) => o.active && o.pin === p && o.dir < 0 && o.s > b.s)) acc = Math.min(acc, d < 1 ? -3 : 2 * (1 - ((1 + Math.max(0, u + u * u / 4)) / d) ** 2)); break;
    }
    if (lead && leadGap < 25 && lead.sdot > -0.5 && lead.sdot < vDes * 0.7) slowT += dt; else slowT = Math.max(0, slowT - dt);
    if (!pass && lead && slowT > 1.6 && leadGap > 0.8 && !(lead.pause > 1.5) && (!big || lead.sdot < 6)) { const l = traffic.passLine(me, lead); if (!Number.isNaN(l) && traffic.clearToPass(me, lead, Math.min(S.vmax * 0.85, 26, Math.max(9, u + (big ? 4 : 8))), 2)) { pass = lead; passT = 0; slowT = 0; } }
    if (sq) aim = -Math.min(lim, Math.abs(aim) + sq);
    line += clamp(aim - line, -1.5 * dt, 1.5 * dt); line = clamp(line, -lim, lim);

    // --- steering: aim the rear axle at a point down the lane
    const rx = b.x - Math.sin(b.h) * S.axle, rz = b.z - Math.cos(b.h) * S.axle, L = 2 * S.axle, Ld = S.bike ? clamp(0.55 * u + 2, 2.6, 14) : clamp(0.6 * u + 5.5, 7, 17);
    route.pointAt(b.s - S.axle + Ld, line, q); const dx = q.x - rx, dz = q.z - rz, D = Math.hypot(dx, dz) || 1, al = angDiff(Math.atan2(dx, dz), b.h); out.delta = Math.atan(2 * L * Math.sin(clamp(al, -1.4, 1.4)) / D);

    // --- pedals
    if (stopAt !== null) { const d = stopAt - b.s; vDes = Math.min(vDes, d < 0.3 ? 0 : Math.sqrt(2 * 2.2 * d)); if (u > vDes) acc = Math.min(acc, -Math.max(2.2, u * u / (2 * Math.max(0.5, d)))); }
    const a = Math.min(clamp((vDes - u) * 1.4, -4.5, Math.min(S.acc, 4.5)), acc);
    const need = a + G * Math.sin(b.pitch) + ROLL + S.drag * u * u; out.throttle = need > 0 && vDes > 0.05 ? clamp(need / Math.min(S.acc, S.power / Math.max(1, u)), 0, 1) : 0;
    out.brake = a < -0.4 && need < S.engBrake * -0.4 ? clamp(-need / S.brake, 0, 1) : 0; if (vDes < 0.05 || (acc < 0 && u < 0.4)) { out.throttle = 0; out.brake = 0; } // stopped: the hill hold keeps us
    if (out.brake > 0 && u < 0.4) out.brake = 0;
    return out;
  }
  /** A calm stop in the lane, in either direction: after a finish on the way down */
  function rollOut(b, way, stopAt) {
    const S = b.spec, L = 2 * S.axle, Ld = clamp(0.6 * Math.abs(b.u) + (S.bike ? 2.6 : 5.5), 3, 17), rx = b.x - Math.sin(b.h) * S.axle, rz = b.z - Math.cos(b.h) * S.axle, s = clamp(b.s + way * (Ld - S.axle), 0, road.length);
    route.pointAt(s, road.laneOff(s, way, S.len), q); const dx = q.x - rx, dz = q.z - rz, al = angDiff(Math.atan2(dx, dz), b.h); out.delta = Math.atan(2 * L * Math.sin(clamp(al, -1.4, 1.4)) / (Math.hypot(dx, dz) || 1));
    const d = Math.max(0.3, (stopAt - b.s) * way); out.throttle = 0; out.brake = b.u > 0.4 ? clamp(b.u * b.u / (2 * d) / S.brake + 0.05, 0.05, 1) : 0; return out;
  }
  return { drive, rollOut, reset, get passing() { return pass; } };
}
