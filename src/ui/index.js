// Interface root: decides which screen is showing, owns the menu keys, and nothing else.
import { createSpeed } from './speed.js';
import { h, REDUCED } from './dom.js';
import { createMenu } from './menu.js';
import { createHud } from './hud.js';
import { createTouch } from './touch.js';
import { createPhone } from './phone.js';
import { createModes } from './modes.js';
import { PHONE } from '../core/device.js';
import { attachOnline } from '../online/panel.js';
import { createAround } from './around.js';
import { createGarage } from './garage.js';
import { createGoals, createNotes } from './goals.js';
import { createPause, createSettingsPanel, createHelp, createFinish } from './panels.js';

const DRIVE_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

export async function create(ctx) {
  const { bus, state, settings } = ctx, root = document.getElementById('ui');
  linkManifest();

  // Fetch the display fonts now so the first countdown and hairpin board do not flash in a fallback face
  for (const f of ['400 20px Shrikhand', '800 20px "Anek Malayalam"']) document.fonts?.load(f, f.includes('Anek') ? 'aപ' : 'a').catch(() => {});

  const stack = []; // open dialogs, last one is on top
  const veil = h('div.veil');
  const phone = createPhone(ctx), hud = createHud(ctx), modes = createModes(ctx, open, close, hud), menu = createMenu(ctx, open, phone, modes.button), touch = createTouch(ctx, phone);
  const panels = { pause: createPause(ctx, open), settings: createSettingsPanel(ctx, open, close, phone), help: createHelp(ctx, open, close), ...(ctx.explore.album && { wild: ctx.explore.album(close) }), finish: createFinish(ctx), garage: createGarage(ctx, close), around: createAround(ctx, close), goals: createGoals(ctx, close), ...modes.panels };
  const notes = createNotes(ctx); hud.el.append(notes.el);
  attachOnline(ctx, { root, menu, hud, panels, open, close, closeAll: () => closeAll() });
  root.append(modes.veil, menu.el, hud.el, touch.el, hud.count, veil); ctx.explore.mount?.();

  // ------------------------------------------------------------ dialogs
  function show() {
    const top = stack[stack.length - 1];
    for (const k in panels) { const e = panels[k].el; if (k === top) { if (!e.parentNode) root.append(e); } else e.remove(); }
    veil.classList.toggle('on', stack.length > 0); veil.classList.toggle('clear', top === 'garage' || top === 'around'); state.garage = top === 'garage'; if (!state.garage) panels.garage.rest();
    for (const e of [menu.el, hud.el, touch.el]) e.inert = stack.length > 0;
  }
  let returnTo = null;
  function open(name) {
    if (stack.includes(name)) return; bus.emit('ui:click'); if (!stack.length) returnTo = document.activeElement;
    stack.push(name); panels[name].sync?.(); panels[name].fill?.(); show();
    (panels[name].el.querySelector('.btn.go') || panels[name].el).focus({ preventScroll: true });
  }
  function close() {
    bus.emit('ui:click'); stack.pop(); show(); const top = stack[stack.length - 1];
    if (!top && state.mode === 'menu') menu.sync(); if (top) (panels[top].el.querySelector('.btn.go') || panels[top].el).focus({ preventScroll: true }); else if (returnTo?.isConnected) returnTo.focus({ preventScroll: true });
  }
  bus.on('locked', () => { if (state.mode !== 'menu') bus.emit('cmd:home'); closeAll(); open('garage'); }); // tried to start with a vehicle that is not theirs
  const closeAll = () => { stack.length = 0; show(); };

  // ------------------------------------------------------------ modes
  const riding = (m) => m === 'ride' || m === 'countdown' || m === 'demo';
  function onMode({ mode, prev }) {
    root.dataset.mode = mode; hud.message(null); stuck = 0; hint = 0; touch.release();
    if (document.activeElement?.closest?.('#ui')) document.activeElement.blur();
    closeAll();
    if (mode === 'menu') { menu.sync(); hud.clearPins(); }
    if (mode === 'countdown' && prev !== 'paused') hud.clearPins();
    if (mode === 'countdown') hud.beat(Math.max(1, Math.ceil(state.countdown || 3)));
    else if (mode !== 'ride') hud.stopCount();
    if (mode === 'ride' && prev === 'countdown') { hud.beat(0); if (hints > 0) { hints--; hint = 7; } }
    if (mode === 'demo') hud.message('demo', touchOn ? 'Demo ride. Touch a pedal to drive it yourself.' : 'Demo ride. Press any drive key to take the wheel.');
    if (mode === 'countdown' && touchOn && innerHeight > innerWidth) hud.message('rotate', 'Turn your phone sideways for a wider road');
    if (mode === 'paused') open('pause');
    if (mode === 'finished') open(modes.finishFor(state.result));
    drive();
  }
  bus.on('mode', onMode); bus.on('cmd:start', () => hud.clearPins()); bus.on('cmd:demo', () => hud.clearPins());

  // ------------------------------------------------------------ touch or keys
  let touchOn = PHONE || matchMedia('(pointer: coarse)').matches, muted = false;
  function layout() {
    const w = innerWidth, ht = innerHeight;
    root.classList.toggle('compact', touchOn || w < 900 || ht < 560); root.classList.toggle('touching', touchOn); root.classList.toggle('portrait', ht > w);
  }
  function drive() { touch.setActive(touchOn && riding(state.mode)); }
  function setTouch(on) { if (on === touchOn) return; touchOn = on; layout(); drive(); }
  addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch') setTouch(true);
    if (state.mode === 'demo' && e.target.closest?.('.steerzone, .pedal')) takeOver();
  }, true);
  const takeOver = () => { if (state.mode === 'demo') bus.emit('cmd:start'); };

  // ------------------------------------------------------------ keys. Captured first so menus and driving never both react.
  const speed = createSpeed(ctx, document.body), showFps = new URLSearchParams(location.search).has('fps'); root.classList.toggle('showfps', showFps);
  const eat = (e) => { e.preventDefault(); e.stopImmediatePropagation(); };
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const top = stack[stack.length - 1], typing = e.target.matches?.('input');
    if (e.code === 'F3') { eat(e); if (!e.repeat) speed.toggle(); return; }
    if (e.repeat && (e.code === 'Escape' || e.code === 'KeyP' || e.code === 'KeyM' || e.code === 'Enter')) return eat(e);
    if (e.code === 'KeyM' && !e.target.matches?.('input[type=text]')) { eat(e); return bus.emit('cmd:mute'); }
    if (e.code === 'Escape' || (e.code === 'KeyP' && !typing)) {
      if (top === 'pause') { eat(e); bus.emit('ui:click'); return bus.emit('cmd:resume'); }
      if (top === 'finish' || top === 'modeend') { eat(e); return e.code === 'Escape' ? bus.emit('cmd:home') : undefined; }
      if (top) { eat(e); return close(); }
      if (riding(state.mode)) { eat(e); bus.emit('ui:click'); return bus.emit('cmd:pause'); }
      return;
    }
    if (top) { if (e.code === 'Tab') trapTab(e, panels[top].el); e.stopImmediatePropagation(); return; } // a dialog is open: no driving keys
    if (state.mode === 'menu') {
      if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') { eat(e); return menu.step(e.code === 'ArrowRight' ? 1 : -1); }
      if (e.code === 'Enter' && (!e.target.closest?.('button') || e.target.matches('.card'))) { eat(e); return menu.start.click(); }
      return;
    }
    if (DRIVE_KEYS.has(e.code)) { setTouch(false); if (state.mode === 'demo') takeOver(); }
  }, true);
  function trapTab(e, box) {
    const f = [...box.querySelectorAll('button, input')].filter((x) => !x.disabled && x.offsetParent), i = f.indexOf(document.activeElement);
    if (!f.length) return; if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); }
  }

  bus.on('cmd:mute', () => { muted = !muted; state.muted = muted; hud.setMuted(muted); bus.emit('mute', { muted }); });
  bus.on('resize', layout); REDUCED.addEventListener?.('change', () => root.classList.toggle('calm', REDUCED.matches)); root.classList.toggle('calm', REDUCED.matches);

  // ------------------------------------------------------------ stuck? offer a way back
  let stuck = 0, hint = 0, hints = 2;
  function watchStuck(dt) {
    const p = state.player, i = ctx.input; if (state.mode !== 'ride' || !p) return;
    const wants = Math.max(i.throttle, i.brake, i.touch.active ? Math.max(i.touch.throttle, i.touch.brake) : 0) > 0.3;
    if (wants && Math.abs(p.speed) < 0.7 && !i.handbrake) stuck += dt; else if (Math.abs(p.speed) > 2.5) stuck = 0;
    if (p.surface === 'grass' && Math.abs(p.speed) < 3) stuck += dt * 0.5;
    if (stuck > 2.2) hud.message('stuck', touchOn ? 'Stuck?' : 'Stuck? Press T, or', { label: 'Back on the road', run: () => bus.emit('cmd:respawn') }); else if ((hint -= dt) > 0 && hint < 5.5) hud.message('hint', touchOn ? 'Hold the bolt to boost past slow traffic' : 'Hold Shift to boost past slow traffic'); else hud.message(null);
  }
  bus.on('respawn', () => { stuck = 0; hud.message(null); });

  // The phone took the graphics chip away (this happens after a long time in the background)
  bus.on('gpu:lost', () => root.append(h('div.lost', null, h('p', null, 'The phone put the game to sleep.'), h('button.btn.go', { type: 'button', onclick: () => location.reload() }, 'Wake it up'))));
  // Pedals on the left and steering on the right, for anyone who prefers it
  const sides = () => { touch.release(); root.classList.toggle('swap', settings.swap); }; bus.on('settings', (e) => { if (e.key === 'swap') sides(); }); sides();
  layout(); drive(); root.dataset.mode = state.mode;
  return {
    setQuality() {},
    update(dt) { speed.update(dt); notes.update(dt); if (root.dataset.mode !== 'menu') { hud.update(dt, showFps); modes.update(dt); } if (touchOn && state.player) { touch.fuel(state.player.fuel ?? 1); touch.update(); } watchStuck(dt); },
  };
}

/** index.html has no manifest or icon link yet; add them here when missing. */
function linkManifest() {
  const base = new URL('../../', import.meta.url);
  for (const [rel, href, type] of [['manifest', 'manifest.webmanifest'], ['icon', 'assets/ui/icon.svg', 'image/svg+xml'], ['apple-touch-icon', 'assets/ui/icon-180.png']]) {
    if (document.querySelector(`link[rel="${rel}"]`)) continue;
    document.head.append(h('link', { rel, href: new URL(href, base).href, type }));
  }
}
