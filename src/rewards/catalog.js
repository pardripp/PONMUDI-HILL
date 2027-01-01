// Everything the garage sells: prices, colours and names. Plain data, no DOM, so the node tests can read it too.
// A thing is free, bought with coins, or a prize (`prize` says how to win it; its id is unlocked by rewards/index.js).

/** Garage upgrades. Each vehicle has its own, three levels each. What they do is in sim/specs.js. */
export const UPGRADES = {
  engine: { name: 'Engine', line: 'More pull and top speed' }, brakes: { name: 'Brakes', line: 'Stops in less road' },
  tyres: { name: 'Tyres', line: 'Holds the bends better' }, boost: { name: 'Boost', line: 'Stronger and lasts longer' },
};
export const UPGRADE_PRICE = [400, 800, 1600];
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
  legend: { name: 'Ponmudi gold', c: ['#121316', '#b98a2c', '#e6c46a'], prize: 'Reach level 10' },
};
/** Painted side panels, lorry style. Two-wheelers have no flat side to put one on. */
export const STICKERS = {
  none: { name: 'None' }, lotus: { name: 'Lotus', price: 250 }, feather: { name: 'Peacock', price: 250 }, sunrise: { name: 'Sunrise', price: 250 }, flames: { name: 'Flames', price: 250 },
  name: { name: 'പൊന്മുടി', price: 400 }, tusker: { name: 'കൊമ്പൻ', price: 400 },
  flowers: { name: 'Flower carpet', prize: 'Finish 3 rides during Onam' }, stars: { name: 'Paper stars', prize: 'Finish 3 rides at Christmas' },
};
/** What the driver or rider wears. pattern: see vehicles/style.js */
export const OUTFITS = {
  own: { name: 'Everyday' }, khaki: { name: 'Conductor', c: '#8f7a4a', price: 200 }, white: { name: 'Temple day', c: '#ece7d8', pattern: 'hem', d: '#b98423', price: 250 },
  checks: { name: 'Lungi checks', c: '#3a6ea5', pattern: 'checks', d: '#e8e2cf', price: 250 }, team: { name: 'Sevens football', c: '#1f6fb5', pattern: 'stripes', d: '#f2f2ee', price: 350 },
  crew: { name: 'Road crew', c: '#e0641a', pattern: 'bands', d: '#e9e35a', price: 350 }, rain: { name: 'Raincoat', c: '#e5bd1d', prize: 'Finish a ride in the monsoon season' },
  santa: { name: 'Christmas', c: '#b3181f', pattern: 'hem', d: '#f4f1ea', prize: 'Finish a ride at Christmas' }, legend: { name: 'Legend', c: '#17181c', pattern: 'hem', d: '#c9982f', prize: 'Reach level 10' },
};
/** Helmets for the two-wheelers: [shell, stripe] */
export const HELMETS = {
  own: { name: 'Everyday' }, white: { name: 'White', c: ['#e9e8e2', '#1f4f93'], price: 200 }, yellow: { name: 'Yellow', c: ['#e3ab18', '#1d1e20'], price: 200 }, blue: { name: 'Blue', c: ['#1d4f93', '#ecebe4'], price: 200 },
  green: { name: 'Green', c: ['#1f6b3a', '#e9c24a'], price: 200 }, black: { name: 'Black', c: ['#16171a', '#a8201a'], price: 250 }, legend: { name: 'Gold', c: ['#b98a2c', '#121316'], prize: 'Reach level 10' },
};
export const SHOP = { paint: PAINTS, sticker: STICKERS, outfit: OUTFITS, helmet: HELMETS };
/** Paint and stickers are fitted per vehicle; clothes go with the driver */
export const slotOf = (type, kind) => (type === 'paint' || type === 'sticker' ? `${type}:${kind}` : type);
export const freeOf = (type) => (type === 'sticker' ? 'none' : 'own');
export const TWO_WHEELS = new Set(['bullet', 'splendor', 'scooty']), HIDDEN_DRIVER = new Set(['van', 'pickup']);
/** Which tabs make sense for a vehicle */
export const tabsFor = (kind) => ['upgrade', 'paint', !TWO_WHEELS.has(kind) && 'sticker', !HIDDEN_DRIVER.has(kind) && 'outfit', TWO_WHEELS.has(kind) && 'helmet'].filter(Boolean);
