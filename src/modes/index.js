// Ways to play. Chooses the ride, runs its rules, keeps its bests, records every run and shows the ghost.
//   ctx.modes.select('bus')            choose a mode (delivery and story also take an option)
//   ctx.modes.plan()                   main.js calls this at the start of a ride; returns where and how to start
//   ctx.modes.recorder.last            the last finished run, until the next one starts (ghost and replays)
// state.rideMode names the mode of this ride, state.rules holds its rules (null for the plain climb).
import { MODES, rideFor } from './list.js';
import { createRules, trafficFor } from './rules.js';
import { createRecorder, packTrack, unpackTrack } from './recorder.js';
import { createDouble } from './double.js';
import { rivalTrack } from './rival.js';
import { CHAPTERS, chapter, chapterRide } from './story.js';
import { createScenery } from './scenery.js';
import { VEHICLES } from '../core/config.js';
import { clamp } from '../core/noise.js';

const GHOST = 'ponmudi_v2_ghost_'; // its own key: about 110 KB, too big for the shared progress that gets synced
const TIP = 10, COINS = { bus: 80, delivery: 80, downhill: 75, night: 100, endless: 30, story: 30 };
export const ACHIEVEMENTS = [
  { id: 'busRound', name: 'Ticket, ticket!', line: 'Carry 100 bus passengers', stat: 'busPassengers', goal: 100, coins: 200 },
  { id: 'eggsSafe', name: 'Not one broken', line: 'Deliver a full load without damage', stat: 'perfectLoads', goal: 1, coins: 200 },
  { id: 'coolBrakes', name: 'Cool feet', line: 'Ride all the way down with cool brakes', stat: 'coolDescents', goal: 1, coins: 150 },
  { id: 'endless5', name: 'The road never ends', line: 'Cover 10 km in Endless traffic', stat: 'longestEndless', goal: 10000, coins: 250 },
  { id: 'nightOwl', name: 'Night owl', line: 'Reach the summit 3 times at night', stat: 'nightRides', goal: 3, coins: 200 },
  { id: 'lampLighter', name: 'Lamp lighter', line: 'Light 21 lamps on the night road', stat: 'lampsLit', goal: 21, coins: 150 },
  { id: 'goodTips', name: 'Everybody\'s favourite', line: 'Earn 15 tips from bus passengers', stat: 'busTips', goal: 15, coins: 150 },
  { id: 'ghostBeaten', name: 'Faster than yourself', line: 'Beat your own ghost 5 times', stat: 'ghostsBeaten', goal: 5, coins: 150 },
  { id: 'storyTold', name: 'Friend of the hill', line: 'Finish all the hill stories', stat: 'storiesDone', goal: CHAPTERS.length, coins: 500 },
];

export async function create(ctx) {
  const { bus, state: st, progress, sim } = ctx, core = sim.core, road = core?.road, recorder = createRecorder();
  const box = progress.box('modes', { id: 'climb', option: {}, best: {}, ghost: true }), saga = progress.box('story', { done: {} }); progress.define(ACHIEVEMENTS);
  let sel = MODES[box.data.id] ? box.data.id : 'climb', own = null, rules = null, cfg = rideFor('climb'), track = null, double = null, rival = false, guide = false, lead = null; // guide: a steady rider to chase until there is a run of your own
  const scenery = createScenery(ctx), pose = {};
  const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); return true; } catch { return false; } } };

  /** The animals of a story walk out near `near`, where no wall stops them */
  function herd(kind, near) {
    const W = core.wild, { route } = road; for (let d = 0; d < 90; d++) for (const s of [near + d, near - d]) { const L = W.open[0][s], R = W.open[1][s]; if ((!L && !R) || Math.abs(route.curvatureAt(s)) > 0.02) continue; const from = R ? 1 : -1; W.leave(); return W.start(kind, s, from, L && R ? -from : from); }
  }
  const nextStory = () => CHAPTERS.find((c) => !saga.data.done[c.id]) || CHAPTERS[0];
  const open = (id) => { const i = CHAPTERS.findIndex((c) => c.id === id); return i === 0 || !!saga.data.done[id] || !!saga.data.done[CHAPTERS[i - 1]?.id]; };
  const optionOf = (id) => id === 'story' ? (chapter(box.data.option.story) && open(box.data.option.story) ? box.data.option.story : nextStory().id) : MODES[id].options ? box.data.option[id] || MODES[id].options[0][0] : null;
  const configOf = (id, option) => id === 'story' ? chapterRide(chapter(option)) : rideFor(id, option);
  const night = (on) => { on = !!on; if (!!st.env.night === on) return; st.env.night = on; bus.emit('night', { on }); };

  // ---------------------------------------------------------------- choosing
  function select(id, option) {
    if (!MODES[id] || (id === 'story' && option && !open(option))) return false; sel = id; box.data.id = id; if (option) box.data.option[id] = option; box.save();
    if (st.mode === 'menu') night(configOf(id, optionOf(id)).night); bus.emit('mode:select', { id, option: optionOf(id) }); return true;
  }
  /** Some rides come with their own vehicle; the player's choice comes back afterwards */
  function borrow(kind) { if (kind) { own ??= st.vehicle; st.vehicle = kind; } else if (own) { st.vehicle = own; own = null; } }

  function clear() { rules?.dispose(); rules = st.rules = null; double?.dispose(); double = track = null; rival = guide = false; lead = null; scenery.clear(); core?.traffic.tune(); }
  function plan() {
    const option = optionOf(sel); cfg = configOf(sel, option); if (sel === 'story') box.data.option.story = option; clear(); borrow(cfg.vehicle || MODES[sel].vehicle); st.rideMode = sel; night(cfg.night);
    if (sel !== 'climb') {
      rules = st.rules = createRules(cfg, { road, state: st, bus, kind: st.vehicle, herd, carryOn: (s, tune) => { core.traffic.tune(tune); core.carryOn(s); } });
      if (cfg.slack) rules.limit = Math.round(rules.par * cfg.slack); if (cfg.endless) core.traffic.tune(trafficFor(0)); else if (cfg.crowd) core.traffic.tune(cfg.crowd);
      scenery.set(cfg, rules);
    }
    // no ghost in a live race: friends are on the road then
    if (cfg.rival) { cfg.rivalTime = Math.round(rules.par); track = rivalTrack(road, { start: cfg.start, goal: cfg.goal, vehicle: 'splendor', time: cfg.rivalTime }); rival = true; } else if (sel === 'climb' && box.data.ghost && !ctx.online?.race?.driving) { const text = store.get(GHOST + st.vehicle); track = text ? unpackTrack(text) : null; if (!track) { track = rivalTrack(road, { start: cfg.start, goal: cfg.goal, vehicle: st.vehicle, time: VEHICLES[st.vehicle].par * 1.1 }); guide = true; } }
    if (track) { double = createDouble(ctx, track.vehicle, { ghost: true }); double.pose(track.at(0, pose), 0); double.fade(0); }
    recorder.start({ vehicle: st.vehicle, mode: sel, dir: cfg.dir || 1, option });
    return { s: cfg.start, dir: cfg.dir || 1, finish: cfg.goal, vehicle: st.vehicle };
  }
  /** The menu film and the demo are always the plain road, by day unless the night drive is chosen */
  function rest() { clear(); borrow(null); st.rideMode = 'climb'; night(st.mode !== 'demo' && configOf(sel, optionOf(sel)).night); }
  bus.on('cmd:home', rest); bus.on('cmd:demo', rest);
  bus.on('cmd:vehicle', () => { own = null; });
  bus.on('finish', () => { if (st.mode === 'ride') recorder.stop(); });

  // ---------------------------------------------------------------- the end of a ride
  const keyOf = (r) => [r.mode, r.option, r.mode === 'story' ? null : r.vehicle].filter(Boolean).join(':'), better = (r, b) => (r.score !== null ? r.score > b.score || (r.score === b.score && r.time < b.time) : r.time < b.time);
  function result(base) {
    const r = { ...rules.result(base), dir: cfg.dir || 1, ghost: null }, key = (r.eased ? 'eased:' : '') + keyOf(r), was = box.data.best[key], first = r.mode === 'story' && !r.failed && !saga.data.done[r.option];
    r.best = was ? { ...was } : null; const top = (!r.failed || r.mode === 'endless') && (!was || better(r, was)); r.isBest = top && !r.eased; r.easedBest = top && !!r.eased; if (top) { box.data.best[key] = { time: r.time, score: r.score, stars: Math.max(r.stars, was?.stars || 0) }; box.save(); }
    if (r.mode === 'story' && !r.failed) { saga.data.done[r.option] = Math.max(r.stars, saga.data.done[r.option] || 0); const i = CHAPTERS.findIndex((c) => c.id === r.option); r.next = CHAPTERS[i + 1]?.id || null; saga.save(); progress.atLeast('storiesDone', Object.keys(saga.data.done).length); }
    r.coins = Math.round(r.stars * COINS[r.mode] + (r.mode === 'bus' ? r.score * 4 + r.tips * TIP : r.mode === 'endless' ? clamp(r.score / 50, 0, 500) : 0) + (first ? 200 : 0)); progress.earn({ coins: r.coins, xp: r.coins, why: r.mode });
    if (r.bus) { progress.count('busPassengers', r.bus.carried); if (r.tips) progress.count('busTips', r.tips); } if (r.lamps?.lit) progress.count('lampsLit', r.lamps.lit); if (r.mode === 'delivery' && !r.failed) { progress.count('deliveries'); if (r.cargo >= 99) progress.count('perfectLoads'); } if (r.mode === 'downhill' && r.hottest < 0.55) progress.count('coolDescents'); if (r.mode === 'endless') progress.atLeast('longestEndless', r.distance); if (r.mode === 'night') progress.count('nightRides');
    return r;
  }
  bus.on('result', (r) => { if (r.mode !== 'climb' || !r.isBest) return; if (track && !rival && !guide) progress.count('ghostsBeaten'); const run = recorder.last; if (run && run.mode === 'climb') store.set(GHOST + r.vehicle, packTrack(run)); });

  // ---------------------------------------------------------------- every frame, after the driving
  function update(dt) {
    const p = st.player; if (!p) return; if (st.mode === 'ride') recorder.add(st.rideTime, p);
    if (track && (st.mode === 'ride' || st.mode === 'countdown' || st.mode === 'paused')) {
      const t = st.mode === 'countdown' ? 0 : st.rideTime; track.at(t, pose); double.pose(pose, st.mode === 'paused' ? 0 : dt); const d = Math.hypot(pose.x - p.x, pose.y - p.y, pose.z - p.z), L = (p.len || 2) / 2;
      double.fade((t > track.duration + 1.5 ? 0 : 1) * clamp((d - 1.5 - L) / 6, 0, 1)); // never in the way: it thins out when you are close
      const at = track.timeAt(p.s); lead = t > 2 && Number.isFinite(at) ? at - t : null;
    } else if (double) double.fade(0);
    scenery.update(dt);
  }
  night(configOf(sel, optionOf(sel)).night);

  return {
    recorder, select, plan, result, update, setQuality() {}, scenery, optionOf, open,
    /** true when the chosen ride brings its own vehicle */ get lends() { const o = optionOf(sel); return !!(configOf(sel, o).vehicle || MODES[sel].vehicle); },
    get selected() { return sel; }, get cfg() { return cfg; }, get rules() { return rules; },
    /** Seconds ahead (+) or behind (-) the ghost at this point of the road, or null */
    get lead() { return lead; }, get rival() { return rival; }, get guide() { return guide; },
    get ghost() { return box.data.ghost; }, set ghost(v) { box.data.ghost = !!v; box.save(); }, hasGhost: (kind) => !!store.get(GHOST + kind),
    bestOf: (id, option = optionOf(id), kind = st.vehicle) => box.data.best[keyOf({ mode: id, option, vehicle: MODES[id].vehicle || kind })] || null,
    story: { chapters: CHAPTERS, done: () => saga.data.done, next: nextStory, chapter },
    vehicleFor: (id, option) => (id === 'story' ? chapter(option).vehicle : MODES[id].vehicle) || own || st.vehicle, label: (kind) => VEHICLES[kind]?.label || '',
  };
}
