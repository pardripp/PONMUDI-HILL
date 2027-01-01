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
// key: the number of the ride it looks at (see rewards/index.js). goal from what an ordinary good ride reaches
const KINDS = [
  (v) => { const t = Math.round(VEHICLES[v].par * 1.2 / 10) * 10; return { key: 'time', goal: t, name: 'Against the clock', line: `Reach the top within ${mins(t)}` }; },
  (v, r) => { const n = 1 + Math.floor(r * 3); return { key: 'hits', goal: n, name: 'Soft hands', line: `Reach the top with ${n === 1 ? 'no more than 1 hit' : `no more than ${n} hits`}` }; },
  (v, r) => { const n = 8 + 2 * Math.floor(r * 3); return { key: 'overtakes', goal: n, name: 'Coming through', line: `Overtake ${n} vehicles in one ride` }; },
  (v, r) => { const n = 6 + 2 * Math.floor(r * 3); return { key: 'cleanPins', goal: n, name: 'Smooth bends', line: `Take ${n} hairpins in a row without a hit` }; },
  (v, r) => { const n = 3 + Math.floor(r * 3); return { key: 'close', goal: n, name: 'Paper thin', line: `${n} near misses with oncoming traffic in one ride` }; },
];
export function dailyChallenge(ms) {
  const day = dayOf(ms), r = dice(day + 11); r(); const vehicle = FREE[Math.floor(r() * FREE.length)], kind = (day * 2 + Math.floor(day / 5)) % KINDS.length; // never the same kind two days running
  return { day, vehicle, coins: 250, ...KINDS[kind](vehicle, r()) };
}
/** One growing gift a day; the seventh is the big one, then the week starts again at the third */
export const GIFTS = [50, 75, 100, 125, 150, 200, 400];
export const giftFor = (streak) => GIFTS[streak <= 7 ? Math.max(1, streak) - 1 : 2 + ((streak - 8) % 5)];

// ------------------------------------------------------------------ weekly missions: counters that run from Monday
const MISSIONS = [
  { stat: 'overtakes', goal: 50, name: 'Overtake 50 vehicles', coins: 300 }, { stat: 'pins', goal: 88, name: 'Pass 88 hairpins', coins: 300 }, { stat: 'finishes', goal: 4, name: 'Reach the top 4 times', coins: 350 },
  { stat: 'km', goal: 30, name: 'Drive 30 km', coins: 300 }, { stat: 'closeCalls', goal: 15, name: '15 near misses', coins: 300 }, { stat: 'cleanPins', goal: 50, name: 'Take 50 hairpins without a hit', coins: 300 },
  { stat: 'dailies', goal: 3, name: 'Finish 3 daily challenges', coins: 400 }, { stat: 'wildSeen', goal: 6, name: 'Meet animals 6 times', coins: 300 }, { stat: 'starsWon', goal: 7, name: 'Win 7 stars', coins: 350 },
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
