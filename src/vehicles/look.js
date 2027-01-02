// How a vehicle can be dressed up, as plain data (no DOM, no three.js). style.js puts it on the model.
// Every choice is one saved slot, `${part}:${vehicle}`, set with progress.fit(slot, value): fit('finish:van', 'matte').
// A missing slot, or the first value of each list, leaves the vehicle as it came. tryOn(slot, value) in style.js shows a value without saving it.
import { clamp } from '../core/noise.js';

/** coat = [roughness, metalness, clearcoat, sparkle]; edge = the colour that shows where the paint turns away from you */
export const FINISHES = {
  own: { name: 'As it came' }, gloss: { name: 'Gloss', coat: [0.46, 0.02, 1, 0] }, metallic: { name: 'Metallic', coat: [0.4, 0.55, 1, 1] },
  pearl: { name: 'Pearl', coat: [0.38, 0.2, 1, 0.6], edge: '#b9a6e8' }, satin: { name: 'Satin', coat: [0.5, 0.25, 0.18, 0] }, matte: { name: 'Matte', coat: [0.92, 0, 0, 0] }, chrome: { name: 'Mirror', coat: [0.14, 1, 1, 0] },
};
/** shape: see the stripe part of materials.js */
export const STRIPES = {
  none: { name: 'None', shape: 0 }, twin: { name: 'Twin', shape: 1 }, centre: { name: 'Centre line', shape: 2 }, side: { name: 'Side line', shape: 3 }, rally: { name: 'Rally', shape: 4 }, kasavu: { name: 'Kasavu border', shape: 5 }, slash: { name: 'Slash', shape: 6 }, checks: { name: 'Checks', shape: 7 },
};
/** Colours for the stripes, the rims' paint pot and anything else that takes a free colour. '#rrggbb' works as well as a name */
export const COLOURS = { white: '#ece9df', black: '#17181b', gold: '#c0912f', red: '#b3201a', blue: '#1f58a5', green: '#1f6b3a', orange: '#d9640f', yellow: '#e6b011', silver: '#a9adb0' };
/** style: the shape of the spokes, on the small four-wheelers only. Others change colour. metal = [roughness, metalness] */
export const RIMS = {
  own: { name: 'As it came' }, steel: { name: 'Steel', c: '#b9b8b0', metal: [0.5, 0.1], style: 'steel' }, silver: { name: 'Silver star', c: '#c3c6c9', metal: [0.34, 0.85], style: 'alloy' }, chrome: { name: 'Chrome', c: '#e2e4e5', metal: [0.1, 1], style: 'multi' },
  black: { name: 'Black star', c: '#1b1c1f', metal: [0.38, 0.5], style: 'alloy' }, gold: { name: 'Gold mesh', c: '#c8973a', metal: [0.3, 0.9], style: 'multi' }, red: { name: 'Red star', c: '#a51f18', metal: [0.4, 0.3], style: 'alloy' }, white: { name: 'White', c: '#e6e4dc', metal: [0.5, 0.05], style: 'steel' },
};
/** glass = [colour, how much it hides 0..1]. Kept light enough to drive behind at night */
export const TINTS = { own: { name: 'As it came' }, clear: { name: 'Clear', glass: ['#a9bbb6', 0.1] }, smoke: { name: 'Smoke', glass: ['#2b3130', 0.42] }, dark: { name: 'Dark', glass: ['#101413', 0.64] }, bronze: { name: 'Bronze', glass: ['#5a3a1c', 0.42] }, blue: { name: 'Blue', glass: ['#1f4a72', 0.42] } };
export const LAMPS = { own: { name: 'As it came' }, white: { name: 'White', c: '#eaf3ff' }, warm: { name: 'Warm', c: '#ffd9a0' }, yellow: { name: 'Fog yellow', c: '#ffc62e' }, blue: { name: 'Ice blue', c: '#a9c9ff' }, green: { name: 'Green', c: '#a8ffb0' } };
export const GLOWS = { none: { name: 'None' }, red: { name: 'Red', c: '#ff2413' }, orange: { name: 'Orange', c: '#ff7a12' }, gold: { name: 'Gold', c: '#ffc23a' }, green: { name: 'Green', c: '#27ff62' }, blue: { name: 'Blue', c: '#2a7bff' }, violet: { name: 'Violet', c: '#9a3cff' }, white: { name: 'White', c: '#eef2ff' } };

/** part -> its list. `free` parts also take '#rrggbb'. dirt is a number: 0 = always washed, 1 = filthy, missing or 'own' = it builds up as you drive */
export const PARTS = {
  finish: { name: 'Finish', list: FINISHES, def: 'own' }, stripes: { name: 'Stripes', list: STRIPES, def: 'none' }, stripeColour: { name: 'Stripe colour', list: COLOURS, def: 'white', free: true }, rims: { name: 'Rims', list: RIMS, def: 'own' },
  tint: { name: 'Glass', list: TINTS, def: 'own' }, lamps: { name: 'Headlamps', list: LAMPS, def: 'own', free: true }, glow: { name: 'Underglow', list: GLOWS, def: 'none', free: true }, dirt: { name: 'Dirt', range: [0, 1], def: 'own' },
};
export const partSlot = (part, kind) => `${part}:${kind}`;
const OPEN = new Set(['bullet', 'splendor', 'scooty', 'tractor']); // no windscreen to tint
/** Which parts make sense for a vehicle */
export const partsFor = (kind) => Object.keys(PARTS).filter((p) => p !== 'tint' || !OPEN.has(kind));
export const isColour = (v) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);

/** Everything fitted on one vehicle, ready to use. get(slot) gives the saved value or nothing. Unknown values count as "as it came" */
export function lookOf(get, kind) {
  const val = (p) => { const v = get(partSlot(p, kind)), P = PARTS[p]; return P.free && isColour(v) ? v : typeof v === 'string' && Object.hasOwn(P.list, v) ? v : P.def; }, col = (p) => { const v = val(p); return isColour(v) ? v : PARTS[p].list[v]?.c ?? null; };
  const stripe = val('stripeColour'), dirt = get(partSlot('dirt', kind));
  return { finish: FINISHES[val('finish')], stripes: STRIPES[val('stripes')].shape, stripeColour: isColour(stripe) ? stripe : COLOURS[stripe], rims: RIMS[val('rims')], tint: TINTS[val('tint')].glass || null, lamps: col('lamps'), glow: col('glow'), dirt: typeof dirt === 'number' && Number.isFinite(dirt) ? clamp(dirt, 0, 1) : null };
}
