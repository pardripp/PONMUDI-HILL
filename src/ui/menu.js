// Opening page: the name over the moving hills, and the four vehicles laid out on a kasavu cloth.
import { VEHICLES } from '../core/config.js';
import { ICONS } from './icons.js';
import { h, clock } from './dom.js';
const money = (n) => Math.floor(n).toLocaleString('en-IN');

// Three honest comparisons, all worked out from the same numbers the physics uses.
const STATS = {
  Speed: (v) => v.vmax / 44,
  Pull: (v) => v.acc / 8.6,
  Agility: (v) => Math.sqrt(1.24 / v.wheelbase) * v.grip / 1.05,
};
const bestOf = (id) => { try { return +localStorage.getItem(`ponmudi_v2_best_${id}`) || 0; } catch { return 0; } };
export const pic = (id) => new URL(`../../assets/ui/pics/${id}.webp`, import.meta.url).href;

export function createMenu({ bus, state, progress, rewards, explore, modes }, open, phone, modeBtn) {
  const click = () => bus.emit('ui:click');
  const ids = Object.keys(VEHICLES), cards = {};
  const choose = (id, focus) => { if (state.vehicle !== id) { bus.emit('cmd:vehicle', id); bus.emit('ui:move'); } sync(); if (focus) cards[id].focus(); };
  const step = (d) => choose(ids[(ids.indexOf(state.vehicle) + d + ids.length) % ids.length], row.contains(document.activeElement));

  for (const id of ids) {
    const v = VEHICLES[id], best = h('span.best');
    cards[id] = h('button.card', { type: 'button', role: 'radio', 'data-id': id, 'aria-label': `${v.label}. ${v.tag}`, onclick: () => choose(id) },
      h('span.shot', null, h('img', { src: pic(id), alt: '', decoding: 'async', draggable: 'false' })), h('span.name', null, v.label), h('span.trait', null, v.tag), best);
    cards[id].best = best;
  }
  const row = h('div.cards', { role: 'radiogroup', 'aria-label': 'Choose a vehicle', onkeydown: (e) => {
    const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); step(d); }
  } }, ids.map((id) => cards[id]));

  // Eleven vehicles do not fit: arrows at the sides, a fade where the row goes on, and a count
  const side = (d, label) => h(`button.btn.round.side.${d < 0 ? 'prev' : 'next-v'}`, { type: 'button', 'aria-label': label, tabindex: -1, onclick: () => step(d) }, ICONS.back), nth = h('p.nth', { 'aria-hidden': 'true' });
  const lane = h('div.lane', null, row, side(-1, 'Previous vehicle'), side(1, 'Next vehicle'), nth);
  const edges = () => { const end = row.scrollWidth - row.clientWidth; lane.classList.toggle('before', row.scrollLeft > 8); lane.classList.toggle('after', row.scrollLeft < end - 8); };
  row.addEventListener('scroll', edges, { passive: true }); bus.on('resize', () => requestAnimationFrame(edges));

  const bars = Object.keys(STATS).map((k) => { const i = h('i'); return { k, i, el: h('span.stat', null, h('b', null, k), i) }; });
  const start = h('button.btn.go', { type: 'button', onclick: () => { click(); const id = state.vehicle; if (modes?.lends || rewards.canDrive(id)) return bus.emit('cmd:start'); if (rewards.buyVehicle(id)) { bus.emit('ui:move'); return sync(); } open('goals'); } });
  const demo = h('button.btn.line', { type: 'button', onclick: () => { click(); bus.emit('cmd:demo'); } }, 'Watch demo');
  const seen = h('span.tally'), purse = h('span.tally'), rank = h('span.tally');
  // Phones can keep the game like an app. Android asks by itself; iPhones need the share menu, so say how
  const installBtn = h('button.btn.small.install', { type: 'button', hidden: true, onclick: async () => { click(); if (!(await phone.install())) { tip.hidden = !tip.hidden; } } }, ICONS.get, 'Install'), tip = h('p.installtip', { hidden: true }, 'Tap the Share button, then "Add to Home Screen". The game then opens full screen.');
  const offer = () => { installBtn.hidden = !phone?.canInstall?.(); }; bus.on('installable', offer); offer();

  const el = h('section.menu', { 'aria-label': 'Main menu' },
    h('header.title', null, h('p.ml', { lang: 'ml' }, 'പൊന്മുടി'), h('h1', null, 'Ponmudi'), h('i.kasavu'), h('p.sub', null, '22 hairpins, from the palm groves to the clouds')),
    h('nav.corner', { 'aria-label': 'Options' },
      h('button.btn.small', { type: 'button', onclick: () => open('garage') }, ICONS.garage, 'Garage', purse),
      h('button.btn.small', { type: 'button', onclick: () => open('goals') }, ICONS.cup, 'Goals', rank),
      h('button.btn.small', { type: 'button', onclick: () => open('wild') }, ICONS.paw, 'Album', seen),
      h('button.btn.small', { type: 'button', onclick: () => open('help') }, ICONS.help, 'How to drive'),
      h('button.btn.small', { type: 'button', onclick: () => open('settings') }, ICONS.settings, 'Settings'),
      phone?.canInstall && installBtn,
      window.desktop && h('button.btn.small', { type: 'button', onclick: () => { click(); window.desktop.quit(); } }, ICONS.power, 'Quit')),
    h('div.cloth', null, h('i.kasavu'), lane,
      h('div.actions', null, h('span.stats', { 'aria-hidden': 'true' }, bars.map((b) => b.el)), modeBtn, start, demo),
      tip, h('p.turnphone', null, ICONS.rotate, 'Turn your phone sideways for a wider road')));

  let shown = null;
  function sync() {
    for (const id of ids) {
      const on = id === state.vehicle, c = cards[id], b = bestOf(id);
      c.setAttribute('aria-checked', on); c.tabIndex = on ? 0 : -1;
      const n = progress.stat(`stars:${id}`), lent = rewards.trial(id) && !rewards.owns(id), shut = !rewards.canDrive(id);
      c.classList.toggle('shut', shut); c.best.replaceChildren(...(shut ? [h('span.coins', null, ICONS.lock, money(VEHICLES[id].price))] : [lent ? 'Free today' : b ? `Best ${clock(b)}${n ? ` ${'★'.repeat(n)}` : ''}` : '']));
      if (on && shown !== id) { shown = id; row.scrollLeft = c.offsetLeft - (row.clientWidth - c.offsetWidth) / 2; }
    }
    for (const b of bars) b.i.style.setProperty('--v', Math.min(1, STATS[b.k](VEHICLES[state.vehicle])).toFixed(3));
    const V = VEHICLES[state.vehicle], need = (V.price || 0) - progress.coins; start.replaceChildren(...(modes?.lends || rewards.canDrive(state.vehicle) ? ['Start ride'] : need <= 0 ? ['Buy for ', h('span.coins', null, ICONS.coin, money(V.price))] : [h('span.coins', null, ICONS.lock, `${money(need)} to go`)]));
    const gift = rewards.gift().ready; purse.replaceChildren(h('span.coins', null, ICONS.coin, money(progress.coins))); rank.textContent = gift ? 'Gift' : `Level ${progress.level.level}`; rank.classList.toggle('waiting', gift);
    nth.textContent = `${ids.indexOf(state.vehicle) + 1} of ${ids.length}`; requestAnimationFrame(edges);
    seen.textContent = explore.tally?.().join('/') || '';
  }
  bus.on('vehicle', sync); bus.on('mode:select', sync); bus.on('progress', () => { if (state.mode === 'menu') sync(); });
  return { el, sync, step, start };
}
