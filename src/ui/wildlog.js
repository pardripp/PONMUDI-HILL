// The wildlife log: every animal met on the road is kept in this browser and shown as a page of a field book.
import { SPECIES } from '../sim/wildlife.js';
import { h } from './dom.js';

export const WILD = SPECIES;
const KEY = 'ponmudi_v2_wild';
export const WHERE = { elephant: 'Forest, tea slopes and mist', tiger: 'Forest and pines, rarely', gaur: 'Tea slopes and pines', deer: 'Forest and pines', boar: 'River and forest', peacock: 'Lowland road and river', tahr: 'High grassland', cow: 'Villages' };
export const loadWild = () => { try { const v = JSON.parse(localStorage.getItem(KEY) || '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; } };
export const seenKinds = () => { const v = loadWild(); return Object.keys(WILD).filter((k) => v[k] > 0).length; };
/** Returns true the first time a kind is met */
export function remember(kind) { const v = loadWild(), first = !v[kind]; v[kind] = (v[kind] || 0) + 1; try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* storage blocked */ } return first; }
