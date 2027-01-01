// The vehicle you drive. A bicycle model in world space, stepped at 120 Hz:
//   - each axle may only roll the way its wheels point; the sideways push that needs is limited by grip,
//     so grip, understeer and handbrake slides all come from the same rule and it stays calm at any speed
//   - engine power with automatic gears, engine braking, hills, hill hold
//   - NO hidden steering or braking: the wheels only turn when the player turns them. The only help is
//     that full lock shrinks with speed (so a key press never spins you) and a slide is easy to catch
import { clamp, damp, lerp, noise2 } from '../core/noise.js';
import { G, ROLL, BOOST_SECONDS, BOOST_REFILL, BOOST_TOP, specOf } from './specs.js';

const IDLE = 0.13;

export function createPlayer(road) {
  const { route } = road, tk = { s: 0, off: 0, over: 0 };
  const b = { // physics body. heading grows to the left, v and r are + to the left
    x: 0, y: 0, z: 0, h: 0, vx: 0, vz: 0, r: 0, s: 0, off: 0, u: 0, v: 0,
    pitch: 0, roll: 0, slopeLat: 0, lean: 0, steer: 0, input: 0, throttle: 0, brake: 0, hand: 0, reverse: false, gear: 1, rpm: IDLE, cut: 0, wheelAngle: 0,
    accLon: 0, accLat: 0, slip: 0, bump: 0, surface: 'road', crashed: false, crashT: 0, crashSide: 1, dist: 0,
    revLatch: false, stopLatch: false, brakeHeld: false, dwell: 0, spec: null, shifted: false, fuel: 1, boost: 0, boosting: false,
  };

  function setKind(kind) {
    b.spec = specOf(kind);
  }

  /** way -1 = facing down the hill */
  function place(s, off, speed = 0, way = 1) {
    const q = route.pointAt(s, off); if (way < 0) q.h += Math.PI;
    Object.assign(b, { x: q.x, y: q.y, z: q.z, h: q.h, s, off, r: 0, u: speed, v: 0, vx: Math.sin(q.h) * speed, vz: Math.cos(q.h) * speed, steer: 0, input: 0, throttle: 0, brake: 0, hand: 0, lean: 0,
      reverse: false, gear: 1, rpm: IDLE, cut: 0, accLon: 0, accLat: 0, slip: 0, bump: 0, crashed: false, crashT: 0, revLatch: false, stopLatch: false, brakeHeld: false, boost: 0, boosting: false });
    settle(1);
  }

  /** Re-find the road position and rest the wheels on the ground. a = smoothing, 1 = at once */
  function settle(a) {
    const S = b.spec; road.track(b.x, b.z, b.s, tk); b.s = tk.s; b.off = tk.off;
    const h = route.headingAt(b.s), dh = b.h - h, c = Math.cos(dh), sn = Math.sin(dh), L = S.axle, W = S.hw * 0.8, sh = Math.sin(b.h), ch = Math.cos(b.h);
    const at = (f, l) => road.groundY(b.x + sh * f + ch * l, b.z + ch * f - sh * l, b.s + (f * c - l * sn), b.off - (f * sn + l * c));
    const yf = at(L, 0), yr = at(-L, 0); b.y = (yf + yr) / 2;
    b.pitch += (Math.atan((yf - yr) / (2 * L)) - b.pitch) * a;
    b.slopeLat = (at(0, W) - at(0, -W)) / (2 * W); // + = left side higher
    b.roll += (Math.atan(b.slopeLat) - b.roll) * a;
  }

  /** Turn pedals into forward drive, reverse drive and braking. S brakes, then reverses for as long as it is held. */
  const pd = { fwd: 0, rev: 0, brk: 0 };
  function pedals(T, B, R, dt) {
    pd.fwd = pd.rev = pd.brk = 0;
    if (B > 0.05) {
      if (!b.brakeHeld) { b.brakeHeld = true; b.stopLatch = R && b.u < -0.5; b.revLatch = false; b.dwell = 0; } // in R, pressing S while rolling back just stops
      if (!b.revLatch && !b.stopLatch && b.u < 0.35) { b.dwell += dt; if (b.dwell > 0.22 || b.u < -0.35) b.revLatch = true; } // a beat at rest, so stopping behind someone is easy
      if (b.revLatch) pd.rev = B; else pd.brk = B;
      return;
    }
    b.brakeHeld = b.revLatch = b.stopLatch = false;
    if (T > 0.02) { if (R) { if (b.u > 0.4) pd.brk = T; else pd.rev = T; } else if (b.u < -0.4) pd.brk = T; else pd.fwd = T; }
  }

  /**
   * One step. c = { steer -1..1 (+left), throttle, brake, handbrake, boost, reverse, analog, sens, locked } from a person,
   * and fade (1 = cool brakes, less = hot ones that no longer bite), or c.auto = { delta, throttle, brake } from the autopilot. wet 0..1.
   */
  function step(dt, c, wet) {
    const S = b.spec, m = S.mass;
    let sh = Math.sin(b.h), ch = Math.cos(b.h);
    let u = b.vx * sh + b.vz * ch, v = b.vx * ch - b.vz * sh; const u0 = u; b.u = u; b.v = v;
    const w = route.halfWidthAt(b.s), a = Math.abs(b.off), out = clamp((a + S.hw * 0.6 - w) / (S.wid * 0.9 + 0.2), 0, 1), far = clamp((a - w - 1.8) / 1.5, 0, 1);
    b.surface = road.surfaceAt(b.s, b.off);
    const soft = S.offroad ? 0.35 : 1, mu = S.grip * (1 - 0.14 * wet) * (1 - (0.3 * out + 0.12 * far) * soft), muG = mu * G, speed = Math.abs(u);

    // --- pedals and boost
    let T = c.auto ? c.auto.throttle : c.throttle, B = c.auto ? c.auto.brake : c.brake, H = c.auto ? 0 : c.handbrake;
    if (b.crashed) { T = 0; B = 1; H = 0; }
    pedals(T, B, !c.auto && c.reverse, dt);
    // Boost: hold it for a burst of extra pull and top speed. Refills slowly by itself, quickly by overtaking (core.js)
    const wantBoost = !c.auto && c.boost && pd.fwd > 0.1 && !b.crashed && !c.locked; b.boosting = wantBoost && b.fuel > (b.boosting ? 0 : 0.06);
    b.fuel = clamp(b.fuel + (b.boosting ? -dt / BOOST_SECONDS : dt / BOOST_REFILL), 0, 1); b.boost = damp(b.boost, b.boosting ? 1 : 0, b.boosting ? 9 : 3, dt);
    const fwd = pd.fwd, brk = pd.brk, bite0 = c.fade ?? 1;
    b.throttle = damp(b.throttle, Math.max(fwd, pd.rev), 12, dt); b.brake = damp(b.brake, brk, 16, dt); b.hand = damp(b.hand, H, 18, dt); b.reverse = pd.rev > 0 || (!c.auto && c.reverse) || u < -0.6;

    // --- steering
    const uu = Math.max(speed, 0.1), sens = clamp(c.sens ?? 1, 0.5, 2);
    let delta;
    if (c.auto) { const lim = S.lock; delta = clamp(c.auto.delta, -lim, lim); const maxStep = 2.2 * S.on / 2.7 * S.lock * dt, cur = b.steer * S.lock; delta = clamp(delta, cur - maxStep, cur + maxStep); b.steer = delta / S.lock; } else {
      const want = b.crashed ? 0 : c.steer, cur = b.input;
      const away = want === 0 || Math.sign(want) !== Math.sign(cur) || Math.abs(want) < Math.abs(cur);
      const rate = (away && cur !== 0 ? S.off + (want ? S.on : 0) : S.on) * (0.55 + 0.45 * sens) * (c.analog ? 1.6 : 1) * (away ? 1 : 1 - 0.35 * clamp((speed - 8) / 20, 0, 1)) * dt;
      b.input = Math.abs(want - cur) <= rate ? want : cur + Math.sign(want - cur) * rate;
      const aMax = Math.min(S.aSteer * Math.sqrt(sens), 0.94 * muG) * (1 - (S.bike ? 0.3 : 0.22) * clamp((speed - 14) / 22, 0, 1))
        * (1 + 0.1 * clamp(b.brake + 0.5 - b.throttle * 1.1, -0.6, 0.8)); // lifting off or braking tucks the nose in, full power runs a little wide
      const lim = Math.min(S.lock * lerp(S.turn, 1, b.hand), Math.atan(2 * S.axle * aMax / (uu * uu)) + b.hand * 0.12);
      delta = lim * b.input * (c.analog ? 0.7 + 0.3 * Math.abs(b.input) : 0.5 + 0.5 * Math.abs(b.input)); // first part of the travel is fine control, so a tap is a nudge
      delta = clamp(delta, -S.lock, S.lock); b.steer = clamp(delta / Math.max(0.12, Math.min(S.lock, lim * 1.25)), -1, 1);
    }

    // --- engine and gears
    const top = S.gears[b.gear - 1], n = S.gears.length; b.shifted = false;
    if (pd.rev > 0 || u < -0.6) { if (b.gear !== 1) b.gear = 1; } else if (n > 1) {
      const load = 0.62 + 0.3 * b.throttle; if (b.cut > 0) b.cut -= dt;
      else if (u > top * load && b.gear < n) { b.gear++; b.cut = S.cut; b.shifted = true; } else if (b.gear > 1 && u < S.gears[b.gear - 2] * (0.4 + 0.2 * b.throttle)) { b.gear--; b.cut = S.cut * 0.6; b.shifted = true; }
    }
    const live = b.cut > 0 && n > 1 ? 0.12 : 1, topNow = b.reverse ? S.revMax * 1.2 : S.gears[b.gear - 1];
    let rpm = IDLE + (1 - IDLE) * clamp(speed / topNow, 0, 1);
    if (n === 1) rpm = Math.max(IDLE + 0.5 * b.throttle * clamp(speed / 1.5, 0.35, 1), IDLE + 0.82 * Math.pow(clamp(speed / top, 0, 1), 0.8) * (0.55 + 0.45 * b.throttle)); // belt drive: revs follow the throttle
    else if (b.gear === 1) rpm = Math.max(rpm, IDLE + 0.33 * b.throttle); // clutch slip pulling away
    if (c.locked) rpm = Math.max(rpm, IDLE + 0.7 * T); else if (live < 1) rpm *= 0.85;
    b.rpm = damp(b.rpm, clamp(rpm, 0, 1), 11, dt);
    let drive = 0;
    if (!c.locked) {
      const lift = 1 + (S.boost - 1) * b.boost, roof = S.vmax * (1 + (BOOST_TOP - 1) * b.boost), limit = clamp((roof - speed) / 1.5, 0, 1); // rev limiter
      const pull = (x) => limit * lift * Math.min(S.acc * (1 - 0.1 * out), S.power / Math.max(1, x)) * (0.94 + 0.12 * Math.sin(Math.PI * clamp(speed / topNow, 0, 1)));
      if (fwd > 0) drive = fwd * pull(speed) * live; else if (pd.rev > 0) drive = -pd.rev * S.acc * 0.62 * clamp((S.revMax + u) * 1.5, 0, 1);
    }
    drive = clamp(drive, -muG * 0.62, muG * (0.68 + 0.2 * b.boost));

    // --- forces along the vehicle
    const grade = -G * Math.sin(b.pitch), bumpy = (0.6 * out + 0.75 * far) * soft;
    let resist = ROLL + S.drag * u * u + bumpy + (0.05 * out + 0.14 * far) * soft * speed;
    if (fwd < 0.05 && pd.rev === 0) resist += S.engBrake * (0.25 + 0.6 * clamp(speed / topNow, 0, 1)) * (n === 1 ? 0.7 : 1);
    resist += Math.min(brk * bite0 * S.brake * (1 - 0.1 * out), muG * 0.95) + b.hand * (0.4 + 0.6 * bite0) * muG * (S.bike ? 0.36 : 0.3) + (b.crashed ? 0.55 * G : 0);
    const holding = c.locked || (fwd < 0.05 && pd.rev < 0.05 && speed < 0.4); if (holding) resist += G; // hill hold
    u += (drive + grade) * dt; const cutU = resist * dt; u = Math.abs(u) <= cutU ? 0 : u - Math.sign(u) * cutU;
    if (c.locked) u = 0;
    if (Math.abs(b.slopeLat) > 0.14) v -= G * (b.slopeLat - Math.sign(b.slopeLat) * 0.14) * dt; // steep banks push you back down

    // --- tyres: two passes of front axle, rear axle. Each cancels sideways sliding as far as its grip allows
    const ax = S.axle, I = S.inertia, bite = 1 - Math.exp(-dt / (S.tau * clamp(speed / 6, 0.25, 1))), cd = Math.cos(delta), sd = Math.sin(delta);
    const used = clamp((Math.abs(drive) + (brk * bite0 * S.brake)) / muG, 0, 0.8), per = m * muG * 0.5 * dt * Math.sqrt(1 - used * used * 0.8);
    const mF = 1 / (1 / m + (ax * cd) ** 2 / I), mR = 1 / (1 / m + ax * ax / I), capF = per * (b.crashed ? 0.4 : 1), capR = per * (1 - (1 - S.hbGrip) * b.hand) * (b.crashed ? 0.4 : 1);
    let r = b.r, jf = 0, jr = 0;
    for (let i = 0; i < 2; i++) {
      let J = clamp(jf - (-u * sd + (v + r * ax) * cd) * mF * bite, -capF, capF) - jf; jf += J; u -= J * sd / m; v += J * cd / m; r += J * ax * cd / I;
      J = clamp(jr - (v - r * ax) * mR * bite, -capR, capR) - jr; jr += J; v += J / m; r -= J * ax / I;
    }
    const slide = Math.abs(v - r * ax); // rear axle sliding, m/s
    if (slide > 0.8 && b.hand < 0.3) r *= Math.exp(-dt * 2.2); // easy catch
    const rMax = S.bike ? 2.8 : S.len > 6 ? 1.2 : 2; r = clamp(r, -rMax, rMax); if (b.crashed) r *= Math.exp(-dt * 4);
    if (c.locked) { v = 0; r = 0; }

    // --- back to the world
    b.vx = u * sh + v * ch; b.vz = u * ch - v * sh; b.r = r; b.h += r * dt; b.x += b.vx * dt; b.z += b.vz * dt; b.u = u; b.v = v; b.dist += Math.abs(u) * dt;
    settle(1 - Math.exp(-dt * 16));

    // --- what the outside world sees
    b.accLon = damp(b.accLon, clamp((u - u0) / dt, -14, 14), 9, dt); b.accLat = damp(b.accLat, clamp(u * r, -14, 14), 10, dt);
    b.slip = damp(b.slip, clamp((slide - 0.35) / 3 + (b.hand > 0.3 && speed > 2 ? 0.25 : 0) + (brk > 0.9 && speed > 6 ? 0.12 : 0), 0, 1), 12, dt);
    b.wheelAngle += (b.hand > 0.5 ? u * 0.3 : u) * dt / S.wheelR;
    const rough = (b.surface === 'road' ? 0.35 : b.surface === 'dirt' ? 2.4 : 4.2) * clamp(speed / 9, 0, 1.4);
    b.bump = (noise2(b.dist * 0.9, 7.3) - 0.5) * 2 * rough + (noise2(b.dist * 0.21, 51) - 0.5) * 2 * rough * 0.8;
    if (S.bike) {
      if (b.crashed) b.lean += (b.crashSide * 1.32 - b.lean) * (1 - Math.exp(-dt * 7));
      else b.lean = damp(b.lean, clamp(Math.atan(b.accLat / G) * 1.05 + b.steer * 0.05 * clamp(speed / 5, 0, 1), -S.leanMax, S.leanMax), 9, dt);
    }
    if (b.crashed) b.crashT += dt;
  }

  function crash(side) { if (b.crashed) return; b.crashed = true; b.crashT = 0; b.crashSide = side || 1; }

  return { body: b, step, place, settle, setKind, crash };
}
