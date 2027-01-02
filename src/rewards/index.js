// Turns driving into coins, stars, prizes and reasons to come back. Listens to the game and writes to ctx.progress.
// No DOM in here (node tests run it). Screens are in ui/garage.js and ui/goals.js; roadside decorations in decor.js.
import { VEHICLES } from '../core/config.js';
import { ACHIEVEMENTS } from './achievements.js';
import { UPGRADES, UPGRADE_PRICE, upgradeId, upgradeLevel, upgradesOf, SHOP, SEASONS, LEVEL_PRIZES, slotOf, freeOf } from './catalog.js';
import { dayOf, weekOf, dailyChallenge, giftFor, weeklyMissions, WEEK_BONUS, festivalOn, monsoonOn, weekendVehicle } from './calendar.js';

/** What driving pays. Experience is always the same number as the coins. */
export const PAY = { overtake: 5, close: 10, pin: 5, wild: 25, finish: 100, clean: 100, star: 50, best: 50, festival: 100, monsoon: 50, collect: 20, viewpoint: 50, rare: 50, photo: 5, token: 10 };
// What the finish board calls each kind of pay. Achievements and missions go by their own names
const LABEL = { overtake: (R) => (R.overtakes === 1 ? '1 overtake' : `${R.overtakes} overtakes`), close: () => 'Near misses', pin: () => 'Clean hairpins', wild: () => 'New animals', rare: () => 'Rare animal', collect: () => 'Manjadi bowls', viewpoint: () => 'Viewpoints', photo: () => 'Photos', token: () => 'Collected on the road', daily: () => 'Daily challenge', week: () => 'All three missions', level: () => 'Level gift' };
const WAYS = ['climb', 'bus', 'delivery', 'downhill', 'endless', 'night', 'story'], WILD = ['elephant', 'tiger', 'gaur', 'deer', 'boar', 'peacock', 'tahr', 'cow'];

export function createRewards({ bus, state, progress, route }, { now = () => Date.now() } = {}) {
  const daily = progress.box('daily', { last: 0, streak: 0, done: 0, spare: 0 }), week = progress.box('weekly', { week: 0, base: {}, paid: [] }), shots = progress.box('photos', { day: 0, n: 0 });
  const pay = (coins, why) => progress.earn({ coins, xp: coins, why }), riding = () => state.mode === 'ride';
  let R = null, fromS = null, metres = 0;
  const fresh = () => { R = { coins: 0, hits: 0, overtakes: 0, close: 0, cleanPins: 0, run: 0, lastHits: 0, by: {}, wins: [] }; }; fresh();

  // ---------------------------------------------------------------- vehicles: free, bought, or lent for the weekend
  const owns = (id) => !!VEHICLES[id] && (!VEHICLES[id].price || progress.owns(`vehicle:${id}`)), trial = (id) => { const w = weekendVehicle(now()); return w.open && w.vehicle === id; }, canDrive = (id) => owns(id) || trial(id);
  state.upgrades = (kind) => upgradesOf(progress, kind);
  const upgradeSum = (kind) => Object.values(upgradesOf(progress, kind)).reduce((a, b) => a + b, 0);

  // ---------------------------------------------------------------- counting
  bus.on('earn', (e) => { if (!riding() && state.mode !== 'countdown') return; R.coins += e.coins; if (e.why !== 'achievement' && e.why !== 'mission') R.by[e.why] = (R.by[e.why] || 0) + e.coins; });
  for (const k of ['achievement', 'mission']) bus.on(k, (a) => { if (riding()) R.wins.push([a.name, a.coins]); });
  bus.on('levelup', (L) => { progress.earn({ coins: 100 * L.level, why: 'level' }); progress.atLeast('level', L.level); prizes(); });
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
  bus.on('token', (e) => { if (!riding()) return; progress.count(`tok:${e.season}`); progress.count('tokens'); pay(PAY.token, 'token'); prizes(); });
  const where = () => (state.rules?.cfg.endless ? state.rules.distance : state.player.s); // the endless road jumps back to the village, its distance does not
  bus.on('mode', ({ mode, prev }) => {
    const p = state.player; if (!p) return;
    if (prev === 'ride' && fromS !== null && mode !== 'menu') { metres += Math.abs(where() - fromS); fromS = null; if (metres >= 100) { progress.count('km', Math.round(metres / 100) / 10); metres = 0; } }
    if (mode === 'countdown' && prev !== 'paused') fresh(); if (mode === 'ride') fromS = where();
  });

  // ---------------------------------------------------------------- the end of a ride
  bus.on('result', (r) => {
    const t = now(), fest = festivalOn(t), wet = monsoonOn(t), name = {}, line = (text, coins, why) => { name[why] = text; pay(coins, why); };
    r.upgraded = upgradeSum(r.vehicle); const done = !r.failed || (r.mode === 'endless' && r.distance > 2000), top = !r.failed && (['climb', 'night', 'bus'].includes(r.mode) || r.option === 'eggs');
    if (top) progress.count('finishes'); progress.atLeast('topKmh', Math.round(r.topSpeed * 3.6));
    if (done) { progress.count(`rides:${r.vehicle}`); progress.count(`way:${r.mode}`); if (r.mode !== 'climb') progress.count('otherRides'); progress.atLeast('waysPlayed', WAYS.filter((k) => progress.stat(`way:${k}`)).length); }
    progress.atLeast('vehiclesFinished', Object.keys(VEHICLES).filter((k) => progress.stat(`rides:${k}`)).length); name[r.mode] = 'This ride'; // the other ways to play pay for themselves (modes/index.js)
    if (r.mode === 'climb') {
      const two = trial(r.vehicle) ? 2 : 1; line(two === 2 ? 'Reached the top, weekend double' : 'Reached the top', PAY.finish * two, 'finish'); line(r.stars === 1 ? '1 star' : `${r.stars} stars`, r.stars * PAY.star * two, 'stars'); if (!r.hits) { progress.count('perfect'); line('No hits', PAY.clean * two, 'clean'); } if (r.isBest) line('Best time', PAY.best, 'best');
      progress.count('starsWon', r.stars); progress.atLeast('bestStars', r.stars); progress.atLeast(`stars:${r.vehicle}`, r.stars); progress.atLeast('starsTotal', Object.keys(VEHICLES).reduce((n, k) => n + progress.stat(`stars:${k}`), 0));
    }
    if (fest && done) { line(`${fest.name} bonus`, PAY.festival, 'festival'); progress.count(`fest:${fest.id}`); progress.atLeast('festKinds', ['onam', 'vishu', 'xmas'].filter((k) => progress.stat(`fest:${k}`)).length); } if (wet && done) { line('Rain bonus', PAY.monsoon, 'monsoon'); progress.count('fest:monsoon'); }
    prizes(); watch(r); checkWeek();
    // everything the ride paid, by name, and the lines always add up to the total
    const rows = [...Object.entries(R.by).map(([why, n]) => [name[why] || LABEL[why]?.(R) || 'Other', n]), ...R.wins].filter((l) => l[1] > 0), first = ['finish', 'stars', 'clean', 'best', r.mode].map((w) => name[w]); rows.sort((x, y) => first.includes(y[0]) - first.includes(x[0]));
    const shown = rows.slice(0, rows.length > 9 ? 8 : 9), rest = rows.slice(shown.length).reduce((n, l) => n + l[1], 0); if (rest) shown.push(['More goals', rest]); r.coins = R.coins; r.earned = shown; progress.save();
  });
  /** Things that are won, not bought. Checked again at the start, so progress joined from another device counts too. */
  function prizes() {
    const win = (have, steps) => { for (const [n, ...ids] of steps) if (have >= n) for (const id of ids) progress.unlock(id); };
    for (const k in SEASONS) { win(progress.stat(`fest:${k}`), SEASONS[k].rides); win(progress.stat(`tok:${k}`), SEASONS[k].tokens); } win(progress.level.level, Object.entries(LEVEL_PRIZES).map(([n, ids]) => [+n, ...ids]));
  }

  // ---------------------------------------------------------------- daily challenge: judged while driving, or at the top for time and hits
  const today = () => dailyChallenge(now());
  function watch(r = null) {
    const c = today(); if (daily.data.done === c.day || state.rideMode !== c.mode || state.vehicle !== c.vehicle || state.eased || (!r && !riding()) || (r && c.option && r.option !== c.option)) return;
    const over = r && (!r.failed || c.mode === 'endless'), got = { passengers: r?.bus?.carried, cargo: r?.cargo, distance: r?.distance }[c.key];
    const ok = c.key === 'time' ? over && r.time <= c.goal : c.key === 'hits' ? over && r.hits <= c.goal : c.key in R ? R[c.key] >= c.goal : over && got >= c.goal; if (!ok) return;
    daily.data.done = c.day; daily.save(); progress.count('dailies'); pay(c.coins, 'daily'); bus.emit('daily', c); checkWeek();
  }

  // ---------------------------------------------------------------- weekly missions
  function missions() {
    const w = weekOf(now()), list = weeklyMissions(now()); if (week.data.week !== w) { week.data = { week: w, base: Object.fromEntries(list.map((m) => [m.stat, progress.stat(m.stat)])), paid: [] }; week.save(); }
    for (const m of list) if (!(m.stat in week.data.base)) { week.data.base[m.stat] = progress.stat(m.stat); week.save(); } // a mission that an update of the game brought in mid-week starts from now
    return list.map((m) => { const n = Math.max(0, progress.stat(m.stat) - (week.data.base[m.stat] || 0)); return { ...m, now: Math.min(m.goal, Math.floor(n + 1e-6)), done: week.data.paid.includes(m.stat) }; });
  }
  let busy = false;
  function checkWeek() {
    if (busy) return; busy = true; const list = missions();
    for (const m of list) if (!m.done && m.now >= m.goal) { week.data.paid.push(m.stat); week.save(); pay(m.coins, 'mission'); bus.emit('mission', m); if (week.data.paid.length === list.length) { pay(WEEK_BONUS, 'week'); progress.count('fullWeeks'); } } busy = false;
  }
  bus.on('progress', ({ what }) => { if (what === 'stats') checkWeek(); });

  // ---------------------------------------------------------------- the daily gift
  // One missed day a week is forgiven, so a single busy day does not end a long streak.
  function gift() {
    const d = dayOf(now()), g = daily.data, ready = d > g.last, forgive = d === g.last + 2 && g.streak > 1 && d - (g.spare || 0) > 7, keep = d === g.last + 1 || forgive, streak = ready ? (keep ? g.streak + 1 : 1) : g.streak;
    return { ready, streak, forgive: ready && forgive, coins: giftFor(streak), next: giftFor(streak + 1) };
  }
  function claim() { const g = gift(); if (!g.ready) return 0; if (g.forgive) daily.data.spare = dayOf(now()); daily.data.last = dayOf(now()); daily.data.streak = g.streak; daily.save(); progress.atLeast('bestDays', g.streak); pay(g.coins, 'gift'); progress.save(); return g.coins; }

  // ---------------------------------------------------------------- the shop
  const priceOf = (type, id) => SHOP[type]?.[id]?.price ?? null, has = (type, id) => id === freeOf(type) || priceOf(type, id) === 0 || progress.owns(`${type}:${id}`);
  function buyVehicle(id) { const p = VEHICLES[id]?.price; if (!p || !progress.buy(`vehicle:${id}`, p)) return false; progress.count('bought'); return true; }
  function buyUpgrade(kind, part) { const n = upgradeLevel(progress, kind, part); if (!UPGRADES[part] || !owns(kind) || n >= UPGRADE_PRICE.length || !progress.buy(upgradeId(kind, part, n + 1), UPGRADE_PRICE[n])) return false; progress.count('upgrades'); progress.atLeast('mostUpgrades', upgradeSum(kind)); return true; }
  /** Buys it if needed, then puts it on. False when it is a prize not won yet, or too dear. */
  function wear(type, id, kind) { if (!SHOP[type]?.[id]) return false; if (!has(type, id)) { const p = priceOf(type, id); if (p === null || !progress.buy(`${type}:${id}`, p)) return false; } progress.fit(slotOf(type, kind), id); return true; }

  /** What is on now: the festival first, else the rain. Looked at again at every visit to the menu, for games left open overnight */
  let season = null; function look() { const s = festivalOn(now())?.id || (monsoonOn(now()) ? 'monsoon' : null); state.monsoon = monsoonOn(now()); if (s !== season) { season = s; bus.emit('season', { id: s }); } }
  bus.on('mode', ({ mode }) => { if (mode === 'menu') { look(); missions(); } });

  progress.atLeast('level', progress.level.level); progress.define(ACHIEVEMENTS); prizes(); missions(); look();
  const api = { owns, trial, canDrive, upgradeSum, today, get dailyDone() { return daily.data.done === dayOf(now()); }, missions, gift, claim, has, buyVehicle, buyUpgrade, wear, get ride() { return R; },
    get festival() { return festivalOn(now()); }, get monsoon() { return monsoonOn(now()); }, get season() { return season; }, get weekend() { return weekendVehicle(now()); }, now };
  return api;
}
