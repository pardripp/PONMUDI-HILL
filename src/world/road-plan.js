// What is painted or laid on the road, and where: crossings, rumble strips, words, and paving blocks round some hairpins.
// Only looks: none of it changes the height or grip of the road. Pure data, no three.js.
import { route } from '../core/route.js';

export const MARK = { none: 0, zebra: 1, rumble: 2, slow: 3, school: 4, bus: 5 };
/** Metres of road each mark may use before and after its middle */
export const MARK_REACH = 9;
const before = (n) => Math.round(route.pinStart[n] - 34);
export const MARKS = [
  [506, 'school'], [532, 'zebra'], [602, 'rumble'], [626, 'slow'], [716, 'bus'], [750, 'zebra'], [966, 'slow'], [988, 'rumble'],
  [1078, 'slow'], [1466, 'rumble'], [before(1), 'slow'], [before(5), 'rumble'], [before(9), 'slow'], [before(13), 'rumble'], [before(19), 'slow'], [before(22), 'rumble'], [Math.round(route.finishS - 40), 'zebra'],
].map(([s, kind]) => ({ s, kind: MARK[kind] })).sort((a, b) => a.s - b.s).filter((m, i, l) => !i || m.s - l[i - 1].s > MARK_REACH * 2);
/** Hairpins laid with interlocking concrete blocks, as on other Kerala ghat roads, because tar tears up under turning buses */
export const PAVED = [4, 8, 12, 16, 19].map((n) => [Math.round(route.pinStart[n]) + 2, Math.round(route.pinEnd[n]) - 2]);

export const markAt = (s) => MARKS.find((m) => Math.abs(m.s - s) < MARK_REACH) || null;
export const pavedAt = (s) => PAVED.some(([a, b]) => s >= a && s < b);
/** Places where the road's look switches, so they must be stations */
export const PLAN_STOPS = [...MARKS.flatMap((m) => [m.s - MARK_REACH, m.s + MARK_REACH]), ...PAVED.flat()];
