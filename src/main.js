// Boot, state machine and frame loop. Each system lives in its own folder and only talks through `ctx`.
import * as THREE from 'three';
import { route } from './core/route.js';
import { loadTerrain } from './core/terrain.js';
import { createBus } from './core/bus.js';
import { createMeter } from './core/meter.js'; import { createBudget } from './core/budget.js'; import { createWarm } from './core/warm.js'; import { createAutoLevel } from './core/autolevel.js';
import { createSettings } from './core/settings.js';
import { createProgress } from './core/progress.js';
import { createRewards } from './rewards/index.js';
import { isEased, tuneQuality, airOf, windOf, evenScene } from './core/options.js';
import { createDecor } from './rewards/decor.js';
import { QUALITY, PHONE_QUALITY, FIXED_DT, VEHICLES } from './core/config.js';
import { PHONE, APP, RICH, strongPhone, flagshipPhone } from './core/device.js';

const qs = new URLSearchParams(location.search);
const TEST = qs.has('test');
const USE = qs.get('use') ? new Set(qs.get('use').split(',')) : null; // dev: load only these real modules, stubs for the rest

const loading = (p, text) => { const b = document.getElementById('bootBar'), t = document.getElementById('bootText'); if (b) b.style.clipPath = `inset(0 ${(100 - p * 100).toFixed(0)}% 0 0)`; if (t && text) t.textContent = text; };
const nextFrame = () => new Promise((r) => (TEST ? setTimeout(r, 0) : requestAnimationFrame(() => setTimeout(r, 0))));

async function load(name) {
  if (USE && !USE.has(name)) return import(`./stubs/${name}.js`);
  try { return await import(`./${name}/index.js`); } catch (e) { console.error(`[boot] ${name} failed, using stand-in`, e); return import(`./stubs/${name}.js`); }
}

/** The level this device should start with, and the name of its graphics chip */
function guessTier() {
  let n = ''; const level = () => { try { const gl = document.createElement('canvas').getContext('webgl2', { powerPreference: 'high-performance' }); const e = gl.getExtension('WEBGL_debug_renderer_info'); n = e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : ''; gl.getExtension('WEBGL_lose_context')?.loseContext(); if (PHONE) return flagshipPhone(n) ? 'high' : strongPhone(n) ? 'medium' : 'low'; if (/SwiftShader|llvmpipe|Basic Render/i.test(n)) return 'low'; if (/Intel|UHD|Iris|Vega|Radeon ?(\(TM\)|TM)? ?(\d{3}M )?Graphics|Radeon \d{3}M\b/i.test(n)) return 'medium'; } catch { /* fall through */ }
  return PHONE ? 'low' : 'high'; };
  return { guess: level(), chip: n };
}

async function boot() {
  const meter = createMeter(), work = createBudget(); meter.drawn = { calls: 0, triangles: 0 }; meter.phase('terrain');
  const bus = createBus(), settings = createSettings(bus), progress = createProgress(bus);
  const canvas = document.getElementById('game');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: TEST });
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.debug.checkShaderErrors = TEST; renderer.info.autoReset = false; // one frame is many passes: counted together, see draw()
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 1, 0.1, 6000);
  const pick = () => { const g = qs.get('q') || settings.graphics, T = PHONE ? PHONE_QUALITY : QUALITY, k = { ...(T[g === 'auto' ? level.tier : g] || T.high) }; RICH.ultra = PHONE && k.tier === 'ultra'; return tuneQuality(k, settings.scene); };
  let keep = null; try { keep = localStorage; } catch { /* storage blocked */ } const level = createAutoLevel({ ...guessTier(), store: keep });
  RICH.hd = PHONE && !!pick().hd; // texture sizes are chosen once, at start
  const ctx = {
    THREE, scene, camera, renderer, route, bus, settings, meter, work, progress, terrain: null, quality: pick(), test: TEST,
    input: { steer: 0, throttle: 0, brake: 0, handbrake: 0, boost: false, horn: false, reverseGear: false, touch: { active: false, steer: 0, throttle: 0, brake: 0, hand: 0, boost: false, horn: false } },
    state: {
      mode: 'loading', prevMode: 'menu', vehicle: qs.get('veh') || 'ksrtc', cameraMode: 'chase', countdown: 0,
      rideTime: 0, hits: 0, topSpeed: 0, pinsDone: 0, result: null, rideMode: 'climb', time: 0,
      player: null, traffic: [],
      env: { mist: 0, rain: 0, wet: 0, time: 'own', lamps: 0, dark: false, shadows: 'normal', night: false, sunDir: new THREE.Vector3(0.45, 0.55, 0.35).normalize() },
    },
  };
  const st = ctx.state, when = /^(localhost|127\.)/.test(location.hostname) && Date.parse(qs.get('date')); // dev: ?date=2027-07-10 shows another day
  ctx.warm = createWarm(ctx); ctx.rewards = createRewards(ctx, when ? { now: () => when } : {});
  loading(0.08, 'Reading the mountain'); ctx.terrain = await loadTerrain(); await nextFrame();
  const sys = {};
  const mods = [['vehicles', 0.2, 'Starting engines'], ['world', 0.45, 'Laying the road'], ['nature', 0.7, 'Planting the forest'], ['fx', 0.76, 'Gathering mist'], ['sim', 0.84, 'Waking up traffic'], ['audio', 0.88, 'Tuning the horn'], ['modes', 0.91, 'Waking the village'], ['online', 0.93, 'Calling the others'], ['explore', 0.94, 'Loading the camera'], ['ui', 0.96, 'Almost there']];
  for (const [name, p, text] of mods) {
    meter.phase(name); loading(p, text); await nextFrame(); const t0 = performance.now(); let m = await load(name);
    if (name === 'vehicles') { ctx.vehicles = m; if (m.preload) await m.preload(ctx); } else {
      try { sys[name] = await m.create(ctx); } catch (e) { console.error(`[boot] ${name}.create failed, using stand-in`, e); m = await import(`./stubs/${name}.js`); sys[name] = await m.create(ctx); }
      ctx[name] = sys[name];
    }
    if (TEST) console.log(`[boot] ${name} ${(performance.now() - t0).toFixed(0)}ms`);
  }

  meter.phase('first picture'); const season = createDecor(ctx);

  const setMode = (m) => { if (st.mode === m) return; st.prevMode = st.mode; st.mode = m; bus.emit('mode', { mode: m, prev: st.prevMode }); };
  const reset = (o) => { st.rideTime = 0; st.hits = 0; st.topSpeed = 0; st.pinsDone = 0; st.result = null; sys.sim.reset(o); };
  // a vehicle that is still locked can be looked at in the menu but not driven; rides that lend you one are always open
  const setEven = (on) => { if (!!st.even === on) return; st.even = on; applyAir(); sys.sim.setQuality(ctx.quality); }; // live races: the same traffic and mist for everybody
  bus.on('cmd:start', (o) => { if (!TEST && !sys.modes.lends && !ctx.rewards.canDrive(st.vehicle)) return bus.emit('locked', st.vehicle); setEven(!!o?.race); reset(sys.modes.plan() || { s: route.startS, vehicle: st.vehicle }); st.countdown = 3; st.eased = !st.even && isEased(settings); setMode('countdown'); });
  bus.on('cmd:restart', () => bus.emit('cmd:start'));
  bus.on('cmd:demo', () => { setEven(false); reset({ s: route.startS, vehicle: st.vehicle, auto: true }); setMode('demo'); });
  bus.on('cmd:pause', () => { if (['ride', 'demo', 'countdown'].includes(st.mode)) { st.resumeTo = st.mode; setMode('paused'); } });
  bus.on('cmd:resume', () => { if (st.mode === 'paused') setMode(st.resumeTo || 'ride'); });
  bus.on('cmd:home', () => { setEven(false); reset({ s: 700, vehicle: st.vehicle, auto: true }); setMode('menu'); });
  bus.on('cmd:vehicle', (id) => { if (VEHICLES[id] && st.vehicle !== id) { st.vehicle = id; if (st.mode === 'menu') sys.sim.setVehicle(id); bus.emit('vehicle', id); } });
  bus.on('finish', () => {
    if (st.mode === 'demo') return bus.emit('cmd:home'); if (st.mode !== 'ride') return;
    if (st.rideMode !== 'climb') { st.result = sys.modes.result({ vehicle: st.vehicle, time: st.rideTime, hits: st.hits, overtakes: st.overtakes || 0, wild: { ...(sys.sim.core?.wild?.met || {}) }, topSpeed: st.topSpeed, eased: !!st.eased }); bus.emit('result', st.result); return setMode('finished'); }
    const best = `ponmudi_v2_${st.eased ? 'eased' : 'best'}_${st.vehicle}`; let b = null; try { b = +localStorage.getItem(best) || null; } catch { /* storage blocked */ } // easier rides have a best of their own
    const first = !b || st.rideTime < b, isBest = first && !st.eased; if (first) try { localStorage.setItem(best, st.rideTime); } catch { /* storage blocked */ }
    const par = VEHICLES[st.vehicle].par; // three stars
    st.result = { vehicle: st.vehicle, mode: st.rideMode, time: st.rideTime, best: first ? st.rideTime : b, isBest, eased: !!st.eased, easedBest: first && !!st.eased, hits: st.hits, overtakes: st.overtakes || 0, wild: { ...(sys.sim.core?.wild?.met || {}) }, topSpeed: st.topSpeed, stars: Math.max(1, 1 + (st.rideTime < par * 1.2) + (st.rideTime < par && st.hits <= 3)) }; bus.emit('result', st.result); setMode('finished');
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) bus.emit('cmd:pause'); });

  const applyAir = () => { const s = st.even ? evenScene(settings.scene) : settings.scene; sys.world.setAir?.(airOf(s)); st.env.wind = windOf(s); };
  const applyQuality = () => { ctx.quality = pick(); resize(); for (const k in sys) sys[k].setQuality?.(ctx.quality); bus.emit('quality', ctx.quality); };
  level.recall(ctx.quality.name);
  function resize() { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, ctx.quality.pixelRatio) * level.scale); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); sys.world?.resize?.(w, h, renderer.getPixelRatio()); bus.emit('resize', { w, h }); }
  addEventListener('resize', resize); addEventListener('orientationchange', () => { setTimeout(resize, 150); setTimeout(resize, 600); }); // iPhones report the old size at first
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); bus.emit('cmd:pause'); bus.emit('gpu:lost'); });
  bus.on('settings', (e) => { if (e.key === 'graphics' || e.key === 'traffic' || e.name === 'particles' || e.name === 'texture') applyQuality(); if (e.name === 'weather' || e.name === 'fog') applyAir(); if (!st.even && isEased(settings)) st.eased = true; }); applyAir(); resize();

  const running = () => ['ride', 'demo', 'menu', 'finished', 'countdown'].includes(st.mode) && !st.photo && !st.replay; // photo mode holds the moment still, a replay brings its own
  let acc = 0;
  function tick(dt) { // advance the game by dt seconds
    st.time += dt;
    if (st.mode === 'countdown') { const a = Math.ceil(st.countdown); st.countdown -= dt; const b = Math.ceil(st.countdown); if (a !== b) bus.emit('countdown', b); if (st.countdown <= 0) setMode('ride'); }
    if (st.mode === 'ride') st.rideTime += dt;
    if (running()) { acc = Math.min(acc + dt, 0.1); while (acc >= FIXED_DT) { sys.sim.step(FIXED_DT); acc -= FIXED_DT; } }
    sys.sim.update(running() ? dt : 0, acc / FIXED_DT); sys.modes.update(st.photo ? 0 : dt);
  }
  function place(dt) { const d = st.mode === 'paused' || st.photo ? 0 : dt; sys.explore.update(dt); sys.world.update(d); sys.nature.update(d); sys.fx.update(d); season.update(d); sys.online.update(d); sys.audio.update(dt); sys.ui.update(dt); return d; }
  function draw(dt) { renderer.info.reset(); const d = place(dt); sys.world.render(d); sys.explore.drawn?.(); meter.drawn.calls = renderer.info.render.calls; meter.drawn.triangles = renderer.info.render.triangles; }

  bus.emit('cmd:home');
  const api = window.__game = { ctx, sys, ready: false,
    /** run the simulation for `sec` seconds without drawing */ advance(sec) { for (let t = 0; t < sec; t += 1 / 60) tick(1 / 60); },
    /** draw one frame (dt advances wind, water, particles) */ draw(dt = 1 / 60) { draw(dt); },
    /** put the player at distance s */ goto(s, off = -route.laneOff) { sys.sim.reset({ s, off, vehicle: st.vehicle, auto: st.mode !== 'ride' }); },
    /** free camera: position + look-at in world space, or relative to the road with {s, off, up} */
    look(a, b, fov = 55) { const P = (p) => (p.s !== undefined ? (() => { const q = route.pointAt(p.s, p.off || 0); return new THREE.Vector3(q.x, (Math.abs(p.off || 0) > 6 ? Math.max(q.y, ctx.terrain.height(q.x, q.z)) : q.y) + (p.up || 0), q.z); })() : new THREE.Vector3(p.x, p.y, p.z)); camera.position.copy(P(a)); camera.fov = fov; camera.updateProjectionMatrix(); camera.lookAt(P(b)); camera.updateMatrixWorld(); st.freeCam = true; },
    follow() { st.freeCam = false; }, setMode, errors: [],
  };
  // Get everything ready to be drawn while the loading page is still up, so the first ride doesn't stutter (core/warm.js)
  const prepare = async (step) => { tick(0); place(0); sys.world.place?.(); sys.world.warm?.(); await ctx.warm.all(step); sys.world.warm?.(true); };
  if (!TEST) { meter.phase('warm-up'); try { await prepare((p) => loading(0.96 + 0.035 * p, 'Warming the engine')); } catch (e) { console.error('[boot] warm-up', e); } meter.phase('first picture'); }
  tick(0); draw(0);
  meter.phase(); loading(1, 'Ready'); api.ready = true; api.boot = meter.phases; bus.emit('ready'); document.getElementById('boot')?.classList.add('done');
  if (TEST) return;
  if (!window.desktop && !APP && window.isSecureContext && location.hostname !== 'localhost') navigator.serviceWorker?.register(new URL('../sw.js', import.meta.url)).catch(() => {});

  // Adaptive resolution: trade pixels for smoothness, never the other way round quickly (core/autolevel.js)
  let last = performance.now(), held = false; level.rest(3000); bus.on('mode', ({ mode }) => { if (mode === 'countdown' || mode === 'demo') level.rest(1500); });
  /** Night fell, or the graphics level changed: every shader has to be made again. The picture stands still for that, behind a short note */
  const hold = async () => { held = true; const note = document.getElementById('hold'), show = setTimeout(() => note?.classList.add('on'), 150); try { await prepare(); } catch (e) { console.error('[warm-up]', e); } clearTimeout(show); note?.classList.remove('on'); held = false; level.rest(); last = performance.now(); };
  const look = () => `${st.env.lamps > 0.5}|${ctx.quality.name}|${ctx.quality.detail}|${renderer.shadowMap.enabled}`; let looked = look();
  renderer.setAnimationLoop((now) => {
    if (held) return; const raw = now - last; if (PHONE && raw < 10) return; // 120 Hz screens: 60 is smooth and keeps the phone cool
    last = now; const dt = Math.min(Math.max(raw, 0) / 1000, 0.1);
    if (raw < 1500 && !document.hidden) { /* longer gaps are tab switches, not slow frames */
      const did = level.frame(raw, { level: ctx.quality.name, auto: settings.graphics === 'auto' && !qs.get('q'), busy: st.mode === 'ride' || st.mode === 'countdown' }); if (did === 'size') resize(); else if (did === 'tier') applyQuality(); }
    if (look() !== looked) { looked = look(); sys.world.lights?.(); if (ctx.warm.stale()) return hold(); }
    ctx.fps = 1000 / level.mid; const t0 = performance.now(); tick(dt); draw(dt); const busy = performance.now() - t0; if (raw < 1500 && !document.hidden) meter.frame(raw, busy); work.run(raw, busy);
  });
}
boot().catch((e) => { console.error(e); const t = document.getElementById('bootText'); if (t) t.textContent = /WebGL/i.test(e.message) ? 'This browser cannot draw 3D graphics. Try Chrome or Edge, and check that "hardware acceleration" is on in its settings.' : 'Could not start the game: ' + e.message; });
