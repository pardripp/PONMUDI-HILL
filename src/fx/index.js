// Effects: decides what should be in the air this moment. The five systems it feeds only know how to draw.
// Everything is sized in metres and driven by dt, so pausing the game freezes smoke, rain and leaves in place.
import * as THREE from 'three';
import { VEHICLES, TRAFFIC_KINDS } from '../core/config.js';
import { zoneAt } from '../core/route.js';
import { clamp, lerp, smoothstep, damp } from '../core/noise.js';
import { createLight } from './light.js';
import { createParticles } from './particles.js';
import { createSparks, createRain } from './streaks.js';
import { createLeaves, createBirds } from './nature.js';
import { createSkids } from './skids.js';
import { createRoadLife, SMOKY } from './road.js';
import { createAir } from './air.js';
import { createFlutter } from './flutter.js';
import { river } from '../core/river.js';

const LAND = { dirt: [0.50, 0.29, 0.18], grass: [0.42, 0.38, 0.24] }; // laterite dust, dry grass and soil
const LEAFY = { forest: 1, river: 0.55, tea: 0.12, village: 0.15, pine: 0.35 };
const rand = (a, b) => a + Math.random() * (b - a);

/** Crowns of the trees in flower near the road: [x, y, z, colour] */
function blossom(W) { const out = []; for (const k of ['broadA', 'broadB']) { const T = W?.trees[k]; if (T) for (let i = 0; i < T.n; i++) if (T.f[i * 4] > 1.5 && W.G.roadDistance(T.m[i * 16 + 12], T.m[i * 16 + 14]) < 40) out.push([T.m[i * 16 + 12], T.m[i * 16 + 13] + 5.5 * T.m[i * 16 + 5], T.m[i * 16 + 14], T.f[i * 4]]); } return out; }

export async function create(ctx) {
  const { scene, camera, route, terrain, state, bus } = ctx, light = createLight(ctx);
  const puffs = createParticles(light), sparks = createSparks(light), rain = createRain(light), leaves = createLeaves(light, terrain, blossom(ctx.nature?.plan)), air = createAir(light), flutter = createFlutter(ctx, light), birds = createBirds(light, terrain), skids = createSkids(light, route);
  const group = new THREE.Group(); group.name = 'fx'; group.add(skids.mesh, birds.mesh, leaves.mesh, air.mesh, flutter.mesh, puffs.mesh, rain.mesh, sparks.mesh); scene.add(group);
  let k = 1, time = 0, loadSlow = 0, wasGear = 1, shiftPuff = 0; const debt = { ex: 0, fire: 0, dust: 0, spray: 0, skid: 0, wisp: 0, splash: 0, river: 0, stir: 0, haze: 0 }, wind = { x: 0.7, z: 0.3 }, v3 = new THREE.Vector3(), o = {};
  function setQuality(q) { k = q.particles; puffs.setCapacity(k); rain.setCount(k); leaves.setCount(k); air.setCount(k); flutter.setCount(k); }
  setQuality(ctx.quality);

  /** How many to emit this frame at `rate` per second */
  const due = (name, rate, dt) => { debt[name] = Math.min(debt[name] + rate * k * dt, 12); const n = Math.floor(debt[name]); debt[name] -= n; return n; };
  const put = (x, y, z, vx, vy, vz, size, grow, c, alpha, life, ground, drag, rise, spin) => { o.x = x; o.y = y; o.z = z; o.vx = vx; o.vy = vy; o.vz = vz; o.size = size; o.grow = grow; o.r = c[0]; o.g = c[1]; o.b = c[2]; o.alpha = alpha; o.life = life; o.ground = ground; o.drag = drag; o.rise = rise; o.spin = spin; puffs.add(o); };
  const DIESEL = [0.085, 0.08, 0.075], PETROL = [0.62, 0.65, 0.7], RUBBER = [0.72, 0.72, 0.72], WATER = [0.92, 0.95, 0.98], DROP = [1.5, 1.55, 1.6], MIST = [1.16, 1.17, 1.18], STONE = [0.4, 0.37, 0.33];

  function exhaust(p, dt, fx, fz) {
    const model = p.model, spots = model?.anchors?.exhaust; if (!spots?.length) return; const bus_ = SMOKY[p.kind] >= 0.9, soot = SMOKY[p.kind] || 0, v = Math.abs(p.speed);
    // Smoke comes with a change in load: opening the throttle, or catching the next gear. Steady driving is nearly clean.
    const rising = clamp((p.throttle - loadSlow) * 1.6, 0, 1); loadSlow = damp(loadSlow, p.throttle, bus_ ? 1.1 : 2.4, dt); if (p.gear !== wasGear) { if (p.gear > wasGear) shiftPuff = 1; wasGear = p.gear; } shiftPuff = Math.max(0, shiftPuff - dt * 2.2);
    const work = Math.max(rising, shiftPuff * p.throttle * 0.8), rate = bus_ ? 5 + 26 * work : 4 + 10 * work, a = bus_ ? lerp(0.05, 0.34, work) : lerp(0.035, 0.1 + 0.14 * soot, work), c = soot > 0.4 && work > 0.25 ? DIESEL : bus_ ? DIESEL : PETROL;
    for (let n = due('ex', rate * (v > 12 && work < 0.05 ? 0.4 : 1), dt); n > 0; n--) for (const e of spots) {
      v3.copy(e); model.object.localToWorld(v3); const back = bus_ ? rand(1.2, 2.4) : rand(0.8, 1.5), side = rand(-0.25, 0.25);
      put(v3.x, v3.y, v3.z, fx * (p.speed * 0.55 - back) + fz * side + wind.x * 0.4, rand(0.05, 0.3), fz * (p.speed * 0.55 - back) - fx * side + wind.z * 0.4, (bus_ ? 0.1 : 0.045) * rand(0.8, 1.2), (bus_ ? 0.55 : 0.28) * rand(0.8, 1.3), c, a * rand(0.7, 1.1), rand(0.8, 1.5) * (bus_ ? 1.25 : 0.8), p.y, 1.9, 0.28, 1.2);
    }
  }

  const roadLife = createRoadLife({ state, route, put, sparks, v3 });

  /** Boost: short orange licks from the pipe that turn to grey */
  const FLAME = [2.6, 1.05, 0.28];
  function flames(p, dt, fx, fz) {
    const model = p.model, spots = model?.anchors?.exhaust; if (!p.boosting || !spots?.length) return; const big = p.kind === 'ksrtc' ? 1.6 : 1;
    for (let n = due('fire', 46, dt); n > 0; n--) for (const e of spots) { v3.copy(e); model.object.localToWorld(v3); const b = rand(2.5, 5); put(v3.x - fx * 0.05, v3.y, v3.z - fz * 0.05, fx * (p.speed - b) + rand(-0.2, 0.2), rand(-0.05, 0.3), fz * (p.speed - b) + rand(-0.2, 0.2), 0.06 * big * rand(0.7, 1.3), 0.5 * big, FLAME, rand(0.35, 0.7), rand(0.1, 0.22), p.y - 1, 1, 0.4, 2); }
  }

  /** Whatever the wheels of one vehicle throw up */
  function wheels(p, len, wid, bike, dt, mine, fx, fz) {
    const v = Math.abs(p.speed), dir = Math.sign(p.speed) || 1, wet = state.env.wet, rx = -fz, rz = fx, rear = -len * 0.3 * dir;
    const at = (f) => { const s = bike ? 0 : (Math.random() < 0.5 ? 1 : -1) * wid * 0.4; v3.set(p.x + fx * f + rx * s, p.y, p.z + fz * f + rz * s); return v3; };
    if (mine && p.surface !== 'road' && v > 1.5) { const c = LAND[p.surface] || LAND.dirt, dry = 1 - 0.55 * wet;
      for (let n = due('dust', (bike ? 26 : 38) * Math.min(1, v / 9) * dry, dt); n > 0; n--) { at(rear + rand(-0.6, 0.6)); const w = bike ? 0.75 : 1; put(v3.x + rand(-0.15, 0.15), p.y + 0.08, v3.z + rand(-0.15, 0.15), fx * p.speed * 0.3 + rand(-0.6, 0.6), rand(0.2, 0.9), fz * p.speed * 0.3 + rand(-0.6, 0.6), 0.22 * w, rand(0.8, 1.35) * w, c, rand(0.1, 0.2) * dry * Math.min(1, v / 6), rand(0.9, 1.9), p.y - 0.02, 2, 0.05); } }
    const water = mine && p.surface !== 'road' ? 0 : smoothstep(0.45, 0.95, wet) * smoothstep(5, 15, v);
    if (water > 0.02) for (let n = mine ? due('spray', (bike ? 22 : 52) * water, dt) : (Math.random() < 16 * k * water * dt ? 1 : 0); n > 0; n--) { at(rear); put(v3.x, p.y + rand(0.05, 0.16), v3.z, fx * p.speed * rand(0.45, 0.7) + rand(-0.5, 0.5), rand(0.35, 1.1), fz * p.speed * rand(0.45, 0.7) + rand(-0.5, 0.5), (bike ? 0.12 : 0.24) * rand(0.8, 1.2), (bike ? 0.7 : 1.25) * rand(0.7, 1.2), WATER, rand(0.05, 0.1) * water, rand(0.45, 0.85), p.y - 0.02, 2.4, -0.5); }
    if (!mine) return;
    const slide = p.airborne || p.surface !== 'road' ? 0 : smoothstep(0.4, 0.9, p.slip) * smoothstep(1.5, 4, v), smoke = slide * (1 - 0.8 * wet);
    if (smoke > 0.03) for (let n = due('skid', (bike ? 16 : 34) * smoke, dt); n > 0; n--) { at(rear + rand(-0.4, 0.4)); put(v3.x, p.y + 0.06, v3.z, fx * p.speed * 0.25 + rand(-0.4, 0.4), rand(0.15, 0.5), fz * p.speed * 0.25 + rand(-0.4, 0.4), 0.13, rand(0.8, 1.3), RUBBER, rand(0.1, 0.19) * smoke, rand(0.9, 1.6), p.y - 0.02, 2.2, 0.35); }
    const axles = bike ? [rear] : [rear, -rear]; for (let w = 0; w < 4; w++) { const f = axles[w >> 1], used = bike ? w === 0 : true; if (used && slide > 0.05) { const s = bike ? 0 : (w % 2 ? 1 : -1) * wid * 0.4; skids.draw(w, p.x + fx * f + rx * s, p.z + fz * f + rz * s, bike ? 0.045 : 0.13, slide * (1 - 0.5 * wet), light.shared.uTime.value, p.s); } else skids.lift(w); }
  }

  /** Slow rags of cloud dragging across the road and the slopes beside it */
  function mist(p, dt) {
    const m = state.env.mist; if (m < 0.12) return; for (let n = due('wisp', 1.15 * smoothstep(0.1, 0.6, m), dt); n > 0; n--) {
      const s = clamp(p.s + rand(6, 75), 0, route.length), q = route.pointAt(s, rand(-26, 26)), y = Math.max(q.y - 2, terrain.height(q.x, q.z)), size = rand(4, 9); put(q.x, y + size * rand(0.35, 0.7), q.z, wind.x * 1.3, 0.05, wind.z * 1.3, size, rand(0.15, 0.45), MIST, rand(0.14, 0.26) * m, rand(8, 13), y, 0.02, 0, 0.08);
    }
  }

  /** Drops bursting on the road and the verge near the eye */
  function splashes(p, e, dt) {
    const rain = state.env.rain; if (rain < 0.05) return; const hw = route.halfWidthAt(p.s), dir = Math.sin(p.heading) * -e[8] + Math.cos(p.heading) * -e[10] < 0 ? -1 : 1;
    for (let n = due('splash', 330 * Math.min(1, rain * 1.3), dt); n > 0; n--) { const s = clamp(p.s + dir * rand(-3, 17), 0, route.length), q = route.pointAt(s, rand(-hw - 1, hw + 1), v3), a = rand(0, 6.283), w = rand(0.1, 0.5); put(q.x, q.y + 0.015, q.z, Math.cos(a) * w, rand(0.5, 1.1), Math.sin(a) * w, 0.022, rand(0.14, 0.3), DROP, rand(0.55, 0.95), rand(0.12, 0.22), q.y - 0.03, 1.5, -5, 0); }
  }
  /** Fine spray hanging over the rapids of the Kallar */
  const RAPIDS = [-34, -22, 19, 31, 46];
  function riverMist(p, dt) { if (Math.abs(p.s - route.river.s) > 90) return; for (let n = due('river', 3.2, dt); n > 0; n--) { const q = river.pointAt(RAPIDS[Math.random() * RAPIDS.length | 0] + rand(-4, 4)); put(q.x + rand(-4, 4), q.y + 0.15, q.z + rand(-4, 4), wind.x * 0.5, rand(0.15, 0.4), wind.z * 0.5, rand(0.3, 0.6), rand(0.25, 0.5), MIST, rand(0.05, 0.11), rand(2.5, 4.5), q.y, 0.4, 0.02, 0.3); } }
  /** The draught of a passing vehicle picks up what lies at the edge of the road */
  function stirred(v, len, dt, leafy) { const sp = Math.abs(v.speed || 0); if (sp < 7 || leafy < 0.1 || state.env.wet > 0.9) return; for (let n = due('stir', leafy * (sp - 5) * (len > 5 ? 1.3 : 0.6), dt); n > 0; n--) { const side = Math.random() < 0.5 ? -1 : 1, s = clamp(v.s - Math.sign(v.speed) * len * 0.4, 0, route.length), q = route.pointAt(s, side * (route.halfWidthAt(s) + rand(0.1, 0.9)), v3); leaves.stir(q.x, q.z, 1, Math.sin(v.heading) * sp * 0.3, Math.cos(v.heading) * sp * 0.3); } }
  /** Dusty weather: thin veils of laterite dust that roll over the road */
  function dustVeil(p, dt) { const d = (state.env.dust || 0) * (1 - state.env.wet * 0.5); if (d < 0.05) return; for (let n = due('haze', 2.2 * d, dt); n > 0; n--) { const s = clamp(p.s + rand(4, 45), 0, route.length), q = route.pointAt(s, rand(-9, 9), v3), y = Math.max(q.y, terrain.height(q.x, q.z)); put(q.x, y + 0.2, q.z, wind.x * 1.8, 0.08, wind.z * 1.8, rand(0.5, 1.1), rand(0.3, 0.7), LAND.dirt, rand(0.05, 0.10) * d, rand(3, 6), y, 0.15, 0.01, 0.3); } }

  bus.on('hit', (h) => {
    if (!Number.isFinite(h.x)) return; const p = state.player, power = clamp((h.force ?? 3) / 9, 0.1, 1), fx = Math.sin(p.heading), fz = Math.cos(p.heading), v = p.speed;
    if (h.with !== 'ground') sparks.burst(h.x, h.y, h.z, fx * v * 0.7, 0.4, fz * v * 0.7, Math.round((h.with === 'barrier' ? 26 : 12) * power * Math.max(0.5, k)), p.y);
    for (let i = 0; i < 7 * power * k; i++) put(h.x + rand(-0.2, 0.2), h.y - 0.25, h.z + rand(-0.2, 0.2), fx * v * 0.2 + rand(-0.8, 0.8), rand(0.2, 0.9), fz * v * 0.2 + rand(-0.8, 0.8), 0.12, rand(0.5, 1), h.with === 'ground' ? LAND.dirt : STONE, 0.17 * power, rand(0.6, 1.2), p.y, 2.4, 0.1);
  });
  // dust under every heavy step, and thrown up when an elephant trumpets
  const dust = (x, y, z, n, size, power) => { const dry = 1 - 0.85 * (state.env?.wet || 0); for (let i = 0; i < n * k; i++) { const a = rand(0, 6.283), r = rand(0.1, 0.35) * size; put(x + Math.cos(a) * r, y + 0.06, z + Math.sin(a) * r, Math.cos(a) * rand(0.3, 0.9) * power, rand(0.12, 0.45) * power, Math.sin(a) * rand(0.3, 0.9) * power, 0.16 * size, rand(0.6, 1.2) * size, LAND.dirt, rand(0.10, 0.22) * dry, rand(0.9, 1.8), y, 2.2, 0.25); } };
  bus.on('footfall', (e) => { const p = state.player; if (!p || Math.hypot(e.x - p.x, e.z - p.z) > 90) return; const s = e.scale, side = e.foot % 2 ? 0.40 : -0.40, along = e.foot < 2 ? 0.85 : -0.85, S = Math.sin(e.h), C = Math.cos(e.h), w = e.species === 'elephant' ? s : s * 0.6; dust(e.x + S * along * w + C * side * w, e.y, e.z + C * along * w - S * side * w, 5 * w, 0.7 * w, w); });
  bus.on('animal', (e) => { if (e.species === 'elephant') dust(e.x, e.y - 1, e.z, 18, 1.5, 1.5); });
  const clear = () => { puffs.clear(); sparks.clear(); for (let i = 0; i < 4; i++) skids.lift(i); };
  bus.on('mode', ({ mode, prev }) => { if (mode === 'menu' || (mode === 'countdown' && prev !== 'paused')) { clear(); skids.clear(); } }); bus.on('cmd:start', () => { clear(); skids.clear(); }); bus.on('respawn', clear); bus.on('vehicle', clear);

  return {
    setQuality, insects: flutter.list, stats: () => ({ puffs: puffs.count, visible: group.children.filter((c) => c.visible).map((c) => c.name) }),
    update(dt) {
      const p = state.player; light.update(dt); if (!p) return; time += dt; const env = state.env;
      wind.x = 0.7 + 0.5 * Math.sin(time * 0.23) + 0.2 * Math.sin(time * 0.71); wind.z = 0.35 + 0.5 * Math.sin(time * 0.17 + 2); { const w = env.wind || 1; wind.x *= w; wind.z *= w; }
      if (dt > 0) {
        const c = VEHICLES[p.kind] || VEHICLES.ksrtc, fx = Math.sin(p.heading), fz = Math.cos(p.heading);
        if (state.cameraMode !== 'cab' || state.mode === 'menu') exhaust(p, dt, fx, fz); wheels(p, c.len, c.wid, c.bike, dt, true, fx, fz);
        const e = camera.matrixWorld.elements; for (const t of state.traffic) { if (!t.active || Math.abs(t.speed) < 5 || env.wet < 0.5) continue; const dx = t.x - e[12], dz = t.z - e[14]; if (dx * dx + dz * dz < 3600) { const q = TRAFFIC_KINDS[t.kind] || t; wheels(t, q.len, q.wid, q.bike, dt, false, Math.sin(t.heading), Math.cos(t.heading)); } }
        roadLife(dt, e, k); mist(p, dt); splashes(p, e, dt); riverMist(p, dt); dustVeil(p, dt); stirred(p, c.len, dt, LEAFY[zoneAt(p.s)] || 0);
      }
      puffs.update(dt); sparks.update(dt); skids.update(light.shared.uTime.value);
      rain.update(dt, env.rain, camera, wind, state.cameraMode === 'cab' && p.kind === 'ksrtc' ? 4 : 0.8);
      leaves.update(dt, Math.min(1, (LEAFY[zoneAt(p.s)] || 0) * (env.wind || 1)) * (1 - 0.5 * env.rain), camera, wind, time); air.update(dt, zoneAt(p.s), env, wind, camera, ctx.renderer.domElement.height); flutter.update(dt, p, zoneAt(p.s), env, camera, time); birds.update(dt, p, time, 1 - env.mist);
    },
  };
}
