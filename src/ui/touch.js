// Thumb controls. Writes ctx.input.touch { active, steer (+ = left), throttle, brake, horn }.
// Each control captures its own pointer, so any mix of fingers works and a finger may slide off the button.
import { ICONS } from './icons.js';
import { h } from './dom.js';

export function createTouch(ctx) {
  const t = ctx.input.touch, held = new Map(); // element -> { id, up }

  function hold(el, down, move, up) {
    const end = (e) => { const p = held.get(el); if (!p || (e && e.pointerId !== p.id)) return; held.delete(el); el.classList.remove('held'); up(); };
    el.addEventListener('pointerdown', (e) => {
      if (held.has(el) || (e.pointerType === 'mouse' && e.button)) return; e.preventDefault();
      try { el.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
      held.set(el, { id: e.pointerId, up: end }); el.classList.add('held'); down(e);
    });
    if (move) el.addEventListener('pointermove', (e) => { if (held.get(el)?.id === e.pointerId) move(e); });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, end);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  // Steering: the neutral point is wherever the thumb lands, so there is nothing to aim for.
  const wheel = h('div.wheel', { 'aria-hidden': 'true' },
    '<svg viewBox="0 0 64 64"><g fill="none" stroke="currentColor"><circle cx="32" cy="32" r="27" stroke-width="7"/><path d="M8 28h48M32 34v24" stroke-width="7"/></g><circle cx="32" cy="31" r="8" fill="currentColor"/></svg>');
  const pad = h('div.steer', { 'aria-label': 'Steering. Slide sideways', role: 'slider', 'aria-valuemin': -100, 'aria-valuemax': 100, 'aria-valuenow': 0 }, h('i.lt'), h('i.rt'), wheel);
  const zone = h('div.steerzone', null, pad);
  let x0 = 0, reach = 70;
  const steer = (v) => {
    // A little softer near the middle, full lock at the end of the track
    t.steer = -Math.sign(v) * Math.pow(Math.abs(v), 1.35); wheel.style.transform = `translateX(${(v * reach).toFixed(1)}px) rotate(${(v * 100).toFixed(0)}deg)`;
  };
  hold(zone, (e) => { reach = (pad.clientWidth - wheel.clientWidth) / 2 - 6; x0 = e.clientX; steer(0); },
    (e) => { let d = e.clientX - x0; if (Math.abs(d) > reach) { x0 = e.clientX - Math.sign(d) * reach; d = Math.sign(d) * reach; } steer(d / reach); },
    () => steer(0));

  const pedal = (cls, label, icon, name) => { const el = h(`button.pedal.${cls}`, { type: 'button', 'aria-label': label, tabindex: -1 }, icon); hold(el, () => { t[name] = name === 'horn' || name === 'boost' ? true : 1; }, null, () => { t[name] = name === 'horn' || name === 'boost' ? false : 0; }); return el; };
  const grip = '<svg viewBox="0 0 40 60" aria-hidden="true"><g fill="currentColor"><rect x="4" y="8" width="32" height="5" rx="2"/><rect x="4" y="18" width="32" height="5" rx="2"/><rect x="4" y="28" width="32" height="5" rx="2"/><rect x="4" y="38" width="32" height="5" rx="2"/><rect x="4" y="48" width="32" height="5" rx="2"/></g></svg>';
  const gas = pedal('gas', 'Accelerate', grip, 'throttle'); gas.append(h('span', null, 'Go'));
  const brake = pedal('brake', 'Brake, hold to reverse', grip, 'brake'); brake.append(h('span', null, 'Brake'));
  const horn = pedal('horn', 'Horn', ICONS.horn, 'horn');

  const boost = pedal('nitro', 'Boost', ICONS.boost, 'boost');

  const el = h('section.touch', { 'aria-label': 'Touch controls' }, zone, horn, boost, h('div.pedals', null, brake, gas));
  const release = () => { for (const [, p] of [...held]) p.up(); t.steer = 0; t.throttle = 0; t.brake = 0; t.horn = false; t.boost = false; };
  addEventListener('blur', release); document.addEventListener('visibilitychange', () => { if (document.hidden) release(); });
  let last = -1; return { el, release, fuel(f) { f = Math.round(f * 50) / 50; if (f !== last) { last = f; boost.style.setProperty('--f', f); } }, setActive(on) { if (!on) release(); t.active = on; } };
}
