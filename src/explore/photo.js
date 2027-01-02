// Photo mode. The world stands still (state.photo), the player moves a free camera, and the shot is drawn again at full size,
// coloured, framed and put on the photo shelf. The live view shows exactly the part that will be saved.
import * as THREE from 'three';
import { h } from '../ui/dom.js';
import { ICONS } from '../ui/icons.js';
import { PHONE } from '../core/device.js';
import { clamp, damp } from '../core/noise.js';
import { FRAMES, loadFaces } from './frames.js';
import { LOOKS, cssOf, applyLook } from './looks.js';
import { judge } from './score.js';
import { placeAt } from './places.js';
import { RARE } from './rare.js';
import { keep } from './photos.js';
import { createSight, showing, carBetween } from './sight.js';
import { zoneAt } from '../core/route.js';
import { VIEWPOINTS } from './places.js';

const SHAPES = [{ id: 'wide', name: 'Wide', a: 16 / 9 }, { id: 'square', name: 'Square', a: 1 }, { id: 'story', name: 'Story', a: 9 / 16 }];
const LONG = PHONE ? 1600 : 1920, RAD = Math.PI / 180, WIDE = 66, TELE = 11; // field of view, top to bottom of the picture
const TALL = { elephant: 2.6, tiger: 1, gaur: 1.8, deer: 1.2, boar: 0.8, peacock: 1.2, tahr: 1, cow: 1.4 }; // metres, for aiming and for judging

export function createPhoto(ctx, viewer) {
  const { bus, state: st, camera, renderer, route, terrain, progress } = ctx, mine = progress.box('photo', { frame: 'kasavu', look: 'natural', shape: 'wide' });
  const sight = createSight(ctx), T = new THREE.Vector3(), v = new THREE.Vector3(), q = {}, now = { yaw: 0, pitch: 0, dist: 8, fov: 50, x: 0, y: 0, z: 0 }, goal = { ...now }; let light = 1, glow = 1; const LIGHTS = [[1, 'Normal light'], [1.5, 'Brighter'], [2.2, 'Much brighter'], [0.65, 'Darker']]; let subject = 'vehicle', on = false, place = null, rect = { x: 0, y: 0, w: 1, h: 1 }, nudge = 0, busy = false;

  // ------------------------------------------------------------ controls on screen
  const canvas = h('canvas'), wash = h('i.wash'), finder = h('div.finder', null, wash, canvas), grab = h('div.grab', { 'aria-hidden': 'true' }), flash = h('i.flash');
  const btn = (cls, icon, label, run) => h(`button.btn${cls}`, { type: 'button', 'aria-label': label, title: label, onclick: () => { bus.emit('ui:click'); run(); } }, icon);
  const chooser = (label, list, get, set) => {
    const text = h('b'), step = (d) => { set(list[(list.findIndex((o) => o.id === get()) + d + list.length) % list.length].id); paint(); }, paint = () => { text.textContent = (list.find((o) => o.id === get()) || list[0]).name; };
    return { paint, step, el: h('div.chooser', { role: 'group', 'aria-label': label }, btn('.prev', ICONS.back, `Previous ${label.toLowerCase()}`, () => step(-1)), h('span', { 'aria-live': 'polite' }, h('small', null, label), text), btn('.fwd', ICONS.back, `Next ${label.toLowerCase()}`, () => step(1))) };
  };
  const option = (k, list, after) => [() => (list.some((o) => o.id === mine.data[k]) ? mine.data[k] : list[0].id), (id) => { mine.data[k] = id; mine.save(); after(); }];
  const of = (k, list) => list.find((o) => o.id === mine.data[k]) || list[0];
  const frames = chooser('Frame', FRAMES, ...option('frame', FRAMES, () => preview())), looks = chooser('Look', LOOKS, ...option('look', LOOKS, () => tone())), shapes = chooser('Shape', SHAPES, ...option('shape', SHAPES, () => layout()));
  const zoom = h('input', { type: 'range', min: 0, max: 1, step: 0.01, 'aria-label': 'Zoom' }), zoomOf = (f) => Math.log(WIDE / f) / Math.log(WIDE / TELE), paintZoom = () => { const k = zoomOf(goal.fov); zoom.value = k; zoom.style.setProperty('--fill', `${k * 100}%`); }; zoom.addEventListener('input', () => { goal.fov = WIDE * (TELE / WIDE) ** +zoom.value; paintZoom(); });
  const aims = [['vehicle', 'Vehicle'], ['animal', 'Animal'], ['view', 'View']].map(([id, name]) => h('input', { type: 'radio', name: 'ph-aim', id: `ph-${id}`, value: id, onchange: () => { bus.emit('ui:click'); aim(id); } }, name));
  const seg = h('div.seg.aims', { role: 'radiogroup', 'aria-label': 'Look at' }, aims.map((r, i) => [r, h('label', { for: r.id }, ['Vehicle', 'Animal', 'View'][i])]));
  const sun = btn('.round.sun', '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2.500v2.500M12 19v2.500M2.500 12H5M19 12h2.500M5.300 5.300L7 7M17 17l1.700 1.700M5.300 18.700L7 17M17 7l1.700-1.700" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/></svg>', 'Change the light', () => { const i = (LIGHTS.findIndex((l) => l[0] === light) + 1) % LIGHTS.length; light = LIGHTS[i][0]; say(LIGHTS[i][1]); });
  const shutter = h('button.shutter', { type: 'button', 'aria-label': 'Take the photo', onclick: () => shoot() }, h('i')), note = h('p.phnote', { role: 'status' });
  const el = h('section.photo', { 'aria-label': 'Photo mode', hidden: true }, grab, finder, flash, h('div.phtop', null, btn('.round.leave', ICONS.close, 'Leave photo mode', () => leave()), seg, sun), note,
    h('div.phbar', null, frames.el, looks.el, shapes.el, h('label.zoom', null, h('small', null, 'Zoom'), zoom), shutter));

  // ------------------------------------------------------------ the picture on screen
  function layout() {
    if (!on) return; const W = innerWidth, H = innerHeight, a = of('shape', SHAPES).a, bar = el.querySelector('.phbar'), top = el.querySelector('.phtop'); let y0, room, k, w; el.classList.remove('across');
    // the buttons stand beside the picture when there is room, and above it when there is not
    for (const across of [false, true]) { el.classList.toggle('across', across); y0 = across ? top.getBoundingClientRect().bottom + 8 : 10; room = Math.max(80, bar.getBoundingClientRect().top - y0 - 10); k = Math.min((W - 20) / a, room); w = Math.round(k * a); if ((W - w) / 2 >= top.getBoundingClientRect().right + 8) break; }
    const hh = Math.round(k); rect = { x: Math.round((W - w) / 2), y: Math.round(y0 + (room - hh) / 2), w, h: hh }; finder.style.cssText = `left:${rect.x}px;top:${rect.y}px;width:${w}px;height:${hh}px`; preview(); nudge = 1e-3;
  }
  function preview() { const k = Math.min(devicePixelRatio || 1, 2); canvas.width = rect.w * k; canvas.height = rect.h * k; const g = canvas.getContext('2d'); g.clearRect(0, 0, canvas.width, canvas.height); if (place) of('frame', FRAMES).draw(g, canvas.width, canvas.height, { title: place.name, line: place.line }); }
  function tone() { const L = of('look', LOOKS), w = L.wash; renderer.domElement.style.filter = on ? cssOf(L) : ''; wash.style.background = w ? `rgba(${w.join()})` : ''; }

  // ------------------------------------------------------------ the camera
  const herd = () => (st.animals || []).filter((a) => a.active && a.model && a.act !== 'edge' && Math.hypot(a.x - st.player.x, a.z - st.player.z) < 90 && (a.off === undefined || Math.abs(a.off) < route.halfWidthAt(clamp(a.s, 0, route.length)) + 4)); // not the ones still deep in the trees
  function aim(id) {
    const p = st.player, list = herd(); if (id === 'animal' && !list.length) id = 'vehicle'; subject = id; for (const r of aims) { r.checked = r.value === id; if (r.value === 'animal') r.disabled = !list.length; }
    if (id === 'vehicle') { T.set(p.x, p.y + p.hgt * 0.45, p.z); goal.dist = Math.max(3.6, p.len * 1.35); goal.yaw = p.heading + 0.62; goal.pitch = 0.16; goal.fov = 50; clearWay(); }
    else if (id === 'animal') { let x = 0, y = 0, z = 0; for (const a of list) { x += a.x; y += a.y; z += a.z; } const n = list.length; T.set(x / n, y / n + (TALL[list[0].species] || 1) * 0.5 * list[0].scale, z / n); goal.dist = clamp(4 + n * 1.3 + (TALL[list[0].species] || 1) * 1.6, 5, 13); goal.yaw = Math.atan2(p.x - T.x, p.z - T.z) + 0.25; goal.pitch = 0.12; goal.fov = 46; clearWay(); }
    else { // stand at the open edge of the road and look out over the valley
      const side = -route.uphillSide(p.s), s = clamp(p.s + p.len * 0.5 + 5, 2, route.length - 2); route.pointAt(s, side * (route.halfWidthAt(s) - 0.1), q); T.set(q.x, q.y + 2.3, q.z); goal.yaw = q.h - side * Math.PI / 2 * 0.72; goal.pitch = -0.04; goal.fov = 58; }
    goal.x = goal.y = goal.z = 0; Object.assign(now, goal, { yaw: goal.yaw - 0.12 }); paintZoom(); el.dataset.aim = id;
  }
  /** Walk round the animal or the vehicle until nothing stands in the way, starting from the vehicle's side; come closer if it is crowded everywhere */
  function clearWay() {
    sight.gather(T.x, T.z); const c = {}, y0 = goal.yaw, d0 = goal.dist; let best = Infinity;
    for (const k of [1, 0.75]) for (const turn of [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1, 1.6, -1.6, 2.2, -2.2, 2.9]) { const d = d0 * k, y = y0 + turn, cp = Math.cos(goal.pitch); c.x = T.x + Math.sin(y) * cp * d; c.z = T.z + Math.cos(y) * cp * d; c.y = Math.max(T.y + Math.sin(goal.pitch) * d, floor(c.x, c.z)); const n = sight.blocked(c, T) + (carBetween(c, T, st.traffic) ? 3 : 0); if (n < best) { best = n; goal.yaw = y; goal.dist = d; } if (!n) return; }
  }
  /** Slide the camera and what it looks at. dx, dy in screen shares */
  function slide(dx, dy) { const reach = subject === 'view' ? 6 : goal.dist * 2 * Math.tan(goal.fov * RAD / 2), c = Math.cos(goal.yaw), s = Math.sin(goal.yaw), f = subject === 'view' ? -1 : 1; goal.x = clamp(goal.x - dx * reach * c * f, -14, 14); goal.z = clamp(goal.z + dx * reach * s * f, -14, 14); goal.y = clamp(goal.y + dy * reach, -3, 12); }
  function turn(dx, dy) { const k = subject === 'view' ? goal.fov / 55 : 1; goal.yaw -= dx * 3.4 * k; goal.pitch = clamp(goal.pitch + dy * 2.4 * k, subject === 'view' ? -1.1 : -0.35, 1.35); }
  function nearer(k) { if (subject === 'view') { goal.fov = clamp(goal.fov / k, TELE, WIDE); paintZoom(); } else { const p = st.player, min = subject === 'vehicle' ? Math.max(1.9, p.len * 0.62) : 2.4; goal.dist = clamp(goal.dist / k, min, 38); } }
  const floor = (x, z) => terrain.height(x, z) + 0.4;
  function place3(dt) {
    for (const k in now) now[k] = damp(now[k], goal[k], 11, dt); const cp = Math.cos(now.pitch), sp = Math.sin(now.pitch), sy = Math.sin(now.yaw), cy = Math.cos(now.yaw);
    if (subject === 'view') { camera.position.set(T.x + now.x, T.y + now.y, T.z + now.z); camera.position.y = Math.max(camera.position.y, floor(camera.position.x, camera.position.z)); v.set(camera.position.x + sy * cp, camera.position.y - sp, camera.position.z + cy * cp); }
    else { v.set(T.x + now.x, T.y + now.y, T.z + now.z); camera.position.set(v.x + sy * cp * now.dist, v.y + sp * now.dist, v.z + cy * cp * now.dist); camera.position.y = Math.max(camera.position.y, floor(camera.position.x, camera.position.z)); }
    camera.up.set(0, 1, 0); camera.lookAt(v);
  }
  /** The screen shows more than the picture: widen the view so that the picture keeps its own field of view, and centre it in the finder */
  function onScreen() { const W = innerWidth, H = innerHeight; camera.aspect = W / H; camera.fov = 2 * Math.atan(Math.tan((now.fov * RAD) / 2) * H / rect.h) / RAD + nudge; nudge = 0; camera.setViewOffset(W, H, W / 2 - (rect.x + rect.w / 2), H / 2 - (rect.y + rect.h / 2), W, H); camera.updateMatrixWorld(); }
  function inPicture(w, hh) { camera.clearViewOffset(); camera.aspect = w / hh; camera.fov = now.fov; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); }

  // ------------------------------------------------------------ taking it
  function inView(a = 1) { // animals in the picture, for the album
    const list = []; for (const o of herd()) { const tall = (TALL[o.species] || 1) * o.scale; v.set(o.x, o.y + tall * 0.5, o.z); const d = v.distanceTo(camera.position); if (d > 90) continue; v.project(camera); if (v.z > 1) continue; list.push({ kind: o.species, rare: (st.replay ? o.rare && RARE[o.species].id : ctx.sim.core?.wild.event?.rare?.id) || null, x: v.x, y: v.y, d: tall / (2 * d * Math.tan(now.fov * RAD / 2)) * a }); } return list;
  }
  /** What else is in the picture, for the photo tasks (tasks.js) */
  function facts(list) {
    const p = st.player, size = (o, tall, far) => { v.set(o.x, o.y + tall * 0.5, o.z); const d = v.distanceTo(camera.position); if (d > far) return 0; v.project(camera); return v.z < 1 && Math.abs(v.x) < 0.92 && Math.abs(v.y) < 0.92 ? tall / (2 * d * Math.tan(now.fov * RAD / 2)) : 0; };
    sight.gather((camera.position.x + p.x) / 2, (camera.position.z + p.z) / 2, 40); const mid = { x: p.x, y: p.y + p.hgt * 0.6, z: p.z }, me = sight.blocked(camera.position, mid) || carBetween(camera.position, mid, st.traffic) ? 0 : size(p, p.hgt, 140);
    return { me, cars: st.traffic.filter((c) => c.active && size(c, c.hl > 3 ? 3 : 1.6, 120) > 0.03).length, herd: list.length, zone: zoneAt(p.s), pin: route.pinAt(p.s) || null, view: VIEWPOINTS.find((q) => Math.abs(q.s - p.s) < 40)?.id || null, night: !!st.env.night, above: camera.position.y - p.y, vehicle: p.kind || st.vehicle, frame: of('frame', FRAMES).id };
  }
  async function shoot() {
    if (!on || busy) return; busy = true; shutter.disabled = true; bus.emit('photo:click'); flash.classList.remove('go'); void flash.offsetWidth; flash.classList.add('go');
    try {
      const a = of('shape', SHAPES).a, w = a >= 1 ? LONG : Math.round(LONG * a), hh = a >= 1 ? Math.round(LONG / a) : LONG, out = document.createElement('canvas'), W = a === 1 ? Math.round(LONG * 0.75) : w, HH = a === 1 ? W : hh; out.width = W; out.height = HH; const g = out.getContext('2d', { willReadFrequently: true });
      // draw the same moment again at the size of the picture, copy it, then put the screen back before anyone sees
      const pr = renderer.getPixelRatio(); let list = [], more = null; const tiny = (c) => { const s = document.createElement('canvas'); s.width = 320; s.height = Math.round(320 * HH / W); const k = s.getContext('2d', { willReadFrequently: true }); k.drawImage(c, 0, 0, s.width, s.height); return k.getImageData(0, 0, s.width, s.height).data; };
      try { renderer.setPixelRatio(1); renderer.setSize(W, HH, false); ctx.world.resize?.(W, HH, 1); inPicture(W, HH); list = inView(); more = facts(list); ctx.nature.update(0); ctx.world.render(0); g.drawImage(renderer.domElement, 0, 0, W, HH); if (list.length) { const a = tiny(renderer.domElement), on = st.animals.filter((o) => o.active && o.model); for (const o of on) o.model.object.visible = false; try { ctx.world.render(0); list = showing(list, a, tiny(renderer.domElement), 320, Math.round(320 * HH / W)); } finally { for (const o of on) o.model.object.visible = true; } } }
      finally { renderer.setPixelRatio(pr); renderer.setSize(innerWidth, innerHeight, false); ctx.world.resize?.(innerWidth, innerHeight, pr); nudge = 1e-3; onScreen(); ctx.nature.update(0); ctx.world.render(0); }
      more.herd = list.filter((o) => Math.abs(o.x) < 0.95 && Math.abs(o.y) < 0.95 && o.d > 0.045).length; const seen = judge(list), L = of('look', LOOKS); if (L.steps.length || L.wash) { const px = g.getImageData(0, 0, W, HH); applyLook(px.data, L); g.putImageData(px, 0, 0); }
      await loadFaces(); of('frame', FRAMES).draw(g, W, HH, { title: place.name, line: place.line });
      const jpg = (c, k) => new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('empty picture'))), 'image/jpeg', k)), blob = await jpg(out, 0.9);
      const small = document.createElement('canvas'), k = 420 / Math.max(W, HH); small.width = Math.round(W * k); small.height = Math.round(HH * k); const sg = small.getContext('2d'); sg.imageSmoothingQuality = 'high'; sg.drawImage(out, 0, 0, small.width, small.height);
      const shot = { id: `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, at: Date.now(), blob, thumb: await jpg(small, 0.82), w: W, h: HH, place: place.name, line: place.line, vehicle: more.vehicle, view: more.view, ...seen };
      const kept = await keep(shot); bus.emit('photo:taken', { kinds: shot.kinds, rare: shot.rare, stars: shot.stars, best: shot.best, place: shot.place, id: kept ? shot.id : null }); const won = ctx.explore?.tasks?.({ ...more, ...seen }) || []; if (on) viewer.show(shot, { kept, fresh: true, won });
    } catch (e) { console.error('[photo]', e); say('That photo did not work. Try again'); } finally { busy = false; shutter.disabled = false; }
  }
  let noteT = null; const say = (t) => { note.textContent = t; note.classList.toggle('on', !!t); clearTimeout(noteT); noteT = setTimeout(() => note.classList.remove('on'), 4200); };

  // ------------------------------------------------------------ in and out
  const may = () => ['ride', 'demo', 'countdown', 'paused', 'finished'].includes(st.mode) && !st.photo;
  function enter() {
    if (!may()) return false; if (!['paused', 'finished'].includes(st.mode)) bus.emit('cmd:pause'); if (!['paused', 'finished'].includes(st.mode)) return false;
    on = true; light = 1; glow = renderer.toneMappingExposure; st.photo = true; st.freeCam = true; st.player.cab = false; place = placeAt(st.player.s); const root = document.getElementById('ui'); root.dataset.photo = ''; el.hidden = false; frames.paint(); looks.paint(); shapes.paint();
    aim(herd().length ? 'animal' : 'vehicle'); layout(); tone(); loadFaces().then(() => { if (on) preview(); }); bus.emit('photo', { on: true }); if (!mine.data.told) { mine.data.told = 1; mine.save(); say(PHONE ? 'Drag to turn, pinch to move closer, two fingers to slide' : 'Drag to turn, scroll to move closer, right-drag to slide'); } shutter.focus({ preventScroll: true }); return true;
  }
  function leave() {
    if (!on) return; on = false; renderer.toneMappingExposure = glow; st.photo = false; st.freeCam = !!st.replay; fingers.clear(); viewer.hide(); camera.clearViewOffset(); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); el.hidden = true; delete document.getElementById('ui').dataset.photo; tone(); bus.emit('photo', { on: false });
    document.querySelector('#ui .board .btn.go')?.focus({ preventScroll: true });
  }
  bus.on('cmd:photo', enter); bus.on('cmd:photo:back', () => (viewer.open ? viewer.hide() : leave())); bus.on('mode', () => leave()); bus.on('resize', () => { if (on) layout(); });

  // ------------------------------------------------------------ fingers, mouse and keys
  const fingers = new Map(); let gap = 0, mx = 0, my = 0;
  const spread = () => { const [a, b] = [...fingers.values()]; gap = Math.hypot(a.x - b.x, a.y - b.y); mx = (a.x + b.x) / 2; my = (a.y + b.y) / 2; };
  grab.addEventListener('pointerdown', (e) => { if (fingers.size > 1) return; e.preventDefault(); try { grab.setPointerCapture(e.pointerId); } catch { /* gone */ } fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, pan: e.button === 2 || e.button === 1 || e.shiftKey }); if (fingers.size === 2) spread(); });
  grab.addEventListener('pointermove', (e) => {
    const f = fingers.get(e.pointerId); if (!f) return; const dx = (e.clientX - f.x) / innerHeight, dy = (e.clientY - f.y) / innerHeight; f.x = e.clientX; f.y = e.clientY;
    if (fingers.size === 2) { const g0 = gap, x0 = mx, y0 = my; spread(); if (g0 > 20 && gap > 20) nearer(gap / g0); slide((mx - x0) / innerHeight, (my - y0) / innerHeight); } else if (f.pan) slide(dx, dy); else turn(dx, dy);
  });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) grab.addEventListener(n, (e) => fingers.delete(e.pointerId));
  grab.addEventListener('wheel', (e) => { e.preventDefault(); nearer(Math.exp(-clamp(e.deltaY, -120, 120) * 0.0016)); }, { passive: false }); el.addEventListener('contextmenu', (e) => e.preventDefault());
  const MOVE = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }, SLIDE = { KeyA: [1, 0], KeyD: [-1, 0], KeyW: [0, 1], KeyS: [0, -1] };
  // Created before the menus, so this listener hears every key first
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (!on) { if (e.code === 'KeyF' && !e.repeat && !e.target.matches?.('input') && may() && enter()) { e.preventDefault(); e.stopImmediatePropagation(); } return; }
    if (e.code === 'F11' || e.code === 'KeyM') return; e.stopImmediatePropagation(); if (viewer.key(e)) return;
    if (e.code === 'Escape' || (e.code === 'KeyF' && !e.repeat)) { e.preventDefault(); return leave(); } if (e.target === zoom && MOVE[e.code]) return;
    if (e.target.name === 'ph-aim' && MOVE[e.code]) return;
    if (MOVE[e.code]) { e.preventDefault(); turn(MOVE[e.code][0] * 0.035, MOVE[e.code][1] * 0.035); } else if (SLIDE[e.code]) slide(SLIDE[e.code][0] * 0.04, SLIDE[e.code][1] * 0.04); else if (e.code === 'Equal' || e.code === 'NumpadAdd') nearer(1.08); else if (e.code === 'Minus' || e.code === 'NumpadSubtract') nearer(1 / 1.08);
    else if (e.code === 'Space' || e.code === 'Enter') { if (e.target === shutter || !e.target.closest?.('button, label')) { e.preventDefault(); if (!e.repeat) shoot(); } }
    else if (e.code === 'Tab') { const f = [...(viewer.open ? viewer.el : el).querySelectorAll('button, input')].filter((x) => !x.disabled && x.offsetParent), i = f.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === f.length - 1 || i < 0) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0]?.focus(); } }
  }, true);

  return { el, enter, leave, shoot, get on() { return on; }, /** once per drawn frame */ update(dt) { if (!on) return; renderer.toneMappingExposure = glow * light * (st.env.night ? 1.9 : 1); place3(Math.min(dt, 0.1)); onScreen(); }, debug: { goal, now, aim, turn, nearer, rect: () => rect } };
}
