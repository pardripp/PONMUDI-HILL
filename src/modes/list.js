// The ways to play. Each entry is only numbers and words; rules.js turns it into a ride.
// s = metres along the road, 0 in the village and 6760 at the summit.
import { route } from '../core/route.js';

const P = route.pinEnd, TOP = route.finishS, START = route.startS;
export const MODES = {
  climb: { name: 'The climb', mal: 'കയറ്റം', line: 'Village to summit, against the clock and your own ghost.', icon: 'road' },
  bus: { name: 'Bus driver', mal: 'ബസ് ഡ്രൈവർ', line: 'Stop for passengers, drive gently and keep to the timetable.', icon: 'bus', vehicle: 'ksrtc' },
  delivery: { name: 'Delivery', mal: 'ചരക്ക്', line: 'Carry eggs up or tea down without breaking anything.', icon: 'crate', options: [['eggs', 'Eggs up'], ['tea', 'Tea down']] },
  downhill: { name: 'Downhill', mal: 'ഇറക്കം', line: 'Down all 22 hairpins. Hot brakes stop biting.', icon: 'down' },
  endless: { name: 'Endless traffic', mal: 'തിരക്ക്', line: 'Three hits and it is over. The road never ends.', icon: 'endless' },
  night: { name: 'Night drive', mal: 'രാത്രി', line: 'Headlights, fog and elephants in the dark.', icon: 'moon' },
  story: { name: 'Hill stories', mal: 'കഥകൾ', line: 'Help the people of the hill, one errand at a time.', icon: 'talk' },
};
export const CARGO = {
  eggs: { name: 'Eggs', lat: 5.6, lon: 6.2, hit: 5.5, rate: 2.6, unit: 'eggs', count: 180 },
  tea: { name: 'Tea chests', lat: 7.2, lon: 7.8, hit: 4, rate: 2.2, unit: 'chests', count: 24 },
  milk: { name: 'Milk cans', lat: 6.4, lon: 6.8, hit: 4.5, rate: 2.4, unit: 'litres', count: 80 },
  flowers: { name: 'Jasmine', lat: 6, lon: 6.8, hit: 5, rate: 2.4, unit: 'garlands', count: 120 },
};
/** Bus stops, in order. near = where to look for level ground; the exact spot is worked out from the road */
export const STOPS = [
  { name: 'Village bazaar', mal: 'അങ്ങാടി', near: 700 }, { name: 'Kallar bridge', mal: 'കല്ലാർ പാലം', near: 1075 }, { name: 'Kallar tea stall', mal: 'കല്ലാർ ചായക്കട', near: P[4] + 60 },
  { name: 'Rubber-tea border', mal: 'റബ്ബർ തോട്ടം', near: P[7] + 60 }, { name: 'Tea factory', mal: 'തേയില ഫാക്ടറി', near: P[11] + 60 }, { name: 'Echo Point', mal: 'എക്കോ പോയിന്റ്', near: P[15] + 60 },
  { name: 'Golden Peak', mal: 'ഗോൾഡൻ പീക്ക്', near: P[18] + 60 }, { name: 'Ponmudi summit', mal: 'പൊന്മുടി', near: TOP - 45 },
];

/** What a mode asks of a ride. option = the cargo for a delivery */
export function rideFor(id, option) {
  switch (id) {
    case 'bus': return { id, start: START, goal: null, stops: STOPS, pace: 9.1 };
    case 'delivery': return option === 'tea' ? { id, option: 'tea', dir: -1, start: P[11] + 45, goal: 756, cargo: 'tea', brakes: true, pace: 10.6 } : { id, option: 'eggs', start: START, goal: TOP, cargo: 'eggs', pace: 10.2 };
    case 'downhill': return { id, dir: -1, start: TOP - 8, goal: 1180, brakes: true, pace: 12 };
    case 'endless': return { id, start: START, goal: null, lives: 3, endless: true };
    case 'night': return { id, start: START, goal: TOP, night: true, pace: 10.6 };
    default: return { id: 'climb', start: START, goal: TOP };
  }
}
