// Sound: when it may start, how loud it is, and what the mixer should hear right now.
// Browsers only allow sound after a click, tap or key, so nothing is created until then.
import { zoneAt } from '../core/route.js';
import { clamp, smoothstep } from '../core/noise.js';
import { createBank } from './bank.js';
import { createMixer } from './mixer.js';

const LEVEL = { loading: 0, menu: 0.5, countdown: 0.9, ride: 1, demo: 0.95, finished: 0.55, paused: 0 };
/** What each zone sounds like: insects, birds, open wind, and who is singing */
const PLACES = {
  highway: [0.25, 0.7, 0.12, ['bulbul', 'koel']], village: [0.2, 1, 0.08, ['koel', 'bulbul', 'sunbird']], river: [0.5, 0.8, 0.08, ['thrush', 'bulbul']], forest: [1, 1, 0.1, ['thrush', 'barbet', 'bulbul', 'sunbird']],
  tea: [0.35, 0.8, 0.3, ['bulbul', 'barbet', 'sunbird']], mist: [0.15, 0.4, 0.5, ['thrush']], pine: [0.2, 0.5, 0.7, ['thrush', 'barbet']], grassland: [0.12, 0.3, 0.9, ['sunbird']], summit: [0.06, 0.25, 1, ['sunbird']],
};

/** Turns game state into the mixer's Scene. Shared with the offline test. Reuses one object: no garbage per frame. */
export function createScene({ state, input, camera, route, terrain }) {
  const s = { dt: 0, level: 0, inside: false, wet: 0, rain: 0, echoPoint: 0, bird: [], traffic: state.traffic, zones: { insects: 0, birds: 0, wind: 0, river: 0 }, ear: { x: 0, y: 0, z: 0, rx: 1, rz: 0 },
    player: { kind: 'ksrtc', rpm: 0, throttle: 0, brake: 0, speed: 0, slip: 0, surface: 'road', gear: 1, bump: 0, horn: false, airborne: false, boosting: false } };
  return (dt) => {
    const p = state.player, o = s.player, e = camera.matrixWorld.elements, driving = state.mode === 'ride' || state.mode === 'demo' || state.mode === 'countdown';
    s.dt = dt; s.level = state.replay ? 1 : LEVEL[state.mode] ?? 1; s.inside = state.cameraMode === 'cab' && driving; s.wet = state.env.wet; s.rain = state.env.rain; s.traffic = state.traffic;
    for (const k in o) if (p[k] !== undefined) o[k] = p[k]; o.kind = p.kind || state.vehicle; o.horn = driving && !!(p.horn || input.horn || input.touch.horn); o.rpm = clamp(p.rpm || 0, 0, 1.1); o.slip = clamp(p.slip || 0, 0, 1);
    if (state.mode === 'countdown') o.throttle = Math.max(o.throttle, input.throttle || 0);
    s.ear.x = e[12]; s.ear.y = e[13]; s.ear.z = e[14]; const L = Math.hypot(e[0], e[2]) || 1; s.ear.rx = e[0] / L; s.ear.rz = e[2] / L;
    const [day, song, wind, list] = PLACES[zoneAt(p.s)], night = state.env.night, ins = night ? Math.min(1, day + 0.45) : day, birds = night ? 0 : song, k = 1 - Math.exp(-dt * 0.5), z = s.zones; z.insects += (ins - z.insects) * k; z.birds += (birds - z.birds) * k; z.wind += (wind - z.wind) * k; s.bird = list;
    const q = terrain.river.query(p.x, p.z); z.river = q ? smoothstep(85, 6, q.d) * smoothstep(40, 8, Math.abs(p.y - q.y)) : 0;
    s.echoPoint = smoothstep(90, 20, Math.abs(p.s - route.pinMid[15])); return s;
  };
}

export async function create(ctx) {
  const { bus, state, settings } = ctx, scene = createScene(ctx); let ac = null, mix = null, muted = !!state.muted, failed = false;

  async function begin() {
    if (ac) { if (ac.state === 'suspended' && !document.hidden) ac.resume().catch(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC || failed) return;
    try { ac = new AC({ latencyHint: 'interactive' }); ac.resume().catch(() => {}); const bank = await createBank(ac); mix = createMixer(ac, bank); mix.volume(settings.volume, muted); mix.setPaused(state.mode === 'paused'); } catch (e) { failed = true; console.error('[audio] could not start', e); }
  }
  for (const t of ['pointerdown', 'pointerup', 'keydown', 'touchend']) addEventListener(t, begin, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => { if (!ac) return; if (document.hidden) ac.suspend().catch(() => {}); else ac.resume().catch(() => {}); });

  bus.on('settings', (e) => { if (e.key === 'volume') mix?.volume(settings.volume, muted); });
  bus.on('mute', (e) => { muted = e.muted; mix?.volume(settings.volume, muted); });
  bus.on('mode', ({ mode, prev }) => { mix?.setPaused(mode === 'paused'); if (mode === 'countdown' && prev !== 'paused') mix?.bell(1); if (mode === 'finished') mix?.fanfare(); });
  bus.on('countdown', (n) => mix?.bell(n > 0 ? 1 : 2)); // one ring to wait, two to go, as every bus conductor does it
  // a bus conductor's bell: one pull for "stop", two for "go"
  bus.on('mode:stop', () => mix?.bell(1)); bus.on('mode:doors', () => mix?.bell(2)); bus.on('mode:lap', () => mix?.reward(3)); bus.on('mode:lamp', (e) => { if (e.lit) mix?.reward(1 + e.n); }); bus.on('mode:ask', () => mix?.bell(1)); bus.on('mode:answer', (e) => { if (e.ok) mix?.reward(4); }); bus.on('mode:hot', () => mix?.ui('move'));
  bus.on('ui:click', () => mix?.ui('click')); bus.on('ui:move', () => mix?.ui('move'));
  bus.on('hit', (h) => {
    if (!mix || state.mode === 'menu') return; const e = scene(0).ear, dx = h.x - e.x, dz = h.z - e.z, d = Math.hypot(dx, dz) || 1;
    mix.hit({ power: clamp((h.force ?? 3) / 10, 0.05, 1), kind: h.with, pan: Number.isFinite(dx) ? clamp((dx * e.rx + dz * e.rz) / d, -0.8, 0.8) : 0 });
  });
  const from = (q) => { const e = scene(0).ear, dx = q.x - e.x, dz = q.z - e.z, d = Math.hypot(dx, dz) || 1; return { d, pan: clamp((dx * e.rx + dz * e.rz) / Math.max(d, 5), -0.8, 0.8) }; };
  bus.on('animal', (a) => { if (!mix || state.mode === 'menu') return; const { d, pan } = from(a), near = smoothstep(170, 10, d); if (near > 0.02) mix.call(a.species, { vol: 0.12 + 0.6 * near, pan, far: 1 - near }); });
  bus.on('footfall', (e) => { if (!mix || state.mode === 'menu') return; const { d, pan } = from(e); if (d < 45) mix.step({ power: e.force * (1 - d / 45) ** 1.5, pan }); });
  bus.on('overtake', (e) => mix?.reward(e.streak || 1)); bus.on('collect', () => mix?.reward(5)); bus.on('golden', () => mix?.reward(8)); bus.on('viewpoint', () => mix?.reward(3)); bus.on('token', (e) => mix?.reward(1 + Math.min(5, Math.floor(e.n / 2)))); bus.on('rare', () => mix?.reward(8)); bus.on('photo:click', () => { mix?.ui('move'); setTimeout(() => mix?.ui('click'), 70); });
  let boosting = false, sirenT = 0;
  function extras(dt) {
    const b = !!state.player.boosting; if (b && !boosting) mix.boost(); boosting = b;
    if ((sirenT -= dt) <= 0) { sirenT = 1.28; const a = state.mode === 'paused' ? null : state.traffic.find((c) => c.active && c.kind === 'ambulance'); if (a) { const { d, pan } = from(a); if (d < 150) mix.siren(0.2 * smoothstep(150, 8, d), pan); } }
  }
  /** The sound of the game as a stream, for a video clip. null when there is no sound yet */
  const tap = () => { if (!mix || ac.state !== 'running') return null; const to = ac.createMediaStreamDestination(); mix.out.connect(to); return { stream: to.stream, stop() { try { mix.out.disconnect(to); } catch { /* already gone */ } } }; };
  return { setQuality() {}, tap, get running() { return !!mix && ac.state === 'running'; }, update(dt) { if (mix && state.player && ac.state === 'running') { mix.update(scene(dt)); extras(dt); } } };
}
