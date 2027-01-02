// What is hidden along the road: viewpoints to stop at, and little brass bowls of red manjadi seeds to drive up to.
// Pure functions, no drawing, so a test can check that every one of them can be reached.
import { route, ZONES } from '../core/route.js';
import { rng } from '../core/noise.js';

const ZONE_NAMES = { highway: ['State highway', 'സംസ്ഥാന പാത'], village: ['Kallar village', 'കല്ലാർ ഗ്രാമം'], river: ['Kallar river', 'കല്ലാർ പുഴ'], forest: ['Rainforest', 'മഴക്കാട്'], tea: ['Tea estates', 'തേയിലത്തോട്ടം'], mist: ['Mist forest', 'കോടക്കാട്'], pine: ['Pine ridge', 'പൈൻ കാട്'], grassland: ['High grassland', 'പുൽമേട്'], summit: ['Ponmudi summit', 'പൊന്മുടി'] };
/** Words for a spot on the road: { name, mal, line } */
export function placeAt(s) {
  let z = ZONES[0].id; for (const q of ZONES) if (s >= q.from) z = q.id; const alt = `${Math.round(route.altitudeAt(s) / 5) * 5} m`;
  for (const p of route.pins) if (s > route.pinStart[p.pin] - 45 && s < route.pinEnd[p.pin] + 30) return { name: p.name, mal: p.mal, line: `Hairpin ${p.pin} · ${alt}` };
  return { name: ZONE_NAMES[z][0], mal: ZONE_NAMES[z][1], line: alt };
}

/** Viewpoints: stop beside one and it is yours. s is where the sight stands, checked by the test against the planned landmarks */
export const VIEWPOINTS = [
  { id: 'bridge', s: 1130, name: 'Kallar bridge', mal: 'കല്ലാർ പാലം', line: 'The river comes down cold from the hill' },
  { id: 'chaya', s: 2220, name: 'Kallar tea stall', mal: 'കല്ലാർ ചായക്കട', line: 'Everyone stops here, so should you' },
  { id: 'banyan', s: 2660, name: 'Sacred banyan', mal: 'ആൽമരം', line: 'Older than the road' },
  { id: 'valley', s: 3192, name: 'Golden Valley View', mal: 'സ്വർണ്ണ താഴ്വര', line: 'A railing, a telescope and the whole valley' },
  { id: 'factory', s: 3909, name: 'Tea factory', mal: 'തേയില ഫാക്ടറി', line: 'You can smell it before you see it' },
  { id: 'cliff', s: 4265, name: "Devil's Elbow", mal: 'കൊടുങ്കുത്ത്', line: 'Look down, if you dare' },
  { id: 'echo', s: 4869, name: 'Echo Point', mal: 'എക്കോ പോയിന്റ്', line: 'Sound the horn and listen' },
  { id: 'cloud', s: 5370, name: 'Cloud Pass tower', mal: 'മേഘപ്പാത', line: 'The clouds are below you now' },
  { id: 'mast', s: 5941, name: 'Transmission mast', mal: 'റേഡിയോ ടവർ', line: 'Forty-six metres of red and white' },
  { id: 'shola', s: 6181, name: 'Golden shola grass', mal: 'മൊട്ടക്കുന്ന്', line: 'One bent tree and the wind' },
];
export const VIEW_REACH = 26; // metres along the road

/** 22 bowls, one for each stretch that ends in a hairpin, on the edge of the road. Some are on the wrong side, some round the bend */
export const BOWLS = (() => {
  const r = rng(2208), list = [];
  for (let p = 1; p <= 22; p++) {
    const from = p === 1 ? 120 : route.pinEnd[p - 1] + 14, to = route.pinEnd[p] - 4, inBend = p % 3 === 0, s = inBend ? route.pinMid[p] + (r() - 0.5) * 16 : from + (route.pinStart[p] - 12 - from) * (0.15 + 0.75 * r());
    let at = Math.round(Math.min(to, s)); while (route.onBridge(at, 12)) at += 4;
    const side = inBend ? (route.curvatureAt(route.pinMid[p]) > 0 ? -1 : 1) : r() < 0.62 ? 1 : -1; // round a bend: the inside. On the straight: mostly the other side
    list.push({ id: p, s: at, off: side * (route.halfWidthAt(at) + 0.3), hint: p === 1 ? 'Before hairpin 1' : `Between hairpins ${p - 1} and ${p}` });
  }
  return list;
})();
/** One more bowl, of gold, in a new place every day and the same for everyone. after = the hairpin below it */
export function goldenFor(day) {
  const r = rng(day * 31 + 7); for (;;) {
    const s = Math.round(200 + r() * (route.finishS - 320)), side = r() < 0.5 ? 1 : -1; if (route.onBridge(s, 12) || BOWLS.some((b) => Math.abs(b.s - s) < 40)) continue;
    let after = 0; for (let p = 1; p <= 22; p++) if (route.pinMid[p] < s) after = p; return { id: 'gold', day, s, off: side * (route.halfWidthAt(s) + 0.3), after, hint: after === 0 ? 'before hairpin 1' : after === 22 ? 'after hairpin 22' : `between hairpins ${after} and ${after + 1}` };
  }
}
/** How far past the vehicle's side a bowl can be and still be picked up */
export const BOWL_REACH = 0.65;
/** Is the vehicle { x, z, heading, len, wid } touching the bowl at x, z? */
export function reaches(v, x, z) { const dx = x - v.x, dz = z - v.z, s = Math.sin(v.heading), c = Math.cos(v.heading), along = Math.abs(dx * s + dz * c), side = Math.abs(dx * c - dz * s); return along < v.len / 2 + BOWL_REACH && side < v.wid / 2 + BOWL_REACH; }
