// Keyboard, gamepad and touch, merged into ctx.input once per simulation step.
// Keys can never stick: everything is released on blur, tab switch, pause and any change of screen.
import { clamp } from '../core/noise.js';

const STEER = { KeyA: 1, ArrowLeft: 1, KeyD: -1, ArrowRight: -1 };
const GO = ['KeyW', 'ArrowUp'], STOP = ['KeyS', 'ArrowDown'];
const BOOST = ['ShiftLeft', 'ShiftRight', 'KeyE'];
const DRIVE = new Set([...Object.keys(STEER), ...GO, ...STOP, ...BOOST, 'Space']);
const TAP = { KeyC: 'cmd:camera', KeyR: 'cmd:reverse', Backspace: 'cmd:respawn', KeyT: 'cmd:respawn' };
const DRIVING = new Set(['ride', 'countdown', 'demo']);

/** win/doc/nav are passed in so the tests can use plain EventTargets */
export function createInput({ bus, state, input, win = globalThis.window, doc = globalThis.document, nav = globalThis.navigator }) {
  const held = new Set(); // event.code of every key that is down
  let lastSteer = 0; // the steering key pressed last wins when both are down
  const driving = () => DRIVING.has(state.mode);
  const typing = (t) => !!t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || ''));
  const clear = () => { held.clear(); lastSteer = 0; padPrev.fill(1); Object.assign(input, { steer: 0, throttle: 0, brake: 0, handbrake: 0, boost: false, horn: false, analog: false }); };

  // Bubble phase on window: open dialogs get the key first and can keep it to themselves.
  const onDown = (e) => {
    const c = e.code;
    if (e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
    if (c === 'Escape' || c === 'KeyP') {
      if (e.repeat || e.defaultPrevented) return;
      if (state.mode === 'paused') bus.emit('cmd:resume'); else if (driving()) bus.emit('cmd:pause'); else return;
      e.preventDefault(); return;
    }
    if (!driving()) return;
    if (DRIVE.has(c)) {
      e.preventDefault();
      if (state.mode === 'demo' && !e.repeat) bus.emit('cmd:start'); // take the wheel
      held.add(c); if (STEER[c] && !e.repeat) lastSteer = STEER[c];
    } else if (c === 'KeyH') { e.preventDefault(); held.add(c); } else if (TAP[c]) { e.preventDefault(); if (!e.repeat) bus.emit(TAP[c]); }
  };
  const onUp = (e) => {
    held.delete(e.code);
    if (/^(Meta|OS)/.test(e.code || '')) held.clear(); // macOS drops key-ups while Command is held
    if (e.code === 'Space' && driving()) e.preventDefault(); // Space must not click a focused button
  };
  const onHide = () => { if (doc?.hidden) clear(); };
  win?.addEventListener('keydown', onDown); win?.addEventListener('keyup', onUp); win?.addEventListener('blur', clear);
  doc?.addEventListener?.('visibilitychange', onHide);
  // Keys held during the 3-2-1 must still count when the ride begins; every other change starts clean
  const offMode = bus.on('mode', ({ mode, prev }) => { if (!(prev === 'countdown' && mode === 'ride')) clear(); });

  // ---------------------------------------------------------------- gamepad (standard layout)
  const pad = { on: false, steer: 0, throttle: 0, brake: 0, handbrake: 0, boost: false, horn: false }, padPrev = new Uint8Array(17).fill(1);
  const PAD_TAP = { 2: 'cmd:reverse', 3: 'cmd:camera', 8: 'cmd:respawn' };
  /** Once per frame */
  function poll() {
    pad.on = false; let list; try { list = nav?.getGamepads?.(); } catch { return; } if (!list) return;
    let g = null; for (const p of list) if (p && p.connected && p.buttons.length >= 10) { g = p; break; } if (!g) return;
    const b = (i) => g.buttons[i]?.value || (g.buttons[i]?.pressed ? 1 : 0), x = g.axes[0] || 0, dead = 0.12;
    const stick = Math.abs(x) < dead ? 0 : Math.sign(x) * Math.pow((Math.abs(x) - dead) / (1 - dead), 1.4);
    pad.steer = clamp(-stick + b(14) - b(15), -1, 1); pad.throttle = Math.max(b(7), b(12)); pad.brake = Math.max(b(6), b(13)); pad.handbrake = b(0); pad.boost = b(5) > 0.5; pad.horn = b(1) > 0.5 || b(4) > 0.5;
    pad.on = !!(pad.steer || pad.throttle > 0.05 || pad.brake > 0.05 || pad.handbrake || pad.horn || pad.boost);
    for (let i = 0; i < 17; i++) {
      const d = b(i) > 0.5 ? 1 : 0; if (d && !padPrev[i]) {
        if (i === 9) bus.emit(state.mode === 'paused' ? 'cmd:resume' : 'cmd:pause'); else if (PAD_TAP[i] && driving()) bus.emit(PAD_TAP[i]);
        else if (state.mode === 'demo' && (i === 0 || i === 6 || i === 7)) bus.emit('cmd:start');
      } padPrev[i] = d;
    }
  }

  /** Merge everything into ctx.input. steer is +left, like player.steer. */
  function sample() {
    const l = held.has('KeyA') || held.has('ArrowLeft'), r = held.has('KeyD') || held.has('ArrowRight'), t = input.touch;
    const any = (a) => (held.has(a[0]) || held.has(a[1]) ? 1 : 0);
    let steer = l && r ? lastSteer : l ? 1 : r ? -1 : 0, analog = false;
    if (pad.on && pad.steer) { steer = pad.steer; analog = true; }
    if (t?.active && !l && !r && !(pad.on && pad.steer)) { steer = clamp(t.steer || 0, -1, 1); analog = !t.digital; }
    input.steer = steer; input.analog = analog;
    input.throttle = Math.max(any(GO), pad.on ? pad.throttle : 0, t?.active ? t.throttle || 0 : 0);
    input.brake = Math.max(any(STOP), pad.on ? pad.brake : 0, t?.active ? t.brake || 0 : 0);
    input.handbrake = Math.max(held.has('Space') ? 1 : 0, pad.on ? pad.handbrake : 0, t?.active ? t.hand || 0 : 0);
    input.boost = BOOST.some((k) => held.has(k)) || (pad.on && pad.boost) || !!(t?.active && t.boost);
    input.horn = held.has('KeyH') || (pad.on && pad.horn) || !!(t?.active && t.horn);
    return input;
  }
  clear();
  return { poll, sample, clear, held, dispose() { win?.removeEventListener('keydown', onDown); win?.removeEventListener('keyup', onUp); win?.removeEventListener('blur', clear); doc?.removeEventListener?.('visibilitychange', onHide); offMode(); } };
}
