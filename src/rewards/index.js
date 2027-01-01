// Turns driving into coins, stars, prizes and reasons to come back. Listens to the game and writes to ctx.progress.
// No DOM in here (node tests run it). Screens are in ui/garage.js and ui/goals.js; roadside decorations in decor.js.
import { VEHICLES } from '../core/config.js';
import { ACHIEVEMENTS } from './achievements.js';
import { UPGRADES, UPGRADE_PRICE, upgradeId, upgradeLevel, upgradesOf, SHOP, slotOf, freeOf } from './catalog.js';
import { dayOf, weekOf, dailyChallenge, giftFor, weeklyMissions, WEEK_BONUS, festivalOn, monsoonOn, weekendVehicle } from './calendar.js';

/** What driving pays. Experience is always the same number as the coins. */
export const PAY = { overtake: 5, close: 3, pin: 5, wild: 25, finish: 100, clean: 100, star: 50, best: 50, festival: 100, monsoon: 50, collect: 20, viewpoint: 50, rare: 50, photo: 5 };
const WILD = ['elephant', 'tiger', 'gaur', 'deer', 'boar', 'peacock', 'tahr', 'cow'];

export function createRewards({ bus, state, progress, route }, { now = () => Date.now() } = {}) {
  const daily = progress.box('daily', { last: 0, streak: 0, done: 0 }), week = progress.box('weekly', { week: 0, base: {}, paid: [] }), shots = progress.box('photos', { day: 0, n: 0 });
  const pay = (coins, why) => progress.earn({ coins, xp: coins, why }), riding = () => state.mode === 'ride', climb = () => state.rideMode === 'climb';
  let R = null, fromS = null, metres = 0;
  const fresh = () => { R = { coins: 0, hits: 0, overtakes: 0, close: 0, cleanPins: 0, run: 0, lastHits: 0, daily: null, lines: [] }; }; fresh();

  // ---------------------------------------------------------------- vehicles: free, bought, or lent for the weekend
  const owns = (id) => !!VEHICLES[id] && (!VEHICLES[id].price || progress.owns(`vehicle:${id}`)), trial = (id) => { const w = weekendVehicle(now()); return w.open && w.vehicle === id; }, canDrive = (id) => owns(id) || trial(id);
  state.upgrades = (kind) => upgradesOf(progress, kind);
  const upgradeSum = (kind) => Object.values(upgradesOf(progress, kind)).reduce((a, b) => a + b, 0);

  // ---------------------------------------------------------------- counting
  bus.on('earn', (e) => { if (riding() || state.mode === 'countdown') R.coins += e.coins; });
  bus.on('levelup', (L) => { progress.earn({ coins: 100 * L.level, why: 'level' }); if (L.level >= 10) prizes(); });
  bus.on('hit', () => { if (riding()) R.hits++; });
  bus.on('overtake', (e) => { if (!riding()) return; R.overtakes++; progress.count('overtakes'); progress.atLeast('bestStreak', e.streak || 1); pay(PAY.overtake + Math.min(5, (e.streak || 1) - 1), 'overtake'); watch(); });
  bus.on('close', () => { if (!riding()) return; R.close++; progress.count('closeCalls'); pay(PAY.close, 'close'); watch(); });
  // The board of a hairpin shows as you reach it, so what counts is a clean road since the last one
  bus.on('pin', () => { if (!riding()) return; progress.count('pins'); if (R.hits === R.lastHits) { R.run++; R.cleanPins = Math.max(R.cleanPins, R.run); progress.count('cleanPins'); pay(PAY.pin, 'pin'); } else R.run = 0; R.lastHits = R.hits; watch(); });
  bus.on('wild', (e) => { if (!riding()) return; progress.count('wildSeen'); if (!progress.stat(`wild:${e.kind}`)) { pay(PAY.wild, 'wild'); } progress.count(`wild:${e.kind}`); kinds(); });
  const kinds = () => progress.atLeast('wildKinds', WILD.filter((k) => progress.stat(`wild:${k}`)).length);
  // Photo mode and the album tell us what was found; paying happens here
  bus.on('collect', () => { progress.count('collectibles'); pay(PAY.collect, 'collect'); }); bus.on('viewpoint', () => { progress.count('viewpoints'); pay(PAY.viewpoint, 'viewpoint'); });
  bus.on('rare', (e) => { progress.count('rareSightings'); if (e?.first) pay(PAY.rare, 'rare'); }); bus.on('photo:taken', () => { progress.count('photos'); const d = dayOf(now()); if (shots.data.day !== d) shots.data = { day: d, n: 0 }; if (shots.data.n < 5) { shots.data.n++; shots.save(); pay(PAY.photo, 'photo'); } }); // the first five a day
  const where = () => (state.rules?.cfg.endless ? state.rules.distance : state.player.s); // the endless road jumps back to the village, its distance does not
  bus.on('mode', ({ mode, prev }) => {
    const p = state.player; if (!p) return;
    if (prev === 'ride' && fromS !== null && mode !== 'menu') { metres += Math.abs(where() - fromS); fromS = null; if (metres >= 100) { progress.count('km', Math.round(metres / 100) / 10); metres = 0; } }
    if (mode === 'countdown' && prev !== 'paused') fresh(); if (mode === 'ride') fromS = where();
  });

  // ---------------------------------------------------------------- the end of a ride
  let ending = false; bus.on('achievement', (a) => { if (ending) R.lines.push([a.name, a.coins]); }); bus.on('mission', (m) => { if (ending) R.lines.push([m.name, m.coins]); });
  bus.on('result', (r) => {
    const t = now(), fest = festivalOn(t), wet = monsoonOn(t), line = (name, coins, why) => { if (coins > 0) { R.lines.push([name, coins]); pay(coins, why); } };
    const extra = r.mode === 'climb' ? 0 : r.coins || 0, road = R.coins - extra; if (extra) R.lines.push(['This ride', extra]); if (road > 0) R.lines.push(['On the road', road]); ending = true;
    r.upgraded = upgradeSum(r.vehicle); const done = !r.failed || (r.mode === 'endless' && r.distance > 2000), top = !r.failed && (['climb', 'night', 'bus'].includes(r.mode) || r.option === 'eggs'); if (top) progress.count('finishes'); progress.atLeast('topKmh', Math.round(r.topSpeed * 3.6)); if (done) progress.count(`rides:${r.vehicle}`); progress.atLeast('vehiclesFinished', Object.keys(VEHICLES).filter((k) => progress.stat(`rides:${k}`)).length);
    if (r.mode === 'climb') {
      const two = trial(r.vehicle) ? 2 : 1; line(two === 2 ? 'Reached the top, weekend double' : 'Reached the top', PAY.finish * two, 'finish'); line('Stars', r.stars * PAY.star * two, 'stars'); if (!r.hits) { progress.count('perfect'); line('Not a scratch', PAY.clean * two, 'clean'); } if (r.isBest) line('Best time', PAY.best, 'best');
      progress.count('starsWon', r.stars); progress.atLeast('bestStars', r.stars); progress.atLeast(`stars:${r.vehicle}`, r.stars); progress.atLeast('starsTotal', Object.keys(VEHICLES).reduce((n, k) => n + progress.stat(`stars:${k}`), 0));
    } // the other ways to play have paid for themselves already (modes/index.js)
    if (fest && done) { line(`${fest.name} bonus`, PAY.festival, 'festival'); progress.count(`fest:${fest.id}`); progress.atLeast('festKinds', ['onam', 'vishu', 'xmas'].filter((k) => progress.stat(`fest:${k}`)).length); } if (wet && done) { line('Rain bonus', PAY.monsoon, 'monsoon'); progress.count('fest:monsoon'); }
    prizes(); watch(r); if (R.daily) R.lines.push(['Daily challenge', R.daily]); checkWeek(); ending = false; const rest = R.coins - R.lines.reduce((n, l) => n + l[1], 0); if (rest > 0) R.lines.push(['Level gift', rest]); r.coins = R.coins; r.earned = R.lines; progress.save();
  });
  /** Things that are won, not bought. Checked again at the start, so progress joined from another device counts too. */
  function prizes() {
    const f = (id) => progress.stat(`fest:${id}`), won = (ok, ...ids) => { if (ok) for (const id of ids) progress.unlock(id); };
    won(f('onam') >= 1, 'paint:onam'); won(f('onam') >= 3, 'sticker:flowers'); won(f('vishu') >= 1, 'paint:vishu'); won(f('xmas') >= 1, 'paint:xmas', 'outfit:santa'); won(f('xmas') >= 3, 'sticker:stars'); won(f('monsoon') >= 1, 'outfit:rain'); won(f('monsoon') >= 5, 'paint:monsoon'); won(progress.level.level >= 10, 'paint:legend', 'outfit:legend', 'helmet:legend');
  }

  // ---------------------------------------------------------------- daily challenge: judged while driving, or at the top for time and hits
  const today = () => dailyChallenge(now());
  function watch(r = null) {
    const c = today(); if (daily.data.done === c.day || !climb() || state.vehicle !== c.vehicle || (!r && !riding())) return;
    const ok = c.key === 'time' ? r && r.time <= c.goal : c.key === 'hits' ? r && r.hits <= c.goal : R[c.key] >= c.goal; if (!ok) return;
    daily.data.done = c.day; daily.save(); R.daily = r ? c.coins : null; progress.count('dailies'); pay(c.coins, 'daily'); bus.emit('daily', c); checkWeek();
  }

  // ---------------------------------------------------------------- weekly missions
  function missions() {
    const w = weekOf(now()), list = weeklyMissions(now()); if (week.data.week !== w) { week.data = { week: w, base: Object.fromEntries(list.map((m) => [m.stat, progress.stat(m.stat)])), paid: [] }; week.save(); }
    return list.map((m) => { const n = Math.max(0, progress.stat(m.stat) - (week.data.base[m.stat] || 0)); return { ...m, now: Math.min(m.goal, Math.floor(n + 1e-6)), done: week.data.paid.includes(m.stat) }; });
  }
  let busy = false;
  function checkWeek() {
    if (busy) return; busy = true; const list = missions();
    for (const m of list) if (!m.done && m.now >= m.goal) { week.data.paid.push(m.stat); week.save(); pay(m.coins, 'mission'); bus.emit('mission', m); if (week.data.paid.length === list.length) pay(WEEK_BONUS, 'week'); } busy = false;
  }
  bus.on('progress', ({ what }) => { if (what === 'stats') checkWeek(); });

  // ---------------------------------------------------------------- the daily gift
  function gift() { const d = dayOf(now()), g = daily.data, ready = d > g.last, streak = ready ? (d === g.last + 1 ? g.streak + 1 : 1) : g.streak; return { ready, streak, coins: giftFor(streak), next: giftFor(streak + 1) }; }
  function claim() { const g = gift(); if (!g.ready) return 0; daily.data.last = dayOf(now()); daily.data.streak = g.streak; daily.save(); progress.atLeast('bestDays', g.streak); pay(g.coins, 'gift'); progress.save(); return g.coins; }

  // ---------------------------------------------------------------- the shop
  const priceOf = (type, id) => SHOP[type]?.[id]?.price ?? null, has = (type, id) => id === freeOf(type) || progress.owns(`${type}:${id}`);
  function buyVehicle(id) { const p = VEHICLES[id]?.price; if (!p || !progress.buy(`vehicle:${id}`, p)) return false; progress.count('bought'); return true; }
  function buyUpgrade(kind, part) { const n = upgradeLevel(progress, kind, part); if (!UPGRADES[part] || !owns(kind) || n >= UPGRADE_PRICE.length || !progress.buy(upgradeId(kind, part, n + 1), UPGRADE_PRICE[n])) return false; progress.count('upgrades'); progress.atLeast('mostUpgrades', upgradeSum(kind)); return true; }
  /** Buys it if needed, then puts it on. False when it is a prize not won yet, or too dear. */
  function wear(type, id, kind) { if (!SHOP[type]?.[id]) return false; if (!has(type, id)) { const p = priceOf(type, id); if (p === null || !progress.buy(`${type}:${id}`, p)) return false; } progress.fit(slotOf(type, kind), id); return true; }

  progress.define(ACHIEVEMENTS); prizes(); missions();
  const api = { owns, trial, canDrive, upgradeSum, today, get dailyDone() { return daily.data.done === dayOf(now()); }, missions, gift, claim, has, buyVehicle, buyUpgrade, wear, get ride() { return R; },
    get festival() { return festivalOn(now()); }, get monsoon() { return monsoonOn(now()); }, get weekend() { return weekendVehicle(now()); }, now };
  state.monsoon = api.monsoon; return api;
}
