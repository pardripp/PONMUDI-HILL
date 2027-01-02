// Dirt that builds up on the vehicle you drive: red dust from the road and the verge, mud from wet earth, rain on top.
// Rain washes it off again, dust first and mud last. Only numbers here; materials.js paints them.
import { clamp } from '../core/noise.js';

/** dust, mud, wet and wash are all 0..1. wash = how long rain has been running down the sides lately */
export const CLEAN = { dust: 0.35, mud: 0, wet: 0, wash: 0 };
export const createDirt = () => ({ ...CLEAN });
/** A new ride starts with an everyday vehicle: a little old dust and no mud */
export const cleanUp = (d) => Object.assign(d, CLEAN);

const toward = (v, to, k) => v + (to - v) * (1 - Math.exp(-k));
/** One frame. o = { speed m/s, surface 'road' | 'dirt' | 'grass', rain 0..1, wet = how wet the ground is 0..1 } */
export function getDirty(d, dt, { speed = 0, surface = 'road', rain = 0, wet = 0 }) {
  if (!(dt > 0)) return d; const far = Math.abs(speed) * dt, earth = surface === 'road' ? 0 : surface === 'dirt' ? 1 : 0.7, soggy = clamp((wet - 0.55) / 0.3, 0, 1), fast = clamp(Math.abs(speed) / 14, 0, 1);
  // thrown up by the wheels, so it goes by distance: a dusty verge does in 150 m what dry tarmac does in some kilometres
  if (earth) { d.dust = toward(d.dust, 1, far / 130 * earth * (1 - soggy)); d.mud = toward(d.mud, 1, far / 110 * earth * soggy); } else { if (d.dust < 0.7) d.dust = toward(d.dust, 0.7, far / 2600 * (1 - soggy)); if (d.mud < 0.3) d.mud = toward(d.mud, 0.3, far / 1500 * soggy); }
  // rain from above, spray from a wet road, then sun and wind
  const soak = Math.max(clamp(rain * 2.2, 0, 1), soggy * 0.6 * fast); d.wet = soak > d.wet ? toward(d.wet, soak, dt / 5) : toward(d.wet, soak, dt / (34 - 16 * fast));
  d.wash = toward(d.wash, clamp(rain * 2, 0, 1), dt / (rain > 0.05 ? 12 : 40));
  if (rain > 0.05) { d.dust = toward(d.dust, 0, rain * dt / 16); d.mud = toward(d.mud, 0, rain * dt / 30); }
  return d;
}
