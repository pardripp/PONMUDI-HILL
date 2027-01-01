// Vehicles: createVehicle(kind, { player, seed }) builds a ready-to-drive model, update(dt, vs) animates it.
// Geometry and textures are built once per variant and shared; only the scene nodes are per vehicle.
import { materials, setMaterialQuality, setWetness } from './materials.js';
import { loadFonts } from './art.js';
import { createBike } from './bikes.js';
import { createBus } from './bus.js';
import { createCar, createAuto } from './cars.js';
import { createLorry, createTanker } from './lorry.js';
import { createKaadan } from './kaadan.js';
import { createMore } from './more.js';
import { createOwned, OWNED } from './owned.js';
import { dress, restyleAll } from './style.js';
import { loadAnimals, animalsReady } from './animals.js';
import { PHONE } from '../core/device.js';
import { loadPeople } from './people.js';
export { createAnimal } from './animals.js';
import { createVehicle as standIn } from '../stubs/vehicles.js';

let ctx = null;
const BUILD = { bullet: createBike, splendor: createBike, kaadan: createKaadan, ksrtc: createBus,
  car: createCar, jeep: createCar, auto: createAuto, lorry: createLorry, bus: createBus, bike: createBike,
  van: createMore, ambulance: createMore, pickup: createMore, tractor: createMore, tanker: createTanker };

export async function preload(c) {
  ctx = c; await Promise.all([loadFonts(), loadPeople(), PHONE ? null : loadAnimals(c.quality?.name)]); materials(); setMaterialQuality(c.quality); c.bus?.on('quality', (q) => { setMaterialQuality(q); if (animalsReady()) loadAnimals(q.name); });
  // Phones reach the menu first and fetch the animals behind it; nothing walks out until they are here
  if (PHONE) { const get = () => loadAnimals(c.quality?.name).then(() => { c.state.wildReady = animalsReady(); if (!c.state.wildReady) setTimeout(get, 20000); }); c.state.wildReady = false; c.bus?.on('ready', () => setTimeout(get, 1200)); }
  if (!c.test) c.bus?.on('mode', warmUp); c.bus?.on('fit', restyleAll); c.bus?.on('progress', (e) => { if (e.what === 'all') restyleAll(); });
}
/** Build the other player vehicles while the menu film is running, so choosing one never stalls. */
let warmed = false;
function warmUp({ mode }) {
  if (warmed || mode !== 'menu') return; warmed = true; const todo = ['bullet', 'splendor', 'kaadan', 'ksrtc'], idle = globalThis.requestIdleCallback || ((f) => setTimeout(f, 60));
  const next = () => { const k = todo.shift(); if (!k) return; try { BUILD[k](k, { player: true, seed: 1, ctx }).dispose(); } catch { /* reported when it is really needed */ } setTimeout(() => idle(next, { timeout: 1500 }), 500); }; setTimeout(() => idle(next, { timeout: 1500 }), 1500);
}
export function createVehicle(kind, { player = false, seed = 1 } = {}) {
  const make = player && OWNED.has(kind) ? createOwned : BUILD[kind]; if (!make) return standIn(kind);
  try { const v = make(kind, { player, seed: Math.abs(seed | 0), ctx }); if (player) dress(kind, v, ctx?.progress); if (player && ctx?.state?.env) { const move = v.update; v.update = (dt, vs) => { setWetness(ctx.state.env.wet || 0); move(dt, vs); }; } return v; } catch (e) { console.error(`[vehicles] ${kind} failed, using stand-in`, e); return standIn(kind); }
}
export { setWetness };
