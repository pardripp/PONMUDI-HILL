// Shared numbers. Metres, seconds, m/s, radians.
/** par = seconds for three stars on the climb: measured with traffic, reachable by a steady driver */
export const VEHICLES = {
  ksrtc:    { label: 'Malayoram Bus', tag: 'Heavy, wide, owns the road',    len: 10.6, wid: 2.5,  hgt: 3.1, wheelbase: 5.6, bike: false, vmax: 29, acc: 4.7, brake: 8.0, mass: 11000, grip: 0.92, wheelR: 0.5, par: 700 },
  bullet:   { label: 'Thumpan 350', tag: 'Thump-thump torque',            len: 2.2,  wid: 0.85, hgt: 1.75, wheelbase: 1.39, bike: true, vmax: 42, acc: 8.2, brake: 10.0, mass: 270, grip: 1.25, wheelR: 0.33, par: 520 },
  splendor: { label: 'Minnal 100', tag: 'Light, nimble, deep lean',      len: 2.0,  wid: 0.75, hgt: 1.7,  wheelbase: 1.24, bike: true, vmax: 35, acc: 7.2, brake: 10.0, mass: 190, grip: 1.3, wheelR: 0.31, par: 560 },
  kaadan:   { label: 'Kaadan 4x4', tag: 'Open top, goes anywhere',       len: 3.95, wid: 1.82, hgt: 1.86, wheelbase: 2.45, bike: false, vmax: 39, acc: 7.4, brake: 9.5, mass: 1750, grip: 1.12, wheelR: 0.4, offroad: true, par: 540 },
  // The garage: price in coins. These share their bodies with the traffic.
  scooty:   { label: 'Kili Scooter', tag: 'Small, light, no gears',       len: 1.9,  wid: 0.72, hgt: 1.7,  wheelbase: 1.23, bike: true, vmax: 31, acc: 6.6, brake: 9.5, mass: 180, grip: 1.25, wheelR: 0.23, par: 600, price: 1200 },
  auto:     { label: 'Ammini Auto', tag: 'Three wheels, tight turns',     len: 2.7,  wid: 1.35, hgt: 1.75, wheelbase: 1.8, bike: false, vmax: 25, acc: 5.8, brake: 8.5, mass: 480, grip: 1.08, wheelR: 0.2, par: 700, price: 2000 },
  jeep:     { label: 'Kunnu Jeep', tag: 'The old hill taxi',              len: 4.0,  wid: 1.75, hgt: 1.9,  wheelbase: 2.3, bike: false, vmax: 34, acc: 6.6, brake: 9.0, mass: 1500, grip: 1.08, wheelR: 0.36, offroad: true, par: 580, price: 3500 },
  pickup:   { label: 'Chakka Pickup', tag: 'Goes to market full',         len: 4.2,  wid: 1.6,  hgt: 1.95, wheelbase: 2.58, bike: false, vmax: 33, acc: 6.2, brake: 8.8, mass: 1500, grip: 1.06, wheelR: 0.29, par: 590, price: 4500 },
  tractor:  { label: 'Theyila Tractor', tag: 'Slow, and proud of it',     len: 5.8,  wid: 1.8,  hgt: 2.3,  wheelbase: 2.2, bike: false, vmax: 18, acc: 4.8, brake: 8.0, mass: 3200, grip: 1.08, wheelR: 0.36, offroad: true, par: 800, price: 5000 },
  van:      { label: 'Yathra Van', tag: 'A tour group in the back',       len: 5.4,  wid: 1.95, hgt: 2.5,  wheelbase: 3.4, bike: false, vmax: 33, acc: 6.0, brake: 8.8, mass: 2600, grip: 1.02, wheelR: 0.34, par: 620, price: 6500 },
  lorry:    { label: 'Komban Lorry', tag: 'Painted king of the hill',     len: 7.4,  wid: 2.4,  hgt: 3.0,  wheelbase: 4.35, bike: false, vmax: 29, acc: 4.8, brake: 8.0, mass: 8000, grip: 0.96, wheelR: 0.48, par: 700, price: 9000 },
};
export const TRAFFIC_KINDS = {
  car:       { len: 3.9, wid: 1.68, hgt: 1.5,  bike: false, vmax: 19 },
  jeep:      { len: 4.0, wid: 1.75, hgt: 1.9,  bike: false, vmax: 19 },
  auto:      { len: 2.7, wid: 1.35, hgt: 1.75, bike: false, vmax: 13 },
  lorry:     { len: 7.4, wid: 2.4,  hgt: 3.0,  bike: false, vmax: 19 },
  bus:       { len: 10.6, wid: 2.5, hgt: 3.1,  bike: false, vmax: 19 },
  bike:      { len: 2.0, wid: 0.75, hgt: 1.7,  bike: true,  vmax: 19 },
  van:       { len: 5.4, wid: 1.95, hgt: 2.5,  bike: false, vmax: 18 }, // hill-tour traveller
  ambulance: { len: 5.4, wid: 1.95, hgt: 2.65, bike: false, vmax: 25 },
  pickup:    { len: 4.2, wid: 1.6,  hgt: 1.95, bike: false, vmax: 15 }, // bananas, tea sacks, coconuts
  tanker:    { len: 7.6, wid: 2.4,  hgt: 2.9,  bike: false, vmax: 12 }, // milk
  tractor:   { len: 5.8, wid: 1.8,  hgt: 2.3,  bike: false, vmax: 8 },  // with a tea trailer
};
export const QUALITY = {
  low:    { name: 'low',    pixelRatio: 1,   shadows: false, shadowSize: 0,    drawDist: 450,  foliage: 0.35, grass: 0,   post: false, particles: 0.4, aniso: 2 },
  medium: { name: 'medium', pixelRatio: 1.5, shadows: true,  shadowSize: 1024, drawDist: 750,  foliage: 0.7,  grass: 0.5, post: true,  particles: 0.75, aniso: 4 },
  high:   { name: 'high',   pixelRatio: 2,   shadows: true,  shadowSize: 2048, drawDist: 1200, foliage: 1,    grass: 1,   post: true,  particles: 1, aniso: 8 },
};
/** Phones: sharp enough for a small dense screen, nearer plants. Medium and up get the full picture (bloom, filmic colour,
 *  multisampling) and High and Ultra load full-size ground and character textures. Ultra is only offered on phones. */
export const PHONE_QUALITY = {
  low:    { ...QUALITY.low,    pixelRatio: 1.25, aniso: 2 },
  medium: { ...QUALITY.medium, pixelRatio: 1.6,  shadowSize: 1024, drawDist: 620,  reach: 'phone',  post: true, msaa: 2, particles: 0.6, aniso: 4 },
  high:   { ...QUALITY.high,   pixelRatio: 2,    shadowSize: 2048, drawDist: 950,  reach: 'medium', post: true, msaa: 2, particles: 0.9, aniso: 8, hd: true },
  ultra:  { ...QUALITY.high,   pixelRatio: 2.5,  shadowSize: 2048, drawDist: 1200, reach: 'high',   post: true, msaa: 4, particles: 1,   aniso: 8, hd: true, tier: 'ultra' },
};
export const GRAPHICS = ['auto', 'low', 'medium', 'high', 'ultra'];
export const FIXED_DT = 1 / 120;
