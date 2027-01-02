// Everything the garage sells: prices, colours and names. Plain data, no DOM, so the node tests can read it too.
// A thing is free, bought with coins, or a prize (`prize` says how to win it; its id is unlocked by rewards/index.js).
import { rng } from '../core/noise.js';

/** Garage upgrades. Each vehicle has its own, three levels each. What they do is in sim/specs.js. */
export const UPGRADES = {
  engine: { name: 'Engine', line: '10% more pull and 4% more speed a level' }, brakes: { name: 'Brakes', line: '10% stronger a level' },
  tyres: { name: 'Tyres', line: '6% more grip a level' }, boost: { name: 'Boost', line: 'Pulls harder and lasts a second longer a level' },
};
export const UPGRADE_PRICE = [300, 700, 1500];
export const upgradeId = (kind, part, n) => `up:${kind}:${part}:${n}`;
export const upgradeLevel = (progress, kind, part) => { let n = 0; while (n < UPGRADE_PRICE.length && progress.owns(upgradeId(kind, part, n + 1))) n++; return n; };
export const upgradesOf = (progress, kind) => Object.fromEntries(Object.keys(UPGRADES).map((p) => [p, upgradeLevel(progress, kind, p)]));

/** [main colour, second colour, thin lines]. Vehicles with one colour only use the first. */
export const PAINTS = {
  own: { name: 'As it came' },
  red: { name: 'Post box', c: ['#a8201a', '#eadcb6', '#f1ead2'], price: 300 }, blue: { name: 'Kovalam', c: ['#1b4f96', '#dfe3de', '#f0c64a'], price: 300 },
  green: { name: 'Tea slope', c: ['#1f6b3a', '#e9dfb8', '#f0c64a'], price: 300 }, white: { name: 'Mundu', c: ['#e6e3d8', '#b9862a', '#b9862a'], price: 300 },
  orange: { name: 'Laterite', c: ['#cf5a1a', '#efe0bb', '#3a2320'], price: 300 }, yellow: { name: 'Jackfruit', c: ['#dfa51c', '#24506b', '#a8201a'], price: 300 },
  black: { name: 'Night bus', c: ['#17181b', '#8d9296', '#a8201a'], price: 450 }, violet: { name: 'Jacaranda', c: ['#57307e', '#e7dcc4', '#e0a91f'], price: 450 },
  onam: { name: 'Pookalam', c: ['#d9640f', '#f4e9c8', '#8d1740'], prize: 'Finish a ride during Onam' }, vishu: { name: 'Konna gold', c: ['#e6b011', '#2c7a39', '#f7efcf'], prize: 'Finish a ride during Vishu' },
  xmas: { name: 'Star night', c: ['#a5161d', '#efece2', '#1c6a3c'], prize: 'Finish a ride at Christmas' }, monsoon: { name: 'Rain cloud', c: ['#2a5b78', '#b4c8cc', '#e9eef0'], prize: 'Finish 5 rides in the monsoon season' },
  piravi: { name: 'Coconut grove', c: ['#12603f', '#f1e6c2', '#d9a32b'], prize: 'Finish a ride on Kerala Piravi, 1 November' }, copper: { name: 'Uruli copper', c: ['#8a4522', '#e7c48a', '#3a1d12'], prize: 'Reach level 7' },
  night: { name: 'Night climb', c: ['#1b2440', '#7f93c4', '#f0c64a'], prize: 'Reach level 13' }, kasavu: { name: 'Kasavu', c: ['#f2ead4', '#c0912f', '#c0912f'], prize: 'Reach level 20' },
  legend: { name: 'Ponmudi gold', c: ['#121316', '#b98a2c', '#e6c46a'], prize: 'Reach level 10' },
};
/** Painted side panels, lorry style. Two-wheelers have no flat side to put one on. */
export const STICKERS = {
  none: { name: 'None' }, lotus: { name: 'Lotus', price: 250 }, feather: { name: 'Peacock', price: 250 }, sunrise: { name: 'Sunrise', price: 250 }, flames: { name: 'Flames', price: 250 },
  name: { name: 'പൊന്മുടി', price: 400 }, tusker: { name: 'കൊമ്പൻ', price: 400 },
  hairpins: { name: '22 bends', prize: 'Reach level 5' }, boats: { name: 'Paper boats', prize: 'Collect 60 paper boats in the monsoon' }, lamp: { name: 'Nilavilakku', prize: 'Collect 20 lamps around Kerala Piravi' }, marigold: { name: 'Marigolds', prize: 'Finish a ride around Republic Day' },
  flowers: { name: 'Flower carpet', prize: 'Finish 3 rides during Onam' }, stars: { name: 'Paper stars', prize: 'Finish 3 rides at Christmas' },
};
/** What the driver or rider wears. pattern: see vehicles/style.js */
export const OUTFITS = {
  own: { name: 'Everyday' }, khaki: { name: 'Conductor', c: '#8f7a4a', price: 200 }, white: { name: 'Temple day', c: '#ece7d8', pattern: 'hem', d: '#b98423', price: 250 },
  checks: { name: 'Lungi checks', c: '#3a6ea5', pattern: 'checks', d: '#e8e2cf', price: 250 }, team: { name: 'Sevens football', c: '#1f6fb5', pattern: 'stripes', d: '#f2f2ee', price: 350 },
  crew: { name: 'Road crew', c: '#e0641a', pattern: 'bands', d: '#e9e35a', price: 350 }, rain: { name: 'Raincoat', c: '#e5bd1d', prize: 'Finish a ride in the monsoon season' },
  santa: { name: 'Christmas', c: '#b3181f', pattern: 'hem', d: '#f4f1ea', prize: 'Finish a ride at Christmas' }, onam: { name: 'Onakkodi', c: '#f0e6cd', pattern: 'bands', d: '#c0912f', prize: 'Collect 60 flowers during Onam' },
  vishu: { name: 'Konna', c: '#e9bd1c', pattern: 'hem', d: '#2c7a39', prize: 'Collect 60 gold coins during Vishu' }, carol: { name: 'Carol singer', c: '#1c6a3c', pattern: 'stripes', d: '#f4f1ea', prize: 'Collect 60 paper stars at Christmas' },
  piravi: { name: 'Kerala Piravi', c: '#12603f', pattern: 'hem', d: '#e3bd57', prize: 'Collect 60 lamps around Kerala Piravi' }, republic: { name: 'Parade day', c: '#f0eee6', pattern: 'bands', d: '#e07a1f', prize: 'Collect 60 pinwheels around Republic Day' },
  hill: { name: 'Hill driver', c: '#2f5d50', pattern: 'checks', d: '#d8c48e', prize: 'Reach level 9' }, ashaan: { name: 'Ashaan', c: '#5a1630', pattern: 'hem', d: '#e3bd57', prize: 'Reach level 15' },
  legend: { name: 'Legend', c: '#17181c', pattern: 'hem', d: '#c9982f', prize: 'Reach level 10' },
};
/** Helmets for the two-wheelers: [shell, stripe] */
export const HELMETS = {
  own: { name: 'Everyday' }, white: { name: 'White', c: ['#e9e8e2', '#1f4f93'], price: 200 }, yellow: { name: 'Yellow', c: ['#e3ab18', '#1d1e20'], price: 200 }, blue: { name: 'Blue', c: ['#1d4f93', '#ecebe4'], price: 200 },
  green: { name: 'Green', c: ['#1f6b3a', '#e9c24a'], price: 200 }, black: { name: 'Black', c: ['#16171a', '#a8201a'], price: 250 }, cherry: { name: 'Cherry', c: ['#9c1b2a', '#f2ead4'], prize: 'Reach level 3' },
  onam: { name: 'Marigold', c: ['#e0711a', '#f2c230'], prize: 'Collect 20 flowers during Onam' }, vishu: { name: 'Golden shower', c: ['#e6b011', '#2c7a39'], prize: 'Collect 20 gold coins during Vishu' }, xmas: { name: 'Candy', c: ['#f0eee6', '#b3181f'], prize: 'Collect 20 paper stars at Christmas' },
  rain: { name: 'Umbrella', c: ['#22303f', '#8fb9c4'], prize: 'Collect 20 paper boats in the monsoon' }, republic: { name: 'Pinwheel', c: ['#e07a1f', '#f4f1ea'], prize: 'Collect 20 pinwheels around Republic Day' }, clouds: { name: 'Cloud', c: ['#b9c7cf', '#f4f6f6'], prize: 'Reach level 17' },
  legend: { name: 'Gold', c: ['#b98a2c', '#121316'], prize: 'Reach level 10' },
};
/** The finer looks of a vehicle, each kept per vehicle. How they are drawn: vehicles/style.js. c is the colour of the button. */
export const FINISHES = { own: { name: 'As it came' }, gloss: { name: 'Gloss', price: 250 }, matte: { name: 'Matte', price: 300 }, metallic: { name: 'Metallic', price: 400 }, pearl: { name: 'Pearl', price: 600 } };
export const STRIPES = { none: { name: 'None' }, twin: { name: 'Twin lines', price: 250 }, side: { name: 'Side line', price: 250 }, kasavu: { name: 'Kasavu hem', price: 350 }, checks: { name: 'Checks', price: 350 } };
export const RIMS = { own: { name: 'As it came' }, steel: { name: 'Steel', c: '#a9adb0', price: 200 }, black: { name: 'Black', c: '#1b1c1f', price: 250 }, white: { name: 'White', c: '#e9e8e2', price: 250 }, red: { name: 'Red', c: '#a8201a', price: 250 }, gold: { name: 'Brass', c: '#c9982f', price: 500 } };
export const TINTS = { own: { name: 'As it came' }, clear: { name: 'Clear', c: '#cfe0df', price: 150 }, smoke: { name: 'Smoke', c: '#55605f', price: 200 }, dark: { name: 'Dark', c: '#1c2324', price: 250 }, bronze: { name: 'Bronze', c: '#6a4a2c', price: 250 } };
export const LAMPS = { own: { name: 'As it came' }, white: { name: 'Cool white', c: '#eaf3ff', price: 200 }, warm: { name: 'Warm', c: '#ffd9a0', price: 200 }, yellow: { name: 'Fog yellow', c: '#ffc832', price: 250 } };
export const GLOWS = { none: { name: 'None' }, gold: { name: 'Gold', c: '#ffb52e', price: 400 }, green: { name: 'Green', c: '#35e08a', price: 400 }, blue: { name: 'Blue', c: '#3a8dff', price: 400 }, red: { name: 'Red', c: '#ff4a3a', price: 400 }, violet: { name: 'Violet', c: '#a864ff', price: 400 } };
export const SHOP = { paint: PAINTS, sticker: STICKERS, outfit: OUTFITS, helmet: HELMETS, finish: FINISHES, stripes: STRIPES, rims: RIMS, tint: TINTS, lamps: LAMPS, glow: GLOWS };
/** The Details page of the garage, top to bottom, and what cannot have it */
export const LOOKS = { finish: 'Paint finish', stripes: 'Stripes', rims: 'Wheels', tint: 'Glass', lamps: 'Headlamps', glow: 'Light underneath' };
const NO_LOOK = { bullet: ['tint', 'stripes'], splendor: ['tint', 'stripes'], scooty: ['tint', 'stripes'], jeep: ['tint'], auto: ['tint'], tractor: ['tint', 'stripes'] };
export const looksFor = (kind) => Object.keys(LOOKS).filter((t) => !NO_LOOK[kind]?.includes(t));
/** How dirty the vehicle looks: 0 to 1, or null for whatever the road does to it */
export const dirtSlot = (kind) => `dirt:${kind}`;
/** Won by reaching a level */
export const LEVEL_PRIZES = { 3: ['helmet:cherry'], 5: ['sticker:hairpins'], 7: ['paint:copper'], 9: ['outfit:hill'], 10: ['paint:legend', 'outfit:legend', 'helmet:legend'], 13: ['paint:night'], 15: ['outfit:ashaan'], 17: ['helmet:clouds'], 20: ['paint:kasavu'] };
/** Each season: what waits on the road, and what is won. rides and tokens are [how many, prize, ...] and count over the years */
export const SEASONS = {
  onam: { one: 'flower', many: 'flowers', rides: [[1, 'paint:onam'], [3, 'sticker:flowers']], tokens: [[20, 'helmet:onam'], [60, 'outfit:onam']] },
  vishu: { one: 'gold coin', many: 'gold coins', rides: [[1, 'paint:vishu']], tokens: [[20, 'helmet:vishu'], [60, 'outfit:vishu']] },
  xmas: { one: 'paper star', many: 'paper stars', rides: [[1, 'paint:xmas', 'outfit:santa'], [3, 'sticker:stars']], tokens: [[20, 'helmet:xmas'], [60, 'outfit:carol']] },
  piravi: { one: 'lamp', many: 'lamps', rides: [[1, 'paint:piravi']], tokens: [[20, 'sticker:lamp'], [60, 'outfit:piravi']] },
  republic: { one: 'pinwheel', many: 'pinwheels', rides: [[1, 'sticker:marigold']], tokens: [[20, 'helmet:republic'], [60, 'outfit:republic']] },
  monsoon: { one: 'paper boat', many: 'paper boats', rides: [[1, 'outfit:rain'], [5, 'paint:monsoon']], tokens: [[20, 'helmet:rain'], [60, 'sticker:boats']] },
};
export const TOKENS_A_RIDE = 12;
/** 'paint:onam' -> its entry in the shop */
export const wareOf = (id) => { const [type, name] = id.split(':'); return SHOP[type]?.[name]; };
/** Everything on the vehicle is fitted per vehicle; clothes go with the driver */
export const perVehicle = (type) => type !== 'outfit' && type !== 'helmet';
export const slotOf = (type, kind) => (perVehicle(type) ? `${type}:${kind}` : type);
export const freeOf = (type) => ('none' in SHOP[type] ? 'none' : 'own');
export const TWO_WHEELS = new Set(['bullet', 'splendor', 'scooty']), HIDDEN_DRIVER = new Set();
/** Which tabs make sense for a vehicle */
export const tabsFor = (kind) => ['upgrade', 'paint', 'look', !TWO_WHEELS.has(kind) && 'sticker', !HIDDEN_DRIVER.has(kind) && 'outfit', TWO_WHEELS.has(kind) && 'helmet'].filter(Boolean);

/** Where they wait on one ride. Two in three in your own lane, the rest over the middle: worth a look, never in the far lane */
export function layTokens(route, seed, way = 1, from = route.startS + 140, to = route.finishS - 120) {
  const r = rng(seed), gap = (to - from) / TOKENS_A_RIDE; return Array.from({ length: TOKENS_A_RIDE }, (_, i) => { const s = from + gap * (i + 0.15 + r() * 0.7); return { s, off: -way * (r() < 0.67 ? 1.75 : 0.35), got: false }; });
}
