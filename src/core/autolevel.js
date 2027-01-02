// The automatic graphics level and picture size. It goes by the usual one of the last 25 frames, so one long frame (a level being
// prepared, another window opening) never lowers anything, and it leaves the first moments after a change alone. What it
// learns is remembered on this device, so the next start begins at the right size instead of slowing down and finding it again.
const KEY = 'ponmudi_v2_autolevel', KEEP = 25, DAYS = 14, STEP = { down: 0.12, up: 0.08, least: 0.6 };
const SLOW = 21, FINE = 17.6, CRAWL = 40; // ms a frame

/** guess = the level for this graphics chip, chip = its name, store = localStorage or null */
export function createAutoLevel({ guess, chip = '', store = null, now = Date.now } = {}) {
  let old = null; try { const o = JSON.parse(store?.getItem(KEY)); if (o && o.chip === chip && o.guess === guess && now() - o.at < DAYS * 864e5 && ['low', 'medium', 'high'].includes(o.tier)) old = o; } catch { /* nothing kept */ }
  const last = new Float32Array(KEEP); let n = 0, slow = 0, fast = 0, quiet = 0, mid = 16.7;
  const a = {
    tier: old?.tier || guess, scale: 1, /** the usual frame, ms */ get mid() { return mid; },
    /** start at the size that held last time, if it was for this level */
    recall(level) { a.scale = old && old.level === level ? Math.min(1, Math.max(STEP.least, +old.scale || 1)) : 1; },
    /** look away for a while: after starting, and whenever something big changes */
    rest(ms = 2500) { quiet = Math.max(quiet, ms); n = 0; slow = fast = 0; },
    /** one frame of `ms`. Gives 'size' or 'tier' when that just changed. busy = the player is driving: the level then only drops if it crawls */
    frame(ms, { level, auto = false, busy = false }) {
      if (quiet > 0) { quiet -= ms; return null; } last[n++ % KEEP] = ms; if (n < KEEP) return null;
      if (n % 9 === 0) mid = Array.from(last).sort((x, y) => x - y)[KEEP >> 1];
      if (mid > SLOW) { slow += ms; fast = 0; } else if (mid < FINE) { fast += ms; slow = 0; } else slow = fast = 0;
      let did = null;
      if (slow > 1000 && a.scale > STEP.least) { a.scale = Math.max(STEP.least, a.scale - STEP.down * (mid > 33 ? 2 : 1)); did = 'size'; }
      else if (slow > 4000 && auto && level !== 'low' && (!busy || mid > CRAWL)) { a.tier = level === 'high' ? 'medium' : 'low'; a.scale = 1; did = 'tier'; }
      else if (fast > 6000 && a.scale < 1) { a.scale = Math.min(1, a.scale + STEP.up); did = 'size'; }
      if (!did) return null; slow = fast = 0; n = 0; a.save(did === 'tier' ? a.tier : level, auto); return did;
    },
    save(level, auto) { try { store?.setItem(KEY, JSON.stringify({ chip, guess, tier: auto ? a.tier : old?.tier || guess, level, scale: a.scale, at: now() })); } catch { /* storage blocked */ } },
  };
  return a;
}
