// Colours of walls, doors and roofs. Buildings store only a slot ("$3" = third wall colour), the shader looks the colour up,
// so a theme change repaints every house at once without rebuilding anything.
import * as THREE from 'three';
import { rng } from '../core/noise.js';

/** How many colours each group holds, in slot order. Slot 0 is plain white. */
const GROUPS = { wall: 8, trim: 4, accent: 4, yard: 4, roof: 4, sheet: 4, shop: 4, door: 4 };
const first = {}; let total = 1; for (const k in GROUPS) { first[k] = total; total += GROUPS[k]; }
export const SLOTS = total;
/** slot('wall', 2) = the name of the third wall colour, to use as `col` in the kit */
export const slot = (group, i) => `$${first[group] + ((i % GROUPS[group]) + GROUPS[group]) % GROUPS[group]}`;

// Roof colours tint the burnt-clay picture, so white means clay as it is; `sheet` roofs are painted metal.
export const THEMES = {
  mixed: { wall: ['#efe6cf', '#cfe0c4', '#c5dbe2', '#e9cfae', '#e6d9b6', '#dfc3b6', '#f1eee4', '#b9d0c0'], trim: ['#6e4a30', '#2f5d50', '#7a3b2a', '#3d5a78'], accent: ['#b8653a', '#54787c', '#a88a3c', '#7d8f5a'], yard: ['#e9e2cc', '#c9d8cc', '#e0cdb8', '#d8d4c4'], roof: ['#ffffff', '#e2d3cb', '#ffe6d2', '#c9b4aa'], sheet: ['#c9d2d6', '#b8705c', '#7fa3b8', '#8fae94'], shop: ['#e6d3a0', '#e8c9b8', '#bfd8d2', '#e9e4d2'], door: ['#b07a4c', '#7d4c2e', '#5f7f74', '#8a5a3a'] },
  pastel: { wall: ['#f6e3e0', '#dcecd6', '#d4e6f0', '#f8e9c6', '#e9def0', '#fbd9c4', '#f5f2ea', '#cfe8e2'], trim: ['#a8788c', '#7fa394', '#b98a72', '#7f98b4'], accent: ['#e0a58c', '#8fb6bc', '#dcc07c', '#a9bf92'], yard: ['#f3ecdc', '#dce9e0', '#f1dfd2', '#e6e0ee'], roof: ['#fff0e6', '#f0dcd2', '#ffe6d6', '#e4cdc2'], sheet: ['#dbe4e8', '#dba898', '#a9c8da', '#b5d0b8'], shop: ['#f7e7ba', '#f6d8cc', '#cfe6e2', '#e6dcf0'], door: ['#c79c78', '#a87c62', '#86aaa0', '#9a8ab0'] },
  bright: { wall: ['#f2c12e', '#54b87a', '#3fa7d6', '#f08a4b', '#f5e6a8', '#e66f7e', '#f7f4ea', '#35b5a6'], trim: ['#8c2f6b', '#1d6b57', '#b32d22', '#20489a'], accent: ['#e5532d', '#1f8fa0', '#e8a91c', '#6fae2f'], yard: ['#f6d67a', '#8fd0b0', '#f2a98a', '#9fc9e8'], roof: ['#ffffff', '#ffd8c4', '#fff0dc', '#e6b8a6'], sheet: ['#4f94cc', '#d8503c', '#3fa66c', '#e0b03c'], shop: ['#f9cf3e', '#f0806a', '#46b9b0', '#8fc44c'], door: ['#1f6f8f', '#a8352a', '#2b7a4b', '#7a4a9a'] },
  earth: { wall: ['#e2d2b4', '#cdb28c', '#c9a07a', '#d8c6a4', '#b98a64', '#d6b79a', '#ece2cc', '#bda888'], trim: ['#5a3a26', '#6e4a30', '#7a3b2a', '#4c4636'], accent: ['#a0522d', '#7a6a4c', '#b0803c', '#75714a'], yard: ['#d9c6a6', '#c4a684', '#cdb497', '#b8a68c'], roof: ['#e0cfc6', '#c8b0a4', '#f0dccc', '#ae978c'], sheet: ['#a89f94', '#9c5f4a', '#8a7f70', '#7f8468'], shop: ['#dcc396', '#cfa882', '#c6b690', '#ddd0b4'], door: ['#8a5a36', '#6b4428', '#7a5236', '#5a3a26'] },
};

/** Handed to the building shader by reference */
export const palette = Array.from({ length: SLOTS }, () => new THREE.Color(1, 1, 1));
/** name = a key of THEMES, or an object shaped like one. seed 0 = colours as designed, other numbers deal them out differently */
export function setTheme(name = 'mixed', seed = 0) {
  const t = typeof name === 'object' && name ? { ...THEMES.mixed, ...name } : Object.hasOwn(THEMES, name) ? THEMES[name] : THEMES.mixed, r = rng((seed | 0) * 7919 + 17);
  for (const g in GROUPS) { const list = [...t[g]]; if (seed) for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; } for (let i = 0; i < GROUPS[g]; i++) palette[first[g] + i].set(list[i % list.length]); }
}
setTheme();
