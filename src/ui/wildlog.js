// The wildlife log: every animal met on the road is kept in this browser and shown as a page of a field book.
import { SPECIES } from '../sim/wildlife.js';
import { h } from './dom.js';

export const WILD = SPECIES;
const KEY = 'ponmudi_v2_wild';
const WHERE = { elephant: 'Forest, tea slopes and mist', tiger: 'Forest and pines, rarely', gaur: 'Tea slopes and pines', deer: 'Forest and pines', boar: 'River and forest', peacock: 'Lowland road and river', tahr: 'High grassland', cow: 'Villages' };
const load = () => { try { const v = JSON.parse(localStorage.getItem(KEY) || '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; } };
export const seenKinds = () => { const v = load(); return Object.keys(WILD).filter((k) => v[k] > 0).length; };
/** Returns true the first time a kind is met */
export function remember(kind) { const v = load(), first = !v[kind]; v[kind] = (v[kind] || 0) + 1; try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* storage blocked */ } return first; }

export function wildGrid(pic) {
  const cells = {}, el = h('div.wildgrid', null, Object.keys(WILD).map((k) => {
    const count = h('span.count2'), name = h('b'), mal = h('span.ml', { lang: 'ml' }), where = h('span.where', null, WHERE[k]);
    cells[k] = { count, name, mal, el: h('div.beast', null, h('span.shot', null, h('img', { src: pic(k), alt: '', loading: 'lazy' })), name, mal, where, count) }; return cells[k].el;
  }));
  return { el, sync() { const v = load(); for (const k in cells) { const n = v[k] || 0, c = cells[k]; c.el.classList.toggle('met', n > 0); c.name.textContent = n ? WILD[k].name : 'Not met yet'; c.mal.textContent = n ? WILD[k].mal : ''; c.count.textContent = n ? `${n}×` : ''; } } };
}
