// Cameras. Plain numbers in, position + heading/pitch/roll/fov out, so it can be tested without a renderer.
// Every view is rebuilt each frame from a few smoothed values (yaw, height, distance), which is why it cannot jitter.
import { clamp, damp, lerp, angDiff, noise2, smoothstep } from '../core/noise.js';

// dist/up = where the camera sits, ahead/aim = the point it looks at, side = shift right so a big body never hides the road
const RIG = {
  ksrtc:    { chase: { dist: 13.8, up: 6.4, ahead: 13, aim: 0.6, side: 1.2, fov: 60, turn: 3.4 }, far: { dist: 21, up: 10.5, ahead: 12, aim: 0.5, side: 1.3, fov: 56, turn: 2.6 } },
  bullet:   { chase: { dist: 4.7, up: 2.3, ahead: 9, aim: 0.85, side: 0.25, fov: 62, turn: 5 }, far: { dist: 9.5, up: 4.4, ahead: 9, aim: 0.8, side: 0.4, fov: 58, turn: 3.6 } },
  splendor: { chase: { dist: 4.4, up: 2.2, ahead: 9, aim: 0.85, side: 0.25, fov: 62, turn: 5.4 }, far: { dist: 9, up: 4.2, ahead: 9, aim: 0.8, side: 0.4, fov: 58, turn: 3.8 } },
  kaadan:   { chase: { dist: 6.4, up: 2.9, ahead: 10, aim: 0.8, side: 0.4, fov: 62, turn: 4.6 }, far: { dist: 11.5, up: 5.2, ahead: 10, aim: 0.7, side: 0.6, fov: 58, turn: 3.4 } },
  scooty:   { chase: { dist: 4.3, up: 2.2, ahead: 9, aim: 0.85, side: 0.25, fov: 62, turn: 5.4 }, far: { dist: 9, up: 4.2, ahead: 9, aim: 0.8, side: 0.4, fov: 58, turn: 3.8 } },
  auto:     { chase: { dist: 5.6, up: 2.8, ahead: 10, aim: 0.8, side: 0.35, fov: 62, turn: 4.8 }, far: { dist: 10.5, up: 4.9, ahead: 10, aim: 0.7, side: 0.5, fov: 58, turn: 3.5 } },
  jeep:     { chase: { dist: 6.8, up: 3.1, ahead: 10, aim: 0.8, side: 0.45, fov: 62, turn: 4.5 }, far: { dist: 12, up: 5.4, ahead: 10, aim: 0.7, side: 0.6, fov: 58, turn: 3.3 } },
  pickup:   { chase: { dist: 7, up: 3.2, ahead: 10, aim: 0.8, side: 0.45, fov: 62, turn: 4.4 }, far: { dist: 12, up: 5.4, ahead: 10, aim: 0.7, side: 0.6, fov: 58, turn: 3.3 } },
  tractor:  { chase: { dist: 8.2, up: 3.8, ahead: 10, aim: 0.8, side: 0.6, fov: 61, turn: 4 }, far: { dist: 14, up: 6.4, ahead: 11, aim: 0.6, side: 0.8, fov: 57, turn: 3.1 } },
  van:      { chase: { dist: 8.2, up: 4, ahead: 11, aim: 0.7, side: 0.7, fov: 61, turn: 4 }, far: { dist: 14, up: 6.6, ahead: 11, aim: 0.6, side: 0.9, fov: 57, turn: 3 } },
  lorry:    { chase: { dist: 11, up: 5.4, ahead: 12, aim: 0.6, side: 1, fov: 60, turn: 3.6 }, far: { dist: 17.5, up: 8.8, ahead: 12, aim: 0.5, side: 1.1, fov: 56, turn: 2.8 } },
};
export const SCENIC = [700, 1040, 1720, 2740, 3920, 5080, 6060, 6440]; // where the menu film is shot

export function createCamera(road, st) {
  const { route, terrain } = road, tk = { s: 0, off: 0, over: 0 }, a = {}, c = {};
  const cam = { x: 0, y: 0, z: 0, h: 0, pitch: 0, roll: 0, fov: 60 };
  let fresh = true, mode = '', yaw = 0, py = 0, bend = 0, dist = 0, up = 0, side = 0, ahead = 0, fov = 60, lift = 0, shake = 0, t = 0, swayX = 0, swayZ = 0, heave = 0, orbit = 0, blend = 1; const from = { x: 0, y: 0, z: 0, h: 0, pitch: 0, fov: 60 };
  let shot = null, shotT = 0, shotN = 0; const ground = (x, z) => terrain.height(x, z);

  function aimAt(x, y, z) { const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z; cam.h = Math.atan2(dx, dz); cam.pitch = Math.atan2(dy, Math.hypot(dx, dz)); cam.roll = 0; }
  /** Keep a point over the road corridor, so it can never be inside the hillside, a tree or a wall */
  function overRoad(x, z, hint, room, out) {
    road.track(x, z, clamp(hint, 0, route.length), tk); const lim = route.halfWidthAt(tk.s) + room, ex = Math.abs(tk.off) - lim; out.x = x; out.z = z; if (ex <= 0) return;
    const h = route.headingAt(tk.s), g = Math.sign(tk.off) * ex; out.x += Math.cos(h) * g; out.z -= Math.sin(h) * g;
  }

  /** Behind the vehicle: chase and far */
  function follow(p, dt, R) {
    const snap = fresh, k = (cur, to, rate) => (snap ? to : damp(cur, to, rate, dt)), v = Math.abs(p.speed);
    yaw = snap ? p.heading : yaw + angDiff(p.heading, yaw) * (1 - Math.exp(-R.turn * dt)); py = k(py, p.y, 11);
    // look into the bend: turn part of the way toward where the road goes
    const dir = Math.cos(p.heading - route.headingAt(p.s)) >= 0 ? 1 : -1, q = route.pointAt(clamp(p.s + dir * (R.ahead + v * 0.5), 0, route.length), p.off * 0.5, a);
    const want = v > 0.5 || snap ? clamp(angDiff(Math.atan2(q.x - p.x, q.z - p.z), p.heading), -0.9, 0.9) * (p.speed < -0.3 ? 0 : 0.5) : bend; bend = k(bend, want, 2.6);
    dist = k(dist, R.dist + v * 0.03 + p.boost * 0.05 * R.dist + clamp(p.accLon, -5, 5) * 0.07 * (R.dist / 8), 5); up = k(up, R.up, 5); side = k(side, R.side, 4); ahead = k(ahead, R.ahead, 4); fov = k(fov, R.fov + clamp(v - 8, 0, 34) * 0.42 + p.boost * 9, 3.2);
    const intro = st.mode === 'countdown' ? smoothstep(0.1, 3, st.countdown) : 0, yy = yaw + bend * 0.25 + intro * 0.7, D = dist * (1 + intro * 0.35), sh = Math.sin(yy), ch = Math.cos(yy), slope = Math.tan(p.pitch);
    let x = p.x - sh * D - ch * side, z = p.z - ch * D + sh * side; overRoad(x, z, p.s - dir * D, 1.1, c); x = c.x; z = c.z;
    // stay above the ground, and keep the sight line to the vehicle clear of banks
    const pivot = py + 1.4, y0 = py + up - D * slope * 0.55; let need = ground(x, z) + 1.1;
    for (const f of [0.4, 0.7]) need = Math.max(need, pivot + (ground(p.x + (x - p.x) * f, p.z + (z - p.z) * f) + 0.5 - pivot) / f);
    const l = clamp(need - y0, 0, 5); lift = snap ? l : damp(lift, l, l > lift ? 9 : 1.6, dt); cam.x = x; cam.z = z; cam.y = Math.max(y0 + lift, ground(x, z) + 0.6);
    const lh = yaw + bend + intro * 0.1; aimAt(p.x + Math.sin(lh) * ahead, py + R.aim + ahead * slope * 0.85, p.z + Math.cos(lh) * ahead); cam.fov = fov;
  }

  /** The driver's or rider's own eyes */
  function cab(p, dt, eye) {
    const snap = fresh, k = (cur, to, rate) => (snap ? to : damp(cur, to, rate, dt)), bike = Math.abs(p.wid) < 1.2, dir = Math.cos(p.heading - route.headingAt(p.s)) >= 0 ? 1 : -1;
    const q = route.pointAt(clamp(p.s + dir * (bike ? 13 : 16), 0, route.length), p.off * 0.6, a), want = p.speed < -0.3 ? 0 : clamp(angDiff(Math.atan2(q.x - p.x, q.z - p.z), p.heading) * 0.55, -0.75, 0.75);
    bend = k(bend, want, 3.4); swayX = k(swayX, clamp(-p.accLat * 0.009, -0.07, 0.07), 5); swayZ = k(swayZ, clamp(-p.accLon * 0.011, -0.07, 0.07), 5); heave = k(heave, clamp(p.bump * 0.006, -0.03, 0.03), 14);
    const ex = eye.x + swayX + eye.y * Math.sin(p.lean) * 0.8, ey = eye.y * (0.2 + 0.8 * Math.cos(p.lean)) + heave, ez = eye.z + swayZ;
    // model axes: +x left, +y up, +z forward; same turn order as the vehicle (heading, pitch, roll)
    const cr = Math.cos(p.roll), sr = Math.sin(p.roll), x1 = ex * cr - ey * sr, y1 = ex * sr + ey * cr, cp = Math.cos(p.pitch), sp = Math.sin(p.pitch), y2 = y1 * cp + ez * sp, z2 = ez * cp - y1 * sp, sh = Math.sin(p.heading), ch = Math.cos(p.heading);
    cam.x = p.x + ch * x1 + sh * z2; cam.y = p.y + y2; cam.z = p.z - sh * x1 + ch * z2; cam.h = p.heading + bend; cam.pitch = p.pitch * Math.cos(bend) - (bike ? 0.1 : p.kind === 'ksrtc' ? 0.115 : 0.09); cam.roll = p.roll * 0.8 + (bike ? p.lean * 0.38 : p.accLat * 0.004); cam.fov = k(cam.fov, (bike ? 68 : p.kind === 'ksrtc' ? 62 : 66) + clamp(Math.abs(p.speed) - 8, 0, 34) * 0.32 + p.boost * 8, 3);
  }

  // ---------------------------------------------------------------- menu film: slow shots that follow or wait for the vehicle
  const L = (p) => p.len, SHOTS = [
    // travelling ahead on the far verge, looking back at the front three-quarter
    { len: 10, fov: 38, at: (p, u, o) => put(o, p.s + L(p) * 0.6 + lerp(8, 12, u), 1, 0.7, lerp(1.7, 2.3, u)), look: (p) => p.hgt * 0.45 },
    // standing at the far roadside while it comes past
    { len: 10, fov: 34, wide: 20, zoom: true, start: (p) => ({ s: p.s + 46 }), at: (p, u, o, m) => put(o, m.s, 1, 0.5, 1.8), look: (p) => p.hgt * 0.5 },
    // drone, high behind and to the open side
    { len: 12, fov: 50, at: (p, u, o) => { const f = L(p) > 6 ? 1 : 0.5; put(o, p.s - lerp(26, 20, u) * f, 0, 0, 0); o.y = p.y + lerp(15, 11, u) * f; }, look: () => 0, ahead: 10 },
    // from above the road ahead, looking down at it climbing; cuts before it passes underneath
    { len: 11, fov: 36, near: 17, zoom: true, start: (p) => ({ s: p.s + 72 }), at: (p, u, o, m) => { put(o, m.s, 1, 0.4, lerp(8.5, 6.5, u)); }, look: (p) => p.hgt * 0.4 },
    // low beside the rear wheel
    { len: 9, fov: 42, at: (p, u, o) => put(o, p.s - L(p) * 0.5 - lerp(6, 4, u), 1, -1.1, lerp(1.2, 1.7, u)), look: (p) => p.hgt * 0.42, ahead: 2 },
  ];
  function put(o, s, sideSign, out, h) { s = clamp(s, 1, route.length - 1); route.pointAt(s, sideSign * (route.halfWidthAt(s) + out), o); o.y += h; }
  function sees(p, x, y, z) { for (let i = 1; i < 14; i++) { const f = i / 14, X = lerp(x, p.x, f), Z = lerp(z, p.z, f); if (ground(X, Z) > lerp(y, p.y + 1.5, f) - 0.25) return false; } return true; }
  function film(p, dt) {
    shotT += dt; const o = a; let S = shot && SHOTS[shot.i];
    if (shot) S.at(p, clamp(shotT / S.len, 0, 1), o, shot.m);
    const lost = !shot || !sees(p, o.x, o.y, o.z) || Math.hypot(o.x - p.x, o.z - p.z) > 120 || (S.near && Math.hypot(o.x - p.x, o.z - p.z) < S.near + p.len * 0.5);
    if (!shot || shotT > S.len || (lost && shotT > 1.2)) {
      if (shot && shotN >= 5) { shotN = 0; shot = null; return true; } // reel finished: ask for a new place
      const last = shot?.i ?? -1; for (let n = 0; n < SHOTS.length; n++) { const i = shot ? (last + 1 + n) % SHOTS.length : n; S = SHOTS[i]; shot = { i, m: S.start?.(p) }; S.at(p, 0, o, shot.m); if (sees(p, o.x, o.y, o.z)) break; } shotT = 0; shotN++; S.at(p, 0, o, shot.m); bend = 0; py = p.y;
    }
    cam.x = o.x; cam.z = o.z; cam.y = Math.max(o.y, ground(o.x, o.z) + 0.7); const f = S.ahead || 0, q = route.pointAt(clamp(p.s + f, 0, route.length), p.off, c);
    aimAt(f ? q.x : p.x, p.y + S.look(p), f ? q.z : p.z); let v = S.fov + (S.wide && p.len > 6 ? S.wide : 0);
    if (S.zoom) v = clamp((p.len > 6 ? 760 : 330) / Math.max(4, Math.hypot(cam.x - p.x, cam.z - p.z)), 11, v); // a long lens while it is far away, widening as it arrives
    cam.fov = v + (st.aspect < 1 ? v * 0.4 : 0); return false;
  }

  /** After the finish: drift round the vehicle */
  function circle(p, dt) {
    const R = p.len > 6 ? 15 : 6.2, H = p.len > 6 ? 5.2 : 2.4; if (fresh || mode !== 'finished') { orbit = Math.atan2(cam.x - p.x, cam.z - p.z); blend = fresh ? 1 : 0; Object.assign(from, cam); }
    orbit += dt * 0.13; blend = Math.min(1, blend + dt / 2.5); const e = blend * blend * (3 - 2 * blend), x = p.x + Math.sin(orbit) * R, z = p.z + Math.cos(orbit) * R, y = Math.max(p.y + H, ground(x, z) + 1.2);
    cam.x = lerp(from.x, x, e); cam.z = lerp(from.z, z, e); cam.y = Math.max(lerp(from.y, y, e), ground(cam.x, cam.z) + 0.8); aimAt(p.x, p.y + (p.len > 6 ? 1.5 : 0.9), p.z);
    cam.h = from.h + angDiff(cam.h, from.h) * smoothstep(0, 0.5, e); cam.pitch = lerp(from.pitch, cam.pitch, smoothstep(0, 0.5, e)); cam.fov = lerp(from.fov, 48, e);
  }

  /** eye = the model's cab anchor. Returns true when the menu film wants a new place on the mountain. */
  function update(p, dt, eye) {
    t += dt; const want = st.mode === 'menu' ? 'menu' : st.mode === 'finished' || (st.mode === 'paused' && mode === 'finished') ? 'finished' : st.mode === 'paused' && mode ? mode : st.cameraMode; let next = false;
    if ((want === 'cab') !== (mode === 'cab') || mode === 'menu' && want !== 'menu') fresh = true; if (want === 'menu' && mode !== 'menu') { shot = null; shotN = 0; }
    if (want === 'menu') next = film(p, dt); else if (want === 'finished') circle(p, dt); else if (want === 'cab') cab(p, dt, eye); else follow(p, dt, (RIG[p.kind] || RIG.bullet)[want] || RIG.bullet.chase);
    mode = want; fresh = false;
    if (shake > 0.002 && want !== 'menu') { const w = t * 23; cam.y += (noise2(w, 1.5) - 0.5) * shake; cam.h += (noise2(w, 9.5) - 0.5) * shake * 0.05; cam.roll += (noise2(w, 17.5) - 0.5) * shake * 0.09; shake *= Math.exp(-6.5 * dt); }
    return next;
  }
  return { cam, update, snap() { fresh = true; shake = 0; }, recut() { shot = null; shotN = 0; shotT = 0; }, bump(force) { shake = Math.min(0.5, shake + force * 0.045); } };
}
