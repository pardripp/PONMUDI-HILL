// Exploring and sharing: photo mode, the album, things hidden along the road, and replays.
import { createViewer } from './viewer.js';
import { createPhoto } from './photo.js';
import { createFinds } from './finds.js';
import { createAlbum, nameOf, tally } from './album.js';
import { createReplay } from './replay.js';
import { RARE } from './rare.js';
import { TASKS, finished } from './tasks.js';
import { BOWLS, VIEWPOINTS } from './places.js';

export async function create(ctx) {
  const { bus, state: st, progress } = ctx, root = document.getElementById('ui'), box = progress.box('explore', { rare: {}, viewpoints: {}, found: {} });
  const viewer = createViewer(ctx, nameOf), photo = createPhoto(ctx, viewer), finds = createFinds(ctx, box), replay = createReplay(ctx, viewer);
  bus.on('wild', (e) => { if (!e.rare || st.mode !== 'ride') return; const first = !box.data.rare[e.rare]; box.data.rare[e.rare] = (box.data.rare[e.rare] || 0) + 1; box.save(); if (first) bus.emit('rare', { kind: e.kind, id: e.rare, name: e.name, first }); });
  bus.on('cmd:start', () => finds.again());
  const pay = (coins, why) => progress.earn({ coins, xp: coins, why }); bus.on('golden', (e) => { progress.count('goldenBowls'); pay(e.coins, 'golden'); });
  /** Which photo tasks does this picture finish? Pays for them, once each */
  function tasks(shot) { const done = box.data.tasks ||= {}, won = finished(shot, done); for (const t of won) { done[t.id] = Date.now(); progress.count('photoTasks'); pay(t.coins, 'phototask'); } if (won.length) box.save(); return won; }
  progress.define([
    { id: 'photo1', name: 'Say chaya!', line: 'Take your first photo', stat: 'photos', goal: 1, coins: 50 },
    { id: 'photo25', name: 'Studio Ponmudi', line: 'Take 25 photos', stat: 'photos', goal: 25, coins: 200 },
    { id: 'views', name: 'Sightseer', line: `Stop at all ${VIEWPOINTS.length} viewpoints`, stat: 'viewpoints', goal: VIEWPOINTS.length, coins: 400 },
    { id: 'bowl5', name: 'Lucky seeds', line: 'Find 5 manjadi bowls', stat: 'collectibles', goal: 5, coins: 100 },
    { id: 'bowls', name: 'The uruli is full', line: `Find all ${BOWLS.length} manjadi bowls`, stat: 'collectibles', goal: BOWLS.length, coins: 1000 },
    { id: 'gold7', name: 'Early bird', line: 'Find 7 golden bowls, one a day', stat: 'goldenBowls', goal: 7, coins: 500 },
    { id: 'tasks', name: 'Front page', line: 'Finish every photo task', stat: 'photoTasks', goal: TASKS.length, coins: 1000 },
    { id: 'rare1', name: 'Nobody will believe you', line: 'See a rare animal', stat: 'rareSightings', goal: 1, coins: 150 },
    { id: 'rares', name: 'Forest guard', line: 'See every rare animal', stat: 'rareSightings', goal: Object.keys(RARE).length, coins: 1500 },
  ]);
  // The viewer can be open over the album too; there it must hear the keys before the menus do
  addEventListener('keydown', (e) => { if (!photo.on && !replay.on && viewer.open && viewer.key(e)) e.stopImmediatePropagation(); }, true);
  return {
    box, viewer, photo, finds, replay, tasks, album: (close) => createAlbum(ctx, close), tally: () => tally(box),
    /** The menus have made their elements: put these on top */
    mount() { root.append(photo.el, replay.el, viewer.el); },
    setQuality() {}, update(dt) { finds.update(st.mode === 'paused' || st.photo ? 0 : dt); photo.update(dt); replay.update(dt); },
    /** Called right after every picture */ drawn() { replay.drawn(); },
  };
}
