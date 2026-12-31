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
};

export function specOf(kind) {
  const c = VEHICLES[kind], f = FEEL[kind];
  return {
    ...c, ...f, kind, drag: DRAG,
    power: c.vmax * (ROLL + DRAG * c.vmax * c.vmax + 0.75), // W/kg: enough to reach vmax on a 7% climb; the limiter holds it there on the flat
    inertia: c.mass * f.gyr * f.gyr, hl: c.len / 2, hw: c.wid / 2, axle: c.wheelbase / 2,
  };
}

/** Kerb weights of the other traffic, kg */
export const TRAFFIC_MASS = { car: 1100, jeep: 1500, auto: 480, lorry: 8000, bus: 11000, bike: 240, van: 2600, ambulance: 2600, pickup: 1500, tanker: 9000, tractor: 3200 };

/** Boost: seconds a full tank lasts, seconds to refill by itself, extra top speed */
export const BOOST_SECONDS = 4, BOOST_REFILL = 16, BOOST_TOP = 1.28;
