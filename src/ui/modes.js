// Screens for the ways to play: the mode button and board, the hill stories, the task plate while driving, and the finish board.
import { MODES, CARGO } from '../modes/list.js';
import { PEOPLE_OF_THE_HILL as FOLK } from '../modes/story.js';
import { ICONS, GABLE } from './icons.js';
import { pic } from './menu.js';
import { mini, earnings } from './panels.js';
import { scene } from './scenes.js';
import { h, liveText, liveVar, liveClass, clock, kmh } from './dom.js';

const css = h('link', { rel: 'stylesheet', href: new URL('./modes.css', import.meta.url).href });
const btn = (cls, icon, label, onclick) => h(`button.btn${cls}`, { type: 'button', onclick }, icon, label);
const ahead = (sec) => `${Math.abs(sec).toFixed(1)} s ${sec >= 0 ? 'ahead' : 'behind'}`;
const WHY = { time: 'Out of time', cargo: 'The load is ruined', lives: 'Three hits', horn: 'You used the horn', brakes: 'The brakes burned out', missed: 'You missed a stop', rival: 'Arun got there first', lamp: 'One lamp stayed dark' };
const ASK = { gentle: ['മോനേ, പതുക്കെ!', 'Grandmother is standing. Gently to the next stop'], horn: ['ഹോൺ അടിക്കൂ!', 'Her brother is by the road. Sound the horn!'], time: ['വേഗം!', 'Somebody has a train to catch. Be on time'] }, WISH = { gentle: 'Drive gently to the next stop', horn: 'Sound the horn', time: 'Be on time at the next stop' };

export function createModes(ctx, open, close, hud) {
  const { bus, state, modes } = ctx, click = () => bus.emit('ui:click'), veil = h('div.mistveil', { 'aria-hidden': 'true' }); document.head.append(css);
  if (!modes?.story) return { button: null, panels: {}, veil, update() {}, finishFor: () => 'finish' }; // the modes did not load: the climb still works
  const send = (cmd) => () => { click(); bus.emit(cmd); };
  const bestText = (id, option) => { const b = modes.bestOf(id, option); if (!b) return ''; return id === 'bus' ? `Best ${b.score} passengers` : id === 'delivery' ? `Best ${b.score}%` : id === 'endless' ? `Best ${b.score.toLocaleString('en-IN')}` : `Best ${clock(b.time)}`; };

  // ---------------------------------------------------------------- the button in the menu
  const bIcon = h('span.mi'), bName = h('b'), bNote = h('small'), button = h('button.btn.line.modebtn', { type: 'button', 'aria-haspopup': 'dialog', onclick: () => open('modes') }, bIcon, h('span', null, bName, bNote), h('span.more', { 'aria-hidden': 'true' }, ICONS.back));
  function paintButton() {
    const id = modes.selected, M = MODES[id], option = modes.optionOf(id), own = id === 'story' ? modes.story.chapter(option).vehicle : M.vehicle; bIcon.innerHTML = ICONS[M.icon]; bName.textContent = M.name;
    bNote.textContent = id === 'story' ? modes.story.chapter(option).title : own ? modes.label(own) : option ? M.options.find((o) => o[0] === option)[1] : 'Change mode'; button.setAttribute('aria-label', `Mode: ${M.name}. Change mode`);
  }

  // ---------------------------------------------------------------- the board of modes
  const tiles = {}, picked = () => modes.selected; for (const id in MODES) {
    const M = MODES[id], best = h('span.mbest'); tiles[id] = h('button.mode', { type: 'button', role: 'radio', onclick: () => { modes.select(id); bus.emit('ui:move'); sync(); } }, scene(id), h('span.mname', null, h('b', null, M.name), h('span.ml', { lang: 'ml' }, M.mal)), h('span.mline', null, M.line), best, h('span.mtick', { 'aria-hidden': 'true' }, ICONS.tick)); tiles[id].best = best;
  }
  const grid = h('div.modegrid', { role: 'radiogroup', 'aria-label': 'Ways to play', onkeydown: (e) => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); const ids = Object.keys(tiles), id = ids[(ids.indexOf(picked()) + d + ids.length) % ids.length]; tiles[id].click(); tiles[id].focus(); } }, Object.values(tiles));
  const loads = MODES.delivery.options.map(([v]) => h('input', { type: 'radio', name: 'set-load', id: `load-${v}`, value: v, onchange: () => { click(); modes.select('delivery', v); sync(); } })), loadSeg = h('div.seg', { style: `--n:${loads.length}`, role: 'radiogroup', 'aria-label': 'What to carry' }, loads.map((r, i) => [r, h('label', { for: r.id }, MODES.delivery.options[i][1])]));
  const ghostBox = h('button.ghostbtn', { type: 'button', role: 'switch', onclick: () => { click(); modes.ghost = !modes.ghost; sync(); } }, h('i'), h('span')), go = btn('.go', null, 'Start ride', () => { if (modes.selected === 'story') open('story'); else { click(); bus.emit('cmd:start'); } });
  const about = h('p.mabout', { 'aria-hidden': 'true' }); // small screens: the line of the chosen mode, once
  const board = h('section.board.modes', { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'modes-title', tabindex: '-1' }, GABLE, h('header', null, h('h2', { id: 'modes-title' }, 'Ways to play')), h('i.kasavu'), h('div.body', null, grid, about), h('footer', null, h('div.extra', null, loadSeg, ghostBox), btn('.line', null, 'Back', close), go));
  function sync() {
    const id = picked(), done = Object.keys(modes.story.done()).length; for (const k in tiles) { const t = tiles[k]; t.setAttribute('aria-checked', k === id); t.tabIndex = k === id ? 0 : -1; t.best.textContent = k === 'climb' ? '' : k === 'story' ? `${done} of ${modes.story.chapters.length} told` : bestText(k); }
    about.textContent = MODES[id].line; loadSeg.hidden = id !== 'delivery'; loads.forEach((r) => { r.checked = r.value === modes.optionOf('delivery'); }); ghostBox.hidden = id !== 'climb'; ghostBox.setAttribute('aria-checked', modes.ghost); ghostBox.lastChild.textContent = modes.hasGhost(state.vehicle) ? 'Race the ghost of your best run' : 'Chase a steady rider';
    go.textContent = id === 'story' ? 'Choose a story' : 'Start ride'; paintButton();
  }

  // ---------------------------------------------------------------- hill stories
  const faces = modes.story.chapters.map((c, i) => { const mark = h('span.mark'); const b = h('button.face', { type: 'button', role: 'radio', 'aria-label': `${i + 1}. ${c.title}`, onclick: () => { modes.select('story', c.id); bus.emit('ui:move'); syncStory(); } }, h('img', { src: pic(`p-${c.who}`), alt: '', draggable: 'false' }), mark); b.mark = mark; return b; });
  const sPic = h('img', { alt: '' }), sNo = h('span.chap'), sTitle = h('h3'), sWho = h('p.who'), sSay = h('div.say'), sTask = h('p.task2'), sGo = btn('.go', null, 'Start', send('cmd:start'));
  const storyBoard = h('section.board.story', { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'story-title', tabindex: '-1' }, GABLE, h('header', null, h('h2', { id: 'story-title' }, 'Hill stories')), h('i.kasavu'), h('div.body', null, h('div.faces', { role: 'radiogroup', 'aria-label': 'Chapters' }, faces), h('div.tale', null, h('span.bust', null, sPic), h('div', null, sNo, sTitle, sWho, sSay, sTask))), h('footer', null, btn('.line', null, 'Back', close), sGo));
  const speech = (lines) => lines.map((t) => h('p', null, t));
  function syncStory() {
    const id = modes.optionOf('story'), done = modes.story.done(); modes.story.chapters.forEach((c, i) => { const b = faces[i], ok = modes.open(c.id); b.disabled = !ok; b.setAttribute('aria-checked', c.id === id); b.mark.innerHTML = done[c.id] ? ICONS.check : ok ? '' : ICONS.lock; b.classList.toggle('told', !!done[c.id]); });
    const c = modes.story.chapter(id), who = FOLK[c.who], i = modes.story.chapters.indexOf(c); sPic.src = pic(`p-${c.who}`); sNo.textContent = `Story ${i + 1} of ${modes.story.chapters.length}`; sTitle.textContent = c.title; sWho.replaceChildren(h('b', null, who.name), ` · ${who.job}`); sSay.replaceChildren(...speech(c.intro)); sTask.textContent = `${c.task} You drive the ${modes.label(c.vehicle)}.`; paintButton();
  }

  // ---------------------------------------------------------------- the plate while driving
  const tIcon = h('span.mi'), tTop = h('span.tt'), tBig = h('b.tb'), tSub = h('span.ts'), bar = h('i.tbar'), plate = h('div.taskplate', { role: 'status', 'aria-live': 'off' }, tIcon, h('div', null, tTop, tBig, tSub, bar)); hud.el.append(plate);
  const set = { top: liveText(tTop), big: liveText(tBig), sub: liveText(tSub), v: liveVar(bar, '--v'), on: liveClass(plate, 'on'), bar: liveClass(plate, 'hasbar'), bad: liveClass(plate, 'bad'), good: liveClass(plate, 'good') }; let icon = '', shown = 0; const setIcon = (k) => { if (k !== icon) { icon = k; tIcon.innerHTML = ICONS[k]; } };
  const veilOn = liveVar(veil, '--mist'), put = (k, top, big, sub = '', v = null, tone = '') => { set.on(true); setIcon(k); set.top(top); set.big(big); set.sub(sub); set.bar(v !== null); if (v !== null) set.v(v.toFixed(3)); set.bad(tone === 'bad'); set.good(tone === 'good'); };
  const left = (R) => { const t = Math.max(0, R.limit - R.t); return [`${clock(t)} left`, t < 20 ? 'bad' : '']; };
  function paint() {
    const R = state.rules, p = state.player; veilOn(R ? R.blank.toFixed(2) : '0');
    if (!R || state.mode === 'demo') { const L = modes.lead; if (state.rideMode === 'climb' && L !== null && state.mode !== 'demo') put('road', modes.guide ? 'The steady rider' : 'Your best run', ahead(L), '', null, L >= 0 ? 'good' : 'bad'); else set.on(false); return; }
    const c = R.cfg, B = R.busload, way = c.dir || 1;
    if (R.stops.length && R.stop) { const q = R.stop, gap = (q.s - p.s) * way, d = Math.max(0, gap), here = Math.abs(gap) < 7, t = q.due - R.t; if (q.state === 'boarding') put('bus', q.name, q.off > 0 ? `${q.off} getting off` : `${q.on} getting on`, `${B.aboard} on board`, null, 'good'); else put('bus', `Next stop: ${q.name}`, here ? 'Stop here' : gap < 0 ? 'Too far! Back up' : d < 1000 ? `${d < 60 ? Math.round(d) : Math.round(d / 10) * 10} m` : `${(d / 1000).toFixed(1)} km`, R.rough > 0.5 ? 'They are falling about!' : R.ask ? WISH[R.ask.kind] : `${t >= 0 ? `Due in ${clock(t)}` : `${clock(-t)} late`} · ${B.aboard} on board`, null, R.rough > 0.5 || gap < -7 || t < -5 ? 'bad' : here ? 'good' : ''); return; }
    if (c.rival) { const L = modes.lead ?? 0; put('talk', 'You and Arun', ahead(L), '', null, L >= 0 ? 'good' : 'bad'); return; }
    if (R.cargo !== undefined && c.cargo) { const K = CARGO[c.cargo], [t, tone] = R.limit ? left(R) : [`Aim for ${clock(R.par * 1.08)}`, '']; put('crate', K.name, `${Math.round(K.count * R.cargo / 100)} of ${K.count} ${K.unit}`, R.rough > 0.3 ? 'Too rough! Ease off' : c.brakes && R.heat > 0.5 ? 'Brakes are hot. Let go for a moment' : t, R.cargo / 100, R.rough > 0.3 || R.cargo < 60 || (c.brakes && R.heat > 0.7) ? 'bad' : tone); return; }
    if (c.brakes) { const k = R.heat; put(k > 0.5 ? 'flame' : 'down', 'Brakes', k > 0.8 ? 'Glowing!' : k > 0.55 ? 'Hot, biting less' : k > 0.3 ? 'Warm' : 'Cool', k > 0.55 ? 'Let go and let the air cool them' : `Aim for ${clock(R.par)}`, k, k > 0.55 ? 'bad' : ''); return; }
    if (c.endless) { put('heart', `Lives: ${R.lives}`, Math.round(R.score).toLocaleString('en-IN'), R.chain > 1 ? `Chain ×${R.chain} · Round ${R.lap + 1}` : `Round ${R.lap + 1}`, R.chain > 1 ? R.chainT / 10 : null, R.mercy > 0 ? 'bad' : R.chain > 1 ? 'good' : ''); return; }
    if (R.lamps.length) { const q = R.lamp, lit = R.lamps.filter((l) => l.lit).length, d = q ? (q.s - p.s) * way : 0; if (q) { const near = d < 70; put('flame', `Lamps lit: ${lit} of ${R.lamps.length}`, near ? 'Slow down here' : d < 1000 ? `${Math.round(d / 10) * 10} m to the next` : `${(d / 1000).toFixed(1)} km to the next`, near ? 'Under 30 km/h to light it' : `Aim for ${clock(R.par)}`, null, near ? 'good' : ''); } else put('flame', `Lamps lit: ${lit} of ${R.lamps.length}`, 'Now to the finish', `Aim for ${clock(R.par)}`); return; }
    if (R.limit) { const [t, tone] = left(R); put('talk', modes.story.chapter(c.option)?.title || '', t, c.noHorn ? 'No horn near the elephants' : '', null, tone); return; }
    if (c.noHorn) { put('talk', modes.story.chapter(c.option)?.title || '', 'No horn', 'Stop and wait for them'); return; }
    put(MODES[c.id].icon, MODES[c.id].name, `Aim for ${clock(R.par)}`, '');
  }
  const say = (ml, en, cls = 'good', t = 1.8) => hud.say(ml, en, cls, t);
  bus.on('mode:stop', (e) => say(e.late <= 5 ? 'കൃത്യസമയം!' : 'വൈകി!', e.late <= 5 ? 'On time' : `${Math.round(e.late)} seconds late`, e.late <= 5 ? 'good' : 'near')); bus.on('mode:doors', (e) => { if (!e.stop.last) say('പോകാം!', 'Right, go!'); });
  bus.on('mode:missed', (e) => say('അയ്യോ!', `${e.stop.name} was your stop`, 'near', 2.4)); bus.on('mode:left', (e) => say('നിൽക്കൂ!', `${e.n} left behind`, 'near')); bus.on('mode:life', (e) => { if (e.left) say('സൂക്ഷിച്ച്!', e.left === 1 ? 'Last life' : `${e.left} lives left`, 'near'); });
  bus.on('mode:hot', () => say('ചൂട്!', 'Your brakes are fading', 'near', 2.4)); bus.on('mode:lap', (e) => say('വീണ്ടും!', `Round ${e.lap + 1}, more traffic${e.life ? ', one life back' : ''}`, 'good', 2.6)); bus.on('mode:cargo', (e) => { const now = state.time; if (now - shown > 4) { shown = now; say('പതുക്കെ!', e.left < 40 ? 'Most of it is broken' : 'Something broke', 'near'); } });
  bus.on('mode:lamp', (e) => say(e.lit ? 'തെളിഞ്ഞു!' : 'അയ്യോ!', e.lit ? `${e.n} of ${e.of} lamps lit` : 'Too fast, that one stayed dark', e.lit ? 'good' : 'near')); bus.on('mode:ask', (e) => say(...ASK[e.kind], 'good', 3.4)); bus.on('mode:answer', (e) => say(e.ok ? 'നന്ദി!' : 'സാരമില്ല', e.ok ? 'A tip for you' : 'No tip this time', e.ok ? 'good' : 'near'));
  bus.on('mode:check', (e) => { const a = Math.round(e.ahead); say(a >= 0 ? 'കൊള്ളാം!' : 'വേഗം!', a === 0 ? 'Right on the target time' : `${Math.abs(a)} s ${a > 0 ? 'ahead of' : 'behind'} the target time`, a >= 0 ? 'good' : 'near', 2.2); });
  // what to do, said once at the start
  bus.on('mode', ({ mode, prev }) => { if (mode === 'ride' && prev === 'countdown' && state.rideMode !== 'climb') { const c = modes.cfg, text = { bus: 'Stop inside the yellow box', delivery: 'Brake early and turn gently', downhill: 'Brake in short pushes, then let go', endless: 'Three hits and it is over', night: 'Slow down beside each lamp to light it', story: modes.story.chapter(c.option)?.task }[state.rideMode]; if (text) setTimeout(() => { if (state.mode === 'ride') say('ശരി!', text, 'good', 3.6); }, 900); } });

  // ---------------------------------------------------------------- the finish board
  const eTitle = h('span'), eMal = h('span.ml', { lang: 'ml' }), eBig = h('b.big'), eFlag = h('p.flagline'), eStars = h('div.stars', { role: 'img' }, ICONS.star, ICONS.star, ICONS.star), eFacts = h('dl.facts'), ePays = h('div.pays'), eTalk = h('div.reply'), eAgain = btn('.go', ICONS.retry, 'Ride again', send('cmd:restart')), again = eAgain.lastChild, eNext = btn('.go', ICONS.play, 'Next story', () => { const id = state.result?.next; click(); if (id) { modes.select('story', id); bus.emit('cmd:home'); open('story'); } });
  const end = h('section.board.finish.modeend', { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'modeend-title', tabindex: '-1' }, GABLE, h('header', null, h('h2', { id: 'modeend-title' }, eTitle, eMal), eStars), h('i.kasavu'), h('div.body', null, eTalk, h('div.score', null, eBig, eFlag), eFacts, ePays), h('footer', null, eNext, eAgain, btn('.line', ICONS.home, 'Main menu', send('cmd:home')), mini(btn('.line', ICONS.play, 'Replay', send('cmd:replay'))), mini(btn('.line', ICONS.picture, 'Photo', send('cmd:photo')))));
  function fill() {
    const r = state.result; if (!r) return; const M = MODES[r.mode], c = r.mode === 'story' ? modes.story.chapter(r.option) : null, facts = [], F = (k, v) => facts.push(h('div', null, h('dt', null, k), h('dd', null, String(v)))), K = r.load && CARGO[r.load];
    eTitle.textContent = c ? c.title : M.name; eMal.textContent = c ? '' : M.mal; end.classList.toggle('failed', !!r.failed && r.mode !== 'endless'); end.classList.toggle('record', !!r.isBest);
    eTalk.replaceChildren(...(c ? [h('span.bust', null, h('img', { src: pic(`p-${c.who}`), alt: '' })), h('div', null, h('b', null, FOLK[c.who].name), h('p', null, r.failed ? c.fail[r.failed] || WHY[r.failed] : r.stars < 2 ? (r.load ? 'It will have to do. Gentler next time, all right?' : 'You made it. A little late, but you made it.') : c.done))] : []));
    eBig.textContent = r.mode === 'endless' ? r.score.toLocaleString('en-IN') : r.failed ? WHY[r.failed] : r.mode === 'bus' ? `${r.score} passengers` : K ? `${Math.round(K.count * r.cargo / 100)} of ${K.count} ${K.unit}` : clock(r.time, true); eBig.classList.toggle('words', !/^[\d:.,]+$/.test(eBig.textContent));
    eFlag.textContent = r.eased && !r.failed && !c ? (r.easedBest ? 'Best with easier settings' : 'Easier settings, so it does not count as a best') : r.isBest && !c ? (r.best ? 'A new best' : 'Your first one. Now beat it') : r.best && !r.failed && !c ? `Best so far: ${r.mode === 'endless' ? r.best.score.toLocaleString('en-IN') : r.mode === 'bus' ? r.best.score : r.mode === 'delivery' ? `${r.best.score}%` : clock(r.best.time, true)}` : '';
    if (r.mode === 'endless') { F('Distance', `${(r.distance / 1000).toFixed(1)} km`); F('Best chain', `×${r.chain}`); F('Overtakes', r.overtakes); } else if (r.bus) { F('On time', `${r.bus.onTime} of ${r.bus.stops}`); F('Comfort', `${Math.round(r.bus.comfort)}%`); if (r.mode === 'bus') F('Tips', r.tips); else F('Time', clock(r.time)); } else { F('Time', clock(r.time)); if (r.lamps) F('Lamps lit', `${r.lamps.lit} of ${r.lamps.of}`); else F('Hits', r.hits); if (modes.cfg.brakes) F('Hottest brakes', `${Math.round(r.hottest * 100)}%`); else F('Top speed', `${kmh(r.topSpeed)} km/h`); } ePays.replaceChildren(...earnings(r)); eFacts.replaceChildren(...facts);
    eStars.setAttribute('aria-label', `${r.stars} of 3 stars`); [...eStars.children].forEach((s, i) => { s.classList.toggle('won', i < r.stars); s.style.setProperty('--i', i); });
    const next = !!(c && !r.failed && r.next); eNext.hidden = !next; eAgain.classList.toggle('go', !next); eAgain.classList.toggle('line', next); again.textContent = r.failed ? 'Try again' : 'Ride again';
  }

  bus.on('mode:select', paintButton); bus.on('vehicle', paintButton); bus.on('mode', ({ mode }) => { if (mode === 'menu') paintButton(); }); paintButton();
  return { button, veil, panels: { modes: { el: board, sync }, story: { el: storyBoard, sync: syncStory }, modeend: { el: end, fill } }, update: paint, finishFor: (r) => (r && r.mode !== 'climb' ? 'modeend' : 'finish') };
}
