// "Beat my time" links. The whole challenge is inside the link, after the #, so it needs no account and no server:
//   #c=bullet~3w0~<22 hairpin times>~Anu
// Times are tenths of a second in base 36. The hairpin times let the game say how far ahead or behind you are at each bend.
import { VEHICLES } from '../core/config.js';
const PINS = 22;
export const tidyName = (t) => String(t || '').replace(/[^\p{L}\p{M}\p{N} ._-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16);

/** c = { vehicle, time, splits: seconds at each hairpin or null, name } */
export function packChallenge({ vehicle, time, splits, name }) {
  const t = (v) => Math.round(v * 10), ok = splits?.length === PINS && splits.every((v, i) => v >= (splits[i - 1] || 0) && v <= time); let was = 0;
  return [vehicle, t(time).toString(36), ok ? splits.map((v) => { const d = t(v) - was; was += d; return Math.min(46655, d).toString(36).padStart(3, '0'); }).join('') : '', encodeURIComponent(tidyName(name))].join('~');
}
/** Returns null for anything that is not a proper challenge: links can be typed by anyone */
export function readChallenge(text) {
  const [vehicle, t, s = '', n = ''] = String(text || '').split('~'); if (!Object.hasOwn(VEHICLES, vehicle) || !/^[0-9a-z]{1,5}$/.test(t || '')) return null;
  const time = parseInt(t, 36) / 10; if (time < VEHICLES[vehicle].par / 2 || time > 7200) return null; let splits = null, name = '';
  if (new RegExp(`^[0-9a-z]{${PINS * 3}}$`).test(s)) { let at = 0; splits = s.match(/.{3}/g).map((d) => (at += parseInt(d, 36)) / 10); if (splits[PINS - 1] > time) splits = null; }
  try { name = tidyName(decodeURIComponent(n)); } catch { /* damaged link */ } return { vehicle, time, splits, name };
}

/** Times at each hairpin for the ride in progress, and the friend's time to beat */
export function createChallenge({ bus, state, ctx = {} }) {
  let splits = [], target = null, taken = false, last = null; const rides = (m) => m === 'ride' || m === 'paused';
  bus.on('mode', ({ mode, prev }) => { if (mode === 'countdown' && prev !== 'paused') { splits = []; last = null; } if (mode === 'menu') taken = false; });
  bus.on('pin', (p) => {
    if (!rides(state.mode) || state.rideMode !== 'climb' || p.pin !== splits.length + 1) return; splits.push(state.rideTime);
    if (taken && target?.splits && state.vehicle === target.vehicle) { last = state.rideTime - target.splits[p.pin - 1]; bus.emit('online:gap', { gap: last, pin: p.pin, name: target.name }); }
  });
  return {
    get target() { return target; }, get active() { return taken; },
    offer(c) { target = c; taken = false; bus.emit('online', { what: 'challenge' }); },
    drop() { target = null; taken = false; bus.emit('online', { what: 'challenge' }); },
    /** Starts the challenge. Returns false if the vehicle cannot be chosen because it is still locked */
    take() { if (!target) return false; if (ctx.rewards && !ctx.rewards.canDrive(target.vehicle)) return false; if (state.vehicle !== target.vehicle) bus.emit('cmd:vehicle', target.vehicle); if (state.vehicle !== target.vehicle) return false; ctx.modes?.select('climb'); state.rideMode = 'climb'; taken = true; bus.emit('cmd:start'); return true; },
    /** How the finished ride compares, in seconds. Below zero is a win. null if this ride was not the challenge. */
    verdict: (r) => (taken && target && !r?.eased && r?.mode === 'climb' && r.vehicle === target.vehicle ? r.time - target.time : null),
    pack: (r, name) => packChallenge({ vehicle: r.vehicle, time: r.time, splits: splits.slice(), name }),
  };
}
