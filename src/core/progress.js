// The player's saved progress: coins, experience, what they own, what they have fitted, counters and achievements.
// One object, `ctx.progress`, shared by every part of the game. How to use it: docs/PROGRESS.md.
// No DOM in here, so it also runs in the node tests. Best times and the wildlife log keep their own older keys.
const KEY = 'ponmudi_v3_profile';
/** Experience needed to reach each level, and its name. Index 0 is level 1. */
export const LEVELS = [
  [0, 'Learner', 'പഠിതാവ്'], [300, 'Cleaner', 'കിളി'], [800, 'Village driver', 'നാട്ടിലെ ഡ്രൈവർ'], [1600, 'Town driver', 'ടൗൺ ഡ്രൈവർ'], [2800, 'Highway driver', 'ഹൈവേ ഡ്രൈവർ'], [4500, 'Hill driver', 'മലയോര ഡ്രൈവർ'],
  [6800, 'Hairpin expert', 'വളവ് വിദഗ്ധൻ'], [10000, 'Senior driver', 'സീനിയർ ഡ്രൈവർ'], [14500, 'Ashaan', 'ആശാൻ'], [20000, 'Ponmudi Legend', 'പൊന്മുടി ഇതിഹാസം'],
  [26500, 'Night traveller', 'രാത്രിയാത്രികൻ'], [34000, 'Rain driver', 'മഴയാത്രികൻ'], [42500, 'Friend of elephants', 'ആനച്ചങ്ങാതി'], [52000, 'Tea country driver', 'തേയിലനാട്ടുകാരൻ'], [63000, 'Master of 22 bends', '22 വളവിന്റെ ആശാൻ'],
  [75000, 'Cloud traveller', 'മേഘയാത്രികൻ'], [88000, 'Star of the Ghats', 'സഹ്യന്റെ താരം'], [102000, 'King of the hill', 'മലയുടെ രാജാവ്'], [117000, 'Living legend', 'ജീവിക്കുന്ന ഇതിഹാസം'], [135000, 'Soul of Ponmudi', 'പൊന്മുടിയുടെ ആത്മാവ്'],
];
export function levelOf(xp) {
  let n = 1; while (n < LEVELS.length && xp >= LEVELS[n][0]) n++;
  const from = LEVELS[n - 1][0], to = LEVELS[n]?.[0] ?? null;
  return { level: n, name: LEVELS[n - 1][1], mal: LEVELS[n - 1][2], from, to, part: to === null ? 1 : (xp - from) / (to - from) };
}

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v), num = (v) => (Number.isFinite(v) && v > 0 ? v : 0), copy = (v) => JSON.parse(JSON.stringify(v));
const numbers = (o) => Object.fromEntries(Object.entries(isObj(o) ? o : {}).filter(([, v]) => Number.isFinite(v)));
const BAD = new Set(['__proto__', 'constructor', 'prototype']);

/** Turns anything (an old save, a damaged one, one from a server) into a valid profile. */
function clean(raw) {
  const r = isObj(raw) ? raw : {}, led = {};
  for (const id in isObj(r.led) ? r.led : {}) if (!BAD.has(id)) led[id] = { in: Math.floor(num(r.led[id]?.in)), out: Math.floor(num(r.led[id]?.out)), xp: Math.floor(num(r.led[id]?.xp)) };
  return { ...r, v: 1, led, owned: numbers(r.owned), stats: numbers(r.stats), done: numbers(r.done), fit: isObj(r.fit) ? r.fit : {}, fitAt: num(r.fitAt), box: isObj(r.box) ? r.box : {}, boxAt: numbers(r.boxAt) };
}
/** Joins two copies of one player's progress, for sync between devices. Nothing earned on either side is lost, and doing it twice changes nothing. */
export function mergeProfiles(a, b) {
  const A = clean(a), B = clean(b), o = { ...A, led: { ...A.led }, box: { ...A.box }, boxAt: { ...A.boxAt } };
  for (const id in B.led) { const p = A.led[id] || { in: 0, out: 0, xp: 0 }, q = B.led[id]; o.led[id] = { in: Math.max(p.in, q.in), out: Math.max(p.out, q.out), xp: Math.max(p.xp, q.xp) }; }
  const pick = (x, y, f) => { const m = { ...x }; for (const k in y) m[k] = k in x ? f(x[k], y[k]) : y[k]; return m; };
  o.owned = pick(A.owned, B.owned, Math.min); o.done = pick(A.done, B.done, Math.min); o.stats = pick(A.stats, B.stats, Math.max);
  if (B.fitAt > A.fitAt) { o.fit = B.fit; o.fitAt = B.fitAt; }
  for (const k in B.box) if (!(k in A.box) || (B.boxAt[k] || 0) > (A.boxAt[k] || 0)) { o.box[k] = B.box[k]; o.boxAt[k] = B.boxAt[k] || 0; }
  return o;
}

export function createProgress(bus, { storage = globalThis.localStorage, now = () => Date.now() } = {}) {
  let d, timer = null; const list = new Map(); // achievements
  try { const t = storage.getItem(KEY); try { d = clean(t ? JSON.parse(t) : {}); } catch { storage.setItem(`${KEY}_damaged`, t); d = clean({}); } } catch { d = clean({}); } // storage blocked: progress lasts until the page closes
  if (!d.device) d.device = `d${now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  // Each device counts its own coins and experience; the totals are the sums. That is what makes joining two devices safe.
  const mine = () => (d.led[d.device] ||= { in: 0, out: 0, xp: 0 }), sum = (k) => { let n = 0; for (const id in d.led) n += d.led[id][k]; return n; };

  function save() { if (timer) { clearTimeout(timer); timer = null; } try { storage.setItem(KEY, JSON.stringify(d)); } catch { /* storage blocked or full */ } }
  /** Small changes while driving are written together, at most once a second. */
  function later() { if (!timer) { timer = setTimeout(save, 1000); timer.unref?.(); } }
  const changed = (what) => { later(); bus.emit('progress', { what }); };
  const whole = (n) => Math.max(0, Math.round(Number(n) || 0));

  const api = {
    // ---- coins and experience
    get coins() { return Math.max(0, sum('in') - sum('out')); }, get xp() { return sum('xp'); }, get level() { return levelOf(sum('xp')); },
    /** Give coins and experience. why is a short label, such as 'overtake'. */
    earn({ coins = 0, xp = 0, why = '' }) {
      coins = whole(coins); xp = whole(xp); if (!coins && !xp) return; const was = api.level.level, m = mine(); m.in += coins; m.xp += xp; changed('coins');
      bus.emit('earn', { coins, xp, why }); const L = api.level; if (L.level > was) { save(); for (let n = was + 1; n <= L.level; n++) bus.emit('levelup', n === L.level ? L : levelOf(LEVELS[n - 1][0])); } // one for each level passed
    },
    /** Pay. Returns false and takes nothing if there are not enough coins. */
    spend(n) { n = whole(n); if (api.coins < n) return false; mine().out += n; changed('coins'); save(); return true; },

    // ---- things owned: ids such as 'vehicle:auto' or 'paint:sunset'
    owns: (id) => id in d.owned,
    unlock(id) { if (api.owns(id)) return false; d.owned[id] = now(); changed('owned'); save(); bus.emit('unlock', { id }); return true; },
    buy(id, price) { if (api.owns(id) || !api.spend(price)) return false; return api.unlock(id); },

    // ---- what is fitted: one value per slot, such as fit('paint:ksrtc', 'sunset')
    fitted: (slot, def = null) => d.fit[slot] ?? def,
    fit(slot, value) { if (d.fit[slot] === value) return; d.fit[slot] = value; d.fitAt = now(); changed('fit'); save(); bus.emit('fit', { slot, value }); },

    // ---- counters that never go down
    stat: (name) => d.stats[name] || 0,
    count(name, n = 1) { if (!(n > 0)) return; d.stats[name] = (d.stats[name] || 0) + n; changed('stats'); check(name); },
    /** Keep the highest value seen */
    atLeast(name, v) { if (!(v > (d.stats[name] || 0))) return; d.stats[name] = v; changed('stats'); check(name); },

    // ---- achievements: { id, name, line, stat, goal, coins }. Reached when counter `stat` gets to `goal`; without a stat, call achieve(id).
    define(items) { for (const a of items) list.set(a.id, a); for (const a of items) test(a); },
    get achievements() { return [...list.values()].map((a) => ({ ...a, done: a.id in d.done, at: d.done[a.id] || 0, now: a.stat ? Math.min(a.goal, api.stat(a.stat)) : a.id in d.done ? 1 : 0, goal: a.goal || 1 })); },
    achieve(id) {
      const a = list.get(id); if (!a || id in d.done) return false; d.done[id] = now(); changed('done'); bus.emit('achievement', a); api.earn({ coins: a.coins || 0, xp: a.coins || 0, why: 'achievement' }); save(); return true;
    },

    // ---- a private drawer for each part of the game. Change the object you get, then call save on it.
    box(name, def = {}) {
      if (!isObj(d.box[name])) d.box[name] = copy(def); for (const k in def) if (!(k in d.box[name])) d.box[name][k] = copy(def[k]);
      return { get data() { return d.box[name]; }, set data(v) { d.box[name] = v; }, save() { d.boxAt[name] = now(); changed(name); } };
    },

    // ---- for sync between devices
    export: () => copy(d),
    /** Join progress from another device into this one. */
    import(other) { const device = d.device; d = mergeProfiles(d, copy(other ?? {})); d.device = device; save(); bus.emit('progress', { what: 'all' }); for (const a of list.values()) test(a); },
    save,
  };
  function test(a) { if (a.stat && !(a.id in d.done) && api.stat(a.stat) >= a.goal) api.achieve(a.id); }
  function check(name) { for (const a of list.values()) if (a.stat === name) test(a); }
  if (globalThis.document) { addEventListener('pagehide', save); document.addEventListener('visibilitychange', () => { if (document.hidden) save(); }); }
  return api;
}
