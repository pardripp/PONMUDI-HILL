// Watch the last ride again with film cameras, and make a short clip of it to send to friends.
// The run itself comes from ctx.modes.recorder.last; the traffic and animals around it from witness.js.
import * as THREE from 'three';
import { h } from '../ui/dom.js';
import { ICONS } from '../ui/icons.js';
import { PHONE } from '../core/device.js';
import { VEHICLES } from '../core/config.js';
import { clamp, damp, angDiff, lerp } from '../core/noise.js';
import { createWitness } from './witness.js';
import { createSight, carBetween } from './sight.js';
import { keep as store } from './photos.js';
import { placeAt } from './places.js';
import { createClip, canClip, CLIP } from './clip.js';
import { nameOf } from './album.js';

const CAMS = [['film', 'Film'], ['road', 'Roadside'], ['chase', 'Behind'], ['front', 'In front'], ['air', 'From the air']], REEL = ['road', 'chase', 'road', 'front', 'air'];
const PAUSE = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M7 5h3.500v14H7zM13.500 5H17v14h-3.500z" fill="currentColor"/></svg>';
const mmss = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

export function createReplay(ctx, viewer) {
  const { bus, state: st, camera, route, terrain, scene } = ctx, seen = createWitness(), sight = createSight(ctx), mine = ctx.progress.box('replay', { cam: 'film', shape: 'wide' });
  let on = false, track = null, tape = null, t = 0, playing = true, me = null, real = null, cut = null, shotT = 0, reel = 0, wheel = 0, clip = null, clipFor = 0, busy = false, hold = 0, rate = 1, hidden = 0, near = 1; const pose = {}, cars = [], beasts = [], stand = new Map(), eye = new THREE.Vector3(), aim = new THREE.Vector3(), q = {}, now = { h: 0, d: 0, x: 0, y: 0, z: 0 };

  // ------------------------------------------------------------ keeping the ride
  bus.on('cmd:start', () => { seen.start(); }); bus.on('finish', () => { if (st.mode === 'ride') seen.stop(); });
  const note = (kind, label) => { if (st.mode === 'ride') seen.mark(st.rideTime, kind, label); };
  bus.on('wild', (e) => note('wild', nameOf(e.kind, e.rare) || 'Animals')); bus.on('hit', (e) => { if ((e.force ?? 0) > 3) note('hit', 'Ouch'); }); bus.on('overtake', () => note('pass', 'Overtaking')); bus.on('collect', () => note('bowl', 'Manjadi bowl')); bus.on('viewpoint', (e) => note('view', e.name));
  const ready = () => { const r = ctx.modes?.recorder?.last; return !!r && r.duration > 3 && st.mode === 'finished'; };

  // ------------------------------------------------------------ controls on screen
  const button = (cls, icon, label, run) => h(`button.btn${cls}`, { type: 'button', 'aria-label': label, title: label, onclick: () => { bus.emit('ui:click'); run(); } }, icon);
  const play = button('.round.play', '', 'Pause', () => setPlay(!playing)), clock = h('span.rtime'), place = h('p.rplace', null, h('b'), h('span')), ticks = h('div.ticks', { 'aria-hidden': 'true' });
  const bar = h('input', { type: 'range', min: 0, max: 1, step: 0.05, 'aria-label': 'Place in the ride' }); bar.addEventListener('input', () => seek(+bar.value));
  const camText = h('b'), camBtn = h('button.btn.rcam', { type: 'button', onclick: () => { bus.emit('ui:click'); nextCam(); } }, ICONS.camera, h('span', null, h('small', null, 'Camera'), camText));
  const shapeText = h('b'), shapeBtn = h('button.btn.rcam', { type: 'button', onclick: () => { bus.emit('ui:click'); mine.data.shape = mine.data.shape === 'story' ? 'wide' : 'story'; mine.save(); paint(); cut = null; } }, ICONS.picture, h('span', null, h('small', null, 'Clip shape'), shapeText));
  const jump = button('.round.jump', ICONS.back, 'Next moment', () => { const L = tape?.moments || [], m = L.find((o) => o.t - 3.5 > t + 0.5) || L[0]; if (m) { seek(m.t - 3.5); say(m.label); } });
  const slowText = h('b'), slowBtn = h('button.btn.rcam.rslow', { type: 'button', onclick: () => { bus.emit('ui:click'); rate = rate === 1 ? 0.5 : rate === 0.5 ? 0.25 : 1; paint(); } }, ICONS.play, h('span', null, h('small', null, 'Speed'), slowText)), photoBtn = button('.round', ICONS.picture, 'Take a photo', () => { setPlay(false); bus.emit('cmd:photo'); });
  const clipText = h('span'), clipBtn = h('button.btn.go.rclip', { type: 'button', onclick: () => { bus.emit('ui:click'); if (clip) endClip(true); else startClip(); } }, h('i.dot'), clipText), told = h('p.phnote', { role: 'status' }), mask = h('div.finder.crop', { hidden: true });
  const el = h('section.replay', { 'aria-label': 'Replay', hidden: true }, mask, h('div.rtop', null, button('.round.leave', ICONS.close, 'Close the replay', () => leave()), place), told, h('div.rbar', null, h('div.rline', null, play, h('div.scrub', null, ticks, bar), clock, jump, photoBtn), h('div.rtools', null, camBtn, slowBtn, shapeBtn, clipBtn)));
  let toldT = null; const say = (x) => { told.textContent = x; told.classList.toggle('on', !!x); clearTimeout(toldT); toldT = setTimeout(() => told.classList.remove('on'), 2600); };
  function paint() {
    camText.textContent = CAMS.find((c) => c[0] === mine.data.cam)?.[1] || 'Film'; const story = mine.data.shape === 'story'; slowText.textContent = rate === 1 ? 'Normal' : rate === 0.5 ? 'Half' : 'Quarter'; shapeText.textContent = story ? 'Story' : 'Wide'; play.innerHTML = playing ? PAUSE : ICONS.play; play.setAttribute('aria-label', playing ? 'Pause' : 'Play'); play.title = playing ? 'Pause' : 'Play';
    clipText.textContent = clip ? 'Stop' : `Make a ${CLIP} s clip`; clipBtn.classList.toggle('rec', !!clip); clipBtn.hidden = shapeBtn.hidden = !canClip(); el.classList.toggle('filming', !!clip); for (const b of [play, bar, jump, shapeBtn, slowBtn, photoBtn]) b.disabled = !!clip; jump.hidden = !tape?.moments.length;
    const c = crop(); mask.hidden = !canClip() || (c.w > innerWidth - 2 && c.h > innerHeight - 2); mask.style.cssText = `left:${c.x}px;top:${c.y}px;width:${c.w}px;height:${c.h}px`;
  }
  /** The part of the screen that goes into the clip */
  function crop() { const a = mine.data.shape === 'story' ? 9 / 16 : 16 / 9, W = innerWidth, H = innerHeight, w = Math.min(W, H * a), hh = w / a; return { x: (W - w) / 2, y: (H - hh) / 2, w, h: hh }; }
  function setPlay(v) { playing = v; if (v && t >= track.duration - 0.05) seek(0); paint(); }
  function seek(x) { t = clamp(x, 0, track.duration); cut = null; hold = 0; me.fresh = true; }
  function nextCam() { mine.data.cam = CAMS[(CAMS.findIndex((c) => c[0] === mine.data.cam) + 1) % CAMS.length][0]; mine.save(); cut = null; paint(); }

  // ------------------------------------------------------------ cameras
  const ground = (x, z) => terrain.height(x, z), big = () => me.len > 6, way = () => (track.dir < 0 ? -1 : 1);
  /** A spot beside the road ahead, where the vehicle stays in view as it comes past */
  function roadside() {
    const v = Math.max(4, me.speed), ahead = clamp(v * 2.4, 14, 42); let best = null, low = Infinity; sight.gather(me.x, me.z, 60);
    for (const k of [1, 0.7, 1.35]) for (const side of [1, -1]) for (const up of [1.5, 3]) {
      const s = clamp(me.s + way() * ahead * k, 4, route.length - 4), off = side * (route.halfWidthAt(s) + 1.1); route.pointAt(s, off, q); const c = { x: q.x, y: Math.max(q.y, ground(q.x, q.z)) + up, z: q.z }; let bad = up > 2 ? 0.6 : 0;
      for (const d of [0, 0.35, 0.7, 1, 1.25]) { track.at(Math.min(track.duration, t + ahead * k / v * d), pose); const to = { x: pose.x, y: pose.y + me.hgt * 0.6, z: pose.z }, then = []; bad += sight.blocked(c, to); tape?.at(Math.min(tape.duration, t + ahead * k / v * d), (id, o) => { const src = real.traffic.find((x) => x.id === id); if (src) then.push({ ...o, active: true, hl: src.hl, hw: src.hw }); }, () => {}); if (carBetween(c, to, then)) bad += d ? 2.5 : 6; } if (bad < low) { low = bad; best = { ...c, s }; }
    }
    best.bad = low; return best;
  }
  function newShot() { const want = mine.data.cam === 'film' ? REEL[reel++ % REEL.length] : mine.data.cam; cut = { kind: want, age: 0 }; if (want === 'road') { Object.assign(cut, roadside()); if (cut.bad >= 6 && mine.data.cam === 'film') cut.kind = 'air'; } now.h = me.heading; now.first = true; hidden = 0; }
  function shoot(dt) {
    const film = mine.data.cam === 'film', tall = mine.data.shape === 'story' && canClip(); if (!cut) newShot(); cut.age += dt; let d = Math.hypot(cut.x - me.x, cut.z - me.z);
    if (cut.kind === 'road' && ((me.s - cut.s) * way() > 26 || d > 75 || cut.age > 9) || film && cut.kind !== 'road' && cut.age > 5.5) { newShot(); d = Math.hypot(cut.x - me.x, cut.z - me.z); }
    now.h = now.first ? me.heading : now.h + angDiff(me.heading, now.h) * (1 - Math.exp(-3.2 * dt)); const first = now.first; now.first = false; const L = me.len, H = me.hgt, body = { x: me.x, y: me.y + H * 0.6, z: me.z }; const S = Math.sin(now.h), C = Math.cos(now.h), wide = tall ? 1.35 : 1; let fov = 50; aim.set(me.x, me.y + H * 0.55, me.z);
    if (cut.kind === 'road') { eye.set(cut.x, cut.y, cut.z); fov = clamp(2 * Math.atan((H * 0.9 + L * 0.34) * wide / Math.max(3, d)) * 57.3, 16, 62); }
    else if (cut.kind === 'chase') { const b = (L * 0.5 + 4.2 * near) * wide; eye.set(me.x - S * b - C * 1.1, me.y + H * 0.55 + 0.7, me.z - C * b + S * 1.1); aim.x += S * 5; aim.z += C * 5; fov = 56; }
    else if (cut.kind === 'front') { const b = (L * 0.5 + 4.6 * near) * wide, side = 2.1; eye.set(me.x + S * b + C * side, me.y + H * 0.4 + 0.3, me.z + C * b - S * side); fov = 48; }
    else { const a = now.h + 2.6 + cut.age * 0.12, r = (L + 13) * wide; eye.set(me.x + Math.sin(a) * r, me.y + 10.5 + L * 0.5, me.z + Math.cos(a) * r); fov = 46; }
    // another vehicle in the way: a fixed camera creeps closer, a roadside one or the film cuts to another shot
    const shut = carBetween(eye, body, cars), ride = cut.kind === 'chase' || cut.kind === 'front'; if (ride) near = first && shut ? 0.35 : damp(near, shut ? 0.3 : 1, shut ? 6 : 0.5, dt); hidden = shut ? hidden + dt : 0; if (hidden > 0.25 && cut.age > 0.5 && (film || cut.kind === 'road')) { newShot(); near = 1; }
    eye.y = Math.max(eye.y, ground(eye.x, eye.z) + 0.5); const k = first ? 1 : 1 - Math.exp(-(cut.kind === 'road' ? 7 : 12) * dt); now.x = lerp(now.x, aim.x, k); now.y = lerp(now.y, aim.y, k); now.z = lerp(now.z, aim.z, k); now.f = first ? fov : damp(now.f, fov, 4, dt);
    if (first) { now.ex = 0; } camera.position.copy(eye); camera.up.set(0, 1, 0); camera.lookAt(now.x, now.y, now.z); camera.aspect = innerWidth / innerHeight; const c = crop(); // the clip keeps its own field of view, whatever the shape of the screen
    camera.fov = canClip() ? 2 * Math.atan(Math.tan(now.f / 114.6) * innerHeight / c.h * (tall ? 1.25 : 1)) * 57.296 : now.f; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  }

  // ------------------------------------------------------------ everyone back in their places
  function show(dt) {
    const was = me.speed, h0 = me.heading; track.at(t, pose); Object.assign(me, pose); const c = VEHICLES[track.vehicle]; if (me.fresh) { me.fresh = false; me.accLon = me.accLat = 0; } else if (dt > 0) { const k = 1 - Math.exp(-6 * dt); me.accLon += (clamp((me.speed - was) / dt, -9, 9) - me.accLon) * k; me.accLat += (clamp(me.speed * angDiff(me.heading, h0) / dt, -9, 9) - me.accLat) * k; }
    wheel += me.speed * dt / (c.wheelR || 0.35); me.wheelAngle = wheel; const f = Math.min(0.999, Math.abs(me.speed) / c.vmax) * 5; me.gear = 1 + Math.floor(f); me.rpm = 0.25 + 0.6 * (f % 1);
    for (const o of cars) o.active = false; beasts.length = 0;
    tape?.at(t, (id, o) => { let v = stand.get(id); if (!v) { const src = real.traffic.find((x) => x.id === id); if (!src) return; stand.set(id, v = Object.create(src)); v.wheelAngle = 0; v.horn = false; v.crashed = false; cars.push(v); } Object.assign(v, o); v.active = true; v.wheelAngle += v.speed * dt / 0.4; }, (id, o) => { o.id = id; o.active = true; beasts.push(o); });
    ctx.sim.play(me, cars, beasts, dt);
  }

  // ------------------------------------------------------------ the clip
  async function startClip() {
    if (clip || busy) return; if (t > track.duration - 2) seek(Math.max(0, track.duration - CLIP * rate)); const story = mine.data.shape === 'story';
    try { clip = await createClip({ canvas: ctx.renderer.domElement, story, sound: ctx.audio?.tap?.() }); } catch (e) { console.warn('[clip]', e); say('This device cannot make clips'); return; }
    clipFor = 0; playing = true; cut = null; paint();
  }
  async function endClip(keep) {
    if (!clip || busy) return; const c = clip; busy = true; clipText.textContent = 'Finishing'; let blob = null; try { blob = await c.stop(); } catch (e) { console.warn('[clip]', e); } clip = null; busy = false; if (!on) return; playing = false; paint(); if (!keep) return; if (!blob?.size) return say('That clip did not work. Try again');
    const p = placeAt(me.s), shot = { id: `c${Date.now().toString(36)}`, at: Date.now(), blob, clip: true, place: p.name, line: `${VEHICLES[track.vehicle].label} · ${p.line}`, kinds: [], stars: 0, thumb: await c.thumb() }; const kept = !!shot.thumb && await store(shot); if (on) viewer.show(shot, { kept, fresh: true });
  }

  // ------------------------------------------------------------ in and out
  function enter() {
    if (on || st.photo || !ready()) return false; track = ctx.modes.recorder.last; tape = seen.last; on = true; st.replay = true; st.freeCam = true; real = { player: st.player, traffic: st.traffic, animals: st.animals, cab: st.player.cab };
    me = Object.create(real.player); Object.assign(me, { kind: track.vehicle, cab: false, slip: 0, bump: 0, accLon: 0, accLat: 0, airborne: false, surface: 'road', fresh: true }); stand.clear(); cars.length = 0; rate = 1; near = 1; st.player = me; st.traffic = cars; st.animals = beasts; wheel = 0; reel = 0;
    bar.max = track.duration; ticks.replaceChildren(...(tape?.moments || []).map((m) => h(`i.${m.kind}`, { style: `left:${m.t / track.duration * 100}%` }))); document.getElementById('ui').dataset.replay = ''; el.hidden = false; seek(0); playing = true; paint(); bus.emit('replay', { on: true }); play.focus({ preventScroll: true }); return true;
  }
  function leave() {
    if (!on) return; on = false; clip?.cancel(); clip = null; viewer.hide(); st.replay = false; st.freeCam = false; st.player = real.player; st.traffic = real.traffic; st.animals = real.animals; real = null; track = tape = me = null; camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); el.hidden = true; delete document.getElementById('ui').dataset.replay; bus.emit('replay', { on: false }); document.querySelector('#ui .board .btn.go')?.focus({ preventScroll: true });
  }
  bus.on('cmd:replay', enter); bus.on('cmd:replay:back', () => (viewer.open ? viewer.hide() : leave())); bus.on('mode', () => leave()); bus.on('resize', () => { if (on) paint(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && on) { if (clip) endClip(false); playing = false; paint(); } });
  addEventListener('keydown', (e) => {
    if (on) wake(); if (!on || st.photo || e.ctrlKey || e.metaKey || e.altKey || e.code === 'F11' || e.code === 'KeyM') return; e.stopImmediatePropagation(); if (viewer.key(e)) return;
    if (e.code === 'Escape') { e.preventDefault(); leave(); } else if (e.code === 'KeyC') nextCam(); else if (e.code === 'Space' && !e.target.closest?.('.replay button')) { e.preventDefault(); if (!clip) setPlay(!playing); } else if (/^Arrow(Left|Right)$/.test(e.code) && !clip) { e.preventDefault(); seek(t + (e.code === 'ArrowLeft' ? -5 : 5)); }
    else if (e.code === 'Tab') { const f = [...(viewer.open ? viewer.el : el).querySelectorAll('button, input')].filter((x) => !x.disabled && x.offsetParent), i = f.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === f.length - 1 || i < 0) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0]?.focus(); } }
  }, true);

  // While it plays the buttons fade away; any touch, move or key brings them back
  let calm = 0; const wake = () => { calm = 0; el.classList.remove('quiet'); }; for (const n of ['pointermove', 'pointerdown', 'focusin']) el.addEventListener(n, wake);
  let lineT = 0;
  return {
    el, enter, leave, ready, seek, get on() { return on; }, get t() { return t; }, witness: seen,
    update(dt) {
      if (st.mode === 'ride' && !st.photo) seen.see(st.rideTime, st.player, st.traffic, st.animals, !!ctx.sim.core?.wild.event?.rare); if (!on) return;
      const real1 = playing && !viewer.open && !st.photo ? Math.min(dt, 0.1) : 0, d = real1 * rate; if (clip) clipFor += real1; t = Math.min(track.duration, t + d); if (d && t >= track.duration) { if (clip) endClip(true); else if ((hold += d) > 0.3) { playing = false; paint(); } }
      if (!playing || clip || viewer.open) wake(); else if ((calm += dt) > 3.2) el.classList.add('quiet');
      show(d); if (!st.photo) shoot(d); bar.value = t; bar.style.setProperty('--fill', `${t / track.duration * 100}%`);
      if ((lineT -= dt) <= 0) { lineT = 0.25; const p = placeAt(me.s); place.firstChild.textContent = p.name; place.lastChild.textContent = p.line; clock.textContent = `${mmss(t)} / ${mmss(track.duration)}`; if (clip && !busy) clipText.textContent = `Stop (${Math.max(0, Math.ceil(CLIP - clipFor))})`; }
    },
    /** Right after the picture is drawn: the only moment it can be copied */
    drawn() { if (!clip || busy) return; const p = placeAt(me.s), c = crop(); clip.frame(c, { title: p.name, line: `${VEHICLES[track.vehicle].label} · ${p.line}` }); if (clipFor >= CLIP) endClip(true); },
  };
}
