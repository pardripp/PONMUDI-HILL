// How the player wants the world to look: one plain table, its defaults and its rules. No DOM and no three.js, so the
// node tests read it too. Kept in the settings as `settings.scene`; changes arrive as `settings` { key: 'scene', name, value }.
// SCENE_DEF is the game as it was designed.

/** name -> the values it can have, and what the settings board calls them */
export const SCENE = {
  time: { own: 'As it is', golden: 'Golden hour', midday: 'Midday', overcast: 'Overcast', dusk: 'Dusk', night: 'Night' },
  weather: { own: 'As it is', clear: 'Clear', dusty: 'Dusty', breezy: 'Breezy', rain: 'Rain', mist: 'Mist' },
  shadows: { crisp: 'Crisp', normal: 'Normal', soft: 'Soft' },
  particles: { few: 'Few', normal: 'Normal', many: 'Many' },
  texture: { auto: 'Auto', light: 'Light', full: 'Full' },
  homes: { mixed: 'Mixed', pastel: 'Pastel', bright: 'Bright', earth: 'Earth' },
};
/** Numbers: [lowest, highest, as designed] */
export const SCENE_RANGE = { fog: [0.5, 1.5, 1] };
export const SEEDS = 9999;
export const SCENE_DEF = Object.freeze({ time: 'own', weather: 'own', shadows: 'normal', particles: 'normal', texture: 'auto', homes: 'mixed', fog: 1, seed: 0 });

/** Is this a value the option can have? */
export function sceneOk(name, value) {
  if (Object.hasOwn(SCENE, name)) return typeof value === 'string' && Object.hasOwn(SCENE[name], value);
  if (name === 'seed') return Number.isInteger(value) && value >= 0 && value <= SEEDS;
  const r = Object.hasOwn(SCENE_RANGE, name) && SCENE_RANGE[name]; return !!r && Number.isFinite(value) && value >= r[0] && value <= r[1];
}
/** Turns anything (no save, an old save, a damaged one) into a complete scene */
export const tidyScene = (raw) => Object.fromEntries(Object.entries(SCENE_DEF).map(([k, def]) => [k, raw && typeof raw === 'object' && Object.hasOwn(raw, k) && sceneOk(k, raw[k]) ? raw[k] : def]));

const THINNER = new Set(['clear', 'dusty', 'breezy']); // these take the summit mist away
/** Fewer vehicles, or a longer view than the road gives, make a ride easier. Such a ride keeps its coins and stars but is
 *  not compared with the others: no leaderboard, no best time, no ghost, no daily challenge. */
export const isEased = ({ traffic, scene }) => (traffic !== 'full' && traffic !== 1) || THINNER.has(scene.weather) || scene.fog < 1;

/** Weather picked by the player -> what world.setAir gets, and how hard the wind blows. Looks only: the tyres never feel it. */
const AIR = { own: {}, clear: { clear: 1 }, dusty: { clear: 0.9, dust: 1 }, breezy: { clear: 0.7, cover: 0.5 }, rain: { rain: 0.8, mist: 0.12 }, mist: { mist: 0.9 } };
export const airOf = (scene) => ({ fog: scene.fog, mist: 0, clear: 0, rain: 0, cover: 0, dust: 0, ...AIR[scene.weather] });
export const windOf = (scene) => (scene.weather === 'breezy' ? 2.4 : scene.weather === 'dusty' ? 1.5 : 1);

/** A live race has one road for everybody: this many vehicles and the designed weather, whatever a player has chosen and
 *  whatever their device can draw. Main keeps `state.even` for as long as such a ride lasts. */
export const RACE_TRAFFIC = 19;
export const evenScene = (scene) => ({ ...scene, weather: SCENE_DEF.weather, fog: SCENE_DEF.fog });

/** What the amount of particles and the texture detail do to the numbers of a graphics level */
export const PARTICLES = { few: 0.4, normal: 1, many: 1.6 };
export function tuneQuality(q, scene) {
  const o = { ...q, particles: q.particles * PARTICLES[scene.particles], detail: scene.texture === 'auto' ? (q.name === 'low' ? 'light' : 'full') : scene.texture };
  if (scene.texture === 'light') o.aniso = 1; else if (scene.texture === 'full') o.aniso = Math.max(8, q.aniso || 1); return o;
}
