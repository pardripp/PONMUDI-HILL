// Live races. Friends meet in a room, and each drives on their own device. Cars say where they are only when the others could
// not have guessed it, which is about once a second, and everyone draws the rest in between. Cars pass through one another,
// and each player has their own traffic: as much of it as the others, in the same mist (see RACE_TRAFFIC in core/options.js).
import { createDouble } from '../modes/double.js';
import { VEHICLES } from '../core/config.js';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), num = (v) => typeof v === 'number' && Number.isFinite(v);

/** Decides when to speak: when the others' guess (same speed, same lane) is off by more than a little, or every 3 s */
export function createTeller({ least = 0.35, most = 3 } = {}) {
  let at = -9, s = 0, off = 0, u = 0;
  return { reset() { at = -9; }, ask(t, p) { const dt = t - at; if (dt < least) return null; const miss = Math.abs(p.s - (s + u * dt)); if (dt < most && miss < 1.5 + Math.abs(p.speed) * 0.05 && Math.abs(p.off - off) < 0.7) return null; at = t; s = p.s; off = p.off; u = p.speed; return [Math.round(s * 10) / 10, Math.round(off * 100) / 100, Math.round(u * 100) / 100]; } };
}
/** One rival: takes what they say and gives a smooth position */
export function createFollower(finishS) {
  let s = 0, off = -1.85, u = 0, at = 0, sh = 0, oh = -1.85, any = false;
  return {
    hear(t, m) { if (!Array.isArray(m) || m.length < 3 || !m.slice(0, 3).every(num)) return; s = clamp(m[0], 0, finishS + 50); off = clamp(m[1], -9, 9); u = clamp(m[2], -15, 70); at = t; if (!any) { any = true; sh = s; oh = off; } },
    at(t, dt) {
      const age = t - at, want = Math.min(s + u * Math.min(age, 4), finishS + 50); if (Math.abs(want - sh) > 60) sh = want; // put back on the road, or a long silence
      const was = sh; sh += u * (age < 4 ? dt : 0); sh += (want - sh) * (1 - Math.exp(-4 * dt)); oh += (off - oh) * (1 - Math.exp(-5 * dt)); return { s: sh, off: oh, speed: dt > 0 ? (sh - was) / dt : u, age, any };
    },
    get s() { return sh; },
  };
}

export function createRace({ api, bus, ctx, clock = () => performance.now() / 1000 }) {
  const { state: st, route } = ctx; let room = null, line = null, beat = null, from = 0, mine = false; const teller = createTeller(), told = () => bus.emit('online', { what: 'race' });
  // phase: lobby -> drive -> lobby. A seat: { id, name, vehicle, ready, seen, run: waiting|drive|done|out, ms, follow, double, tag }
  const may = (id) => !ctx.rewards || ctx.rewards.canDrive(id), me = () => room?.seats.get(api.id), now = clock;

  async function enter(fn, args) { await leave(); const r = await api.call(fn, args); open(r); return r; }
  function open(r) {
    room = { code: r.code, host: r.host, phase: 'lobby', link: 'joining', seats: new Map(), runNo: 0 }; seat(r.players); me().vehicle = may(st.vehicle) ? st.vehicle : 'ksrtc'; ctx.sim?.raceReady?.();
    line = api.channel(`race:${r.code}`, hear, (s) => { if (!room) return; room.link = s; if (s === 'open') hi(true); if (s === 'refused') { const c = room; leave(); bus.emit('online:note', `The race ${c.code} has closed.`); } told(); });
    clearInterval(beat); beat = setInterval(() => { if (!room) return; if (room.phase === 'lobby') hi(false); for (const q of room.seats.values()) if (q.id !== api.id && room.phase === 'lobby' && now() - q.seen > 40) gone(q); }, 12000); told();
  }
  function seat(players) { for (const p of players) { const q = room.seats.get(p.id); if (q) q.name = p.name; else room.seats.set(p.id, { id: p.id, name: p.name, vehicle: null, ready: false, seen: now(), run: 'waiting', ms: 0 }); } }
  const hi = (ask) => { const q = me(); if (q) line?.say('hi', { id: q.id, v: q.vehicle, r: q.ready, ask, run: room.phase === 'drive' ? q.run : 'waiting' }); };
  function clear(q) { q.double?.dispose(); if (q.tag) { ctx.scene.remove(q.tag); q.tag.material.map.dispose(); q.tag.material.dispose(); } q.double = q.tag = q.follow = null; }
  function gone(q) {
    clear(q); const host = q.id === room.host; if (room.phase === 'drive' && q.run !== 'waiting') { if (q.run !== 'done') q.run = 'out'; q.left = true; settle(); } else room.seats.delete(q.id);
    if (host && room.phase === 'lobby') { leave(); bus.emit('online:note', `${q.name} closed the race.`); } else told();
  }
  let asking = false;
  async function meet() { if (asking || !room) return; asking = true; const code = room.code; try { const r = await api.call('pm_race', { code }); if (room?.code === code) { seat(r.players); told(); } } catch { /* the next hello tries again */ } finally { asking = false; } }

  function hear(event, m) {
    if (!room || typeof m.id !== 'string' || m.id === api.id) return; const q = room.seats.get(m.id); if (!q) { if (event === 'hi') meet().then(() => { if (room?.seats.has(m.id)) { hear(event, m); } }); return; } q.seen = now();
    if (event === 'hi') { if (Object.hasOwn(VEHICLES, m.v)) q.vehicle = m.v; q.ready = m.r === true; if (m.ask) hi(false); told(); }
    else if (event === 'go' && m.id === room.host && room.phase === 'lobby' && me().ready) begin(m.who);
    else if (event === 'p' && room.phase === 'drive' && q.run === 'drive') q.follow?.hear(now(), m.p);
    else if (event === 'end' && room.phase === 'drive' && q.run === 'drive' && num(m.ms) && m.ms > 0 && m.ms < 1e8) { q.run = 'done'; q.ms = m.ms; settle(); bus.emit('online:rival', { name: q.name, place: table().findIndex((x) => x.id === q.id) + 1 }); }
    else if (event === 'out' && room.phase === 'drive' && q.run === 'drive') { q.run = 'out'; settle(); }
    else if (event === 'bye') gone(q);
  }

  function begin(who) {
    const list = new Set(Array.isArray(who) ? who : []); room.phase = 'drive'; room.runNo++; teller.reset();
    for (const q of room.seats.values()) { clear(q); q.ms = 0; q.run = (list.has(q.id) || q.id === api.id) && q.vehicle ? 'drive' : 'waiting'; if (q.run === 'drive' && q.id !== api.id) { q.follow = createFollower(route.finishS); q.seen = now(); } }
    const v = me().vehicle; if (st.vehicle !== v) bus.emit('cmd:vehicle', v); ctx.modes?.select('climb'); st.rideMode = 'climb'; from = 0; mine = true; bus.emit('cmd:start', { race: true }); mine = false; told();
  }
  /** Back to the lobby once nobody is driving any more */
  function settle() {
    if (!room || room.phase !== 'drive') return; told(); if ([...room.seats.values()].some((q) => q.run === 'drive')) return;
    room.last = table(); room.phase = 'lobby'; for (const q of [...room.seats.values()]) { clear(q); q.ready = false; if (q.left) room.seats.delete(q.id); } told(); if (!room.seats.has(room.host)) { leave(); bus.emit('online:note', 'The host has left, so the race is closed.'); } else hi(false);
  }
  const quit = () => { const q = me(); if (room?.phase === 'drive' && q.run === 'drive') { q.run = 'out'; line?.say('out', { id: q.id }); settle(); } };
  async function leave() { if (!room) return; if (room.phase === 'drive' && me()?.run === 'drive') line?.say('out', { id: api.id }); line?.say('bye', { id: api.id }); for (const q of room.seats.values()) clear(q); const l = line; line = null; room = null; clearInterval(beat); setTimeout(() => l?.close(), 150); told(); if (api.id) await api.call('pm_race_leave').catch(() => {}); }

  // ---- results: finished first by time, then those still driving by distance, then those who gave up
  function table() { const rank = { done: 0, drive: 1, out: 2 }, far = (q) => (q.id === api.id ? st.player?.s ?? 0 : q.follow?.s ?? 0); return [...(room?.seats.values() || [])].filter((q) => q.run !== 'waiting').sort((a, b) => rank[a.run] - rank[b.run] || (a.run === 'done' ? a.ms - b.ms : far(b) - far(a))).map((q) => ({ id: q.id, name: q.name, vehicle: q.vehicle, run: q.run, ms: q.ms, me: q.id === api.id, s: far(q) })); }

  bus.on('cmd:start', () => { if (mine || !room) return; if (room.phase === 'drive') quit(); else if (me().ready) { me().ready = false; hi(false); told(); } }); // "Start again" drives alone
  bus.on('mode', ({ mode, prev }) => { if (!room || room.phase !== 'drive') return; if (mode === 'ride' && prev === 'countdown' && !from) from = now(); if (mode === 'menu' || mode === 'demo') quit(); });
  bus.on('result', (r) => { const q = me(); if (!room || room.phase !== 'drive' || q.run !== 'drive' || !from) return; q.run = 'done'; q.ms = Math.round((now() - from) * 1000); line?.say('end', { id: q.id, ms: q.ms }); r.race = true; settle(); }); // pausing does not stop a race clock

  function nameTag(text) {
    const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 512; c.height = 96; g.font = '700 52px "Anek Malayalam", system-ui, sans-serif'; const w = Math.min(500, g.measureText(text).width + 48);
    g.fillStyle = 'rgba(10,48,36,.88)'; g.beginPath(); g.roundRect((512 - w) / 2, 8, w, 80, 14); g.fill(); g.fillStyle = '#f4f5ec'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 256, 51, 460);
    const T = ctx.THREE, map = new T.CanvasTexture(c); map.colorSpace = T.SRGBColorSpace; const tag = new T.Sprite(new T.SpriteMaterial({ map, transparent: true, depthWrite: false, fog: false })); ctx.scene.add(tag); return tag;
  }
  const here = {}, pose = {};
  return {
    get room() { return room; }, may, get me() { return me(); }, get isHost() { return room?.host === api.id; }, get driving() { return room?.phase === 'drive' && me()?.run === 'drive'; }, table,
    create: () => enter('pm_race_create'), join: (code) => enter('pm_race_join', { code }), leave,
    vehicle(v) { const q = me(); if (!q || room.phase !== 'lobby') return; q.vehicle = v; hi(false); told(); },
    ready(on) { const q = me(); if (!q || room.phase !== 'lobby') return; q.ready = on; hi(false); told(); },
    get canGo() { return !!room && room.phase === 'lobby' && room.link === 'open' && room.host === api.id && [...room.seats.values()].filter((q) => q.ready).length >= 2 && me().ready; },
    go() { if (!this.canGo) return; const who = [...room.seats.values()].filter((q) => q.ready).map((q) => q.id); line.say('go', { id: api.id, who }); begin(who); },
    /** Once a frame: say where I am, and draw the others */
    update(dt) {
      if (room?.phase !== 'drive') return; const t = now(), p = st.player;
      if (me().run === 'drive' && from && st.mode !== 'paused') { const m = teller.ask(t, p); if (m) line?.say('p', { id: api.id, p: m }); } else if (me().run === 'drive' && from && teller.ask(t, { s: p.s, off: p.off, speed: 0 })) line?.say('p', { id: api.id, p: [p.s, p.off, 0] });
      for (const q of room.seats.values()) {
        if (!q.follow) continue; if (q.run === 'drive' && t - q.seen > 45) { q.run = 'out'; settle(); if (!room || room.phase !== 'drive') return; continue; }
        const f = q.follow.at(t, dt), show = f.any && q.run !== 'out' && Math.abs(f.s - p.s) < 500; if (q.double) { q.double.object.visible = show; q.tag.visible = show; } if (!show) continue;
        if (!q.double) { q.double = createDouble(ctx, q.vehicle, { ghost: true }); q.tag = nameTag(q.name); }
        route.pointAt(f.s, f.off, here); const bike = VEHICLES[q.vehicle].bike, k = route.curvatureAt(f.s); Object.assign(pose, { x: here.x, y: here.y, z: here.z, s: f.s, off: f.off, speed: f.speed, heading: here.h, pitch: Math.atan(route.gradeAt(f.s)), roll: -Math.atan(route.bankAt(f.s)), lean: bike ? clamp(Math.atan(k * f.speed * f.speed / 9.81), -0.8, 0.8) : 0, steer: clamp(k * 8, -1, 1), throttle: 0.5, brake: 0, boosting: false, horn: false, crashed: false, reverse: false });
        q.double.pose(pose, dt); q.double.fade(clamp(f.age > 6 ? 0.5 : 1.6, 0, 1.6)); const d = ctx.camera.position.distanceTo(q.double.object.position), z = clamp(d * 0.05, 0.9, 9); q.tag.position.set(here.x, here.y + VEHICLES[q.vehicle].hgt + 0.5 + z * 0.12, here.z); q.tag.scale.set(z * 2.4, z * 0.45, 1);
      }
    },
  };
}
