// The garage: the vehicle stands in the open on one side, and what can be bought or fitted is on the board beside it.
import { VEHICLES } from '../core/config.js';
import { UPGRADES, UPGRADE_PRICE, upgradeLevel, SHOP, slotOf, freeOf, tabsFor } from '../rewards/catalog.js';
import { specOf } from '../sim/specs.js';
import { stickerCanvas } from '../vehicles/style.js';
import { ICONS, GABLE } from './icons.js';
import { h } from './dom.js';

export const money = (n) => Math.floor(n).toLocaleString('en-IN');
export const coin = (n, cls = '') => h(`span.coins${cls}`, null, ICONS.coin, h('b', null, money(n)));
const TABS = { upgrade: 'Upgrades', paint: 'Paint', sticker: 'Side panel', outfit: 'Clothes', helmet: 'Helmet' };
// Four honest comparisons, from the numbers the physics uses, with what is fitted counted in. The pale end is what upgrades can still add.
const METERS = { Speed: (s) => s.vmax / 46, Pull: (s) => s.acc / 9.5, Brakes: (s) => s.brake / 12.5, Grip: (s) => s.grip / 1.42 }, FULL = { engine: 3, brakes: 3, tyres: 3, boost: 3 };
const art = new Map(), artOf = (id) => { if (!art.has(id)) art.set(id, stickerCanvas(id).toDataURL('image/webp', 0.9)); return art.get(id); };
function swatch(type, id, w) {
  if (type === 'sticker') return id === 'none' ? h('span.sw.nil') : h('img.sw', { src: artOf(id), alt: '' });
  if (!w.c) return h('span.sw.nil'); const c = [w.c].flat(); if (type === 'paint') return h('span.sw', { style: `background:linear-gradient(${c[1]} 0 42%, ${c[2]} 42% 50%, ${c[0]} 50%)` });
  if (type === 'helmet') return h('span.sw', { style: `background:linear-gradient(90deg, ${c[0]} 0 42%, ${c[1]} 42% 58%, ${c[0]} 58%)` }); const [a, d] = [c[0], w.d];
  return h('span.sw', { style: `background:${{ stripes: `repeating-linear-gradient(90deg, ${a} 0 12px, ${d} 12px 24px)`, checks: `repeating-linear-gradient(90deg, transparent 0 11px, ${d} 11px 14px), repeating-linear-gradient(${a} 0 11px, ${d} 11px 14px)`, bands: `linear-gradient(${a} 0 34%, ${d} 34% 46%, ${a} 46% 60%, ${d} 60% 72%, ${a} 72%)`, hem: `linear-gradient(${a} 0 76%, ${d} 76%)` }[w.pattern] || a}` });
}

export function createGarage({ bus, state, progress, rewards }, close) {
  const click = () => bus.emit('ui:click'), ids = Object.keys(VEHICLES); let tab = 'upgrade';
  const purse = h('span.purse'), name = h('b'), list = h('div.wares'), tabs = h('div.seg.tabs', { role: 'tablist' }), meters = Object.entries(METERS).map(([k, of]) => { const i = h('i'); return { of, i, el: h('span.meter', null, h('b', null, k), i) }; }), say = h('p.note', { role: 'status' }), buy = h('button.btn.go', { type: 'button', onclick: () => { click(); if (rewards.owns(state.vehicle)) return close(); if (!rewards.buyVehicle(state.vehicle)) say.textContent = `${money(VEHICLES[state.vehicle].price - progress.coins)} more coins to go`; sync(); } });
  const turn = (d) => () => { bus.emit('ui:move'); bus.emit('cmd:vehicle', ids[(ids.indexOf(state.vehicle) + d + ids.length) % ids.length]); say.textContent = ''; sync(); };
  const el = h('section.board.garage', { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'garage-title', tabindex: '-1' }, GABLE,
    h('header', null, h('h2', { id: 'garage-title' }, 'Garage'), purse), h('i.kasavu'),
    h('div.body', null, h('div.which', null, h('button.btn.round', { type: 'button', 'aria-label': 'Previous vehicle', onclick: turn(-1) }, ICONS.back), name, h('button.btn.round.next-v', { type: 'button', 'aria-label': 'Next vehicle', onclick: turn(1) }, ICONS.back)), h('div.meters', { 'aria-hidden': 'true' }, meters.map((m) => m.el)), tabs, list),
    h('footer', null, say, buy));

  const short = (p) => `${money(p - progress.coins)} more coins to go`;
  function upgrades(kind) {
    return Object.entries(UPGRADES).map(([part, u]) => {
      const n = upgradeLevel(progress, kind, part), p = UPGRADE_PRICE[n], own = rewards.owns(kind);
      return h('div.part', null, h('span', null, h('b', null, u.name), h('small', null, u.line)), h('span.pips', { role: 'img', 'aria-label': `Level ${n} of 3` }, [1, 2, 3].map((i) => h(i <= n ? 'i.on' : 'i'))),
        p ? h('button.btn.small', { type: 'button', disabled: !own, 'aria-label': `${u.name} level ${n + 1}, ${p} coins`, class: `btn small${progress.coins < p ? ' dear' : ''}`, onclick: () => { click(); say.textContent = rewards.buyUpgrade(kind, part) ? `${u.name} fitted` : short(p); sync(); } }, coin(p)) : h('span.full', null, 'Full'));
    });
  }
  function wares(type, kind) {
    const on = progress.fitted(slotOf(type, kind), freeOf(type));
    return Object.entries(SHOP[type]).map(([id, w]) => {
      const has = rewards.has(type, id), worn = on === id, won = !has && w.prize;
      return h('button.ware', { type: 'button', 'aria-pressed': String(worn), class: `ware${has ? ' has' : ''}${won ? ' prize' : ''}`, onclick: () => { click(); say.textContent = won ? w.prize : rewards.wear(type, id, kind) ? '' : short(w.price); sync(); } },
        swatch(type, id, w), h('b', null, w.name), worn ? h('small', null, 'On') : has ? h('small', null, 'Yours') : won ? h('small', null, 'Prize') : coin(w.price));
    });
  }
  function sync() {
    const kind = state.vehicle, can = tabsFor(kind), at = list.scrollTop, focus = document.activeElement, inside = focus && list.contains(focus) ? [...list.querySelectorAll('button')].indexOf(focus) : -1; if (!can.includes(tab)) tab = can[0];
    purse.replaceChildren(coin(progress.coins)); name.textContent = VEHICLES[kind].label; tabs.style.setProperty('--n', can.length);
    tabs.replaceChildren(...can.map((t) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(t === tab), onclick: () => { click(); tab = t; say.textContent = ''; list.scrollTop = 0; sync(); tabs.querySelector('[aria-selected=true]')?.focus({ preventScroll: true }); } }, TABS[t])));
    list.className = tab === 'upgrade' ? 'wares parts' : 'wares'; list.replaceChildren(...(tab === 'upgrade' ? upgrades(kind) : wares(tab, kind))); list.scrollTop = at; if (inside >= 0) list.querySelectorAll('button')[inside]?.focus({ preventScroll: true });
    const spec = specOf(kind, state.upgrades(kind)), best = specOf(kind, FULL); for (const m of meters) { m.i.style.setProperty('--v', Math.min(1, m.of(spec)).toFixed(3)); m.i.style.setProperty('--max', Math.min(1, m.of(best)).toFixed(3)); }
    const own = rewards.owns(kind); buy.replaceChildren(...(own ? ['Done'] : ['Buy for ', coin(VEHICLES[kind].price)])); buy.classList.toggle('dear', !own && progress.coins < VEHICLES[kind].price); if (!own && !say.textContent) say.textContent = tab === 'upgrade' ? 'Buy the vehicle to upgrade it' : '';
  }
  return { el, sync, fill() { say.textContent = ''; sync(); } };
}
