// Driving: the only file here that touches the browser and three.js objects.
//   input.js      keys, gamepad, touch        player.js     vehicle physics
//   road.js       road tables and tracking    collisions.js barriers and boxes
//   traffic.js    other vehicles              autopilot.js  menu and demo driver
//   camera.js     all views                   core.js       puts it together (no DOM, runs in node tests)
import { createCore } from './core.js';
import { POOL_SIZE } from './traffic.js'; import { RACE_TRAFFIC } from '../core/options.js';
import { createInput } from './input.js';
import { createCamera, SCENIC } from './camera.js';
import { VEHICLES } from '../core/config.js';
import { RARE } from '../explore/rare.js';

const VIEWS = ['chase', 'far', 'cab'];

export async function create(ctx) {
  const { route, terrain, scene, camera, bus, settings, state: st } = ctx, input = createInput({ bus, state: st, input: ctx.input });
  const core = createCore({ route, terrain, state: st, bus, settings, input: ctx.input, sample: input.sample }), p = st.player, pool = st.traffic, view = createCamera(core.road, st), eyes = { x: 0, y: 0, z: 0, fx: 0, fz: 1 };

  // ---------------------------------------------------------------- models
  const garage = new Map(); let model = null; // player models are kept, so changing vehicle in the menu is instant
  function showPlayer(kind) {
    if (p.model && p.kind === kind && model === garage.get(kind)) return; if (model) model.object.visible = false;
    model = garage.get(kind); if (!model) { model = ctx.vehicles.createVehicle(kind, { player: true, seed: 1 }); garage.set(kind, model); scene.add(model.object); }
    model.object.visible = true; p.model = model; p.hgt = VEHICLES[kind].hgt;
  }
  const makeTraffic = (v) => { const m = ctx.vehicles.createVehicle(v.kind, { player: false, seed: v.id + 1 + core.traffic.seed * 29 }); m.object.visible = false; scene.add(m.object); return m; };
  const countFor = (q) => st.even ? RACE_TRAFFIC : Math.round((POOL_SIZE[q?.name] ?? 26) * (typeof ctx.settings?.traffic === 'number' ? ctx.settings.traffic : { light: 0.4, medium: 0.7 }[ctx.settings?.traffic] ?? 1));
  const mixNow = () => (st.even ? 0 : ctx.settings?.scene?.seed || 0), reseed = () => core.traffic.reseed(mixNow(), (v) => { if (v.model) { scene.remove(v.model.object); v.model.dispose?.(); } });
  reseed(); /** Another mix was picked, or a live race needs the usual one */ const remix = () => { if (core.traffic.seed === mixNow()) return false; reseed(); core.traffic.setCount(countFor(ctx.quality), makeTraffic); core.traffic.populate(); return true; }; bus.on('settings', (e) => { if (e.key === 'scene' && e.name === 'seed') remix(); });
  let t0 = performance.now();
  for (let n = 1; n <= countFor(ctx.quality); n++) { core.traffic.setCount(n, makeTraffic); if (performance.now() - t0 > 30) { await new Promise((r) => setTimeout(r)); t0 = performance.now(); } }
  core.traffic.setView(eyes);

  // ---------------------------------------------------------------- commands
  bus.on('cmd:camera', () => { if (st.mode === 'menu' || st.mode === 'finished') return; st.cameraMode = VIEWS[(VIEWS.indexOf(st.cameraMode) + 1) % VIEWS.length]; bus.emit('camera', st.cameraMode); });
  bus.on('hit', (e) => { if (st.mode !== 'menu') view.bump(e.force * (p.len > 6 ? 0.6 : 1)); });
  // heavy animals are felt through the ground: a small jolt with every step, and a longer one when an elephant trumpets
  const ground = (e, k) => { if (st.mode === 'menu') return; const d = Math.hypot(e.x - p.x, e.z - p.z); if (d < 42) view.bump(k * (1 - d / 42) ** 2); }; bus.on('footfall', (e) => ground(e, 1.5 * e.force)); bus.on('animal', (e) => ground(e, e.species === 'elephant' ? 3.4 : e.species === 'tiger' ? 2.4 : e.species === 'gaur' ? 1.2 : 0));
  let jumps = -1, wasFree = false, polled = false, place = 0;

  const away = (v) => Math.abs(v.x - camera.position.x) + Math.abs(v.z - camera.position.z);
  function drawPose(a) {
    core.publish(a); const o = model.object; o.position.set(p.x, p.y, p.z); o.rotation.set(-p.pitch, p.heading, p.roll, 'YXZ');
    for (const v of st.traffic) {
      const m = v.model; if (!m) continue; const near = v.active && away(v) < 620 && !(st.garage && away(v) < 9); m.object.visible = near; if (!near) continue; m.vary?.(v.look);
      const L = (f, t) => f + (t - f) * a; let dh = v.h - v.ph; if (dh > Math.PI) dh -= 2 * Math.PI; else if (dh < -Math.PI) dh += 2 * Math.PI; v.heading = v.ph + dh * a;
      m.object.position.set(L(v.px, v.x), L(v.py, v.y), L(v.pz, v.z)); m.object.rotation.set(-L(v.pp, v.pitch), v.heading, L(v.pr, v.roll), 'YXZ');
    }
    drawAnimals(a);
  }
  // ---------------------------------------------------------------- animals: a small herd per species, built the first time it is needed
  const herds = {}, clearHerds = () => { for (const k in herds) for (const m of herds[k]) m.object.visible = false; };
  const herdOf = (kind, rare) => herds[rare?.look ? rare.id : kind] ||= Array.from({ length: rare?.look ? rare.n : 4 }, (_, i) => { const m = ctx.vehicles.createAnimal(kind, i, rare?.look?.(i)); scene.add(m.object); return m; });
  function drawAnimals(a) {
    clearHerds(); const ev = core.wild.event; if (!ev) return; const herd = herdOf(ev.kind, ev.rare);
    for (const v of core.wild.list) if (v.active) { const m = herd[v.id]; m.object.visible = true; v.model = m; let dh = v.h - v.ph; if (dh > Math.PI) dh -= 2 * Math.PI; else if (dh < -Math.PI) dh += 2 * Math.PI; m.object.position.set(v.px + (v.x - v.px) * a, v.y, v.pz + (v.z - v.pz) * a); m.object.rotation.y = v.ph + dh * a; m.object.scale.setScalar(v.scale); }
  }

  // The garage: the vehicle rolls on and the camera goes ahead of it, drifting from one edge of the road to the other (never
  // off it, where walls and trees are), leaving room for the board beside or below
  let sway = 0;
  function parade(dt) {
    sway += dt * 0.3; const tall = camera.aspect < 1, ahead = p.len * 1.05 + (tall ? 5.2 : 3.2), w = route.halfWidthAt(p.s + ahead) - 0.7, c = route.pointAt(Math.min(p.s + ahead, route.length - 1), w * Math.cos(sway)), y = p.y + p.hgt * 0.5;
    const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz) || 1, side = tall ? 0 : d * 0.32 * Math.min(1.3, camera.aspect / 1.7); camera.fov = 46; camera.position.set(c.x, c.y + 1.1 + p.hgt * 0.45, c.z); camera.up.set(0, 1, 0);
    camera.lookAt(p.x - dz / d * side, y - (tall ? d * 0.3 : 0), p.z + dx / d * side); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  }
  return {
    core, // for tests and debugging
    /** Replays: recorded poses on the stage, while the simulation stands still. me and cars are driven like the real ones, beasts = wildlife */
    play(me, cars, beasts, dt) {
      const put = (o, v) => { o.position.set(v.x, v.y, v.z); o.rotation.set(-v.pitch, v.heading, v.roll, 'YXZ'); }; put(model.object, me); model.update(dt, me); for (const v of pool) if (v.model) v.model.object.visible = false; clearHerds();
      for (const v of cars) if (v.active && v.model) { v.model.object.visible = true; v.model.vary?.(v.look); put(v.model.object, v); v.model.update(dt, v); }
      for (const v of beasts) { const m = herdOf(v.species, v.rare ? RARE[v.species] : null)[v.id]; if (!m) continue; v.model = m; m.object.visible = true; m.object.position.set(v.x, v.y, v.z); m.object.rotation.y = v.heading; m.object.scale.setScalar(v.scale); m.update(dt, v, camera.position); }
    },
    step(dt) { if (!polled) { input.poll(); polled = true; } core.step(dt); },
    update(dt, alpha) {
      if (!polled) input.poll(); polled = false; if (st.replay) { wasFree = true; return; } // the pad must work while paused too
      drawPose(alpha); model.update(dt, p); for (const v of st.traffic) if (v.model?.object.visible) v.model.update(dt, v); for (const v of core.wild.list) if (v.active && v.model) v.model.update(dt, v, camera.position);
      if (!st.freeCam) {
        if (jumps !== core.jumps || wasFree) { if (st.mode !== 'menu') view.snap(); jumps = core.jumps; wasFree = false; }
        st.aspect = camera.aspect; p.cab = st.cameraMode === 'cab' && st.mode !== 'menu' && st.mode !== 'finished'; // models may hide the rider's head
        if (view.update(p, dt, model.anchors.cab) || (st.mode === 'menu' && p.s > route.finishS - 40)) { place = (place + 1) % SCENIC.length; core.reset({ s: SCENIC[place], vehicle: p.kind, auto: true, speed: 7 }); jumps = core.jumps; view.recut(); drawPose(1); view.update(p, 0, model.anchors.cab); }
        const c = view.cam; camera.position.set(c.x, c.y, c.z); camera.rotation.set(c.pitch, c.h + Math.PI, c.roll, 'YXZ');
        if (Math.abs(camera.fov - c.fov) > 0.01) { camera.fov = c.fov; camera.updateProjectionMatrix(); } camera.updateMatrixWorld();
        if (st.garage && st.mode === 'menu') parade(dt);
      } else wasFree = true;
      const e = camera.matrixWorld.elements, n = Math.hypot(e[8], e[10]) || 1; eyes.x = camera.position.x; eyes.y = camera.position.y; eyes.z = camera.position.z; eyes.fx = -e[8] / n; eyes.fz = -e[10] / n;
    },
    reset(o) { const kind = o.vehicle || st.vehicle; showPlayer(kind); const menu = st.mode === 'menu' || st.mode === 'loading'; core.reset({ ...o, speed: o.speed ?? (o.auto ? 6 : 0) }); if (menu) view.recut(); view.snap(); },
    setVehicle(kind) { showPlayer(kind); core.setVehicle(kind); view.recut(); },
    setQuality(q) { if (!remix()) core.traffic.setCount(countFor(q), makeTraffic); },
    /** A race needs more vehicles than a small device usually has: build them while the players wait in the room */
    async raceReady() { for (let n = pool.length + 1; n <= RACE_TRAFFIC; n++) { core.traffic.setCount(n, makeTraffic); core.traffic.setCount(countFor(ctx.quality), makeTraffic); await new Promise((r) => setTimeout(r, 30)); } },
  };
}
