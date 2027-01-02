// Things the modes put on the hill: bus stops with waiting passengers, a finish banner where the road does not end, and the load
// on the vehicle. Everything is built for one ride and removed after it.
import * as THREE from 'three';
import { rng, clamp } from '../core/noise.js';

const WHO = ['amma', 'chettan', 'kutty', 'sir', 'chechi', 'student', 'ammavan', 'picker', 'ammumma', 'chaya'];

export function createScenery(ctx) {
  const { scene, route, terrain, state, bus } = ctx, group = new THREE.Group(); group.name = 'modes'; scene.add(group);
  let things = [], load = null, people = [], movers = [], r = rng(5), stops = [], who = WHO;
  const mats = {}, std = (k, color, o = {}) => mats[k] ||= new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...o }), mesh = (g, m, parent = group) => { const o = new THREE.Mesh(g, m); o.castShadow = true; o.receiveShadow = true; parent.add(o); things.push(o); return o; };
  const ground = (x, z, y) => Math.max(terrain.height(x, z), y - 0.5);

  /** A strip painted on the road that follows its slope */
  function paint(s0, s1, o0, o1, material) {
    const n = Math.max(1, Math.ceil(Math.abs(s1 - s0) / 1)), pos = [], idx = [], uv = [], q = {}; for (let i = 0; i <= n; i++) for (const k of [0, 1]) { const s = s0 + (s1 - s0) * i / n; route.pointAt(s, k ? o1 : o0, q); pos.push(q.x, q.y + 0.025, q.z); uv.push(k, i / n * Math.abs(s1 - s0)); }
    for (let i = 0; i < n; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); const o = mesh(g, material); o.castShadow = false; return o;
  }
  const paintMat = (k, c) => std(k, c, { roughness: 0.8, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  function words(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 }); m.userData.own = true; return m; }
  const fit = (g, text, x, y, max, size, font) => { do { g.font = font.replace('$', size); size -= 2; } while (g.measureText(text).width > max && size > 10); g.fillText(text, x, y); };

  function busStop(q) {
    const w = route.halfWidthAt(q.s), yellow = paintMat('yellow', 0xe9b32c), a = q.s - 7, b = q.s + 7; paint(a, b, -w + 0.16, -w + 0.3, yellow); paint(a, b, -0.34, -0.22, yellow); paint(a, a + 0.16, -w + 0.16, -0.22, yellow); paint(b - 0.16, b, -w + 0.16, -0.22, yellow);
    for (let s = a + 1.4; s < b - 0.8; s += 1.4) paint(s, s + 0.12, -w + 0.3, -0.34, yellow);
    const p = route.pointAt(q.s + 6.4, -(w + 0.75), {}), y = ground(p.x, p.z, p.y); const pole = mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.9, 8), std('steel', 0x9aa09c, { metalness: 0.5, roughness: 0.45 })); pole.position.set(p.x, y + 1.45, p.z);
    const face = words(512, 300, (g, W, H) => { g.fillStyle = '#0f4633'; g.fillRect(0, 0, W, H); g.strokeStyle = '#f6bb2d'; g.lineWidth = 12; g.strokeRect(12, 12, W - 24, H - 24); g.textAlign = 'center'; g.fillStyle = '#f6bb2d'; fit(g, 'ബസ് സ്റ്റോപ്പ്', W / 2, 78, W - 90, 46, '700 $px "Anek Malayalam", sans-serif'); g.fillStyle = '#fdf6e4'; fit(g, q.mal, W / 2, 166, W - 70, 78, '800 $px "Anek Malayalam", sans-serif'); fit(g, q.name, W / 2, 244, W - 70, 56, '700 $px "Anek Malayalam", sans-serif'); });
    const board = mesh(new THREE.BoxGeometry(1.15, 0.68, 0.04), face); board.position.set(p.x - Math.sin(p.h) * 0.06, y + 2.55, p.z - Math.cos(p.h) * 0.06); board.rotation.y = p.h + Math.PI;
  }
  // ---------------------------------------------------------------- lamps of the night drive: a stone pillar with a brass bowl, dark until someone passes slowly
  const glows = []; let halo = null; const haloMap = () => halo ||= (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), k = g.createRadialGradient(32, 32, 0, 32, 32, 32); k.addColorStop(0, 'rgba(255,240,205,1)'); for (const [at, o] of [[0.07, 0.62], [0.16, 0.32], [0.3, 0.14], [0.5, 0.05], [0.75, 0.012], [0.95, 0]]) k.addColorStop(at, `rgba(255,${205 - at * 40 | 0},${130 - at * 50 | 0},${o})`); g.fillStyle = k; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  function roadLamp(q) {
    const w = route.halfWidthAt(q.s), a = route.pointAt(q.s, -(w + 0.7), {}), y = ground(a.x, a.z, a.y), stone = std('stone', 0x8b857a, { roughness: 0.95 }), brass = std('brass', 0xb98a3a, { metalness: 0.8, roughness: 0.35 }), put = (g, m, dy) => { const o = mesh(g, m); o.position.set(a.x, y + dy, a.z); o.rotation.y = a.h; return o; };
    put(new THREE.BoxGeometry(0.62, 0.3, 0.62), stone, 0.1); put(new THREE.CylinderGeometry(0.13, 0.2, 1.15, 8), stone, 0.8); put(new THREE.CylinderGeometry(0.3, 0.16, 0.16, 12), stone, 1.44); put(new THREE.CylinderGeometry(0.24, 0.1, 0.12, 16), brass, 1.58);
    const shine = (sx, flat) => { const m = new THREE.MeshBasicMaterial({ map: haloMap(), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, color: 0xffc070 }), o = flat ? new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), m) : new THREE.Sprite(new THREE.SpriteMaterial({ map: haloMap(), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, color: 0xffc070 })); o.scale.setScalar(sx); if (flat) m.polygonOffset = true, m.polygonOffsetFactor = -4; else m.dispose(); group.add(o); return o; };
    const flame = shine(0.5), glow = shine(5), c = route.pointAt(q.s, -(w - 1.1), {}), pool = shine(11, true); flame.position.set(a.x, y + 1.78, a.z); glow.position.copy(flame.position); pool.position.set(c.x, c.y + 0.06, c.z); pool.rotation.set(-Math.atan((route.surfaceY(q.s + 2) - route.surfaceY(q.s - 2)) / 4), c.h, 0, 'YXZ'); glows.push({ q, flame, glow, pool, on: 0 });
  }
  function burn(dt) { const t = state.time; for (const l of glows) { l.on += ((l.q.lit ? 1 : 0) - l.on) * (1 - Math.exp(-3 * dt)); const f = 1 + 0.07 * Math.sin(t * 11 + l.q.s) + 0.05 * Math.sin(t * 17.3 + l.q.s * 2); l.flame.material.opacity = Math.max(0.16, l.on); l.flame.scale.set(0.4 + 0.2 * l.on, (0.45 + 0.35 * l.on) * f, 1); l.glow.material.opacity = (0.1 + 0.55 * l.on) * f; l.pool.material.opacity = 0.8 * l.on * f; } }
  function banner(s, dir, title) {
    const w = route.halfWidthAt(s), A = route.pointAt(s, -(w + 0.7), {}), B = route.pointAt(s, w + 0.7, {}), ya = ground(A.x, A.z, A.y), yb = ground(B.x, B.z, B.y), top = Math.max(A.y, B.y) + 5.3, bamboo = std('bamboo', 0xb9975a);
    for (const [P, y] of [[A, ya], [B, yb]]) { const h = top + 0.7 - y, o = mesh(new THREE.CylinderGeometry(0.055, 0.075, h, 8), bamboo); o.position.set(P.x, y + h / 2, P.z); }
    const len = Math.hypot(A.x - B.x, A.z - B.z), cloth = words(1024, 128, (g, W, H) => { g.fillStyle = '#f8f2e2'; g.fillRect(0, 0, W, H); g.fillStyle = '#b98423'; g.fillRect(0, 0, W, 12); g.fillRect(0, H - 12, W, 12); g.fillStyle = '#a3391f'; g.textAlign = 'center'; fit(g, title, W / 2, 86, W - 80, 68, '800 $px "Anek Malayalam", sans-serif'); });
    const o = mesh(new THREE.BoxGeometry(len, len / 8, 0.03), cloth); o.position.set((A.x + B.x) / 2, top, (A.z + B.z) / 2); o.rotation.y = A.h + (dir > 0 ? Math.PI : 0); const white = paintMat('white', 0xe8e6da); for (let i = 0; i < 12; i++) for (const k of [0, 1]) if ((i + k) % 2) paint(s - 0.5 + k * 0.5, s + k * 0.5, -w + 0.1 + i * (2 * w - 0.2) / 12, -w + 0.1 + (i + 1) * (2 * w - 0.2) / 12, white);
  }

  // ---------------------------------------------------------------- passengers use the same bodies as the people of the hill
  const crowd = () => ctx.nature?.crowd?.all, someone = (x, y, z, yaw, who, pose) => { const p = { x, y, z, yaw, who, pose, seed: r() * 100, o: {}, gait: 0, pace: 1.3 }; crowd()?.push(p); people.push(p); return p; }, leave = (p) => { const all = crowd(), i = all ? all.indexOf(p) : -1; if (i >= 0) all.splice(i, 1); people = people.filter((x) => x !== p); };
  function waiting(q) { const w = route.halfWidthAt(q.s), list = []; for (let i = 0; i < q.wait; i++) { const a = route.pointAt(q.s + 4.6 - i * 0.95, -(w + 0.75 + (i % 2) * 0.55), {}); list.push(someone(a.x, ground(a.x, a.z, a.y), a.z, a.h + Math.PI + 1.1 + (r() - 0.5) * 0.7 - Math.PI / 2 + 0.5, who[Math.floor(r() * who.length)], ['stand', 'listen', 'talk', 'phone'][Math.floor(r() * 4)])); } return list; }
  const door = () => { const p = state.player, f = 2.6, l = (p.wid || 2.5) / 2 + 0.25, S = Math.sin(p.heading), C = Math.cos(p.heading); return { x: p.x + S * f + C * l, y: p.y, z: p.z + C * f - S * l }; };
  const walk = (p, to, time, end) => { movers.push({ p, from: { x: p.x, y: p.y, z: p.z }, to, t: 0, time, end }); p.pose = 'walk'; p.yaw = Math.atan2(to.x - p.x, to.z - p.z); };
  const offs = [['mode:board', (q) => { const s = stops[q.i], p = s?.list.shift(); if (p) walk(p, door(), 0.75, () => leave(p)); }],
    ['mode:alight', (q) => { const d = door(), s = q.s - 1 - r() * 5, w = route.halfWidthAt(s), a = route.pointAt(s, -(w + 0.8 + r() * 0.8), {}), p = someone(d.x, d.y, d.z, 0, who[Math.floor(r() * who.length)], 'walk'); walk(p, { x: a.x, y: ground(a.x, a.z, a.y), z: a.z }, 3.2, () => { p.pose = 'stand'; }); }]]; for (const [e, f] of offs) bus.on(e, f);

  // ---------------------------------------------------------------- the load
  const LOADS = {
    eggs: (g, n) => { for (let i = 0; i < n; i++) { const tray = part(g, new THREE.BoxGeometry(0.3, 0.045, 0.3), std('tray', 0xa9a08c), i, 6, 0.3, 0.075); for (let k = 0; k < 9; k++) { const e = new THREE.Mesh(egg, std('egg', 0xf3e6d2, { roughness: 0.5 })); e.scale.y = 1.25; e.position.set((k % 3 - 1) * 0.09, 0.035, (Math.floor(k / 3) - 1) * 0.09); tray.add(e); } } },
    tea: (g, n) => { for (let i = 0; i < n; i++) { const c = part(g, new THREE.BoxGeometry(0.4, 0.34, 0.4), std('chest', 0xb98a54), i, 4, 0.42, 0.35); for (const y of [-0.16, 0.16]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.415, 0.03, 0.415), std('tin', 0x8d938f, { metalness: 0.6, roughness: 0.4 })); b.position.y = y; c.add(b); } } },
    milk: (g, n) => { for (let i = 0; i < n; i++) { const c = part(g, new THREE.CylinderGeometry(0.15, 0.17, 0.42, 14), std('can', 0xc4cacb, { metalness: 0.85, roughness: 0.3 }), i, 9, 0.36, 0.5), neck = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.15, 0.1, 14), std('can')); neck.position.y = 0.26; const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.05, 14), std('can')); lid.position.y = 0.33; c.add(neck, lid); } },
    leaf: (g, n) => { for (let i = 0; i < n; i++) { const c = part(g, new THREE.SphereGeometry(0.24, 12, 9).scale(0.95, 0.8, 0.85), std('sack', 0x7d6238, { roughness: 1 }), i, 6, 0.44, 0.3); for (let k = 0; k < 7; k++) { const f = new THREE.Mesh(egg, std('leaf', 0x5f9a34, { side: THREE.DoubleSide })); f.position.set(Math.cos(k * 2.4) * 0.018 * k, 0.16 + 0.012 * (k % 3), Math.sin(k * 2.4) * 0.018 * k); f.rotation.set(k, k * 2, 0); f.scale.set(2, 0.4, 1.1); c.add(f); } } },
    flowers: (g, n) => { for (let i = 0; i < n; i++) { const c = part(g, new THREE.CylinderGeometry(0.2, 0.15, 0.2, 14), std('basket', 0xa9743a), i, 6, 0.42, 0.33); for (let k = 0; k < 14; k++) { const f = new THREE.Mesh(egg, std(k % 5 ? 'jasmine' : 'marigold', k % 5 ? 0xfbf8ec : 0xf09a1e)); f.position.set(Math.cos(k * 2.4) * 0.03 * (k % 6), 0.11 + 0.02 * (k % 3), Math.sin(k * 2.4) * 0.03 * (k % 6)); f.scale.setScalar(1.2); c.add(f); } } },
  };
  const egg = new THREE.SphereGeometry(0.032, 8, 6);
  function part(g, geometry, m, i, perLayer, gap, rise) { const o = new THREE.Mesh(geometry, m), cols = perLayer > 4 ? 3 : 2, k = i % perLayer; o.position.set((k % cols - (cols - 1) / 2) * gap, rise / 2 + Math.floor(i / perLayer) * rise, -(Math.floor(k / cols) - 0.5) * gap); o.castShadow = true; g.add(o); return o; }
  const SEAT = { kaadan: [0, 0.98, -1.35, 1, 1], ksrtc: [0, 3.06, 0, 1.5, 1], bullet: [0, 0.86, -0.92, 0.5, 0.6], splendor: [0, 0.84, -0.86, 0.5, 0.6], scooty: [0, 0.84, -0.8, 0.5, 0.6],
    auto: [0, 0.79, -0.66, 0.8, 0.6], jeep: [0, 0.82, -1.2, 0.8, 0.7], pickup: [0, 1.22, -1.25, 1, 1], tractor: [0, 1.75, -2.6, 1.1, 1], van: [0, 2.3, 0.3, 1, 1], lorry: [0, 2.62, -1.6, 1.5, 1] }; // x, y, z, size, share of the full load
  function carry(kind) {
    const model = state.player.model?.object; if (!model || !LOADS[kind]) return; const v = state.player, [x, y, z, size, share] = SEAT[v.kind] || [0, (v.hgt || 1.8) + 0.02, -0.2, 0.9, 1], g = new THREE.Group(), n = Math.round({ eggs: 18, tea: 8, milk: 6, flowers: 6, leaf: 8 }[kind] * share) || 1;
    LOADS[kind](g, n); g.position.set(x, y, z); g.scale.setScalar(size); model.add(g); load = { g, x, z, n, model, kind, sway: 0, pitch: 0 };
  }

  function clear() {
    for (const o of things) { group.remove(o); o.geometry.dispose(); if (o.material.userData.own) { o.material.map.dispose(); o.material.dispose(); } } things = []; for (const p of [...people]) leave(p); movers = []; stops = []; for (const l of glows.splice(0)) for (const o of [l.flame, l.glow, l.pool]) { group.remove(o); o.material.dispose(); if (o === l.pool) o.geometry.dispose(); } if (load) { load.model.remove(load.g); load = null; }
  }
  let wants = null;
  return {
    clear() { wants = null; clear(); },
    set(cfg, rules) {
      clear(); r = rng(61); who = cfg.who || WHO; rules.lamps.forEach(roadLamp); rules.stops.forEach((q) => { busStop(q); stops[q.i] = { list: waiting(q) }; });
      const end = cfg.goal; if (end !== null && end !== undefined && Math.abs(end - route.finishS) > 5) banner(end, cfg.dir || 1, { delivery: { milk: 'തേയില ഫാക്ടറി · Tea factory' }[cfg.option] || 'ചായക്കട · Kallar', downhill: 'കല്ലാർ · Kallar', story: 'എത്തി! · Made it' }[cfg.id] || 'Ponmudi'); wants = cfg.cargo || null; },
    update(dt) {
      if (glows.length) burn(dt);
      if (wants && state.player?.model) { carry(wants); wants = null; }
      for (const m of [...movers]) { m.t += dt; const k = clamp(m.t / m.time, 0, 1), d = Math.hypot(m.to.x - m.from.x, m.to.z - m.from.z); m.p.x = m.from.x + (m.to.x - m.from.x) * k; m.p.y = m.from.y + (m.to.y - m.from.y) * k; m.p.z = m.from.z + (m.to.z - m.from.z) * k; m.p.gait = (m.p.gait + d / m.time * dt / 1.5) % 1; if (k >= 1) { movers.splice(movers.indexOf(m), 1); m.end(); } }
      if (load && dt > 0) { const p = state.player, k = 1 - Math.exp(-7 * dt), left = state.rules?.cargo ?? 100; load.sway += (clamp(-p.accLat * 0.012, -0.1, 0.1) - load.sway) * k; load.pitch += (clamp(-p.accLon * 0.008, -0.07, 0.07) - load.pitch) * k; load.g.rotation.set(load.pitch, 0, load.sway); const show = left <= 0 ? 0 : Math.ceil(load.n * left / 100); load.g.children.forEach((c, i) => { c.visible = i < show; }); }
    },
    get people() { return people; },
  };
}
