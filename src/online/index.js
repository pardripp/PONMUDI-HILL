// Everything online: accounts, synced progress, leaderboards, clubs, live races and challenge links.
//   api.js        the service itself          sync.js    the same progress on every device
//   race.js       live races                  challenge.js   "beat my time" links, which need no service
//   panel.js      what the player sees        service.json   which service to use. Empty: only challenge links are on
// The game never waits for any of this. Without internet, or without signing in, everything else works as before.
import { createApi, OnlineError } from './api.js';
import { createSync } from './sync.js';
import { createRace } from './race.js';
import { createChallenge, readChallenge } from './challenge.js';
import { APP } from '../core/device.js';

const SITE = 'https://pardripp.github.io/PONMUDI-HILL/', APP_BACK = 'com.parthipbinu.ponmudi://signin', PC_BACK = 'http://127.0.0.1:47622/signin', CODE = /^[A-Za-z0-9]{4,10}$/, INVITE = 'ponmudi_online_invite';

export async function create(ctx) {
  const { bus, state, progress } = ctx, told = (what) => bus.emit('online', { what }), note = (text) => bus.emit('online:note', text);
  const challenge = createChallenge({ bus, state, ctx }), page = window.desktop || APP ? SITE : location.origin + location.pathname;
  let service = {}; try { service = await (await fetch(new URL('./service.json', import.meta.url))).json(); } catch { /* challenge links still work */ }
  const me = { enabled: !!(service.url && service.key), challenge, profile: null, ride: null, invite: null, link: (kind, value) => `${page}#${kind}=${value}`, update() {} };
  const hash = new URLSearchParams(location.hash.slice(1)), takeHash = (h) => { const c = readChallenge(h.get('c')); if (c) challenge.offer(c); if (me.enabled) for (const k of ['race', 'club']) if (CODE.test(h.get(k) || '')) { me.invite = { kind: k, code: h.get(k).toUpperCase() }; told('invite'); } };
  const clearUrl = () => { const q = new URLSearchParams(location.search); for (const k of ['code', 'error', 'error_code', 'error_description']) q.delete(k); history.replaceState(history.state, '', location.pathname + (q.size ? `?${q}` : '')); };
  addEventListener('hashchange', () => { takeHash(new URLSearchParams(location.hash.slice(1))); clearUrl(); });
  if (!me.enabled) { takeHash(hash); if (location.hash) clearUrl(); return me; }

  const api = createApi({ ...service, onChange: (id) => { me.profile = null; sync.fresh(); if (!id) race.leave(); told('account'); } });
  const sync = createSync({ api, progress, bus, busy: () => ['ride', 'countdown', 'paused'].includes(state.mode) }), race = createRace({ api, bus, ctx });
  Object.assign(me, { api, sync, race, update: race.update });
  Object.defineProperty(me, 'signedIn', { get: () => !!api.id });

  // ---------------------------------------------------------------- account
  async function welcome() { if (!api.id) return; try { const p = await api.call('pm_me'); if (api.id) me.profile = p; } catch { /* offline: try again later */ } told('account'); await sync.now(); }
  async function finish(code) { try { await api.finish(code); note('Signed in'); bus.emit('online:back'); await welcome(); } catch (e) { note(e instanceof OnlineError ? e.message : 'Sign-in was not finished.'); } told('account'); }
  /** Call from a tap. On the web this leaves the page and comes back signed in */
  me.signIn = async () => {
    const back = window.desktop ? PC_BACK : APP ? APP_BACK : location.origin + location.pathname, to = api.address(back); if (!to) { api.prepare(); return note('One moment, then try again.'); }
    try { if (me.invite) sessionStorage.setItem(INVITE, JSON.stringify(me.invite)); } catch { /* the code can be typed instead */ }
    if (window.desktop) { const code = await window.desktop.signIn(to); return finish(code); } location.assign(to);
  };
  window.ponmudiSignIn = finish; // the Android app calls this when the browser hands the player back
  me.signOut = async () => { await race.leave(); await api.signOut(); };
  me.rename = async (name) => { const n = await api.call('pm_rename', { new_name: name }); me.profile = { ...me.profile, name: n }; told('account'); };
  me.remove = async () => { await race.leave(); await api.call('pm_delete_me'); sync.forgetOwner(); api.forget(); };

  // ---------------------------------------------------------------- leaderboards. Only a ride that began online can count
  let ticket = null;
  bus.on('mode', ({ mode, prev }) => { if (mode !== 'countdown' || prev === 'paused') return; me.ride = null; ticket = null; if (!api.id || state.rideMode !== 'climb' || state.eased) return; const v = state.vehicle; ticket = api.call('pm_ride_start', { vehicle: v }).then((id) => ({ id, v }), (e) => ({ error: e })); });
  bus.on('result', async (r) => {
    const t = ticket; ticket = null; if (r.mode !== 'climb' || r.eased) return; const say = (s) => { me.ride = { ...s, result: r }; told('ride'); }; if (!api.id) return say({ state: 'out' }); if (!t) return;
    say({ state: 'sending' }); const k = await t; if (k.error) return say({ state: k.error.code === 'offline' ? 'offline' : 'failed', text: k.error.message }); if (k.v !== r.vehicle) return say({ state: 'failed', text: '' });
    for (const wait of [0, 3, 10, 30, 90]) { await new Promise((ok) => setTimeout(ok, wait * 1000)); try { const a = await api.call('pm_ride_finish', { ride: k.id, ms: Math.round(r.time * 1000), hits: r.hits, upgraded: r.upgraded || 0 }); return say({ state: 'done', ...a }); } catch (e) { if (e.code !== 'offline') return say({ state: 'failed', text: e.message }); say({ state: 'waiting' }); } }
    say({ state: 'offline' });
  });

  // ---------------------------------------------------------------- arriving, and coming back to an open page
  api.prepare().catch(() => {}); takeHash(hash); const q = new URLSearchParams(location.search), came = api.waiting && (q.has('code') || q.has('error'));
  if (!me.invite && came) try { me.invite = JSON.parse(sessionStorage.getItem(INVITE)); } catch { /* none */ } try { sessionStorage.removeItem(INVITE); } catch { /* storage blocked */ }
  const code = q.get('code'); if (location.hash || came) clearUrl();
  bus.on('ready', () => { if (came) finish(code); else welcome(); });
  let hid = 0; document.addEventListener('visibilitychange', () => { if (document.hidden) { hid = Date.now(); if (api.id) sync.now(); } else if (hid && Date.now() - hid > 300000 && api.id) { sync.fresh(); sync.now(); } }); addEventListener('online', () => { if (api.id && !me.profile) welcome(); else sync.soon(1000); });
  return me;
}
