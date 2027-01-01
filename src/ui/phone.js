// Everything a phone expects from a real app: full screen on its side, a screen that stays awake, a back button that
// pauses, a buzz when you hit something, installing to the home screen, and steering by tilting.
import { PHONE, IOS, INSTALLED } from '../core/device.js';

export function createPhone({ bus, state, test }) {
  if (!PHONE) return { canInstall: () => null, tilt: null };
  document.documentElement.classList.add('phone');
  for (const n of ['gesturestart', 'dblclick']) document.addEventListener(n, (e) => e.preventDefault(), { passive: false }); // no pinch or double-tap zoom while driving

  // ---- full screen, sideways. Browsers only allow it from a tap; iPhones do it by adding the game to the home screen
  async function fill() {
    if (test) return;    const d = document.documentElement; try { if (!document.fullscreenElement && !INSTALLED && d.requestFullscreen) await d.requestFullscreen({ navigationUI: 'hide' }); } catch { /* not allowed here */ }
    try { await screen.orientation?.lock?.('landscape'); } catch { /* the "turn your phone" hint covers it */ }
  }
  bus.on('cmd:start', fill); bus.on('cmd:demo', fill); bus.on('cmd:resume', fill);

  // ---- keep the screen on while driving
  let lamp = null; const awake = async (on) => { try { if (on && !lamp && !document.hidden) { lamp = await navigator.wakeLock?.request('screen') || null; lamp?.addEventListener('release', () => { lamp = null; }); } else if (!on) { await lamp?.release(); lamp = null; } } catch { lamp = null; } };
  const moving = (m) => ['ride', 'demo', 'countdown'].includes(m);

  // ---- back button: pause first, then the menu, then leave
  let depth = 0, own = false; const push = () => { if (!depth) { depth = 1; history.pushState({ ponmudi: 1 }, ''); } };
  addEventListener('popstate', () => { if (own) { own = false; return; } depth = 0; if (state.photo || state.replay) { bus.emit(state.photo ? 'cmd:photo:back' : 'cmd:replay:back'); push(); } else if (moving(state.mode)) { bus.emit('cmd:pause'); push(); } else if (state.mode === 'paused' || state.mode === 'finished') bus.emit('cmd:home'); });
  bus.on('mode', ({ mode }) => { awake(moving(mode)); if (mode !== 'menu') push(); else if (depth) { depth = 0; own = true; history.back(); } });
  document.addEventListener('visibilitychange', () => awake(!document.hidden && moving(state.mode)));

  // ---- a short buzz (Android only; iPhones have no such thing on the web)
  const buzz = (p) => { if (state.mode === 'ride') navigator.vibrate?.(p); }; let last = 0;
  bus.on('hit', (e) => { const t = performance.now(); if (t - last > 250) { last = t; buzz(Math.round(Math.min(70, 14 + (e.force || 2) * 6))); } });
  bus.on('footfall', (e) => { const p = state.player; if (p && e.species === 'elephant' && Math.hypot(e.x - p.x, e.z - p.z) < 25) buzz(12); });

  // ---- install as an app
  let ask = null; addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ask = e; bus.emit('installable'); }); addEventListener('appinstalled', () => { ask = null; bus.emit('installable'); });
  const canInstall = () => (INSTALLED ? null : ask ? 'ask' : IOS ? 'ios' : null), install = async () => { if (!ask) return false; ask.prompt(); await ask.userChoice.catch(() => {}); ask = null; bus.emit('installable'); return true; };

  // ---- tilt: how far the phone is turned like a steering wheel, -1 left .. 1 right
  let roll = 0, seen = false; const rad = Math.PI / 180;
  const onTilt = (e) => {
    if (e.beta === null || e.gamma === null) return; seen = true; const b = e.beta * rad, g = e.gamma * rad, a = (screen.orientation?.angle ?? window.orientation ?? 0) * rad;
    const ux = -Math.cos(b) * Math.sin(g), uy = Math.sin(b), sx = ux * Math.cos(a) - uy * Math.sin(a); // which way is up, in screen terms
    const deg = Math.asin(Math.max(-1, Math.min(1, -sx))) / rad, d = Math.max(0, Math.abs(deg) - 2) / 26; roll += (Math.sign(deg) * Math.min(1, d) - roll) * 0.35;
  };
  const tilt = {
    /** must be called from a tap: iPhones ask for permission */
    async start() {
      const D = window.DeviceOrientationEvent; if (!D) return false; try { if (D.requestPermission && (await D.requestPermission()) === 'denied') return false; } catch { return false; }
      removeEventListener('deviceorientation', onTilt); addEventListener('deviceorientation', onTilt); if (!seen) await new Promise((r) => setTimeout(r, 700)); return seen;
    },
    stop() { removeEventListener('deviceorientation', onTilt); roll = 0; }, get value() { return roll; }, get live() { return seen; },
  };
  return { canInstall, install, tilt };
}
