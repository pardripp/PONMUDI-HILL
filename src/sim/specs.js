// Handling numbers for each player vehicle, derived from the shared sizes and limits in core/config.js.
import { VEHICLES } from '../core/config.js';

export const G = 9.81;
const DRAG = 0.0022; // air drag, 1/m
export const ROLL = 0.15; // rolling resistance on asphalt, m/s2

const FEEL = {
  //        lock  = most steering angle (rad)      aSteer = sideways m/s2 a full key press asks for at speed
  //        turn  = share of the lock used in normal driving (sets the turning circle); the handbrake opens up all of it
  //        on/off = how fast the wheel turns in / centres (full travel per second)
  //        boost = how much harder the engine pulls while boosting (top speed rises by BOOST_TOP)
  //        tau   = how long the tyres take to bite (s)   gears = speed (m/s) at the top of each gear
  ksrtc:    { lock: 0.74, turn: 0.86, aSteer: 5.8, on: 3.6, off: 5.6, tau: 0.05,  gyr: 2.7,  gears: [6, 11, 17, 24, 32],      cut: 0.22, engBrake: 1.2, hbGrip: 0.5,  revMax: 5,   autoLat: 3.0, leanMax: 0,    boost: 1.7 },
  bullet:   { lock: 0.42, turn: 0.74, aSteer: 8.5, on: 4.2, off: 6.4, tau: 0.04,  gyr: 0.62, gears: [11, 18, 26, 34, 46],     cut: 0.12, engBrake: 1.4, hbGrip: 0.42, revMax: 2.6, autoLat: 4.6, leanMax: 0.86, boost: 1.55 },
  splendor: { lock: 0.44, turn: 0.68, aSteer: 8.9, on: 4.8, off: 7.0, tau: 0.032, gyr: 0.55, gears: [9, 16, 25, 38],          cut: 0.11, engBrake: 1.1, hbGrip: 0.42, revMax: 2.6, autoLat: 4.6, leanMax: 0.9,  boost: 1.6 },
  kaadan:   { lock: 0.62, turn: 0.72, aSteer: 8.0, on: 4.2, off: 6.2, tau: 0.045, gyr: 1.3,  gears: [9, 16, 24, 32, 43],      cut: 0.13, engBrake: 1.3, hbGrip: 0.4,  revMax: 7,   autoLat: 4.0, leanMax: 0,    boost: 1.55 },
  scooty:   { lock: 0.46, turn: 0.68, aSteer: 8.6, on: 4.8, off: 7.0, tau: 0.032, gyr: 0.55, gears: [34],                     cut: 0.1,  engBrake: 1.0, hbGrip: 0.42, revMax: 2.6, autoLat: 4.4, leanMax: 0.86, boost: 1.6 },
  auto:     { lock: 0.62, turn: 0.7,  aSteer: 7.2, on: 4.4, off: 6.4, tau: 0.04,  gyr: 0.9,  gears: [7, 13, 20, 28],          cut: 0.15, engBrake: 1.2, hbGrip: 0.42, revMax: 4,   autoLat: 3.8, leanMax: 0,    boost: 1.65 },
  jeep:     { lock: 0.6,  turn: 0.72, aSteer: 7.9, on: 4.0, off: 6.0, tau: 0.048, gyr: 1.3,  gears: [8, 15, 23, 37],          cut: 0.17, engBrake: 1.3, hbGrip: 0.4,  revMax: 7,   autoLat: 3.8, leanMax: 0,    boost: 1.55 },
  pickup:   { lock: 0.62, turn: 0.74, aSteer: 7.9, on: 4.0, off: 6.0, tau: 0.046, gyr: 1.35, gears: [8, 15, 23, 36],          cut: 0.16, engBrake: 1.2, hbGrip: 0.4,  revMax: 7,   autoLat: 3.7, leanMax: 0,    boost: 1.55 },
  tractor:  { lock: 0.66, turn: 0.74, aSteer: 6.8, on: 3.8, off: 5.8, tau: 0.05,  gyr: 1.6,  gears: [5, 9, 14, 20],           cut: 0.22, engBrake: 1.5, hbGrip: 0.45, revMax: 5,   autoLat: 3.4, leanMax: 0,    boost: 1.8 },
  van:      { lock: 0.68, turn: 0.78, aSteer: 7.0, on: 3.9, off: 5.9, tau: 0.048, gyr: 1.7,  gears: [7, 13, 20, 28, 36],      cut: 0.17, engBrake: 1.2, hbGrip: 0.42, revMax: 6,   autoLat: 3.5, leanMax: 0,    boost: 1.6 },
  lorry:    { lock: 0.72, turn: 0.82, aSteer: 6.3, on: 3.7, off: 5.7, tau: 0.05,  gyr: 2.2,  gears: [6, 11, 17, 24, 32],      cut: 0.22, engBrake: 1.3, hbGrip: 0.48, revMax: 5,   autoLat: 3.1, leanMax: 0,    boost: 1.7 },
};

/** What garage upgrades do. Levels 0 to 3: { engine, brakes, tyres, boost } */
export const UPGRADE_MAX = 3;
const level = (v) => (Number.isFinite(v) ? Math.max(0, Math.min(UPGRADE_MAX, Math.floor(v))) : 0);
function tuned(c, f, up) {
  const e = level(up?.engine), b = level(up?.brakes), t = level(up?.tyres), n = level(up?.boost);
  return { ...c, ...f, acc: c.acc * (1 + 0.05 * e), vmax: c.vmax * (1 + 0.025 * e), brake: c.brake * (1 + 0.08 * b), grip: c.grip * (1 + 0.03 * t), aSteer: f.aSteer * (1 + 0.03 * t), boost: f.boost + 0.06 * n, boostFor: BOOST_SECONDS * (1 + 0.16 * n) };
}

export function specOf(kind, up = null) {
  const c = tuned(VEHICLES[kind], FEEL[kind], up), f = c;
  return {
    ...c, kind, drag: DRAG,
    power: c.vmax * (ROLL + DRAG * c.vmax * c.vmax + 0.75), // W/kg: enough to reach vmax on a 7% climb; the limiter holds it there on the flat
    inertia: c.mass * f.gyr * f.gyr, hl: c.len / 2, hw: c.wid / 2, axle: c.wheelbase / 2,
  };
}

/** Kerb weights of the other traffic, kg */
export const TRAFFIC_MASS = { car: 1100, jeep: 1500, auto: 480, lorry: 8000, bus: 11000, bike: 240, van: 2600, ambulance: 2600, pickup: 1500, tanker: 9000, tractor: 3200 };

/** Boost: seconds a full tank lasts, seconds to refill by itself, extra top speed */
export const BOOST_SECONDS = 4, BOOST_REFILL = 16, BOOST_TOP = 1.28;
