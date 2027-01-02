// What the calendar brings: the daily challenge, three weekly missions, festivals, the monsoon and the weekend vehicle.
// Everything is worked out from the date alone, in Kerala time, so every player gets the same without a server.
import { VEHICLES } from '../core/config.js';

const DAY = 864e5, IST = 5.5 * 36e5;
/** Days since 1970 in Kerala */
export const dayOf = (ms) => Math.floor((ms + IST) / DAY);
/** Weeks run Monday to Sunday */
export const weekOf = (ms) => Math.floor((dayOf(ms) + 3) / 7);
const dateOf = (day) => new Date(day * DAY), monthDay = (day) => { const d = dateOf(day); return (d.getUTCMonth() + 1) * 100 + d.getUTCDate(); };
export const msToMidnight = (ms) => (dayOf(ms) + 1) * DAY - IST - ms;
export const msToMonday = (ms) => (weekOf(ms) + 1) * 7 * DAY - 3 * DAY - IST - ms;
/** Small seeded random numbers: the same seed gives the same list everywhere */
const dice = (seed) => { let a = (seed * 2654435761) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

// ------------------------------------------------------------------ the daily challenge
const FREE = Object.keys(VEHICLES).filter((k) => !VEHICLES[k].price), mins = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
// key: the number of the ride it looks at (see rewards/index.js). Goals come from measured rides: what an ordinary good ride reaches
const climb = (o) => ({ mode: 'climb', option: null, ...o });
const KINDS = [
  (v) => { const t = Math.round(VEHICLES[v].par * 1.2 / 10) * 10; return climb({ key: 'time', goal: t, name: 'Against the clock', line: `Reach the top within ${mins(t)}` }); },
  (v, r) => { const n = 15 + 5 * Math.floor(r * 3); return { mode: 'bus', option: null, vehicle: 'ksrtc', key: 'passengers', goal: n, name: 'Room for one more', line: `Carry ${n} passengers as the bus driver` }; },
  (v, r) => { const n = 12 + 2 * Math.floor(r * 4); return climb({ key: 'overtakes', goal: n, name: 'Coming through', line: `Overtake ${n} vehicles in one climb` }); },
  (v, r) => { const n = 70 + 10 * Math.floor(r * 3); return { mode: 'delivery', option: 'eggs', vehicle: r * 30 % 1 < 0.5 ? 'kaadan' : 'ksrtc', key: 'cargo', goal: n, name: 'Handle with care', line: `Deliver the eggs with ${n}% of them whole` }; },
  (v, r) => { const n = 1 + Math.floor(r * 3); return climb({ key: 'hits', goal: n, name: 'Soft hands', line: `Reach the top with ${n === 1 ? 'no more than 1 hit' : `no more than ${n} hits`}` }); },
  (v, r) => { const n = 2 + Math.floor(r * 3); return { mode: 'downhill', option: null, key: 'hits', goal: n, name: 'All the way down', line: `Ride downhill with no more than ${n} hits` }; },
  (v, r) => { const n = 6 + 2 * Math.floor(r * 3); return climb({ key: 'cleanPins', goal: n, name: 'Smooth bends', line: `Take ${n} hairpins in a row without a hit` }); },
  (v, r) => { const n = 3 + Math.floor(r * 3); return { mode: 'endless', option: null, key: 'distance', goal: n * 1000, name: 'Keep going', line: `Cover ${n} km in Endless traffic` }; },
  (v, r) => { const n = 1 + Math.floor(r * 2); return climb({ key: 'close', goal: n, name: 'Paper thin', line: `${n === 1 ? 'A near miss' : `${n} near misses`} with oncoming traffic in one climb` }); },
  (v, r) => { const n = 3 + Math.floor(r * 3); return { mode: 'night', option: null, key: 'hits', goal: n, name: 'Headlights on', line: `Reach the top at night with no more than ${n} hits` }; },
];
export function dailyChallenge(ms) {
  const day = dayOf(ms), r = dice(day + 11); r(); const vehicle = FREE[Math.floor(r() * FREE.length)], kind = (day * 3 + Math.floor(day / 10)) % KINDS.length; // every kind comes once in ten days, never the same two days running
  return { day, coins: 250, vehicle, ...KINDS[kind](vehicle, r()) };
}
/** One growing gift a day; the seventh is the big one, then the week starts again at the third */
export const GIFTS = [50, 75, 100, 125, 150, 200, 400];
export const giftFor = (streak) => GIFTS[streak <= 7 ? Math.max(1, streak) - 1 : 2 + ((streak - 8) % 5)];

// ------------------------------------------------------------------ weekly missions: counters that run from Monday
const MISSIONS = [
  { stat: 'overtakes', goal: 80, name: 'Overtake 80 vehicles', coins: 300 }, { stat: 'pins', goal: 88, name: 'Pass 88 hairpins', coins: 300 }, { stat: 'finishes', goal: 4, name: 'Reach the top 4 times', coins: 350 },
  { stat: 'km', goal: 30, name: 'Drive 30 km', coins: 300 }, { stat: 'closeCalls', goal: 5, name: '5 near misses with oncoming traffic', coins: 300 }, { stat: 'cleanPins', goal: 40, name: 'Take 40 hairpins without a hit', coins: 300 },
  { stat: 'dailies', goal: 3, name: 'Finish 3 daily challenges', coins: 400 }, { stat: 'wildSeen', goal: 30, name: 'Meet animals 30 times', coins: 300 }, { stat: 'starsWon', goal: 7, name: 'Win 7 stars on the climb', coins: 350 },
  { stat: 'busPassengers', goal: 50, name: 'Carry 50 bus passengers', coins: 400 }, { stat: 'deliveries', goal: 2, name: 'Make 2 deliveries', coins: 300 }, { stat: 'nightRides', goal: 2, name: 'Reach the top twice at night', coins: 350 }, { stat: 'otherRides', goal: 3, name: 'Finish 3 rides that are not the climb', coins: 350 },
];
export function weeklyMissions(ms) { const r = dice(weekOf(ms) + 901), left = MISSIONS.map((m) => m); r(); return Array.from({ length: 3 }, () => left.splice(Math.floor(r() * left.length), 1)[0]); }
export const WEEK_BONUS = 400; // for all three

// ------------------------------------------------------------------ festivals and the season
// Thiruvonam for each year, month * 100 + day. Later years fall back to early September.
const ONAM = { 2026: 826, 2027: 912, 2028: 901, 2029: 822, 2030: 909, 2031: 830, 2032: 916, 2033: 907, 2034: 828, 2035: 914, 2036: 903 };
/** The festival on a day, or null: { id, name, mal, line, daysLeft } */
export function festivalOn(ms) {
  const day = dayOf(ms), md = monthDay(day), y = dateOf(day).getUTCFullYear(), on = ONAM[y] || 905, mid = Date.UTC(y, Math.floor(on / 100) - 1, on % 100) / DAY;
  if (day >= mid - 10 && day <= mid + 3) return { id: 'onam', name: 'Onam', mal: 'ഓണാശംസകൾ', line: 'Flower garlands over the road and a bonus on every finish', daysLeft: mid + 3 - day };
  if (md >= 410 && md <= 420) return { id: 'vishu', name: 'Vishu', mal: 'വിഷു ആശംസകൾ', line: 'Konna flowers over the road and a bonus on every finish', daysLeft: 420 - md };
  if (md >= 1218 || md <= 103) { const end = Date.UTC(md >= 1218 ? y + 1 : y, 0, 3) / DAY; return { id: 'xmas', name: 'Christmas', mal: 'ക്രിസ്മസ് ആശംസകൾ', line: 'Paper stars over the road and a bonus on every finish', daysLeft: end - day }; }
  if (md >= 1028 && md <= 1107) return { id: 'piravi', name: 'Kerala Piravi', mal: 'കേരളപ്പിറവി ആശംസകൾ', line: 'Lamps and leaf garlands for the birthday of Kerala, and a bonus on every finish', daysLeft: Date.UTC(y, 10, 7) / DAY - day };
  if (md >= 122 && md <= 129) return { id: 'republic', name: 'Republic Day', mal: 'റിപ്പബ്ലിക് ദിനാശംസകൾ', line: 'Marigold strings over the road and a bonus on every finish', daysLeft: 129 - md };
  return null;
}
/** June to September: rain on the whole hill */
export const monsoonOn = (ms) => { const md = monthDay(dayOf(ms)); return md >= 601 && md <= 930; };
/** Saturday and Sunday: a garage vehicle anybody may drive */
const LOCKED = Object.keys(VEHICLES).filter((k) => VEHICLES[k].price);
export function weekendVehicle(ms) {
  const day = dayOf(ms), dow = (day + 3) % 7; // 0 = Monday
  const w = weekOf(ms), n = LOCKED.length, lap = Math.floor(w / n), order = LOCKED.map((k) => k), r = dice(lap + 77); for (let i = n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; } // each comes once before any returns
  return { vehicle: order[w % n], open: dow >= 5, daysToGo: dow >= 5 ? 0 : 5 - dow };
}
