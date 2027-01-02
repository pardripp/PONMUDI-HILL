// Nature and places: forest, undergrowth, tea, buildings, landmarks, signs, people.
// Placement (pure, deterministic) is separate from drawing (scatter.js), so tests can check every copy without a browser.
import * as THREE from 'three';
import { loadTextures, foliageMaterial, impostorMaterial, surfaceMaterial, uniforms } from './materials.js';
import { Scatter } from './scatter.js';
import * as P from './plants.js';
import * as M from './floor-models.js';
import { F } from './layers.js';
import { plan } from './plan.js';
import { drawPlaces } from './places.js';
import { buildingLook } from './building-look.js';
import { person, placed, grazing } from './figures.js';
import { createCrowd } from './crowd.js';
import { leanPlaces } from './lean.js';
import { PEOPLE, loadPeople } from '../vehicles/people.js';
import { loadAnimals } from '../vehicles/animals.js';
import { PHONE } from '../core/device.js';

// Level-of-detail distances in metres on High; Medium and Low multiply them. Neighbouring levels overlap and cross-fade.
const REACH = { high: { near: 29, mid: 102, low: 1, grass: 1, foliage: 1 }, phone: { near: 15, mid: 62, low: 0.6, grass: 0.35, foliage: 0.55 }, medium: { near: 23, mid: 82, low: 0.75, grass: 0.55, foliage: 0.75 }, low: { near: 0, mid: 55, low: 0.5, grass: 0, foliage: 0.42 } };

export async function create(ctx) {
  const { scene, camera, terrain, renderer } = ctx, group = new THREE.Group(); group.name = 'nature'; group.matrixAutoUpdate = false;
  let last = performance.now(); const pause = async () => { if (performance.now() - last > 28) { await new Promise((r) => setTimeout(r)); last = performance.now(); } };
  const mark = ctx.test ? (t) => console.log(`[boot]   nature ${t} ${(performance.now() - T0).toFixed(0)}ms`) : () => {}, T0 = performance.now();
  const [tex, models, sizes] = await Promise.all([loadTextures(Math.min(ctx.quality.aniso || 4, renderer.capabilities.getMaxAnisotropy())), P.loadTrees(), fetch(new URL('../../assets/nature/impostors.json', import.meta.url)).then((r) => r.json())]); mark('assets');
  await Promise.all([loadPeople(), PHONE ? null : loadAnimals(ctx.quality?.name)]); person.live = PEOPLE.ready; placed.length = grazing.length = 0;
  const W = await plan(terrain, models, pause); mark('plan');

  const V4 = (a, b, c, d) => new THREE.Vector4(a, b, c, d), R = { near: V4(0, 0, 1, 1), mid: V4(0, 0, 1, 1), far: V4(0, 0, 1e5, 1e5), low0: V4(0, 0, 1, 1), low1: V4(0, 0, 1, 1), grass: V4(0, 0, 1, 1), tea0: V4(0, 0, 1, 1), tea1: V4(0, 0, 1, 1), tea2: V4(0, 0, 1, 1), rock1: V4(0, 0, 1, 1), floor: V4(-2, -1, 1, 1) };
  for (const k of ['near', 'low0', 'grass', 'tea0']) { R[k].x = -2; R[k].y = -1; }
  const mats = {}, mat = (k, opt) => mats[k + (opt?.flat ? '-flat' : '')] ||= foliageMaterial(tex.foliage, R[k], opt), lod = (geometry, k, cast = false, opt, cap) => ({ geometry, ...mat(k, opt), range: R[k], cast, cap });
  let full = true; const S = [], add = (name, items, lods, o) => { if (items.n) { const s = new Scatter(name, items, lods, { group, ...o }); S.push(s); return s; } };
  for (const k in W.trees) { const T = models[k]; add(k, W.trees[k], [{ ...lod(T.lods[0], 'near', true), shadow: T.lods[1] }, lod(T.lods[1], 'mid', true)], { chunk: 24, height: T.height }); await pause(); }
  add('far', W.far, [{ geometry: quad(), material: impostorMaterial(tex.impostors, R.far, sizes.map(([w, h]) => new THREE.Vector2(w, h))), range: R.far }], { chunk: 72, height: 22, receive: false }); await pause();
  add('fern', W.low.fern, [lod(P.fern(3), 'low0'), lod(P.fern(3, 1), 'low1')], { height: 1 });
  add('shrub', W.low.shrub, [lod(P.shrub(5, F.shrub), 'low0', true), lod(P.shrub(5, F.shrub, 1), 'low1')], { height: 1.5 });
  add('flower', W.low.flower, [lod(P.shrub(9, F.flower), 'low0', true), lod(P.shrub(9, F.flower, 1), 'low1')], { height: 1.5 });
  add('taro', W.low.taro, [lod(P.taro(7), 'low0')], { height: 1 }); add('creeper', W.low.creeper, [lod(P.creeper(2), 'low1')], { height: 1 });
  add('rock', W.low.rock, [lod(P.rock(4), 'low0', true), lod(P.rock(4, 1), 'rock1')], { height: 1.5 }); await pause();
  const grass = [add('grass', W.low.grass, [lod(P.grassPatch(1, { weeds: 4, h: 0.34 }), 'grass', false, { shrink: true })], { chunk: 24, height: 0.6 }), add('tall', W.low.tall, [lod(P.grassPatch(2, { tufts: 11, size: 0.75, h: 0.68 }), 'grass', false, { shrink: true })], { chunk: 24, height: 1 })];
  add('tea', W.tea, [lod(P.teaHedge(1), 'tea0', true), lod(P.teaHedge(1, 1), 'tea1'), lod(P.teaHedge(1, 2), 'tea2')], { chunk: 32, height: 1 }); await pause(); mark('meshes');

  // the forest floor and the verge
  const extra = [add('litter', W.floor.litter, [lod(M.litterMat(3), 'floor', false, { flat: true })], { chunk: 32, height: 0.3 }), add('pebble', W.floor.pebble, [lod(M.pebbles(6), 'low0')], { height: 0.3 }), add('wallweed', W.floor.wallweed, [lod(M.wallWeeds(4), 'low0')], { height: 0.3 })];
  add('wild', W.floor.wild, [lod(M.wildFlowers(8), 'floor')], { chunk: 32, height: 0.6 }); add('log', W.floor.log, [lod(M.fallenLog(2), 'low0', true), lod(M.fallenLog(2, 1), 'rock1')], { height: 1 });
  add('treefern', W.floor.treefern, [lod(M.treeFern(12), 'low0', true), lod(M.treeFern(12, 1), 'low1')], { height: 4 }); await pause();

  const places = await drawPlaces({ ctx, group, W, material: buildingLook(surfaceMaterial(tex.surface), tex.surface, ctx.world?.parts?.road?.material.userData.uniforms.gNoise.value), foliage: mat('low1'), pause }); mark('places'); const crowd = PEOPLE.ready ? createCrowd(ctx, placed, grazing) : null;
  leanPlaces(W.sites, group, ctx); for (const k of W.sites.cells.values()) k.forget(); scene.add(group);

  const leaves = new Set(); for (const k in mats) leaves.add(mats[k].material); group.traverse((o) => { if (o.material?.customProgramCacheKey?.() === 'nature-impostor') leaves.add(o.material); });
  function setQuality(q) {
    full = (q.detail ?? (q.name === 'low' ? 'light' : 'full')) === 'full'; for (const k in mats) { const m = mats[k].material; if (m.userData.relief && !!m.defines.RELIEF !== full) { if (full) m.defines.RELIEF = 1; else delete m.defines.RELIEF; m.needsUpdate = true; } }
    for (const k of ['terrain', 'water']) ctx.world?.parts?.[k]?.setDetail?.(full);
    const k = REACH[q.reach || q.name] || REACH.high, set = (v, a, b, w) => { if (a !== null) { v.x = a - w; v.y = a + w; } v.z = b - w; v.w = b + w; };
    if (k.near) set(R.near, null, k.near, 6); else R.near.set(-2, -1, -1, -0.5); set(R.mid, k.near || -9, k.mid, k.near ? 6 : 6); set(R.far, k.mid, 1e6, 6); R.mid.z = k.mid - 6; R.mid.w = k.mid + 6; if (!k.near) { R.mid.x = -2; R.mid.y = -1; }
    const L = k.low; set(R.low0, null, 26 * L, 4); set(R.low1, 26 * L, 120 * L, 4); R.low1.z = 95 * L; set(R.rock1, 26 * L, 320 * L, 4); set(R.tea0, null, 24 * L, 4); set(R.tea1, 24 * L, 82 * L, 4); set(R.tea2, 82 * L, 700 * L, 5);
    set(R.floor, null, 46 * L, 7);
    R.grass.z = 46 * (k.grass || 0.01); R.grass.w = 78 * (k.grass || 0.01); for (const g of grass) if (g) g.density = k.grass;
    for (const s of S) if (!grass.includes(s)) s.density = extra.includes(s) ? (q.name === 'low' ? 0 : k.foliage) : s.name === 'far' || W.trees[s.name] ? Math.min(1, k.foliage + 0.12) : s.name === 'tea' ? 1 : k.foliage;
    const soft = q.name !== 'low'; for (const m of leaves) if (m.alphaToCoverage !== soft) { m.alphaToCoverage = soft; m.needsUpdate = true; } // smooth leaf edges cost a little
    for (const s of S) s.shadows(!!q.shadows); places.setQuality(q); dirty = true;
  }
  const eye = new THREE.Vector3(1e9, 0, 0), dir = new THREE.Vector3(), d2 = new THREE.Vector3(), pv = new THREE.Matrix4(), fr = new THREE.Frustum(); let dirty = true, fov = 0, stir = 0;
  /** Refill the visible copies when the camera has moved 2.5 m or turned about 4 degrees */
  function refill() {
    camera.updateMatrixWorld(); camera.getWorldDirection(d2); uniforms.uEye.value.setFromMatrixPosition(camera.matrixWorld);
    if (!dirty && uniforms.uEye.value.distanceToSquared(eye) < 6 && d2.dot(dir) > 0.9975 && fov === camera.fov) return;
    eye.copy(uniforms.uEye.value); dir.copy(d2); fov = camera.fov; dirty = false; pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); fr.setFromProjectionMatrix(pv, camera.coordinateSystem); for (const s of S) s.update(eye, fr);
  }
  // soft patches under the logs and tree ferns (trunks and rocks are looked after in world/contact.js)
  ctx.bus?.on('ready', () => { const fix = ctx.world?.contact?.fix; if (fix) for (const [k, hw, hl] of [['log', 1.55, 0.22], ['treefern', 0.3, 0.3]]) { const { m, n } = W.floor[k]; for (let i = 0; i < n; i++) { const q = i * 16, sc = Math.hypot(m[q], m[q + 2]); fix(m[q + 12], terrain.height(m[q + 12], m[q + 14]), m[q + 14], Math.atan2(-m[q + 2], m[q]), hw * sc, hl * sc, 0.5, true); } } });
  setQuality(ctx.quality);
  const stats = () => { let calls = 0, tris = 0; const by = {}; group.traverse((o) => { if (!o.isMesh || !o.visible || !o.geometry.index) return; const c = o.isInstancedMesh ? o.count : 1, t = c * Math.min(o.geometry.index.count, o.geometry.drawRange.count) / 3; if (o.isInstancedMesh ? c : fr.intersectsObject(o)) { calls++; tris += t; by[o.name] = [c, Math.round(t)]; } }); return { calls, tris: Math.round(tris), by }; };
  /** The player's vehicle moves air: it builds up with speed and size, and dies down behind it */
  function wake(dt) {
    const p = ctx.state.player, U = uniforms.uPass.value; if (!p || !full) { U.w = 0; return; } const v = Math.abs(p.speed || 0); stir += (Math.min(1, v / 16) * (p.len > 5 ? 1 : 0.55) - stir) * (1 - Math.exp(-dt * 3));
    const back = (p.len || 2) * 0.3 * Math.sign(p.speed || 1); U.set(p.x - Math.sin(p.heading) * back, p.y, p.z - Math.cos(p.heading) * back, stir); uniforms.uPassV.value.set(Math.sin(p.heading), Math.cos(p.heading)).multiplyScalar(Math.sign(p.speed || 1));
  }
  return {
    update(dt) { uniforms.uTime.value += dt; wake(dt); uniforms.uNight.value = ctx.state.env.lamps || 0; uniforms.uWind.value = 0.85 + 0.5 * (ctx.state.env.rain || 0) + 0.55 * ((ctx.state.env.wind || 1) - 1); refill(); places.update(dt); crowd?.update(dt); }, setQuality, group, plan: W, stats, crowd };
}
function quad() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; }
