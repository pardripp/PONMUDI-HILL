// Goals: the daily gift and challenge, the week's missions, what is on now, and the achievements. Also the notes that
// pop up while driving when one of them is reached.
import { VEHICLES } from '../core/config.js';
import { msToMidnight, msToMonday, GIFTS, WEEK_BONUS } from '../rewards/calendar.js';
import { SEASONS, LEVEL_PRIZES, TOKENS_A_RIDE, wareOf } from '../rewards/catalog.js';
import { ICONS, GABLE } from './icons.js';
import { pic } from './menu.js';
import { coin, money } from './garage.js';
import { seenKinds } from './wildlog.js';
import { h } from './dom.js';

const left = (ms) => { const m = Math.max(1, Math.round(ms / 6e4)), d = Math.floor(m / 1440), hr = Math.floor(m / 60) % 24; return d ? `${d} ${d === 1 ? 'day' : 'days'} left` : hr ? `${hr} h ${m % 60} min left` : `${m} min left`; };
const KIND = { paint: 'paint', sticker: 'side panel', outfit: 'clothes', helmet: 'helmet' }, prizeName = (id) => `${wareOf(id).name} (${KIND[id.split(':')[0]]})`, and = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);
const bar = (now, goal) => h('i.bar', { style: `--v:${Math.min(1, now / goal).toFixed(3)}` });

export function createGoals(ctx, close) {
  const { bus, state, progress, rewards } = ctx, click = () => bus.emit('ui:click'); let tab = 'today';
  // Players from before this version keep what their older records can prove
  try { let n = 0; for (const k in VEHICLES) if (+localStorage.getItem(`ponmudi_v2_best_${k}`)) { n++; progress.atLeast(`rides:${k}`, 1); progress.atLeast(`stars:${k}`, 1); } progress.atLeast('finishes', n); progress.atLeast('starsTotal', Object.keys(VEHICLES).reduce((t, k) => t + progress.stat(`stars:${k}`), 0)); progress.atLeast('vehiclesFinished', n); progress.atLeast('wildKinds', seenKinds()); } catch { /* storage blocked */ }

  const purse = h('span.purse'), rank = h('div.rank'), tabs = h('div.seg.tabs', { role: 'tablist', style: '--n:3' }), list = h('div.goals-list');
  const el = h('section.board.goals', { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'goals-title', tabindex: '-1' }, GABLE, h('header', null, h('h2', { id: 'goals-title' }, 'Goals'), purse), h('i.kasavu'), h('div.body', null, rank, tabs, list), h('footer', null, h('button.btn.go', { type: 'button', onclick: close }, 'Done')));
  const ride = (kind, mode = 'climb', option) => () => { click(); ctx.modes?.select?.(mode, option || undefined); bus.emit('cmd:vehicle', kind); bus.emit('cmd:start'); }, menu = () => state.mode === 'menu';
  const row = (icon, title, line, end, cls = '') => h(`div.goal${cls}`, null, icon, h('div', null, h('b', null, title), line), end);

  function today() {
    const g = rewards.gift(), c = rewards.today(), done = rewards.dailyDone, w = rewards.weekend, f = rewards.festival, shown = Math.min(7, g.streak <= 7 ? g.streak : 3 + ((g.streak - 8) % 5));
    return [
      row(h('span.ic', null, ICONS.gift), g.forgive ? `Today's gift. Yesterday is forgiven` : g.ready ? `Today's gift` : 'Come back tomorrow', h('span.week', { role: 'img', 'aria-label': `Day ${shown} of 7` }, GIFTS.map((n, i) => h(`i${i + 1 < shown || (i + 1 === shown && !g.ready) ? '.got' : i + 1 === shown ? '.now' : ''}`, null, money(n)))), g.ready ? h('button.btn.small.take', { type: 'button', onclick: () => { click(); rewards.claim(); sync(); el.focus({ preventScroll: true }); } }, 'Collect ', coin(g.coins)) : h('small', null, `${g.streak} ${g.streak === 1 ? 'day' : 'days'} running`), g.ready ? '.hot' : ''),
      row(h('img', { src: pic(c.vehicle), alt: '' }), `Daily challenge: ${c.name}`, h('small', null, `${c.line}${c.mode === 'bus' ? '' : `, with the ${VEHICLES[c.vehicle].label}`}. ${left(msToMidnight(rewards.now()))}`), done ? h('span.tick2', null, ICONS.tick, 'Done') : h('span.end', null, coin(c.coins), menu() && h('button.btn.small', { type: 'button', onclick: ride(c.vehicle, c.mode, c.option) }, 'Ride it')), done ? '.done' : ''),
      row(w.open ? h('img', { src: pic(w.vehicle), alt: '' }) : h('img.shade', { src: pic(w.vehicle), alt: '' }), w.open ? `This weekend: ${VEHICLES[w.vehicle].label}` : 'Weekend mystery vehicle', h('small', null, w.open ? 'Free to drive until Sunday night, and the top pays double' : `Free for everyone on Saturday and Sunday. ${w.daysToGo === 1 ? 'Opens tomorrow' : `Opens in ${w.daysToGo} days`}`), w.open && menu() ? h('button.btn.small', { type: 'button', onclick: ride(w.vehicle) }, 'Ride it') : null),
      f && row(h('span.ic', null, ICONS.star2), f.name, h('small', null, `${f.line}. ${f.daysLeft < 1 ? 'Last day' : f.daysLeft === 1 ? '1 day left' : `${f.daysLeft} days left`}`), h('span.ml', { lang: 'ml' }, f.mal), '.fest'),
      rewards.monsoon && row(h('span.ic', null, ICONS.rain), 'Monsoon season', h('small', null, 'Rain on the whole hill until September, and a bonus on every finish'), null, '.fest'),
      hunt(),
    ].filter(Boolean);
  }
  /** What floats over the road in this season, and the next prize for collecting it */
  function hunt() {
    const id = rewards.season, S = SEASONS[id]; if (!S) return null; const n = progress.stat(`tok:${id}`), next = S.tokens.find(([k]) => n < k), title = `Collect the ${S.many}`;
    return row(h('span.ic', null, ICONS.gift), title, [h('small', null, next ? `${TOKENS_A_RIDE} on every ride. ${next[0]} win the ${prizeName(next[1])}` : `${TOKENS_A_RIDE} on every ride, 10 coins each. Both prizes are yours`), next && bar(n, next[0]), next && h('small', null, `${money(n)} of ${money(next[0])}`)], null, '.fest');
  }
  function week() { return [h('p.lead', null, `Three missions until Sunday night, and ${WEEK_BONUS} more for all three. ${left(msToMonday(rewards.now()))}`), ...rewards.missions().map((m) => row(h('span.ic', null, ICONS.road), m.name, [bar(m.now, m.goal), h('small', null, `${money(m.now)} of ${money(m.goal)}`)], m.done ? h('span.tick2', null, ICONS.tick, 'Done') : coin(m.coins), m.done ? '.done' : ''))]; }
  function wall() { const all = progress.achievements; all.sort((a, b) => a.done - b.done || b.now / b.goal - a.now / a.goal); return [h('p.lead', null, `${all.filter((a) => a.done).length} of ${all.length} reached`), ...all.map((a) => row(h('span.ic', null, ICONS.cup), a.name, [h('small', null, a.line), !a.done && a.goal > 1 && [bar(a.now, a.goal), h('small', null, `${money(a.now)} of ${money(a.goal)}`)]], a.done ? h('span.tick2', null, ICONS.tick) : coin(a.coins), a.done ? '.done' : ''))]; }
  const ahead = (now) => { const n = Object.keys(LEVEL_PRIZES).map(Number).find((k) => k > now); return n ? `. Level ${n} wins ${and(LEVEL_PRIZES[n].map(prizeName))}` : ''; };
  const VIEW = { today: ['Today', today], week: ['This week', week], wall: ['Achievements', wall] };
  function sync() {
    const L = progress.level; purse.replaceChildren(coin(progress.coins)); rank.replaceChildren(h('span.lv', null, L.level), h('div', null, h('b', null, L.name, ' ', h('span.ml', { lang: 'ml' }, L.mal)), bar(L.part, 1), h('small', null, L.to === null ? 'The top of the hill' : `${money(L.to - progress.xp)} points to level ${L.level + 1}${ahead(L.level)}`)));
    const ms = rewards.missions(), at = progress.achievements, mark = { today: rewards.gift().ready ? '1' : '', week: `${ms.filter((m) => m.done).length}/${ms.length}`, wall: `${at.filter((a) => a.done).length}/${at.length}` };
    tabs.replaceChildren(...Object.entries(VIEW).map(([k, [t]]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(k === tab), onclick: () => { click(); tab = k; sync(); list.scrollTop = list.parentNode.scrollTop = 0; tabs.querySelector('[aria-selected=true]')?.focus({ preventScroll: true }); } }, t, mark[k] ? h('span.pip', null, mark[k]) : null))); list.replaceChildren(...VIEW[tab][1]());
  }
  return { el, sync };
}

/** Notes over the road, one at a time: an achievement, a new level, a mission or the daily challenge */
export function createNotes({ bus, state, progress }) {
  const got = h('b'), toNext = h('small'), chip = h('div.found', { role: 'status' }, h('span.ic', null, ICONS.gift), h('div', null, got, toNext)); let chipT = 0;
  bus.on('token', (e) => { const n = progress.stat(`tok:${e.season}`), next = SEASONS[e.season].tokens.find(([k]) => n <= k), won = next && next[0] === n; got.textContent = e.n === 1 ? `1 ${e.one}, +10` : `${e.n} ${e.many}, +10`; toNext.textContent = won ? `You won the ${prizeName(next[1])}` : next ? `${next[0] - n} more for a prize` : ''; chip.classList.add('on'); chipT = won ? 5 : 2.6; });
  const icon = h('span.ic'), what = h('small'), name = h('b'), pays = h('span'), el = h('div.toast', { role: 'status' }, icon, h('div', null, what, name), pays), queue = []; let t = 0;
  const push = (ic, kind, title, coins) => { queue.push([ic, kind, title, coins]); if (queue.length > 4) queue.splice(0, queue.length - 4); };
  bus.on('achievement', (a) => push('cup', 'Achievement', a.name, a.coins)); bus.on('levelup', (L) => push('star2', `Level ${L.level}`, L.name, 100 * L.level)); bus.on('mission', (m) => push('road', 'Weekly mission', m.name, m.coins)); bus.on('daily', (c) => push('gift', 'Daily challenge done', c.name, c.coins));
  return { el: h('div', null, el, chip), update(dt) {
    if (chipT > 0 && ((chipT -= dt) <= 0 || state.mode !== 'ride')) { chipT = 0; chip.classList.remove('on'); }
    if (state.mode !== 'ride' && state.mode !== 'paused') { queue.length = t = 0; el.classList.remove('on'); return; } if (t > 0) { t -= dt; if (t <= 0.25) el.classList.remove('on'); return; } const q = queue.shift(); if (!q) return;
    icon.replaceChildren(h('i', null, ICONS[q[0]])); what.textContent = q[1]; name.textContent = q[2]; pays.replaceChildren(coin(q[3], '.plus')); el.classList.add('on'); t = 3;
  } };
}
